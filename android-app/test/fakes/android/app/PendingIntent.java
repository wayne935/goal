package android.app;

import android.content.Context;
import android.content.Intent;

/** 測試用：真的 PendingIntent 用到 android.jar 沒有的類別，Mockito 換不掉。只記最後一次打開 App 的代號。 */
public class PendingIntent {
    public static int lastActivity;
    public static PendingIntent getActivity(Context c, int code, Intent i, int flags) { lastActivity = code; return null; }
    public static PendingIntent getBroadcast(Context c, int code, Intent i, int flags) { return null; }
}
