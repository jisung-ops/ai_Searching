// 웹 검색 사용 정책(답변 강제)과 현재 날짜 안내문 테스트
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_SEARCH_CALLS, maxSearchCalls, maxSteps, shouldForceAnswer,
  koreanDateParts, buildDateContext, buildSearchRules,
} from "../src/lib/chat/search-policy.ts";

describe("shouldForceAnswer: 검색만 하다 답변 없이 끝나는 문제 방지", () => {
  test("일반 모드: 검색 2회 전까지는 검색 허용", () => {
    assert.equal(shouldForceAnswer(0, 0, false), false);
    assert.equal(shouldForceAnswer(1, 1, false), false);
  });

  test("일반 모드: 검색 2회에 도달하면 답변 강제", () => {
    assert.equal(shouldForceAnswer(2, 2, false), true);
    assert.equal(shouldForceAnswer(5, 1, false), true); // 한 단계에서 병렬로 여러 번 검색한 경우
  });

  test("프로 모드: 검색 4회까지 허용, 이후 답변 강제", () => {
    assert.equal(shouldForceAnswer(3, 3, true), false);
    assert.equal(shouldForceAnswer(4, 4, true), true);
  });

  test("마지막 단계는 검색 횟수와 관계없이 답변 강제", () => {
    for (const pro of [false, true]) {
      const last = maxSteps(pro) - 1;
      assert.equal(shouldForceAnswer(0, last, pro), true, `pro=${pro}`);
      assert.equal(shouldForceAnswer(0, last - 1, pro), false, `pro=${pro}`);
    }
  });

  test("어떤 순서로 검색해도 마지막 단계 이전에 반드시 답변 단계가 옴", () => {
    // 매 단계 검색 1회씩 하는 최악의 경우를 시뮬레이션
    for (const pro of [false, true]) {
      let searches = 0;
      let forcedAt = -1;
      for (let step = 0; step < maxSteps(pro); step++) {
        if (shouldForceAnswer(searches, step, pro)) { forcedAt = step; break; }
        searches++;
      }
      assert.ok(forcedAt >= 0 && forcedAt < maxSteps(pro), `pro=${pro} forcedAt=${forcedAt}`);
      assert.equal(searches, maxSearchCalls(pro));
    }
  });

  test("상한 값", () => {
    assert.equal(MAX_SEARCH_CALLS.normal, 2);
    assert.equal(MAX_SEARCH_CALLS.pro, 4);
    assert.ok(maxSteps(false) > maxSearchCalls(false));
  });
});

describe("현재 날짜 안내 (한국 시간 기준)", () => {
  test("UTC 저녁은 한국 시간으로 다음 날", () => {
    // 2026-12-10 15:30 UTC = 2026-12-11 00:30 KST (금요일)
    assert.deepEqual(koreanDateParts(new Date("2026-12-10T15:30:00Z")), { year: 2026, month: 12, day: 11, weekday: "금" });
  });

  test("연말 경계: UTC 12/31 16시 = KST 다음 해 1월 1일", () => {
    const p = koreanDateParts(new Date("2026-12-31T16:00:00Z"));
    assert.equal(p.year, 2027);
    assert.equal(p.month, 1);
    assert.equal(p.day, 1);
  });

  test("안내문에 날짜와 올해 연도 지시가 포함됨", () => {
    const text = buildDateContext(new Date("2026-12-11T03:00:00Z"));
    assert.ok(text.includes("2026년 12월 11일 금요일"), text);
    assert.ok(text.includes("2026년을 사용"), text);
  });

  test("검색 규칙 안내문에 모드별 최대 횟수가 들어감", () => {
    assert.ok(buildSearchRules(false).includes("최대 2회"));
    assert.ok(buildSearchRules(true).includes("최대 4회"));
  });
});
