-- COUSINS FOREVER ❤️ — Row Level Security, Triggers, and Private Storage Policies

-- ============================================================
-- 1. PRIVATE SECURITY HELPER FUNCTIONS (non-exposed schema)
-- ============================================================

create or replace function private.is_active_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.status = 'active'
  );
$$;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.status = 'active'
      and p.role in ('admin', 'super_admin')
  );
$$;

create or replace function private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.status = 'active'
      and p.role = 'super_admin'
  );
$$;

create or replace function private.can_access_album(target_album_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    private.is_active_member()
    and (
      target_album_id is null
      or private.is_admin()
      or exists (
        select 1
        from public.albums a
        where a.id = target_album_id
          and (
            a.visibility = 'family'
            or a.created_by = (select auth.uid())
            or exists (
              select 1 from public.album_members am
              where am.album_id = a.id
                and am.member_id = (select auth.uid())
            )
          )
      )
    );
$$;

create or replace function private.can_upload_to_album(target_album_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    private.is_active_member()
    and (
      target_album_id is null
      or private.is_admin()
      or exists (
        select 1
        from public.albums a
        where a.id = target_album_id
          and (
            a.visibility = 'family'
            or a.created_by = (select auth.uid())
            or exists (
              select 1 from public.album_members am
              where am.album_id = a.id
                and am.member_id = (select auth.uid())
                and am.can_upload = true
            )
          )
      )
    );
$$;

create or replace function private.can_access_storage_path(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    private.is_active_member()
    and (
      -- Avatars are visible to all active family members
      object_name like 'avatars/%'
      -- Admins can access all objects in the bucket
      or private.is_admin()
      -- Uploader can always access their own uploaded objects
      or split_part(object_name, '/', 1) = (select auth.uid())::text
      -- Otherwise check photo album visibility
      or exists (
        select 1
        from public.photos ph
        where (ph.storage_path = object_name or ph.thumbnail_path = object_name)
          and ph.deleted_at is null
          and private.can_access_album(ph.album_id)
      )
    );
$$;

revoke all on function private.is_active_member() from public;
revoke all on function private.is_admin() from public;
revoke all on function private.is_super_admin() from public;
revoke all on function private.can_access_album(uuid) from public;
revoke all on function private.can_upload_to_album(uuid) from public;
revoke all on function private.can_access_storage_path(text) from public;

grant execute on function private.is_active_member() to authenticated;
grant execute on function private.is_admin() to authenticated;
grant execute on function private.is_super_admin() to authenticated;
grant execute on function private.can_access_album(uuid) to authenticated;
grant execute on function private.can_upload_to_album(uuid) to authenticated;
grant execute on function private.can_access_storage_path(text) to authenticated;

-- ============================================================
-- 2. ENABLE RLS ON ALL PUBLIC TABLES
-- ============================================================

alter table public.profiles enable row level security;
alter table public.invitations enable row level security;
alter table public.albums enable row level security;
alter table public.album_members enable row level security;
alter table public.photos enable row level security;
alter table public.photo_tags enable row level security;
alter table public.comments enable row level security;
alter table public.comment_replies enable row level security;
alter table public.likes enable row level security;
alter table public.reactions enable row level security;
alter table public.favorites enable row level security;
alter table public.notifications enable row level security;
alter table public.announcements enable row level security;
alter table public.announcement_reads enable row level security;
alter table public.reports enable row level security;
alter table public.activity_logs enable row level security;
alter table public.recently_viewed enable row level security;
alter table public.app_settings enable row level security;

-- ============================================================
-- 3. TABLE RLS POLICIES
-- ============================================================

-- PROFILES
-- Active members can view active member profiles; admins can view all profiles; users can view their own profile.
create policy "profiles_select_authorized"
  on public.profiles for select
  to authenticated
  using (
    id = (select auth.uid())
    or private.is_admin()
    or (private.is_active_member() and status = 'active')
  );

-- Users can update ONLY their own profile fields, and CANNOT change role or status.
create policy "profiles_update_self"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()) and status = 'active')
  with check (
    id = (select auth.uid())
    and role = (select p.role from public.profiles p where p.id = (select auth.uid()))
    and status = (select p.status from public.profiles p where p.id = (select auth.uid()))
  );

-- Super admins can update any profile (including role/status); admins can suspend/restore non-super-admins.
create policy "profiles_update_admin"
  on public.profiles for update
  to authenticated
  using (
    private.is_super_admin()
    or (private.is_admin() and role = 'cousin_member')
  )
  with check (
    private.is_super_admin()
    or (private.is_admin() and role = 'cousin_member')
  );

-- INVITATIONS (admins only; raw tokens are never stored)
create policy "invitations_select_admin"
  on public.invitations for select
  to authenticated
  using (private.is_admin());

create policy "invitations_insert_admin"
  on public.invitations for insert
  to authenticated
  with check (private.is_admin());

create policy "invitations_update_admin"
  on public.invitations for update
  to authenticated
  using (private.is_admin())
  with check (private.is_admin());

create policy "invitations_delete_admin"
  on public.invitations for delete
  to authenticated
  using (private.is_admin());

-- ALBUMS
create policy "albums_select_authorized"
  on public.albums for select
  to authenticated
  using (private.can_access_album(id));

create policy "albums_insert_member"
  on public.albums for insert
  to authenticated
  with check (
    private.is_active_member()
    and created_by = (select auth.uid())
  );

create policy "albums_update_owner_or_admin"
  on public.albums for update
  to authenticated
  using (
    private.is_active_member()
    and (created_by = (select auth.uid()) or private.is_admin())
  )
  with check (
    private.is_active_member()
    and (created_by = (select auth.uid()) or private.is_admin())
  );

create policy "albums_delete_owner_or_admin"
  on public.albums for delete
  to authenticated
  using (
    private.is_active_member()
    and is_default = false
    and (created_by = (select auth.uid()) or private.is_admin())
  );

-- ALBUM MEMBERS
create policy "album_members_select_authorized"
  on public.album_members for select
  to authenticated
  using (
    private.is_active_member()
    and (
      member_id = (select auth.uid())
      or private.is_admin()
      or exists (
        select 1 from public.albums a
        where a.id = album_id and a.created_by = (select auth.uid())
      )
    )
  );

create policy "album_members_insert_owner_or_admin"
  on public.album_members for insert
  to authenticated
  with check (
    private.is_active_member()
    and (
      private.is_admin()
      or exists (
        select 1 from public.albums a
        where a.id = album_id and a.created_by = (select auth.uid())
      )
    )
  );

create policy "album_members_delete_owner_or_admin"
  on public.album_members for delete
  to authenticated
  using (
    private.is_active_member()
    and (
      private.is_admin()
      or member_id = (select auth.uid())
      or exists (
        select 1 from public.albums a
        where a.id = album_id and a.created_by = (select auth.uid())
      )
    )
  );

-- PHOTOS
create policy "photos_select_authorized"
  on public.photos for select
  to authenticated
  using (
    private.is_admin()
    or (
      deleted_at is null
      and private.can_access_album(album_id)
    )
  );

create policy "photos_insert_member"
  on public.photos for insert
  to authenticated
  with check (
    private.is_active_member()
    and uploader_id = (select auth.uid())
    and private.can_upload_to_album(album_id)
  );

create policy "photos_update_owner_or_admin"
  on public.photos for update
  to authenticated
  using (
    private.is_active_member()
    and (uploader_id = (select auth.uid()) or private.is_admin())
  )
  with check (
    private.is_active_member()
    and (
      private.is_admin()
      or (uploader_id = (select auth.uid()) and private.can_upload_to_album(album_id))
    )
  );

create policy "photos_delete_owner_or_admin"
  on public.photos for delete
  to authenticated
  using (
    private.is_active_member()
    and (uploader_id = (select auth.uid()) or private.is_admin())
  );

-- PHOTO TAGS
create policy "photo_tags_select_authorized"
  on public.photo_tags for select
  to authenticated
  using (
    exists (
      select 1 from public.photos ph
      where ph.id = photo_id
        and (private.is_admin() or (ph.deleted_at is null and private.can_access_album(ph.album_id)))
    )
  );

create policy "photo_tags_insert_authorized"
  on public.photo_tags for insert
  to authenticated
  with check (
    private.is_active_member()
    and exists (
      select 1 from public.photos ph
      where ph.id = photo_id
        and ph.deleted_at is null
        and private.can_access_album(ph.album_id)
    )
  );

create policy "photo_tags_delete_owner_or_admin"
  on public.photo_tags for delete
  to authenticated
  using (
    private.is_active_member()
    and exists (
      select 1 from public.photos ph
      where ph.id = photo_id
        and (ph.uploader_id = (select auth.uid()) or private.is_admin())
    )
  );

-- COMMENTS
create policy "comments_select_authorized"
  on public.comments for select
  to authenticated
  using (
    exists (
      select 1 from public.photos ph
      where ph.id = photo_id
        and (private.is_admin() or (ph.deleted_at is null and private.can_access_album(ph.album_id)))
    )
  );

create policy "comments_insert_member"
  on public.comments for insert
  to authenticated
  with check (
    private.is_active_member()
    and author_id = (select auth.uid())
    and exists (
      select 1 from public.photos ph
      where ph.id = photo_id and ph.deleted_at is null and private.can_access_album(ph.album_id)
    )
  );

create policy "comments_update_author"
  on public.comments for update
  to authenticated
  using (private.is_active_member() and author_id = (select auth.uid()))
  with check (private.is_active_member() and author_id = (select auth.uid()));

create policy "comments_delete_author_or_admin"
  on public.comments for delete
  to authenticated
  using (
    private.is_active_member()
    and (author_id = (select auth.uid()) or private.is_admin())
  );

-- COMMENT REPLIES
create policy "comment_replies_select_authorized"
  on public.comment_replies for select
  to authenticated
  using (
    exists (
      select 1 from public.comments c
      join public.photos ph on ph.id = c.photo_id
      where c.id = comment_id
        and (private.is_admin() or (ph.deleted_at is null and private.can_access_album(ph.album_id)))
    )
  );

create policy "comment_replies_insert_member"
  on public.comment_replies for insert
  to authenticated
  with check (
    private.is_active_member()
    and author_id = (select auth.uid())
  );

create policy "comment_replies_delete_author_or_admin"
  on public.comment_replies for delete
  to authenticated
  using (
    private.is_active_member()
    and (author_id = (select auth.uid()) or private.is_admin())
  );

-- LIKES
create policy "likes_select_authorized"
  on public.likes for select
  to authenticated
  using (private.is_active_member());

create policy "likes_insert_self"
  on public.likes for insert
  to authenticated
  with check (private.is_active_member() and user_id = (select auth.uid()));

create policy "likes_delete_self"
  on public.likes for delete
  to authenticated
  using (private.is_active_member() and user_id = (select auth.uid()));

-- REACTIONS
create policy "reactions_select_authorized"
  on public.reactions for select
  to authenticated
  using (private.is_active_member());

create policy "reactions_insert_self"
  on public.reactions for insert
  to authenticated
  with check (private.is_active_member() and user_id = (select auth.uid()));

create policy "reactions_delete_self"
  on public.reactions for delete
  to authenticated
  using (private.is_active_member() and user_id = (select auth.uid()));

-- FAVORITES (strictly private to each account)
create policy "favorites_select_self"
  on public.favorites for select
  to authenticated
  using (private.is_active_member() and user_id = (select auth.uid()));

create policy "favorites_insert_self"
  on public.favorites for insert
  to authenticated
  with check (private.is_active_member() and user_id = (select auth.uid()));

create policy "favorites_delete_self"
  on public.favorites for delete
  to authenticated
  using (private.is_active_member() and user_id = (select auth.uid()));

-- NOTIFICATIONS
create policy "notifications_select_self"
  on public.notifications for select
  to authenticated
  using (private.is_active_member() and recipient_id = (select auth.uid()));

create policy "notifications_update_self"
  on public.notifications for update
  to authenticated
  using (private.is_active_member() and recipient_id = (select auth.uid()))
  with check (private.is_active_member() and recipient_id = (select auth.uid()));

create policy "notifications_delete_self"
  on public.notifications for delete
  to authenticated
  using (private.is_active_member() and recipient_id = (select auth.uid()));

-- ANNOUNCEMENTS
create policy "announcements_select_member"
  on public.announcements for select
  to authenticated
  using (private.is_active_member());

create policy "announcements_insert_admin"
  on public.announcements for insert
  to authenticated
  with check (private.is_admin());

create policy "announcements_update_admin"
  on public.announcements for update
  to authenticated
  using (private.is_admin())
  with check (private.is_admin());

create policy "announcements_delete_admin"
  on public.announcements for delete
  to authenticated
  using (private.is_admin());

-- ANNOUNCEMENT READS
create policy "announcement_reads_select_self"
  on public.announcement_reads for select
  to authenticated
  using (private.is_active_member() and user_id = (select auth.uid()));

create policy "announcement_reads_insert_self"
  on public.announcement_reads for insert
  to authenticated
  with check (private.is_active_member() and user_id = (select auth.uid()));

-- REPORTS
create policy "reports_select_reporter_or_admin"
  on public.reports for select
  to authenticated
  using (
    private.is_admin()
    or (private.is_active_member() and reporter_id = (select auth.uid()))
  );

create policy "reports_insert_member"
  on public.reports for insert
  to authenticated
  with check (private.is_active_member() and reporter_id = (select auth.uid()));

create policy "reports_update_admin"
  on public.reports for update
  to authenticated
  using (private.is_admin())
  with check (private.is_admin());

-- ACTIVITY LOGS
create policy "activity_logs_select_member"
  on public.activity_logs for select
  to authenticated
  using (private.is_active_member());

create policy "activity_logs_insert_member"
  on public.activity_logs for insert
  to authenticated
  with check (private.is_active_member() and actor_id = (select auth.uid()));

-- RECENTLY VIEWED
create policy "recently_viewed_select_self"
  on public.recently_viewed for select
  to authenticated
  using (private.is_active_member() and user_id = (select auth.uid()));

create policy "recently_viewed_insert_self"
  on public.recently_viewed for insert
  to authenticated
  with check (private.is_active_member() and user_id = (select auth.uid()));

create policy "recently_viewed_update_self"
  on public.recently_viewed for update
  to authenticated
  using (private.is_active_member() and user_id = (select auth.uid()))
  with check (private.is_active_member() and user_id = (select auth.uid()));

-- APP SETTINGS
create policy "app_settings_select_member"
  on public.app_settings for select
  to authenticated
  using (private.is_active_member());

create policy "app_settings_update_admin"
  on public.app_settings for update
  to authenticated
  using (private.is_admin())
  with check (private.is_admin());

create policy "app_settings_insert_admin"
  on public.app_settings for insert
  to authenticated
  with check (private.is_admin());

-- ============================================================
-- 4. AUTOMATIC NOTIFICATION TRIGGERS
-- ============================================================

create or replace function private.notify_on_like()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uploader_id uuid;
  v_actor_name text;
  v_photo_title text;
begin
  select uploader_id, nullif(trim(title), '') into v_uploader_id, v_photo_title
  from public.photos where id = new.photo_id;

  if v_uploader_id is not null and v_uploader_id <> new.user_id then
    select display_name into v_actor_name from public.profiles where id = new.user_id;
    insert into public.notifications (recipient_id, actor_id, type, title, body, entity_type, entity_id)
    values (
      v_uploader_id,
      new.user_id,
      'photo_like',
      coalesce(v_actor_name, 'A cousin') || ' liked your photograph',
      coalesce(v_photo_title, 'Family memory'),
      'photo',
      new.photo_id
    );
  end if;
  return new;
end;
$$;

create trigger trg_notify_on_like
  after insert on public.likes
  for each row execute function private.notify_on_like();

create or replace function private.notify_on_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uploader_id uuid;
  v_actor_name text;
begin
  select uploader_id into v_uploader_id from public.photos where id = new.photo_id;
  if v_uploader_id is not null and v_uploader_id <> new.author_id then
    select display_name into v_actor_name from public.profiles where id = new.author_id;
    insert into public.notifications (recipient_id, actor_id, type, title, body, entity_type, entity_id)
    values (
      v_uploader_id,
      new.author_id,
      'photo_comment',
      coalesce(v_actor_name, 'A cousin') || ' commented on your photograph',
      left(new.body, 140),
      'photo',
      new.photo_id
    );
  end if;
  return new;
end;
$$;

create trigger trg_notify_on_comment
  after insert on public.comments
  for each row execute function private.notify_on_comment();

create or replace function private.notify_on_comment_reply()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_comment_author uuid;
  v_photo_id uuid;
  v_actor_name text;
begin
  select author_id, photo_id into v_comment_author, v_photo_id
  from public.comments where id = new.comment_id;

  if v_comment_author is not null and v_comment_author <> new.author_id then
    select display_name into v_actor_name from public.profiles where id = new.author_id;
    insert into public.notifications (recipient_id, actor_id, type, title, body, entity_type, entity_id)
    values (
      v_comment_author,
      new.author_id,
      'comment_reply',
      coalesce(v_actor_name, 'A cousin') || ' replied to your comment',
      left(new.body, 140),
      'photo',
      v_photo_id
    );
  end if;
  return new;
end;
$$;

create trigger trg_notify_on_comment_reply
  after insert on public.comment_replies
  for each row execute function private.notify_on_comment_reply();

create or replace function private.notify_on_album_invite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_album_title text;
  v_actor_name text;
begin
  select title into v_album_title from public.albums where id = new.album_id;
  select display_name into v_actor_name from public.profiles where id = new.invited_by;
  insert into public.notifications (recipient_id, actor_id, type, title, body, entity_type, entity_id)
  values (
    new.member_id,
    new.invited_by,
    'album_invite',
    coalesce(v_actor_name, 'A cousin') || ' invited you to an album',
    coalesce(v_album_title, 'Shared Album'),
    'album',
    new.album_id
  );
  return new;
end;
$$;

create trigger trg_notify_on_album_invite
  after insert on public.album_members
  for each row execute function private.notify_on_album_invite();

create or replace function private.notify_on_announcement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (recipient_id, actor_id, type, title, body, entity_type, entity_id)
  select
    p.id,
    new.author_id,
    'announcement',
    'Family Announcement: ' || new.title,
    left(new.body, 140),
    'announcement',
    new.id
  from public.profiles p
  where p.status = 'active'
    and (new.author_id is null or p.id <> new.author_id);
  return new;
end;
$$;

create trigger trg_notify_on_announcement
  after insert on public.announcements
  for each row execute function private.notify_on_announcement();

-- ============================================================
-- 5. PRIVATE STORAGE BUCKET & STORAGE RLS POLICIES
-- ============================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'cousins-gallery',
  'cousins-gallery',
  false,
  52428800,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

-- Storage SELECT (required for signed URLs & upsert)
create policy "cousins_gallery_select"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'cousins-gallery'
    and private.can_access_storage_path(name)
  );

-- Storage INSERT (authenticated active members uploading under their own UID folder or avatars/<uid>/)
create policy "cousins_gallery_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'cousins-gallery'
    and private.is_active_member()
    and (
      split_part(name, '/', 1) = (select auth.uid())::text
      or name like ('avatars/' || (select auth.uid())::text || '/%')
    )
  );

-- Storage UPDATE (required for upsert)
create policy "cousins_gallery_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'cousins-gallery'
    and private.is_active_member()
    and (
      split_part(name, '/', 1) = (select auth.uid())::text
      or name like ('avatars/' || (select auth.uid())::text || '/%')
    )
  )
  with check (
    bucket_id = 'cousins-gallery'
    and private.is_active_member()
    and (
      split_part(name, '/', 1) = (select auth.uid())::text
      or name like ('avatars/' || (select auth.uid())::text || '/%')
    )
  );

-- Storage DELETE (owner or admin)
create policy "cousins_gallery_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'cousins-gallery'
    and private.is_active_member()
    and (
      private.is_admin()
      or split_part(name, '/', 1) = (select auth.uid())::text
      or name like ('avatars/' || (select auth.uid())::text || '/%')
    )
  );
