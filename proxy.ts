import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

// Proxy (Next.js 16 name for middleware): persist token from query and protect routes
export function proxy(request: NextRequest) {
  const { nextUrl } = request
  const url = nextUrl.clone()

  // Skip API, static assets (public/), and _next files. Anything with a file
  // extension (logo.svg, fonts, favicon) is a public asset, never a page.
  if (
    url.pathname.startsWith('/_next') ||
    url.pathname.startsWith('/api') ||
    url.pathname.startsWith('/static') ||
    url.pathname.startsWith('/images') ||
    url.pathname.startsWith('/fonts') ||
    /\.[a-z0-9]+$/i.test(url.pathname)
  ) {
    return NextResponse.next()
  }

  // Allow login and public routes
  const publicPaths = ['/', '/login']
  if (publicPaths.includes(url.pathname)) {
    return NextResponse.next()
  }

  // If token is present in search params, persist it in a cookie but DO NOT redirect or remove it.
  const token = url.searchParams.get('token')
  if (token) {
    const res = NextResponse.next()
    // set a cookie to persist token (not httpOnly so client can read it if needed)
    res.cookies.set('authToken', token, { httpOnly: false, path: '/' })
    return res
  }

  // If no cookie, redirect to /login
  const cookieToken = request.cookies.get('authToken')
  if (!cookieToken) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: '/((?!_next/static|_next/image|favicon.ico|images/|fonts/).*)',
}
