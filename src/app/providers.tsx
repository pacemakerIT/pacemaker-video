'use client';

import { usePathname } from 'next/navigation';
import { ClerkProvider } from '@clerk/nextjs';
import { UserProvider } from '@/app/context/user-context';
import { PurchaseProvider } from '@/app/context/purchase-context';
import { FavoriteProvider } from '@/app/context/favorite-context';
import { CartProvider } from '@/app/context/cart-context';
import { Header } from '@/components/common/header';
import { Footer } from '@/components/common/footer';
import { Toaster } from '@/components/ui/sonner';
import SsoCallbackHandler from '@/components/auth/sso-callback-handler';

// Clerk's own screens (<SignIn />, <SignUp />) read their copy from here.
// Set once on the provider: components don't take a localization prop.
const clerkLocalization: React.ComponentProps<
  typeof ClerkProvider
>['localization'] = {
  socialButtonsBlockButton: 'Continue with google',
  formFieldInputPlaceholder__emailAddress: 'Email address',
  formFieldInputPlaceholder__emailAddress_username: 'Email address',
  formFieldInputPlaceholder__password: 'Password',
  formFieldInputPlaceholder__signUpPassword: 'Password',
  formFieldInputPlaceholder__firstName: 'First name',
  formFieldInputPlaceholder__lastName: 'Last name',
  formButtonPrimary: 'CONTINUE',
  dividerText: 'OR',
  backButton: 'Back to log in',
  formFieldLabel__newPassword: 'New password',
  formFieldLabel__confirmPassword: 'Confirm new password',
  signIn: {
    start: {
      title: 'Sign in to Pacemaker',
      titleCombined: 'Sign in to Pacemaker',
      subtitle: '',
      subtitleCombined: '',
      actionText: "Don't have an account?",
      actionLink: 'Sign up'
    },
    password: {
      title: 'Enter your password',
      subtitle: '',
      actionLink: 'Use another method'
    },
    forgotPasswordAlternativeMethods: {
      title: 'Reset your password',
      // Clerk's "OR" slot, styled as the intro line in clerk-appearance.ts.
      label__alternativeMethods: "We'll send you a 6-digit code.",
      blockButton__resetPassword: 'Send a code to my email'
    },
    forgotPassword: {
      title: 'Check your email',
      // Empty on purpose: Clerk still shows the (masked) address under the title.
      subtitle_email: '',
      resendButton: "Didn't get a code? Resend"
    },
    resetPassword: {
      title: 'Choose a new password',
      formButtonPrimary: 'RESET PASSWORD'
    }
  },
  signUp: {
    start: {
      title: 'Create your account',
      titleCombined: 'Create your account',
      subtitle: '',
      subtitleCombined: '',
      actionText: 'Already have an account?',
      actionLink: 'Log in'
    }
  }
};

export default function Providers({
  children
}: Readonly<{ children: React.ReactNode }>) {
  const pathname = usePathname();
  const isAdmin = pathname.startsWith('/admin');

  return (
    <ClerkProvider
      publishableKey={process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY}
      localization={clerkLocalization}
    >
      <SsoCallbackHandler />
      <UserProvider>
        <PurchaseProvider>
          <CartProvider>
            <FavoriteProvider>
              {!isAdmin && <Header />}
              <main>{children}</main>
              <Toaster />
              {!isAdmin && <Footer />}
            </FavoriteProvider>
          </CartProvider>
        </PurchaseProvider>
      </UserProvider>
    </ClerkProvider>
  );
}
