import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ image: null as string | null }));

vi.mock('next/navigation', () => ({
  usePathname: () => '/mypage/cart',
  useRouter: () => ({ push: vi.fn() })
}));
vi.mock('@/app/context/user-context', () => ({
  getUserDisplayName: () => 'Jamie',
  useUserContext: () => ({ user: { image: mocks.image } })
}));

import MyAccountSidebar from './my-account-side-bar';
import CartSidebar from './my-page-side-bar';

afterEach(cleanup);

describe.each([
  ['account', () => <MyAccountSidebar />],
  ['cart', () => <CartSidebar cartDesign />]
])('%s sidebar profile image', (_name, renderSidebar) => {
  it('uses the default icon without a photo', () => {
    mocks.image = null;
    render(renderSidebar());
    expect(screen.getByAltText('Jamie profile')).toHaveAttribute(
      'src',
      '/icons/user.svg'
    );
  });

  it('uses the uploaded photo', () => {
    mocks.image = 'https://img.clerk.com/photo';
    render(renderSidebar());
    expect(
      decodeURIComponent(
        screen.getByAltText('Jamie profile').getAttribute('src') ?? ''
      )
    ).toContain('https://img.clerk.com/photo');
  });
});
