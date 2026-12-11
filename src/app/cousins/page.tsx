"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FolderHeart, Images, Search, Users } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SignedImage } from "@/components/SignedImage";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/types/database";

interface CousinCard extends Profile {
  uploadsCount: number;
  albumsCount: number;
}

export default function CousinsDirectoryPage() {
  const [cousins, setCousins] = useState<CousinCard[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = createClient();
    async function load() {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("*")
        .eq("status", "active")
        .order("full_name");

      if (!profiles) {
        setLoading(false);
        return;
      }

      const enriched = await Promise.all(
        (profiles as Profile[]).map(async (p) => {
          const [{ count: uploadsCount }, { count: albumsCount }] = await Promise.all([
            supabase
              .from("photos")
              .select("id", { count: "exact", head: true })
              .eq("uploader_id", p.id)
              .is("deleted_at", null),
            supabase
              .from("albums")
              .select("id", { count: "exact", head: true })
              .eq("created_by", p.id),
          ]);
          return {
            ...p,
            uploadsCount: uploadsCount ?? 0,
            albumsCount: albumsCount ?? 0,
          };
        })
      );

      setCousins(enriched);
      setLoading(false);
    }
    load();
  }, []);

  const filtered = cousins.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.full_name.toLowerCase().includes(q) ||
      c.display_name.toLowerCase().includes(q) ||
      c.bio.toLowerCase().includes(q)
    );
  });

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-serif text-3xl font-bold flex items-center gap-2.5">
              <Users className="w-7 h-7 text-[var(--accent)]" />
              Cousins Directory
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Invited family members preserving our story together.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search cousins by name..."
              className="w-full pl-10 pr-4 py-2 rounded-full glass-input text-sm"
            />
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-44 rounded-3xl bg-[var(--border-color)]/60 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((c) => (
              <Link
                key={c.id}
                href={`/cousins/${c.id}`}
                className="rounded-3xl glass-panel p-6 hover:-translate-y-1 transition-all duration-300 space-y-4"
              >
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl overflow-hidden bg-[var(--soft-pink)] flex items-center justify-center font-serif text-xl font-bold shrink-0">
                    {c.avatar_path ? (
                      <SignedImage storagePath={c.avatar_path} alt={c.display_name} className="w-full h-full object-cover" />
                    ) : (
                      c.display_name.charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-serif text-lg font-bold truncate">{c.full_name}</h2>
                    <p className="text-xs text-[var(--text-secondary)]">@{c.display_name}</p>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                      Joined {new Date(c.date_joined).toLocaleDateString()}
                    </p>
                  </div>
                </div>

                {c.bio && <p className="text-xs text-[var(--text-secondary)] line-clamp-2">{c.bio}</p>}

                <div className="flex items-center gap-4 pt-3 border-t border-[var(--border-color)] text-xs text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1">
                    <Images className="w-3.5 h-3.5 text-[var(--accent)]" />
                    {c.uploadsCount} uploads
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <FolderHeart className="w-3.5 h-3.5 text-[var(--warm-gold)]" />
                    {c.albumsCount} albums
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
