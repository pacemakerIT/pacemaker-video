'use client';

import ClerkAuthForm from '@/components/auth/clerk-auth-form';

export default function SignInPage() {
  return <ClerkAuthForm isPage initialMode="signin" />;
}
