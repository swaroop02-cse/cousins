"use client";

import { useEffect, useState } from "react";
import { Ban, Copy, Mail, MailPlus, RefreshCw, Send } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { createClient } from "@/lib/supabase/client";
import type { MemberRole } from "@/types/database";

interface InvitationRow {
  id: string;
  email: string;
  invited_name: string;
  role: MemberRole;
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export default function AdminInvitationsPage() {
  const [invitations, setInvitations] = useState<InvitationRow[]>([]);
  const [myRole, setMyRole] = useState<MemberRole>("admin");
  const [email, setEmail] = useState("");
  const [invitedName, setInvitedName] = useState("");
  const [role, setRole] = useState<MemberRole>("cousin_member");
  const [expiresHours, setExpiresHours] = useState(48);
  const [sending, setSending] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);

  const loadInvitations = async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      const { data: prof } = await supabase.from("profiles").select("role").eq("id", user.id).single();
      if (prof) setMyRole(prof.role as MemberRole);
    }

    const { data } = await supabase
      .from("invitations")
      .select("id, email, invited_name, role, expires_at, accepted_at, revoked_at, created_at")
      .order("created_at", { ascending: false });

    if (data) setInvitations(data as InvitationRow[]);
  };

  useEffect(() => {
    loadInvitations();
  }, []);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setResultMsg(null);
    setGeneratedUrl(null);

    const supabase = createClient();
    const { data, error } = await supabase.functions.invoke("invite-cousin", {
      body: {
        action: "create",
        email: email.trim().toLowerCase(),
        invitedName: invitedName.trim(),
        role,
        expiresHours,
      },
    });

    setSending(false);
    if (error || data?.error) {
      let msg = data?.error || error?.message || "Failed to create invitation.";
      if (error && "context" in error && error.context instanceof Response) {
        try {
          const errBody = await error.context.json();
          if (errBody?.error) msg = errBody.error;
        } catch {
          // keep fallback message
        }
      }
      setResultMsg(msg);
      return;
    }

    setEmail("");
    setInvitedName("");
    setGeneratedUrl(data.acceptUrl || null);
    setResultMsg(
      data.emailSent
        ? "Invitation created and sent via email!"
        : `Invitation created! Email delivery skipped (${data.emailError || "configure RESEND_API_KEY"}). Copy the private link below.`
    );
    loadInvitations();
  };

  const handleResend = async (invitationId: string) => {
    const supabase = createClient();
    const { data, error } = await supabase.functions.invoke("invite-cousin", {
      body: { action: "resend", invitationId, expiresHours },
    });
    if (!error && !data?.error) {
      setGeneratedUrl(data.acceptUrl || null);
      setResultMsg(
        data.emailSent
          ? "Invitation resent with a fresh token!"
          : "New invitation token generated! Copy the link below."
      );
      loadInvitations();
    }
  };

  const handleRevoke = async (invitationId: string) => {
    const supabase = createClient();
    await supabase.functions.invoke("invite-cousin", {
      body: { action: "revoke", invitationId },
    });
    loadInvitations();
  };

  return (
    <AdminShell>
      <div className="space-y-8">
        <div>
          <h1 className="font-serif text-3xl font-bold flex items-center gap-2.5">
            <MailPlus className="w-7 h-7 text-[var(--accent)]" />
            Private Invitations
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Generate single-use, cryptographically signed invitations bound to each cousin&apos;s email.
          </p>
        </div>

        {/* Create Invitation */}
        <form
          onSubmit={handleInvite}
          className="rounded-3xl glass-panel p-6 space-y-4"
        >
          <h2 className="font-serif text-xl font-bold">Invite a New Cousin</h2>

          {resultMsg && (
            <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] p-4 text-sm space-y-2">
              <p>{resultMsg}</p>
              {generatedUrl && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={generatedUrl}
                    className="flex-1 min-w-[220px] px-3 py-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => navigator.clipboard.writeText(generatedUrl)}
                    className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy
                  </button>
                  <a
                    href={`mailto:?subject=${encodeURIComponent("You're invited to Cousins Forever ❤️")}&body=${encodeURIComponent(`Hi! Join our private family photography gallery using this personal single-use link:\n\n${generatedUrl}`)}`}
                    className="px-3 py-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Mail className="w-3.5 h-3.5 text-[var(--accent)]" /> Open in Mail
                  </a>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              value={invitedName}
              onChange={(e) => setInvitedName(e.target.value)}
              placeholder="Cousin's Name"
              className="px-3.5 py-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
            />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="cousin@email.com"
              className="px-3.5 py-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as MemberRole)}
              className="px-3.5 py-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
            >
              <option value="cousin_member">Cousin Member</option>
              {myRole === "super_admin" && <option value="admin">Admin</option>}
            </select>
            <select
              value={expiresHours}
              onChange={(e) => setExpiresHours(Number(e.target.value))}
              className="px-3.5 py-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
            >
              <option value={24}>Expires in 24 hours</option>
              <option value={48}>Expires in 48 hours (default)</option>
              <option value={72}>Expires in 72 hours</option>
              <option value={168}>Expires in 7 days</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={sending}
            className="px-6 py-2.5 rounded-full glass-btn-primary text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {sending ? "Sending Invitation..." : "Send Private Invitation"}
          </button>
        </form>

        {/* Invitations Table */}
        <div className="rounded-3xl glass-panel overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-[var(--border-color)] text-xs text-[var(--text-secondary)] uppercase">
              <tr>
                <th className="px-5 py-3.5">Name</th>
                <th className="px-5 py-3.5">Email</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Expires</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {invitations.map((inv) => {
                const expired = new Date(inv.expires_at).getTime() <= Date.now();
                const status = inv.accepted_at
                  ? "Accepted"
                  : inv.revoked_at
                  ? "Revoked"
                  : expired
                  ? "Expired"
                  : "Pending";

                return (
                  <tr key={inv.id}>
                    <td className="px-5 py-3.5 font-medium">{inv.invited_name}</td>
                    <td className="px-5 py-3.5 text-xs text-[var(--text-secondary)]">{inv.email}</td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          status === "Accepted"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                            : status === "Pending"
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
                            : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200"
                        }`}
                      >
                        {status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[var(--text-secondary)]">
                      {new Date(inv.expires_at).toLocaleString()}
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-2">
                      {!inv.accepted_at && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleResend(inv.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-color)] text-xs cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" /> Resend
                          </button>
                          {!inv.revoked_at && (
                            <button
                              type="button"
                              onClick={() => handleRevoke(inv.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-300 text-red-600 text-xs cursor-pointer"
                            >
                              <Ban className="w-3 h-3" /> Revoke
                            </button>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </AdminShell>
  );
}
