#!/bin/bash
# 原生程式的編譯檢查 + 通知邏輯測試。第一次會下載 android.jar 和測試用的 jar 到 /tmp/goal-android-test（要有 java 17 以上）。
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"; SRC="$HERE/../android/app/src/main/java/com/wayne/goal"; W="${TMPDIR:-/tmp}/goal-android-test"; PORT=${PORT:-18765}
mkdir -p "$W/jars"; cd "$W/jars"
get() { [ -s "$1" ] || curl -fsSL --retry 5 --retry-delay 10 --retry-all-errors -o "$1" "$2"; }
M=https://repo1.maven.org/maven2
get android.jar https://raw.githubusercontent.com/Reginer/aosp-android-jar/main/android-36/android.jar
get mockito.jar $M/org/mockito/mockito-core/5.18.0/mockito-core-5.18.0.jar
get bytebuddy.jar $M/net/bytebuddy/byte-buddy/1.17.5/byte-buddy-1.17.5.jar
get bytebuddy-agent.jar $M/net/bytebuddy/byte-buddy-agent/1.17.5/byte-buddy-agent-1.17.5.jar
get objenesis.jar $M/org/objenesis/objenesis/3.3/objenesis-3.3.jar
get json.jar $M/org/json/json/20231013/json-20231013.jar
rm -rf "$W/src" "$W/out"; mkdir -p "$W/src" "$W/out"
cp "$SRC"/*.java "$HERE/InboxTest.java" "$W/src/"
# Capacitor 和 R 用空殼代替；雲端網址換成本機的假伺服器
sed -i "s#https://[a-z]*\.supabase\.co#http://127.0.0.1:$PORT#" "$W/src/GoalStore.java"
{ echo 'package com.wayne.goal; public final class R {'; n=1
  for t in $(grep -ohE '(^|[^.a-zA-Z])R\.[a-z]+\.' "$SRC"/*.java | grep -oE 'R\.[a-z]+' | cut -c3- | sort -u); do echo "public static final class $t {"
    for v in $(grep -ohE "(^|[^.a-zA-Z])R\.$t\.[a-z_0-9]+" "$SRC"/*.java | grep -oE '[a-z_0-9]+$' | sort -u); do echo "public static final int $v = $n;"; n=$((n+1)); done; echo '}'; done; echo '}'; } > "$W/src/R.java"
javac -nowarn -encoding UTF-8 -d "$W/out" -cp "$W/jars/android.jar" $(find "$HERE/stubs" -name '*.java') $(ls "$W"/src/*.java | grep -v InboxTest)
if [ ! -s "$W/jars/android-run.jar" ]; then java -cp "$W/jars/bytebuddy.jar" "$HERE/FillStubs.java" "$W/jars/android.jar" "$W/jars/tmp.jar"; mv "$W/jars/tmp.jar" "$W/jars/android-run.jar"; fi
CP="$W/jars/json.jar:$W/out:$W/jars/mockito.jar:$W/jars/bytebuddy.jar:$W/jars/bytebuddy-agent.jar:$W/jars/objenesis.jar:$W/jars/android-run.jar"
javac -nowarn -encoding UTF-8 -d "$W/out" -cp "$CP" "$W/src/InboxTest.java" $(find "$HERE/fakes" -name '*.java')
java -Dstdout.encoding=UTF-8 -Xshare:off -XX:+UnlockDiagnosticVMOptions -XX:-BytecodeVerificationRemote -javaagent:"$W/jars/bytebuddy-agent.jar" -cp "$CP" com.wayne.goal.InboxTest $PORT
