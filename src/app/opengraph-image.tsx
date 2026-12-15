import { ImageResponse } from "next/og";

// 링크 공유 미리보기 카드(Open Graph) 이미지. 빌드 시 한 번 생성되어 정적 파일로 제공된다.
export const alt = "OmniSeek AI — 출처를 인용하는 실시간 AI 검색";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const COPY = {
  ko: {
    tagline: "출처를 인용하는 실시간 AI 검색",
    description: "질문하면 웹을 검색하고, 번호가 달린 출처와 함께 답변을 스트리밍합니다.",
    chips: ["실시간 웹 검색", "출처 인용", "급상승 검색어", "SSRF 차단 · 요청 제한"],
    query: "이번 주 IT 뉴스 정리해줘",
  },
  en: {
    tagline: "Real-time AI search with cited sources",
    description: "Ask a question — it searches the web and streams an answer with numbered sources.",
    chips: ["Live web search", "Citations", "Trending topics", "SSRF guard · Rate limits"],
    query: "Summarize this week's tech news",
  },
};

const PALETTE = {
  paper: "#F4F1EA",
  night: "#1F1D1B",
  clay: "#7A5C44",
  sand: "#D4A373",
  rose: "#BE123C",
  muted: "#8A8177",
};

/**
 * 이미지에 실제로 쓰이는 글자만 담은 Noto Sans KR 부분 글꼴을 Google Fonts에서 받는다.
 * (ImageResponse 기본 글꼴은 한글을 지원하지 않음) 실패하면 null → 영어 문구로 대체.
 */
async function loadKoreanFont(text: string, weight: 500 | 800): Promise<ArrayBuffer | null> {
  try {
    const cssUrl = `https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@${weight}&text=${encodeURIComponent(text)}`;
    const css = await (await fetch(cssUrl, { signal: AbortSignal.timeout(8000) })).text();
    const fontUrl = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
    if (!fontUrl) return null;
    const res = await fetch(fontUrl, { signal: AbortSignal.timeout(8000) });
    return res.ok ? await res.arrayBuffer() : null;
  } catch {
    return null;
  }
}

export default async function OpengraphImage() {
  const ko = COPY.ko;
  const allText = ["OmniSeek AI", ko.tagline, ko.description, ko.query, ...ko.chips, "123↑"].join("");
  const [regular, bold] = await Promise.all([loadKoreanFont(allText, 500), loadKoreanFont(allText, 800)]);
  const hasKorean = Boolean(regular && bold);
  const copy = hasKorean ? COPY.ko : COPY.en;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: PALETTE.paper,
          color: PALETTE.night,
          fontFamily: hasKorean ? "Noto Sans KR" : "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 16,
              background: PALETTE.night,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div style={{ width: 22, height: 22, borderRadius: 999, border: `5px solid ${PALETTE.sand}` }} />
          </div>
          <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: -1 }}>OmniSeek AI</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 68, fontWeight: 800, letterSpacing: -2, lineHeight: 1.15 }}>{copy.tagline}</div>
          <div style={{ fontSize: 28, fontWeight: 500, color: PALETTE.muted }}>{copy.description}</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              background: "#FFFFFF",
              border: `2px solid #E4DED3`,
              borderRadius: 999,
              padding: "18px 18px 18px 32px",
              fontSize: 26,
              fontWeight: 500,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <span>{copy.query}</span>
              <span style={{ display: "flex", gap: 6, fontSize: 18, fontWeight: 800 }}>
                {["1", "2", "3"].map((n) => (
                  <span
                    key={n}
                    style={{
                      padding: "2px 10px",
                      borderRadius: 8,
                      background: "#F1E6DA",
                      color: PALETTE.clay,
                    }}
                  >
                    {n}
                  </span>
                ))}
              </span>
            </div>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 999,
                background: PALETTE.night,
                color: PALETTE.paper,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 28,
              }}
            >
              ↑
            </div>
          </div>

          <div style={{ display: "flex", gap: 12 }}>
            {copy.chips.map((chip, i) => (
              <div
                key={chip}
                style={{
                  display: "flex",
                  padding: "10px 20px",
                  borderRadius: 999,
                  fontSize: 22,
                  fontWeight: 500,
                  background: i === 2 ? "#FBE4E8" : "#EAE3D8",
                  color: i === 2 ? PALETTE.rose : PALETTE.clay,
                }}
              >
                {chip}
              </div>
            ))}
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts:
        regular && bold
          ? [
              { name: "Noto Sans KR", data: regular, weight: 500, style: "normal" },
              { name: "Noto Sans KR", data: bold, weight: 800, style: "normal" },
            ]
          : undefined,
    },
  );
}
