# 🔍 OmniSeek AI

Perplexity 스타일의 실시간 AI 검색 에이전트입니다. 질문을 받으면 웹을 검색하고, 출처를 인용한 답변을 스트리밍으로 보여줍니다.

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · Vercel AI SDK · Google Gemini · Tavily

**🌐 데모: <https://ai-searching.vercel.app/>**

## 한눈에 보기

| | |
|---|---|
| **무엇을** | 질문 → 웹 검색 → 출처 번호가 달린 답변을 실시간 스트리밍. 첫 화면에는 지금 한국에서 뜨는 검색어 랭킹 |
| **핵심 설계** | 검색 횟수 상한으로 "검색만 하다 답변 없이 끝나는" 문제 차단, 질문 속 시간 표현으로 검색 기간 자동 제한, 키가 없거나 검색이 실패하면 가짜 답변 대신 원인 안내 |
| **보안** | URL 분석 시 SSRF 차단, API 입력 검증, IP별 요청 횟수 제한, 외부 RSS 데이터 정제 |
| **품질 관리** | `npm run verify`(린트 → 타입 검사 → 단위 테스트 → 빌드) + 실서버 스모크 테스트를 작업마다 실행 |

### 구조

```mermaid
flowchart LR
  U[사용자] -->|질문| C["/api/chat"]
  C -->|입력 검증 · 요청 제한| G[Gemini]
  G -->|searchWeb 도구| T[Tavily 웹 검색]
  T -->|결과 + 인용 번호| G
  C -->|질문 속 URL| S[safe-fetch<br/>SSRF 차단] --> W[웹페이지 본문]
  W --> G
  G -->|스트리밍 답변| U
```

```mermaid
flowchart LR
  R[Google 트렌드 KR RSS] -->|1시간 캐시 · 검색량 순 정렬| L["/api/trending/live"]
  Q[사이트 내 검색 기록] -->|시간 감쇠 점수 · 유사어 묶기| O["/api/trending"]
  L --> H[첫 화면 랭킹<br/>롤링 티커 · 벤토 카드]
  O --> H
```

### 기술적 결정

| 결정 | 이유 |
|---|---|
| 검색 횟수 상한 후 도구 사용 차단(`prepareStep`) | 모델이 모든 단계를 검색에 써서 답변이 비는 경우를 구조적으로 방지 |
| 서버가 질문의 시간 표현으로 기간 필터 적용 | 경량 모델이 검색 옵션을 놓쳐도 "오늘·이번 주" 질문에 최신 결과만 사용 |
| 실패 시 가짜 데이터 대신 원인 안내 | 그럴듯한 가짜 답변은 오류를 숨기고 신뢰를 떨어뜨림 |
| 첫 화면 메인 데이터는 Google 트렌드 무료 RSS | 이용자가 적어도 매일 새로운 주제가 보이고, 추가 비용 없음 |
| 테스트는 Node 내장 `node:test` | 별도 테스트 라이브러리 없이 TypeScript 소스를 직접 검증 |

---

## 🚀 빠른 시작

요구 사항: **Node.js 24 이상** (테스트가 Node 내장 `node:test`를 사용합니다)

```bash
npm install
npm run dev
```

브라우저에서 <http://localhost:3000>을 엽니다.

> **두 API 키를 모두 설정해야 정상 동작합니다.** 키가 없을 때 그럴듯한 가짜 답변을 보여주지 않고, 무엇이 설정되지 않았는지 사용자에게 그대로 안내합니다.

Windows에서 `node`/`npm` 명령을 찾지 못하면 PowerShell에서 경로를 추가한 뒤 실행합니다.

```powershell
$env:PATH += ";C:\Program Files\nodejs"; npm.cmd run dev
```

---

## 🔑 환경 변수

프로젝트 루트에 `.env.local` 파일을 만듭니다(`.gitignore`에 포함되어 커밋되지 않습니다).

```env
GEMINI_API_KEY=your_gemini_api_key
TAVILY_API_KEY=your_tavily_api_key
```

| 변수 | 필수 | 설명 |
|---|---|---|
| `GEMINI_API_KEY` | 필수 | Gemini 답변 생성용 키. `GOOGLE_GENERATIVE_AI_API_KEY`로 넣어도 됩니다. 없으면 `503`과 함께 "AI 서비스가 설정되지 않았다"는 안내를 반환합니다. |
| `TAVILY_API_KEY` | 필수 | 실제 웹 검색용 키. 없으면 검색 없이 AI 자체 지식으로만 답하며, 최신 정보를 확인하지 못했다는 사실을 답변에 밝힙니다. |
| `KV_REST_API_URL` / `UPSTASH_REDIS_REST_URL` / `REDIS_URL` | 선택 | 설정하면 랭킹 API 응답의 `infraMode` 값이 `redis_kv`로 표시됩니다. **현재 데이터는 어느 경우든 인메모리에 저장됩니다.** |
| `SMOKE_BASE_URL` | 선택 | 스모크 테스트 대상 서버 주소 (기본값 `http://localhost:3100`) |
| `SMOKE_CHAT` | 선택 | `1`로 설정하면 스모크 테스트가 AI 비용이 드는 `/api/chat`까지 호출합니다. |

답변 모델은 서버에 `gemini-flash-lite-latest`로 고정되어 있으며, 클라이언트에서 바꿀 수 없습니다 ([route.ts](src/app/api/chat/route.ts)의 `CHAT_MODEL`).

---

## 📜 npm 스크립트

| 명령어 | 설명 |
|---|---|
| `npm run dev` | 개발 서버 실행 (포트 3000) |
| `npm run build` / `npm start` | 프로덕션 빌드 / 실행 |
| `npm run lint` | ESLint 검사 |
| `npm run typecheck` | TypeScript 타입 검사 (`tsc --noEmit`) |
| `npm test` | 단위 테스트 (`tests/**/*.test.mjs`, `node:test`) |
| `npm run verify` | 린트 → 타입 검사 → 테스트 → 빌드를 한 번에 실행 |
| `npm run smoke` | 실행 중인 서버의 API를 실제로 호출하는 스모크 테스트 |

스모크 테스트 예시:

```bash
npm run build
npx next start -p 3100     # 다른 터미널에서
npm run smoke              # SMOKE_CHAT=1 을 주면 /api/chat 도 검사
```

---

## ✨ 주요 기능

### 검색과 답변
- **실시간 웹 검색** ([tavily.ts](src/lib/search/tavily.ts)): Gemini가 검색이 필요하다고 판단하면 `searchWeb` 도구로 Tavily API를 호출하고, 그 결과를 근거로 답합니다. 키가 없거나 검색이 실패하면 결과를 지어내지 않고, 검색하지 못했다는 사실을 모델에 전달해 답변에서 밝히게 합니다.
  - 결과 수: 일반 모드 5개(`basic`, 1크레딧), 프로 모드 8개(`advanced`, 2크레딧). 출처마다 본문 최대 3문단(`chunks_per_source`)을 받고, 결과 1개당 1,500자에서 자릅니다.
  - 게시일(`publishedDate`)을 함께 받아 최신 정보를 우선하게 합니다. 모델이 뉴스 토픽(`topic: news`)과 기간 필터(`recency`: day/week/month/year)를 직접 고를 수 있습니다.
  - **기간 필터 자동 적용** ([recency.ts](src/lib/search/recency.ts)): 모델이 옵션을 놓쳐도 서버가 질문 속 시간 표현을 보고 필터를 겁니다. 모델 선택과 겹치면 더 좁은 기간을 씁니다.

    | 질문 표현 | 기간 필터 |
    |---|---|
    | 오늘, 방금, 실시간, 속보, today | 하루 |
    | 이번 주, 금주, 어제, 그저께, this week | 1주일 |
    | 이번 달, 지난주, this month | 1개월 |
    | 올해, 금년, this year | 1년 |
    | 최근·요즘 + 뉴스 질문 | 1개월 |

    "뉴스·소식·속보·헤드라인"이 있으면 뉴스 토픽으로 검색합니다. "오늘날", 뉴스가 아닌 질문의 "최근·요즘"처럼 막연한 표현에는 필터를 걸지 않습니다.
  - 한국어 질문은 첫 검색을 한국어로 하고, 막연한 단어("this week", "news")만으로 검색하지 않도록 모델에 지시합니다.
  - 한국어 질문은 한국 결과를 우선합니다(`country: south korea`).
  - Tavily 호출은 10초(프로 15초)에서 끊습니다.
- **출처 인용 번호**: 검색 결과마다 `citation` 번호를 붙이고(같은 URL은 같은 번호), 모델이 본문에 `[번호]`로 인용합니다. 화면은 이 번호 순서로 출처를 정렬해([citations.ts](src/lib/search/citations.ts)) `[n]`이 항상 n번째 출처를 가리킵니다.
- **포커스 모드**: 전체 웹 / 학술(arXiv, Wikipedia, RISS 등) / 코드(GitHub, StackOverflow, velog 등) / 소셜(Reddit, YouTube, X 등)에 맞는 도메인을 Tavily `include_domains`(`prefer` 모드)로 우선하고, 모드에 맞는 어조로 답합니다.
- **프로(심층 탐구) 모드**: AI가 키워드를 스스로 도출해 여러 번 검색하고 교차 검증한 뒤 보고서를 작성합니다.
- **검색 횟수 상한과 답변 보장** ([search-policy.ts](src/lib/chat/search-policy.ts)): 웹 검색은 일반 모드 최대 2회, 프로 모드 최대 4회까지 허용합니다. 상한에 도달하거나 마지막 단계가 되면 `prepareStep`에서 도구 사용을 막아(`toolChoice: "none"`) 반드시 답변 텍스트를 작성하게 합니다. 이전에는 모델이 단계를 모두 검색에 써서 답변 없이 끝나는 경우가 있었습니다.
- **현재 날짜 인식**: 시스템 프롬프트에 한국 시간 기준 오늘 날짜를 넣어, "최신·올해·오늘" 같은 질문을 실제 날짜 기준으로 해석하고 검색어에도 올해 연도를 쓰게 합니다.
- **스트리밍 답변**: Vercel AI SDK의 `smoothStream`으로 글자가 자연스럽게 출력됩니다. AI 호출이 실패하면 원인에 맞는 한국어 안내(사용량 한도, 시간 초과 등)를 화면 상단 알림으로 보여주고, 내부 오류 원문은 서버 로그에만 남깁니다([errors.ts](src/lib/chat/errors.ts)).
- **사고 흐름(Reasoning) 표시**: 답변 생성 중 AI의 추론 단계를 시각화합니다.
- **인라인 인용 툴팁**: 본문의 `[1]`, `[2]`에 마우스를 올리면 출처 제목·도메인·파비콘·요약과 바로가기 버튼이 나타납니다. 모바일 터치도 지원합니다.
- **후속 질문 추천**: 답변이 끝나면 이어서 물어볼 질문 3개를 제안하고, 클릭하면 바로 검색합니다.
- **URL 직접 분석**: 질문에 URL이 있으면 서버가 해당 페이지를 가져와 분석합니다(아래 [보안](#-보안) 참고). 검색창의 `+` 버튼이나 "웹페이지 분석" 메뉴로 링크를 넣을 수 있습니다.

### 검색창 메뉴
실제로 동작하는 기능만 보여 줍니다: **웹 검색**(포커스 모드 초기화), **웹페이지 분석**(링크 추가), **더 오래 생각**(프로 모드 켜짐/꺼짐). 서버가 처리하지 않던 사진·파일 첨부, 이미지 생성, 음성 입력 버튼과 사이드바의 이미지 생성·파일 분석 아이콘은 제거했습니다.

### 결과 표현
- **마크다운 렌더링**: `react-markdown` + `remark-gfm`, 코드 블록 복사 버튼 포함
- **인터랙티브 차트**: 답변에 ` ```chart ` JSON 블록이 있으면 막대·꺾은선·영역·도넛 차트로 렌더링합니다(범례 토글, 호버 툴팁).
- **미디어 갤러리 & 라이트박스**: 검색으로 찾은 이미지·동영상을 탭(전체/이미지/동영상)으로 보여주고, 라이트박스에서 YouTube·Vimeo 인라인 재생, 확대/축소, 회전, 슬라이드쇼, 다운로드, 공유를 지원합니다.
- **진행률 표시줄 & 스켈레톤 UI**: 검색 단계(쿼리 생성 → 웹 검색 → 답변 작성)에 따라 35% → 75% → 100%로 진행됩니다.

### 첫 화면 실시간 랭킹
검색창 아래에 **지금 한국에서 뜨는 검색어**를 보여 줍니다. 이용자가 적은 포트폴리오 사이트에서도 매일 새로운 주제가 보이도록, 메인 데이터는 외부 실시간 트렌드에서 가져오고 사이트 자체 검색 랭킹은 보조 카드로 함께 보여 줍니다.

| 데이터 | 출처 | 갱신 |
|---|---|---|
| **급상승 검색어 (메인)** | [Google 트렌드](https://trends.google.com/trending?geo=KR) 한국 공개 RSS — API 키·비용 없음. RSS는 등장 시각순이라 검색량 순으로 다시 정렬 | 서버가 1시간 캐시, 실패 시 이전 결과 유지 후 5분 뒤 재시도 |
| **OmniSeek 검색 랭킹 (보조)** | 이 사이트 이용자의 검색을 시간 감쇠 점수로 집계 | 검색할 때마다 반영 |

Google 트렌드를 한 번도 받아 오지 못하면(네트워크 차단 등) 자체 검색 랭킹으로 같은 화면을 채웁니다. 이때 시연용 시드 데이터가 섞여 있으면 "데모 데이터 포함" 표시가 붙습니다.

| 영역 | 내용 |
|---|---|
| **실시간 검색어 롤링 티커** | 1~10위를 3초마다 한 줄씩 넘기며 순위 변동(▲/▼/NEW/-)을 표시합니다. 마우스를 올리거나 포커스하면 멈추고, "전체 순위"로 10위까지 펼칩니다. |
| **1위 카드** | 대표 이미지, 검색량("2,000+ 검색"), 급상승 시작 시각, 관련 뉴스 3건(새 창 링크), "AI로 자세히 검색" 버튼 |
| **2·3위 카드 / 4~10위 목록** | 검색량과 로그 척도 막대(자체 랭킹이면 스파크라인). 순위가 바뀌면 카드가 새 자리로 이동하는 레이아웃 애니메이션 |
| **OmniSeek 검색 랭킹** | 자체 랭킹 상위 5개와 스파크라인, 1시간/24시간/7일 기간 탭 |
| **급상승 검색어 관련 뉴스** | 상위 검색어의 대표 기사를 썸네일과 함께 모아 보여 줍니다. |

- **순위 변동**: Google 트렌드는 직전 수집 결과와 비교해 계산합니다(서버를 띄운 뒤 첫 수집에는 표시하지 않음).
- **보안**: RSS의 링크·이미지 주소는 `http(s)`만 허용하고, 제목의 태그·제어문자를 제거하며, 응답 크기(1MB)와 항목 수(20개)를 제한합니다([google-trends.ts](src/lib/trending/google-trends.ts)).
- **기간 탭(자체 랭킹)**: 1시간(5분 × 12구간) / 24시간(2시간 × 12구간) / 7일(14시간 × 12구간). 스파크라인은 같은 12구간 검색 수로 그립니다. 앞쪽 절반의 검색 수가 5건 미만이면 증가율을 계산하지 않습니다.
- **시드 데이터**: 토픽마다 최근 7일의 검색 곡선(급상승·꾸준함·하락·신규 등장)을 정의해 생성합니다([seed.ts](src/lib/trending/seed.ts)). 고정된 난수 시작값을 써서 매번 같은 모양으로 생성됩니다.
- **접근성**: 모든 항목은 키보드로 선택할 수 있고, 그래프에는 "검색 추이: 상승" 같은 설명이 붙습니다. 운영체제의 "동작 줄이기" 설정을 따르면 애니메이션을 줄입니다.

### 편의 기능
- **검색 기록 사이드바**: `localStorage`에 세션을 저장하고 복구·삭제할 수 있습니다. 데스크톱은 접기/펼치기, 모바일은 드로어로 동작합니다.
- **공유 & 내보내기**: 대화를 마크다운으로 변환해 Web Share API로 공유(미지원 시 클립보드 복사)하거나, PDF 인쇄 또는 `.md` 파일로 저장합니다.
- **다크 모드**: 새로고침 시 깜빡임 없는 테마 전환 (사이드바 하단 버튼)
- **링크 공유 미리보기**: 메신저·SNS에 링크를 붙이면 제목·설명·이미지 카드가 보입니다. 메타데이터는 [layout.tsx](src/app/layout.tsx)의 Open Graph·X 카드 설정, 1200×630 이미지는 [opengraph-image.tsx](src/app/opengraph-image.tsx)가 빌드 때 한 번 생성합니다. 이미지에 쓰는 글자만 담은 Noto Sans KR 부분 글꼴을 받아 한글을 그리고, 글꼴을 받지 못하면 영어 문구로 대신 생성해 빌드가 실패하지 않습니다.

---

## 🛡️ 보안

### SSRF 방어 — [safe-fetch.ts](src/lib/security/safe-fetch.ts)
질문 속 URL을 서버가 가져올 때 내부망·클라우드 메타데이터 접근을 막습니다.
- `http`/`https`와 기본 포트(80/443)만 허용하고, 인증 정보가 포함된 URL은 거부합니다.
- 사설망, 루프백, 링크로컬(169.254.169.254), CGNAT, 멀티캐스트, IPv6 ULA/링크로컬, IPv4-mapped IPv6 대역을 차단합니다.
- 소켓 연결 직전의 DNS 조회 결과를 검사해 DNS 리바인딩을 막습니다.
- 리다이렉트는 단계마다 다시 검증합니다(최대 3회). 응답은 1MB·6초까지, 질문당 URL은 3개까지만 가져옵니다.
- 차단 시 서버 로그에 `[SSRF 차단]`이 남습니다.

### 랭킹 API 입력 검증 — [validation.ts](src/lib/trending/validation.ts)
- `DELETE /api/trending`은 제거되어 `405`를 반환합니다.
- 검색어는 제어문자·제로폭 문자를 제거한 뒤 2~80자만 허용합니다.
- 요청 본문 2KB 초과 시 `413`, 잘못된 JSON은 `400`을 반환합니다.
- 인메모리 스토어는 토픽 300개, 토픽당 연관 검색어 20개, 이벤트 500개까지만 보관하고 7일 지난 이벤트는 버립니다.

### 요청 남용 방지 — [rate-limit.ts](src/lib/security/rate-limit.ts), [chat/validation.ts](src/lib/chat/validation.ts)
같은 IP에서 짧은 시간에 요청을 몰아 보내 AI API 비용을 소모시키거나 서버를 느리게 만드는 것을 막습니다.

| API | IP당 허용 횟수 (1분 슬라이딩 윈도우) |
|---|---|
| `POST /api/chat` | 10회 |
| `POST /api/trending` | 30회 |
| `GET /api/trending`, `GET /api/trending/live` | 각 60회 |

- 한도를 넘으면 `429`와 `Retry-After`(초) 헤더를 반환합니다. 거부된 요청은 횟수에 포함하지 않습니다.
- IP는 `x-forwarded-for` 첫 번째 값(없으면 `x-real-ip`)을 씁니다. 추적하는 IP는 최대 1만 개이며, 넘으면 가장 오래 사용하지 않은 IP 기록부터 지웁니다.
- 기록은 서버 메모리에 저장되므로 서버 인스턴스가 하나일 때만 정확합니다. 여러 대로 늘리면 Redis 같은 공유 저장소로 바꿔야 합니다.

`/api/chat` 요청은 AI를 호출하기 전에 아래 규칙으로 검증합니다.
- 본문이 2MB를 넘거나 메시지가 100개를 넘으면 `413`을 반환합니다.
- 새 질문은 4,000자까지 허용하고, 넘으면 `413`을 반환합니다. 질문이 비어 있거나 JSON이 깨졌으면 `400`을 반환합니다.
- 모델에는 최근 메시지 20개만 넘기고, 이전 메시지는 8,000자에서 자릅니다.
- 알 수 없는 `focusMode`는 `all`로 처리하고, `isProMode`는 `true` 값일 때만 켭니다.
- 거절된 요청의 사유는 한국어 일반 텍스트로 반환하며, 화면 상단 알림으로 표시됩니다.

### PDF 인쇄 XSS 방지 — [html-escape.ts](src/lib/security/html-escape.ts)
PDF 인쇄용 문서는 HTML 문자열로 조립하므로, 질문에 `</title><script>…`를 넣으면 인쇄 창에서 코드가 실행될 수 있습니다. 이를 막기 위해:
- 질문 제목·질문 본문·출처 제목·AI 사고 흐름은 `escapeHtml`로 `& < > " ' \``를 문자로 바꿔 넣습니다.
- 출처 링크는 `safeHrefAttr`로 `http(s)` 주소만 허용합니다. `javascript:`, `data:`, 공백·제어문자를 끼운 우회(`java\tscript:`)는 링크 없이 제목만 남깁니다.
- 답변 본문은 react-markdown이 원본 HTML을 렌더링하지 않고 위험한 링크를 걸러 낸 결과를 그대로 씁니다.

---

## 🔌 API

### `POST /api/chat`
AI SDK UI Message Stream 형식으로 답변을 스트리밍합니다.

```json
{ "messages": [...], "focusMode": "all", "isProMode": false }
```

| 상태 코드 | 의미 |
|---|---|
| `400` | 질문이 비었거나 JSON 형식이 잘못됨 |
| `413` | 질문 4,000자 초과, 메시지 100개 초과, 본문 2MB 초과 |
| `429` | IP당 1분 10회 초과 (`Retry-After` 헤더 참고) |

### `GET /api/trending?period=24h&category=ai`
| 파라미터 | 허용 값 |
|---|---|
| `period` | `1h`, `24h`, `7d` |
| `category` | `ai`, `code`, `business`, `academic`, `trend` |

허용되지 않은 값이면 `400`을 반환합니다.

응답의 각 항목(`items[]`)에는 순위 정보와 함께 시각화용 필드가 들어 있습니다.

| 필드 | 설명 |
|---|---|
| `sparkline` | 조회 기간을 12구간으로 나눈 구간별 검색 수 (오래된 → 최근) |
| `growthRate` | 앞쪽 절반 대비 뒤쪽 절반 증가율(%). 비교 기준이 부족하면 `null` |
| `isDemo` | 시연용 시드 데이터로 시작한 토픽인지 |

응답 최상위의 `includesDemoData`는 목록에 시드 토픽이 하나라도 있으면 `true`입니다.

### `GET /api/trending/live`
Google 트렌드 한국 급상승 검색어를 돌려줍니다. 서버에서 1시간 캐시하므로 방문자가 많아도 Google에는 시간당 한 번만 요청합니다.

| 필드 | 설명 |
|---|---|
| `source` | `google_trends` 또는 수집에 한 번도 성공하지 못했을 때 `unavailable` |
| `fetchedAt` | 마지막으로 수집에 성공한 시각(ms) |
| `items[]` | `title`, `trafficLabel`(예: `2000+`), `traffic`, `startedAt`, `picture`, `news[]`(`title`·`url`·`source`·`picture`), `rankDelta` |

### `POST /api/trending`
검색어를 기록합니다. `category`를 생략하면 `trend`로 저장됩니다.

```json
{ "query": "Next.js 16 새 기능", "category": "code" }
```

---

## 📂 폴더 구조

```text
src/
├── app/
│   ├── api/
│   │   ├── chat/route.ts        # Gemini 스트리밍, Tavily 검색 도구, 오류 안내
│   │   ├── trending/route.ts    # 자체 검색 랭킹 조회·기록 API
│   │   └── trending/live/route.ts # Google 트렌드 급상승 검색어 API
│   ├── layout.tsx
│   ├── page.tsx                 # 검색 화면 ↔ 대화 화면 전환, 사이드바 연동
│   └── globals.css
├── components/
│   ├── chat-interface.tsx       # 대화 로그, 답변 렌더링, 인용 툴팁, 미디어 갤러리, 라이트박스
│   ├── history-sidebar.tsx      # 검색 기록 사이드바
│   ├── interactive-chart.tsx    # SVG 인터랙티브 차트
│   ├── search-box.tsx           # 첫 화면 검색창, 포커스 모드 선택
│   ├── trending-rankings.tsx    # 첫 화면 실시간 랭킹 (데이터 조회, 벤토 그리드 배치)
│   └── trending/
│       ├── bento-cards.tsx      # 1위·2/3위·4~10위 카드, 기간 탭
│       ├── side-cards.tsx       # 자체 랭킹, 관련 뉴스, 급상승, 카테고리 비중 카드
│       ├── live-ticker.tsx      # 실시간 검색어 롤링 티커
│       ├── sparkline.tsx        # 스파크라인·영역 그래프
│       ├── rank-delta-badge.tsx # 순위 변동 배지 (▲/▼/NEW/-)
│       └── algorithm-modal.tsx  # 랭킹 알고리즘 설명 모달
└── lib/
    ├── chat/
    │   ├── errors.ts            # AI 호출 오류 → 사용자 안내 문구
    │   ├── validation.ts        # 채팅 요청 메시지 개수·길이 검증
    │   └── search-policy.ts     # 검색 횟수 상한·답변 강제, 현재 날짜 안내
    ├── search/
    │   ├── tavily.ts            # Tavily 요청 구성·응답 정리·인용 번호
    │   ├── recency.ts           # 질문 속 시간 표현 → 기간 필터·뉴스 토픽
    │   └── citations.ts         # 화면 출처를 인용 번호 순으로 정렬
    ├── security/
    │   ├── safe-fetch.ts        # SSRF 방어 fetch
    │   ├── rate-limit.ts        # IP별 요청 횟수 제한
    │   └── rate-limit-response.ts # 요청 제한 초과 시 429 응답
    └── trending/                # 랭킹 스토어, 점수 계산, 정규화, 입력 검증, 타입
        ├── sparkline.ts         # 구간별 검색 수, 증가율, 그래프 좌표 계산
        ├── seed.ts              # 7일 검색 곡선 기반 시연용 시드 데이터
        ├── google-trends.ts     # Google 트렌드 RSS 수집·검증·1시간 캐시
        └── display.ts           # 외부·자체 트렌드를 공통 카드 형식으로 변환
tests/
├── setup/resolve-ts.mjs         # 테스트용 TS import 해석 훅 (@/ 별칭 지원)
├── chat-errors.test.mjs
├── chat-validation.test.mjs
├── rate-limit.test.mjs
├── recency.test.mjs
├── search-policy.test.mjs
├── tavily.test.mjs
├── safe-fetch.test.mjs
├── trending.test.mjs
├── trending-sparkline.test.mjs
└── google-trends.test.mjs
scripts/
└── smoke-test.mjs               # 실서버 API 스모크 테스트
```

---

## 🤖 개발 워크플로

- Claude Code를 쓰면 `.claude/skills/verify-and-test` 스킬이 작업이 끝날 때마다 테스트 추가 → `npm run verify` → 스모크 테스트 → 실패 시 수정을 수행합니다.
- 이 프로젝트의 Next.js 버전은 학습 데이터와 API가 다를 수 있으니, 코드를 쓰기 전에 `node_modules/next/dist/docs/`를 확인하세요([AGENTS.md](AGENTS.md)).
- 커밋 메시지는 Conventional Commits 접두사를 붙여 한국어로 씁니다. 예: `feat: 프로 모드 다단계 검색 추가`
