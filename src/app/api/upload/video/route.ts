import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { authOptions } from "@/lib/auth";

/**
 * Upload video cho bài viết (chỉ ADMIN).
 *
 * Vì sao không giống /api/upload (ảnh): hàm serverless trên Vercel chỉ nhận body
 * tối đa ~4,5MB, video thì lớn hơn nhiều. Nên khi có BLOB_READ_WRITE_TOKEN,
 * trình duyệt sẽ tải video THẲNG lên Vercel Blob; route này chỉ làm 1 việc là
 * kiểm tra quyền ADMIN rồi cấp token tải lên (xem onBeforeGenerateToken).
 *
 * Không có token (chạy `npm run dev` trên máy): nhận file qua multipart và lưu
 * vào public/uploads, giới hạn nhỏ hơn.
 */

const MAX_BLOB_MB = Number(process.env.VIDEO_MAX_MB) || 200;
const MAX_LOCAL_MB = 50;
const ALLOWED_TYPES = ["video/mp4", "video/webm", "video/quicktime"];
const EXT_BY_TYPE: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

async function isAdmin() {
  const session = await getServerSession(authOptions);
  return (session?.user as any)?.role === "ADMIN";
}

// Cho form biết đang ở chế độ nào + giới hạn dung lượng để hiển thị đúng.
export async function GET() {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Chỉ quản trị viên được tải video lên." }, { status: 403 });
  }
  const useBlob = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
  return NextResponse.json({
    mode: useBlob ? "blob" : "local",
    maxMB: useBlob ? MAX_BLOB_MB : MAX_LOCAL_MB,
  });
}

async function saveLocal(req: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Chỉ quản trị viên được tải video lên." }, { status: 403 });
  }
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json({ error: "Hãy tải video qua Vercel Blob." }, { status: 400 });
  }

  const formData = await req.formData().catch(() => null);
  const file = formData?.get("file");
  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: "Không tìm thấy file video." }, { status: 400 });
  }
  if (!ALLOWED_TYPES.includes(file.type)) {
    return NextResponse.json({ error: "Chỉ chấp nhận video MP4, WEBM hoặc MOV." }, { status: 400 });
  }
  if (file.size > MAX_LOCAL_MB * 1024 * 1024) {
    return NextResponse.json({ error: `Video tối đa ${MAX_LOCAL_MB}MB.` }, { status: 400 });
  }

  const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${EXT_BY_TYPE[file.type]}`;
  try {
    const fs = await import("fs/promises");
    const path = await import("path");
    const uploadsDir = path.join(process.cwd(), "public", "uploads");
    await fs.mkdir(uploadsDir, { recursive: true });
    await fs.writeFile(path.join(uploadsDir, filename), Buffer.from(await file.arrayBuffer()));
    return NextResponse.json({ url: `/uploads/${filename}` }, { status: 201 });
  } catch (err) {
    console.error("[upload/video] ghi file local lỗi:", err);
    return NextResponse.json(
      { error: "Không lưu được video. Trên Vercel hãy cấu hình BLOB_READ_WRITE_TOKEN." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    if ((req.headers.get("content-type") || "").includes("multipart/form-data")) {
      return await saveLocal(req);
    }

    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      return NextResponse.json({ error: "Chưa cấu hình BLOB_READ_WRITE_TOKEN." }, { status: 400 });
    }

    const body = (await req.json()) as HandleUploadBody;
    const result = await handleUpload({
      body,
      request: req,
      // Chỉ bước CẤP TOKEN cần kiểm tra đăng nhập. Request "upload-completed" do
      // chính Vercel gọi lại (không có cookie) và được handleUpload tự xác thực
      // bằng chữ ký, nên không được chặn ở đây.
      onBeforeGenerateToken: async (pathname) => {
        if (!(await isAdmin())) {
          throw new Error("Chỉ quản trị viên được tải video lên.");
        }
        if (!pathname.startsWith("techzone/videos/")) {
          throw new Error("Đường dẫn tải lên không hợp lệ.");
        }
        return {
          allowedContentTypes: ALLOWED_TYPES,
          maximumSizeInBytes: MAX_BLOB_MB * 1024 * 1024,
          addRandomSuffix: true,
        };
      },
      onUploadCompleted: async () => {
        // URL video được form lưu thẳng vào nội dung bài khi bấm "Đăng bài",
        // không cần ghi gì thêm ở đây.
      },
    });
    return NextResponse.json(result);
  } catch (err) {
    console.error("[upload/video] lỗi:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Không tải video lên được." },
      { status: 400 }
    );
  }
}
