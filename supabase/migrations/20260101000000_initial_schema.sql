-- COUSINS FOREVER ❤️ — Initial Database Schema
-- Uses UUID primary keys, strict foreign keys, indexes, and updated_at triggers.

create extension if not exists "pgcrypto";

-- Private schema for security-definer helpers (never exposed via PostgREST Data API)
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- Custom enums
do $$ begin
  create type public.member_role as enum ('super_admin', 'admin', 'cousin_member');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.member_status as enum ('active', 'suspended');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.album_visibility as enum ('family', 'private_shared');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.announcement_category as enum ('birthday', 'event', 'reunion', 'festival', 'update');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.report_status as enum ('open', 'reviewed', 'dismissed', 'action_taken');
exception when duplicate_object then null; end $$;

-- Shared updated_at trigger function
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. profiles (never stores private email addresses so member directory cannot leak emails)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) >= 1),
  display_name text not null check (char_length(trim(display_name)) >= 1),
  bio text not null default '',
  avatar_path text,
  role public.member_role not null default 'cousin_member',
  status public.member_status not null default 'active',
  birthday date,
  date_joined timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_profiles_status on public.profiles(status);
create index if not exists idx_profiles_date_joined on public.profiles(date_joined desc);
create index if not exists idx_profiles_birthday on public.profiles(birthday);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

-- 2. invitations (stores only SHA-256 token_hash, never raw token)
create table if not exists public.invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  invited_name text not null check (char_length(trim(invited_name)) >= 1),
  token_hash text not null unique,
  role public.member_role not null default 'cousin_member',
  invited_by uuid references public.profiles(id) on delete set null,
  expires_at timestamptz not null default (now() + interval '48 hours'),
  accepted_at timestamptz,
  accepted_by uuid references public.profiles(id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_invitation_email_lower check (email = lower(trim(email)))
);

create index if not exists idx_invitations_email on public.invitations(email);
create index if not exists idx_invitations_expires_at on public.invitations(expires_at);
create index if not exists idx_invitations_invited_by on public.invitations(invited_by);

create trigger trg_invitations_updated_at
  before update on public.invitations
  for each row execute function public.handle_updated_at();

-- 3. albums
create table if not exists public.albums (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) >= 1),
  description text not null default '',
  cover_photo_id uuid,
  cover_storage_path text,
  created_by uuid references public.profiles(id) on delete set null,
  visibility public.album_visibility not null default 'family',
  tags text[] not null default '{}',
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_albums_created_by on public.albums(created_by);
create index if not exists idx_albums_visibility on public.albums(visibility);
create index if not exists idx_albums_updated_at on public.albums(updated_at desc);

create trigger trg_albums_updated_at
  before update on public.albums
  for each row execute function public.handle_updated_at();

-- 4. album_members
create table if not exists public.album_members (
  id uuid primary key default gen_random_uuid(),
  album_id uuid not null references public.albums(id) on delete cascade,
  member_id uuid not null references public.profiles(id) on delete cascade,
  can_upload boolean not null default true,
  invited_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (album_id, member_id)
);

create index if not exists idx_album_members_member_id on public.album_members(member_id);
create index if not exists idx_album_members_album_id on public.album_members(album_id);

-- 5. photos
create table if not exists public.photos (
  id uuid primary key default gen_random_uuid(),
  uploader_id uuid not null references public.profiles(id) on delete cascade,
  album_id uuid references public.albums(id) on delete set null,
  title text not null default '',
  caption text not null default '',
  description text not null default '',
  event_name text not null default '',
  taken_at date,
  storage_path text not null unique,
  thumbnail_path text,
  file_type text not null,
  file_size bigint not null check (file_size > 0),
  file_hash text,
  width integer,
  height integer,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_photos_uploader_id on public.photos(uploader_id);
create index if not exists idx_photos_album_id on public.photos(album_id);
create index if not exists idx_photos_created_at on public.photos(created_at desc);
create index if not exists idx_photos_taken_at on public.photos(taken_at desc);
create index if not exists idx_photos_file_hash on public.photos(file_hash) where file_hash is not null;
create index if not exists idx_photos_not_deleted on public.photos(created_at desc) where deleted_at is null;

create trigger trg_photos_updated_at
  before update on public.photos
  for each row execute function public.handle_updated_at();

-- Link cover_photo_id after photos exists
alter table public.albums
  drop constraint if exists fk_albums_cover_photo;
alter table public.albums
  add constraint fk_albums_cover_photo
  foreign key (cover_photo_id) references public.photos(id) on delete set null;

-- 6. photo_tags
create table if not exists public.photo_tags (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references public.photos(id) on delete cascade,
  tag text not null check (char_length(trim(tag)) >= 1),
  created_at timestamptz not null default now(),
  unique (photo_id, tag)
);

create index if not exists idx_photo_tags_photo_id on public.photo_tags(photo_id);
create index if not exists idx_photo_tags_tag on public.photo_tags(tag);

-- 7. comments
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references public.photos(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(trim(body)) >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_comments_photo_id on public.comments(photo_id, created_at asc);
create index if not exists idx_comments_author_id on public.comments(author_id);

create trigger trg_comments_updated_at
  before update on public.comments
  for each row execute function public.handle_updated_at();

-- 8. comment_replies
create table if not exists public.comment_replies (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null references public.comments(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(trim(body)) >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_comment_replies_comment_id on public.comment_replies(comment_id, created_at asc);

create trigger trg_comment_replies_updated_at
  before update on public.comment_replies
  for each row execute function public.handle_updated_at();

-- 9. likes
create table if not exists public.likes (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references public.photos(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (photo_id, user_id)
);

create index if not exists idx_likes_photo_id on public.likes(photo_id);
create index if not exists idx_likes_user_id on public.likes(user_id);

-- 10. reactions
create table if not exists public.reactions (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references public.photos(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (emoji in ('❤️', '😂', '🥰', '🔥', '😍')),
  created_at timestamptz not null default now(),
  unique (photo_id, user_id, emoji)
);

create index if not exists idx_reactions_photo_id on public.reactions(photo_id);

-- 11. favorites
create table if not exists public.favorites (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references public.photos(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (photo_id, user_id)
);

create index if not exists idx_favorites_user_id on public.favorites(user_id, created_at desc);
create index if not exists idx_favorites_photo_id on public.favorites(photo_id);

-- 12. notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  type text not null,
  title text not null,
  body text not null default '',
  entity_type text,
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_recipient_id on public.notifications(recipient_id, created_at desc);
create index if not exists idx_notifications_unread on public.notifications(recipient_id) where read_at is null;

-- 13. announcements + reads
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references public.profiles(id) on delete set null,
  title text not null check (char_length(trim(title)) >= 1),
  body text not null check (char_length(trim(body)) >= 1),
  category public.announcement_category not null default 'update',
  event_date date,
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_announcements_created_at on public.announcements(created_at desc);

create trigger trg_announcements_updated_at
  before update on public.announcements
  for each row execute function public.handle_updated_at();

create table if not exists public.announcement_reads (
  announcement_id uuid not null references public.announcements(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (announcement_id, user_id)
);

-- 14. reports
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references public.photos(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(trim(reason)) >= 1),
  details text not null default '',
  status public.report_status not null default 'open',
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_reports_status on public.reports(status, created_at desc);
create index if not exists idx_reports_photo_id on public.reports(photo_id);

-- 15. activity_logs
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_activity_logs_created_at on public.activity_logs(created_at desc);
create index if not exists idx_activity_logs_actor_id on public.activity_logs(actor_id, created_at desc);

-- 16. recently_viewed (per-member recent photo views)
create table if not exists public.recently_viewed (
  user_id uuid not null references public.profiles(id) on delete cascade,
  photo_id uuid not null references public.photos(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (user_id, photo_id)
);

create index if not exists idx_recently_viewed_user on public.recently_viewed(user_id, viewed_at desc);

-- 17. app_settings (admin-configurable upload & storage rules)
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
