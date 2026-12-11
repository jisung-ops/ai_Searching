// 질문 속 시간 표현으로 검색 기간·뉴스 토픽을 추론하는 로직 테스트
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { inferSearchScope, mergeSearchScope } from "../src/lib/search/recency.ts";

describe("inferSearchScope: 기간 필터 추론", () => {
  const cases = [
    ["오늘 서울 날씨 어때?", "day"],
    ["방금 나온 속보 알려줘", "day"],
    ["what happened today", "day"],
    ["이번 주 주요 IT 뉴스 알려줘", "week"],
    ["이번주 증시 동향", "week"],
    ["어제 경기 결과", "week"], // 하루 필터로는 어제 기사가 빠질 수 있어 1주일
    ["this week in AI", "week"],
    ["이번 달 출시 게임", "month"],
    ["지난주 발표된 정책", "month"],
    ["올해 가장 최신 아이폰 모델은 뭐야?", "year"],
    ["best laptops this year", "year"],
  ];
  for (const [q, expected] of cases) {
    test(`"${q}" → ${expected}`, () => assert.equal(inferSearchScope(q).recency, expected));
  }

  test("여러 표현이 있으면 더 좁은 기간 우선", () => {
    assert.equal(inferSearchScope("올해 나온 것 중 오늘 발표된 소식").recency, "day");
  });
});

describe("inferSearchScope: 필터를 걸지 않아야 하는 질문", () => {
  const none = [
    "리액트 useEffect 의존성 배열 빠뜨리면 생기는 문제",
    "오늘날 민주주의의 의미", // "오늘날"은 '요즘 시대'라는 뜻
    "최근 리액트 상태관리 추세", // 막연한 '최근'은 뉴스가 아니면 필터 안 함
    "요즘 유행하는 프레임워크",
    "택시 기사 팁 문화",
  ];
  for (const q of none) {
    test(`"${q}" → 필터 없음`, () => assert.equal(inferSearchScope(q).recency, undefined));
  }
});

describe("inferSearchScope: 뉴스 토픽", () => {
  test("뉴스·소식·속보·headlines는 news 토픽", () => {
    for (const q of ["IT 뉴스", "애플 소식", "속보", "today's headlines"]) {
      assert.equal(inferSearchScope(q).topic, "news", q);
    }
  });
  test("뉴스가 아닌 질문은 토픽 지정 안 함", () => {
    assert.equal(inferSearchScope("파이썬 리스트 정렬").topic, undefined);
    assert.equal(inferSearchScope("택시 기사 팁 문화").topic, undefined);
  });
  test("막연한 '최근'도 뉴스 질문이면 한 달 필터", () => {
    assert.deepEqual(inferSearchScope("최근 반도체 뉴스"), { recency: "month", topic: "news" });
  });
});

describe("mergeSearchScope: 모델 선택과 추론 결과 합치기", () => {
  test("모델이 아무것도 안 고르면 추론 결과 사용", () => {
    assert.deepEqual(mergeSearchScope({}, { recency: "week", topic: "news" }), { recency: "week", topic: "news" });
  });
  test("기간은 더 좁은 쪽 선택", () => {
    assert.equal(mergeSearchScope({ recency: "year" }, { recency: "week" }).recency, "week");
    assert.equal(mergeSearchScope({ recency: "day" }, { recency: "month" }).recency, "day");
  });
  test("어느 쪽이든 news면 news", () => {
    assert.equal(mergeSearchScope({ topic: "general" }, { topic: "news" }).topic, "news");
    assert.equal(mergeSearchScope({ topic: "news" }, {}).topic, "news");
  });
  test("둘 다 없으면 빈 객체", () => {
    assert.deepEqual(mergeSearchScope({}, {}), {});
  });
});
