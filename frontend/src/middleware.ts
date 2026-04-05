import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";

const PUBLIC_PATHS = ["/login"];
const PROFILE_SETUP_PATH = "/setup-profile";

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

function isNextInternalPath(pathname: string): boolean {
  return (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname.startsWith("/robots.txt") ||
    pathname.startsWith("/sitemap") ||
    pathname.startsWith("/api/auth")
  );
}

async function hasProfile(backendToken: string): Promise<boolean> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

  try {
    const response = await fetch(`${baseUrl}/api/profile`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${backendToken}`,
      },
      cache: "no-store",
    });

    if (response.status === 404) {
      return false;
    }

    return response.ok;
  } catch {
    // Avoid hard-locking navigation if backend is temporarily unavailable.
    return true;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (isNextInternalPath(pathname)) {
    return NextResponse.next();
  }

  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });

  if (!token) {
    if (isPublicPath(pathname)) {
      return NextResponse.next();
    }

    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("callbackUrl", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  if (pathname === "/login") {
    return NextResponse.redirect(new URL("/", request.url));
  }

  const backendToken = typeof token.backendToken === "string" ? token.backendToken : "";
  const profileExists = backendToken ? await hasProfile(backendToken) : false;

  const isSetupRoute = pathname === PROFILE_SETUP_PATH || pathname.startsWith(`${PROFILE_SETUP_PATH}/`);

  if (!profileExists && !isSetupRoute) {
    return NextResponse.redirect(new URL(PROFILE_SETUP_PATH, request.url));
  }

  if (profileExists && isSetupRoute) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
