"use client";

import { useEffect, useState } from "react";
import { CalendarHeart, Clock } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SignedImage } from "@/components/SignedImage";
import { PhotoLightbox } from "@/components/PhotoLightbox";
import { createClient } from "@/lib/supabase/client";
import { fetchEnrichedPhotos } from "@/lib/photos";
import type { EnrichedPhoto } from "@/types/database";

export default function MemoriesPage() {
  const [userId, setUserId] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [photos, setPhotos] = useState<EnrichedPhoto[]>([]);
  const [thisDay, setThisDay] = useState<EnrichedPhoto[]>([]);
  const [activePhoto, setActivePhoto] = useState<EnrichedPhoto | null>(null);
  const [loading, setLoading] = useState(true);
  const [todayLabel, setTodayLabel] = useState("");

  const loadMemories = async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);

    const { data: prof } = await supabase.from("profiles").select("role").eq("id", user.id).single();
    setIsAdmin(Boolean(prof && ["admin", "super_admin"].includes(prof.role)));

    const res = await fetchEnrichedPhotos(user.id, { page: 0, pageSize: 120, sort: "recent" });
    setPhotos(res.photos);

    const now = new Date();
    const m = now.getMonth() + 1;
    const d = now.getDate();
    const y = now.getFullYear();

    setThisDay(
      res.photos.filter((p) => {
        const dt = new Date(p.taken_at || p.created_at);
        return dt.getMonth() + 1 === m && dt.getDate() === d && dt.getFullYear() < y;
      })
    );
    setLoading(false);
  };

  useEffect(() => {
    setTodayLabel(new Date().toLocaleDateString(undefined, { month: "long", day: "numeric" }));
    loadMemories();
  }, []);

  // Group by Year -> Month
  const grouped = photos.reduce<Record<string, EnrichedPhoto[]>>((acc, photo) => {
    const dt = new Date(photo.taken_at || photo.created_at);
    const key = `${dt.getFullYear()} — ${dt.toLocaleString("default", { month: "long" })}`;
    if (!acc[key]) acc[key] = [];
    acc[key].push(photo);
    return acc;
  }, {});

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10">
        <div>
          <h1 className="font-serif text-3xl font-bold flex items-center gap-2.5">
            <Clock className="w-7 h-7 text-[var(--accent)]" />
            Family Memories Timeline
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Walk back through our shared years, celebrations, and milestones.
          </p>
        </div>

        {/* ON THIS DAY */}
        <section className="rounded-3xl glass-panel-medium p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2.5">
            <CalendarHeart className="w-6 h-6 text-[var(--accent)]" />
            <div>
              <h2 className="font-serif text-2xl font-bold">ON THIS DAY</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Photographs captured on {todayLabel || "this day"} in previous years
              </p>
            </div>
          </div>

          {thisDay.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">
              No throwback photographs match today&apos;s calendar date from earlier years yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {thisDay.map((p) => (
                <div
                  key={p.id}
                  onClick={() => setActivePhoto(p)}
                  className="rounded-2xl overflow-hidden border border-[var(--border-color)] bg-[var(--bg-secondary)] cursor-pointer shadow-sm"
                >
                  <SignedImage
                    storagePath={p.thumbnail_path || p.storage_path}
                    preloadedUrl={p.thumbUrl}
                    alt={p.title || "Throwback"}
                    className="w-full aspect-[4/3] object-cover"
                  />
                  <div className="p-3">
                    <p className="font-semibold text-sm truncate">{p.title || "Throwback Memory"}</p>
                    <p className="text-xs text-[var(--accent)]">
                      {new Date(p.taken_at || p.created_at).getFullYear()} • {p.uploader?.display_name}
                    </p>
                    {p.caption && <p className="text-xs text-[var(--text-secondary)] mt-1 line-clamp-2">{p.caption}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Chronological Timeline */}
        {loading ? (
          <div className="h-48 rounded-3xl bg-[var(--border-color)]/60 animate-pulse" />
        ) : Object.keys(grouped).length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[var(--border-color)] p-12 text-center text-sm text-[var(--text-secondary)]">
            No timeline memories yet. Upload photographs to start building the family timeline.
          </div>
        ) : (
          <div className="space-y-10 relative before:hidden md:before:block before:absolute before:left-4 before:top-2 before:bottom-2 before:w-px before:bg-[var(--border-color)]">
            {Object.entries(grouped).map(([period, items]) => (
              <section key={period} className="md:pl-12 relative space-y-4">
                <div className="hidden md:block absolute left-2.5 top-2 w-3 h-3 rounded-full bg-[var(--accent)] ring-4 ring-[var(--bg-primary)]" />
                <div className="flex items-baseline justify-between">
                  <h3 className="font-serif text-2xl font-bold">{period}</h3>
                  <span className="text-xs text-[var(--text-secondary)]">{items.length} memories</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                  {items.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => setActivePhoto(p)}
                      className="group rounded-3xl overflow-hidden glass-panel cursor-pointer hover:-translate-y-0.5 transition-transform"
                    >
                      <SignedImage
                        storagePath={p.thumbnail_path || p.storage_path}
                        preloadedUrl={p.thumbUrl}
                        alt={p.title || "Memory"}
                        className="w-full aspect-[4/3] object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="p-3">
                        <p className="font-medium text-sm truncate">{p.title || "Family Memory"}</p>
                        <p className="text-xs text-[var(--text-secondary)] truncate">
                          {p.event_name || p.album?.title || new Date(p.taken_at || p.created_at).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      <PhotoLightbox
        photo={activePhoto}
        currentUserId={userId}
        isAdmin={isAdmin}
        onClose={() => setActivePhoto(null)}
        onUpdated={loadMemories}
        onDeleted={loadMemories}
      />
    </AppShell>
  );
}
