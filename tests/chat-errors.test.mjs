// AI 호출 오류 → 사용자 안내 문구 변환 테스트
import { test } from "node:test";
import assert from "node:assert/strict";
import { describeAiError } from "../src/lib/chat/errors.ts";

test("할당량 초과(429/quota/RESOURCE_EXHAUSTED)는 사용량 한도 안내", () => {
  for (const msg of ["429 Too Many Requests", "You exceeded your current quota", "RESOURCE_EXHAUSTED", "rate limit reached"]) {
    assert.ok(describeAiError(new Error(msg)).includes("사용량 한도"), msg);
  }
});

test("시간 초과는 재시도 안내", () => {
  assert.ok(describeAiError(new Error("Request timed out")).includes("오래 걸려"));
  assert.ok(describeAiError(new Error("This operation was aborted")).includes("오래 걸려"));
});

test("그 밖의 오류는 일반 안내, 내부 메시지는 노출하지 않음", () => {
  const secretish = "Invalid API key AIzaSyXXXX at https://generativelanguage.googleapis.com";
  const text = describeAiError(new Error(secretish));
  assert.ok(text.includes("답변을 생성하지 못했습니다"));
  assert.ok(!text.includes("AIza") && !text.includes("googleapis"));
});

test("Error가 아닌 값도 처리", () => {
  assert.equal(typeof describeAiError("문자열 오류"), "string");
  assert.equal(typeof describeAiError(undefined), "string");
});
