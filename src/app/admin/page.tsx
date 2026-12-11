"use client";

import { useEffect, useState } from "react";
import {
  FolderHeart,
  HardDrive,
  Images,
  MailPlus,
  Megaphone,
  MessageCircle,
  UserCheck,
  Users,
} from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { createClient } from "@/lib/supabase/client";
import { formatBytes } from "@/lib/storage";
import type { AnnouncementCategory, Photo } from "@/types/database";

export default function AdminOverviewPage() {
  const [stats, setStats] = useState({
    registeredMembers: 0,
    activeMembers: 0,
    pendingInvitations: 0,
    totalPhotos: 0,
    totalAlbums: 0,
    totalComments: 0,
    storageUsedBytes: 0,
  });
  const [recentUploads, setRecentUploads] = useState<Photo[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState<AnnouncementCategory>("update");
  const [sendEmail, setSendEmail] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [annMsg, setAnnMsg] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    async function load() {
      const [
        regRes,
        activeRes,
        pendingInvRes,
        photosRes,
        albumsRes,
        commentsRes,
        recentRes,
      ] = await Promise.all([
        supabase.from("profiles").select("id", { count: "exact", head: true }),
        supabase.from("profiles").select("id", { count: "exact", head: true }).eq("status", "active"),
        supabase
          .from("invitations")
          .select("id", { count: "exact", head: true })
          .is("accepted_at", null)
          .is("revoked_at", null)
          .gt("expires_at", new Date().toISOString()),
        supabase.from("photos").select("file_size").is("deleted_at", null),
        supabase.from("albums").select("id", { count: "exact", head: true }),
        supabase.from("comments").select("id", { count: "exact", head: true }),
        supabase
          .from("photos")
          .select("*")
          .is("deleted_at", null)
          .order("created_at", { ascending: false })
          .limit(5),
      ]);

      const storageUsedBytes = (photosRes.data || []).reduce(
        (sum, r) => sum + (Number(r.file_size) || 0),
        0
      );

      setStats({
        registeredMembers: regRes.count ?? 0,
        activeMembers: activeRes.count ?? 0,
        pendingInvitations: pendingInvRes.count ?? 0,
        totalPhotos: photosRes.data?.length ?? 0,
        totalAlbums: albumsRes.count ?? 0,
        totalComments: commentsRes.count ?? 0,
        storageUsedBytes,
      });
      setRecentUploads((recentRes.data as Photo[]) || []);
    }
    load();
  }, []);

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishing(true);
    setAnnMsg(null);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { error } = await supabase.from("announcements").insert({
      author_id: user?.id || null,
      title: title.trim(),
      body: body.trim(),
      category,
    });

    if (error) {
      setAnnMsg(error.message);
      setPublishing(false);
      return;
    }

    if (sendEmail) {
      await supabase.functions.invoke("admin-actions", {
        body: { action: "broadcast_announcement", title: title.trim(), body: body.trim(), category },
      });
    }

    setTitle("");
    setBody("");
    setPublishing(false);
    setAnnMsg("Announcement published to the family!");
  };

  const cards = [
    { label: "Registered Members", value: stats.registeredMembers, icon: Users },
    { label: "Active Members", value: stats.activeMembers, icon: UserCheck },
    { label: "Pending Invitations", value: stats.pendingInvitations, icon: MailPlus },
    { label: "Total Photographs", value: stats.totalPhotos, icon: Images },
    { label: "Total Albums", value: stats.totalAlbums, icon: FolderHeart },
    { label: "Total Comments", value: stats.totalComments, icon: MessageCircle },
    { label: "Storage Used", value: formatBytes(stats.storageUsedBytes), icon: HardDrive },
  ];

  return (
    <AdminShell>
      <div className="space-y-8">
        <div>
          <h1 className="font-serif text-3xl font-bold">Admin Dashboard</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Live family gallery statistics, announcements, and moderation.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <div
                key={c.label}
                className="rounded-2xl glass-panel p-4 space-y-2 hover:-translate-y-0.5 transition-transform"
              >
                <Icon className="w-5 h-5 text-[var(--accent)]" />
                <div className="font-serif text-2xl font-bold">{c.value}</div>
                <div className="text-xs text-[var(--text-secondary)]">{c.label}</div>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Publish Announcement */}
          <form
            onSubmit={handlePublishAnnouncement}
            className="rounded-3xl glass-panel p-6 space-y-4"
          >
            <h2 className="font-serif text-xl font-bold flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-[var(--accent)]" />
              Publish Family Announcement
            </h2>
            {annMsg && (
              <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">{annMsg}</p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Announcement title"
                className="px-3.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
              />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}
                className="px-3.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
              >
                <option value="update">Family Update</option>
                <option value="birthday">Birthday</option>
                <option value="reunion">Reunion</option>
                <option value="festival">Festival Wishes</option>
                <option value="event">Family Event</option>
              </select>
            </div>
            <textarea
              required
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your message for the family..."
              className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
            />
            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={sendEmail}
                onChange={(e) => setSendEmail(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              Also email active cousins (requires Resend configured)
            </label>
            <button
              type="submit"
              disabled={publishing}
              className="w-full py-2.5 rounded-full glass-btn-primary text-sm font-semibold cursor-pointer"
            >
              {publishing ? "Publishing..." : "Publish Announcement"}
            </button>
          </form>

          {/* Recent Uploads */}
          <div className="rounded-3xl glass-panel p-6 space-y-4">
            <h2 className="font-serif text-xl font-bold">Recent Uploads</h2>
            {recentUploads.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">No uploads yet.</p>
            ) : (
              <div className="space-y-2.5">
                {recentUploads.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-color)] text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium truncate">{p.title || "Family Memory"}</p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {new Date(p.created_at).toLocaleString()}
                      </p>
                    </div>
                    <span className="text-xs text-[var(--text-secondary)] shrink-0">
                      {formatBytes(p.file_size)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
