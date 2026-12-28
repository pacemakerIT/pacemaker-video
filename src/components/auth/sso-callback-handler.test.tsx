import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SsoCallbackHandler from '@/components/auth/sso-callback-handler';

vi.mock('next/navigation', () => ({
  usePathname: () => window.location.pathname
}));
vi.mock('@clerk/nextjs', () => ({
  AuthenticateWithRedirectCallback: () => <p>Finishing sign-in</p>
}));

afterEach(cleanup);

describe('SsoCallbackHandler', () => {
  it.each([
    ['/workshops#/sso-callback?code=1', true],
    ['/workshops', false],
    ['/workshops#/factor-one', false],
    ['/sign-in#/sso-callback', false],
    ['/sign-up#/sso-callback', false]
  ])('on %s, finishes the sign-in: %s', (url, handles) => {
    window.history.replaceState(null, '', url);
    render(<SsoCallbackHandler />);
    expect(screen.queryByText('Finishing sign-in') !== null).toBe(handles);
  });
});
