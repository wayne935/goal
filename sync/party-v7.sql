-- Goal 成就板：日記照片（PLAN 12.2，build 43）
-- 用法：先執行過 supabase-setup.sql、party-setup.sql、party-v4.sql。SQL Editor → New query → 整段貼上 → Run。
-- 可以重複執行，不會重複建立，也不會動到已經有的照片和資料。
--
-- 建立一個私人的檔案空間 goal-photos。每個人只能放進自己的資料夾：
--   <我的 id>/d/<照片編號>.s、.l   日記裡的照片（小圖、大圖），上傳前已經用日記密碼加密，只有自己讀得到檔案
--   <我的 id>/s/<照片編號>.s、.l   分享給另一半時另外放的一份，沒有加密
-- 另一半讀得到的只有「現在還分享著的那篇交換日記」裡列出的照片；收回或離開隊伍，馬上就讀不到。

-- 1. 檔案空間：不公開，一個檔案最大 2 MB，只收加密檔和 JPEG
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('goal-photos', 'goal-photos', false, 2097152, array['application/octet-stream', 'image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 2. 交換日記多一欄：這篇分享了哪些照片（最多 3 張，只放編號）
alter table public.goal_exchange add column if not exists photos text[] not null default '{}';
alter table public.goal_exchange drop constraint if exists goal_exchange_photos_ok;
alter table public.goal_exchange add constraint goal_exchange_photos_ok
  check (photos::text ~ '^\{(p[0-9a-f]{24}(,p[0-9a-f]{24}){0,2})?\}$');
grant insert (photos), update (photos) on public.goal_exchange to authenticated;

-- 3. 函式（security definer，search_path 清空）
-- 這個檔案是不是「我這一隊現在分享著的照片」
create or replace function public.goal_photo_shared(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select split_part(p_name, '/', 2) = 's' and exists (
    select 1 from public.goal_exchange x
    where x.party_id = public.goal_my_party() and x.author::text = split_part(p_name, '/', 1)
      and split_part(split_part(p_name, '/', 3), '.', 1) = any (x.photos))
$$;
-- 網頁用這個知道照片功能開好了沒
create or replace function public.goal_photos_ready()
returns boolean language sql stable security definer set search_path = '' as $$ select true $$;
revoke all on function public.goal_photo_shared(text), public.goal_photos_ready() from public, anon, authenticated;
grant execute on function public.goal_photo_shared(text), public.goal_photos_ready() to authenticated;

-- 4. 檔案的權限（storage.objects 本來就開著 Row Level Security）。沒有「修改」的政策：照片存了就不會被蓋掉
drop policy if exists "goal photos read" on storage.objects;
create policy "goal photos read" on storage.objects for select to authenticated
  using (bucket_id = 'goal-photos' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.goal_photo_shared(name)));
drop policy if exists "goal photos add" on storage.objects;
create policy "goal photos add" on storage.objects for insert to authenticated
  with check (bucket_id = 'goal-photos' and name ~ ('^' || (select auth.uid())::text || '/[ds]/p[0-9a-f]{24}\.[sl]$'));
drop policy if exists "goal photos delete" on storage.objects;
create policy "goal photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'goal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 5. 讓 API 立刻認得新的欄位和函式
notify pgrst, 'reload schema';
