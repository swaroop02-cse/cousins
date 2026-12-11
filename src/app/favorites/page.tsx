"use client";

import { useCallback, useEffect, useState } from "react";
import JSZip from "jszip";
import { Download, Heart, Loader2, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SignedImage } from "@/components/SignedImage";
import { PhotoLightbox } from "@/components/PhotoLightbox";
import { createClient } from "@/lib/supabase/client";
import { fetchEnrichedPhotos } from "@/lib/photos";
import { getSingleSignedUrl } from "@/lib/storage";
import type { Album, EnrichedPhoto } from "@/types/database";

export default function FavoritesPage() {
  const [userId, setUserId] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [photos, setPhotos] = useState<EnrichedPhoto[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [albumFilter, setAlbumFilter] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [zipping, setZipping] = useState(false);
  const [activePhoto, setActivePhoto] = useState<EnrichedPhoto | null>(null);
  const [loading, setLoading] = useState(true);

  const loadFavorites = useCallback(async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);

    const [{ data: prof }, res, { data: albumsData }] = await Promise.all([
      supabase.from("profiles").select("role").eq("id", user.id).single(),
      fetchEnrichedPhotos(user.id, {
        page: 0,
        pageSize: 100,
        onlyFavorites: true,
        albumId: albumFilter || undefined,
      }),
      supabase.from("albums").select("*").order("title"),
    ]);

    setIsAdmin(Boolean(prof && ["admin", "super_admin"].includes(prof.role)));
    setPhotos(res.photos);
    if (albumsData) setAlbums(albumsData as Album[]);
    setLoading(false);
  }, [albumFilter]);

  useEffect(() => {
    loadFavorites();
  }, [loadFavorites]);

  const removeFavorite = async (photoId: string) => {
    const supabase = createClient();
    await supabase.from("favorites").delete().eq("photo_id", photoId).eq("user_id", userId);
    setPhotos((prev) => prev.filter((p) => p.id !== photoId));
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const downloadSelectedZip = async () => {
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
        zip.file(`${(p.title || p.id).replace(/[^a-z0-9-_]+/gi, "_")}.${ext}`, blob);
      }
      const content = await zip.generateAsync({ type: "blob" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(content);
      a.download = `cousins-favorites-${new Date().toISOString().slice(0, 10)}.zip`;
      a.click();
    } finally {
      setZipping(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-serif text-3xl font-bold flex items-center gap-2.5">
              <Heart className="w-7 h-7 text-[var(--accent)]" />
              My Saved Favorites
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Private collection of memories you&apos;ve saved to your account.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={albumFilter}
              onChange={(e) => setAlbumFilter(e.target.value)}
              className="px-4 py-2 rounded-full glass-input text-sm"
            >
              <option value="">All Albums</option>
              {albums.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
            {selectedIds.size > 0 && (
              <button
                type="button"
                disabled={zipping}
                onClick={downloadSelectedZip}
                className="px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {zipping ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                Download Selected ({selectedIds.size})
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="aspect-square rounded-2xl bg-[var(--border-color)]/60 animate-pulse" />
            ))}
          </div>
        ) : photos.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[var(--border-color)] bg-[var(--bg-secondary)] p-12 text-center text-sm text-[var(--text-secondary)]">
            You haven&apos;t saved any favorite photographs yet. Open any photo in the gallery and click <strong>Save</strong>.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
            {photos.map((p) => {
              const selected = selectedIds.has(p.id);
              return (
                <div
                  key={p.id}
                  className={`rounded-3xl overflow-hidden glass-panel transition-transform hover:-translate-y-0.5 ${
                    selected ? "ring-2 ring-[var(--accent)]" : ""
                  }`}
                >
                  <div className="relative aspect-[4/3]">
                    <SignedImage
                      storagePath={p.thumbnail_path || p.storage_path}
                      preloadedUrl={p.thumbUrl}
                      alt={p.title || "Favorite"}
                      onClick={() => setActivePhoto(p)}
                      className="w-full h-full object-cover cursor-pointer"
                    />
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleSelect(p.id)}
                      className="absolute top-2.5 left-2.5 w-4 h-4 accent-[var(--accent)] cursor-pointer"
                      aria-label="Select for download"
                    />
                  </div>
                  <div className="p-3 flex items-center justify-between gap-2">
                    <span className="text-sm font-medium truncate">{p.title || "Family Memory"}</span>
                    <button
                      type="button"
                      onClick={() => removeFavorite(p.id)}
                      className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-red-500 cursor-pointer"
                      title="Remove from favorites"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <PhotoLightbox
        photo={activePhoto}
        currentUserId={userId}
        isAdmin={isAdmin}
        onClose={() => setActivePhoto(null)}
        onUpdated={loadFavorites}
        onDeleted={loadFavorites}
      />
    </AppShell>
  );
}
