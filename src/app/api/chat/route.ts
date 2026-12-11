import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { smoothStream, streamText, tool, stepCountIs } from "ai";
import { z } from "zod";
import { assertSafeUrl, safeFetchText, UnsafeUrlError } from "@/lib/security/safe-fetch";
import { getClientIp, getRateLimiter, RATE_LIMITS } from "@/lib/security/rate-limit";
import { MAX_CHAT_BODY_BYTES, parseChatBody } from "@/lib/chat/validation";
import { buildDateContext, buildSearchRules, maxSteps, shouldForceAnswer } from "@/lib/chat/search-policy";
import {
  buildTavilyRequest, CitationRegistry, normalizeTavilyResponse, RECENCY_VALUES, searchFailure,
  TAVILY_ENDPOINT, TOPIC_VALUES,
} from "@/lib/search/tavily";
import { inferSearchScope, mergeSearchScope } from "@/lib/search/recency";
import { describeAiError } from "@/lib/chat/errors";

// API Route limits configuration
export const maxDuration = 30;

// 채팅에 사용하는 Gemini 모델 (클라이언트가 바꿀 수 없도록 서버에서 고정)
const CHAT_MODEL = "gemini-flash-lite-latest";

// 한 질문에서 서버가 직접 가져올 최대 URL 개수 (과도한 외부 요청 방지)
const MAX_SCRAPE_URLS = 3;

// Helper to extract URLs from user text
function extractUrls(text: string): string[] {
  const urlRegex = /(https?:\/\/[^\s<">]+)/g;
  const matches = text.match(urlRegex) || [];
  return Array.from(new Set(matches)).slice(0, MAX_SCRAPE_URLS);
}

// Helper to fetch webpage title & body text content safely (SSRF 방어 적용)
async function fetchUrlContent(url: string): Promise<{ title: string; content: string; site: string }> {
  try {
    const parsedUrl = assertSafeUrl(url);
    const site = parsedUrl.hostname.replace(/^www\./, '');

    const res = await safeFetchText(url, {
      timeoutMs: 6000,
      maxBytes: 1024 * 1024, // 최대 1MB까지만 읽음
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
      },
    });

    if (!res.ok) {
      return {
        title: `${site} 웹페이지`,
        content: `웹페이지 (${url}) 접속 상태 코드: ${res.status}. 본문 텍스트를 직접 추출하지 못했으나 URL 맥락을 토대로 웹 검색과 연계 분석합니다.`,
        site,
      };
    }

    if (res.contentType && !/text\/|html|xml/i.test(res.contentType)) {
      return {
        title: `${site} 파일`,
        content: `지정된 URL (${url})은 텍스트 웹페이지가 아닌 파일(${res.contentType})이라 본문을 분석하지 않았습니다.`,
        site,
      };
    }

    const html = res.body;

    // Extract title
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : `${site} 웹페이지`;

    // Strip scripts, styles, tags to extract text content
    let text = html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<header[^>]*>[\s\S]*?<\/header>/gi, ' ')
      .replace(/<footer[^>]*>[\s\S]*?<\/footer>/gi, ' ')
      .replace(/<nav[^>]*>[\s\S]*?<\/nav>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (text.length > 3000) {
      text = text.substring(0, 3000) + "... [후략]";
    }

    return {
      title,
      content: text || "웹페이지 본문 텍스트를 추출하지 못했습니다.",
      site,
    };
  } catch (err: unknown) {
    if (err instanceof UnsafeUrlError) {
      console.warn(`[SSRF 차단] ${url}: ${err.message}`);
      return {
        title: "차단된 URL",
        content: `보안 정책에 따라 지정된 URL (${url})에는 접속하지 않았습니다. 사유: ${err.message} 이 URL의 내용은 분석할 수 없다고 사용자에게 안내하십시오.`,
        site: "blocked",
      };
    }
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error(`Failed to fetch URL content for ${url}:`, errMsg);
    try {
      const site = new URL(url).hostname.replace(/^www\./, '');
      return {
        title: `${site} 웹페이지`,
        content: `지정된 URL (${url}) 접속 도중 오류가 발생하였습니다 (${errMsg}). AI 웹 검색으로 관련 최근 정보를 검색해 분석합니다.`,
        site,
      };
    } catch {
      return {
        title: "외부 웹페이지",
        content: `지정된 URL (${url}) 접속 실패. AI 웹 검색을 진행하여 관련 소식을 정리합니다.`,
        site: "web",
      };
    }
  }
}

/**
 * 오류 응답은 일반 텍스트로 보냅니다.
 * 클라이언트(useChat)가 응답 본문을 그대로 오류 메시지로 쓰기 때문입니다.
 */
function textError(message: string, status: number, headers: Record<string, string> = {}): Response {
  return new Response(message, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", ...headers },
  });
}

export async function POST(req: Request) {
  // 1) IP별 요청 횟수 제한: 본문을 읽기 전에 먼저 확인해 비용을 최소화
  const rate = getRateLimiter("chat", RATE_LIMITS.chat).check(getClientIp(req.headers));
  if (!rate.allowed) {
    return textError(
      `요청이 너무 많습니다. ${rate.retryAfterSeconds}초 후에 다시 시도해 주세요.`,
      429,
      { "Retry-After": String(rate.retryAfterSeconds) },
    );
  }

  // 2) 요청 본문 크기 제한
  const declaredLength = Number(req.headers.get("content-length") || 0);
  if (declaredLength > MAX_CHAT_BODY_BYTES) {
    return textError("요청이 너무 큽니다. 새 검색을 시작해 주세요.", 413);
  }
  const raw = await req.text();
  if (Buffer.byteLength(raw) > MAX_CHAT_BODY_BYTES) {
    return textError("요청이 너무 큽니다. 새 검색을 시작해 주세요.", 413);
  }

  // 3) 메시지 개수·길이 검증 및 정규화
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return textError("올바른 JSON 형식이 아닙니다.", 400);
  }
  const parsed = parseChatBody(body);
  if (!parsed.ok) {
    return textError(parsed.error, parsed.status);
  }
  const { messages: formattedMessages, focusMode, isProMode } = parsed.value;

  try {
    const userQuery = formattedMessages[formattedMessages.length - 1].content;

    // Detect direct URL links in user query
    const targetUrls = extractUrls(userQuery);
    let scrapedContents: { url: string; title: string; content: string; site: string }[] = [];

    if (targetUrls.length > 0) {
      console.log(`Detected ${targetUrls.length} direct target URLs in query:`, targetUrls);
      scrapedContents = await Promise.all(
        targetUrls.map(async (url) => {
          const res = await fetchUrlContent(url);
          return { url, ...res };
        })
      );
    }

    // Set custom system prompt based on focusMode
    let systemPrompt = "너는 실시간 웹 검색 및 지식 정리를 전문으로 하는 시니어 AI 검색 비서야. 사용자의 질문에 대해 신뢰할 수 있고 명확하게 답변해줘. 문장은 가독성 좋게 마크다운 문법으로 표현해줘.";
    if (focusMode === "academic") {
      systemPrompt = "너는 학술 및 과학 분야의 정보 조사를 돕는 전문 연구원이야. 사용자의 질문에 대해 신뢰할 수 있는 학술적인 연구 자료, 논문, 백과사전 출처 등을 기반으로 논리적이고 깊이 있는 답변을 마크다운 형식으로 작성해줘. 출처 정보의 신뢰성을 엄격하게 다뤄줘.";
    } else if (focusMode === "code") {
      systemPrompt = "너는 소프트웨어 엔지니어링 및 개발 질문에 대답하는 시니어 풀스택 개발자야. 사용자가 겪고 있는 프로그래밍 이슈나 개발 개념에 대해 정확한 코드 예제와 모범 사례(Best Practices), 그리고 기술적 해결책을 상세하게 마크다운 형식으로 작성해줘.";
    } else if (focusMode === "social") {
      systemPrompt = "너는 트렌디한 소셜 미디어 트렌드와 대중의 반응을 모니터링하는 전문 웹 리서처야. Reddit, YouTube 등 커뮤니티 상의 여론, 최신 트렌드, 그리고 사람들의 생각과 평판을 종합하여 직관적이고 흥미롭게 마크다운 형식으로 요약해줘.";
    }

    // 현재 날짜(모델은 오늘 날짜를 모름)와 검색 사용 규칙
    systemPrompt += `\n\n${buildDateContext()}\n\n${buildSearchRules(isProMode)}`;

    // Add validation rules for character count constraints
    systemPrompt += "\n\n[조건 검증 규칙] 만약 사용자가 특정 글자 수 제한(예: 6글자, 5자 등)이 있는 단어나 문장을 요청하는 경우, 답변을 출력하기 전에 각 단어의 실제 글자 수를 음절 단위로 철저히 세어보고 검증하십시오. 요구한 글자 수와 일치하지 않는 단어는 절대 최종 답변에 포함해서는 안 됩니다.";

    // Add instructions for generating recommended follow-up questions
    systemPrompt += "\n\n[중요] 답변 작성을 완결한 후, 마지막에 반드시 사용자가 이어서 질문하기 좋은 '추천 후속 질문' 3개를 카테고리별로 각 1개씩 생성해줘. 각 질문은 아래의 XML 태그 형식에 맞춰 한 줄씩 '-' 기호와 카테고리 식별자(`[concept]`, `[apply]`, `[warning]`)로 시작해야 합니다. 카테고리는 다음 세 가지입니다:\\n1. `[concept]`: 💡 질문에 대한 심화 개념을 묻는 후속 질문\\n2. `[apply]`: 🛠️ 실제 실무 적용 방법이나 구체적인 예시를 묻는 후속 질문\\n3. `[warning]`: ⚠️ 고려해야 할 한계점, 부작용 또는 주의 사항을 묻는 후속 질문\\n\\nXML 태그 이외의 불필요한 설명은 절대 포함하지 마시오:\\n<followup>\\n- [concept] [심화 개념 질문 내용]\\n- [apply] [실무 적용/예제 질문 내용]\\n- [warning] [한계/주의사항 질문 내용]\\n</followup>";

    // 출처 인용, 질문 의도 유지, 최종 답변 작성 규칙
    systemPrompt += `\n\n[출처 인용 및 답변 작성 필수 규칙]
1. 웹 검색 결과에서 얻은 사실을 쓸 때는 그 문장 끝에 해당 결과의 \`citation\` 번호를 \`[번호]\` 형식으로 반드시 표시하십시오 (예: "아이폰 17은 9월에 출시되었습니다 [2]."). 여러 출처면 \`[1][3]\`처럼 이어 쓰십시오. 검색 결과에 없는 번호를 지어내지 마십시오. 검색 결과의 \`publishedDate\`를 보고 최신 정보를 우선하십시오. 검색 결과에 \`error\`가 있으면 검색에 실패했다는 사실을 사용자에게 알리십시오.
2. 질문 의도에 맞는 정보만 답하고, 묻지 않은 주제(예: 날씨 질문에 맛집 추천)로 벗어나지 마십시오.
3. [대화 맥락 유지] 사용자가 지역명·날짜처럼 짧게만 답하면, 직전 질문과 이어지는 내용으로 해석해 검색하고 답하십시오. (예: "날씨 알려줘" → "어느 지역인가요?" → "서울" ⇒ 서울 날씨)
4. [최종 답변 작성 필수 규칙] 검색 도구('searchWeb')를 호출한 후에는 반드시 수집된 검색 결과를 종합하여 사용자에게 친절하고 상세한 최종 한국어 답변 텍스트를 완성하여 출력하십시오. 절대로 도구 호출만 완료하고 텍스트 답변 없이 출력을 중단해서는 안 됩니다.`;

    if (scrapedContents.length > 0) {
      systemPrompt += `\n\n[사용자가 제공한 직접 지정 웹페이지 본문 데이터 (Scraped Content)]
사용자가 특정 웹페이지 URL을 제공하였습니다. 서버가 실시간으로 수집한 아래 웹페이지 본문 텍스트와 제목을 최우선으로 분석하여 사용자의 질문에 명확하게 답하십시오.
지정된 웹페이지 정보의 핵심 요약과 함께, 필요한 경우 'searchWeb' 도구를 사용하여 인터넷 상의 연관 뉴스나 추가 지식을 교차 검색하여 통합적으로 분석하십시오.
웹페이지 출처 언급 시 인라인 링크 [1](url) 형식을 준수하십시오.

${scrapedContents.map((c, i) => `
---
[직접 지정 웹페이지 #${i + 1}]
- URL: ${c.url}
- 제목: ${c.title}
- 도메인: ${c.site}
- 본문 요약:
${c.content}
---`).join("\n")}`;
    }

    if (isProMode) {
      systemPrompt += `
\n\n[프로/심층 탐구 모드 규칙]
1. 사용자의 질문에 대해 다각도로 깊이 있게 파헤치고 조사하여 전문적이고 심층적인 보고서 형식으로 답변을 구성하십시오.
2. 질문에 충실히 답하기 위해 한 번의 검색만으로는 부족할 수 있으므로, 필요하다면 관련 서브 주제나 추가 키워드에 대해 여러 차례 순차적으로 'searchWeb' 도구를 호출해 관련 지식을 깊고 꼼꼼하게 탐색하십시오. (검색 사용 규칙의 최대 횟수 이내)
3. 단순 정보 요약을 넘어 정보 간의 인과관계 분석, 상충하는 의견의 비교/대조, 또는 최신 트렌드/동향과 한계점을 함께 기술하여 깊이 있는 고품질의 지식 콘텐츠를 작성해 주십시오.
4. 답변 구조는 다음 마크다운 레이아웃을 강력히 권장합니다:
   - **요약**: 핵심 답변 요약 (3줄 이내)
   - **상세 분석 및 메커니즘**: 동작 원리, 핵심 이론 또는 상세 기술적 특징 분석
   - **장단점 및 쟁점 비교**: 다각적 의견 분석, 장단점 표(table) 또는 최신 비교 벤치마크
   - **실무 권장 사항 & 종합 제언**: 실제 도입 또는 실무에 즉시 적용할 수 있는 조언 및 결론
5. 답변 전반에 걸쳐 참고한 출처 정보를 자연스럽고 논리적인 흐름으로 결합하여 서술해 주십시오. (이 때도 출처 인용 규칙을 엄격히 준수하여 검색 결과의 citation 번호를 [번호] 형식으로 표시하십시오.)
`;
    }

    // Check if GEMINI_API_KEY or GOOGLE_GENERATIVE_AI_API_KEY is set in environment variables
    const activeApiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    if (!activeApiKey) {
      console.error("GEMINI_API_KEY(또는 GOOGLE_GENERATIVE_AI_API_KEY)가 설정되지 않아 답변을 생성할 수 없습니다.");
      return textError("AI 서비스가 아직 설정되지 않아 답변을 생성할 수 없습니다. 관리자에게 문의해 주세요.", 503);
    }

    // Actual streaming using Vercel AI SDK and Google Gemini
    try {
      const googleProvider = createGoogleGenerativeAI({ apiKey: activeApiKey });
      // 이번 답변 안에서 검색 결과 URL별 인용 번호를 매김 (화면의 [n] 출처 번호와 일치)
      const citations = new CitationRegistry();
      // 사용자 질문의 시간 표현으로 검색 기간·뉴스 토픽 추론
      const inferredScope = inferSearchScope(userQuery);
      const result = await streamText({
        model: googleProvider(CHAT_MODEL),
        messages: formattedMessages,
        system: systemPrompt,
        tools: {
          searchWeb: tool({
            description: "Search the web for real-time local and global information. Each result has a `citation` number: cite it in the answer as [number].",
            inputSchema: z.object({
              query: z.string().describe("The search query to run. Use the current year from the system prompt when a year is needed."),
              recency: z.enum(RECENCY_VALUES).optional().describe("Only include results published within this period. Use for 'latest', 'today', 'this week' style questions."),
              topic: z.enum(TOPIC_VALUES).optional().describe("Use 'news' for current events and news questions, otherwise 'general'."),
            }),
            execute: async ({ query, recency, topic }) => {
              const tavilyApiKey = process.env.TAVILY_API_KEY;

              if (tavilyApiKey) {
                try {
                  const res = await fetch(TAVILY_ENDPOINT, {
                    method: "POST",
                    headers: {
                      "Content-Type": "application/json",
                      "Authorization": `Bearer ${tavilyApiKey}`,
                    },
                    // 모델이 기간·뉴스 옵션을 놓쳐도 질문 속 시간 표현("이번 주", "오늘" 등)으로 보완
                    body: JSON.stringify(buildTavilyRequest(query, {
                      focusMode,
                      isProMode,
                      ...mergeSearchScope({ recency, topic }, inferredScope),
                    })),
                    // Tavily가 느려도 답변 전체가 멈추지 않도록 시간 제한
                    signal: AbortSignal.timeout(isProMode ? 15_000 : 10_000),
                  });
                  if (!res.ok) {
                    console.error(`Tavily Search API HTTP ${res.status}:`, (await res.text()).slice(0, 300));
                    return searchFailure(`HTTP ${res.status}`);
                  }
                  return normalizeTavilyResponse(await res.json(), citations);
                } catch (e) {
                  const timedOut = e instanceof Error && e.name === "TimeoutError";
                  console.error("Tavily Search API error:", timedOut ? "시간 초과" : e);
                  return searchFailure(timedOut ? "시간 초과" : "연결 오류");
                }
              }

              // 검색 API 키가 없으면 결과를 지어내지 않고, 검색할 수 없다는 사실을 모델에 알림
              console.warn("TAVILY_API_KEY가 설정되지 않아 웹 검색을 건너뜁니다.");
              return searchFailure("검색 API 키가 설정되지 않음");
          },
        }),
      },
      stopWhen: stepCountIs(maxSteps(isProMode)),
      // 검색 횟수 상한에 도달했거나 마지막 단계면 도구 사용을 막아 반드시 답변 텍스트를 쓰게 함
      prepareStep: ({ steps, stepNumber }) => {
        const searchCalls = steps.reduce((n, s) => n + s.toolCalls.length, 0);
        return shouldForceAnswer(searchCalls, stepNumber, isProMode) ? { toolChoice: "none" } : {};
      },
      maxRetries: 1,
      experimental_transform: smoothStream(),
    });

    return result.toUIMessageStreamResponse({
      // 답변 도중 오류(할당량 초과 등)는 내부 메시지 대신 사용자용 안내로 바꿔 전달
      onError: (error) => {
        console.error("Gemini 답변 생성 중 오류:", error instanceof Error ? error.message : error);
        return describeAiError(error);
      },
    });
  } catch (apiErr: unknown) {
    console.error("Gemini 요청 시작 실패:", apiErr instanceof Error ? apiErr.message : apiErr);
    return textError(describeAiError(apiErr), 502);
  }
  } catch (error: unknown) {
    console.error("채팅 API 처리 중 예기치 못한 오류:", error instanceof Error ? error.message : error);
    return textError("답변을 처리하는 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.", 500);
  }
}
