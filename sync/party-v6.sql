-- Goal 成就板：情侶一起記帳（PLAN 12.1，build 41）
-- 用法：先執行過 supabase-setup.sql、party-setup.sql、party-v4.sql（v5 沒有也可以）。SQL Editor → New query → 整段貼上 → Run。
-- 可以重複執行，不會重複建立，也不會動到已經有的資料。
--
-- 只放打開「兩個人的花費」的那幾筆，和「結清」。私人的記帳不會到這裡來。
-- 每一筆：誰付的（payer）、另一個人（other）、總金額（amount）、另一個人該還多少（owed）。
--   各半 = owed 是一半；我請客 = owed 是 0；結清 = payer 把 owed 還給 other。
-- 誰欠誰永遠從明細加總（goal_shared_balance()），不另外存。
-- 讀得到的只有這一筆的兩個人；只有記的人（author）能改、能刪。

-- 1. 資料表
create table if not exists public.goal_shared_expenses (
  id         uuid        primary key default gen_random_uuid(),
  party_id   uuid        not null references public.goal_parties(id) on delete cascade,
  author     uuid        not null default auth.uid() references auth.users(id) on delete cascade,
  entry_id   text        not null check (char_length(entry_id) between 1 and 60),   -- 作者那邊的記帳事件 id（改內容時用來覆蓋）
  kind       text        not null default 'spend' check (kind in ('spend', 'settle')),
  day        date        not null,
  payer      uuid        not null references auth.users(id) on delete cascade,
  other      uuid        not null references auth.users(id) on delete cascade,
  amount     int         not null check (amount between 1 and 10000000),
  owed       int         not null check (owed between 0 and 10000000),
  cat        text        check (cat ~ '^[a-z]{1,20}$'),
  note       text        not null default '' check (char_length(note) <= 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (author, entry_id),
  check (payer <> other),
  check (author in (payer, other)),
  check (owed <= amount),
  check ((kind = 'spend' and cat is not null) or (kind = 'settle' and cat is null and owed = amount))
);
create index if not exists goal_shared_expenses_p on public.goal_shared_expenses (party_id, day desc);
drop trigger if exists goal_shared_expenses_touch on public.goal_shared_expenses;
create trigger goal_shared_expenses_touch before update on public.goal_shared_expenses
  for each row execute function public.goal_touch_updated_at();

-- 離開隊伍時，刪掉自己記的共同花費（自己的記帳還在自己的紀錄裡）
create or replace function public.goal_shared_leave()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.goal_shared_expenses x where x.author = old.user_id and x.party_id = old.party_id;
  return null;
end $$;
drop trigger if exists goal_party_members_leave_shared on public.goal_party_members;
create trigger goal_party_members_leave_shared after delete on public.goal_party_members
  for each row execute function public.goal_shared_leave();

-- 2. 函式（security definer，search_path 清空）
-- 這兩個人是不是「我和同一隊的另一個人」（寫入的政策用它）
create or replace function public.goal_shared_pair(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_a <> p_b and (select auth.uid()) in (p_a, p_b)
    and (select count(*) from public.goal_party_members m where m.party_id = public.goal_my_party() and m.user_id in (p_a, p_b)) = 2
$$;

-- 我和另一個人現在誰欠誰：正的 = 對方欠我，負的 = 我欠對方。
-- 只算兩個人都在隊上之後記的：有人退出再加入時，他那邊的明細已經刪了，只算剩下的一半會算錯。
create or replace function public.goal_shared_balance()
returns table (other uuid, balance bigint) language sql stable security definer set search_path = '' as $$
  select o.user_id, coalesce(sum(case when x.payer = me.user_id then x.owed else -x.owed end), 0)::bigint
  from public.goal_party_members me
  join public.goal_party_members o on o.party_id = me.party_id and o.user_id <> me.user_id
  left join public.goal_shared_expenses x on x.party_id = me.party_id and x.created_at >= greatest(me.joined_at, o.joined_at)
    and ((x.payer = me.user_id and x.other = o.user_id) or (x.payer = o.user_id and x.other = me.user_id))
  where me.user_id = (select auth.uid())
  group by o.user_id
$$;

revoke all on function public.goal_shared_pair(uuid, uuid), public.goal_shared_balance(), public.goal_shared_leave() from public, anon, authenticated;
grant execute on function public.goal_shared_pair(uuid, uuid), public.goal_shared_balance() to authenticated;

-- 3. 權限：先全部收回，再只開需要的欄位
revoke all on public.goal_shared_expenses from public, anon, authenticated;
grant select, delete on public.goal_shared_expenses to authenticated;
grant insert (party_id, entry_id, kind, day, payer, other, amount, owed, cat, note) on public.goal_shared_expenses to authenticated;
grant update (party_id, entry_id, kind, day, payer, other, amount, owed, cat, note) on public.goal_shared_expenses to authenticated;   -- 網頁用 upsert（on_conflict=author,entry_id）覆蓋；政策限制只能留在自己的隊伍

-- 4. Row Level Security
alter table public.goal_shared_expenses enable row level security;

drop policy if exists "read shared expenses" on public.goal_shared_expenses;
create policy "read shared expenses" on public.goal_shared_expenses for select to authenticated
  using (party_id = (select public.goal_my_party()) and (select auth.uid()) in (payer, other));
drop policy if exists "add shared expenses" on public.goal_shared_expenses;
create policy "add shared expenses" on public.goal_shared_expenses for insert to authenticated
  with check (author = (select auth.uid()) and party_id = (select public.goal_my_party()) and public.goal_shared_pair(payer, other)
              and day between date '2000-01-01' and current_date + 1);
drop policy if exists "edit own shared expenses" on public.goal_shared_expenses;
create policy "edit own shared expenses" on public.goal_shared_expenses for update to authenticated
  using (author = (select auth.uid()) and party_id = (select public.goal_my_party()))
  with check (author = (select auth.uid()) and party_id = (select public.goal_my_party()) and public.goal_shared_pair(payer, other)
              and day between date '2000-01-01' and current_date + 1);
drop policy if exists "delete own shared expenses" on public.goal_shared_expenses;
create policy "delete own shared expenses" on public.goal_shared_expenses for delete to authenticated
  using (author = (select auth.uid()));

-- 5. 讓 API 立刻認得新的表和函式
notify pgrst, 'reload schema';
