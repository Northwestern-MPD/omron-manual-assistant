import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

/** Keeps the Supabase session fresh and sends signed-out visitors to sign-in. */
export async function proxy(request: NextRequest) {
  // Screenshot previews only: never active in a production build.
  if (process.env.NODE_ENV === 'development' && process.env.PREVIEW_NO_AUTH === '1') return NextResponse.next();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
      },
    },
  });
  const { data } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;
  const isPublic = path.startsWith('/sign-in') || path.startsWith('/auth/');
  if (!data.user && !isPublic) {
    return NextResponse.redirect(new URL('/sign-in', request.url));
  }
  return response;
}

export const config = {
  // Pages only: API routes answer 401 themselves; static files and the sweep skip this.
  matcher: ['/((?!api/|_next/|favicon.ico|.*\\.(?:png|jpg|svg|webp|woff2)$).*)'],
};
