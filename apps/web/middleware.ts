import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, authRequired, verifySession } from "@/lib/session";

// Public routes: login, the client approval page, and static assets.
const PUBLIC = [/^\/login/, /^\/approve\//, /^\/_next\//, /^\/favicon/, /^\/api\/auth\//];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((r) => r.test(pathname))) return NextResponse.next();
  // Demo mode with no auth configured: open access, clearly badged in the UI.
  if (!authRequired()) return NextResponse.next();

  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (session) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
