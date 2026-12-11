"use client";

import { useEffect, useState } from "react";
import { RotateCcw, Trash2 } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { SignedImage } from "@/components/SignedImage";
import { createClient } from "@/lib/supabase/client";
import { formatBytes } from "@/lib/storage";
import type { Photo } from "@/types/database";

export default function AdminPhotosPage() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [filter, setFilter] = useState<"all" | "deleted" | "duplicates">("all");

  const load = async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("photos")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (data) setPhotos(data as Photo[]);
  };

  useEffect(() => {
    load();
  }, []);

  const hashCounts = photos.reduce<Record<string, number>>((acc, p) => {
    if (p.file_hash && !p.deleted_at) acc[p.file_hash] = (acc[p.file_hash] || 0) + 1;
    return acc;
  }, {});

  const displayed = photos.filter((p) => {
    if (filter === "deleted") return Boolean(p.deleted_at);
    if (filter === "duplicates") return Boolean(p.file_hash && hashCounts[p.file_hash] > 1);
    return !p.deleted_at;
  });

  const softDelete = async (id: string) => {
    const supabase = createClient();
    await supabase.from("photos").update({ deleted_at: new Date().toISOString() }).eq("id", id);
    load();
  };

  const restore = async (id: string) => {
    const supabase = createClient();
    await supabase.from("photos").update({ deleted_at: null }).eq("id", id);
    load();
  };

  const hardDelete = async (photo: Photo) => {
    if (!confirm("Permanently delete this photograph and its storage file?")) return;
    const supabase = createClient();
    const paths = [photo.storage_path, photo.thumbnail_path].filter(Boolean) as string[];
    await supabase.storage.from("cousins-gallery").remove(paths);
    await supabase.from("photos").delete().eq("id", photo.id);
    load();
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-serif text-3xl font-bold">Photo Moderation</h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Manage uploads, duplicates, and deleted photo recovery.
            </p>
          </div>
          <div className="flex gap-2">
            {(["all", "deleted", "duplicates"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold capitalize border cursor-pointer ${
                  filter === f
                    ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                    : "bg-[var(--bg-secondary)] border-[var(--border-color)]"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {displayed.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[var(--border-color)] p-10 text-center text-sm text-[var(--text-secondary)]">
            No photographs in this view.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {displayed.map((p) => (
              <div
                key={p.id}
                className="rounded-3xl overflow-hidden glass-panel"
              >
                <SignedImage
                  storagePath={p.thumbnail_path || p.storage_path}
                  alt={p.title || "Photo"}
                  className="w-full aspect-[4/3] object-cover"
                />
                <div className="p-4 space-y-2">
                  <p className="font-semibold text-sm truncate">{p.title || "Family Memory"}</p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {formatBytes(p.file_size)} • {new Date(p.created_at).toLocaleDateString()}
                  </p>
                  <div className="flex gap-2 pt-1">
                    {p.deleted_at ? (
                      <>
                        <button
                          type="button"
                          onClick={() => restore(p.id)}
                          className="flex-1 py-1.5 rounded-lg border border-emerald-300 text-emerald-600 text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Restore
                        </button>
                        <button
                          type="button"
                          onClick={() => hardDelete(p)}
                          className="flex-1 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Purge
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => softDelete(p.id)}
                        className="w-full py-1.5 rounded-lg border border-red-300 text-red-600 text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove Photo
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminShell>
  );
}
