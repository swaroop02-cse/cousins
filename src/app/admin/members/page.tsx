"use client";

import { useEffect, useState } from "react";
import { Search, Shield, UserCheck, UserX } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { createClient } from "@/lib/supabase/client";
import type { MemberRole, Profile } from "@/types/database";

interface AdminMember extends Profile {
  email: string;
  last_sign_in_at: string | null;
  email_confirmed_at: string | null;
}

export default function AdminMembersPage() {
  const [members, setMembers] = useState<AdminMember[]>([]);
  const [myRole, setMyRole] = useState<MemberRole>("admin");
  const [myId, setMyId] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadMembers = async () => {
    setLoading(true);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      setMyId(user.id);
      const { data: prof } = await supabase.from("profiles").select("role").eq("id", user.id).single();
      if (prof) setMyRole(prof.role as MemberRole);
    }

    const { data, error } = await supabase.functions.invoke("admin-actions", {
      body: { action: "list_members_with_email" },
    });

    if (!error && data?.members) {
      setMembers(data.members);
    } else {
      const { data: fallback } = await supabase.from("profiles").select("*").order("created_at", { ascending: false });
      if (fallback) {
        setMembers(
          (fallback as Profile[]).map((p) => ({
            ...p,
            email: "(Deploy admin-actions Edge Function to view emails)",
            last_sign_in_at: null,
            email_confirmed_at: null,
          }))
        );
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    loadMembers();
  }, []);

  const handleToggleSuspend = async (m: AdminMember) => {
    const supabase = createClient();
    const action = m.status === "active" ? "suspend_member" : "restore_member";
    const { data, error } = await supabase.functions.invoke("admin-actions", {
      body: { action, targetId: m.id },
    });
    if (error || data?.error) {
      setFeedback(data?.error || error?.message || "Action failed");
    } else {
      setFeedback(`Member ${m.status === "active" ? "suspended" : "restored"} successfully.`);
      loadMembers();
    }
  };

  const handleRoleChange = async (targetId: string, role: MemberRole) => {
    const supabase = createClient();
    const { data, error } = await supabase.functions.invoke("admin-actions", {
      body: { action: "change_role", targetId, role },
    });
    if (error || data?.error) {
      setFeedback(data?.error || error?.message || "Role update failed");
    } else {
      setFeedback("Member role updated.");
      loadMembers();
    }
  };

  const filtered = members.filter((m) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      m.full_name.toLowerCase().includes(q) ||
      m.display_name.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q)
    );
  });

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-serif text-3xl font-bold">Member Management</h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Manage family access, roles, and account status.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search members..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] text-sm"
            />
          </div>
        </div>

        {feedback && (
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] px-4 py-2.5 text-sm">
            {feedback}
          </div>
        )}

        {loading ? (
          <div className="h-48 rounded-2xl bg-[var(--border-color)]/60 animate-pulse" />
        ) : (
          <div className="rounded-3xl glass-panel overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b border-[var(--border-color)] text-xs text-[var(--text-secondary)] uppercase">
                <tr>
                  <th className="px-5 py-3.5">Member</th>
                  <th className="px-5 py-3.5">Email</th>
                  <th className="px-5 py-3.5">Role</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {filtered.map((m) => (
                  <tr key={m.id}>
                    <td className="px-5 py-3.5">
                      <p className="font-semibold">{m.full_name}</p>
                      <p className="text-xs text-[var(--text-secondary)]">@{m.display_name}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[var(--text-secondary)]">{m.email}</td>
                    <td className="px-5 py-3.5">
                      {myRole === "super_admin" && m.id !== myId ? (
                        <select
                          value={m.role}
                          onChange={(e) => handleRoleChange(m.id, e.target.value as MemberRole)}
                          className="px-2.5 py-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] text-xs"
                        >
                          <option value="cousin_member">Cousin Member</option>
                          <option value="admin">Admin</option>
                          <option value="super_admin">Super Admin</option>
                        </select>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs capitalize">
                          <Shield className="w-3.5 h-3.5 text-[var(--accent)]" />
                          {m.role.replace("_", " ")}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          m.status === "active"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                            : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200"
                        }`}
                      >
                        {m.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {m.id !== myId && (myRole === "super_admin" || m.role === "cousin_member") && (
                        <button
                          type="button"
                          onClick={() => handleToggleSuspend(m)}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                            m.status === "active"
                              ? "border-red-300 text-red-600"
                              : "border-emerald-300 text-emerald-600"
                          }`}
                        >
                          {m.status === "active" ? (
                            <>
                              <UserX className="w-3.5 h-3.5" /> Suspend
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-3.5 h-3.5" /> Restore
                            </>
                          )}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
