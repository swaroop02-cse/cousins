"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { ArrowLeft, Edit3, Share2, Trash2, Upload, UserPlus, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SignedImage } from "@/components/SignedImage";
import { PhotoUploadModal } from "@/components/PhotoUploadModal";
import { PhotoLightbox } from "@/components/PhotoLightbox";
import { createClient } from "@/lib/supabase/client";
import { fetchEnrichedPhotos } from "@/lib/photos";
import type { Album, EnrichedPhoto, Profile } from "@/types/database";

function AlbumDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const albumId = params.id;

  const [userId, setUserId] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [album, setAlbum] = useState<Album | null>(null);
  const [photos, setPhotos] = useState<EnrichedPhoto[]>([]);
  const [cousins, setCousins] = useState<Profile[]>([]);
  const [albumMembers, setAlbumMembers] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");

  const loadAlbum = useCallback(async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);

    const [{ data: prof }, { data: alb }, photoRes, { data: allCousins }, { data: membersData }] =
      await Promise.all([
        supabase.from("profiles").select("role").eq("id", user.id).single(),
        supabase.from("albums").select("*").eq("id", albumId).single(),
        fetchEnrichedPhotos(user.id, { albumId, page: 0, pageSize: 60 }),
        supabase.from("profiles").select("*").eq("status", "active").order("display_name"),
        supabase.from("album_members").select("member_id").eq("album_id", albumId),
      ]);

    setIsAdmin(Boolean(prof && ["admin", "super_admin"].includes(prof.role)));
    if (alb) {
      setAlbum(alb as Album);
      setEditTitle(alb.title);
      setEditDescription(alb.description);
    }
    setPhotos(photoRes.photos);
    if (allCousins) setCousins(allCousins as Profile[]);
    if (membersData) setAlbumMembers(membersData.map((m) => m.member_id));
    setLoading(false);
  }, [albumId]);

  useEffect(() => {
    loadAlbum();
  }, [loadAlbum]);

  const canManage = Boolean(album && (album.created_by === userId || isAdmin));

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    await supabase
      .from("albums")
      .update({ title: editTitle.trim(), description: editDescription.trim() })
      .eq("id", albumId);
    setEditOpen(false);
    loadAlbum();
  };

  const handleSetCover = async (photo: EnrichedPhoto) => {
    const supabase = createClient();
    await supabase
      .from("albums")
      .update({
        cover_photo_id: photo.id,
        cover_storage_path: photo.thumbnail_path || photo.storage_path,
      })
      .eq("id", albumId);
    loadAlbum();
  };

  const handleRemoveFromAlbum = async (photoId: string) => {
    const supabase = createClient();
    await supabase.from("photos").update({ album_id: null }).eq("id", photoId);
    loadAlbum();
  };

  const handleDeleteAlbum = async () => {
    if (!confirm("Delete this album? Photos inside will remain in the main gallery.")) return;
    const supabase = createClient();
    await supabase.from("albums").delete().eq("id", albumId);
    router.push("/albums");
  };

  const toggleMemberShare = async (memberId: string) => {
    const supabase = createClient();
    if (albumMembers.includes(memberId)) {
      await supabase
        .from("album_members")
        .delete()
        .eq("album_id", albumId)
        .eq("member_id", memberId);
      setAlbumMembers((prev) => prev.filter((id) => id !== memberId));
    } else {
      await supabase.from("album_members").insert({
        album_id: albumId,
        member_id: memberId,
        invited_by: userId,
        can_upload: true,
      });
      setAlbumMembers((prev) => [...prev, memberId]);
    }
  };

  return (
    <AppShell onOpenUpload={() => setUploadOpen(true)}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Link
          href="/albums"
          className="inline-flex items-center gap-1.5 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Albums
        </Link>

        {loading ? (
          <div className="h-32 rounded-3xl bg-[var(--border-color)]/60 animate-pulse" />
        ) : !album ? (
          <div className="rounded-3xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-10 text-center">
            <p className="font-serif text-xl font-bold">Album Not Found</p>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              You may not have access to this private album.
            </p>
          </div>
        ) : (
          <>
            <div className="rounded-3xl glass-panel-medium p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <h1 className="font-serif text-3xl font-bold">{album.title}</h1>
                <p className="text-sm text-[var(--text-secondary)]">{album.description}</p>
                <p className="text-xs text-[var(--text-secondary)] pt-1">
                  {photos.length} photographs • Created {new Date(album.created_at).toLocaleDateString()}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {canManage && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShareOpen(true)}
                      className="px-3.5 py-2 rounded-xl border border-[var(--border-color)] text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                      Share
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditOpen(true)}
                      className="px-3.5 py-2 rounded-xl border border-[var(--border-color)] text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                      Edit
                    </button>
                    {!album.is_default && (
                      <button
                        type="button"
                        onClick={handleDeleteAlbum}
                        className="px-3.5 py-2 rounded-xl border border-red-300 text-red-600 text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                        Delete
                      </button>
                    )}
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setUploadOpen(true)}
                  className="px-5 py-2 rounded-full glass-btn-primary text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  Add Photos
                </button>
              </div>
            </div>

            {photos.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[var(--border-color)] p-12 text-center text-sm text-[var(--text-secondary)]">
                This album has no photographs yet. Add memories using the button above!
              </div>
            ) : (
              <div className="masonry-grid">
                {photos.map((p, idx) => (
                  <div
                    key={p.id}
                    className="masonry-item group relative rounded-3xl overflow-hidden glass-panel"
                  >
                    <SignedImage
                      storagePath={p.thumbnail_path || p.storage_path}
                      preloadedUrl={p.thumbUrl}
                      alt={p.title || "Album photo"}
                      onClick={() => setActiveIndex(idx)}
                      className="w-full h-auto object-cover cursor-pointer"
                    />
                    <div className="p-3 flex items-center justify-between gap-2">
                      <span className="text-xs font-medium truncate">{p.title || "Family Memory"}</span>
                      {canManage && (
                        <div className="flex items-center gap-2 text-[11px]">
                          <button
                            type="button"
                            onClick={() => handleSetCover(p)}
                            className="text-[var(--accent)] hover:underline cursor-pointer"
                          >
                            Set Cover
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromAlbum(p.id)}
                            className="text-red-500 hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Edit Modal */}
      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-3xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl font-bold">Edit Album</h2>
              <button type="button" onClick={() => setEditOpen(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
              />
              <textarea
                rows={3}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[var(--accent)] text-white text-sm font-semibold cursor-pointer"
              >
                Save Album
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Share Modal */}
      {shareOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-3xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-6 space-y-4 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl font-bold flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-[var(--accent)]" />
                Private Album Access
              </h2>
              <button type="button" onClick={() => setShareOpen(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Select cousins who have access to this album (notifies newly invited cousins).
            </p>
            <div className="flex-1 overflow-y-auto space-y-2">
              {cousins
                .filter((c) => c.id !== userId)
                .map((c) => {
                  const invited = albumMembers.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleMemberShare(c.id)}
                      className={`w-full flex items-center justify-between p-3 rounded-xl border text-sm cursor-pointer ${
                        invited
                          ? "border-[var(--accent)] bg-[var(--soft-pink)]/40"
                          : "border-[var(--border-color)] bg-[var(--bg-primary)]"
                      }`}
                    >
                      <span>{c.display_name}</span>
                      <span className="text-xs font-medium">{invited ? "Invited ✓" : "Invite"}</span>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      <PhotoUploadModal
        open={uploadOpen}
        defaultAlbumId={albumId}
        onClose={() => setUploadOpen(false)}
        onUploaded={loadAlbum}
      />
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
        onUpdated={loadAlbum}
        onDeleted={loadAlbum}
      />
    </AppShell>
  );
}

export default function AlbumDetailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg-primary)]" />}>
      <AlbumDetailContent />
    </Suspense>
  );
}
