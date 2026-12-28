'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AuthenticateWithRedirectCallback } from '@clerk/nextjs';

// Google sign-in started in a modal comes back to #/sso-callback on a page where
// the modal is closed again, so nothing is mounted to finish it. This does.
export default function SsoCallbackHandler() {
  const pathname = usePathname();
  const [isCallback, setIsCallback] = useState(false);

  useEffect(() => {
    setIsCallback(window.location.hash.startsWith('#/sso-callback'));
  }, [pathname]);

  // /sign-in and /sign-up show the form itself, which handles its own callback.
  if (!isCallback || pathname === '/sign-in' || pathname === '/sign-up') {
    return null;
  }

  return (
    <>
      <AuthenticateWithRedirectCallback
        signInUrl="/sign-in"
        signUpUrl="/sign-up"
        signInFallbackRedirectUrl="/"
        signUpFallbackRedirectUrl="/"
      />
      {/* Clerk's bot check renders here when a new account is created */}
      <div id="clerk-captcha" />
    </>
  );
}
