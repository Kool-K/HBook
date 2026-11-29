import { updateSession } from '@/lib/supabase/middleware'
import { type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  return await updateSession(request)
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|icons/|manifest\\.json|sw\\.js|sw-push\\.js|workbox-.*\\.js|worker-.*\\.js|fallback-.*\\.js|offline|privacy|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
