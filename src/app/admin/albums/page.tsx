"use client";

import { useEffect, useState } from "react";
import { Lock, Trash2, Users } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { createClient } from "@/lib/supabase/client";
import type { Album, AlbumVisibility } from "@/types/database";

export default function AdminAlbumsPage() {
  const [albums, setAlbums] = useState<Album[]>([]);

  const load = async () => {
    const supabase = createClient();
    const { data } = await supabase.from("albums").select("*").order("is_default", { ascending: false }).order("title");
    if (data) setAlbums(data as Album[]);
  };

  useEffect(() => {
    load();
  }, []);

  const toggleVisibility = async (alb: Album) => {
    const next: AlbumVisibility = alb.visibility === "family" ? "private_shared" : "family";
    const supabase = createClient();
    await supabase.from("albums").update({ visibility: next }).eq("id", alb.id);
    load();
  };

  const deleteAlbum = async (alb: Album) => {
    if (alb.is_default) return;
    if (!confirm(`Delete album "${alb.title}"?`)) return;
    const supabase = createClient();
    await supabase.from("albums").delete().eq("id", alb.id);
    load();
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <div>
          <h1 className="font-serif text-3xl font-bold">Album Management</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Control family album visibility and permissions.
          </p>
        </div>

        <div className="rounded-3xl glass-panel overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-[var(--border-color)] text-xs text-[var(--text-secondary)] uppercase">
              <tr>
                <th className="px-5 py-3.5">Album</th>
                <th className="px-5 py-3.5">Type</th>
                <th className="px-5 py-3.5">Visibility</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {albums.map((alb) => (
                <tr key={alb.id}>
                  <td className="px-5 py-3.5">
                    <p className="font-semibold">{alb.title}</p>
                    <p className="text-xs text-[var(--text-secondary)] line-clamp-1">{alb.description}</p>
                  </td>
                  <td className="px-5 py-3.5 text-xs">
                    {alb.is_default ? "Default Collection" : "Custom Album"}
                  </td>
                  <td className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => toggleVisibility(alb)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--border-color)] text-xs cursor-pointer"
                    >
                      {alb.visibility === "private_shared" ? (
                        <>
                          <Lock className="w-3.5 h-3.5 text-[var(--accent)]" /> Private Shared
                        </>
                      ) : (
                        <>
                          <Users className="w-3.5 h-3.5 text-emerald-500" /> All Family
                        </>
                      )}
                    </button>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    {!alb.is_default && (
                      <button
                        type="button"
                        onClick={() => deleteAlbum(alb)}
                        className="p-1.5 text-red-500 hover:bg-[var(--bg-primary)] rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AdminShell>
  );
}
