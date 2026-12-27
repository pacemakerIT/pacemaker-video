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
  window.history.replaceState(null, '', '/workshops?page=2');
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

  it("forgets Clerk's step when the modal closes, however it closes", () => {
    const { unmount } = render(
      <ClerkAuthForm isPage={false} closeModal={vi.fn()} />
    );
    window.history.replaceState(null, '', '/workshops?page=2#/factor-one');
    unmount();
    expect(window.location.hash).toBe('');
    expect(window.location.pathname + window.location.search).toBe(
      '/workshops?page=2'
    );
  });

  it("forgets Clerk's step when switching between sign-in and sign-up", () => {
    render(<ClerkAuthForm isPage={false} closeModal={vi.fn()} />);
    window.history.replaceState(null, '', '/workshops#/factor-one');
    fireEvent.click(screen.getByText('Sign up'));
    expect(window.location.hash).toBe('');
  });

  it("keeps the page's own anchors and the full page's step", () => {
    const modal = render(<ClerkAuthForm isPage={false} closeModal={vi.fn()} />);
    window.history.replaceState(null, '', '/workshops#schedule');
    modal.unmount();
    expect(window.location.hash).toBe('#schedule');

    const page = render(<ClerkAuthForm isPage />);
    window.history.replaceState(null, '', '/sign-in#/factor-one');
    page.unmount();
    expect(window.location.hash).toBe('#/factor-one');
  });

  it('returns home when the full page is closed', () => {
    render(<ClerkAuthForm isPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Close modal' }));
    expect(push).toHaveBeenCalledWith('/');
  });
});
