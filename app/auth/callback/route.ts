import { NextResponse, type NextRequest } from 'next/server';
import { userClient } from '@/lib/supabase/server';

/** The emailed sign-in link lands here; exchange its code for a session, then go to the app. */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  if (code) {
    const db = await userClient();
    const { error } = await db.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL('/', url.origin));
  }
  return NextResponse.redirect(new URL('/sign-in?error=link', url.origin));
}
