"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { ArrowLeft, Calendar, FolderHeart, Images } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SignedImage } from "@/components/SignedImage";
import { PhotoLightbox } from "@/components/PhotoLightbox";
import { createClient } from "@/lib/supabase/client";
import { fetchEnrichedPhotos } from "@/lib/photos";
import type { EnrichedPhoto, Profile } from "@/types/database";

function CousinProfileContent() {
  const params = useParams<{ id: string }>();
  const targetId = params.id;

  const [viewerId, setViewerId] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [cousin, setCousin] = useState<Profile | null>(null);
  const [photos, setPhotos] = useState<EnrichedPhoto[]>([]);
  const [albumsCount, setAlbumsCount] = useState(0);
  const [activePhoto, setActivePhoto] = useState<EnrichedPhoto | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setViewerId(user.id);

    const [{ data: viewerProf }, { data: targetProf }, photoRes, { count: albCount }] =
      await Promise.all([
        supabase.from("profiles").select("role").eq("id", user.id).single(),
        supabase.from("profiles").select("*").eq("id", targetId).single(),
        fetchEnrichedPhotos(user.id, { uploaderId: targetId, page: 0, pageSize: 60 }),
        supabase.from("albums").select("id", { count: "exact", head: true }).eq("created_by", targetId),
      ]);

    setIsAdmin(Boolean(viewerProf && ["admin", "super_admin"].includes(viewerProf.role)));
    if (targetProf) setCousin(targetProf as Profile);
    setPhotos(photoRes.photos);
    setAlbumsCount(albCount ?? 0);
    setLoading(false);
  }, [targetId]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <Link
          href="/cousins"
          className="inline-flex items-center gap-1.5 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Cousins Directory
        </Link>

        {loading ? (
          <div className="h-40 rounded-3xl bg-[var(--border-color)]/60 animate-pulse" />
        ) : !cousin ? (
          <div className="rounded-3xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-10 text-center">
            Cousin profile not found.
          </div>
        ) : (
          <>
            <div className="rounded-3xl glass-panel-medium p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center gap-6">
              <div className="w-20 h-20 rounded-2xl overflow-hidden bg-[var(--soft-pink)] flex items-center justify-center font-serif text-3xl font-bold shrink-0">
                {cousin.avatar_path ? (
                  <SignedImage storagePath={cousin.avatar_path} alt={cousin.display_name} className="w-full h-full object-cover" />
                ) : (
                  cousin.display_name.charAt(0).toUpperCase()
                )}
              </div>
              <div className="flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="font-serif text-3xl font-bold">{cousin.full_name}</h1>
                  <span className="text-sm text-[var(--text-secondary)]">@{cousin.display_name}</span>
                </div>
                {cousin.bio && <p className="text-sm text-[var(--text-secondary)]">{cousin.bio}</p>}
                <div className="flex flex-wrap gap-4 text-xs text-[var(--text-secondary)] pt-1">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    Joined {new Date(cousin.date_joined).toLocaleDateString()}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Images className="w-3.5 h-3.5 text-[var(--accent)]" />
                    {photos.length} uploads
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <FolderHeart className="w-3.5 h-3.5 text-[var(--warm-gold)]" />
                    {albumsCount} albums created
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <h2 className="font-serif text-2xl font-bold">Uploaded Photographs</h2>
              {photos.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">No uploaded photographs yet.</p>
              ) : (
                <div className="masonry-grid">
                  {photos.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => setActivePhoto(p)}
                      className="masonry-item rounded-3xl overflow-hidden glass-panel cursor-pointer hover:-translate-y-0.5 transition-transform"
                    >
                      <SignedImage
                        storagePath={p.thumbnail_path || p.storage_path}
                        preloadedUrl={p.thumbUrl}
                        alt={p.title || "Photo"}
                        className="w-full h-auto object-cover"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <PhotoLightbox
        photo={activePhoto}
        currentUserId={viewerId}
        isAdmin={isAdmin}
        onClose={() => setActivePhoto(null)}
        onUpdated={load}
        onDeleted={load}
      />
    </AppShell>
  );
}

export default function CousinProfilePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg-primary)]" />}>
      <CousinProfileContent />
    </Suspense>
  );
}
