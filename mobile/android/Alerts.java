package com.dulandrew.taskify;

import android.app.*;
import android.content.*;
import android.os.Build;
import org.json.*;
import java.util.HashSet;
import java.util.Set;

public final class Alerts extends BroadcastReceiver {
    static final int FLAGS=PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT;
    static final String FIRE="com.dulandrew.taskify.FIRE";
    static SharedPreferences prefs(Context c){return c.getSharedPreferences("alerts",0);}
    static boolean enabled(Context c){return prefs(c).getBoolean("enabled",false);}
    static boolean exact(Context c){return Build.VERSION.SDK_INT<31||c.getSystemService(AlarmManager.class).canScheduleExactAlarms();}
    static PendingIntent home(Context c){return PendingIntent.getActivity(c,0,new Intent(c,Home.class),FLAGS);}
    static PendingIntent fire(Context c,int index,long at,boolean ring,long generation) {
        Intent i=new Intent(c,Alerts.class).setAction(FIRE).putExtra("generation",generation).putExtra("index",index).putExtra("at",at).putExtra("ring",ring);
        return PendingIntent.getBroadcast(c,index,i,FLAGS);
    }
    static void restore(Context c){
        if(!enabled(c))return;
        try{save(c,new JSONArray(prefs(c).getString("list","[]")),true);}catch(JSONException ignored){}
    }
    static void save(Context c,JSONArray list,boolean on) {
        AlarmManager alarms=c.getSystemService(AlarmManager.class);
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        SharedPreferences store=prefs(c);
        int old=store.getInt("count",0);
        long generation=store.getLong("generation",0)+1;
        for(int n=0;n<old;n++){
            PendingIntent previous=fire(c,n,0,false,0);
            alarms.cancel(previous);
            previous.cancel();
        }
        SharedPreferences.Editor editor=store.edit().putLong("generation",generation);
        if(!on)editor.remove("delivered");
        editor.putBoolean("enabled",on).putInt("count",list.length()).putString("list",list.toString()).apply();
        if(!on) {
            c.stopService(new Intent(c,Ring.class));
            nm.cancelAll();
            return;
        }
        nm.createNotificationChannel(new NotificationChannel("reminders","Reminders",NotificationManager.IMPORTANCE_HIGH));
        NotificationChannel wake=new NotificationChannel("wake","Alarm controls",NotificationManager.IMPORTANCE_HIGH);
        wake.setSound(null,null);
        nm.createNotificationChannel(wake);
        for(int n=0;n<list.length();n++){
            JSONObject row=list.optJSONObject(n);
            if(row==null)continue;
            long at=row.optLong("at");
            if(at<=System.currentTimeMillis())continue;
            boolean ring=exact(c)&&"Alarm".equals(row.optString("kind"));
            PendingIntent run=fire(c,n,at,ring,generation);
            try {
                if(ring)alarms.setAlarmClock(new AlarmManager.AlarmClockInfo(at,home(c)),run);
                else if(exact(c))alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,run);
                else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,run);
            } catch(SecurityException denied){alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,fire(c,n,at,false,generation));}
        }
    }
    @Override public void onReceive(Context c,Intent i){
        if(!FIRE.equals(i.getAction())){restore(c);return;}
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        if(!enabled(c)||!nm.areNotificationsEnabled())return;
        try {
            int n=i.getIntExtra("index",-1);
            SharedPreferences store=prefs(c);
            if(store.getLong("generation",0)!=i.getLongExtra("generation",-1))return;
            JSONObject item=new JSONArray(store.getString("list","[]")).getJSONObject(n);
            if(item.getLong("at")!=i.getLongExtra("at",-1))return;
            String title=item.getString("title");
            long at=item.getLong("at");
            String key=at+"/"+item.getString("id");
            Set<String> delivered=new HashSet<>(store.getStringSet("delivered",new HashSet<String>()));
            if(!delivered.add(key))return;
            long cutoff=System.currentTimeMillis()-86400000L;
            delivered.removeIf(entry->Long.parseLong(entry.substring(0,entry.indexOf('/')))<cutoff);
            store.edit().putStringSet("delivered",delivered).apply();
            if(i.getBooleanExtra("ring",false)&&exact(c)){
                try{c.startForegroundService(new Intent(c,Ring.class).putExtra("title",title));return;}
                catch(RuntimeException ignored){}
            }
            nm.notify(100+n,new Notification.Builder(c,"reminders").setSmallIcon(c.getApplicationInfo().icon)
                .setContentTitle("Taskify").setContentText(title).setVisibility(Notification.VISIBILITY_PRIVATE)
                .setAutoCancel(true).setContentIntent(home(c)).build());
        }catch(JSONException ignored){}
    }
}
