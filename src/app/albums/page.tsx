"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FolderHeart, Lock, Plus, Users, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SignedImage } from "@/components/SignedImage";
import { createClient } from "@/lib/supabase/client";
import type { Album, AlbumVisibility } from "@/types/database";

interface EnrichedAlbum extends Album {
  photoCount: number;
  coverPath: string | null;
  creatorName: string;
}

export default function AlbumsPage() {
  const [albums, setAlbums] = useState<EnrichedAlbum[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<AlbumVisibility>("family");
  const [tagsText, setTagsText] = useState("");
  const [saving, setSaving] = useState(false);

  const loadAlbums = async () => {
    setLoading(true);
    const supabase = createClient();
    const { data: albumsData } = await supabase
      .from("albums")
      .select("*, creator:profiles!albums_created_by_fkey(display_name)")
      .order("is_default", { ascending: false })
      .order("updated_at", { ascending: false });

    if (!albumsData) {
      setLoading(false);
      return;
    }

    const enriched = await Promise.all(
      albumsData.map(async (alb: Record<string, unknown>) => {
        const [{ count }, { data: firstPhoto }] = await Promise.all([
          supabase
            .from("photos")
            .select("id", { count: "exact", head: true })
            .eq("album_id", alb.id as string)
            .is("deleted_at", null),
          supabase
            .from("photos")
            .select("thumbnail_path, storage_path")
            .eq("album_id", alb.id as string)
            .is("deleted_at", null)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);

        return {
          ...(alb as unknown as Album),
          photoCount: count ?? 0,
          coverPath:
            (alb.cover_storage_path as string | null) ||
            firstPhoto?.thumbnail_path ||
            firstPhoto?.storage_path ||
            null,
          creatorName: (alb.creator as { display_name: string } | null)?.display_name || "Family Archive",
        };
      })
    );

    setAlbums(enriched);
    setLoading(false);
  };

  useEffect(() => {
    loadAlbums();
  }, []);

  const handleCreateAlbum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const tags = tagsText
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    const { data: created } = await supabase
      .from("albums")
      .insert({
        title: title.trim(),
        description: description.trim(),
        visibility,
        tags,
        created_by: user.id,
        is_default: false,
      })
      .select("id")
      .single();

    if (created) {
      await supabase.from("activity_logs").insert({
        actor_id: user.id,
        action: "album_created",
        entity_type: "album",
        entity_id: created.id,
        metadata: { title: title.trim() },
      });
    }

    setTitle("");
    setDescription("");
    setTagsText("");
    setVisibility("family");
    setSaving(false);
    setCreateOpen(false);
    loadAlbums();
  };

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-serif text-3xl font-bold">Family Albums</h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Curated collections of childhood memories, trips, weddings, and celebrations.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="px-5 py-2.5 rounded-full glass-btn-primary text-sm font-semibold inline-flex items-center gap-2 cursor-pointer self-start"
          >
            <Plus className="w-4 h-4" />
            Create Album
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-64 rounded-3xl bg-[var(--border-color)]/60 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {albums.map((alb) => (
              <Link
                key={alb.id}
                href={`/albums/${alb.id}`}
                className="group rounded-3xl overflow-hidden glass-panel hover:-translate-y-1 transition-all duration-300 flex flex-col"
              >
                <div className="aspect-[16/10] bg-[var(--bg-primary)] overflow-hidden relative">
                  {alb.coverPath ? (
                    <SignedImage
                      storagePath={alb.coverPath}
                      alt={alb.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-[var(--text-secondary)]">
                      <FolderHeart className="w-8 h-8 text-[var(--accent)]/60 mb-1" />
                      <span className="text-xs">No photos yet</span>
                    </div>
                  )}
                  <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full text-[11px] font-medium bg-black/60 text-white inline-flex items-center gap-1">
                    {alb.visibility === "private_shared" ? (
                      <>
                        <Lock className="w-3 h-3" /> Private
                      </>
                    ) : (
                      <>
                        <Users className="w-3 h-3" /> Family
                      </>
                    )}
                  </span>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-serif text-lg font-bold group-hover:text-[var(--accent)] transition-colors">
                        {alb.title}
                      </h2>
                      <span className="text-xs font-medium text-[var(--text-secondary)]">
                        {alb.photoCount} photos
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-1 line-clamp-2">{alb.description}</p>
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)] flex items-center justify-between pt-2 border-t border-[var(--border-color)]">
                    <span>By {alb.creatorName}</span>
                    <span>Updated {new Date(alb.updated_at).toLocaleDateString()}</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Create Album Glass Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-md p-4">
          <div className="w-full max-w-md rounded-3xl glass-panel-strong p-6 space-y-4 animate-glass-in">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl font-bold">Create New Album</h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateAlbum} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Album Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Summer Reunion 2026"
                  className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Description</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What makes this collection special?"
                  className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Visibility</label>
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as AlbumVisibility)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
                >
                  <option value="family">All Family Members</option>
                  <option value="private_shared">Private (Only Invited Cousins)</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Tags (comma separated)</label>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="reunion, 2026, cousins"
                  className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 rounded-full glass-btn-primary text-sm font-semibold cursor-pointer"
              >
                {saving ? "Creating..." : "Create Album"}
              </button>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
