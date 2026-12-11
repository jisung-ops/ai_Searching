import { NextRequest, NextResponse } from "next/server";
import { trendingStore } from "@/lib/trending/store";
import { TrendingResponse } from "@/lib/trending/types";
import { MAX_BODY_BYTES, parseFilterCategory, parsePeriod, parseRecordBody } from "@/lib/trending/validation";
import { getClientIp, getRateLimiter, RATE_LIMITS, type RateLimitRule } from "@/lib/security/rate-limit";

// 참고: 랭킹 삭제/초기화(DELETE) 엔드포인트는 인증 없이 누구나 호출할 수 있어 제거했습니다.

/** IP별 요청 횟수 제한. 초과하면 429 응답을, 허용되면 null을 돌려줌 */
function rateLimitResponse(request: NextRequest, name: string, rule: RateLimitRule): NextResponse | null {
  const result = getRateLimiter(name, rule).check(getClientIp(request.headers));
  if (result.allowed) return null;
  return NextResponse.json(
    { error: `요청이 너무 많습니다. ${result.retryAfterSeconds}초 후에 다시 시도해 주세요.` },
    { status: 429, headers: { "Retry-After": String(result.retryAfterSeconds) } },
  );
}

export async function GET(request: NextRequest) {
  const limited = rateLimitResponse(request, "trending-get", RATE_LIMITS.trendingGet);
  if (limited) return limited;
  try {
    const { searchParams } = new URL(request.url);
    const period = parsePeriod(searchParams.get("period"));
    if (!period.ok) return NextResponse.json({ error: period.error }, { status: 400 });
    const category = parseFilterCategory(searchParams.get("category"));
    if (!category.ok) return NextResponse.json({ error: category.error }, { status: 400 });

    const { items, totalQueriesTracked, infraMode } = trendingStore.getTrending(period.value, category.value);

    const response: TrendingResponse = {
      period: period.value,
      category: category.value,
      totalQueriesTracked,
      items,
      includesDemoData: items.some((item) => item.isDemo),
      engineInfo: {
        algorithm: "Hacker News Time-Decay Gravity (γ=1.5, τ=3.0h)",
        decayFactor: 1.5,
        halfLifeHours: 3.0,
        clusteringMethod: "Phonetic Map + Stopwords Filter + Bigram Jaccard (Threshold: 0.6)",
        infraMode,
      },
    };

    return NextResponse.json(response, {
      headers: {
        "Cache-Control": "public, s-maxage=10, stale-while-revalidate=30",
      },
    });
  } catch (error) {
    console.error("GET /api/trending error:", error);
    return NextResponse.json(
      { error: "Failed to fetch trending rankings" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const limited = rateLimitResponse(request, "trending-post", RATE_LIMITS.trendingPost);
  if (limited) return limited;
  try {
    // 과도하게 큰 요청 본문 차단
    const declaredLength = Number(request.headers.get("content-length") || 0);
    if (declaredLength > MAX_BODY_BYTES) {
      return NextResponse.json({ error: "요청 본문이 너무 큽니다." }, { status: 413 });
    }
    const raw = await request.text();
    if (Buffer.byteLength(raw) > MAX_BODY_BYTES) {
      return NextResponse.json({ error: "요청 본문이 너무 큽니다." }, { status: 413 });
    }

    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return NextResponse.json({ error: "올바른 JSON 형식이 아닙니다." }, { status: 400 });
    }

    const parsed = parseRecordBody(body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const recorded = trendingStore.recordQuery(parsed.value.query, parsed.value.category);

    return NextResponse.json({
      success: true,
      recorded,
    });
  } catch (error) {
    console.error("POST /api/trending error:", error);
    return NextResponse.json(
      { error: "Failed to record search query" },
      { status: 500 }
    );
  }
}
