import { NextResponse, type NextRequest } from "next/server";

// Keeps people signed in, like Gmail.
//
// The browser saves the sign-in in cookies from page scripts, and Safari
// (every browser on iPhone too) deletes cookies saved that way after 7 days.
// Cookies the server sends are kept for as long as they say. So, at most
// once a day, the sign-in cookies the browser already has are sent back
// from here with a 400-day life. Nothing is read or checked: the sign-in is
// still verified by Supabase as before, and signing out still removes them.

const SESSION_COOKIE = /^sb-.+-auth-token(\.\d+)?$/;
const KEPT_MARKER = "tradene-kept";
const DAY = 24 * 60 * 60;

export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  if (request.cookies.has(KEPT_MARKER)) return response;
  // Full page loads only. In-app navigations run while the page may be
  // renewing the sign-in itself, and an older copy must not overwrite it.
  const dest = request.headers.get("sec-fetch-dest");
  if (request.headers.has("rsc") || (dest !== null && dest !== "document")) return response;

  const session = request.cookies.getAll().filter(({ name }) => SESSION_COOKIE.test(name));
  if (session.length === 0) return response;

  const secure = request.nextUrl.protocol === "https:";
  for (const { name, value } of session) {
    response.cookies.set(name, value, { path: "/", sameSite: "lax", secure, maxAge: 400 * DAY });
  }
  response.cookies.set(KEPT_MARKER, "1", { path: "/", sameSite: "lax", secure, httpOnly: true, maxAge: DAY });
  return response;
}

export const config = {
  matcher: [
    // Pages only: not scripts, images or files.
    "/((?!api|auth|_next/static|_next/image|favicon.ico|icon|apple-icon|opengraph-image|sitemap.xml|robots.txt|.*\\.(?:png|jpg|jpeg|svg|webp|ico|txt|xml)$).*)",
  ],
};
