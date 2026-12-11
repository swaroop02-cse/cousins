"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Cake,
  CalendarHeart,
  FolderHeart,
  Heart,
  Images,
  Megaphone,
  Sparkles,
  Upload,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SignedImage } from "@/components/SignedImage";
import { PhotoUploadModal } from "@/components/PhotoUploadModal";
import { PhotoLightbox } from "@/components/PhotoLightbox";
import { createClient } from "@/lib/supabase/client";
import { fetchEnrichedPhotos } from "@/lib/photos";
import type { Album, Announcement, EnrichedPhoto, Profile } from "@/types/database";

export default function HomePage() {
  const [userId, setUserId] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [activePhoto, setActivePhoto] = useState<EnrichedPhoto | null>(null);

  const [stats, setStats] = useState({ photos: 0, albums: 0, cousins: 0, memories: 0 });
  const [recentPhotos, setRecentPhotos] = useState<EnrichedPhoto[]>([]);
  const [favoriteMemories, setFavoriteMemories] = useState<EnrichedPhoto[]>([]);
  const [birthdayPhotos, setBirthdayPhotos] = useState<EnrichedPhoto[]>([]);
  const [thisDayPhotos, setThisDayPhotos] = useState<EnrichedPhoto[]>([]);
  const [featuredAlbums, setFeaturedAlbums] = useState<(Album & { photoCount: number })[]>([]);
  const [recentCousins, setRecentCousins] = useState<Profile[]>([]);
  const [upcomingBirthdays, setUpcomingBirthdays] = useState<Profile[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);

  const loadHome = async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);

    const { data: myProfile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
    setIsAdmin(Boolean(myProfile && ["admin", "super_admin"].includes(myProfile.role)));

    const [
      photosCountRes,
      albumsCountRes,
      cousinsCountRes,
      commentsCountRes,
      recentRes,
      likedRes,
      albumsRes,
      cousinsRes,
      announcementsRes,
    ] = await Promise.all([
      supabase.from("photos").select("id", { count: "exact", head: true }).is("deleted_at", null),
      supabase.from("albums").select("id", { count: "exact", head: true }),
      supabase.from("profiles").select("id", { count: "exact", head: true }).eq("status", "active"),
      supabase.from("comments").select("id", { count: "exact", head: true }),
      fetchEnrichedPhotos(user.id, { page: 0, pageSize: 8, sort: "recent" }),
      fetchEnrichedPhotos(user.id, { page: 0, pageSize: 6, sort: "most_liked" }),
      supabase.from("albums").select("*").order("updated_at", { ascending: false }).limit(6),
      supabase
        .from("profiles")
        .select("*")
        .eq("status", "active")
        .order("date_joined", { ascending: false })
        .limit(6),
      supabase.from("announcements").select("*").order("created_at", { ascending: false }).limit(3),
    ]);

    setStats({
      photos: photosCountRes.count ?? 0,
      albums: albumsCountRes.count ?? 0,
      cousins: cousinsCountRes.count ?? 0,
      memories: (photosCountRes.count ?? 0) + (commentsCountRes.count ?? 0),
    });

    setRecentPhotos(recentRes.photos);
    setFavoriteMemories(likedRes.photos);
    setRecentCousins((cousinsRes.data as Profile[]) || []);
    setAnnouncements((announcementsRes.data as Announcement[]) || []);

    // Album counts & Birthday Celebrations album
    const albumsData = (albumsRes.data as Album[]) || [];
    const birthdayAlbum = albumsData.find((a) => a.title.toLowerCase().includes("birthday"));
    if (birthdayAlbum) {
      const bdayRes = await fetchEnrichedPhotos(user.id, {
        albumId: birthdayAlbum.id,
        page: 0,
        pageSize: 4,
      });
      setBirthdayPhotos(bdayRes.photos);
    }

    const albumsWithCounts = await Promise.all(
      albumsData.map(async (alb) => {
        const { count } = await supabase
          .from("photos")
          .select("id", { count: "exact", head: true })
          .eq("album_id", alb.id)
          .is("deleted_at", null);
        return { ...alb, photoCount: count ?? 0 };
      })
    );
    setFeaturedAlbums(albumsWithCounts);

    // Upcoming birthdays (within next 30 days)
    const { data: allBirthdays } = await supabase
      .from("profiles")
      .select("*")
      .eq("status", "active")
      .not("birthday", "is", null);

    if (allBirthdays) {
      const today = new Date();
      const upcoming = (allBirthdays as Profile[]).filter((p) => {
        if (!p.birthday) return false;
        const [, m, d] = p.birthday.split("-").map(Number);
        const nextBday = new Date(today.getFullYear(), m - 1, d);
        if (nextBday < new Date(today.getFullYear(), today.getMonth(), today.getDate())) {
          nextBday.setFullYear(today.getFullYear() + 1);
        }
        const diffDays = (nextBday.getTime() - today.getTime()) / (1000 * 60 * 60 * 24);
        return diffDays >= 0 && diffDays <= 30;
      });
      setUpcomingBirthdays(upcoming);
    }

    // This Day in Our Memories (same month & day in previous years)
    const now = new Date();
    const month = now.getMonth() + 1;
    const day = now.getDate();
    const currentYear = now.getFullYear();
    const sameDayMatches = recentRes.photos.filter((p) => {
      const dt = new Date(p.taken_at || p.created_at);
      return dt.getMonth() + 1 === month && dt.getDate() === day && dt.getFullYear() < currentYear;
    });
    setThisDayPhotos(sameDayMatches);

    setLoading(false);
  };

  useEffect(() => {
    loadHome();
  }, []);

  return (
    <AppShell onOpenUpload={() => setUploadOpen(true)}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-14">
        {/* Hero Section */}
        <section className="relative rounded-3xl glass-panel-medium p-6 sm:p-10 lg:p-12 overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-5">
              <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full glass-panel text-xs font-semibold text-[var(--accent)]">
                <Sparkles className="w-3.5 h-3.5" />
                COUSINS FOREVER ❤️ • PRIVATE FAMILY ARCHIVE
              </span>
              <h1 className="font-serif text-3xl sm:text-5xl font-bold tracking-tight leading-[1.1]">
                OUR MEMORIES. OUR PEOPLE. OUR FOREVER.
              </h1>
              <p className="text-[var(--text-secondary)] text-base sm:text-lg max-w-2xl leading-relaxed">
                A little place where every photograph becomes a memory and every memory brings us closer.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href="/gallery"
                  className="px-6 py-3 rounded-full glass-btn-primary font-semibold text-sm"
                >
                  Explore Gallery
                </Link>
                <button
                  type="button"
                  onClick={() => setUploadOpen(true)}
                  className="px-6 py-3 rounded-full glass-panel font-semibold text-sm inline-flex items-center gap-2 hover:scale-[1.02] transition-transform cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-[var(--accent)]" />
                  Upload Memories
                </button>
              </div>
            </div>

            {/* Collage of real recent family photos */}
            <div className="lg:col-span-5 grid grid-cols-2 gap-3.5">
              {[0, 1, 2, 3].map((idx) => {
                const photo = recentPhotos[idx];
                return (
                  <div
                    key={idx}
                    onClick={() => photo && setActivePhoto(photo)}
                    className={`relative rounded-2xl overflow-hidden glass-panel aspect-[4/3] ${
                      idx % 2 === 1 ? "translate-y-3" : ""
                    } ${photo ? "cursor-pointer group" : ""}`}
                  >
                    {photo ? (
                      <>
                        <SignedImage
                          storagePath={photo.thumbnail_path || photo.storage_path}
                          preloadedUrl={photo.thumbUrl}
                          alt={photo.title || "Family memory"}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className="absolute inset-x-2 bottom-2 px-2.5 py-1 rounded-full bg-black/35 backdrop-blur-md text-white text-[10px] truncate opacity-0 group-hover:opacity-100 transition-opacity">
                          {photo.title || "Family Memory"}
                        </div>
                      </>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-[var(--text-secondary)] p-3 text-center">
                        <Images className="w-5 h-5 mb-1 text-[var(--accent)]/60" />
                        <span className="text-[11px]">Upload a memory</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Floating Glass Statistic Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: "Total Photos", value: stats.photos, icon: Images },
            { label: "Total Albums", value: stats.albums, icon: FolderHeart },
            { label: "Total Cousins", value: stats.cousins, icon: Users },
            { label: "Total Memories", value: stats.memories, icon: Heart },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="rounded-2xl glass-panel p-5 flex items-center gap-4 hover:-translate-y-0.5 transition-transform"
              >
                <div className="w-11 h-11 rounded-2xl bg-[var(--accent)]/15 text-[var(--accent)] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-serif text-2xl font-bold">{loading ? "—" : stat.value}</div>
                  <div className="text-xs text-[var(--text-secondary)]">{stat.label}</div>
                </div>
              </div>
            );
          })}
        </section>

        {/* Family Announcements & Upcoming Birthdays */}
        {(announcements.length > 0 || upcomingBirthdays.length > 0) && (
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 rounded-3xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-xl font-bold flex items-center gap-2">
                  <Megaphone className="w-5 h-5 text-[var(--accent)]" />
                  Latest Family Moments & Announcements
                </h2>
                <Link href="/notifications" className="text-xs text-[var(--accent)] font-medium hover:underline">
                  View all
                </Link>
              </div>
              {announcements.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">No family announcements yet.</p>
              ) : (
                <div className="space-y-3">
                  {announcements.map((a) => (
                    <div
                      key={a.id}
                      className="rounded-2xl bg-[var(--bg-primary)] border border-[var(--border-color)] p-4"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
                          {a.category}
                        </span>
                        <span className="text-xs text-[var(--text-secondary)]">
                          {new Date(a.created_at).toLocaleDateString()}
                        </span>
                      </div>
                      <h3 className="font-semibold text-sm">{a.title}</h3>
                      <p className="text-xs text-[var(--text-secondary)] mt-1">{a.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-3xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-6 space-y-4">
              <h2 className="font-serif text-xl font-bold flex items-center gap-2">
                <Cake className="w-5 h-5 text-[var(--warm-gold)]" />
                Birthday Reminders
              </h2>
              {upcomingBirthdays.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">
                  No cousin birthdays in the next 30 days.
                </p>
              ) : (
                <div className="space-y-3">
                  {upcomingBirthdays.map((c) => (
                    <Link
                      key={c.id}
                      href={`/cousins/${c.id}`}
                      className="flex items-center justify-between p-3 rounded-2xl bg-[var(--bg-primary)] border border-[var(--border-color)] hover:border-[var(--accent)] transition-colors"
                    >
                      <span className="font-medium text-sm">{c.display_name}</span>
                      <span className="text-xs text-[var(--accent)] font-medium">{c.birthday}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* 1. Recently Uploaded */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl font-bold">Recently Uploaded</h2>
            <Link href="/gallery" className="text-sm font-medium text-[var(--accent)] hover:underline">
              View Gallery →
            </Link>
          </div>
          {recentPhotos.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[var(--border-color)] p-10 text-center text-sm text-[var(--text-secondary)]">
              No photographs uploaded yet. Click <strong>Upload Photos</strong> to share the first family memory!
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {recentPhotos.map((p) => (
                <div
                  key={p.id}
                  onClick={() => setActivePhoto(p)}
                  className="group rounded-2xl overflow-hidden border border-[var(--border-color)] bg-[var(--bg-secondary)] cursor-pointer shadow-sm hover:shadow-md transition-shadow"
                >
                  <div className="aspect-[4/3] overflow-hidden">
                    <SignedImage
                      storagePath={p.thumbnail_path || p.storage_path}
                      preloadedUrl={p.thumbUrl}
                      alt={p.title || "Memory"}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="p-3">
                    <p className="font-medium text-sm truncate">{p.title || "Family Memory"}</p>
                    <p className="text-xs text-[var(--text-secondary)] truncate">
                      {p.uploader?.display_name || "Cousin"} • {p.likesCount} ❤️
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 2. Featured Albums */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl font-bold">Featured Albums</h2>
            <Link href="/albums" className="text-sm font-medium text-[var(--accent)] hover:underline">
              All Albums →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {featuredAlbums.map((alb) => (
              <Link
                key={alb.id}
                href={`/albums/${alb.id}`}
                className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-5 hover:border-[var(--accent)] transition-colors flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h3 className="font-serif text-lg font-bold">{alb.title}</h3>
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-[var(--bg-primary)] border border-[var(--border-color)] text-[var(--text-secondary)]">
                      {alb.photoCount} photos
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2">{alb.description}</p>
                </div>
                <span className="text-xs font-medium text-[var(--accent)]">Open album →</span>
              </Link>
            ))}
          </div>
        </section>

        {/* 3. Favorite Memories & 4. Birthday Celebrations */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <section className="space-y-4">
            <h2 className="font-serif text-2xl font-bold">Favorite Memories</h2>
            {favoriteMemories.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">Like photos in the gallery to highlight favorites here.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {favoriteMemories.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => setActivePhoto(p)}
                    className="rounded-2xl overflow-hidden border border-[var(--border-color)] aspect-square cursor-pointer group"
                  >
                    <SignedImage
                      storagePath={p.thumbnail_path || p.storage_path}
                      preloadedUrl={p.thumbUrl}
                      alt={p.title || "Favorite"}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-4">
            <h2 className="font-serif text-2xl font-bold">Birthday Celebrations</h2>
            {birthdayPhotos.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                Upload photos to the Birthday Celebrations album to see them here.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {birthdayPhotos.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => setActivePhoto(p)}
                    className="rounded-2xl overflow-hidden border border-[var(--border-color)] aspect-[4/3] cursor-pointer group"
                  >
                    <SignedImage
                      storagePath={p.thumbnail_path || p.storage_path}
                      preloadedUrl={p.thumbUrl}
                      alt={p.title || "Birthday"}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* 5. Recently Joined Cousins & 6. This Day in Our Memories */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <section className="rounded-3xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl font-bold">Recently Joined Cousins</h2>
              <Link href="/cousins" className="text-xs text-[var(--accent)] font-medium hover:underline">
                Directory →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {recentCousins.map((c) => (
                <Link
                  key={c.id}
                  href={`/cousins/${c.id}`}
                  className="flex items-center gap-3 p-3 rounded-2xl bg-[var(--bg-primary)] border border-[var(--border-color)] hover:border-[var(--accent)] transition-colors"
                >
                  <div className="w-10 h-10 rounded-xl overflow-hidden bg-[var(--soft-pink)] flex items-center justify-center font-bold text-sm shrink-0">
                    {c.avatar_path ? (
                      <SignedImage storagePath={c.avatar_path} alt={c.display_name} className="w-full h-full object-cover" />
                    ) : (
                      c.display_name.charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-sm truncate">{c.display_name}</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Joined {new Date(c.date_joined).toLocaleDateString()}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>

          <section className="rounded-3xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl font-bold flex items-center gap-2">
                <CalendarHeart className="w-5 h-5 text-[var(--accent)]" />
                This Day in Our Memories
              </h2>
              <Link href="/memories" className="text-xs text-[var(--accent)] font-medium hover:underline">
                Timeline →
              </Link>
            </div>
            {thisDayPhotos.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                No throwback photos found for today&apos;s date in previous years yet.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {thisDayPhotos.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => setActivePhoto(p)}
                    className="rounded-2xl overflow-hidden border border-[var(--border-color)] cursor-pointer"
                  >
                    <SignedImage
                      storagePath={p.thumbnail_path || p.storage_path}
                      preloadedUrl={p.thumbUrl}
                      alt={p.title || "Throwback"}
                      className="w-full aspect-[4/3] object-cover"
                    />
                    <div className="p-2.5 text-xs">
                      <p className="font-semibold truncate">{p.title}</p>
                      <p className="text-[var(--text-secondary)]">{p.taken_at || p.created_at.slice(0, 10)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      <PhotoUploadModal open={uploadOpen} onClose={() => setUploadOpen(false)} onUploaded={loadHome} />
      <PhotoLightbox
        photo={activePhoto}
        currentUserId={userId}
        isAdmin={isAdmin}
        onClose={() => setActivePhoto(null)}
        onUpdated={loadHome}
        onDeleted={() => loadHome()}
      />
    </AppShell>
  );
}
