'use client';

import { useEffect, useState, type MouseEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { SignIn, SignUp, useAuth } from '@clerk/nextjs';
import { X } from 'lucide-react';
import { clerkAppearance } from '@/lib/clerk-appearance';

const SIGN_IN_URL = '/sign-in';
const SIGN_UP_URL = '/sign-up';

// Clerk keeps its current step in the URL hash (#/factor-one). Drop it, or the
// next form starts mid-flow and can leave for Clerk's hosted pages.
function clearClerkStep() {
  if (!window.location.hash.startsWith('#/')) return;
  const { pathname, search } = window.location;
  window.history.replaceState(window.history.state, '', pathname + search);
}

type Props = {
  isPage?: boolean;
  closeModal?: () => void;
  initialMode?: 'signin' | 'signup';
};

// Clerk's own <SignIn /> / <SignUp />, styled by clerkAppearance.
// Hash routing keeps every step on the current page, so it works in a modal
// and the /sign-in and /sign-up routes don't have to be catch-all routes.
export default function ClerkAuthForm({
  isPage = true,
  closeModal,
  initialMode = 'signin'
}: Props) {
  const router = useRouter();
  const { isSignedIn } = useAuth();
  const [mode, setMode] = useState(initialMode);

  // Covers every way a modal closes: the X button, Escape and the backdrop.
  useEffect(() => {
    if (isPage) return;
    return clearClerkStep;
  }, [isPage]);

  // Clerk redirects after sign-in, but a modal already on that page stays open.
  useEffect(() => {
    if (isSignedIn) closeModal?.();
  }, [isSignedIn, closeModal]);

  const handleClose = () => {
    if (closeModal) {
      closeModal();
    } else {
      router.push('/');
    }
  };

  // Clerk's "Sign up" / "Log in" links leave for the other page. In a modal,
  // swap the form in place instead.
  const handleClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (isPage || !(event.target instanceof Element)) return;
    const link = event.target.closest('a');
    if (!link) return;

    const { pathname } = new URL(link.href, window.location.href);
    if (pathname !== SIGN_IN_URL && pathname !== SIGN_UP_URL) return;

    event.preventDefault();
    event.stopPropagation();
    clearClerkStep();
    setMode(pathname === SIGN_UP_URL ? 'signup' : 'signin');
  };

  const card = (
    <div
      className="relative z-10 w-full max-w-[480px]"
      onClickCapture={handleClickCapture}
    >
      {mode === 'signin' ? (
        <SignIn
          routing="hash"
          appearance={clerkAppearance}
          signUpUrl={SIGN_UP_URL}
          fallbackRedirectUrl="/"
          signUpFallbackRedirectUrl="/"
        />
      ) : (
        <SignUp
          routing="hash"
          appearance={clerkAppearance}
          signInUrl={SIGN_IN_URL}
          fallbackRedirectUrl="/"
          signInFallbackRedirectUrl="/"
        />
      )}

      {/* 44px touch target for WCAG */}
      <button
        type="button"
        onClick={handleClose}
        className="absolute right-6 top-6 z-10 w-11 h-11 rounded-full flex items-center justify-center text-gray-400 hover:text-navy hover:bg-gray-soft transition-colors cursor-pointer"
        aria-label="Close modal"
      >
        <X className="w-5 h-5" />
      </button>
    </div>
  );

  return isPage ? (
    <div className="min-h-screen relative flex items-center justify-center p-4 font-body bg-[#f9fafb]">
      {/* Clicking the backdrop returns to the main page */}
      <Link
        href="/"
        className="absolute inset-0 bg-black/60 backdrop-blur-sm z-0"
        aria-label="Close modal and return to main page"
      />
      {card}
    </div>
  ) : (
    card
  );
}
