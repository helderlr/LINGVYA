import { NextResponse, type NextRequest } from "next/server";

import { ADMIN_COOKIE_NAME, verifyAdminToken } from "@/lib/admin/admin-token";
import { SESSION_COOKIE_NAME } from "@/lib/auth/constants";

const AUTH_PATHS = ["/login", "/cadastro", "/recuperar-senha"];

function isPublicPath(pathname: string): boolean {
  if (AUTH_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))) {
    return true;
  }
  if (pathname.startsWith("/api/auth/")) {
    return true;
  }
  if (
    pathname === "/admin/login" ||
    pathname === "/api/admin/login" ||
    pathname === "/api/admin/logout"
  ) {
    return true;
  }
  if (pathname.startsWith("/compartilhado/") || pathname.startsWith("/api/shared/")) {
    return true;
  }
  if (
    pathname === "/icon.svg" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/sw.js" ||
    pathname === "/offline.html" ||
    pathname.startsWith("/icons/") ||
    pathname.startsWith("/_next") ||
    pathname === "/favicon.ico" ||
    pathname === "/api/health"
  ) {
    return true;
  }
  return false;
}

function isAdminArea(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/") || pathname.startsWith("/api/admin/");
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const nextAction = request.headers.get("next-action");
  if (nextAction && nextAction.length !== 42) {
    return new NextResponse("Invalid Server Action request.", { status: 400 });
  }

  const hasUserSession = Boolean(request.cookies.get(SESSION_COOKIE_NAME)?.value);
  const hasAdmin = await verifyAdminToken(request.cookies.get(ADMIN_COOKIE_NAME)?.value);

  if (
    isAdminArea(pathname) &&
    pathname !== "/admin/login" &&
    pathname !== "/api/admin/login" &&
    pathname !== "/api/admin/logout"
  ) {
    if (!hasAdmin) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json(
          { error: "Acesso administrativo necessário.", code: "ADMIN_UNAUTHORIZED" },
          { status: 401 },
        );
      }
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/admin/login";
      loginUrl.search = "";
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  if (!hasUserSession && !isPublicPath(pathname)) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Autenticação necessária.", code: "UNAUTHORIZED" },
        { status: 401 },
      );
    }

    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (hasUserSession && AUTH_PATHS.some((path) => pathname === path)) {
    const home = request.nextUrl.clone();
    home.pathname = "/";
    home.search = "";
    return NextResponse.redirect(home);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
