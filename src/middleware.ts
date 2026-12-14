import { NextResponse, type NextRequest } from "next/server";

const COOKIE_NAME = "maddie_host";

function expectedToken(): string {
  const password = process.env.HOST_PASSWORD ?? "maddie30";
  const secret = process.env.HOST_SECRET ?? password;
  // Edge-safe token: not cryptographic HMAC, fine for a private party host cookie.
  return `host:${secret}:${password}`;
}

function isAuthed(request: NextRequest): boolean {
  const value = request.cookies.get(COOKIE_NAME)?.value;
  return Boolean(value && value === expectedToken());
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/host") && pathname !== "/host/login") {
    if (!isAuthed(request)) {
      const url = request.nextUrl.clone();
      url.pathname = "/host/login";
      return NextResponse.redirect(url);
    }
  }
  if (pathname === "/host/login" && isAuthed(request)) {
    const url = request.nextUrl.clone();
    url.pathname = "/host";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/host", "/host/:path*"],
};
