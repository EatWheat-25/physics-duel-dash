-- Staff can upload licence scans for companies they set up for someone.
-- Run after 0022_admin_email.sql. Safe to run more than once.
--
-- The admin panel now shows the same company page the owner gets, including
-- Licences. Saving a licence already worked for staff; uploading its scan to
-- the private "verification" storage did not. Owners keep the same access.

drop policy if exists verification_upload on storage.objects;
create policy verification_upload on storage.objects for insert to authenticated
  with check (
    bucket_id = 'verification'
    and (public.owns_storage_folder(name) or public.is_admin())
  );
