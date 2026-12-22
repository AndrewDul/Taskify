package com.dulandrew.taskify;

import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.*;
import android.provider.*;
import android.webkit.*;
import android.graphics.Color;
import android.view.*;
import android.widget.Toast;
import java.time.*;
import java.util.Scanner;
import org.json.*;

public final class Home extends Activity {
    private WebView web;
    private Diary diary;
    private JSONArray pending;
    private boolean returning;
    private void note(String text) {
        Toast.makeText(this,text,Toast.LENGTH_LONG).show();
    }
    private long millis(String value) {
        return LocalDateTime.parse(value).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
    }
    private void calendar(JSONObject v) throws JSONException {
        Intent add = new Intent(Intent.ACTION_INSERT,CalendarContract.Events.CONTENT_URI);
        add.putExtra(CalendarContract.Events.TITLE,v.getString("title"));
        add.putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME,millis(v.getString("start")));
        add.putExtra(CalendarContract.EXTRA_EVENT_END_TIME,millis(v.getString("stop")));
        if (v.optString("rrule").startsWith("RRULE:"))
            add.putExtra(CalendarContract.Events.RRULE,v.getString("rrule").substring(6));
        startActivity(add);
    }
    private void enable(JSONArray list) {
        if (Build.VERSION.SDK_INT>=33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED) {
            if(pending!=null){pending=list;return;}
            pending=list;
            requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},7);
        } else if (getSystemService(NotificationManager.class).areNotificationsEnabled()) {
            Alerts.save(this,list,true);
            note(Alerts.exact(this)?"Device reminders enabled.":"Alerts may be delayed. Enable alarm permission for ringing alarms.");
        } else note("Notifications are blocked. Reminders stay in Taskify.");
    }
    @Override public void onRequestPermissionsResult(int code,String[] names,int[] grants) {
        super.onRequestPermissionsResult(code,names,grants);
        if(code==8){diary.pick();return;}
        if(code!=7)return;
        if(grants.length>0 && grants[0]==PackageManager.PERMISSION_GRANTED && pending!=null) enable(pending);
        else note("Notifications off. Reminders stay in Taskify.");
        pending=null;
    }
    private void handle(String data) {
        try {
            JSONObject msg=new JSONObject(data);
            switch(msg.getString("action")) {
                case "link": diary.choose(msg.getJSONArray("value")); break;
                case "mirror": diary.sync(msg.getJSONArray("value"),false); break;
                case "unlink": diary.disconnect(); break;
                case "calendar": calendar(msg.getJSONObject("value")); break;
                case "clock":
                    LocalTime time=LocalTime.parse(msg.getString("value"));
                    startActivity(new Intent(AlarmClock.ACTION_SET_ALARM)
                        .putExtra(AlarmClock.EXTRA_HOUR,time.getHour()).putExtra(AlarmClock.EXTRA_MINUTES,time.getMinute())
                        .putExtra(AlarmClock.EXTRA_MESSAGE,"Taskify").putExtra(AlarmClock.EXTRA_SKIP_UI,false));
                    break;
                case "enable": enable(msg.getJSONArray("value")); break;
                case "disable": pending=null; Alerts.save(this,new JSONArray(),false); break;
                case "sync":
                    if(pending!=null)pending=msg.getJSONArray("value");
                    else if(Alerts.enabled(this))Alerts.save(this,msg.getJSONArray("value"),true);
                    break;
                case "alarms":
                    if(!Alerts.exact(this) && Build.VERSION.SDK_INT>=31) {
                        returning=true;
                        startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:"+getPackageName())));
                    } else note("Exact alarms allowed. Enable alerts as well.");
                    break;
            }
        } catch(ActivityNotFoundException e) {note("No compatible app found on this phone.");}
          catch(Exception e) {note("Taskify could not complete this action. Please check your settings.");}
    }
    public final class Bridge {
        @JavascriptInterface public void send(final String message) {
            if(message!=null && message.length()<2000000)runOnUiThread(()->handle(message));
        }
    }
    @Override protected void onResume() {
        super.onResume();
        if(returning) {
            returning=false;
            Alerts.restore(this);
            note(Alerts.exact(this)?"Alarm permission granted. Enable alerts too.":"No ringing alarms. Enabled notifications may be delayed.");
        }
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        diary=new Diary(this);
        web=new WebView(this);
        web.setBackgroundColor(Color.rgb(12,12,14));
        setContentView(web);
        web.setOnApplyWindowInsetsListener((view,insets)->{
            view.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
            return insets;
        });
        WebSettings cfg=web.getSettings();
        cfg.setJavaScriptEnabled(true);
        cfg.setDomStorageEnabled(true);
        cfg.setAllowFileAccess(false);
        cfg.setAllowContentAccess(false);
        cfg.setBlockNetworkLoads(true);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest request){return true;}
        });
        web.addJavascriptInterface(new Bridge(),"TaskifyBridge");
        try(Scanner sc=new Scanner(getAssets().open("index.html"),"UTF-8")) {
            web.loadDataWithBaseURL("https://taskify.invalid/",sc.useDelimiter("\\A").next(),"text/html","UTF-8",null);
        } catch(Exception e) {note("Cannot open the local planner.");}
    }
    @Override protected void onDestroy() {
        web.removeJavascriptInterface("TaskifyBridge");
        diary.close();
        web.destroy();
        super.onDestroy();
    }
}
