import { NextResponse, type NextRequest } from "next/server";

// Optimistic check only: pages and API routes verify the session themselves.
export function proxy(request: NextRequest) {
  // WooCommerce's server delivers keys here without a session; the route checks the sign-in state itself.
  if (request.nextUrl.pathname === "/api/connect/woocommerce/keys") return NextResponse.next();
  if (!request.cookies.has("sm_session")) {
    // Sign-in pages are opened in the browser, so send people to log in rather than return JSON.
    const isConnectPage = /^\/api\/connect\/[^/]+\/(start|callback)$/.test(request.nextUrl.pathname);
    if (request.nextUrl.pathname.startsWith("/api/") && !isConnectPage) {
      return Response.json({ error: "Not signed in" }, { status: 401 });
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/overview/:path*",
    "/chat/:path*",
    "/products/:path*",
    "/platforms/:path*",
    "/activity/:path*",
    "/settings/:path*",
    "/autopilot/:path*",
    "/welcome/:path*",
    "/api/:path*",
  ],
};
