"use client";

import { useEffect, useState } from "react";
import { Camera, RotateCcw, Save } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { SignedImage } from "@/components/SignedImage";
import { createClient } from "@/lib/supabase/client";
import type { UploadRules } from "@/types/database";

export default function AdminSettingsPage() {
  const [rules, setRules] = useState<UploadRules>({
    maxFileSizeMb: 25,
    allowedFormats: ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"],
    storageQuotaGb: 10,
    storageWarningPercent: 80,
    allowMemberUploads: true,
    allowMemberAlbumCreation: true,
    duplicateCheckEnabled: true,
  });
  const [saved, setSaved] = useState(false);
  const [logoPath, setLogoPath] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    Promise.all([
      supabase.from("app_settings").select("value").eq("key", "upload_rules").maybeSingle(),
      supabase.from("app_settings").select("value").eq("key", "site_branding").maybeSingle(),
    ]).then(([rulesRes, brandingRes]) => {
      const rulesVal = rulesRes.data?.value as Partial<UploadRules> | undefined;
      if (rulesVal) {
        setRules((prev) => ({ ...prev, ...rulesVal }));
      }
      const lp = (brandingRes.data?.value as { logoPath?: string } | null)?.logoPath || null;
      setLogoPath(lp);
    });
  }, []);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const ext = file.name.split(".").pop()?.toLowerCase() || "png";
    const path = `branding/site-logo-${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from("cousins-gallery")
      .upload(path, file, { contentType: file.type || "image/png", upsert: true });

    if (!error) {
      await supabase.from("app_settings").upsert({
        key: "site_branding",
        value: { logoPath: path },
        updated_by: user?.id || null,
        updated_at: new Date().toISOString(),
      });
      setLogoPath(path);
    }
    e.target.value = "";
  };

  const handleResetLogo = async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    await supabase.from("app_settings").upsert({
      key: "site_branding",
      value: { logoPath: null },
      updated_by: user?.id || null,
      updated_at: new Date().toISOString(),
    });
    setLogoPath(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    await supabase.from("app_settings").upsert({
      key: "upload_rules",
      value: rules,
      updated_by: user?.id || null,
      updated_at: new Date().toISOString(),
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <AdminShell>
      <div className="space-y-6 max-w-2xl">
        <div>
          <h1 className="font-serif text-3xl font-bold">Platform Settings</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Configure site logo, upload limits, duplicate detection, and storage warning thresholds.
          </p>
        </div>

        {/* Site Logo / Branding */}
        <div className="rounded-3xl glass-panel p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full overflow-hidden glass-btn-primary flex items-center justify-center shrink-0">
              {logoPath ? (
                <SignedImage storagePath={logoPath} alt="Site Logo" className="w-full h-full object-cover" />
              ) : (
                <Camera className="w-6 h-6" />
              )}
            </div>
            <div>
              <h2 className="font-semibold text-base">Navbar Logo Picture</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Upload a custom family emblem or photo for the top-left navbar logo.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <label className="px-4 py-2 rounded-full glass-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
              <Camera className="w-3.5 h-3.5" />
              Change Pic
              <input type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
            </label>
            {logoPath && (
              <button
                type="button"
                onClick={handleResetLogo}
                className="px-3.5 py-2 rounded-full glass-panel text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            )}
          </div>
        </div>

        <form
          onSubmit={handleSave}
          className="rounded-3xl glass-panel p-6 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Max File Size (MB)</label>
              <input
                type="number"
                min={1}
                max={50}
                value={rules.maxFileSizeMb}
                onChange={(e) => setRules({ ...rules, maxFileSizeMb: Number(e.target.value) })}
                className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Storage Reference Quota (GB)</label>
              <input
                type="number"
                min={1}
                value={rules.storageQuotaGb}
                onChange={(e) => setRules({ ...rules, storageQuotaGb: Number(e.target.value) })}
                className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Storage Warning (%)</label>
              <input
                type="number"
                min={10}
                max={99}
                value={rules.storageWarningPercent}
                onChange={(e) => setRules({ ...rules, storageWarningPercent: Number(e.target.value) })}
                className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
              />
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={rules.duplicateCheckEnabled}
                onChange={(e) => setRules({ ...rules, duplicateCheckEnabled: e.target.checked })}
                className="accent-[var(--accent)]"
              />
              Enable SHA-256 duplicate photo detection
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={rules.allowMemberUploads}
                onChange={(e) => setRules({ ...rules, allowMemberUploads: e.target.checked })}
                className="accent-[var(--accent)]"
              />
              Allow cousin members to upload photographs
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={rules.allowMemberAlbumCreation}
                onChange={(e) => setRules({ ...rules, allowMemberAlbumCreation: e.target.checked })}
                className="accent-[var(--accent)]"
              />
              Allow cousin members to create new albums
            </label>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              className="px-6 py-2.5 rounded-full glass-btn-primary text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              Save Settings
            </button>
            {saved && <span className="text-sm text-emerald-600 dark:text-emerald-400">Saved!</span>}
          </div>
        </form>
      </div>
    </AdminShell>
  );
}
