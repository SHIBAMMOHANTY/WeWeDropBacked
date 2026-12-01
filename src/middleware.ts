import { NextRequest, NextResponse } from 'next/server';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization, x-agent-key, x-user-id, x-role, x-user-type, x-filter-role',
  'Access-Control-Max-Age': '86400',
};

/**
 * Global Edge Middleware for all /api/* routes:
 * Short-circuits CORS OPTIONS preflight requests at the Edge (~5ms)
 * without booting Node.js or Prisma serverless functions.
 */
export function middleware(req: NextRequest) {
  if (req.method === 'OPTIONS') {
    return new NextResponse(null, {
      status: 204,
      headers: CORS_HEADERS,
    });
  }

  return NextResponse.next();
}

export const config = {
  matcher: '/api/:path*',
};
