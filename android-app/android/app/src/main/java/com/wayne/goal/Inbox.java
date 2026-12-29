package com.wayne.goal;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.service.notification.StatusBarNotification;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;

/**
 * 有人找你時通知：App 沒打開的時候，每隔一段時間到雲端看有沒有新的戳一下、加油、禮物、留言、分享的日記和回覆。
 *
 * - 用自己的登入去讀，讀得到什麼由雲端的權限（RLS）決定，跟打開 Goal 看到的一樣。
 * - marker 是「看到哪裡了」（雲端的時間）：跳過通知或在 App 裡看到（網頁呼叫 inboxSeen）就往後移，不會重複通知。
 * - 半夜 0 點到 8 點不檢查，早上一次說完。日記和回覆只說有，不顯示內容。
 */
final class Inbox {
    private static final String PREFS = "goal_inbox";
    static final long EVERY_MS = 20 * 60_000L, IDLE_MS = 6 * 3600_000L;   // 沒有隊友時 6 小時看一次就好
    static final int QUIET_END = 8;
    private static final int MAX_LINES = 6;
    /** App 正開在畫面上：網頁自己會顯示，不用通知。 */
    static volatile boolean appVisible = false;

    private Inbox() {}

    private static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static boolean on(Context c) {
        JSONObject so = GuardState.config(c).optJSONObject("social");
        return (so == null || so.optBoolean("on", true)) && GuardState.canNotify(c) && GoalStore.getSession(c) != null;
    }

    /** 下一次檢查的時間；0 = 不用排。重複呼叫不會一直往後延。 */
    static synchronized long nextAt(Context c, long now) {
        SharedPreferences p = prefs(c);
        if (!on(c)) { p.edit().remove("next").apply(); return 0; }
        long every = p.getBoolean("alone", false) ? IDLE_MS : EVERY_MS, next = p.getLong("next", 0), latest = afterQuiet(now + every);
        if (next > now && next <= latest) return next;
        next = latest;
        p.edit().putLong("next", next).apply();
        return next;
    }

    private static int hour(long ms) {
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(ms);
        return cal.get(Calendar.HOUR_OF_DAY);
    }

    private static long afterQuiet(long ms) {
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(ms);
        if (cal.get(Calendar.HOUR_OF_DAY) >= QUIET_END) return ms;
        cal.set(Calendar.HOUR_OF_DAY, QUIET_END); cal.set(Calendar.MINUTE, 0); cal.set(Calendar.SECOND, 0); cal.set(Calendar.MILLISECOND, 0);
        return cal.getTimeInMillis();
    }

    /** 雲端時間都是 UTC、同一種寫法，直接比字串就知道先後（微秒不會不見）。 */
    private static boolean timeOk(String s) {
        return s != null && s.matches("\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d{1,6})?\\+00:00");
    }

    private static String utcNow() {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date()) + "+00:00";
    }

    private static synchronized void advance(Context c, String uid, String at) {
        String k = "at_" + uid, old = prefs(c).getString(k, "");
        if (timeOk(at) && at.compareTo(old) > 0) prefs(c).edit().putString(k, at).apply();
    }

    /** 網頁已經顯示到這個時間的東西了。 */
    static void seen(Context c, String at) {
        JSONObject s = GoalStore.getSession(c);
        if (s != null) advance(c, uid(s), at);
        clear(c);
    }

    /** 打開 App：把還留著的通知收掉。 */
    static void clear(Context c) {
        prefs(c).edit().remove("lines").apply();
        NotificationManager n = GuardState.nm(c);
        if (n != null) n.cancel(GuardState.N_PARTY);
    }

    private static String uid(JSONObject s) {
        String u = s.optString("uid");
        if (!u.isEmpty()) return u;
        try {
            String[] p = s.optString("access_token").split("\\.");
            return new JSONObject(new String(Base64.decode(p[1], Base64.URL_SAFE | Base64.NO_PADDING), StandardCharsets.UTF_8)).optString("sub");
        } catch (Exception e) { return ""; }
    }

    /** 讀一張表；還沒建立的表（沒執行 SQL）當作沒有資料，其他錯誤丟出去、下次再試。 */
    private static JSONArray rows(Context c, String path) throws Exception {
        GoalStore.Http r = GoalStore.http("GET", GoalStore.SB_URL + "/rest/v1/" + path, GoalStore.refresh(c, false).getString("access_token"), null, null);
        if (r.code == 401) r = GoalStore.http("GET", GoalStore.SB_URL + "/rest/v1/" + path, GoalStore.refresh(c, true).getString("access_token"), null, null);
        if (r.code == 400 || r.code == 404) return new JSONArray();
        if (r.code / 100 != 2) throw new IOException("inbox " + r.code);
        return new JSONArray(r.body);
    }

    /** 鬧鐘叫醒時執行（在背景執行緒）。 */
    static void check(Context c) {
        prefs(c).edit().remove("next").apply();
        if (appVisible || !on(c) || hour(System.currentTimeMillis()) < QUIET_END) return;
        try {
            JSONObject s = GoalStore.refresh(c, false);
            String me = uid(s);
            if (me.isEmpty()) return;
            Map<String, String> names = new HashMap<>();
            JSONArray ms = rows(c, "goal_party_members?select=user_id,display_name");
            for (int i = 0; i < ms.length(); i++) {
                JSONObject m = ms.optJSONObject(i);
                if (m != null && !me.equals(m.optString("user_id"))) names.put(m.optString("user_id"), clean(m.optString("display_name"), 20));
            }
            prefs(c).edit().putBoolean("alone", names.isEmpty()).apply();
            if (names.isEmpty()) return;
            String from = prefs(c).getString("at_" + me, "");
            if (from.isEmpty()) { advance(c, me, utcNow()); return; }   // 第一次：以前的不補通知

            String q = "&created_at=gt." + URLEncoder.encode(from, "UTF-8") + "&order=created_at.asc&limit=30", mine = "&to_user=eq." + me + q;
            JSONArray[] got = {
                    rows(c, "goal_nudges?select=from_user,created_at" + mine),
                    rows(c, "goal_cheers?select=from_user,created_at" + mine),
                    rows(c, "goal_gifts?select=from_user,created_at" + mine),
                    rows(c, "goal_party_messages?select=from_user,body,created_at&from_user=neq." + me + q),
                    rows(c, "goal_exchange?select=author,created_at&author=neq." + me + q),
                    rows(c, "goal_exchange_replies?select=author,created_at&author=neq." + me + q) };
            if (appVisible) return;   // 讀到一半打開了 App
            boolean active = GoalStore.currentSummary(c).optBoolean("active", false);
            List<String> lines = new ArrayList<>();
            boolean diaryOnly = true;
            String last = from;
            String[] text = { "戳了你一下：做一件小事就好", "幫你加油 📣", "送了你一份禮物 🎁", null, "分享了 %d 篇日記給你 💌", "回覆了日記 💬" };
            for (int t = 0; t < got.length; t++) {
                Map<String, Integer> who = new LinkedHashMap<>();
                for (int i = 0; i < got[t].length(); i++) {
                    JSONObject r = got[t].optJSONObject(i);
                    if (r == null) continue;
                    String at = r.optString("created_at"), u = r.optString(t < 4 ? "from_user" : "author"), name = names.get(u);
                    if (timeOk(at) && at.compareTo(last) > 0) last = at;
                    if (name == null || (t == 0 && active)) continue;   // 已經離開的人；今天已經有紀錄就不用再戳
                    if (t == 3) lines.add(name + "：" + clean(r.optString("body"), 80));
                    else who.put(name, who.containsKey(name) ? who.get(name) + 1 : 1);
                    if (t < 4) diaryOnly = false;
                }
                for (Map.Entry<String, Integer> e : who.entrySet()) lines.add(e.getKey() + " " + String.format(Locale.US, text[t], e.getValue()));
            }
            if (!lines.isEmpty()) notify(c, lines, diaryOnly);
            advance(c, me, last);
        } catch (Exception ignored) {
            // 沒網路或雲端忙線：marker 沒動，下次再看
        }
    }

    /** 別台裝置（例如電腦）最近一次紀錄是幾天前；0 = 今天，-1 = 不知道（沒登入、沒網路、沒有紀錄）。 */
    static int cloudAway(Context c) {
        try {
            if (GoalStore.getSession(c) == null) return -1;
            JSONObject r = rows(c, "goal_events?select=ts&deleted=eq.false&order=ts.desc&limit=1").optJSONObject(0);
            if (r == null) return -1;
            SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US);
            f.setTimeZone(TimeZone.getTimeZone("UTC"));
            Date d = f.parse(r.optString("ts").substring(0, 19));
            return d == null ? -1 : GoalStore.daysSince(c, d.getTime());
        } catch (Exception e) { return -1; }
    }

    private static String clean(String s, int max) {
        s = s.replaceAll("\\s+", " ").trim();
        return s.codePointCount(0, s.length()) > max ? s.substring(0, s.offsetByCodePoints(0, max)) + "…" : s;
    }

    /** 上一則還沒看就合併成一則，不會疊一整排。 */
    private static void notify(Context c, List<String> fresh, boolean diaryOnly) {
        NotificationManager n = GuardState.nm(c);
        if (n == null) return;
        List<String> all = new ArrayList<>();
        boolean waiting = false;
        for (StatusBarNotification b : n.getActiveNotifications()) if (b.getId() == GuardState.N_PARTY) waiting = true;
        if (waiting) try {
            JSONArray old = new JSONArray(prefs(c).getString("lines", "[]"));
            for (int i = 0; i < old.length(); i++) all.add(old.optString(i));
            diaryOnly = diaryOnly && prefs(c).getBoolean("diary", false);
        } catch (JSONException ignored) { }
        all.addAll(fresh);
        while (all.size() > 30) all.remove(0);
        prefs(c).edit().putString("lines", new JSONArray(all).toString()).putBoolean("diary", diaryOnly).apply();

        String title = all.size() == 1 ? "Goal" : "有 " + all.size() + " 則新消息", newest = all.get(all.size() - 1);
        Notification.Builder b = GuardState.builder(c, GuardState.CH_PARTY).setContentTitle(title).setContentText(newest)
                .setContentIntent(GuardState.openApp(c, diaryOnly ? "exchange" : "party"))
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setPublicVersion(GuardState.builder(c, GuardState.CH_PARTY).setContentTitle("Goal").setContentText("有人找你").build());
        if (all.size() == 1) b.setStyle(new Notification.BigTextStyle().bigText(newest));
        else {
            Notification.InboxStyle st = new Notification.InboxStyle();
            for (String l : all.subList(Math.max(0, all.size() - MAX_LINES), all.size())) st.addLine(l);
            b.setStyle(st);
        }
        n.notify(GuardState.N_PARTY, b.build());
    }
}
