import { NextResponse, type NextRequest } from "next/server";
import { getClientIp, getRateLimiter, type RateLimitRule } from "./rate-limit";

/** IP별 요청 횟수 제한. 초과하면 429 응답을, 허용되면 null을 돌려준다 */
export function rateLimitResponse(request: NextRequest, name: string, rule: RateLimitRule): NextResponse | null {
  const result = getRateLimiter(name, rule).check(getClientIp(request.headers));
  if (result.allowed) return null;
  return NextResponse.json(
    { error: `요청이 너무 많습니다. ${result.retryAfterSeconds}초 후에 다시 시도해 주세요.` },
    { status: 429, headers: { "Retry-After": String(result.retryAfterSeconds) } },
  );
}
