// /api/chat 요청 본문 검증(메시지 개수·길이 제한) 테스트
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  parseChatBody, MAX_MESSAGES, MAX_QUESTION_CHARS, HISTORY_WINDOW, MAX_HISTORY_MESSAGE_CHARS,
} from "../src/lib/chat/validation.ts";

const userMsg = (text) => ({ role: "user", parts: [{ type: "text", text }] });
const aiMsg = (text) => ({ role: "assistant", parts: [{ type: "text", text }] });

describe("parseChatBody: 정상 요청", () => {
  test("useChat(UIMessage parts) 형식에서 텍스트 추출", () => {
    const r = parseChatBody({ messages: [userMsg("  리액트 19 새 기능  ")], focusMode: "code", isProMode: true });
    assert.equal(r.ok, true);
    assert.deepEqual(r.value.messages, [{ role: "user", content: "리액트 19 새 기능" }]);
    assert.equal(r.value.focusMode, "code");
    assert.equal(r.value.isProMode, true);
  });

  test("content 문자열 형식도 허용", () => {
    const r = parseChatBody({ messages: [{ role: "user", content: "안녕" }] });
    assert.equal(r.ok, true);
    assert.equal(r.value.messages[0].content, "안녕");
  });

  test("도구 호출 등 텍스트가 아닌 part는 무시", () => {
    const r = parseChatBody({
      messages: [
        userMsg("질문1"),
        { role: "assistant", parts: [{ type: "tool-search", input: { q: "x" } }, { type: "text", text: "답변" }] },
        userMsg("질문2"),
      ],
    });
    assert.equal(r.ok, true);
    assert.deepEqual(r.value.messages.map((m) => m.content), ["질문1", "답변", "질문2"]);
  });

  test("알 수 없는 focusMode는 all, isProMode는 true일 때만 켜짐", () => {
    const r = parseChatBody({ messages: [userMsg("q")], focusMode: "<script>", isProMode: "true" });
    assert.equal(r.value.focusMode, "all");
    assert.equal(r.value.isProMode, false);
  });

  test("질문 길이가 정확히 상한이면 허용 (이모지는 1자)", () => {
    assert.equal(parseChatBody({ messages: [userMsg("가".repeat(MAX_QUESTION_CHARS))] }).ok, true);
    assert.equal(parseChatBody({ messages: [userMsg("😀".repeat(MAX_QUESTION_CHARS))] }).ok, true);
  });
});

describe("parseChatBody: 거부", () => {
  const invalid = [
    ["객체가 아닌 본문", null, 400],
    ["배열 본문", [], 400],
    ["messages 누락", {}, 400],
    ["messages가 문자열", { messages: "hi" }, 400],
    ["빈 messages", { messages: [] }, 400],
    ["내용 없는 메시지만", { messages: [userMsg("   "), { role: "user" }, 42, null] }, 400],
    ["마지막이 assistant", { messages: [userMsg("q"), aiMsg("a")] }, 400],
    ["질문 길이 초과", { messages: [userMsg("가".repeat(MAX_QUESTION_CHARS + 1))] }, 413],
    ["메시지 개수 초과", { messages: Array.from({ length: MAX_MESSAGES + 1 }, () => userMsg("q")) }, 413],
  ];
  for (const [name, body, status] of invalid) {
    test(`${name} → ${status}`, () => {
      const r = parseChatBody(body);
      assert.equal(r.ok, false);
      assert.equal(r.status, status);
      assert.ok(r.error.length > 0);
    });
  }
});

describe("parseChatBody: 모델 입력량 제한", () => {
  test(`최근 ${HISTORY_WINDOW}개 메시지만 모델에 전달`, () => {
    const messages = [];
    for (let i = 0; i < 30; i++) messages.push(userMsg(`질문${i}`), aiMsg(`답변${i}`));
    messages.push(userMsg("마지막 질문"));
    const r = parseChatBody({ messages });
    assert.equal(r.ok, true);
    assert.equal(r.value.messages.length, HISTORY_WINDOW);
    assert.equal(r.value.messages.at(-1).content, "마지막 질문");
  });

  test("이전 메시지는 길이를 잘라내고, 마지막 질문은 그대로 유지", () => {
    const longAnswer = "가".repeat(MAX_HISTORY_MESSAGE_CHARS + 500);
    const r = parseChatBody({ messages: [userMsg("q1"), aiMsg(longAnswer), userMsg("q2")] });
    assert.equal(r.ok, true);
    const answer = r.value.messages[1].content;
    assert.ok(answer.startsWith("가".repeat(MAX_HISTORY_MESSAGE_CHARS)));
    assert.ok(answer.endsWith("(이하 생략)"));
    assert.equal(r.value.messages[2].content, "q2");
  });
});
