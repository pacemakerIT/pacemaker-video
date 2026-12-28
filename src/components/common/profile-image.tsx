'use client';

import { useState } from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';

const DEFAULT_PROFILE_IMAGE = '/icons/user.svg';

interface ProfileImageProps {
  src?: string | null;
  alt: string;
  size: number;
  className?: string;
  /** Extra classes used only while an uploaded photo is shown. */
  photoClassName?: string;
}

/** Shows the user's photo, or the default icon when it is missing or broken. */
export default function ProfileImage({
  src,
  alt,
  size,
  className,
  photoClassName
}: ProfileImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const photo = src && src !== failedSrc ? src : null;

  return (
    <Image
      src={photo ?? DEFAULT_PROFILE_IMAGE}
      alt={alt}
      width={size}
      height={size}
      className={cn(
        'rounded-full object-cover',
        className,
        photo && photoClassName
      )}
      onError={() => photo && setFailedSrc(photo)}
    />
  );
}
