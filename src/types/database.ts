export type MemberRole = "super_admin" | "admin" | "cousin_member";
export type MemberStatus = "active" | "suspended";
export type AlbumVisibility = "family" | "private_shared";
export type ReactionEmoji = "❤️" | "😂" | "🥰" | "🔥" | "😍";
export type AnnouncementCategory = "birthday" | "event" | "reunion" | "festival" | "update";
export type ReportStatus = "open" | "reviewed" | "dismissed" | "action_taken";

export interface Profile {
  id: string;
  full_name: string;
  display_name: string;
  bio: string;
  avatar_path: string | null;
  role: MemberRole;
  status: MemberStatus;
  birthday: string | null;
  date_joined: string;
  created_at: string;
  updated_at: string;
}

export interface Album {
  id: string;
  title: string;
  description: string;
  cover_photo_id: string | null;
  cover_storage_path: string | null;
  created_by: string | null;
  visibility: AlbumVisibility;
  tags: string[];
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface Photo {
  id: string;
  uploader_id: string;
  album_id: string | null;
  title: string;
  caption: string;
  description: string;
  event_name: string;
  taken_at: string | null;
  storage_path: string;
  thumbnail_path: string | null;
  file_type: string;
  file_size: number;
  file_hash: string | null;
  width: number | null;
  height: number | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface EnrichedPhoto extends Photo {
  uploader?: Pick<Profile, "id" | "full_name" | "display_name" | "avatar_path">;
  album?: Pick<Album, "id" | "title"> | null;
  tags: string[];
  likesCount: number;
  commentsCount: number;
  likedByMe: boolean;
  favoritedByMe: boolean;
  myReactions: ReactionEmoji[];
  reactionCounts: Record<string, number>;
  thumbUrl?: string;
  fullUrl?: string;
}

export interface NotificationItem {
  id: string;
  recipient_id: string;
  actor_id: string | null;
  type: string;
  title: string;
  body: string;
  entity_type: string | null;
  entity_id: string | null;
  read_at: string | null;
  created_at: string;
}

export interface Announcement {
  id: string;
  author_id: string | null;
  title: string;
  body: string;
  category: AnnouncementCategory;
  event_date: string | null;
  pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface UploadRules {
  maxFileSizeMb: number;
  allowedFormats: string[];
  storageQuotaGb: number;
  storageWarningPercent: number;
  allowMemberUploads: boolean;
  allowMemberAlbumCreation: boolean;
  duplicateCheckEnabled: boolean;
}
