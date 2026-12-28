'use client';

import ClerkAuthForm from '@/components/auth/clerk-auth-form';

export default function SignUpPage() {
  return <ClerkAuthForm isPage initialMode="signup" />;
}
