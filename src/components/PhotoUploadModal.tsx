"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, ImagePlus, Loader2, Trash2, Upload, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { computeFileSha256, createThumbnailAndDimensions, formatBytes } from "@/lib/storage";
import type { Album, UploadRules } from "@/types/database";

interface QueuedFile {
  id: string;
  file: File;
  previewUrl: string;
  title: string;
  caption: string;
  description: string;
  eventName: string;
  takenAt: string;
  tagsText: string;
  albumId: string;
  status: "pending" | "uploading" | "done" | "error" | "cancelled";
  progress: number;
  error?: string;
}

const DEFAULT_RULES: UploadRules = {
  maxFileSizeMb: 25,
  allowedFormats: ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"],
  storageQuotaGb: 10,
  storageWarningPercent: 80,
  allowMemberUploads: true,
  allowMemberAlbumCreation: true,
  duplicateCheckEnabled: true,
};

export function PhotoUploadModal({
  open,
  onClose,
  defaultAlbumId = "",
  onUploaded,
}: {
  open: boolean;
  onClose: () => void;
  defaultAlbumId?: string;
  onUploaded?: () => void;
}) {
  const [albums, setAlbums] = useState<Album[]>([]);
  const [rules, setRules] = useState<UploadRules>(DEFAULT_RULES);
  const [queue, setQueue] = useState<QueuedFile[]>([]);
  const [sharedAlbumId, setSharedAlbumId] = useState(defaultAlbumId);
  const [sharedEvent, setSharedEvent] = useState("");
  const [sharedTags, setSharedTags] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const cancelledRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const supabase = createClient();
    Promise.all([
      supabase.from("albums").select("*").order("is_default", { ascending: false }).order("title"),
      supabase.from("app_settings").select("value").eq("key", "upload_rules").maybeSingle(),
    ]).then(([albumsRes, settingsRes]) => {
      if (albumsRes.data) setAlbums(albumsRes.data as Album[]);
      if (settingsRes.data?.value) setRules({ ...DEFAULT_RULES, ...(settingsRes.data.value as Partial<UploadRules>) });
    });
  }, [open]);

  if (!open) return null;

  const addFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    const maxBytes = rules.maxFileSizeMb * 1024 * 1024;
    const next: QueuedFile[] = [];

    Array.from(fileList).forEach((file) => {
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      const isAllowedType =
        rules.allowedFormats.includes(file.type.toLowerCase()) ||
        ["jpg", "jpeg", "png", "webp", "heic", "heif"].includes(ext);

      const baseName = file.name.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ");
      let error: string | undefined;
      if (!isAllowedType) {
        error = `Unsupported format (${file.type || ext}).`;
      } else if (file.size > maxBytes) {
        error = `File exceeds ${rules.maxFileSizeMb} MB limit (${formatBytes(file.size)}).`;
      }

      next.push({
        id: crypto.randomUUID(),
        file,
        previewUrl: URL.createObjectURL(file),
        title: baseName,
        caption: "",
        description: "",
        eventName: sharedEvent,
        takenAt: "",
        tagsText: sharedTags,
        albumId: sharedAlbumId,
        status: error ? "error" : "pending",
        progress: 0,
        error,
      });
    });

    setQueue((prev) => [...prev, ...next]);
  };

  const updateItem = (id: string, patch: Partial<QueuedFile>) => {
    setQueue((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  };

  const removeItem = (id: string) => {
    setQueue((prev) => {
      const target = prev.find((q) => q.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((q) => q.id !== id);
    });
  };

  const handleUploadAll = async () => {
    setIsUploading(true);
    cancelledRef.current = false;
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setIsUploading(false);
      return;
    }

    let uploadedAny = false;

    for (const item of queue) {
      if (cancelledRef.current) {
        if (item.status === "pending") updateItem(item.id, { status: "cancelled" });
        continue;
      }
      if (item.status !== "pending") continue;

      updateItem(item.id, { status: "uploading", progress: 15, error: undefined });

      try {
        const fileHash = await computeFileSha256(item.file);
        updateItem(item.id, { progress: 30 });

        if (rules.duplicateCheckEnabled) {
          const { data: existing } = await supabase
            .from("photos")
            .select("id, title")
            .eq("file_hash", fileHash)
            .is("deleted_at", null)
            .limit(1);

          if (existing && existing.length > 0) {
            updateItem(item.id, {
              status: "error",
              progress: 0,
              error: `Duplicate photo already uploaded ("${existing[0].title || "Untitled"}").`,
            });
            continue;
          }
        }

        const { thumbnailBlob, width, height } = await createThumbnailAndDimensions(item.file);
        updateItem(item.id, { progress: 50 });

        const photoUuid = crypto.randomUUID();
        const ext = item.file.name.split(".").pop()?.toLowerCase() || "jpg";
        const storagePath = `${user.id}/${photoUuid}.${ext}`;
        const thumbnailPath = thumbnailBlob ? `${user.id}/thumbs/${photoUuid}.webp` : null;

        const { error: uploadErr } = await supabase.storage
          .from("cousins-gallery")
          .upload(storagePath, item.file, {
            contentType: item.file.type || "image/jpeg",
            upsert: false,
          });

        if (uploadErr) throw new Error(uploadErr.message);
        updateItem(item.id, { progress: 75 });

        if (thumbnailBlob && thumbnailPath) {
          await supabase.storage.from("cousins-gallery").upload(thumbnailPath, thumbnailBlob, {
            contentType: "image/webp",
            upsert: false,
          });
        }

        const { data: inserted, error: dbErr } = await supabase
          .from("photos")
          .insert({
            uploader_id: user.id,
            album_id: item.albumId || null,
            title: item.title.trim() || "Family Memory",
            caption: item.caption.trim(),
            description: item.description.trim(),
            event_name: item.eventName.trim(),
            taken_at: item.takenAt || null,
            storage_path: storagePath,
            thumbnail_path: thumbnailPath,
            file_type: item.file.type || `image/${ext}`,
            file_size: item.file.size,
            file_hash: fileHash,
            width,
            height,
          })
          .select("id")
          .single();

        if (dbErr || !inserted) throw new Error(dbErr?.message || "Failed to save metadata");

        const tags = item.tagsText
          .split(",")
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean);

        if (tags.length > 0) {
          await supabase.from("photo_tags").insert(
            Array.from(new Set(tags)).map((tag) => ({
              photo_id: inserted.id,
              tag,
            }))
          );
        }

        await supabase.from("activity_logs").insert({
          actor_id: user.id,
          action: "photo_uploaded",
          entity_type: "photo",
          entity_id: inserted.id,
          metadata: { title: item.title, albumId: item.albumId || null },
        });

        updateItem(item.id, { status: "done", progress: 100 });
        uploadedAny = true;
      } catch (err) {
        updateItem(item.id, {
          status: "error",
          progress: 0,
          error: err instanceof Error ? err.message : "Upload failed",
        });
      }
    }

    setIsUploading(false);
    if (uploadedAny && onUploaded) {
      onUploaded();
    }
  };

  const pendingCount = queue.filter((q) => q.status === "pending").length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-md p-4">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-3xl glass-panel-strong overflow-hidden animate-glass-in">
        <div className="px-6 py-4 border-b border-[var(--glass-border)] flex items-center justify-between">
          <div>
            <h2 className="font-serif text-xl font-bold">Add a New Memory ❤️</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Max {rules.maxFileSizeMb} MB per photo • Originals preserved privately in Supabase Storage
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full glass-panel flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Shared defaults */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl glass-panel">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Default Album
              </label>
              <select
                value={sharedAlbumId}
                onChange={(e) => {
                  const val = e.target.value;
                  setSharedAlbumId(val);
                  setQueue((prev) => prev.map((q) => (q.status === "pending" ? { ...q, albumId: val } : q)));
                }}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] text-sm"
              >
                <option value="">No Album (General Gallery)</option>
                {albums.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Event Name (optional)
              </label>
              <input
                type="text"
                value={sharedEvent}
                onChange={(e) => {
                  const val = e.target.value;
                  setSharedEvent(val);
                  setQueue((prev) => prev.map((q) => (q.status === "pending" ? { ...q, eventName: val } : q)));
                }}
                placeholder="e.g. Goa Trip 2025"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Tags (comma separated)
              </label>
              <input
                type="text"
                value={sharedTags}
                onChange={(e) => {
                  const val = e.target.value;
                  setSharedTags(val);
                  setQueue((prev) => prev.map((q) => (q.status === "pending" ? { ...q, tagsText: val } : q)));
                }}
                placeholder="beach, cousins, sunset"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] text-sm"
              />
            </div>
          </div>

          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              addFiles(e.dataTransfer.files);
            }}
            onClick={() => inputRef.current?.click()}
            className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all ${
              dragging
                ? "border-[var(--accent)] bg-[var(--accent)]/15 shadow-[0_0_24px_rgba(139,120,214,0.28)]"
                : "border-[var(--glass-border)] glass-panel hover:border-[var(--accent)]/70"
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              className="hidden"
              onChange={(e) => addFiles(e.target.files)}
            />
            <ImagePlus className="w-10 h-10 mx-auto text-[var(--accent)] mb-2" />
            <p className="font-medium text-sm">Drag and drop photographs here, or click to browse</p>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Supports JPG, JPEG, PNG, WEBP, HEIC • Multiple selection supported
            </p>
          </div>

          {/* Queue */}
          {queue.length > 0 && (
            <div className="space-y-3">
              {queue.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col sm:flex-row gap-4 p-3.5 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-primary)]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.previewUrl}
                    alt={item.title}
                    className="w-full sm:w-24 h-24 rounded-xl object-cover shrink-0"
                  />
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={item.title}
                        disabled={item.status !== "pending"}
                        onChange={(e) => updateItem(item.id, { title: e.target.value })}
                        placeholder="Photo title"
                        className="font-medium text-sm bg-transparent border-b border-transparent focus:border-[var(--accent)] focus:outline-none flex-1"
                      />
                      <span className="text-xs text-[var(--text-secondary)]">{formatBytes(item.file.size)}</span>
                      {item.status !== "uploading" && (
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          className="p-1 text-[var(--text-secondary)] hover:text-red-500 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={item.caption}
                        disabled={item.status !== "pending"}
                        onChange={(e) => updateItem(item.id, { caption: e.target.value })}
                        placeholder="Add a caption..."
                        className="px-3 py-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-xs"
                      />
                      <input
                        type="date"
                        value={item.takenAt}
                        disabled={item.status !== "pending"}
                        onChange={(e) => updateItem(item.id, { takenAt: e.target.value })}
                        className="px-3 py-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] text-xs"
                      />
                    </div>

                    {item.status === "uploading" && (
                      <div className="w-full h-1.5 rounded-full bg-[var(--border-color)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--accent)] transition-all"
                          style={{ width: `${item.progress}%` }}
                        />
                      </div>
                    )}

                    {item.status === "done" && (
                      <p className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Uploaded successfully
                      </p>
                    )}

                    {item.error && (
                      <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5" /> {item.error}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[var(--border-color)] flex items-center justify-between gap-3">
          <span className="text-xs text-[var(--text-secondary)]">
            {queue.length} file(s) selected • {pendingCount} ready
          </span>
          <div className="flex items-center gap-2">
            {isUploading ? (
              <button
                type="button"
                onClick={() => {
                  cancelledRef.current = true;
                }}
                className="px-4 py-2 rounded-xl border border-red-300 text-red-600 text-sm font-medium cursor-pointer"
              >
                Cancel Remaining
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-[var(--border-color)] text-sm font-medium cursor-pointer"
              >
                Close
              </button>
            )}
            <button
              type="button"
              disabled={isUploading || pendingCount === 0}
              onClick={handleUploadAll}
              className="px-5 py-2 rounded-full glass-btn-primary text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              {isUploading ? "Uploading..." : `Upload ${pendingCount || ""} Photo${pendingCount === 1 ? "" : "s"}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
