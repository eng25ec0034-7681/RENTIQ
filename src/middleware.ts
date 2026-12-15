import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: { name: string; value: string; options: CookieOptions }[]
        ) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          response = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const publicPaths = [
    "/login",
    "/signup",
    "/reset-password",
    "/terms",
    "/privacy",
    "/access-denied",
  ];
  const isPublicPath =
    publicPaths.some(
      (path) => pathname === path || pathname.startsWith(`${path}/`)
    ) ||
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/_next/");

  if (!user && !isPublicPath) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/signup";
    return NextResponse.redirect(redirectUrl);
  }

  if (
    user &&
    pathname !== "/access-denied" &&
    !user.email?.toLowerCase().endsWith("@dsu.edu.in")
  ) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/access-denied";
    return NextResponse.redirect(redirectUrl);
  }

  if (user && user.email?.toLowerCase().endsWith("@dsu.edu.in")) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("onboarding_completed")
      .eq("id", user.id)
      .maybeSingle();

    const isCompleted = profile?.onboarding_completed === true;
    const isAuthPage =
      pathname === "/login" ||
      pathname.startsWith("/login/") ||
      pathname === "/signup" ||
      pathname.startsWith("/signup/");

    if (isCompleted && isAuthPage) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/";
      return NextResponse.redirect(redirectUrl);
    }

    const isOnboardingExempt =
      isPublicPath ||
      pathname === "/onboarding" ||
      pathname.startsWith("/onboarding/");

    if (!isCompleted && !isOnboardingExempt) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/onboarding";
      return NextResponse.redirect(redirectUrl);
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|api(?:/|$)|.*\\.[^/]+$).*)",
  ],
};
