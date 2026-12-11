import { NextRequest, NextResponse } from "next/server";
import { getLiveTrendsCache } from "@/lib/trending/google-trends";
import type { LiveTrendsResponse } from "@/lib/trending/types";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { rateLimitResponse } from "@/lib/security/rate-limit-response";

/**
 * GET /api/trending/live
 * Google 트렌드 한국 급상승 검색어 (서버에서 1시간 캐시)
 * 수집에 한 번도 성공하지 못했으면 source: "unavailable"과 빈 목록을 돌려준다.
 */
export async function GET(request: NextRequest) {
  const limited = rateLimitResponse(request, "trending-live", RATE_LIMITS.trendingGet);
  if (limited) return limited;

  const { items, fetchedAt } = await getLiveTrendsCache().get();
  const response: LiveTrendsResponse = {
    source: items.length > 0 ? "google_trends" : "unavailable",
    fetchedAt,
    items,
  };

  return NextResponse.json(response, {
    headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" },
  });
}
