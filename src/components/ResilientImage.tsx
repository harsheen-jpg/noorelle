import React, { useEffect, useState } from 'react';

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export const ResilientImage: React.FC<ResilientImageProps> = ({
  src,
  alt,
  className = '',
  fallbackTitle,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#2B1B18] via-[#3F2622] to-[#1A1210] p-6 text-center text-[#EBC9BA] ${className}`}
        role="img"
        aria-label={alt}
      >
        <svg viewBox="0 0 40 40" className="h-9 w-9 opacity-80" fill="none" stroke="currentColor" strokeWidth="1.2">
          <polygon points="20,4 32,14 20,36 8,14" />
          <line x1="8" y1="14" x2="32" y2="14" />
          <line x1="20" y1="4" x2="14" y2="14" />
          <line x1="20" y1="4" x2="26" y2="14" />
          <line x1="14" y1="14" x2="20" y2="36" />
          <line x1="26" y1="14" x2="20" y2="36" />
        </svg>
        <span className="mt-3 font-serif text-lg tracking-wide text-white">
          {fallbackTitle || 'NOORELLE'}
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
};
