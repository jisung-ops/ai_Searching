import type { ClusteredKeyword } from "@/lib/trending/types";

/**
 * 순위 변동(Rank Delta: ▲/▼/NEW/-) UI 배지 컴포넌트
 */
export default function RankDeltaBadge({ rankDelta }: { rankDelta?: ClusteredKeyword["rankDelta"] }) {
  if (!rankDelta) return null;

  switch (rankDelta.type) {
    case "up":
      return (
        <span
          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold text-rose-500 bg-rose-500/10 border border-rose-500/20 shrink-0"
          title={rankDelta.previousRank ? `직전 대비 ${rankDelta.amount}위 상승 (이전 ${rankDelta.previousRank}위)` : `직전 대비 ${rankDelta.amount}위 상승`}
        >
          <span className="text-[9px] leading-none">▲</span>
          <span className="leading-none">{rankDelta.amount}</span>
        </span>
      );
    case "down":
      return (
        <span
          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold text-blue-500 bg-blue-500/10 border border-blue-500/20 shrink-0"
          title={rankDelta.previousRank ? `직전 대비 ${rankDelta.amount}위 하락 (이전 ${rankDelta.previousRank}위)` : `직전 대비 ${rankDelta.amount}위 하락`}
        >
          <span className="text-[9px] leading-none">▼</span>
          <span className="leading-none">{rankDelta.amount}</span>
        </span>
      );
    case "new":
      return (
        <span
          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9px] font-black tracking-wider text-amber-500 bg-amber-500/10 border border-amber-500/30 shrink-0 shadow-2xs shadow-amber-500/10"
          title="신규 차트 진입 키워드"
        >
          NEW
        </span>
      );
    case "same":
    default:
      return (
        <span
          className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md text-[10px] font-bold text-muted-foreground/60 bg-muted/40 border border-border/40 shrink-0 min-w-[20px]"
          title={rankDelta.previousRank ? `순위 유지 (직전 ${rankDelta.previousRank}위)` : "순위 유지"}
        >
          -
        </span>
      );
  }
}
