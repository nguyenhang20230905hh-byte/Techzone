import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";

export async function GET() {
  const categories = await prisma.category.findMany({
    orderBy: [{ order: "asc" }],
  });
  return NextResponse.json(categories);
}

const schema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(300).optional(),
  showOnHome: z.boolean().optional(),
  // Có parentId = tạo chuyên mục con của chuyên mục lớn đó (chỉ 1 cấp).
  parentId: z.string().min(1).optional(),
});

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if ((session?.user as any)?.role !== "ADMIN") {
    return NextResponse.json({ error: "Chỉ quản trị viên được tạo chuyên mục." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." },
      { status: 400 }
    );
  }

  const slug = slugify(parsed.data.name);
  const exists = await prisma.category.findUnique({ where: { slug } });
  if (exists) {
    return NextResponse.json({ error: "Chuyên mục này đã tồn tại." }, { status: 409 });
  }

  let parentId: string | null = null;
  if (parsed.data.parentId) {
    const parent = await prisma.category.findUnique({ where: { id: parsed.data.parentId } });
    if (!parent) {
      return NextResponse.json({ error: "Chuyên mục lớn không tồn tại." }, { status: 400 });
    }
    if (parent.parentId) {
      return NextResponse.json(
        { error: "Chỉ hỗ trợ 1 cấp chuyên mục con, không thể tạo con của chuyên mục con." },
        { status: 400 }
      );
    }
    parentId = parent.id;
  }

  const maxOrder = await prisma.category.aggregate({ _max: { order: true } });
  const category = await prisma.category.create({
    data: {
      name: parsed.data.name,
      slug,
      description: parsed.data.description,
      showOnHome: parentId ? false : parsed.data.showOnHome ?? true,
      parentId,
      order: (maxOrder._max.order ?? 0) + 1,
    },
  });

  return NextResponse.json(category, { status: 201 });
}
