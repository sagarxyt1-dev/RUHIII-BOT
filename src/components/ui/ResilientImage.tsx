import { useState } from 'react';
import { Package } from 'lucide-react';
import { safeImageUrl } from '../../lib/types';

interface Props {
  src?: string;
  alt: string;
  className?: string;
}

export function ResilientImage({ src, alt, className = '' }: Props) {
  const [failed, setFailed] = useState(false);
  const resolved = src ? safeImageUrl(src) : '';

  if (!resolved || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#17171b] text-[#71717a] ${className}`}
        role="img"
        aria-label={alt}
      >
        <Package className="w-7 h-7 text-[#f97316]/70 mb-1.5" />
        <span className="text-xs px-3 text-center truncate max-w-full">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={resolved}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
