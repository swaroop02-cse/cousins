"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Cake,
  Camera,
  FolderHeart,
  Heart,
  Images,
  Megaphone,
  ShieldCheck,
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

interface FeaturedAlbum extends Album {
  photoCount: number;
  coverPath: string | null;
}

export default function HomePage() {
  const [userId, setUserId] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [activePhoto, setActivePhoto] = useState<EnrichedPhoto | null>(null);

  const [stats, setStats] = useState({ photos: 0, albums: 0, cousins: 0, favorites: 0 });
  const [recentPhotos, setRecentPhotos] = useState<EnrichedPhoto[]>([]);
  const [featuredAlbums, setFeaturedAlbums] = useState<FeaturedAlbum[]>([]);
  const [cousins, setCousins] = useState<Profile[]>([]);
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
      favoritesCountRes,
      recentRes,
      albumsRes,
      cousinsRes,
      announcementsRes,
    ] = await Promise.all([
      supabase.from("photos").select("id", { count: "exact", head: true }).is("deleted_at", null),
      supabase.from("albums").select("id", { count: "exact", head: true }),
      supabase.from("profiles").select("id", { count: "exact", head: true }).eq("status", "active"),
      supabase.from("favorites").select("id", { count: "exact", head: true }).eq("user_id", user.id),
      fetchEnrichedPhotos(user.id, { page: 0, pageSize: 8, sort: "recent" }),
      supabase.from("albums").select("*").order("updated_at", { ascending: false }).limit(6),
      supabase
        .from("profiles")
        .select("*")
        .eq("status", "active")
        .order("date_joined", { ascending: false })
        .limit(8),
      supabase.from("announcements").select("*").order("created_at", { ascending: false }).limit(3),
    ]);

    setStats({
      photos: photosCountRes.count ?? 0,
      albums: albumsCountRes.count ?? 0,
      cousins: cousinsCountRes.count ?? 0,
      favorites: favoritesCountRes.count ?? 0,
    });

    setRecentPhotos(recentRes.photos);
    setCousins((cousinsRes.data as Profile[]) || []);
    setAnnouncements((announcementsRes.data as Announcement[]) || []);

    const albumsData = (albumsRes.data as Album[]) || [];
    const albumsWithCovers = await Promise.all(
      albumsData.map(async (alb) => {
        const [{ count }, { data: firstPhoto }] = await Promise.all([
          supabase
            .from("photos")
            .select("id", { count: "exact", head: true })
            .eq("album_id", alb.id)
            .is("deleted_at", null),
          supabase
            .from("photos")
            .select("thumbnail_path, storage_path")
            .eq("album_id", alb.id)
            .is("deleted_at", null)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);

        return {
          ...alb,
          photoCount: count ?? 0,
          coverPath:
            alb.cover_storage_path ||
            firstPhoto?.thumbnail_path ||
            firstPhoto?.storage_path ||
            null,
        };
      })
    );
    setFeaturedAlbums(albumsWithCovers);

    // Upcoming birthdays (next 30 days)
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

    setLoading(false);
  };

  useEffect(() => {
    loadHome();
  }, []);

  const heroPrimary = recentPhotos[0];
  const heroSecondary = recentPhotos.slice(1, 3);

  return (
    <AppShell onOpenUpload={() => setUploadOpen(true)}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-10">
        {/* Balanced Two-Column Editorial Hero */}
        <section className="relative rounded-3xl glass-panel-medium p-6 sm:p-8 lg:p-10 overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left Column */}
            <div className="lg:col-span-6 space-y-4">
              <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full glass-panel text-[11px] font-bold tracking-wider uppercase text-[var(--text-primary)]">
                <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
                YOUR PRIVATE FAMILY ARCHIVE
              </span>

              <h1 className="font-serif text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight leading-[1.12]">
                <span className="text-[var(--accent)]">OUR MEMORIES.</span>{" "}
                <span className="text-[var(--text-primary)]">OUR PEOPLE.</span>{" "}
                <span className="text-[var(--accent)]">OUR FOREVER.</span>
              </h1>

              <p className="text-[var(--text-secondary)] text-sm sm:text-base max-w-xl leading-relaxed">
                A little place where every photograph becomes a memory and every memory brings us closer.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/gallery"
                  className="px-6 py-2.5 rounded-full glass-btn-primary font-semibold text-sm inline-flex items-center gap-2"
                >
                  Explore Gallery
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <button
                  type="button"
                  onClick={() => setUploadOpen(true)}
                  className="px-6 py-2.5 rounded-full glass-panel font-semibold text-sm inline-flex items-center gap-2 hover:scale-[1.02] transition-transform cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-[var(--accent)]" />
                  Upload Memories
                </button>
              </div>
            </div>

            {/* Right Column: Real Photography Collage or Designed Empty State */}
            <div className="lg:col-span-6">
              {recentPhotos.length > 0 && heroPrimary ? (
                <div className="grid grid-cols-12 gap-3 items-stretch">
                  <div
                    onClick={() => setActivePhoto(heroPrimary)}
                    className={`${
                      heroSecondary.length > 0 ? "col-span-7" : "col-span-12"
                    } relative rounded-2xl overflow-hidden glass-panel photo-paper-shadow cursor-pointer group aspect-[4/3] sm:aspect-[5/4]`}
                  >
                    <SignedImage
                      storagePath={heroPrimary.thumbnail_path || heroPrimary.storage_path}
                      preloadedUrl={heroPrimary.thumbUrl}
                      alt={heroPrimary.title || "Featured family memory"}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-x-2.5 bottom-2.5 px-3 py-1.5 rounded-xl bg-black/45 backdrop-blur-md text-white text-xs opacity-0 group-hover:opacity-100 transition-opacity truncate">
                      {heroPrimary.title || "Family Memory"}
                    </div>
                  </div>

                  {heroSecondary.length > 0 && (
                    <div className="col-span-5 grid grid-rows-2 gap-3">
                      {heroSecondary.map((p) => (
                        <div
                          key={p.id}
                          onClick={() => setActivePhoto(p)}
                          className="relative rounded-2xl overflow-hidden glass-panel photo-paper-shadow cursor-pointer group aspect-[4/3]"
                        >
                          <SignedImage
                            storagePath={p.thumbnail_path || p.storage_path}
                            preloadedUrl={p.thumbUrl}
                            alt={p.title || "Family memory"}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl glass-panel p-8 text-center space-y-4">
                  <div className="w-14 h-14 rounded-2xl bg-[var(--accent)]/12 text-[var(--accent)] flex items-center justify-center mx-auto">
                    <Camera className="w-7 h-7" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="font-bold text-lg">Your Family Gallery Awaits</h2>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-sm mx-auto">
                      Start your private archive by uploading your first favorite photograph together.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUploadOpen(true)}
                    className="px-5 py-2.5 rounded-full glass-btn-primary text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    Upload Your First Memory
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Compact Frosted-Glass Statistics */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          <div className="rounded-2xl glass-panel px-4 py-3.5 flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent)]/12 text-[var(--accent)] flex items-center justify-center shrink-0">
              <Images className="w-5 h-5" />
            </div>
            <div>
              <div className="font-serif text-xl font-bold leading-tight">{loading ? "—" : stats.photos}</div>
              <div className="text-xs text-[var(--text-secondary)]">Total Photos</div>
            </div>
          </div>

          <div className="rounded-2xl glass-panel px-4 py-3.5 flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent-secondary)]/25 text-[#8A6128] dark:text-[var(--accent-secondary)] flex items-center justify-center shrink-0">
              <FolderHeart className="w-5 h-5" />
            </div>
            <div>
              <div className="font-serif text-xl font-bold leading-tight">{loading ? "—" : stats.albums}</div>
              <div className="text-xs text-[var(--text-secondary)]">Total Albums</div>
            </div>
          </div>

          <div className="rounded-2xl glass-panel px-4 py-3.5 flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[var(--mint)]/20 text-[var(--mint)] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="font-serif text-xl font-bold leading-tight">{loading ? "—" : stats.cousins}</div>
              <div className="text-xs text-[var(--text-secondary)]">Total Cousins</div>
            </div>
          </div>

          <div className="rounded-2xl glass-panel px-4 py-3.5 flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent)]/15 text-[var(--accent)] flex items-center justify-center shrink-0">
              <Heart className="w-5 h-5" />
            </div>
            <div>
              <div className="font-serif text-xl font-bold leading-tight">{loading ? "—" : stats.favorites}</div>
              <div className="text-xs text-[var(--text-secondary)]">Favorite Memories</div>
            </div>
          </div>
        </section>

        {/* Recently Captured Memories */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Recently Captured Memories</h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                Fresh moments shared by the family.
              </p>
            </div>
            <Link
              href="/gallery"
              className="text-sm font-semibold text-[var(--accent)] hover:underline inline-flex items-center gap-1 shrink-0"
            >
              View All Memories
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {recentPhotos.length === 0 ? (
            <div className="rounded-3xl glass-panel p-10 text-center space-y-3">
              <Sparkles className="w-7 h-7 text-[var(--accent)] mx-auto" />
              <p className="font-semibold">No photographs captured yet</p>
              <p className="text-xs text-[var(--text-secondary)]">
                Click <strong>Upload Memories</strong> to add the very first photo to your family gallery.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {recentPhotos.map((p) => (
                <div
                  key={p.id}
                  onClick={() => setActivePhoto(p)}
                  className="group relative rounded-2xl overflow-hidden glass-panel photo-paper-shadow cursor-pointer hover:-translate-y-0.5 transition-all"
                >
                  <div className="aspect-[4/3] overflow-hidden">
                    <SignedImage
                      storagePath={p.thumbnail_path || p.storage_path}
                      preloadedUrl={p.thumbUrl}
                      alt={p.title || "Family memory"}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                  <div className="p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm truncate">{p.title || "Family Memory"}</p>
                      <p className="text-[11px] text-[var(--text-secondary)] truncate">
                        {p.uploader?.display_name || "Cousin"} • {new Date(p.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--coral)] shrink-0">
                      <Heart className={`w-3.5 h-3.5 ${p.likedByMe ? "fill-[var(--coral)]" : ""}`} />
                      {p.likesCount}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Explore Our Collections */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Explore Our Collections</h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                Curated albums of reunions, childhood, weddings, festivals, and trips.
              </p>
            </div>
            <Link
              href="/albums"
              className="text-sm font-semibold text-[var(--accent)] hover:underline inline-flex items-center gap-1 shrink-0"
            >
              All Albums
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {featuredAlbums.map((alb) => (
              <Link
                key={alb.id}
                href={`/albums/${alb.id}`}
                className="group rounded-2xl overflow-hidden glass-panel photo-paper-shadow hover:-translate-y-0.5 transition-all flex flex-col"
              >
                <div className="aspect-[16/9] overflow-hidden bg-[var(--bg-secondary)] relative">
                  {alb.coverPath ? (
                    <SignedImage
                      storagePath={alb.coverPath}
                      alt={alb.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#D9A76C]/20 to-[#B5573A]/15">
                      <FolderHeart className="w-8 h-8 text-[var(--accent)]/60" />
                    </div>
                  )}
                  <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/50 backdrop-blur-md text-white text-[11px] font-medium">
                    {alb.photoCount} photos
                  </span>
                </div>
                <div className="p-4">
                  <h3 className="font-bold text-base group-hover:text-[var(--accent)] transition-colors">
                    {alb.title}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-1 mt-0.5">{alb.description}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Made Special by Every One of Us */}
        <section className="rounded-3xl glass-panel p-6 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Made Special by Every One of Us</h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                The cousins and family members keeping our story alive.
              </p>
            </div>
            <Link
              href="/cousins"
              className="text-sm font-semibold text-[var(--accent)] hover:underline inline-flex items-center gap-1"
            >
              Explore All Cousins
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
            {cousins.map((c) => (
              <Link
                key={c.id}
                href={`/cousins/${c.id}`}
                className="flex items-center gap-3 p-3 rounded-2xl glass-panel hover:border-[var(--accent)] transition-all"
              >
                <div className="w-11 h-11 rounded-full overflow-hidden bg-[var(--accent)]/15 text-[var(--accent)] flex items-center justify-center font-bold text-sm shrink-0">
                  {c.avatar_path ? (
                    <SignedImage storagePath={c.avatar_path} alt={c.display_name} className="w-full h-full object-cover" />
                  ) : (
                    c.display_name.charAt(0).toUpperCase()
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">{c.full_name}</p>
                  <p className="text-[11px] text-[var(--text-secondary)] inline-flex items-center gap-1 capitalize">
                    {c.role !== "cousin_member" && <ShieldCheck className="w-3 h-3 text-[var(--accent)]" />}
                    {c.role.replace("_", " ")}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Announcements & Birthday Reminders */}
        {(announcements.length > 0 || upcomingBirthdays.length > 0) && (
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {announcements.length > 0 && (
              <div className="lg:col-span-2 rounded-3xl glass-panel p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold flex items-center gap-2">
                    <Megaphone className="w-5 h-5 text-[var(--accent)]" />
                    Family Announcements
                  </h2>
                  <Link href="/notifications" className="text-xs font-semibold text-[var(--accent)] hover:underline">
                    View all
                  </Link>
                </div>
                <div className="space-y-2.5">
                  {announcements.map((a) => (
                    <div key={a.id} className="rounded-2xl glass-panel p-3.5">
                      <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] mb-1">
                        <span className="uppercase font-bold text-[var(--accent)]">{a.category}</span>
                        <span>{new Date(a.created_at).toLocaleDateString()}</span>
                      </div>
                      <p className="font-semibold text-sm">{a.title}</p>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5">{a.body}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {upcomingBirthdays.length > 0 && (
              <div className="rounded-3xl glass-panel p-6 space-y-3">
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <Cake className="w-5 h-5 text-[var(--coral)]" />
                  Upcoming Birthdays
                </h2>
                <div className="space-y-2.5">
                  {upcomingBirthdays.map((c) => (
                    <Link
                      key={c.id}
                      href={`/cousins/${c.id}`}
                      className="flex items-center justify-between p-3 rounded-2xl glass-panel hover:border-[var(--accent)] transition-colors"
                    >
                      <span className="font-semibold text-sm">{c.display_name}</span>
                      <span className="text-xs font-medium text-[var(--coral)]">{c.birthday}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
      </div>

      <PhotoUploadModal open={uploadOpen} onClose={() => setUploadOpen(false)} onUploaded={loadHome} />
      <PhotoLightbox
        photo={activePhoto}
        currentUserId={userId}
        isAdmin={isAdmin}
        onClose={() => setActivePhoto(null)}
        onUpdated={loadHome}
        onDeleted={loadHome}
      />
    </AppShell>
  );
}
