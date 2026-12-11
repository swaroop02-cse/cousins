"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Camera, CheckCircle2, Lock, Mail, User, AlertTriangle, Calendar } from "lucide-react";

interface ValidationState {
  loading: boolean;
  valid: boolean;
  reason?: string;
  invitedName?: string;
  maskedEmail?: string;
  email?: string;
  role?: string;
  expiresAt?: string;
}

function AcceptInvitationContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [validation, setValidation] = useState<ValidationState>({
    loading: true,
    valid: false,
  });
  const [fullName, setFullName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [birthday, setBirthday] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [completedMessage, setCompletedMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setValidation({
        loading: false,
        valid: false,
        reason: "No invitation token was provided in this link.",
      });
      return;
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    fetch(`${supabaseUrl}/functions/v1/validate-invitation`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: anonKey || "",
      },
      body: JSON.stringify({ token }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.valid) {
          setValidation({
            loading: false,
            valid: true,
            invitedName: data.invitedName,
            maskedEmail: data.maskedEmail,
            email: data.email,
            role: data.role,
            expiresAt: data.expiresAt,
          });
          setFullName(data.invitedName || "");
          setDisplayName(data.invitedName || "");
        } else {
          setValidation({
            loading: false,
            valid: false,
            reason: data.reason || "Invalid or expired invitation.",
          });
        }
      })
      .catch(() => {
        setValidation({
          loading: false,
          valid: false,
          reason: "Unable to verify invitation right now.",
        });
      });
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (password.length < 8) {
      setSubmitError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setSubmitError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

      const res = await fetch(`${supabaseUrl}/functions/v1/accept-invitation`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: anonKey || "",
        },
        body: JSON.stringify({
          token,
          email: validation.email,
          fullName,
          displayName,
          birthday: birthday || null,
          password,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || "Could not accept invitation.");
        setSubmitting(false);
        return;
      }

      setCompletedMessage(
        data.message ||
          "Account created! Please check your email to verify your address before logging in."
      );
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Network error.");
    } finally {
      setSubmitting(false);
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
          <h1 className="font-serif text-3xl font-bold">Private Family Invitation</h1>
        </div>

        <div className="rounded-3xl glass-panel-strong p-6 sm:p-8">
          {validation.loading ? (
            <div className="py-10 text-center text-sm text-[var(--text-secondary)]">
              Verifying your private invitation...
            </div>
          ) : completedMessage ? (
            <div className="text-center py-4 space-y-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
              <h2 className="font-serif text-2xl font-bold">Welcome to the Family!</h2>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{completedMessage}</p>
              <Link
                href="/login"
                className="inline-block w-full py-2.5 px-4 rounded-xl bg-[var(--accent)] text-white font-semibold text-sm"
              >
                Go to Login
              </Link>
            </div>
          ) : !validation.valid ? (
            <div className="text-center py-4 space-y-4">
              <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto" />
              <h2 className="font-serif text-xl font-bold">Invitation Unavailable</h2>
              <p className="text-sm text-[var(--text-secondary)]">{validation.reason}</p>
              <Link
                href="/login"
                className="inline-block w-full py-2.5 px-4 rounded-xl border border-[var(--border-color)] font-semibold text-sm"
              >
                Return to Login
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="rounded-2xl bg-[var(--bg-primary)] border border-[var(--border-color)] p-4 text-sm">
                <p className="font-medium">Hello, {validation.invitedName}!</p>
                <p className="text-xs text-[var(--text-secondary)] mt-1 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5" />
                  Bound to: {validation.maskedEmail}
                </p>
              </div>

              {submitError && (
                <div className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/40 dark:border-red-800 px-4 py-3 text-sm text-red-700 dark:text-red-200">
                  {submitError}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium mb-1">Full Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Display Name</label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Birthday (optional, for family reminders)</label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="date"
                    value={birthday}
                    onChange={(e) => setBirthday(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Create Password (min 8 chars)</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Confirm Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-full glass-btn-primary font-semibold text-sm disabled:opacity-60 cursor-pointer"
              >
                {submitting ? "Creating your account..." : "Accept Invitation & Create Account"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AcceptInvitationPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg-primary)]" />}>
      <AcceptInvitationContent />
    </Suspense>
  );
}
