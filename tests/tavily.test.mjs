// Tavily 검색 요청 구성·응답 정리·인용 번호 테스트
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  buildTavilyRequest, normalizeTavilyResponse, CitationRegistry, toVideo, searchFailure,
  FOCUS_DOMAINS, MAX_CONTENT_CHARS,
} from "../src/lib/search/tavily.ts";
import { orderSourcesForCitation } from "../src/lib/search/citations.ts";

describe("buildTavilyRequest: 요청 본문", () => {
  test("일반 모드: basic 깊이, 결과 5개, 출처당 3문단, 게시일 포함", () => {
    const b = buildTavilyRequest("react 19", { focusMode: "all", isProMode: false });
    assert.equal(b.search_depth, "basic");
    assert.equal(b.max_results, 5);
    assert.equal(b.chunks_per_source, 3);
    assert.equal(b.include_published_date, true);
    assert.equal(b.topic, "general");
    assert.equal(b.include_domains, undefined);
  });

  test("프로 모드: advanced 깊이, 결과 8개", () => {
    const b = buildTavilyRequest("react 19", { focusMode: "all", isProMode: true });
    assert.equal(b.search_depth, "advanced");
    assert.equal(b.max_results, 8);
  });

  test("검색어에 site: 문법을 붙이지 않고 include_domains(prefer) 사용", () => {
    for (const mode of ["academic", "code", "social"]) {
      const b = buildTavilyRequest("질문", { focusMode: mode, isProMode: false });
      assert.equal(b.query, "질문", mode);
      assert.deepEqual(b.include_domains, FOCUS_DOMAINS[mode], mode);
      assert.equal(b.include_domains_mode, "prefer", mode);
    }
  });

  test("한국어 질문은 country=south korea, 영어 질문은 지정 안 함", () => {
    assert.equal(buildTavilyRequest("최신 아이폰", { focusMode: "all", isProMode: false }).country, "south korea");
    assert.equal(buildTavilyRequest("latest iphone", { focusMode: "all", isProMode: false }).country, undefined);
  });

  test("뉴스 토픽에서는 country를 보내지 않음 (Tavily 규칙: general 전용)", () => {
    const b = buildTavilyRequest("IT 뉴스", { focusMode: "all", isProMode: false, topic: "news" });
    assert.equal(b.topic, "news");
    assert.equal(b.country, undefined);
  });

  test("최신성 필터: 허용 값만 time_range로 전달", () => {
    assert.equal(buildTavilyRequest("q", { focusMode: "all", isProMode: false, recency: "week" }).time_range, "week");
    assert.equal(buildTavilyRequest("q", { focusMode: "all", isProMode: false, recency: "decade" }).time_range, undefined);
  });
});

describe("CitationRegistry: 인용 번호", () => {
  test("새 URL은 1부터 순서대로, 같은 URL은 같은 번호", () => {
    const r = new CitationRegistry();
    assert.equal(r.numberFor("https://a.com"), 1);
    assert.equal(r.numberFor("https://b.com"), 2);
    assert.equal(r.numberFor("https://a.com"), 1);
    assert.equal(r.numberFor("https://c.com"), 3);
    assert.equal(r.size, 3);
  });
});

describe("normalizeTavilyResponse: 응답 정리", () => {
  const sample = {
    results: [
      { title: "아이폰 17 출시", url: "https://www.news.example.kr/a", content: "애플이 아이폰 17을 공개했다", published_date: "Tue, 09 Sep 2026 17:00:00 GMT", score: 0.9 },
      { title: "iPhone 17 review", url: "https://review.example.com/b", content: "The iPhone 17 is..." },
      { title: "중복", url: "https://www.news.example.kr/a", content: "중복 결과" },
      { title: "잘못된 URL", url: "javascript:alert(1)", content: "x" },
      { title: "영상", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", content: "영상 설명" },
    ],
    images: ["https://img.example.com/1.jpg", { url: "https://img.example.com/2.jpg", description: "설명" }, { url: "data:image/png;base64,xx" }],
  };

  test("결과마다 인용 번호·사이트·게시일·해외 여부를 붙이고 중복·비정상 URL 제거", () => {
    const { results } = normalizeTavilyResponse(sample, new CitationRegistry());
    assert.deepEqual(results.map((r) => r.citation), [1, 2, 3]);
    assert.equal(results[0].site, "news.example.kr");
    assert.equal(results[0].publishedDate, "Tue, 09 Sep 2026 17:00:00 GMT");
    assert.equal(results[0].isGlobal, false);
    assert.equal(results[1].isGlobal, true);
    assert.equal(results[1].publishedDate, undefined);
  });

  test("두 번째 검색은 번호를 이어서 매기고, 이미 나온 URL은 처음 번호 재사용", () => {
    const reg = new CitationRegistry();
    normalizeTavilyResponse(sample, reg); // 1~3 사용
    const second = normalizeTavilyResponse({
      results: [
        { title: "새 결과", url: "https://new.example.com", content: "..." },
        { title: "이미 나온 결과", url: "https://review.example.com/b", content: "..." },
      ],
    }, reg);
    assert.deepEqual(second.results.map((r) => r.citation), [4, 2]);
  });

  test("본문은 상한 글자 수로 자름", () => {
    const { results } = normalizeTavilyResponse(
      { results: [{ title: "t", url: "https://x.com", content: "가".repeat(MAX_CONTENT_CHARS + 100) }] },
      new CitationRegistry(),
    );
    assert.ok(results[0].content.length <= MAX_CONTENT_CHARS + 2);
  });

  test("YouTube 결과는 영상 카드로, 이미지는 http(s)만 남김", () => {
    const { videos, images } = normalizeTavilyResponse(sample, new CitationRegistry());
    assert.equal(videos.length, 1);
    assert.equal(videos[0].embedUrl, "https://www.youtube.com/embed/dQw4w9WgXcQ");
    assert.deepEqual(images.map((i) => i.url), ["https://img.example.com/1.jpg", "https://img.example.com/2.jpg"]);
  });

  test("비정상 응답에도 오류 없이 빈 결과", () => {
    for (const bad of [null, undefined, "x", 42, { results: "nope" }, { results: [null, 1, "s"] }]) {
      const r = normalizeTavilyResponse(bad, new CitationRegistry());
      assert.deepEqual(r.results, []);
    }
  });
});

describe("toVideo: 영상 URL 판별", () => {
  test("youtu.be 단축 주소", () => {
    assert.equal(toVideo("https://youtu.be/dQw4w9WgXcQ?t=3", "t", "d")?.embedUrl, "https://www.youtube.com/embed/dQw4w9WgXcQ");
  });
  test("Vimeo 숫자 ID", () => {
    assert.equal(toVideo("https://vimeo.com/123456", "t", "d")?.embedUrl, "https://player.vimeo.com/video/123456");
  });
  test("영상이 아닌 주소, 비정상 ID는 null", () => {
    assert.equal(toVideo("https://example.com/watch?v=abc", "t", "d"), null);
    assert.equal(toVideo("https://www.youtube.com/watch?v=<script>", "t", "d"), null);
    assert.equal(toVideo("not a url", "t", "d"), null);
  });
});

test("searchFailure: 가짜 결과 없이 실패 사유를 전달", () => {
  const f = searchFailure("시간 초과");
  assert.deepEqual(f.results, []);
  assert.ok(f.error.includes("시간 초과"));
});

describe("orderSourcesForCitation: 화면 출처 순서", () => {
  test("인용 번호 순으로 정렬 (병렬 검색으로 도착 순서가 섞여도 [n]과 일치)", () => {
    const ordered = orderSourcesForCitation([
      { url: "https://c", citation: 3 }, { url: "https://a", citation: 1 }, { url: "https://b", citation: 2 },
    ]);
    assert.deepEqual(ordered.map((s) => s.url), ["https://a", "https://b", "https://c"]);
  });

  test("URL 중복 제거", () => {
    const ordered = orderSourcesForCitation([
      { url: "https://a", citation: 1 }, { url: "https://a", citation: 1 }, { url: "https://b", citation: 2 },
    ]);
    assert.equal(ordered.length, 2);
  });

  test("번호가 없는 예전 기록은 도착 순서 유지", () => {
    const ordered = orderSourcesForCitation([{ url: "https://z" }, { url: "https://a" }]);
    assert.deepEqual(ordered.map((s) => s.url), ["https://z", "https://a"]);
  });
});
