import type { TrendCategory } from "./types";

/**
 * 시연용 시드(데모) 데이터
 *
 * 실제 검색 기록이 쌓이기 전에도 랭킹·스파크라인·급상승 지표가 의미 있게 보이도록
 * 토픽마다 "최근 7일 동안 검색이 어떤 모양으로 발생했는지"를 곡선으로 정의하고,
 * 그 곡선을 따라 검색 이벤트 시각(timestamp)을 만든다.
 * 화면에는 "데모 데이터 포함" 표시가 붙는다.
 */

/** 시간대별 검색 발생 모양 */
export type SeedShape =
  /** 최근으로 올수록 급격히 늘어남 (tauHours가 작을수록 더 가파름) */
  | { kind: "surging"; tauHours: number }
  /** 하루 주기로 오르내리며 꾸준함 */
  | { kind: "steady" }
  /** 며칠 전에 정점을 찍고 줄어드는 중 */
  | { kind: "fading"; peakHoursAgo: number; spreadHours: number }
  /** startHoursAgo 이전에는 검색이 없다가 새로 등장해 늘어남 */
  | { kind: "fresh"; startHoursAgo: number; tauHours: number };

export interface SeedTopicConfig {
  canonical: string;
  normalized: string;
  category: TrendCategory;
  aiSummary: string;
  related: string[];
  /** 7일 동안의 대략적인 총 검색 수 */
  total: number;
  shape: SeedShape;
}

/** 시드 데이터가 덮는 기간 (7일) */
export const SEED_HOURS = 7 * 24;
const HOUR_MS = 60 * 60 * 1000;

/** 같은 값으로 시작하면 항상 같은 순서의 난수를 내는 의사 난수 생성기 (mulberry32) */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** hoursAgo 시간 전 1시간 구간의 상대적 검색 비중 */
export function shapeWeight(shape: SeedShape, hoursAgo: number): number {
  switch (shape.kind) {
    case "surging":
      return Math.exp(-hoursAgo / shape.tauHours);
    case "steady":
      return 1 + 0.35 * Math.sin((2 * Math.PI * hoursAgo) / 24);
    case "fading": {
      const z = (hoursAgo - shape.peakHoursAgo) / shape.spreadHours;
      return Math.exp(-z * z);
    }
    case "fresh":
      return hoursAgo >= shape.startHoursAgo ? 0 : Math.exp(-hoursAgo / shape.tauHours);
  }
}

/**
 * 곡선 모양대로 총 total건 안팎의 검색 시각을 만든다.
 * 결과는 최신순(내림차순)이며 maxEvents개를 넘지 않는다.
 */
export function generateSeedTimestamps(
  config: Pick<SeedTopicConfig, "total" | "shape">,
  now: number,
  rng: () => number,
  maxEvents: number,
): number[] {
  const weights: number[] = [];
  let weightSum = 0;
  for (let h = 0; h < SEED_HOURS; h++) {
    const w = shapeWeight(config.shape, h);
    weights.push(w);
    weightSum += w;
  }
  if (weightSum === 0) return [];

  const timestamps: number[] = [];
  for (let h = 0; h < SEED_HOURS; h++) {
    const expected = (config.total * weights[h]) / weightSum;
    const count = Math.floor(expected + rng());
    for (let i = 0; i < count; i++) {
      timestamps.push(now - (h + rng()) * HOUR_MS);
    }
  }

  timestamps.sort((a, b) => b - a);
  return timestamps.slice(0, maxEvents);
}

/** 시드 토픽 목록. normalized 키는 기존 클러스터링 규칙과 맞춘 값이다. */
export const SEED_TOPICS: SeedTopicConfig[] = [
  {
    canonical: "DeepSeek V3 & R1",
    normalized: "deepseek v3 r1",
    category: "ai",
    aiSummary: "오픈소스 MoE 추론 모델의 성능 평가와 로컬 실행 방법에 관심이 몰리고 있습니다.",
    related: ["딥시크 V3 사용법", "DeepSeek v3 벤치마크", "딥시크 R1 로컬 구동", "DeepSeek API 연동"],
    total: 460,
    shape: { kind: "surging", tauHours: 8 },
  },
  {
    canonical: "Next.js 16 App Router",
    normalized: "nextjs 16 app router",
    category: "code",
    aiSummary: "Turbopack 기본 탑재와 캐싱 전략 변경 사항을 찾는 검색이 꾸준합니다.",
    related: ["Next.js 16 변경점", "넥스트js 16 캐싱", "Next.js 서버 컴포넌트", "nextjs 16 업그레이드"],
    total: 470,
    shape: { kind: "steady" },
  },
  {
    canonical: "Gemini 2.5 Flash API",
    normalized: "gemini 2 5 flash",
    category: "ai",
    aiSummary: "긴 컨텍스트와 낮은 지연 시간 덕분에 개발자들의 비교 검색이 늘고 있습니다.",
    related: ["제미나이 2.5 플래시 가격", "Gemini API 무료 한도", "제미니 실시간 웹 검색"],
    total: 380,
    shape: { kind: "surging", tauHours: 14 },
  },
  {
    canonical: "양자 컴퓨터 혁신 성과",
    normalized: "quantum computer",
    category: "academic",
    aiSummary: "양자 오류 정정 신기록과 상용화 가능성에 대한 연구 발표가 이어지고 있습니다.",
    related: ["양자 컴퓨터 원리", "구글 윌로우 양자 칩", "양자 암호 보안 영향"],
    total: 300,
    shape: { kind: "steady" },
  },
  {
    canonical: "React 19 Server Components",
    normalized: "react 19",
    category: "code",
    aiSummary: "useActionState와 React Compiler 도입 사례를 찾는 검색이 며칠 전 정점을 지났습니다.",
    related: ["리액트 19 변경점", "react 19 use hook", "React 19 액션 함수"],
    total: 420,
    shape: { kind: "fading", peakHoursAgo: 60, spreadHours: 30 },
  },
  {
    canonical: "글로벌 반도체 & HBM 동향",
    normalized: "semiconductor hbm",
    category: "business",
    aiSummary: "AI 데이터센터 수요에 따른 HBM 공급 경쟁과 투자 전략 분석이 주목받고 있습니다.",
    related: ["HBM4 수혜주", "엔비디아 차세대 GPU 로드맵", "글로벌 파운드리 점유율"],
    total: 260,
    shape: { kind: "steady" },
  },
  {
    canonical: "2026 AI 생산성 툴 추천",
    normalized: "ai productivity tools 2026",
    category: "trend",
    aiSummary: "검색·코딩·문서 작성을 자동화하는 AI 도구 비교 검색이 몇 시간 사이 급증했습니다.",
    related: ["직장인 필수 AI 도구", "무료 AI 생산성 툴", "AI 검색 에이전트 비교"],
    total: 200,
    shape: { kind: "fresh", startHoursAgo: 6, tauHours: 1.5 },
  },
  {
    canonical: "Tailwind CSS v4 마이그레이션",
    normalized: "tailwind css v4",
    category: "code",
    aiSummary: "CSS 중심 설정 방식으로 옮기는 방법을 찾는 검색이 점차 잦아들고 있습니다.",
    related: ["테일윈드 v4 설정법", "Tailwind 4 변경점", "Tailwind CSS 신규 기능"],
    total: 330,
    shape: { kind: "fading", peakHoursAgo: 100, spreadHours: 40 },
  },
  {
    canonical: "Vercel AI SDK v6 스트리밍",
    normalized: "vercel ai sdk v6",
    category: "code",
    aiSummary: "스트리밍 응답과 도구 호출 표준화 방법을 찾는 검색이 서서히 늘고 있습니다.",
    related: ["AI SDK useChat 사용법", "Vercel AI 스트리밍 툴콜", "AI SDK 6 마이그레이션"],
    total: 200,
    shape: { kind: "surging", tauHours: 30 },
  },
  {
    canonical: "우주 탐사 아르테미스 프로젝트",
    normalized: "artemis space",
    category: "academic",
    aiSummary: "유인 달 궤도 탐사 일정과 발사 준비 현황이 새롭게 관심을 받고 있습니다.",
    related: ["아르테미스 2호 발사일", "NASA 유인 달 착륙 계획", "스페이스X 스타십 시험비행"],
    total: 110,
    shape: { kind: "fresh", startHoursAgo: 30, tauHours: 10 },
  },
];
