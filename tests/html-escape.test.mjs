import { test } from "node:test";
import assert from "node:assert/strict";
import { escapeHtml, safeHrefAttr } from "../src/lib/security/html-escape.ts";

test("escapeHtml: 태그와 따옴표를 문자로 바꾼다", () => {
  assert.equal(
    escapeHtml(`</title><script>alert("x")</script>`),
    "&lt;/title&gt;&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;",
  );
  assert.equal(escapeHtml(`a' onerror='b`), "a&#39; onerror=&#39;b");
  assert.equal(escapeHtml("`x`"), "&#96;x&#96;");
});

test("escapeHtml: &는 먼저 바뀌어 이중 해석되지 않는다", () => {
  assert.equal(escapeHtml("&lt;b&gt;"), "&amp;lt;b&amp;gt;");
});

test("escapeHtml: 일반 한국어 텍스트와 빈 값", () => {
  assert.equal(escapeHtml("오늘 날씨 어때?"), "오늘 날씨 어때?");
  assert.equal(escapeHtml(undefined), "");
  assert.equal(escapeHtml(null), "");
});

test("safeHrefAttr: http(s) 주소는 허용", () => {
  assert.equal(safeHrefAttr("https://example.com/a?b=1&c=2"), "https://example.com/a?b=1&amp;c=2");
  assert.equal(safeHrefAttr("http://example.com"), "http://example.com/");
});

test("safeHrefAttr: 속성 탈출 시도는 인코딩되어 무력화", () => {
  const out = safeHrefAttr(`https://example.com/"onmouseover="alert(1)`);
  assert.ok(out);
  assert.ok(!out.includes('"'));
});

test("safeHrefAttr: 위험한 스킴과 우회 시도는 거부", () => {
  for (const bad of [
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    " javascript:alert(1)",
    "java\tscript:alert(1)",
    "java\nscript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "#",
    "/relative/path",
    "",
    null,
    undefined,
  ]) {
    assert.equal(safeHrefAttr(bad), null, `허용되면 안 됨: ${String(bad)}`);
  }
});
