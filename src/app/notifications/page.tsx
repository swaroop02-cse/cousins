"use client";

import { useEffect, useState } from "react";
import { Bell, CheckCheck, Megaphone } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { createClient } from "@/lib/supabase/client";
import type { Announcement, NotificationItem } from "@/types/database";

export default function NotificationsPage() {
  const [userId, setUserId] = useState("");
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [announcements, setAnnouncements] = useState<(Announcement & { isRead: boolean })[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);

    const [{ data: notifs }, { data: anns }, { data: reads }] = await Promise.all([
      supabase
        .from("notifications")
        .select("*")
        .eq("recipient_id", user.id)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase.from("announcements").select("*").order("created_at", { ascending: false }).limit(20),
      supabase.from("announcement_reads").select("announcement_id").eq("user_id", user.id),
    ]);

    const readSet = new Set((reads || []).map((r) => r.announcement_id));
    setNotifications((notifs as NotificationItem[]) || []);
    setAnnouncements(
      ((anns as Announcement[]) || []).map((a) => ({
        ...a,
        isRead: readSet.has(a.id),
      }))
    );
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const markAllRead = async () => {
    const supabase = createClient();
    await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("recipient_id", userId)
      .is("read_at", null);
    load();
  };

  const markAnnouncementRead = async (announcementId: string) => {
    const supabase = createClient();
    await supabase.from("announcement_reads").upsert({ announcement_id: announcementId, user_id: userId });
    setAnnouncements((prev) =>
      prev.map((a) => (a.id === announcementId ? { ...a, isRead: true } : a))
    );
  };

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="font-serif text-3xl font-bold flex items-center gap-2.5">
              <Bell className="w-7 h-7 text-[var(--accent)]" />
              Notifications & Announcements
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Stay up to date with family interactions and announcements.
            </p>
          </div>
          {notifications.some((n) => !n.read_at) && (
            <button
              type="button"
              onClick={markAllRead}
              className="px-3.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCheck className="w-4 h-4 text-[var(--accent)]" />
              Mark all read
            </button>
          )}
        </div>

        {/* Family Announcements */}
        <section className="space-y-3">
          <h2 className="font-serif text-xl font-bold flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-[var(--accent)]" />
            Family Announcements
          </h2>
          {announcements.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">No family announcements yet.</p>
          ) : (
            <div className="space-y-3">
              {announcements.map((a) => (
                <div
                  key={a.id}
                  className={`rounded-3xl p-5 transition-all ${
                    a.isRead
                      ? "glass-panel"
                      : "glass-panel-medium border-[var(--accent)]/50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
                      {a.category}
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-[var(--text-secondary)]">
                        {new Date(a.created_at).toLocaleDateString()}
                      </span>
                      {!a.isRead && (
                        <button
                          type="button"
                          onClick={() => markAnnouncementRead(a.id)}
                          className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          Mark as read
                        </button>
                      )}
                    </div>
                  </div>
                  <h3 className="font-semibold text-base">{a.title}</h3>
                  <p className="text-sm text-[var(--text-secondary)] mt-1 whitespace-pre-line">{a.body}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Activity Notifications */}
        <section className="space-y-3">
          <h2 className="font-serif text-xl font-bold">Recent Activity</h2>
          {loading ? (
            <div className="h-32 rounded-2xl bg-[var(--border-color)]/60 animate-pulse" />
          ) : notifications.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-color)] p-8 text-center text-sm text-[var(--text-secondary)]">
              No notifications yet.
            </div>
          ) : (
            <div className="space-y-2">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-2xl p-4 flex items-start justify-between gap-4 ${
                    n.read_at
                      ? "glass-panel"
                      : "glass-panel-medium border-[var(--accent)]/50"
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold">{n.title}</p>
                    {n.body && <p className="text-xs text-[var(--text-secondary)] mt-0.5">{n.body}</p>}
                  </div>
                  <span className="text-[11px] text-[var(--text-secondary)] shrink-0">
                    {new Date(n.created_at).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
