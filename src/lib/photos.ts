import { createClient } from "@/lib/supabase/client";
import { getSignedUrls } from "@/lib/storage";
import type { EnrichedPhoto, ReactionEmoji } from "@/types/database";

export interface FetchPhotosOptions {
  page?: number;
  pageSize?: number;
  albumId?: string;
  uploaderId?: string;
  onlyFavorites?: boolean;
  sort?: "recent" | "oldest" | "most_liked";
  year?: string;
  eventName?: string;
  search?: string;
}

export async function fetchEnrichedPhotos(
  currentUserId: string,
  options: FetchPhotosOptions = {}
): Promise<{ photos: EnrichedPhoto[]; hasMore: boolean }> {
  const supabase = createClient();
  const page = options.page ?? 0;
  const pageSize = options.pageSize ?? 24;
  const from = page * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from("photos")
    .select(
      `
      *,
      uploader:profiles!photos_uploader_id_fkey(id, full_name, display_name, avatar_path),
      album:albums!photos_album_id_fkey(id, title),
      photo_tags(tag),
      likes(user_id),
      reactions(user_id, emoji),
      favorites(user_id),
      comments(id)
    `
    )
    .is("deleted_at", null);

  if (options.albumId) {
    query = query.eq("album_id", options.albumId);
  }
  if (options.uploaderId) {
    query = query.eq("uploader_id", options.uploaderId);
  }
  if (options.eventName) {
    query = query.ilike("event_name", `%${options.eventName}%`);
  }
  if (options.year) {
    query = query
      .gte("created_at", `${options.year}-01-01T00:00:00Z`)
      .lte("created_at", `${options.year}-12-31T23:59:59Z`);
  }
  if (options.search) {
    const q = options.search.trim();
    query = query.or(`title.ilike.%${q}%,caption.ilike.%${q}%,event_name.ilike.%${q}%,description.ilike.%${q}%`);
  }

  query = query.order("created_at", { ascending: options.sort === "oldest" });

  // Fetch +1 to detect hasMore cleanly
  const { data, error } = await query.range(from, to + 1);
  if (error || !data) {
    return { photos: [], hasMore: false };
  }

  const hasMore = data.length > pageSize;
  const slice = hasMore ? data.slice(0, pageSize) : data;

  const pathsToSign: string[] = [];
  for (const row of slice) {
    pathsToSign.push(row.thumbnail_path || row.storage_path);
  }
  const signedMap = await getSignedUrls(pathsToSign);

  let enriched: EnrichedPhoto[] = slice.map((row: Record<string, unknown>) => {
    const likesArr = (row.likes as { user_id: string }[]) || [];
    const reactionsArr = (row.reactions as { user_id: string; emoji: ReactionEmoji }[]) || [];
    const favArr = (row.favorites as { user_id: string }[]) || [];
    const tagsArr = (row.photo_tags as { tag: string }[]) || [];
    const commentsArr = (row.comments as { id: string }[]) || [];

    const reactionCounts: Record<string, number> = {};
    const myReactions: ReactionEmoji[] = [];
    for (const r of reactionsArr) {
      reactionCounts[r.emoji] = (reactionCounts[r.emoji] || 0) + 1;
      if (r.user_id === currentUserId) {
        myReactions.push(r.emoji);
      }
    }

    const thumbKey = (row.thumbnail_path as string | null) || (row.storage_path as string);

    return {
      ...(row as unknown as EnrichedPhoto),
      tags: tagsArr.map((t) => t.tag),
      likesCount: likesArr.length,
      commentsCount: commentsArr.length,
      likedByMe: likesArr.some((l) => l.user_id === currentUserId),
      favoritedByMe: favArr.some((f) => f.user_id === currentUserId),
      myReactions,
      reactionCounts,
      thumbUrl: signedMap[thumbKey],
    };
  });

  if (options.onlyFavorites) {
    enriched = enriched.filter((p) => p.favoritedByMe);
  }

  if (options.sort === "most_liked") {
    enriched.sort((a, b) => b.likesCount - a.likesCount);
  }

  return { photos: enriched, hasMore };
}
