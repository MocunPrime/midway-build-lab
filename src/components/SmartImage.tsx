import { useEffect, useState } from 'react';
import { textInitial } from '../lib/format';

interface SmartImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackClassName?: string;
  fallbackText?: string;
  eager?: boolean;
}

export function SmartImage({
  src,
  alt,
  className = '',
  fallbackClassName = '',
  fallbackText,
  eager = false,
}: SmartImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <span className={`smart-image-fallback ${className} ${fallbackClassName}`} aria-label={alt}>
        {fallbackText || textInitial(alt)}
      </span>
    );
  }

  return (
    <img
      className={`smart-image ${className}`}
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}
