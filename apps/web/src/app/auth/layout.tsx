import type { Metadata } from "next";
import { type ReactNode, Suspense } from "react";

import { getSession } from "~/auth/server";
import { PostAuthRedirect } from "~/components/auth";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

/**
 * Auth pages are static (prerendered); the "already signed in" check reads
 * the session at request time, so it streams in behind its own boundary
 * instead of holding the forms back.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      {children}
    </>
  );
}

async function RedirectIfSignedIn() {
  const session = await getSession();
  if (session?.user) return <PostAuthRedirect />;
  return null;
}
