#!/bin/bash
# 一次跑完全部的資料庫權限測試，有一項不對就回傳失敗。用法（root 或 postgres 使用者）：bash sync/test/run-sql-tests.sh
# v6、v7 自己會判斷對錯。之前的 5 支只印出結果，所以拿來跟 expected/ 裡檢查過的結果比，不一樣就算失敗。
# 改了 SQL、確定新結果是對的，才用 UPDATE=1 bash sync/test/run-sql-tests.sh 更新 expected/，並在 PR 裡看一次差異。
HERE="$(cd "$(dirname "$0")" && pwd)"; OUT="$(mktemp -d)"; BAD=0
# 每次都不一樣的東西換掉：隨機的隊伍編號、邀請碼、「資料庫不存在」的提示
norm() { sed -E -e '/^NOTICE: +database/d' -e 's/00000000-0000-0000-0000-00000000000([a-f])/USER-\1/g' \
  -e 's/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/<uuid>/g' -e "s/^code=.*/code=<code>/" -e "s/(goal_join_party\(')[A-Za-z0-9]{8}'/\1<code>'/g" -e "s/(invite_code *= *')[A-Za-z0-9]{8}'/\1<code>'/g" -e 's/[ \t]+$//'; }
for v in party party-v2 party-v3 party-v4 party-v5 party-v6 party-v7; do
  bash "$HERE/run-$v-test.sh" > "$OUT/$v" 2>&1; rc=$?; want="$HERE/expected/$v.txt"
  if [ $rc != 0 ]; then echo "FAIL $v（結束代碼 $rc）"; grep FAIL "$OUT/$v" || tail -20 "$OUT/$v"; BAD=1; continue; fi
  case $v in party-v6|party-v7) if grep -q '^FAIL' "$OUT/$v"; then echo "FAIL $v"; grep '^FAIL' "$OUT/$v"; BAD=1; else echo "ok   $v  $(tail -1 "$OUT/$v")"; fi; continue;; esac
  norm < "$OUT/$v" > "$OUT/$v.n"
  if [ -n "$UPDATE" ]; then cp "$OUT/$v.n" "$want"; echo "更新 $v"; continue; fi
  if diff -u "$want" "$OUT/$v.n"; then echo "ok   $v  $(grep -c '=>' "$want") 項"; else echo "FAIL $v：結果跟 expected/$v.txt 不一樣"; BAD=1; fi
done
exit $BAD
