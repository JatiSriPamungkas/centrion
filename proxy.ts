import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "centrion_session";

function hasPlausibleSessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split(".");
  return parts.length === 2 && parts[0].length > 10 && parts[1].length > 20;
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;

  // Optimistic gate only: full HMAC signature + DB active-user validation runs in requireSessionUser().
  if (!hasPlausibleSessionToken(token)) {
    const loginUrl = new URL("/login", request.url);
    if (pathname !== "/") {
      loginUrl.searchParams.set("next", `${pathname}${search}`);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/documents/:path*",
    "/versioning/:path*",
  ],
};
