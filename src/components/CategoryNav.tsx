"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import SearchBox from "@/components/SearchBox";

export type NavSubCategory = { slug: string; name: string };
export type NavCategory = { slug: string; name: string; children?: NavSubCategory[] };

export default function CategoryNav({ categories }: { categories: NavCategory[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const links = [{ slug: "", name: "Trang chủ" }, ...categories];

  return (
    <nav className="sticky top-0 z-40 border-b border-line bg-white">
      <div className="mx-auto flex max-w-shell items-center gap-4 px-4">
        <button
          className="flex items-center py-3 md:hidden"
          onClick={() => setOpen((v) => !v)}
          aria-label="Mở menu chuyên mục"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path
              d="M3 6h18M3 12h18M3 18h18"
              stroke="#0b1e3d"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </button>

        {/* Không dùng overflow ở đây: menu con là phần tử absolute, overflow sẽ cắt mất nó. */}
        <ul className="hidden items-center gap-1 md:flex">
          {links.map((c) => {
            const href = c.slug ? `/category/${c.slug}` : "/";
            const kids = c.children ?? [];
            const isActive = c.slug
              ? pathname?.startsWith(`/category/${c.slug}`) ||
                kids.some((k) => pathname?.startsWith(`/category/${k.slug}`))
              : pathname === "/";
            return (
              // group: menu con chỉ hiện khi rê chuột vào mục lớn (hoặc khi tab bàn phím vào trong nó).
              <li key={c.slug || "home"} className="group relative">
                <Link
                  href={href}
                  className={`block whitespace-nowrap border-b-2 px-3 py-3 text-sm font-semibold transition ${
                    isActive
                      ? "border-electric text-electric"
                      : "border-transparent text-ink/80 group-hover:border-electric/40 group-hover:text-electric"
                  }`}
                >
                  {c.name}
                </Link>
                {kids.length > 0 && (
                  <ul className="invisible absolute left-0 top-full z-50 min-w-[230px] rounded-b border border-t-2 border-line border-t-electric bg-white py-1.5 opacity-0 shadow-lg transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
                    {kids.map((k) => {
                      const kidActive = pathname?.startsWith(`/category/${k.slug}`);
                      return (
                        <li key={k.slug}>
                          <Link
                            href={`/category/${k.slug}`}
                            className={`block whitespace-nowrap px-4 py-2 text-sm transition hover:bg-mist hover:text-electric ${
                              kidActive ? "font-semibold text-electric" : "text-ink/80"
                            }`}
                          >
                            {k.name}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>

        <div className="flex flex-1 items-center justify-end gap-3 py-2 md:py-0">
          <SearchBox />
        </div>
      </div>

      {open && (
        <div className="border-t border-line bg-white px-4 py-2 md:hidden">
          <ul className="flex flex-col">
            {links.map((c) => {
              const href = c.slug ? `/category/${c.slug}` : "/";
              const kids = c.children ?? [];
              return (
                <li key={c.slug || "home-m"} className="border-b border-line">
                  <Link
                    href={href}
                    onClick={() => setOpen(false)}
                    className="block py-2.5 text-sm font-medium text-ink/85"
                  >
                    {c.name}
                  </Link>
                  {kids.length > 0 && (
                    <ul className="mb-2 ml-3 border-l border-line pl-3">
                      {kids.map((k) => (
                        <li key={k.slug}>
                          <Link
                            href={`/category/${k.slug}`}
                            onClick={() => setOpen(false)}
                            className="block py-1.5 text-sm text-ink/65"
                          >
                            {k.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </nav>
  );
}
