import { createClient } from "@/lib/supabase/client";

const BUCKET = "cousins-gallery";
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

export async function getSignedUrls(paths: string[], expiresInSeconds = 3600): Promise<Record<string, string>> {
  const unique = Array.from(new Set(paths.filter(Boolean)));
  const result: Record<string, string> = {};
  const toFetch: string[] = [];
  const now = Date.now();

  for (const path of unique) {
    const cached = signedUrlCache.get(path);
    if (cached && cached.expiresAt > now + 60_000) {
      result[path] = cached.url;
    } else {
      toFetch.push(path);
    }
  }

  if (toFetch.length === 0) return result;

  const supabase = createClient();
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(toFetch, expiresInSeconds);

  if (error || !data) {
    return result;
  }

  for (const item of data) {
    if (item.path && item.signedUrl) {
      result[item.path] = item.signedUrl;
      signedUrlCache.set(item.path, {
        url: item.signedUrl,
        expiresAt: now + expiresInSeconds * 1000,
      });
    }
  }

  return result;
}

export async function getSingleSignedUrl(path: string, expiresInSeconds = 3600, downloadName?: string): Promise<string | null> {
  if (!path) return null;
  const supabase = createClient();
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, expiresInSeconds, downloadName ? { download: downloadName } : undefined);

  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function computeFileSha256(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(hashBuffer), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function createThumbnailAndDimensions(
  file: File,
  maxWidth = 720
): Promise<{ thumbnailBlob: Blob | null; width: number | null; height: number | null }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;
      try {
        const scale = width > maxWidth ? maxWidth / width : 1;
        const targetW = Math.max(1, Math.round(width * scale));
        const targetH = Math.max(1, Math.round(height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(url);
          resolve({ thumbnailBlob: null, width, height });
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(url);
            resolve({ thumbnailBlob: blob, width, height });
          },
          "image/webp",
          0.82
        );
      } catch {
        URL.revokeObjectURL(url);
        resolve({ thumbnailBlob: null, width, height });
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ thumbnailBlob: null, width: null, height: null });
    };
    img.src = url;
  });
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.floor(Math.log(bytes) / Math.log(1024));
  const value = bytes / Math.pow(1024, idx);
  return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}
