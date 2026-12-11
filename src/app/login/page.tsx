"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Camera, Lock, Mail, Eye, EyeOff, Ticket } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const inviteToken = searchParams.get("token");
  const verified = searchParams.get("verified") === "true";
  const errorParam = searchParams.get("error");
  const nextPath = searchParams.get("next") || "/home";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    errorParam === "suspended"
      ? "Your account has been suspended by an administrator."
      : errorParam === "unauthorized"
      ? "Your account does not have active family gallery access."
      : null
  );

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const supabase = createClient();
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (signInError) {
        setError(signInError.message);
        setLoading(false);
        return;
      }

      if (data.user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("status")
          .eq("id", data.user.id)
          .single();

        if (!profile || profile.status === "suspended") {
          await supabase.auth.signOut();
          setError("Your account is suspended or not authorized for this private gallery.");
          setLoading(false);
          return;
        }
      }

      if (!rememberMe) {
        sessionStorage.setItem("cousins-ephemeral-session", "1");
      }

      router.push(nextPath);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md animate-glass-in">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl glass-btn-primary mb-4">
            <Camera className="w-7 h-7 text-white" />
          </div>
          <p className="text-xs font-semibold tracking-widest uppercase text-[var(--accent)] mb-2">
            COUSINS FOREVER ❤️
          </p>
          <h1 className="font-serif text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            Welcome Back to Our Little World ❤️
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Your memories are just one login away.
          </p>
        </div>

        <div className="rounded-3xl glass-panel-strong p-6 sm:p-8">
          {verified && (
            <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 dark:border-emerald-800 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
              Email verified! You can now sign in to the family gallery.
            </div>
          )}

          {error && (
            <div className="mb-5 rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/40 dark:border-red-800 px-4 py-3 text-sm text-red-700 dark:text-red-200">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1.5" htmlFor="email">
                Email address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="cousin@family.com"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl glass-input text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1.5" htmlFor="password">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl glass-input text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-sm">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-[var(--border-color)] accent-[var(--accent)]"
                />
                <span className="text-[var(--text-secondary)]">Remember me</span>
              </label>
              <Link href="/forgot-password" className="text-[var(--accent)] hover:underline font-medium">
                Forgot password?
              </Link>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-full glass-btn-primary font-semibold text-sm disabled:opacity-60 cursor-pointer"
            >
              {loading ? "Signing in..." : "Login"}
            </button>

            {inviteToken && (
              <Link
                href={`/invite/accept?token=${encodeURIComponent(inviteToken)}`}
                className="w-full py-2.5 px-4 rounded-full glass-panel font-semibold text-sm flex items-center justify-center gap-2 hover:scale-[1.01] transition-transform"
              >
                <Ticket className="w-4 h-4 text-[var(--accent)]" />
                Accept Invitation
              </Link>
            )}
          </form>

          <div className="mt-6 pt-5 border-t border-[var(--glass-border)] text-center">
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Private Family Gallery – Invitation Only.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg-primary)]" />}>
      <LoginForm />
    </Suspense>
  );
}
