import type { ReactNode } from 'react';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Header } from '@/components/common/header';

vi.mock('@clerk/nextjs', () => ({
  Show: ({ when, children }: { when: string; children: ReactNode }) =>
    when === 'signed-out' ? children : null
}));
vi.mock('next/navigation', () => ({ usePathname: () => '/workshops' }));
vi.mock('@/app/context/cart-context', () => ({
  useCartContext: () => ({ cart: [] })
}));
vi.mock('@/components/user/user-drop-down', () => ({ default: () => null }));
vi.mock('@/components/auth/custom-auth-wrapper', () => ({
  default: ({
    initialMode,
    closeModal
  }: {
    initialMode: string;
    closeModal: () => void;
  }) => (
    <div>
      <h2>{initialMode === 'signin' ? 'Sign in form' : 'Sign up form'}</h2>
      <button onClick={closeModal}>Close form</button>
    </div>
  )
}));

afterEach(() => {
  cleanup();
  document.body.style.overflow = '';
});

describe('Header authentication modals', () => {
  it.each([
    ['Login', 'Sign in form'],
    ['Sign Up', 'Sign up form']
  ])(
    'closes the mobile menu when opening %s and keeps it closed after dismissal',
    async (buttonName, formTitle) => {
      const { container } = render(<Header />);
      const toggle = screen.getByRole('button', { name: 'Open menu' });
      const menu = container.querySelector('#mobile-navigation') as HTMLElement;
      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      expect(document.body.style.overflow).toBe('hidden');

      fireEvent.click(within(menu).getByRole('button', { name: buttonName }));
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText(formTitle)).toBeInTheDocument();
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect(menu).toHaveClass('pointer-events-none', 'opacity-0');
      expect(document.body.style.overflow).not.toBe('hidden');

      fireEvent.click(
        within(dialog).getByRole('button', { name: 'Close form' })
      );
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      );
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
    }
  );

  it.each(['Login', 'Sign Up'])(
    'continues to open %s from desktop navigation',
    async (buttonName) => {
      const { container } = render(<Header />);
      const auth = container.querySelector('.nav-right') as HTMLElement;
      fireEvent.click(within(auth).getByRole('button', { name: buttonName }));
      const dialog = await screen.findByRole('dialog');
      expect(
        within(dialog).getByRole('button', { name: 'Close form' })
      ).toBeInTheDocument();
      fireEvent.click(
        within(dialog).getByRole('button', { name: 'Close form' })
      );
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      );
    }
  );
});
