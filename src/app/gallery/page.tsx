"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import JSZip from "jszip";
import {
  CheckSquare,
  Download,
  Grid3X3,
  Heart,
  LayoutGrid,
  Loader2,
  Rows3,
  Search,
  Square,
  Upload,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SignedImage } from "@/components/SignedImage";
import { PhotoUploadModal } from "@/components/PhotoUploadModal";
import { PhotoLightbox } from "@/components/PhotoLightbox";
import { createClient } from "@/lib/supabase/client";
import { fetchEnrichedPhotos } from "@/lib/photos";
import { getSingleSignedUrl } from "@/lib/storage";
import type { Album, EnrichedPhoto, Profile } from "@/types/database";

type ViewMode = "masonry" | "grid" | "compact";

function GalleryContent() {
  const searchParams = useSearchParams();
  const [userId, setUserId] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("masonry");
  const [uploadOpen, setUploadOpen] = useState(searchParams.get("upload") === "true");
  const [photos, setPhotos] = useState<EnrichedPhoto[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [members, setMembers] = useState<Profile[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"recent" | "oldest" | "most_liked">("recent");
  const [albumId, setAlbumId] = useState("");
  const [uploaderId, setUploaderId] = useState("");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [year, setYear] = useState("");

  // Selection & ZIP
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [zipping, setZipping] = useState(false);

  // Lightbox
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const loadPhotos = useCallback(
    async (reset = true) => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      setUserId(user.id);

      const targetPage = reset ? 0 : page + 1;
      if (reset) setLoading(true);

      const res = await fetchEnrichedPhotos(user.id, {
        page: targetPage,
        pageSize: 24,
        sort,
        albumId: albumId || undefined,
        uploaderId: uploaderId || undefined,
        onlyFavorites,
        year: year || undefined,
        search: search || undefined,
      });

      setPhotos((prev) => (reset ? res.photos : [...prev, ...res.photos]));
      setPage(targetPage);
      setHasMore(res.hasMore);
      setLoading(false);
    },
    [page, sort, albumId, uploaderId, onlyFavorites, year, search]
  );

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return;
      supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single()
        .then(({ data }) => {
          setIsAdmin(Boolean(data && ["admin", "super_admin"].includes(data.role)));
        });
    });

    Promise.all([
      supabase.from("albums").select("*").order("title"),
      supabase.from("profiles").select("*").eq("status", "active").order("display_name"),
    ]).then(([aRes, mRes]) => {
      if (aRes.data) setAlbums(aRes.data as Album[]);
      if (mRes.data) setMembers(mRes.data as Profile[]);
    });
  }, []);

  useEffect(() => {
    loadPhotos(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sort, albumId, uploaderId, onlyFavorites, year]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBulkZipDownload = async () => {
    const chosen = photos.filter((p) => selectedIds.has(p.id));
    if (chosen.length === 0) return;
    setZipping(true);
    try {
      const zip = new JSZip();
      for (const p of chosen) {
        const url = await getSingleSignedUrl(p.storage_path, 300);
        if (!url) continue;
        const resp = await fetch(url);
        const blob = await resp.blob();
        const ext = p.storage_path.split(".").pop() || "jpg";
        const name = `${(p.title || p.id).replace(/[^a-z0-9-_]+/gi, "_")}.${ext}`;
        zip.file(name, blob);
      }
      const content = await zip.generateAsync({ type: "blob" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(content);
      a.download = `cousins-forever-memories-${new Date().toISOString().slice(0, 10)}.zip`;
      a.click();
    } finally {
      setZipping(false);
    }
  };

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 15 }, (_, i) => String(currentYear - i));

  return (
    <AppShell onOpenUpload={() => setUploadOpen(true)}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-serif text-3xl font-bold">Family Gallery</h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Every shared photograph preserved in original quality.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectMode((s) => !s);
                setSelectedIds(new Set());
              }}
              className={`px-4 py-2 rounded-full text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                selectMode
                  ? "glass-panel-strong border-[var(--accent)] text-[var(--accent)]"
                  : "glass-panel"
              }`}
            >
              <CheckSquare className="w-4 h-4" />
              {selectMode ? "Cancel Select" : "Select"}
            </button>

            {selectMode && selectedIds.size > 0 && (
              <button
                type="button"
                disabled={zipping}
                onClick={handleBulkZipDownload}
                className="px-4 py-2 rounded-full glass-panel-strong text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {zipping ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                Download ZIP ({selectedIds.size})
              </button>
            )}

            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="px-5 py-2 rounded-full glass-btn-primary text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Upload Memories
            </button>
          </div>
        </div>

        {/* Glass Search & Filters */}
        <div className="rounded-3xl glass-panel p-4 space-y-3">
          <div className="flex flex-col md:flex-row gap-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadPhotos(true);
              }}
              className="flex-1 flex gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by title, caption, or event..."
                  className="w-full pl-10 pr-4 py-2 rounded-full glass-input text-sm"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2 rounded-full glass-btn-primary text-sm font-medium cursor-pointer"
              >
                Search
              </button>
            </form>

            {/* View Switcher */}
            <div className="flex items-center gap-1 p-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] self-start">
              {(
                [
                  { id: "masonry", icon: LayoutGrid, label: "Masonry" },
                  { id: "grid", icon: Grid3X3, label: "Grid" },
                  { id: "compact", icon: Rows3, label: "Compact" },
                ] as const
              ).map((v) => {
                const Icon = v.icon;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setViewMode(v.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                      viewMode === v.id
                        ? "bg-[var(--bg-secondary)] shadow-sm text-[var(--text-primary)]"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{v.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as "recent" | "oldest" | "most_liked")}
              className="px-3 py-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-xs"
            >
              <option value="recent">Recent Photos</option>
              <option value="oldest">Oldest Photos</option>
              <option value="most_liked">Most Liked</option>
            </select>

            <select
              value={albumId}
              onChange={(e) => setAlbumId(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-xs"
            >
              <option value="">All Albums</option>
              {albums.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>

            <select
              value={uploaderId}
              onChange={(e) => setUploaderId(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-xs"
            >
              <option value="">All Cousins</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.display_name}
                </option>
              ))}
            </select>

            <select
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-xs"
            >
              <option value="">All Years</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setOnlyFavorites((f) => !f)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                onlyFavorites
                  ? "border-[var(--accent)] bg-[var(--soft-pink)]/60"
                  : "border-[var(--border-color)] bg-[var(--bg-primary)]"
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${onlyFavorites ? "fill-rose-500 text-rose-500" : ""}`} />
              Favorites Only
            </button>
          </div>
        </div>

        {/* Gallery Grid */}
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="aspect-[4/3] rounded-2xl bg-[var(--border-color)]/60 animate-pulse" />
            ))}
          </div>
        ) : photos.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[var(--border-color)] bg-[var(--bg-secondary)] p-12 text-center space-y-3">
            <p className="font-serif text-xl font-bold">No Photographs Match Yet</p>
            <p className="text-sm text-[var(--text-secondary)]">
              Try adjusting your filters or upload new memories to the family archive.
            </p>
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="px-5 py-2.5 rounded-xl bg-[var(--accent)] text-white text-sm font-semibold cursor-pointer"
            >
              Upload First Photo
            </button>
          </div>
        ) : (
          <div
            className={
              viewMode === "masonry"
                ? "masonry-grid"
                : viewMode === "grid"
                ? "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5"
                : "grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-3"
            }
          >
            {photos.map((photo, idx) => {
              const selected = selectedIds.has(photo.id);
              return (
                <div
                  key={photo.id}
                  onClick={() => (selectMode ? toggleSelect(photo.id) : setActiveIndex(idx))}
                  className={`${
                    viewMode === "masonry" ? "masonry-item" : ""
                  } group relative rounded-3xl overflow-hidden glass-panel cursor-pointer transition-all duration-300 ${
                    selected ? "ring-2 ring-[var(--accent)]" : "hover:-translate-y-0.5"
                  }`}
                >
                  {selectMode && (
                    <div className="absolute top-3 left-3 z-20 p-1.5 rounded-full bg-black/45 backdrop-blur-md text-white">
                      {selected ? <CheckSquare className="w-4 h-4 text-[var(--accent)]" /> : <Square className="w-4 h-4" />}
                    </div>
                  )}

                  {/* Floating Translucent Glass Action Controls on Hover */}
                  {!selectMode && viewMode !== "compact" && (
                    <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                      <span className="px-2.5 py-1 rounded-full bg-black/40 backdrop-blur-md border border-white/25 text-white text-[11px] font-medium inline-flex items-center gap-1">
                        <Heart className={`w-3 h-3 ${photo.likedByMe ? "fill-rose-400 text-rose-400" : ""}`} />
                        {photo.likesCount}
                      </span>
                    </div>
                  )}

                  <SignedImage
                    storagePath={photo.thumbnail_path || photo.storage_path}
                    preloadedUrl={photo.thumbUrl}
                    alt={photo.title || "Family memory"}
                    className={`w-full object-cover group-hover:scale-105 transition-transform duration-500 ${
                      viewMode === "grid"
                        ? "aspect-[4/3]"
                        : viewMode === "compact"
                        ? "aspect-square"
                        : "h-auto"
                    }`}
                  />

                  {/* Subtle glass caption overlay on hover */}
                  {viewMode !== "compact" && (
                    <div className="absolute inset-x-2.5 bottom-2.5 px-3 py-2 rounded-2xl bg-black/40 backdrop-blur-md border border-white/20 text-white opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                      <p className="font-medium text-xs truncate">{photo.title || "Family Memory"}</p>
                      <p className="text-[10px] text-white/80 truncate">
                        {photo.uploader?.display_name || "Cousin"}
                        {photo.caption ? ` • ${photo.caption}` : ""}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {hasMore && (
          <div className="text-center pt-4">
            <button
              type="button"
              onClick={() => loadPhotos(false)}
              className="px-6 py-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] text-sm font-semibold hover:bg-[var(--bg-primary)] cursor-pointer"
            >
              Load More Memories
            </button>
          </div>
        )}
      </div>

      <PhotoUploadModal open={uploadOpen} onClose={() => setUploadOpen(false)} onUploaded={() => loadPhotos(true)} />
      <PhotoLightbox
        photo={activeIndex !== null ? photos[activeIndex] || null : null}
        currentUserId={userId}
        isAdmin={isAdmin}
        onClose={() => setActiveIndex(null)}
        onPrev={activeIndex !== null && activeIndex > 0 ? () => setActiveIndex(activeIndex - 1) : undefined}
        onNext={
          activeIndex !== null && activeIndex < photos.length - 1
            ? () => setActiveIndex(activeIndex + 1)
            : undefined
        }
        onUpdated={() => loadPhotos(true)}
        onDeleted={(id) => {
          setPhotos((prev) => prev.filter((p) => p.id !== id));
          setActiveIndex(null);
        }}
      />
    </AppShell>
  );
}

export default function GalleryPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg-primary)]" />}>
      <GalleryContent />
    </Suspense>
  );
}
