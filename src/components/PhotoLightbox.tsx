"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Flag,
  Heart,
  MessageCircle,
  Send,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatBytes, getSingleSignedUrl } from "@/lib/storage";
import type { EnrichedPhoto, ReactionEmoji } from "@/types/database";

const REACTION_EMOJIS: ReactionEmoji[] = ["❤️", "😂", "🥰", "🔥", "😍"];

interface CommentRow {
  id: string;
  body: string;
  created_at: string;
  author_id: string;
  author?: { id: string; display_name: string; full_name: string };
  replies: {
    id: string;
    body: string;
    created_at: string;
    author_id: string;
    author?: { id: string; display_name: string };
  }[];
}

export function PhotoLightbox({
  photo,
  currentUserId,
  isAdmin,
  onClose,
  onPrev,
  onNext,
  onUpdated,
  onDeleted,
}: {
  photo: EnrichedPhoto | null;
  currentUserId: string;
  isAdmin: boolean;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onUpdated?: () => void;
  onDeleted?: (photoId: string) => void;
}) {
  const [fullUrl, setFullUrl] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [commentBody, setCommentBody] = useState("");
  const [replyToId, setReplyToId] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editCaption, setEditCaption] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [reporting, setReporting] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [likers, setLikers] = useState<string[]>([]);
  const [showLikers, setShowLikers] = useState(false);

  // Local optimistic interaction state
  const [liked, setLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(0);
  const [favorited, setFavorited] = useState(false);
  const [myReactions, setMyReactions] = useState<ReactionEmoji[]>([]);
  const [reactionCounts, setReactionCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!photo) return;
    setZoom(1);
    setFullUrl(null);
    setEditing(false);
    setReporting(false);
    setShowLikers(false);
    setEditTitle(photo.title);
    setEditCaption(photo.caption);
    setEditDescription(photo.description);
    setLiked(photo.likedByMe);
    setLikesCount(photo.likesCount);
    setFavorited(photo.favoritedByMe);
    setMyReactions(photo.myReactions);
    setReactionCounts(photo.reactionCounts);

    const supabase = createClient();

    getSingleSignedUrl(photo.storage_path, 3600).then((url) => {
      setFullUrl(url);
    });

    // Record recently viewed
    supabase
      .from("recently_viewed")
      .upsert(
        { user_id: currentUserId, photo_id: photo.id, viewed_at: new Date().toISOString() },
        { onConflict: "user_id,photo_id" }
      )
      .then(() => {});

    // Load comments + replies
    supabase
      .from("comments")
      .select(
        `
        id, body, created_at, author_id,
        author:profiles!comments_author_id_fkey(id, display_name, full_name),
        replies:comment_replies(
          id, body, created_at, author_id,
          author:profiles!comment_replies_author_id_fkey(id, display_name)
        )
      `
      )
      .eq("photo_id", photo.id)
      .order("created_at", { ascending: true })
      .then(({ data }) => {
        if (data) setComments(data as unknown as CommentRow[]);
      });

    // Load liker names
    supabase
      .from("likes")
      .select("user:profiles!likes_user_id_fkey(display_name)")
      .eq("photo_id", photo.id)
      .then(({ data }) => {
        if (data) {
          setLikers(
            data
              .map((d: Record<string, unknown>) => (d.user as { display_name: string } | null)?.display_name)
              .filter(Boolean) as string[]
          );
        }
      });
  }, [photo, currentUserId]);

  if (!photo) return null;

  const canModify = photo.uploader_id === currentUserId || isAdmin;

  const toggleLike = async () => {
    const supabase = createClient();
    if (liked) {
      setLiked(false);
      setLikesCount((c) => Math.max(0, c - 1));
      await supabase.from("likes").delete().eq("photo_id", photo.id).eq("user_id", currentUserId);
    } else {
      setLiked(true);
      setLikesCount((c) => c + 1);
      await supabase.from("likes").insert({ photo_id: photo.id, user_id: currentUserId });
    }
    onUpdated?.();
  };

  const toggleFavorite = async () => {
    const supabase = createClient();
    if (favorited) {
      setFavorited(false);
      await supabase.from("favorites").delete().eq("photo_id", photo.id).eq("user_id", currentUserId);
    } else {
      setFavorited(true);
      await supabase.from("favorites").insert({ photo_id: photo.id, user_id: currentUserId });
    }
    onUpdated?.();
  };

  const toggleReaction = async (emoji: ReactionEmoji) => {
    const supabase = createClient();
    const hasIt = myReactions.includes(emoji);
    if (hasIt) {
      setMyReactions((prev) => prev.filter((e) => e !== emoji));
      setReactionCounts((prev) => ({ ...prev, [emoji]: Math.max(0, (prev[emoji] || 1) - 1) }));
      await supabase
        .from("reactions")
        .delete()
        .eq("photo_id", photo.id)
        .eq("user_id", currentUserId)
        .eq("emoji", emoji);
    } else {
      setMyReactions((prev) => [...prev, emoji]);
      setReactionCounts((prev) => ({ ...prev, [emoji]: (prev[emoji] || 0) + 1 }));
      await supabase
        .from("reactions")
        .insert({ photo_id: photo.id, user_id: currentUserId, emoji });
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim()) return;
    const supabase = createClient();
    const { data } = await supabase
      .from("comments")
      .insert({ photo_id: photo.id, author_id: currentUserId, body: commentBody.trim() })
      .select(
        `
        id, body, created_at, author_id,
        author:profiles!comments_author_id_fkey(id, display_name, full_name)
      `
      )
      .single();

    if (data) {
      setComments((prev) => [...prev, { ...(data as unknown as CommentRow), replies: [] }]);
      setCommentBody("");
      onUpdated?.();
    }
  };

  const handleAddReply = async (commentId: string) => {
    if (!replyBody.trim()) return;
    const supabase = createClient();
    const { data } = await supabase
      .from("comment_replies")
      .insert({ comment_id: commentId, author_id: currentUserId, body: replyBody.trim() })
      .select(
        `
        id, body, created_at, author_id,
        author:profiles!comment_replies_author_id_fkey(id, display_name)
      `
      )
      .single();

    if (data) {
      setComments((prev) =>
        prev.map((c) =>
          c.id === commentId
            ? { ...c, replies: [...c.replies, data as unknown as CommentRow["replies"][number]] }
            : c
        )
      );
      setReplyToId(null);
      setReplyBody("");
    }
  };

  const handleDownload = async () => {
    const ext = photo.storage_path.split(".").pop() || "jpg";
    const filename = `${(photo.title || "cousins-memory").replace(/[^a-z0-9-_]+/gi, "_")}.${ext}`;
    const url = await getSingleSignedUrl(photo.storage_path, 300, filename);
    if (url) {
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
    }
  };

  const handleSaveEdit = async () => {
    const supabase = createClient();
    await supabase
      .from("photos")
      .update({
        title: editTitle.trim(),
        caption: editCaption.trim(),
        description: editDescription.trim(),
      })
      .eq("id", photo.id);
    setEditing(false);
    onUpdated?.();
  };

  const handleDelete = async () => {
    if (!confirm("Delete this photograph from the family gallery?")) return;
    const supabase = createClient();
    await supabase
      .from("photos")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", photo.id);
    onDeleted?.(photo.id);
    onClose();
  };

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportReason.trim()) return;
    const supabase = createClient();
    await supabase.from("reports").insert({
      photo_id: photo.id,
      reporter_id: currentUserId,
      reason: reportReason.trim(),
    });
    setReporting(false);
    setReportReason("");
    alert("Thank you. Your report has been submitted to family administrators.");
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xl flex flex-col lg:flex-row animate-glass-in">
      {/* Image Canvas */}
      <div className="relative flex-1 flex items-center justify-center overflow-hidden p-4 min-h-[50vh]">
        <div className="absolute top-4 left-4 right-4 z-20 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
              className="w-9 h-9 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-white hover:bg-white/25 flex items-center justify-center cursor-pointer"
              aria-label="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
              className="w-9 h-9 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-white hover:bg-white/25 flex items-center justify-center cursor-pointer"
              aria-label="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="px-4 py-2 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-white hover:bg-white/25 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Download Original
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-white hover:bg-white/25 flex items-center justify-center cursor-pointer"
            aria-label="Close viewer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {onPrev && (
          <button
            type="button"
            onClick={onPrev}
            className="absolute left-3 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-black/50 text-white hover:bg-black/70 cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}
        {onNext && (
          <button
            type="button"
            onClick={onNext}
            className="absolute right-3 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-black/50 text-white hover:bg-black/70 cursor-pointer"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={fullUrl || photo.thumbUrl || ""}
          alt={photo.title || "Family Memory"}
          style={{ transform: `scale(${zoom})` }}
          className="max-h-[85vh] max-w-full object-contain transition-transform duration-200 select-none"
        />
      </div>

      {/* Sidebar Details & Interactions */}
      <aside className="w-full lg:w-[400px] glass-panel-strong border-t lg:border-t-0 lg:border-l border-[var(--glass-border)] flex flex-col max-h-[48vh] lg:max-h-screen">
        <div className="p-5 border-b border-[var(--glass-border)] space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-serif text-lg font-bold">{photo.title || "Family Memory"}</h3>
              <p className="text-xs text-[var(--text-secondary)]">
                By{" "}
                <Link href={`/cousins/${photo.uploader_id}`} className="text-[var(--accent)] hover:underline">
                  {photo.uploader?.display_name || "Cousin"}
                </Link>{" "}
                • {new Date(photo.created_at).toLocaleDateString()}
                {photo.album?.title ? ` • ${photo.album.title}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-1">
              {canModify && (
                <>
                  <button
                    type="button"
                    onClick={() => setEditing((e) => !e)}
                    className="p-1.5 rounded-lg hover:bg-[var(--bg-primary)] cursor-pointer"
                    title="Edit details"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="p-1.5 rounded-lg hover:bg-[var(--bg-primary)] text-red-500 cursor-pointer"
                    title="Delete photo"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setReporting((r) => !r)}
                className="p-1.5 rounded-lg hover:bg-[var(--bg-primary)] text-[var(--text-secondary)] cursor-pointer"
                title="Report photo"
              >
                <Flag className="w-4 h-4" />
              </button>
            </div>
          </div>

          {editing ? (
            <div className="space-y-2 pt-1">
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Title"
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
              />
              <input
                type="text"
                value={editCaption}
                onChange={(e) => setEditCaption(e.target.value)}
                placeholder="Caption"
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
              />
              <textarea
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="Story / description"
                rows={2}
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm"
              />
              <button
                type="button"
                onClick={handleSaveEdit}
                className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-white text-xs font-semibold cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          ) : (
            <>
              {photo.caption && <p className="text-sm">{photo.caption}</p>}
              {photo.description && (
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{photo.description}</p>
              )}
            </>
          )}

          {reporting && (
            <form onSubmit={handleReport} className="space-y-2 pt-1">
              <input
                type="text"
                required
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="Reason for reporting..."
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] text-xs"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
              >
                Submit Report
              </button>
            </form>
          )}

          {photo.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {photo.tags.map((t) => (
                <span
                  key={t}
                  className="px-2 py-0.5 rounded-full text-[11px] bg-[var(--bg-primary)] border border-[var(--border-color)] text-[var(--text-secondary)]"
                >
                  #{t}
                </span>
              ))}
            </div>
          )}

          <div className="text-[11px] text-[var(--text-secondary)]">
            {photo.width && photo.height ? `${photo.width}×${photo.height} • ` : ""}
            {formatBytes(photo.file_size)}
          </div>

          {/* Like / Favorite / Reactions */}
          <div className="flex items-center justify-between pt-2 border-t border-[var(--border-color)]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={toggleLike}
                className={`inline-flex items-center gap-1.5 text-sm font-medium cursor-pointer ${
                  liked ? "text-rose-500" : "text-[var(--text-secondary)]"
                }`}
              >
                <Heart className={`w-4 h-4 ${liked ? "fill-rose-500" : ""}`} />
                <span>{likesCount}</span>
              </button>
              {likesCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowLikers((s) => !s)}
                  className="text-xs text-[var(--text-secondary)] hover:underline cursor-pointer"
                >
                  Who liked
                </button>
              )}
              <span className="inline-flex items-center gap-1 text-sm text-[var(--text-secondary)]">
                <MessageCircle className="w-4 h-4" />
                {comments.length}
              </span>
            </div>

            <button
              type="button"
              onClick={toggleFavorite}
              className={`inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-lg border cursor-pointer ${
                favorited
                  ? "border-[var(--accent)] bg-[var(--soft-pink)]/50 text-[var(--text-primary)]"
                  : "border-[var(--border-color)] text-[var(--text-secondary)]"
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${favorited ? "fill-[var(--accent)] text-[var(--accent)]" : ""}`} />
              {favorited ? "Saved" : "Save"}
            </button>
          </div>

          {showLikers && likers.length > 0 && (
            <p className="text-xs text-[var(--text-secondary)]">Liked by: {likers.join(", ")}</p>
          )}

          <div className="flex items-center gap-1.5 flex-wrap">
            {REACTION_EMOJIS.map((emoji) => {
              const active = myReactions.includes(emoji);
              const count = reactionCounts[emoji] || 0;
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => toggleReaction(emoji)}
                  className={`px-2 py-1 rounded-full text-xs border transition-colors cursor-pointer ${
                    active
                      ? "border-[var(--accent)] bg-[var(--soft-pink)]/50"
                      : "border-[var(--border-color)] hover:bg-[var(--bg-primary)]"
                  }`}
                >
                  {emoji} {count > 0 ? count : ""}
                </button>
              );
            })}
          </div>
        </div>

        {/* Comments List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {comments.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] text-center py-4">
              No comments yet. Be the first cousin to share a memory!
            </p>
          ) : (
            comments.map((c) => (
              <div key={c.id} className="space-y-1.5">
                <div className="rounded-2xl bg-[var(--bg-primary)] p-3 text-sm">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-semibold text-xs">{c.author?.display_name || "Cousin"}</span>
                    <button
                      type="button"
                      onClick={() => setReplyToId(replyToId === c.id ? null : c.id)}
                      className="text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      Reply
                    </button>
                  </div>
                  <p className="text-xs leading-relaxed">{c.body}</p>
                </div>

                {c.replies?.map((r) => (
                  <div
                    key={r.id}
                    className="ml-5 rounded-xl bg-[var(--bg-primary)]/70 border border-[var(--border-color)] p-2.5 text-xs"
                  >
                    <span className="font-semibold mr-1.5">{r.author?.display_name || "Cousin"}:</span>
                    <span>{r.body}</span>
                  </div>
                ))}

                {replyToId === c.id && (
                  <div className="ml-5 flex gap-1.5">
                    <input
                      type="text"
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                      placeholder="Write a reply..."
                      className="flex-1 px-2.5 py-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddReply(c.id)}
                      className="px-2.5 py-1 rounded-lg bg-[var(--accent)] text-white text-xs cursor-pointer"
                    >
                      Reply
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Add Comment */}
        <form onSubmit={handleAddComment} className="p-4 border-t border-[var(--border-color)] flex gap-2">
          <input
            type="text"
            value={commentBody}
            onChange={(e) => setCommentBody(e.target.value)}
            placeholder="Write a comment..."
            className="flex-1 px-3.5 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
          />
          <button
            type="submit"
            className="p-2.5 rounded-xl bg-[var(--accent)] text-white hover:opacity-95 cursor-pointer"
            aria-label="Send comment"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </aside>
    </div>
  );
}
