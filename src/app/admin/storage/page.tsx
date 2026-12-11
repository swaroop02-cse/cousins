"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, HardDrive } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { createClient } from "@/lib/supabase/client";
import { formatBytes } from "@/lib/storage";
import type { Photo, UploadRules } from "@/types/database";

export default function AdminStoragePage() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [quotaGb, setQuotaGb] = useState(10);
  const [warningPercent, setWarningPercent] = useState(80);

  useEffect(() => {
    const supabase = createClient();
    Promise.all([
      supabase.from("photos").select("*").order("file_size", { ascending: false }),
      supabase.from("app_settings").select("value").eq("key", "upload_rules").maybeSingle(),
    ]).then(([pRes, sRes]) => {
      if (pRes.data) setPhotos(pRes.data as Photo[]);
      if (sRes.data?.value) {
        const rules = sRes.data.value as Partial<UploadRules>;
        if (rules.storageQuotaGb) setQuotaGb(rules.storageQuotaGb);
        if (rules.storageWarningPercent) setWarningPercent(rules.storageWarningPercent);
      }
    });
  }, []);

  const totalBytes = photos.reduce((sum, p) => sum + (Number(p.file_size) || 0), 0);
  const quotaBytes = quotaGb * 1024 * 1024 * 1024;
  const usedPercent = Math.min(100, (totalBytes / quotaBytes) * 100);
  const isWarning = usedPercent >= warningPercent;

  return (
    <AdminShell>
      <div className="space-y-6">
        <div>
          <h1 className="font-serif text-3xl font-bold flex items-center gap-2.5">
            <HardDrive className="w-7 h-7 text-[var(--accent)]" />
            Storage Monitoring
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Track Supabase Storage usage against your configured capacity threshold.
          </p>
        </div>

        {isWarning && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-800 p-4 flex items-center gap-3 text-sm text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            Storage usage has reached {usedPercent.toFixed(1)}% of your {quotaGb} GB configured threshold.
          </div>
        )}

        <div className="rounded-3xl glass-panel p-6 space-y-4">
          <div className="flex items-baseline justify-between">
            <div>
              <p className="text-xs text-[var(--text-secondary)] uppercase">Total Storage Used</p>
              <p className="font-serif text-3xl font-bold">{formatBytes(totalBytes)}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-[var(--text-secondary)]">Configured Reference Limit</p>
              <p className="font-semibold text-sm">{quotaGb} GB ({photos.length} files)</p>
            </div>
          </div>

          <div className="w-full h-3 rounded-full bg-[var(--bg-primary)] border border-[var(--border-color)] overflow-hidden">
            <div
              className={`h-full transition-all ${isWarning ? "bg-amber-500" : "bg-[var(--accent)]"}`}
              style={{ width: `${usedPercent}%` }}
            />
          </div>
        </div>

        <div className="rounded-3xl glass-panel p-6 space-y-4">
          <h2 className="font-serif text-xl font-bold">Largest Photographs</h2>
          {photos.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">No photographs stored yet.</p>
          ) : (
            <div className="space-y-2">
              {photos.slice(0, 10).map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm"
                >
                  <span className="font-medium truncate">{p.title || p.storage_path}</span>
                  <span className="text-xs text-[var(--text-secondary)] shrink-0">{formatBytes(p.file_size)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AdminShell>
  );
}
