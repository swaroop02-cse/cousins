"use client";

import { useEffect, useState } from "react";
import { Camera, Check, Save } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SignedImage } from "@/components/SignedImage";
import { createClient } from "@/lib/supabase/client";
import type { EnrichedPhoto, Profile } from "@/types/database";
import { fetchEnrichedPhotos } from "@/lib/photos";

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [fullName, setFullName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [birthday, setBirthday] = useState("");
  const [myPhotos, setMyPhotos] = useState<EnrichedPhoto[]>([]);
  const [recentlyViewed, setRecentlyViewed] = useState<{ photo_id: string; storage_path: string; title: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);

  const load = async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const [{ data: prof }, photoRes, { data: recentData }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).single(),
      fetchEnrichedPhotos(user.id, { uploaderId: user.id, page: 0, pageSize: 12 }),
      supabase
        .from("recently_viewed")
        .select("photo_id, photos(title, thumbnail_path, storage_path)")
        .eq("user_id", user.id)
        .order("viewed_at", { ascending: false })
        .limit(6),
    ]);

    if (prof) {
      const p = prof as Profile;
      setProfile(p);
      setFullName(p.full_name);
      setDisplayName(p.display_name);
      setBio(p.bio);
      setBirthday(p.birthday || "");
    }
    setMyPhotos(photoRes.photos);
    if (recentData) {
      setRecentlyViewed(
        recentData
          .map((r: Record<string, unknown>) => {
            const ph = r.photos as { title: string; thumbnail_path: string | null; storage_path: string } | null;
            if (!ph) return null;
            return {
              photo_id: r.photo_id as string,
              title: ph.title,
              storage_path: ph.thumbnail_path || ph.storage_path,
            };
          })
          .filter(Boolean) as { photo_id: string; storage_path: string; title: string }[]
      );
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    const supabase = createClient();
    await supabase
      .from("profiles")
      .update({
        full_name: fullName.trim(),
        display_name: displayName.trim(),
        bio: bio.trim(),
        birthday: birthday || null,
      })
      .eq("id", profile.id);
    setSaving(false);
    setSavedMsg(true);
    setTimeout(() => setSavedMsg(false), 2500);
    load();
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile) return;
    const supabase = createClient();
    const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const path = `avatars/${profile.id}/${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("cousins-gallery").upload(path, file, { upsert: true });
    if (!error) {
      await supabase.from("profiles").update({ avatar_path: path }).eq("id", profile.id);
      load();
    }
  };

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <h1 className="font-serif text-3xl font-bold">My Profile</h1>

        {profile && (
          <form
            onSubmit={handleSave}
            className="rounded-3xl glass-panel-medium p-6 sm:p-8 space-y-6"
          >
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
              <div className="relative w-20 h-20 rounded-2xl overflow-hidden bg-[var(--soft-pink)] flex items-center justify-center font-serif text-2xl font-bold">
                {profile.avatar_path ? (
                  <SignedImage storagePath={profile.avatar_path} alt={profile.display_name} className="w-full h-full object-cover" />
                ) : (
                  profile.display_name.charAt(0).toUpperCase()
                )}
              </div>
              <div>
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm font-medium cursor-pointer hover:border-[var(--accent)]">
                  <Camera className="w-4 h-4 text-[var(--accent)]" />
                  Change Profile Photo
                  <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
                </label>
                <p className="text-xs text-[var(--text-secondary)] mt-1.5 capitalize">
                  Role: {profile.role.replace("_", " ")} • Joined {new Date(profile.date_joined).toLocaleDateString()}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Display Name</label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Birthday</label>
                <input
                  type="date"
                  value={birthday}
                  onChange={(e) => setBirthday(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Short Bio</label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell the family a little about you..."
                className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
              />
            </div>

            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 rounded-full glass-btn-primary text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {saving ? "Saving..." : "Save Profile"}
              </button>
              {savedMsg && (
                <span className="text-sm text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                  <Check className="w-4 h-4" /> Saved!
                </span>
              )}
            </div>
          </form>
        )}

        {recentlyViewed.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-serif text-xl font-bold">Recently Viewed Photos</h2>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
              {recentlyViewed.map((rv) => (
                <div
                  key={rv.photo_id}
                  className="rounded-xl overflow-hidden border border-[var(--border-color)] aspect-square"
                >
                  <SignedImage
                    storagePath={rv.storage_path}
                    alt={rv.title || "Recently viewed"}
                    className="w-full h-full object-cover"
                  />
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-3">
          <h2 className="font-serif text-xl font-bold">My Recent Uploads ({myPhotos.length})</h2>
          {myPhotos.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">You haven&apos;t uploaded any photographs yet.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {myPhotos.map((p) => (
                <div key={p.id} className="rounded-2xl overflow-hidden border border-[var(--border-color)] aspect-[4/3]">
                  <SignedImage
                    storagePath={p.thumbnail_path || p.storage_path}
                    preloadedUrl={p.thumbUrl}
                    alt={p.title || "Upload"}
                    className="w-full h-full object-cover"
                  />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
