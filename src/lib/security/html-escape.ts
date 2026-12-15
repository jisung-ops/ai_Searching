/**
 * 문자열로 HTML을 조립할 때(인쇄용 문서 등) 쓰는 이스케이프 도구.
 * 사용자 질문·검색 결과 제목처럼 외부에서 온 텍스트는 반드시 이 함수를 거쳐야 한다.
 */

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
  "`": "&#96;",
};

/** 텍스트를 HTML 본문·속성값 어디에 넣어도 태그나 속성으로 해석되지 않게 바꾼다. */
export function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"'`]/g, (ch) => HTML_ESCAPES[ch]);
}

/**
 * 링크 주소로 써도 안전한지 검사한다. http(s)만 허용하고,
 * javascript:·data: 등 다른 스킴이나 해석할 수 없는 주소는 null을 돌려준다.
 * 돌려준 값은 속성에 넣을 수 있도록 이미 이스케이프되어 있다.
 */
export function safeHrefAttr(raw: string | null | undefined): string | null {
  if (!raw) return null;
  // 제어문자·공백을 끼워 넣은 스킴 우회("java\tscript:")를 막기 위해 먼저 제거한다.
  const trimmed = raw.replace(/[\p{Cc}\s]+/gu, "");
  if (!trimmed) return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  return escapeHtml(url.href);
}
