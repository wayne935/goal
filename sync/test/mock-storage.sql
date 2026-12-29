-- 本機模擬 Supabase Storage 的兩張表和 foldername()（欄位只留用得到的）。只給 run-party-v7-test.sh 用。
create schema storage;
create table storage.buckets (id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner_id text default auth.uid()::text, unique (bucket_id, name));
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1 : array_length(string_to_array(name, '/'), 1) - 1] $$;
alter table storage.objects enable row level security; alter table storage.buckets enable row level security;
grant usage on schema storage to anon, authenticated; grant all on storage.objects, storage.buckets to anon, authenticated; grant execute on function storage.foldername(text) to anon, authenticated;
insert into storage.buckets (id, name) values ('other', 'other');
