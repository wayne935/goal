package android.service.notification;

/** 測試用：通知欄裡的一則通知，只記編號。 */
public class StatusBarNotification {
    private final int id;
    public StatusBarNotification(int id) { this.id = id; }
    public int getId() { return id; }
}
