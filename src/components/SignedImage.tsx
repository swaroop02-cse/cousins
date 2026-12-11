"use client";

import { useEffect, useState } from "react";
import { getSignedUrls } from "@/lib/storage";

interface SignedImageProps {
  storagePath: string | null | undefined;
  preloadedUrl?: string;
  alt: string;
  className?: string;
  onClick?: () => void;
}

export function SignedImage({
  storagePath,
  preloadedUrl,
  alt,
  className = "",
  onClick,
}: SignedImageProps) {
  const [url, setUrl] = useState<string | null>(preloadedUrl || null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (preloadedUrl) {
      setUrl(preloadedUrl);
      return;
    }
    if (!storagePath) {
      setUrl(null);
      return;
    }
    let cancelled = false;
    getSignedUrls([storagePath]).then((map) => {
      if (!cancelled && map[storagePath]) {
        setUrl(map[storagePath]);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [storagePath, preloadedUrl]);

  if (!storagePath || failed) {
    return (
      <div
        onClick={onClick}
        className={`flex items-center justify-center bg-[var(--soft-pink)]/40 text-[var(--text-secondary)] text-xs ${className}`}
      >
        Memory Photo
      </div>
    );
  }

  if (!url) {
    return (
      <div
        onClick={onClick}
        className={`animate-pulse bg-[var(--border-color)]/60 ${className}`}
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={alt}
      loading="lazy"
      onClick={onClick}
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
