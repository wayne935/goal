#!/bin/bash
# 在本機 PostgreSQL 模擬 Supabase，實測 sync/party-v5.sql（一起看的片、想一起看的片單）的權限。
# 用法（root 或 postgres 使用者）：bash sync/test/run-party-v6-test.sh
set -e
DIR=$(cd "$(dirname "$0")/.." && pwd); PG=/usr/lib/postgresql/16/bin; T=/tmp/goal-pgtest
if [ ! -d $T/data ]; then
  mkdir -p $T && chown postgres $T
  su postgres -s /bin/sh -c "$PG/initdb -D $T/data -U postgres -A trust >/dev/null"
fi
if ! su postgres -s /bin/sh -c "$PG/pg_ctl -D $T/data status" >/dev/null 2>&1; then
  su postgres -s /bin/sh -c "$PG/pg_ctl -D $T/data -o '-k $T -p 54329 -c listen_addresses=' -l $T/log start >/dev/null"; sleep 2
fi
P="psql -h $T -p 54329 -U postgres -q"
$P -c 'drop database if exists goal_test6' -c 'create database goal_test6' >/dev/null
for r in anon authenticated; do $P -c "do \$\$ begin create role $r nologin; exception when duplicate_object then null; end \$\$" >/dev/null; done
grep -v '^create role' "$DIR/test/mock-supabase.sql" | $P -d goal_test6 -v ON_ERROR_STOP=1 >/dev/null
for f in supabase-setup party-setup party-v2 party-v3 party-v4 party-v5 party-v6 party-v6; do $P -d goal_test6 -v ON_ERROR_STOP=1 -f "$DIR/$f.sql" 2>/dev/null; done
echo '可以重複執行：OK'
P="psql -h $T -p 54329 -U postgres -d goal_test6 -qtA"
as() { local u=$1 want=$2; shift 2; local sub=""; [ "$u" != "-" ] && sub="00000000-0000-0000-0000-00000000000$u"; local role=authenticated; [ "$u" = "-" ] && role=anon
  printf '%-2s [應該 %s] %s\n     => ' "$u" "$want" "$*"; $P -c "set role $role; set request.jwt.claim.sub = '$sub'; $*" 2>&1 | sed 's/^psql:.*ERROR:  /ERROR: /;s/CONTEXT:.*//' | tr '\n' ' '; echo; }
val() { local u=$1; shift; $P -c "set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000$u'; $*" | tail -1; }
A=00000000-0000-0000-0000-00000000000a; B=00000000-0000-0000-0000-00000000000b; C=00000000-0000-0000-0000-00000000000c

D=00000000-0000-0000-0000-00000000000d
# 自動比對：最後一欄符合正規式才算過
BAD=0; N=0
ck() { local u=$1 want=$2; shift 2; local out; out=$(as "$u" "$want" "$*" | tail -1 | sed 's/^ *=> *//;s/ *$//'); N=$((N+1))
  if [[ "$out" =~ $want ]]; then echo "ok   $u  $* => ${out:0:90}"; else BAD=$((BAD+1)); echo "FAIL $u  應該 $want  $* => $out"; fi; }
T=goal_shared_expenses; COLS="party_id, entry_id, kind, day, payer, other, amount, owed, cat, note"; NO='^ERROR'

echo '--- 準備：A、B 是情侶隊；C、D 是另一隊；E 沒有隊伍'
CODE=$(val a "select invite_code from public.goal_create_party_kind('我們', 'Wayne', 'couple')")
val b "select public.goal_join_party('$CODE', '小美')" >/dev/null
OLD=$(val c "select invite_code from public.goal_create_party('別隊', 'C')")
val d "select public.goal_join_party('$OLD', 'D')" >/dev/null
PA=$(val a "select public.goal_my_party()"); PC=$(val c "select public.goal_my_party()")
add() { echo "insert into $T($COLS) values ('$1', '$2', '$3', current_date, '$4', '$5', $6, $7, $8, '備註')"; }

echo '--- 記一筆'
ck a '^$' "$(add $PA e1 spend $A $B 500 250 "'food'")"
ck a "$NO" "$(add $PA e1 spend $A $B 500 250 "'food'")"
ck b '^$' "$(add $PA e1 spend $B $A 100 50 "'drink'")"
ck b '^$' "$(add $PA e2 spend $A $B 80 80 "'move'")"
ck a "$NO" "insert into $T(party_id, author, entry_id, day, payer, other, amount, owed, cat) values ('$PA', '$B', 'x', current_date, '$A', '$B', 1, 1, 'food')"
ck a "$NO" "$(add $PC x spend $A $B 1 1 "'food'")"
ck a "$NO" "$(add $PA x spend $A $C 1 1 "'food'")"
ck a "$NO" "$(add $PA x spend $C $D 1 1 "'food'")"
ck a "$NO" "$(add $PA x spend $A $A 1 1 "'food'")"
ck e "$NO" "$(add $PA x spend $A $B 1 1 "'food'")"
ck c "$NO" "$(add $PA x spend $A $B 1 1 "'food'")"
ck - "$NO" "$(add $PA x spend $A $B 1 1 "'food'")"
echo '--- 壞資料'
ck a "$NO" "$(add $PA x spend $A $B 0 0 "'food'")"
ck a "$NO" "$(add $PA x spend $A $B 100 101 "'food'")"
ck a "$NO" "$(add $PA x spend $A $B 100 -1 "'food'")"
ck a "$NO" "$(add $PA x spend $A $B 99999999 1 "'food'")"
ck a "$NO" "$(add $PA x spend $A $B 100 1 null)"
ck a "$NO" "$(add $PA x spend $A $B 100 1 "'<b>'")"
ck a "$NO" "$(add $PA x settle $A $B 100 50 null)"
ck a "$NO" "$(add $PA x gift $A $B 100 50 "'food'")"
ck a "$NO" "insert into $T($COLS) values ('$PA', 'x', 'spend', current_date + 5, '$A', '$B', 1, 1, 'food', '')"
ck a "$NO" "insert into $T($COLS) values ('$PA', 'x', 'spend', current_date, '$A', '$B', 1, 1, 'food', repeat('字', 61))"
echo '--- 誰看得到、餘額（A 付 500 各半 +250；B 付 100 各半 -50；A 代墊 80）'
ck a '^3$' "select count(*) from $T"
ck b '^3$' "select count(*) from $T"
ck c '^0$' "select count(*) from $T"
ck e '^0$' "select count(*) from $T"
ck - "$NO" "select count(*) from $T"
ck a '^280$' "select balance from public.goal_shared_balance()"
ck b '^-280$' "select balance from public.goal_shared_balance()"
ck c '^0$' "select balance from public.goal_shared_balance()"
ck e '^0$' "select count(*) from public.goal_shared_balance()"
ck - "$NO" "select * from public.goal_shared_balance()"
ck a "$NO" "select public.goal_shared_leave()"
echo '--- 修改、刪除'
ck a '^300$' "insert into $T($COLS) values ('$PA', 'e1', 'spend', current_date, '$A', '$B', 600, 300, 'food', '改') on conflict (author, entry_id) do update set party_id = excluded.party_id, entry_id = excluded.entry_id, kind = excluded.kind, day = excluded.day, payer = excluded.payer, other = excluded.other, amount = excluded.amount, owed = excluded.owed, cat = excluded.cat, note = excluded.note returning owed"
ck b '^$' "update $T set owed = 0 where author = '$A' returning id"
ck b '^$' "delete from $T where author = '$A' returning id"
ck a "$NO" "update $T set party_id = '$PC' where entry_id = 'e1'"
ck a "$NO" "update $T set author = '$B' where entry_id = 'e1'"
ck a "$NO" "update $T set created_at = now() - interval '1 year'"
ck a "$NO" "update $T set other = '$C' where author = '$A'"
ck c '^$' "delete from $T returning id"
ck b '^move$' "delete from $T where entry_id = 'e2' returning cat"
ck a '^250$' "select balance from public.goal_shared_balance()"
echo '--- 結清'
ck b '^$' "$(add $PA s1 settle $B $A 250 250 null)"
ck a '^0$' "select balance from public.goal_shared_balance()"
ck a '^$' "delete from $T where kind = 'settle' returning id"
ck b '^0$' "select balance from public.goal_shared_balance()"
echo '--- 超過 1000 筆也算得對（不受 API 一次 1000 筆的限制）'
val a "insert into $T($COLS) select '$PA', 'm' || g, 'spend', current_date, '$A', '$B', 2, 1, 'food', '' from generate_series(1, 1500) g" >/dev/null
ck b '^-1500$' "select balance from public.goal_shared_balance()"
echo '--- 四個人的朋友隊：別人之間的帳看不到'
ck c '^$' "$(add $PC f1 spend $C $D 10 5 "'food'")"
val e "select public.goal_join_party('$OLD', 'E')" >/dev/null
ck e '^0$' "select count(*) from $T"
ck d '^1$' "select count(*) from $T"
echo '--- 退出再加入：自己記的刪掉，對方記的還在、但不算進餘額'
val b "delete from goal_party_members where user_id = '$B'" >/dev/null
ck b '^0$' "select count(*) from $T"
ck a '^1501$' "select count(*) from $T"
val b "select public.goal_join_party('$CODE', '小美')" >/dev/null
ck a '^0$' "select balance from public.goal_shared_balance()"
ck b '^0$' "select balance from public.goal_shared_balance()"
echo "$((N-BAD)) 項通過，$BAD 項失敗"; [ $BAD = 0 ]
