-- Allow active members to view branding/* logo assets and admins to upload/update/delete them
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
      object_name like 'avatars/%'
      or object_name like 'branding/%'
      or private.is_admin()
      or split_part(object_name, '/', 1) = (select auth.uid())::text
      or exists (
        select 1
        from public.photos ph
        where (ph.storage_path = object_name or ph.thumbnail_path = object_name)
          and ph.deleted_at is null
          and private.can_access_album(ph.album_id)
      )
    );
$$;

drop policy if exists "cousins_gallery_insert" on storage.objects;
create policy "cousins_gallery_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'cousins-gallery'
    and private.is_active_member()
    and (
      split_part(name, '/', 1) = (select auth.uid())::text
      or name like ('avatars/' || (select auth.uid())::text || '/%')
      or (private.is_admin() and name like 'branding/%')
    )
  );

drop policy if exists "cousins_gallery_update" on storage.objects;
create policy "cousins_gallery_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'cousins-gallery'
    and private.is_active_member()
    and (
      split_part(name, '/', 1) = (select auth.uid())::text
      or name like ('avatars/' || (select auth.uid())::text || '/%')
      or (private.is_admin() and name like 'branding/%')
    )
  )
  with check (
    bucket_id = 'cousins-gallery'
    and private.is_active_member()
    and (
      split_part(name, '/', 1) = (select auth.uid())::text
      or name like ('avatars/' || (select auth.uid())::text || '/%')
      or (private.is_admin() and name like 'branding/%')
    )
  );
