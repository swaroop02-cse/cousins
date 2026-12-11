"use client";

import { useState } from "react";
import { Lock, Moon, Sun } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useTheme } from "@/components/ThemeProvider";
import { createClient } from "@/lib/supabase/client";

export default function SettingsPage() {
  const { theme, toggleTheme } = useTheme();
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setError(null);
    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setSaving(true);
    const supabase = createClient();
    const { error: err } = await supabase.auth.updateUser({ password: newPassword });
    setSaving(false);
    if (err) {
      setError(err.message);
    } else {
      setMsg("Password updated successfully.");
      setNewPassword("");
      setConfirm("");
    }
  };

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <h1 className="font-serif text-3xl font-bold">Account Settings</h1>

        <div className="rounded-3xl glass-panel p-6 flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-base">Appearance Theme</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Switch between warm gallery light mode and dark mode.
            </p>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="px-4 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            {theme === "dark" ? <Sun className="w-4 h-4 text-[var(--warm-gold)]" /> : <Moon className="w-4 h-4" />}
            {theme === "dark" ? "Light Mode" : "Dark Mode"}
          </button>
        </div>

        <form
          onSubmit={handlePasswordChange}
          className="rounded-3xl glass-panel p-6 space-y-4"
        >
          <h2 className="font-semibold text-base flex items-center gap-2">
            <Lock className="w-4 h-4 text-[var(--accent)]" />
            Change Password
          </h2>

          {msg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 dark:border-emerald-800 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-200">
              {msg}
            </div>
          )}
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/40 dark:border-red-800 px-4 py-2.5 text-sm text-red-700 dark:text-red-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 8 chars)"
              className="px-3.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
            />
            <input
              type="password"
              required
              minLength={8}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Confirm new password"
              className="px-3.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-full glass-btn-primary text-sm font-semibold cursor-pointer"
          >
            {saving ? "Updating..." : "Update Password"}
          </button>
        </form>
      </div>
    </AppShell>
  );
}
