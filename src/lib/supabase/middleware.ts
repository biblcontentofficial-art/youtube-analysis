import { createServerClient } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

export interface MiddlewareSession {
  /** 미들웨어가 돌려줄 응답(세션이 갱신됐으면 새 쿠키가 실려 있다). 마지막에 읽는다 */
  response: () => NextResponse;
  /**
   * Supabase Auth 서버에 토큰을 확인해 로그인 사용자를 돌려준다(서울↔싱가포르 왕복 1회).
   * 보호 경로·숨긴 페이지처럼 미들웨어가 직접 막아야 하는 곳에서만 부른다. 한 요청 안에서는 한 번만 확인한다.
   */
  getVerifiedUser: () => Promise<User | null>;
}

export async function updateSession(request: NextRequest): Promise<MiddlewareSession> {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // 세션 갱신 (PKCE refresh): 쿠키의 토큰이 만료됐거나 곧 만료되면 여기서 새로 받아 쿠키를 다시 쓴다.
  // 전에는 getUser() 를 불러, 갱신과 별개로 매 요청 Supabase Auth 서버(싱가포르)를 왕복했다. 그래서 로그인한
  // 회원의 모든 요청(페이지·링크 미리 읽기·API)이 100ms 넘게 느려지고 Auth 호출이 쌓였다(2026-12-22 실측).
  // getSession() 은 만료 때만 서버에 다녀온다. 여기서 읽은 세션은 확인되지 않은 값이라 권한 판단에 쓰지 않는다.
  // 권한은 아래 getVerifiedUser(미들웨어)와 각 페이지·API 의 auth()/currentUser() 가 서버 확인으로 판단한다.
  await supabase.auth.getSession();

  let verified: Promise<User | null> | null = null;
  const getVerifiedUser = () => {
    if (!verified) {
      verified = supabase.auth
        .getUser()
        .then(({ data: { user } }) => user)
        .catch(() => null);
    }
    return verified;
  };

  return { response: () => supabaseResponse, getVerifiedUser };
}
