#!/bin/bash
# 一個一個跑完全部的網頁測試（*-test.mjs，新加的會自動跑到），最後列出沒過的。用法：bash sync/test/run-web-tests.sh   需要 playwright 和完整的 git 歷史。約 4 分鐘。
# 不要同時跑好幾個：photo-test 在電腦很忙的時候偶爾會因為來不及而失敗。
HERE="$(cd "$(dirname "$0")" && pwd)"; LOG="$(mktemp)"; BAD=()
for f in "$HERE"/*-test.mjs; do n=$(basename "$f"); s=$SECONDS
  if timeout 300 node "$f" > "$LOG" 2>&1; then echo "ok   $n  $((SECONDS-s)) 秒  $(tail -1 "$LOG")"; else BAD+=("$n"); echo "FAIL $n  $((SECONDS-s)) 秒"; grep -A3 FAIL "$LOG" || tail -20 "$LOG"; fi; done
[ ${#BAD[@]} = 0 ] && echo '全部通過' || { echo "沒過：${BAD[*]}"; exit 1; }
