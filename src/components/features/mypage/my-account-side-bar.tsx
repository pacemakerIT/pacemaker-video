'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { getUserDisplayName, useUserContext } from '@/app/context/user-context';
import ProfileImage from '@/components/common/profile-image';
import {
  Heart,
  History,
  Settings,
  ShoppingCart,
  UserRound
} from 'lucide-react';

const menuItems = [
  { label: 'My Account', href: '/mypage', icon: UserRound },
  { label: 'Cart', href: '/mypage/cart', icon: ShoppingCart },
  { label: 'Wish list', href: '/mypage/favorites', icon: Heart },
  { label: 'Order History', href: '/mypage/purchases', icon: History }
];

export default function MyPageSidebar() {
  const { user } = useUserContext();
  const pathname = usePathname();
  const router = useRouter();

  return (
    <aside className="w-full shrink-0 lg:w-[320px]">
      <div className="relative flex flex-col items-center border border-gray-100 bg-white p-6 shadow-card lg:sticky lg:top-28">
        <button
          type="button"
          className="absolute right-4 top-4 rounded-2xl p-2.5 text-body-text transition-colors hover:bg-orange/10 hover:text-orange"
          aria-label="Settings"
          onClick={() => router.push('/mypage/setting')}
        >
          <Settings className="h-5 w-5" />
        </button>

        <ProfileImage
          src={user?.image}
          alt={`${getUserDisplayName(user)} profile`}
          size={112}
          className="mb-4 h-28 w-28"
          photoClassName="border-4 border-orange/10 p-1 shadow-sm"
        />

        <h2 className="mb-6 font-headline text-xl font-bold text-navy">
          {getUserDisplayName(user)}
        </h2>

        <nav className="flex w-full flex-col gap-1 border-t border-gray-100 pt-4">
          {menuItems.map((item) => {
            const isActive =
              pathname === item.href ||
              (item.href === '/mypage/cart' &&
                pathname === '/mypage/payment-success');
            const Icon = item.icon;

            return (
              <Link
                key={item.label}
                href={item.href}
                className={`flex items-center gap-3 px-4 py-3.5 font-headline transition-colors ${
                  isActive
                    ? 'border-l-4 border-orange bg-orange/10 font-bold text-orange'
                    : 'font-medium text-body-text hover:bg-gray-soft hover:text-navy'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}
