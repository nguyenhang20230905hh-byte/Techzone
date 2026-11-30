export function slugify(input: string): string {
  const map: Record<string, string> = {
    à: "a", á: "a", ạ: "a", ả: "a", ã: "a", â: "a", ầ: "a", ấ: "a", ậ: "a", ẩ: "a", ẫ: "a",
    ă: "a", ằ: "a", ắ: "a", ặ: "a", ẳ: "a", ẵ: "a",
    è: "e", é: "e", ẹ: "e", ẻ: "e", ẽ: "e", ê: "e", ề: "e", ế: "e", ệ: "e", ể: "e", ễ: "e",
    ì: "i", í: "i", ị: "i", ỉ: "i", ĩ: "i",
    ò: "o", ó: "o", ọ: "o", ỏ: "o", õ: "o", ô: "o", ồ: "o", ố: "o", ộ: "o", ổ: "o", ỗ: "o",
    ơ: "o", ờ: "o", ớ: "o", ợ: "o", ở: "o", ỡ: "o",
    ù: "u", ú: "u", ụ: "u", ủ: "u", ũ: "u", ư: "u", ừ: "u", ứ: "u", ự: "u", ử: "u", ữ: "u",
    ỳ: "y", ý: "y", ỵ: "y", ỷ: "y", ỹ: "y",
    đ: "d",
  };
  const lower = input.toLowerCase();
  const noDiacritics = lower
    .split("")
    .map((ch) => map[ch] ?? ch)
    .join("");
  return noDiacritics
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

export function estimateReadingMinutes(content: string): number {
  const words = content.trim().split(/\s+/).length;
  return Math.max(2, Math.round(words / 180));
}

// Server Vercel chạy giờ UTC — luôn hiển thị theo giờ Việt Nam, nếu không bài đăng
// trước 7h sáng sẽ bị hiện lùi một ngày.
const VN_TZ = "Asia/Ho_Chi_Minh";

const vnDateFormatter = new Intl.DateTimeFormat("vi-VN", {
  timeZone: VN_TZ,
  weekday: "long",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export function formatVietnameseDate(date: Date): string {
  const parts = vnDateFormatter.formatToParts(date);
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const year = parts.find((p) => p.type === "year")?.value ?? "";
  const capitalized = weekday.charAt(0).toUpperCase() + weekday.slice(1);
  return `${capitalized}, ${day}/${month}/${year}`;
}

export function formatShortDate(date: Date): string {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: VN_TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

export function timeAgo(date: Date): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return "Vừa xong";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} ngày trước`;
  return formatShortDate(date);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * Nội dung bài viết lưu dạng "markdown-lite":
 *  - Dòng bắt đầu bằng "## " => tiêu đề phụ (h2)
 *  - Dòng bắt đầu bằng "- " (liên tiếp) => danh sách
 *  - Các đoạn còn lại cách nhau bằng dòng trống => <p>
 *  - Dòng riêng dạng "![alt text](url)" => ảnh chèn giữa bài (xem IMAGE_LINE_RE)
 *  - Dòng riêng dạng "@[video: chú thích](url)" => video chèn giữa bài (xem VIDEO_LINE_RE).
 *    url là file video (mp4/webm...) đã tải lên, hoặc link YouTube / Vimeo.
 *  - Trong 1 đoạn văn/tiêu đề/gạch đầu dòng, "[nhãn](url)" => liên kết ra ngoài
 *    (xem parseInlineSegments) — khác cú pháp ảnh ở chỗ không có dấu "!" phía trước.
 * Hàm này tách thành các khối có cấu trúc để component render ra HTML an toàn
 * (không dùng dangerouslySetInnerHTML với nội dung người dùng nhập).
 */
export type ContentBlock =
  | { type: "heading"; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] }
  | { type: "image"; url: string; alt: string }
  | { type: "video"; url: string; caption: string };

// Dòng ảnh phải đứng riêng một dòng, dạng "![mô tả ảnh](url)" — mô tả có thể để trống.
// Khớp với markdown ảnh chuẩn để tương thích ngược nếu sau này đổi sang renderer khác.
const IMAGE_LINE_RE = /^!\[([^\]]*)\]\((\S+)\)$/;

// Dòng video đứng riêng một dòng: "@[video](url)" hoặc "@[video: chú thích](url)".
// Chỉ nhận url https:// hoặc "/uploads/..." (file lưu local khi chạy dev) — mọi
// scheme khác (javascript:, data:...) không khớp nên bị coi là đoạn văn thường.
const VIDEO_LINE_RE = /^@\[video(?:\s*:\s*([^\]]*))?\]\(((?:https:\/\/|\/uploads\/)\S+)\)$/i;

export function parseArticleContent(raw: string): ContentBlock[] {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const blocks: ContentBlock[] = [];
  let paragraphBuffer: string[] = [];
  let listBuffer: string[] = [];

  const flushParagraph = () => {
    if (paragraphBuffer.length) {
      blocks.push({ type: "paragraph", text: paragraphBuffer.join(" ").trim() });
      paragraphBuffer = [];
    }
  };
  const flushList = () => {
    if (listBuffer.length) {
      blocks.push({ type: "list", items: [...listBuffer] });
      listBuffer = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const imageMatch = line.match(IMAGE_LINE_RE);
    const videoMatch = line.match(VIDEO_LINE_RE);
    if (line.startsWith("## ")) {
      flushParagraph();
      flushList();
      blocks.push({ type: "heading", text: line.slice(3).trim() });
    } else if (videoMatch) {
      flushParagraph();
      flushList();
      blocks.push({ type: "video", caption: (videoMatch[1] || "").trim(), url: videoMatch[2].trim() });
    } else if (imageMatch) {
      flushParagraph();
      flushList();
      blocks.push({ type: "image", alt: imageMatch[1].trim(), url: imageMatch[2].trim() });
    } else if (line.startsWith("- ")) {
      flushParagraph();
      listBuffer.push(line.slice(2).trim());
    } else if (line === "") {
      flushParagraph();
      flushList();
    } else {
      flushList();
      paragraphBuffer.push(line);
    }
  }
  flushParagraph();
  flushList();
  return blocks;
}

export type InlineSegment = { type: "text"; text: string } | { type: "link"; text: string; url: string };

// "[nhãn hiển thị](https://...)" — chỉ nhận link http(s) để tránh chèn được
// "javascript:" hay các scheme khác có thể chạy mã khi người dùng bấm vào.
const INLINE_LINK_RE = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;

/**
 * Tách 1 đoạn văn bản (trong <p>, <h2> hoặc 1 mục <li>) thành các đoạn chữ
 * thường xen với liên kết, để component render ra <a> thật thay vì hiện
 * nguyên văn cú pháp "[chữ](link)". Không dùng dangerouslySetInnerHTML.
 */
export function parseInlineSegments(text: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  let lastIndex = 0;
  for (const match of text.matchAll(INLINE_LINK_RE)) {
    const index = match.index ?? 0;
    if (index > lastIndex) segments.push({ type: "text", text: text.slice(lastIndex, index) });
    segments.push({ type: "link", text: match[1], url: match[2] });
    lastIndex = index + match[0].length;
  }
  if (lastIndex < text.length) segments.push({ type: "text", text: text.slice(lastIndex) });
  return segments;
}

/** Lấy danh sách URL ảnh được chèn trong nội dung bài viết (không gồm ảnh bìa riêng). */
export function extractContentImageUrls(raw: string): string[] {
  return parseArticleContent(raw)
    .filter((b): b is Extract<ContentBlock, { type: "image" }> => b.type === "image")
    .map((b) => b.url);
}

/**
 * URL của mọi file media (ảnh + video) chèn trong nội dung — dùng để dọn file
 * trên Vercel Blob khi sửa/xoá bài. Link YouTube/Vimeo không phải file của mình
 * nên bị loại (không có gì để xoá, và cũng không được phép xoá).
 */
export function extractContentMediaUrls(raw: string): string[] {
  const urls: string[] = [];
  for (const b of parseArticleContent(raw)) {
    if (b.type === "image") urls.push(b.url);
    else if (b.type === "video" && getVideoEmbed(b.url).kind === "file") urls.push(b.url);
  }
  return urls;
}

export type VideoEmbed =
  | { kind: "youtube"; src: string }
  | { kind: "vimeo"; src: string }
  | { kind: "file"; src: string };

/**
 * Nhận diện nguồn video. YouTube/Vimeo => trả về địa chỉ nhúng (iframe) chuẩn,
 * dựng lại từ ID đã kiểm tra — KHÔNG dùng nguyên URL người nhập làm src của
 * iframe. Các URL còn lại coi là file video trực tiếp (thẻ <video>).
 */
export function getVideoEmbed(url: string): VideoEmbed {
  try {
    const u = new URL(url, "https://placeholder.invalid");
    const host = u.hostname.replace(/^www\./, "").replace(/^m\./, "");
    const ytId = (id: string | null | undefined) => (id && /^[\w-]{11}$/.test(id) ? id : null);

    if (host === "youtu.be") {
      const id = ytId(u.pathname.slice(1).split("/")[0]);
      if (id) return { kind: "youtube", src: `https://www.youtube-nocookie.com/embed/${id}` };
    }
    if (host === "youtube.com" || host === "youtube-nocookie.com") {
      const parts = u.pathname.split("/").filter(Boolean);
      const id =
        u.pathname === "/watch"
          ? ytId(u.searchParams.get("v"))
          : ["embed", "shorts", "live"].includes(parts[0])
          ? ytId(parts[1])
          : null;
      if (id) return { kind: "youtube", src: `https://www.youtube-nocookie.com/embed/${id}` };
    }
    if (host === "vimeo.com" || host === "player.vimeo.com") {
      const id = u.pathname.split("/").filter(Boolean).find((seg) => /^\d+$/.test(seg));
      if (id) return { kind: "vimeo", src: `https://player.vimeo.com/video/${id}` };
    }
  } catch {
    // URL lỗi -> coi như file trực tiếp
  }
  return { kind: "file", src: url };
}

/**
 * Cắt bài viết ở khoảng N từ đầu cho phần xem trước khi dính paywall.
 *  - Cắt theo từng dòng nên giữ nguyên xuống dòng/đoạn/tiêu đề (trước đây nối
 *    mọi thứ thành 1 đoạn duy nhất làm vỡ định dạng).
 *  - Dòng VIDEO luôn bị bỏ khỏi bản xem trước: URL video là nội dung trả phí, để
 *    lọt vào HTML là người chưa có Premium xem được video.
 *  - Không bao giờ để lại cú pháp link "[nhãn](url" dang dở ở điểm cắt.
 */
export function truncateContent(raw: string, wordLimit = 120): string {
  const lines = raw.replace(/\r\n/g, "\n").trim().split("\n");
  const out: string[] = [];
  let count = 0;

  for (const line of lines) {
    const t = line.trim();
    // Bỏ MỌI dòng bắt đầu bằng "@[video" (kể cả dòng gõ sai cú pháp/URL không hợp lệ,
    // vốn sẽ hiện ra dưới dạng chữ thô kèm URL) — không để lộ URL video trả phí.
    if (/^@\[video/i.test(t)) continue;
    if (IMAGE_LINE_RE.test(t)) {
      out.push(line);
      continue;
    }
    const words = t ? t.split(/\s+/) : [];
    if (count + words.length <= wordLimit) {
      out.push(line);
      count += words.length;
      continue;
    }

    // Điểm cắt rơi vào dòng này.
    let partial = words.slice(0, Math.max(0, wordLimit - count)).join(" ");
    const lastLinkStart = partial.lastIndexOf("[");
    if (lastLinkStart !== -1 && !partial.slice(lastLinkStart).includes(")")) {
      partial = partial.slice(0, lastLinkStart).trim();
    }
    out.push(partial ? partial + "…" : "…");
    return out.join("\n");
  }

  return out.join("\n");
}
