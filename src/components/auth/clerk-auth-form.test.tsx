import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ClerkAuthForm from '@/components/auth/clerk-auth-form';

const auth = vi.hoisted(() => ({ isSignedIn: false }));
const push = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@clerk/nextjs', () => ({
  useAuth: () => auth,
  SignIn: ({ signUpUrl }: { signUpUrl: string }) => (
    <div>
      <h1>Sign in form</h1>
      <a href={`${signUpUrl}#/?redirect_url=x`}>Sign up</a>
      <a href="#/factor-one">Next step</a>
    </div>
  ),
  SignUp: ({ signInUrl }: { signInUrl: string }) => (
    <div>
      <h1>Sign up form</h1>
      <a href={signInUrl}>Log in</a>
    </div>
  )
}));

beforeEach(() => {
  auth.isSignedIn = false;
  push.mockClear();
});
afterEach(cleanup);

describe('ClerkAuthForm', () => {
  it('switches between sign-in and sign-up inside the modal', () => {
    render(<ClerkAuthForm isPage={false} closeModal={vi.fn()} />);

    // fireEvent returns false when the link's navigation was prevented.
    expect(fireEvent.click(screen.getByText('Sign up'))).toBe(false);
    expect(screen.getByText('Sign up form')).toBeInTheDocument();

    expect(fireEvent.click(screen.getByText('Log in'))).toBe(false);
    expect(screen.getByText('Sign in form')).toBeInTheDocument();
  });

  it("leaves Clerk's other links alone in the modal", () => {
    render(<ClerkAuthForm isPage={false} closeModal={vi.fn()} />);
    expect(fireEvent.click(screen.getByText('Next step'))).toBe(true);
    expect(screen.getByText('Sign in form')).toBeInTheDocument();
  });

  it('lets the links navigate on the full page', () => {
    render(<ClerkAuthForm isPage />);
    expect(fireEvent.click(screen.getByText('Sign up'))).toBe(true);
    expect(screen.getByText('Sign in form')).toBeInTheDocument();
  });

  it('closes the modal once the user is signed in', () => {
    const closeModal = vi.fn();
    const { rerender } = render(
      <ClerkAuthForm isPage={false} closeModal={closeModal} />
    );
    expect(closeModal).not.toHaveBeenCalled();

    auth.isSignedIn = true;
    rerender(<ClerkAuthForm isPage={false} closeModal={closeModal} />);
    expect(closeModal).toHaveBeenCalled();
  });

  it('returns home when the full page is closed', () => {
    render(<ClerkAuthForm isPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Close modal' }));
    expect(push).toHaveBeenCalledWith('/');
  });
});
