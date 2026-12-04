// 트렌딩 API 입력 검증 및 스토어 메모리 상한 테스트
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  parseRecordBody, parsePeriod, parseFilterCategory, MAX_QUERY_LENGTH,
} from "../src/lib/trending/validation.ts";
import {
  TrendingStore, MAX_TOPICS, MAX_RELATED_QUERIES, MAX_TIMESTAMPS,
} from "../src/lib/trending/store.ts";

describe("parseRecordBody: 검색어 기록 요청 검증", () => {
  test("정상 요청 허용 + 카테고리 기본값 trend", () => {
    const r = parseRecordBody({ query: "  리액트   19  " });
    assert.deepEqual(r, { ok: true, value: { query: "리액트 19", category: "trend" } });
  });

  test("허용된 카테고리 통과", () => {
    for (const c of ["ai", "code", "business", "academic", "trend"]) {
      assert.equal(parseRecordBody({ query: "테스트", category: c }).ok, true, c);
    }
  });

  const invalid = [
    ["객체가 아닌 본문", null],
    ["배열 본문", ["a"]],
    ["문자열 본문", "query"],
    ["query 누락", {}],
    ["query 숫자", { query: 12345 }],
    ["query 객체", { query: { $gt: "" } }],
    ["1글자", { query: "a" }],
    ["공백만", { query: "     " }],
    ["제어문자만", { query: "\u0000\u0001\n\t" }],
    ["최대 길이 초과", { query: "가".repeat(MAX_QUERY_LENGTH + 1) }],
    ["카테고리 all(필터 전용)", { query: "테스트", category: "all" }],
    ["알 수 없는 카테고리", { query: "테스트", category: "hack" }],
    ["카테고리 숫자", { query: "테스트", category: 1 }],
    ["프로토타입 오염 시도", { query: "테스트", category: "__proto__" }],
  ];
  for (const [name, body] of invalid) {
    test(`거부: ${name}`, () => assert.equal(parseRecordBody(body).ok, false));
  }

  test("최대 길이 정확히 허용", () => {
    assert.equal(parseRecordBody({ query: "가".repeat(MAX_QUERY_LENGTH) }).ok, true);
  });

  test("이모지는 1자로 계산", () => {
    assert.equal(parseRecordBody({ query: "😀".repeat(MAX_QUERY_LENGTH) }).ok, true);
  });

  test("제어문자·제로폭 문자 제거", () => {
    const r = parseRecordBody({ query: "딥​시크\n\tAPI" });
    assert.equal(r.ok, true);
    assert.equal(r.value.query, "딥 시크 API");
  });
});

describe("GET 쿼리 파라미터 검증", () => {
  test("period 기본값과 허용값", () => {
    assert.deepEqual(parsePeriod(null), { ok: true, value: "24h" });
    for (const p of ["1h", "24h", "7d"]) assert.equal(parsePeriod(p).ok, true);
  });
  test("period 잘못된 값 거부", () => {
    for (const p of ["30d", "1H", "24h ", "<script>"]) assert.equal(parsePeriod(p).ok, false, p);
  });
  test("category 기본값 all, 잘못된 값 거부", () => {
    assert.deepEqual(parseFilterCategory(null), { ok: true, value: "all" });
    assert.equal(parseFilterCategory("code").ok, true);
    assert.equal(parseFilterCategory("evil").ok, false);
  });
});

describe("TrendingStore: 메모리 상한", () => {
  test("서로 다른 검색어를 대량 기록해도 토픽 수가 상한을 넘지 않음", () => {
    const store = new TrendingStore();
    for (let i = 0; i < MAX_TOPICS + 200; i++) {
      store.recordQuery(`zq${i}x${i * 7919}`, "trend");
    }
    assert.ok(store.size <= MAX_TOPICS, `size=${store.size}`);
  });

  test("상한 도달 후에는 1개씩만 교체되어 정확히 상한을 유지 (전체 초기화되지 않음)", () => {
    const store = new TrendingStore();
    for (let i = 0; i < MAX_TOPICS + 50; i++) {
      store.recordQuery(`zq${i}x${i * 7919}`, "trend");
    }
    assert.equal(store.size, MAX_TOPICS);
    // 랭킹 조회도 정상 동작
    const { items } = store.getTrending("1h", "all");
    assert.ok(items.length > 0 && items.length <= 15);
  });

  test("한 토픽의 연관 검색어·이벤트 수 상한", () => {
    const store = new TrendingStore();
    let rec;
    for (let i = 0; i < MAX_TIMESTAMPS + 100; i++) {
      // 시드 토픽(react 19)에 병합되는 변형 검색어
      rec = store.recordQuery(`react 19 ${i % 50}`, "code");
    }
    assert.ok(rec.rawCount <= MAX_TIMESTAMPS, `rawCount=${rec.rawCount}`);
    assert.ok(rec.relatedQueries.length <= 5);
  });

  test("기록 결과는 정상 랭킹 조회에 반영됨", () => {
    const store = new TrendingStore();
    store.recordQuery("스모크 테스트 고유 검색어", "trend");
    const { items } = store.getTrending("1h", "trend");
    assert.ok(items.some((it) => it.canonicalKeyword === "스모크 테스트 고유 검색어"));
  });
});

test("MAX_RELATED_QUERIES 값이 합리적임", () => {
  assert.ok(MAX_RELATED_QUERIES >= 5);
});
