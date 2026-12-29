package com.wayne.goal;

import android.app.*;
import android.content.*;
import android.service.notification.StatusBarNotification;
import com.sun.net.httpserver.HttpServer;
import org.json.*;
import org.mockito.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** 「有人找你」和「好幾天沒打開」的通知邏輯：假的 Android（Mockito）加本機的假雲端。用法：bash android-app/test/run-inbox-test.sh */
public class InboxTest {
    static final String A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
    static int pass = 0, fail = 0, status = 200;
    static final Map<String, List<JSONObject>> db = new HashMap<>();
    static final List<String> asked = new ArrayList<>();
    static final Map<String, Map<String, Object>> store = new HashMap<>();
    static final Map<Integer, String> shade = new LinkedHashMap<>();   // 通知欄：id → 內容
    static final Map<Object, StringBuilder> text = new IdentityHashMap<>();
    static String opened() { int c = PendingIntent.lastActivity; return c == "party".hashCode() ? "party" : c == "exchange".hashCode() ? "exchange" : ""; }

    static void ok(String n, boolean c, Object info) { if (c) pass++; else fail++; System.out.println((c ? "ok   " : "FAIL ") + n + (c ? "" : "  " + info)); }

    static SharedPreferences sp(String name) {
        Map<String, Object> m = store.computeIfAbsent(name, k -> new HashMap<>());
        SharedPreferences.Editor e = mock(SharedPreferences.Editor.class, inv -> {
            String f = inv.getMethod().getName();
            if (f.startsWith("put")) m.put(inv.getArgument(0), inv.getArgument(1)); else if (f.equals("remove")) m.remove((String) inv.getArgument(0));
            return f.equals("apply") ? null : f.equals("commit") ? true : inv.getMock();
        });
        return mock(SharedPreferences.class, inv -> inv.getMethod().getName().equals("edit") ? e : m.getOrDefault((String) inv.getArgument(0), inv.getArgument(1)));
    }

    /** 把時區調成「現在是當地 h 點」。 */
    static void hour(int h) {
        int utc = Calendar.getInstance(TimeZone.getTimeZone("UTC")).get(Calendar.HOUR_OF_DAY), off = ((h - utc) % 24 + 24) % 24;
        TimeZone.setDefault(new SimpleTimeZone((off > 12 ? off - 24 : off) * 3600_000, "T"));
    }
    static String utc(long agoMs) { SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US); f.setTimeZone(TimeZone.getTimeZone("UTC")); return f.format(new Date(System.currentTimeMillis() - agoMs)) + ".123456+00:00"; }
    static void add(String table, String from, String to, long ago, String... kv) {
        JSONObject o = new JSONObject().put("from_user", from).put("author", from).put("to_user", to).put("created_at", utc(ago)).put("ts", utc(ago));
        for (int i = 0; i < kv.length; i += 2) o.put(kv[i], kv[i + 1]);
        db.computeIfAbsent(table, k -> new ArrayList<>()).add(o);
    }
    static void summary(Context c, int daysAgo, boolean active) {
        long ms = System.currentTimeMillis() - daysAgo * 86400_000L - 4 * 3600_000L;
        GoalStore.setSummary(c, new JSONObject().put("day", new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(ms))).put("dayStartHour", 4).put("active", active).put("streak", active ? 5 : 0));
    }

    public static void main(String[] x) {
        try { start(x); } catch (Throwable t) { t.printStackTrace(); System.exit(1); }
    }
    static void start(String[] x) throws Exception {
        HttpServer srv = HttpServer.create(new InetSocketAddress("127.0.0.1", Integer.parseInt(x[0])), 0);
        srv.createContext("/", h -> {
            String t = h.getRequestURI().getPath().replaceAll(".*/", ""), q = URLDecoder.decode(h.getRequestURI().getRawQuery().replace("+", "%2B"), "UTF-8"); asked.add(t);
            String gt = q.matches(".*created_at=gt\\..*") ? q.replaceAll(".*created_at=gt\\.([^&]*).*", "$1") : "", to = q.contains("to_user=eq.") ? q.replaceAll(".*to_user=eq\\.([^&]*).*", "$1") : "", not = q.contains("=neq.") ? q.replaceAll(".*=neq\\.([^&]*).*", "$1") : "";
            JSONArray out = new JSONArray(); int code = status;
            if (!db.containsKey(t)) code = status == 200 ? 404 : status;   // 沒執行 SQL 的表
            else for (JSONObject o : db.get(t)) if ((gt.isEmpty() || o.getString("created_at").compareTo(gt) > 0) && (to.isEmpty() || to.equals(o.optString("to_user"))) && (not.isEmpty() || !not.equals(o.optString("from_user")))) out.put(o);
            byte[] b = out.toString().getBytes(StandardCharsets.UTF_8); h.sendResponseHeaders(code, b.length); h.getResponseBody().write(b); h.close();
        });
        srv.start();
        Context c = mock(Context.class); NotificationManager nm = mock(NotificationManager.class); AlarmManager am = mock(AlarmManager.class);
        when(c.getApplicationContext()).thenReturn(c); when(c.getSystemService(Context.NOTIFICATION_SERVICE)).thenReturn(nm); when(c.getSystemService(Context.ALARM_SERVICE)).thenReturn(am);
        when(c.getSharedPreferences(anyString(), anyInt())).thenAnswer(i -> sp(i.getArgument(0)));
        doAnswer(i -> { shade.put(i.getArgument(0), text.get(i.getArgument(1)).toString()); return null; }).when(nm).notify(anyInt(), any());
        doAnswer(i -> shade.remove((Integer) i.getArgument(0))).when(nm).cancel(anyInt());
        StatusBarNotification bar = new StatusBarNotification(GuardState.N_PARTY);
        when(nm.getActiveNotifications()).thenAnswer(i -> shade.containsKey(GuardState.N_PARTY) ? new StatusBarNotification[]{ bar } : new StatusBarNotification[0]);
        Recorder self = new Recorder();
        try (MockedConstruction<Notification.Builder> a = mockConstruction(Notification.Builder.class, withSettings().defaultAnswer(self)); MockedConstruction<Notification.InboxStyle> b = mockConstruction(Notification.InboxStyle.class, withSettings().defaultAnswer(self));
             MockedConstruction<Notification.BigTextStyle> d = mockConstruction(Notification.BigTextStyle.class, withSettings().defaultAnswer(self))) {
            run(c);
        } catch (Throwable t) { t.printStackTrace(); fail++; }
        srv.stop(0); System.out.println(pass + " 項通過，" + fail + " 項失敗"); System.exit(fail == 0 ? 0 : 1);
    }

    /** 建構器：回傳自己，記下標題和內容。 */
    static class Recorder implements org.mockito.stubbing.Answer<Object> {
        @Override public Object answer(org.mockito.invocation.InvocationOnMock i) {
            StringBuilder s = text.computeIfAbsent(i.getMock(), k -> new StringBuilder()); String f = i.getMethod().getName();
            if (f.equals("setContentTitle")) s.append("[").append((Object) i.getArgument(0)).append("] "); if (f.equals("setContentText") || f.equals("addLine")) s.append((Object) i.getArgument(0)).append(" / ");
            if (f.equals("setStyle") && text.containsKey(i.getArgument(0))) s.append(text.get(i.getArgument(0)));
            if (f.equals("build")) { Notification n = mock(Notification.class); text.put(n, s); return n; }
            return i.getMethod().getReturnType().isInstance(i.getMock()) ? i.getMock() : null;
        }
    }

    static void run(Context c) throws Exception {
        hour(12); summary(c, 0, false);
        ok("沒登入不排檢查", Inbox.nextAt(c, System.currentTimeMillis()) == 0, "");
        GoalStore.setSession(c, new JSONObject().put("access_token", "t").put("refresh_token", "r").put("expires_at", 4e9).put("uid", A));
        db.put("goal_party_members", new ArrayList<>(List.of(new JSONObject().put("user_id", A).put("display_name", "小威"), new JSONObject().put("user_id", B).put("display_name", "小美"))));
        for (String t : new String[]{ "goal_nudges", "goal_cheers", "goal_party_messages", "goal_exchange", "goal_events" }) db.put(t, new ArrayList<>());   // goal_gifts、回覆：沒建表
        long now = System.currentTimeMillis(), next = Inbox.nextAt(c, now);
        ok("白天 20 分鐘後檢查", next == now + Inbox.EVERY_MS, next - now); ok("一直重新排程也不會往後延", Inbox.nextAt(c, now + 5 * 60_000) == next, ""); ok("時間過了就排下一次", Inbox.nextAt(c, next + 1000) == next + 1000 + Inbox.EVERY_MS, "");
        add("goal_nudges", B, A, 3600_000); Inbox.check(c); ok("第一次：以前的不補通知", shade.isEmpty(), shade);
        store.get("goal_inbox").put("at_" + A, utc(1800_000));
        add("goal_nudges", B, A, 60_000); add("goal_nudges", B, B, 60_000); Inbox.check(c); ok("戳一下會通知，沒建的表不影響", shade.getOrDefault(45, "").contains("小美 戳了你一下") && shade.get(45).startsWith("[Goal]"), shade);
        Inbox.check(c); ok("同一件事不會再跳", !shade.get(45).contains("則新消息"), shade);
        add("goal_party_messages", B, null, 30_000, "body", "晚上\n一起吃飯嗎"); add("goal_party_messages", A, null, 29_000, "body", "我自己說的"); add("goal_exchange", B, null, 20_000, "body", "日記秘密"); add("goal_exchange", B, null, 19_000, "body", "日記秘密"); Inbox.check(c); String s = shade.getOrDefault(45, "");
        ok("還沒看就合併成一則", s.startsWith("[有 3 則新消息]") && s.contains("戳了你一下"), s); ok("留言有內容、自己的不算", s.contains("小美：晚上 一起吃飯嗎") && !s.contains("我自己"), s); ok("日記只說有幾篇，不顯示內容", s.contains("分享了 2 篇日記") && !s.contains("秘密"), s); ok("混在一起時打開隊伍", opened().equals("party"), opened());
        Inbox.clear(c); add("goal_exchange", B, null, 10_000); Inbox.check(c); ok("看過之後只說新的，打開交換日記", shade.get(45).startsWith("[Goal]") && opened().equals("exchange"), shade + opened());
        add("goal_nudges", B, A, 9_000); Inbox.seen(c, utc(8_000)); ok("在 App 裡看到就收掉通知", shade.isEmpty(), shade); Inbox.check(c); ok("而且不會再跳", shade.isEmpty(), shade); Inbox.seen(c, "2099-01-01' or 1=1"); Inbox.seen(c, "2020-01-01T00:00:00+00:00");
        add("goal_nudges", B, A, 7_000); Inbox.appVisible = true; Inbox.check(c); ok("App 開著時不跳", shade.isEmpty(), shade); Inbox.appVisible = false;
        status = 503; Inbox.check(c); ok("雲端忙線不跳", shade.isEmpty(), shade); status = 200; Inbox.check(c); ok("恢復後補跳，沒有漏掉", shade.containsKey(45), shade); Inbox.clear(c);
        summary(c, 0, true); add("goal_nudges", B, A, 6_000); Inbox.check(c); ok("今天已經有紀錄，不再用戳的吵", shade.isEmpty(), shade); summary(c, 0, false);
        add("goal_cheers", "33333333-3333-4333-8333-333333333333", A, 5_000); Inbox.check(c); ok("已經離開的人不通知", shade.isEmpty(), shade);
        hour(3); add("goal_cheers", B, A, 4_000); asked.clear(); Inbox.check(c); ok("半夜不檢查", shade.isEmpty() && asked.isEmpty(), asked); now = System.currentTimeMillis(); next = Inbox.nextAt(c, now); Calendar k = Calendar.getInstance(); k.setTimeInMillis(next); ok("排到早上 8 點，不會往後延", k.get(Calendar.HOUR_OF_DAY) == 8 && next - now < 6 * 3600_000L && Inbox.nextAt(c, now + 3600_000) == next, k.getTime());
        hour(12); Inbox.check(c); ok("早上一次說完", shade.getOrDefault(45, "").contains("幫你加油"), shade); Inbox.clear(c);
        GuardState.setConfig(c, new JSONObject().put("social", new JSONObject().put("on", false))); ok("關掉就不排", Inbox.nextAt(c, now) == 0, ""); add("goal_cheers", B, A, 3_000); Inbox.check(c); ok("關掉就不跳", shade.isEmpty(), shade); GuardState.setConfig(c, new JSONObject());
        db.get("goal_party_members").remove(1); Inbox.check(c); now = System.currentTimeMillis(); ok("沒有隊友：6 小時看一次", Inbox.nextAt(c, now) >= now + Inbox.IDLE_MS, "");

        int[] days = { 0, 1, 2, 3, 4, 5, 6, 7, 8, 14, 20, 30, 31, 60 }; StringBuilder on = new StringBuilder(); Map<Integer, String> say = new HashMap<>();
        for (int d : days) { shade.clear(); summary(c, d, false); GuardState.notifyReminder(c); if (shade.containsKey(43)) { on.append(d).append(","); say.put(d, shade.get(43)); } }
        ok("越久沒來，提醒越少", on.toString().equals("0,1,2,3,5,7,14,30,60,"), on); ok("換說法，不責怪", say.get(3).contains("好久不見") && say.get(14).contains("都幫你留著") && !say.values().toString().contains("漏"), say);
        shade.clear(); add("goal_events", A, null, 0); summary(c, 9, false); GuardState.notifyReminder(c); ok("今天在電腦上記了，手機不說好久不見", shade.isEmpty(), shade);
        db.get("goal_events").clear(); add("goal_events", A, null, 86400_000L); GuardState.notifyReminder(c); ok("昨天在電腦上記了，用平常的說法", shade.getOrDefault(43, "").contains("今天過得怎麼樣"), shade);
    }
}
