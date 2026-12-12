-- Create private "job-proofs" storage bucket and re-runnable storage.objects policies

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('job-proofs', 'job-proofs', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "job_proofs_insert" on storage.objects;
create policy "job_proofs_insert"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'job-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "job_proofs_select" on storage.objects;
create policy "job_proofs_select"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'job-proofs'
  );

drop policy if exists "job_proofs_update" on storage.objects;
create policy "job_proofs_update"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'job-proofs'
    and coalesce(owner, auth.uid()) = auth.uid()
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'job-proofs'
    and coalesce(owner, auth.uid()) = auth.uid()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "job_proofs_delete" on storage.objects;
create policy "job_proofs_delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'job-proofs'
    and coalesce(owner, auth.uid()) = auth.uid()
    and (storage.foldername(name))[1] = auth.uid()::text
  );
