#!/bin/bash
# 在本機 PostgreSQL 模擬 Supabase，實測 sync/party-v7.sql（日記照片）的權限。
# 用法（root 或 postgres 使用者）：bash sync/test/run-party-v7-test.sh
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
$P -c 'drop database if exists goal_test7' -c 'create database goal_test7' >/dev/null
for r in anon authenticated; do $P -c "do \$\$ begin create role $r nologin; exception when duplicate_object then null; end \$\$" >/dev/null; done
grep -v '^create role' "$DIR/test/mock-supabase.sql" | $P -d goal_test7 -v ON_ERROR_STOP=1 >/dev/null
$P -d goal_test7 -v ON_ERROR_STOP=1 -f "$DIR/test/mock-storage.sql" >/dev/null
for f in supabase-setup party-setup party-v2 party-v3 party-v4 party-v7 party-v7 party-v4 party-v5 party-v6; do $P -d goal_test7 -v ON_ERROR_STOP=1 -f "$DIR/$f.sql" 2>/dev/null; done
echo '可以重複執行：OK'
P="psql -h $T -p 54329 -U postgres -d goal_test7 -qtA"
as() { local u=$1 want=$2; shift 2; local sub=""; [ "$u" != "-" ] && sub="00000000-0000-0000-0000-00000000000$u"; local role=authenticated; [ "$u" = "-" ] && role=anon
  printf '%-2s [應該 %s] %s\n     => ' "$u" "$want" "$*"; $P -c "set role $role; set request.jwt.claim.sub = '$sub'; $*" 2>&1 | sed 's/^psql:.*ERROR:  /ERROR: /;s/CONTEXT:.*//' | tr '\n' ' '; echo; }
val() { local u=$1; shift; $P -c "set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-00000000000$u'; $*" | tail -1; }
A=00000000-0000-0000-0000-00000000000a; B=00000000-0000-0000-0000-00000000000b; C=00000000-0000-0000-0000-00000000000c

D=00000000-0000-0000-0000-00000000000d
# 自動比對：最後一欄符合正規式才算過
BAD=0; N=0
ck() { local u=$1 want=$2; shift 2; local out; out=$(as "$u" "$want" "$*" | tail -1 | sed 's/^ *=> *//;s/ *$//'); N=$((N+1))
  if [[ "$out" =~ $want ]]; then echo "ok   $u  $* => ${out:0:90}"; else BAD=$((BAD+1)); echo "FAIL $u  應該 $want  $* => $out"; fi; }
NO='^ERROR'; P1=p111111111111111111111111; P2=p222222222222222222222222; P3=p333333333333333333333333; P4=p444444444444444444444444
put() { echo "insert into storage.objects(bucket_id, name) values ('${2:-goal-photos}', '$1') returning 1"; }
see() { echo "select count(*) from storage.objects where bucket_id = 'goal-photos' and name = '$1'"; }

echo '--- 準備：A、B 是情侶隊；C、D 是另一隊；E 沒有隊伍'
CODE=$(val a "select invite_code from public.goal_create_party_kind('我們', 'Wayne', 'couple')"); val b "select public.goal_join_party('$CODE', '小美')" >/dev/null
OLD=$(val c "select invite_code from public.goal_create_party('別隊', 'C')"); val d "select public.goal_join_party('$OLD', 'D')" >/dev/null
PA=$(val a "select public.goal_my_party()"); PC=$(val c "select public.goal_my_party()")

echo '--- 上傳：只能放自己的資料夾，檔名要對'
ck a '^1$' "$(put $A/d/$P1.s)"; ck a '^1$' "$(put $A/d/$P1.l)"; ck a '^1$' "$(put $A/s/$P1.s)"; ck a '^1$' "$(put $A/s/$P2.s)"; ck b '^1$' "$(put $B/s/$P3.s)"; ck e '^1$' "$(put 00000000-0000-0000-0000-00000000000e/d/$P4.s)"
ck a "$NO" "$(put $A/d/$P1.s)"
ck a "$NO" "$(put $B/d/$P4.s)"; ck a "$NO" "$(put $B/s/$P4.s)"; ck a "$NO" "$(put $P4.s)"; ck a "$NO" "$(put $A/$P4.s)"; ck a "$NO" "$(put $A/x/$P4.s)"
ck a "$NO" "$(put $A/d/$P4.html)"; ck a "$NO" "$(put $A/d/../../$B/d/$P4.s)"; ck a "$NO" "$(put $A/d/$P4.s/x)"; ck a "$NO" "$(put $A/d/$P4.s other)"
ck - "$NO" "$(put $A/d/$P4.s)"

echo '--- 還沒分享：只有自己看得到'
ck a '^1$' "$(see $A/d/$P1.s)"; ck b '^0$' "$(see $A/d/$P1.s)"; ck b '^0$' "$(see $A/s/$P1.s)"; ck c '^0$' "$(see $A/s/$P1.s)"; ck - '^0$' "$(see $A/d/$P1.s)"
ck b '^1$' "select count(*) from storage.objects"

echo '--- 分享 P1：另一半看得到分享的那份，看不到加密的原檔和沒分享的'
ck a '^$' "insert into goal_exchange(party_id, entry_id, day, title, body, photos) values ('$PA', 'j1', current_date, '', '內容', '{$P1}')"
ck b '^1$' "$(see $A/s/$P1.s)"; ck b '^0$' "$(see $A/d/$P1.s)"; ck b '^0$' "$(see $A/d/$P1.l)"; ck b '^0$' "$(see $A/s/$P2.s)"
ck b "^\{$P1\}$" "select photos from goal_exchange where entry_id = 'j1'"
ck c '^0$' "$(see $A/s/$P1.s)"; ck e '^0$' "$(see $A/s/$P1.s)"; ck - '^0$' "$(see $A/s/$P1.s)"

echo '--- 冒充：在自己的日記裡寫別人的照片編號，也看不到別人的'
ck b '^$' "insert into goal_exchange(party_id, entry_id, day, title, body, photos) values ('$PA', 'k1', current_date, '', '內容', '{$P2}')"
ck b '^0$' "$(see $A/s/$P2.s)"
ck c '^$' "insert into goal_exchange(party_id, entry_id, day, title, body, photos) values ('$PC', 'c1', current_date, '', '內容', '{$P1}')"
ck c '^0$' "$(see $A/s/$P1.s)"; ck d '^0$' "$(see $A/s/$P1.s)"

echo '--- 不能改、不能刪對方的；bucket 不能動'
ck b '^0$' "with x as (delete from storage.objects where name = '$A/s/$P1.s' returning 1) select count(*) from x"
ck a '^0$' "with x as (update storage.objects set name = '$A/s/$P4.s' where name = '$A/s/$P1.s' returning 1) select count(*) from x"
ck a '^0$' "with x as (update storage.buckets set public = true returning 1) select count(*) from x"
ck b '^$' "update goal_exchange set photos = '{$P4}' where entry_id = 'j1'"
ck a "^\{$P1\}$" "select photos from goal_exchange where entry_id = 'j1'"

echo '--- 壞資料'
bad() { echo "insert into goal_exchange(party_id, entry_id, day, title, body, photos) values ('$PA', 'z', current_date, '', '內容', $1)"; }
ck a "$NO" "$(bad "'{$P1,$P2,$P3,$P4}'")"; ck a "$NO" "$(bad "'{../x}'")"; ck a "$NO" "$(bad "array['<img src=x>']")"; ck a "$NO" "$(bad "array[null]::text[]")"; ck a "$NO" "$(bad "null")"
ck a '^$' "insert into goal_exchange(party_id, entry_id, day, title, body) values ('$PA', 'j2', current_date, '', '舊版 App 沒有照片欄位')"

echo '--- 拿掉照片、收回、離開隊伍後讀不到'
ck a '^$' "update goal_exchange set photos = '{$P2}' where entry_id = 'j1'"; ck b '^0$' "$(see $A/s/$P1.s)"; ck b '^1$' "$(see $A/s/$P2.s)"
ck a '^$' "delete from goal_exchange where entry_id = 'j1'"; ck b '^0$' "$(see $A/s/$P2.s)"; ck a '^1$' "$(see $A/s/$P2.s)"
ck b '^$' "insert into goal_exchange(party_id, entry_id, day, title, body, photos) values ('$PA', 'k2', current_date, '', '內容', '{$P3}')"; ck a '^1$' "$(see $B/s/$P3.s)"
ck a '^$' "delete from goal_party_members where user_id = '$A'"; ck a '^0$' "$(see $B/s/$P3.s)"
ck a '^1$' "with x as (delete from storage.objects where name = '$A/s/$P2.s' returning 1) select count(*) from x"

echo '--- 函式'
ck a '^t$' "select public.goal_photos_ready()"; ck - "$NO" "select public.goal_photos_ready()"; ck - "$NO" "select public.goal_photo_shared('$A/s/$P1.s')"
ck a '^f$' "select public from storage.buckets where id = 'goal-photos' union all select false limit 1"
echo "$N 項，失敗 $BAD"; [ $BAD = 0 ]
