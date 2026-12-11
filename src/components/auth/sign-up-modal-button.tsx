'use client';

import { useState } from 'react';
import { Dialog } from '@headlessui/react';
import CustomAuthWrapper from '@/components/auth/custom-auth-wrapper';

export default function SignUpModalButton({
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
          'flex items-center gap-2 text-pace-base font-normal text-pace-gray-700 hover:text-pace-orange-800'
        }
      >
        Sign Up
      </button>

      <Dialog
        open={isOpen}
        onClose={() => setIsOpen(false)}
        className="relative z-[120] font-sans"
      >
        {/* 배경 */}
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm"
          aria-hidden="true"
        />

        {/* 모달 */}
        <div className="fixed inset-0 flex items-center justify-center p-4">
          <Dialog.Panel className="w-full max-w-[480px] flex items-center justify-center">
            {/* Wrapper에서 로그인/회원가입 전환 관리 */}
            <CustomAuthWrapper
              isPage={false}
              initialMode="signup" // 회원가입 모드로 시작
              closeModal={() => setIsOpen(false)}
            />
          </Dialog.Panel>
        </div>
      </Dialog>
    </>
  );
}
