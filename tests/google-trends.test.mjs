// Google 트렌드 RSS 수집·캐시·표시 형식 변환 테스트 (네트워크 없이 가짜 RSS 사용)
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  parseGoogleTrendsRss, parseTraffic, decodeXmlEntities, safeHttpUrl, attachRankDeltas, rankByTraffic,
  LiveTrendsCache, LIVE_TRENDS_TTL_MS, LIVE_TRENDS_RETRY_MS,
} from "../src/lib/trending/google-trends.ts";
import {
  fromLiveTrend, fromClusteredKeyword, formatTrafficLabel, magnitudePercent, formatRelativeTime,
} from "../src/lib/trending/display.ts";

function item({ title, traffic = "1000+", pubDate = "Thu, 10 Dec 2026 19:20:00 -0800", news = [], picture = "" }) {
  const newsXml = news
    .map(
      (n) => `<ht:news_item>
        <ht:news_item_title>${n.title}</ht:news_item_title>
        <ht:news_item_snippet/>
        <ht:news_item_url>${n.url}</ht:news_item_url>
        <ht:news_item_picture>${n.picture ?? ""}</ht:news_item_picture>
        <ht:news_item_source>${n.source ?? "테스트일보"}</ht:news_item_source>
      </ht:news_item>`,
    )
    .join("");
  return `<item>
    <title>${title}</title>
    <ht:approx_traffic>${traffic}</ht:approx_traffic>
    <description/>
    <link>https://trends.google.com/trending/rss?geo=KR</link>
    <pubDate>${pubDate}</pubDate>
    <ht:picture>${picture}</ht:picture>
    <ht:picture_source>테스트일보</ht:picture_source>
    ${newsXml}
  </item>`;
}

function rss(...items) {
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Daily Search Trends</title>${items.join("")}</channel></rss>`;
}

describe("parseGoogleTrendsRss", () => {
  test("제목·검색량·시각·이미지·뉴스를 읽는다", () => {
    const [t] = parseGoogleTrendsRss(rss(item({
      title: "테스트 키워드",
      traffic: "2000+",
      picture: "https://encrypted-tbn1.gstatic.com/images?q=tbn:abc",
      news: [{ title: "기사 &apos;제목&apos; &amp; 부제", url: "https://news.example.com/a?x=1&amp;y=2", source: "가상뉴스" }],
    })));
    assert.equal(t.title, "테스트 키워드");
    assert.equal(t.trafficLabel, "2000+");
    assert.equal(t.traffic, 2000);
    assert.equal(t.startedAt, Date.parse("Thu, 10 Dec 2026 19:20:00 -0800"));
    assert.equal(t.picture, "https://encrypted-tbn1.gstatic.com/images?q=tbn:abc");
    assert.equal(t.news.length, 1);
    assert.equal(t.news[0].title, "기사 '제목' & 부제");
    assert.equal(t.news[0].url, "https://news.example.com/a?x=1&y=2");
    assert.equal(t.news[0].source, "가상뉴스");
    assert.equal(t.news[0].picture, null);
  });

  test("위험한 주소(javascript:, data:)의 뉴스는 버리고 이미지도 비운다", () => {
    const [t] = parseGoogleTrendsRss(rss(item({
      title: "주소 검사",
      picture: "javascript:alert(1)",
      news: [
        { title: "나쁜 링크", url: "javascript:alert(1)" },
        { title: "데이터 링크", url: "data:text/html,<b>x</b>" },
        { title: "정상 링크", url: "https://ok.example.com/" },
      ],
    })));
    assert.equal(t.picture, null);
    assert.deepEqual(t.news.map((n) => n.title), ["정상 링크"]);
  });

  test("제목 안의 태그·제어문자는 제거, 빈 제목과 중복 제목은 건너뜀", () => {
    const items = parseGoogleTrendsRss(rss(
      item({ title: "&lt;b&gt;굵게&lt;/b&gt;\u0007 키워드" }),
      item({ title: "   " }),
      item({ title: "중복" }),
      item({ title: "중복" }),
    ));
    assert.deepEqual(items.map((i) => i.title), ["굵게 키워드", "중복"]);
  });

  test("뉴스는 항목당 최대 3개, 항목은 최대 20개", () => {
    const news = Array.from({ length: 5 }, (_, i) => ({ title: `기사${i}`, url: `https://n.example.com/${i}` }));
    const [first] = parseGoogleTrendsRss(rss(item({ title: "뉴스 많음", news })));
    assert.equal(first.news.length, 3);
    const many = parseGoogleTrendsRss(rss(...Array.from({ length: 30 }, (_, i) => item({ title: `키워드${i}` }))));
    assert.equal(many.length, 20);
  });

  test("CDATA 제목과 잘못된 날짜 처리", () => {
    const [t] = parseGoogleTrendsRss(rss(item({ title: "<![CDATA[씨데이터 제목]]>", pubDate: "날짜 아님" })));
    assert.equal(t.title, "씨데이터 제목");
    assert.equal(t.startedAt, null);
  });

  test("항목이 없거나 깨진 문서는 빈 목록", () => {
    assert.deepEqual(parseGoogleTrendsRss(""), []);
    assert.deepEqual(parseGoogleTrendsRss("<html>오류 페이지</html>"), []);
  });
});

describe("보조 함수", () => {
  test("parseTraffic: 다양한 표기", () => {
    assert.equal(parseTraffic("100+"), 100);
    assert.equal(parseTraffic("2,000+"), 2000);
    assert.equal(parseTraffic("200K+"), 200000);
    assert.equal(parseTraffic("1M+"), 1000000);
    assert.equal(parseTraffic("1만+"), 10000);
    assert.equal(parseTraffic(""), 0);
  });

  test("decodeXmlEntities: 숫자·이름 엔티티, 알 수 없는 엔티티는 그대로", () => {
    assert.equal(decodeXmlEntities("&#39;a&#x27; &lt;&gt; &unknown;"), "'a' <> &unknown;");
    assert.equal(decodeXmlEntities("&#0;&#99999999;"), "");
  });

  test("safeHttpUrl: http/https만 허용", () => {
    assert.equal(safeHttpUrl("https://a.example.com/x"), "https://a.example.com/x");
    assert.equal(safeHttpUrl("JAVASCRIPT:alert(1)"), null);
    assert.equal(safeHttpUrl("ftp://a.example.com"), null);
    assert.equal(safeHttpUrl("상대/경로"), null);
    assert.equal(safeHttpUrl("https://a.example.com/" + "x".repeat(3000)), null);
  });

  test("rankByTraffic: 검색량 많은 순, 같으면 최근에 뜬 순 (RSS의 시각순 정렬을 바로잡음)", () => {
    const t = (title, traffic, startedAt) => ({ title, trafficLabel: "", traffic, startedAt, picture: null, news: [] });
    const rssOrder = [t("최신 100", 100, 300), t("최신 2000", 2000, 300), t("이전 100", 100, 200), t("이전 10000", 10000, 100), t("시각 없음 100", 100, null)];
    assert.deepEqual(
      rankByTraffic(rssOrder).map((i) => i.title),
      ["이전 10000", "최신 2000", "최신 100", "이전 100", "시각 없음 100"],
    );
    assert.equal(rssOrder[0].title, "최신 100", "원본 배열은 바꾸지 않음");
  });

  test("attachRankDeltas: 첫 수집은 변동 없음, 이후 상승·하락·신규·유지", () => {
    const list = ["가", "나", "다", "라"].map((title) => ({ title, trafficLabel: "", traffic: 0, startedAt: null, picture: null, news: [] }));
    assert.equal(attachRankDeltas(list, new Map())[0].rankDelta, undefined);
    const prev = new Map([["나", 1], ["가", 2], ["다", 3]]);
    const result = attachRankDeltas(list, prev).map((i) => i.rankDelta);
    assert.deepEqual(result[0], { type: "up", amount: 1, previousRank: 2 });
    assert.deepEqual(result[1], { type: "down", amount: 1, previousRank: 1 });
    assert.deepEqual(result[2], { type: "same", amount: 0, previousRank: 3 });
    assert.deepEqual(result[3], { type: "new", amount: 0, previousRank: null });
  });
});

describe("LiveTrendsCache: 1시간 캐시와 실패 처리", () => {
  const trend = (title) => ({ title, trafficLabel: "100+", traffic: 100, startedAt: null, picture: null, news: [] });

  test("만료 전에는 다시 불러오지 않고, 만료 후 다시 불러와 순위 변동을 붙인다", async () => {
    let calls = 0;
    const responses = [[trend("A"), trend("B")], [trend("B"), trend("A"), trend("C")]];
    const cache = new LiveTrendsCache(async () => responses[calls++]);
    const first = await cache.get(1000);
    assert.equal(calls, 1);
    assert.equal(first.fetchedAt, 1000);
    await cache.get(1000 + LIVE_TRENDS_TTL_MS - 1);
    assert.equal(calls, 1);
    const second = await cache.get(1000 + LIVE_TRENDS_TTL_MS);
    assert.equal(calls, 2);
    assert.deepEqual(second.items.map((i) => i.rankDelta.type), ["up", "down", "new"]);
  });

  test("실패하면 이전 결과를 유지하고 5분 뒤에 재시도", async () => {
    let calls = 0;
    const cache = new LiveTrendsCache(async () => {
      calls++;
      if (calls === 2) throw new Error("네트워크 오류");
      return [trend(`T${calls}`)];
    });
    const originalWarn = console.warn;
    console.warn = () => {};
    try {
      await cache.get(0);
      const failed = await cache.get(LIVE_TRENDS_TTL_MS);
      assert.equal(calls, 2);
      assert.deepEqual(failed.items.map((i) => i.title), ["T1"]);
      assert.equal(failed.fetchedAt, 0);
      await cache.get(LIVE_TRENDS_TTL_MS + LIVE_TRENDS_RETRY_MS - 1);
      assert.equal(calls, 2);
      const recovered = await cache.get(LIVE_TRENDS_TTL_MS + LIVE_TRENDS_RETRY_MS);
      assert.equal(calls, 3);
      assert.deepEqual(recovered.items.map((i) => i.title), ["T3"]);
    } finally {
      console.warn = originalWarn;
    }
  });

  test("동시에 여러 요청이 와도 한 번만 불러옴", async () => {
    let calls = 0;
    const cache = new LiveTrendsCache(async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 10));
      return [trend("X")];
    });
    const results = await Promise.all([cache.get(0), cache.get(0), cache.get(0)]);
    assert.equal(calls, 1);
    assert.ok(results.every((r) => r.items.length === 1));
  });

  test("처음부터 실패하면 빈 목록과 fetchedAt null", async () => {
    const originalWarn = console.warn;
    console.warn = () => {};
    try {
      const cache = new LiveTrendsCache(async () => { throw new Error("차단"); });
      assert.deepEqual(await cache.get(0), { items: [], fetchedAt: null });
    } finally {
      console.warn = originalWarn;
    }
  });
});

describe("표시 형식 변환 (display.ts)", () => {
  test("Google 트렌드 → 공통 형식: 검색량 문구·대표 이미지·요약", () => {
    const d = fromLiveTrend({
      title: "키워드", trafficLabel: "20000+", traffic: 20000, startedAt: 5, picture: null,
      news: [{ title: "첫 기사", url: "https://n.example.com", source: "가상", picture: "https://img.example.com/1.jpg" }],
    });
    assert.equal(d.source, "google");
    assert.equal(d.countLabel, "20,000+ 검색");
    assert.equal(d.picture, "https://img.example.com/1.jpg");
    assert.equal(d.summary, "첫 기사");
    assert.deepEqual(d.sparkline, []);
  });

  test("자체 랭킹 → 공통 형식", () => {
    const d = fromClusteredKeyword({
      canonicalKeyword: "K", normalizedKey: "k", relatedQueries: ["r"], rawCount: 1234, trendingScore: 1, velocityScore: 1,
      category: "ai", status: "hot", aiSummary: "요약", lastSearchedAt: 0, rankDelta: { type: "same", amount: 0 },
      sparkline: [1, 2], growthRate: 10, isDemo: true,
    });
    assert.equal(d.countLabel, "1,234회 검색");
    assert.equal(d.isHot, true);
    assert.equal(d.isDemo, true);
    assert.equal(d.category, "ai");
  });

  test("formatTrafficLabel / magnitudePercent / formatRelativeTime", () => {
    assert.equal(formatTrafficLabel("100+"), "100+");
    assert.equal(formatTrafficLabel("1000000+"), "1,000,000+");
    assert.equal(magnitudePercent(1000, 1000), 100);
    assert.ok(magnitudePercent(100, 1000) > 30, "로그 척도라 작은 값도 보임");
    assert.equal(magnitudePercent(0, 1000), 6);
    assert.equal(formatRelativeTime(0, 30_000), "방금");
    assert.equal(formatRelativeTime(0, 12 * 60_000), "12분 전");
    assert.equal(formatRelativeTime(0, 3 * 3_600_000), "3시간 전");
    assert.equal(formatRelativeTime(0, 50 * 3_600_000), "2일 전");
    assert.equal(formatRelativeTime(10_000, 0), "방금");
  });
});
