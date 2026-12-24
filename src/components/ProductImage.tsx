import { useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import { PLATFORM_LABELS } from '../lib/format';
import type { Platform } from '../types/models';

interface ProductImageProps {
  src?: string;
  alt: string;
  platform?: Platform;
  className?: string;
}

export function ProductImage({ src, alt, platform = 'other', className = 'w-full h-full object-cover' }: ProductImageProps) {
  const [failed, setFailed] = useState(false);

  const isSafe =
    Boolean(src) &&
    !failed &&
    (src!.startsWith('https://') || src!.startsWith('http://') || src!.startsWith('/src/assets/images/'));

  if (!isSafe) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#EEF2FF] via-[#F7F8FC] to-[#E0E7FF] flex flex-col items-center justify-center p-4 text-center">
        <ShoppingBag className="w-7 h-7 text-[#4F46E5]/70 mb-1.5" strokeWidth={1.6} />
        <span className="text-xs font-medium text-[#475569] line-clamp-1">
          {PLATFORM_LABELS[platform]}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
