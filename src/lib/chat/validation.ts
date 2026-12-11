/**
 * /api/chat 요청 본문 검증 및 정규화
 *
 * AI 답변 한 번마다 Gemini·Tavily 유료 호출이 일어나므로, 지나치게 큰 요청이
 * 그대로 모델로 넘어가지 않도록 크기·개수·길이를 제한합니다.
 */

interface ClientMessagePart {
  type?: string;
  text?: string;
  textDelta?: string;
  delta?: string;
}

interface ClientMessage {
  role?: string;
  content?: string;
  text?: string;
  parts?: ClientMessagePart[];
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/** 요청 본문 최대 크기 (바이트). 이전 답변의 검색 결과까지 함께 오므로 넉넉하게 잡음 */
export const MAX_CHAT_BODY_BYTES = 2 * 1024 * 1024;
/** 한 요청에 담을 수 있는 최대 메시지 수 (이보다 많으면 거부) */
export const MAX_MESSAGES = 100;
/** 새 질문(마지막 사용자 메시지)의 최대 글자 수 */
export const MAX_QUESTION_CHARS = 4000;
/** 모델에 넘길 최근 대화 메시지 수 (그 이전 대화는 잘라냄) */
export const HISTORY_WINDOW = 20;
/** 모델에 넘길 이전 메시지 1개의 최대 글자 수 (넘으면 잘라냄) */
export const MAX_HISTORY_MESSAGE_CHARS = 8000;

export const VALID_FOCUS_MODES = ["all", "academic", "code", "social"] as const;
export type FocusMode = (typeof VALID_FOCUS_MODES)[number];

export type ChatBodyResult =
  | { ok: true; value: { messages: ChatMessage[]; focusMode: FocusMode; isProMode: boolean } }
  | { ok: false; status: 400 | 413; error: string };

/** 클라이언트 메시지(UIMessage 등 여러 형태)에서 텍스트만 뽑아냄 */
function extractText(m: ClientMessage): string {
  if (typeof m.content === "string" && m.content) return m.content;
  if (typeof m.text === "string" && m.text) return m.text;
  if (Array.isArray(m.parts)) {
    return m.parts
      .filter((p): p is ClientMessagePart => Boolean(p && typeof p === "object"))
      .filter((p) => p.type === "text" || typeof p.text === "string" || typeof p.textDelta === "string")
      .map((p) => {
        const piece = p.text ?? p.textDelta ?? p.delta ?? "";
        return typeof piece === "string" ? piece : "";
      })
      .join("");
  }
  return "";
}

/** 문자 수 계산 (이모지 등 서로게이트 쌍을 1자로) */
function charLength(s: string): number {
  return Array.from(s).length;
}

function truncateChars(s: string, max: number): string {
  const chars = Array.from(s);
  return chars.length <= max ? s : chars.slice(0, max).join("") + " …(이하 생략)";
}

export function parseChatBody(body: unknown): ChatBodyResult {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, status: 400, error: "요청 본문은 JSON 객체여야 합니다." };
  }
  const { messages, focusMode, isProMode } = body as Record<string, unknown>;

  if (!Array.isArray(messages)) {
    return { ok: false, status: 400, error: "messages는 배열이어야 합니다." };
  }
  if (messages.length > MAX_MESSAGES) {
    return { ok: false, status: 413, error: `대화가 너무 깁니다. 메시지는 최대 ${MAX_MESSAGES}개까지 보낼 수 있어요. 새 검색을 시작해 주세요.` };
  }

  const normalized: ChatMessage[] = messages
    .filter((m): m is ClientMessage => typeof m === "object" && m !== null && !Array.isArray(m))
    .map((m) => ({
      role: (m.role === "assistant" ? "assistant" : "user") as ChatMessage["role"],
      content: extractText(m).trim(),
    }))
    .filter((m) => m.content.length > 0);

  const last = normalized[normalized.length - 1];
  if (!last || last.role !== "user") {
    return { ok: false, status: 400, error: "질문 내용이 비어 있습니다." };
  }
  if (charLength(last.content) > MAX_QUESTION_CHARS) {
    return { ok: false, status: 413, error: `질문이 너무 깁니다. ${MAX_QUESTION_CHARS.toLocaleString()}자 이하로 줄여 주세요.` };
  }

  // 최근 대화만 남기고, 이전 메시지는 길이를 잘라 모델 입력(=비용)을 제한
  const recent = normalized.slice(-HISTORY_WINDOW);
  const trimmed = recent.map((m, i) =>
    i === recent.length - 1 ? m : { ...m, content: truncateChars(m.content, MAX_HISTORY_MESSAGE_CHARS) },
  );

  const mode: FocusMode = (VALID_FOCUS_MODES as readonly unknown[]).includes(focusMode)
    ? (focusMode as FocusMode)
    : "all";

  return { ok: true, value: { messages: trimmed, focusMode: mode, isProMode: isProMode === true } };
}
