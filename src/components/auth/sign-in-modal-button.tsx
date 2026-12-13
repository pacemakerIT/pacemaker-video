'use client';

import { useState } from 'react';
import SignInModal from '@/components/auth/sign-in-modal';
import Image from 'next/image';

export default function SignInModalButton({
  className,
  onOpen
}: {
  className?: string;
  onOpen?: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => {
          onOpen?.();
          setIsOpen(true);
        }}
        className={
          className ||
          'flex items-center gap-2 text-pace-base font-normal text-pace-orange-800 hover:text-pace-orange-600'
        }
      >
        {!className && (
          <Image
            src="/icons/login.svg"
            alt="로그인 아이콘"
            width={24}
            height={24}
            className="align-middle"
          />
        )}
        Login
      </button>

      <SignInModal isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  );
}
