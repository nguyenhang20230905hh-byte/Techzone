import type { Metadata } from "next";
import type React from "react";
import Script from "next/script";
import { Be_Vietnam_Pro, Lora } from "next/font/google";
import "./globals.css";
import SessionProviderWrapper from "@/components/SessionProviderWrapper";
import Header from "@/components/Header";
import TopUtilityBar from "@/components/TopUtilityBar";
import CategoryNav from "@/components/CategoryNav";
import Footer from "@/components/Footer";
import { TopAdBanner, HeaderBanner } from "@/components/AdBanner";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getSiteSettings } from "@/lib/settings";

const sans = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});
const serif = Lora({
  subsets: ["latin", "vietnamese"],
  weight: ["500", "600", "700"],
  variable: "--font-serif",
  display: "swap",
});

export const metadata: Metadata = {
  title: "TECHZONE — Công nghệ trong tầm tay",
  description:
    "TECHZONE là tạp chí điện tử công nghệ dành cho người trẻ Việt Nam: AI, thiết bị số, kỹ năng số và các xu hướng công nghệ.",
};

// Chỉ lấy chuyên mục lớn (parentId = null) kèm danh sách chuyên mục con để menu hover hiển thị.
async function getNavCategories() {
  try {
    const categories = await prisma.category.findMany({
      where: { parentId: null },
      orderBy: { order: "asc" },
      include: { children: { orderBy: { order: "asc" }, select: { slug: true, name: true } } },
    });
    return categories.map((c) => ({ slug: c.slug, name: c.name, children: c.children }));
  } catch {
    // DB chưa có cột parentId (chưa chạy db:push): vẫn hiện menu chuyên mục, chỉ thiếu mục con.
    const categories = await prisma.category
      .findMany({ orderBy: { order: "asc" }, select: { slug: true, name: true } })
      .catch(() => []);
    return categories.map((c) => ({ slug: c.slug, name: c.name, children: [] as { slug: string; name: string }[] }));
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [categories, settings, session] = await Promise.all([
    getNavCategories(),
    getSiteSettings(),
    // getServerSession ném lỗi (vd. thiếu NEXTAUTH_SECRET trên Vercel) sẽ làm sập
    // MỌI trang vì layout bọc toàn site — bắt lỗi để trang vẫn hiển thị.
    getServerSession(authOptions).catch((err) => {
      console.error("[layout] getServerSession lỗi — kiểm tra NEXTAUTH_SECRET/NEXTAUTH_URL:", err);
      return null;
    }),
  ]);
  const isAdmin = (session?.user as any)?.role === "ADMIN";
  // Mã đo lường Google Analytics 4. Ưu tiên biến môi trường, dự phòng dùng mã dưới đây.
  const gaId = process.env.NEXT_PUBLIC_GA_ID || "G-0BQQ8G8612";

  return (
    <html lang="vi" className={`${sans.variable} ${serif.variable}`}>
      <body className="min-h-screen bg-white font-sans text-ink antialiased">
        {/* Không nạp GA cho quản trị viên để số liệu không lẫn lượt truy cập của chính bạn */}
        {gaId && !isAdmin && (
          <>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} strategy="afterInteractive" />
            <Script id="ga-init" strategy="afterInteractive">
              {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${gaId}');`}
            </Script>
          </>
        )}
        <SessionProviderWrapper>
          <TopAdBanner banner={settings.topBanner} />
          <TopUtilityBar settings={settings} />
          <Header slogan={settings.slogan} isAdmin={isAdmin} />
          <HeaderBanner banner={settings.headerBanner} />
          <CategoryNav categories={categories} />
          <main className="mx-auto max-w-shell px-4">{children}</main>
          <Footer categories={categories} settings={settings} />
        </SessionProviderWrapper>
      </body>
    </html>
  );
}
