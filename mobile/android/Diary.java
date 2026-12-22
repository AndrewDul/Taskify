package com.dulandrew.taskify;

import android.Manifest;
import android.app.Activity;
import android.content.*;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.provider.CalendarContract;
import android.provider.CalendarContract.Calendars;
import android.provider.CalendarContract.Events;
import android.widget.Toast;
import android.app.AlertDialog;
import org.json.*;
import java.util.*;
import java.util.concurrent.*;
import java.time.*;

final class Diary {
    private final Activity host;
    private final SharedPreferences prefs;
    private final ExecutorService queue=Executors.newSingleThreadExecutor();
    private JSONArray pending;
    Diary(Activity activity) {
        host=activity;
        prefs=host.getSharedPreferences("diary",0);
    }
    private void note(String text) {
        host.runOnUiThread(()->Toast.makeText(host,text,Toast.LENGTH_LONG).show());
    }
    private boolean granted() {
        return host.checkSelfPermission(Manifest.permission.READ_CALENDAR)==PackageManager.PERMISSION_GRANTED
            && host.checkSelfPermission(Manifest.permission.WRITE_CALENDAR)==PackageManager.PERMISSION_GRANTED;
    }
    void choose(JSONArray items) {
        pending=items;
        if(!granted()){
            host.requestPermissions(new String[]{Manifest.permission.READ_CALENDAR,Manifest.permission.WRITE_CALENDAR},8);
            return;
        }
        pick();
    }
    void pick() {
        if(!granted()||pending==null){note("No calendar linked. You can still add a single event.");return;}
        List<Long> ids=new ArrayList<>();
        List<String> names=new ArrayList<>();
        try(Cursor c=host.getContentResolver().query(Calendars.CONTENT_URI,
            new String[]{Calendars._ID,Calendars.CALENDAR_DISPLAY_NAME,Calendars.ACCOUNT_NAME},
            Calendars.CALENDAR_ACCESS_LEVEL+">=? AND "+Calendars.VISIBLE+"=1",
            new String[]{String.valueOf(Calendars.CAL_ACCESS_CONTRIBUTOR)},null)){
            if(c!=null)while(c.moveToNext()){
                ids.add(c.getLong(0));
                names.add(c.getString(1)+" · "+c.getString(2));
            }
        }catch(Exception e){note("Calendar provider unavailable.");return;}
        if(ids.isEmpty()){note("No writable calendar on this phone.");return;}
        new AlertDialog.Builder(host).setTitle("Choose a calendar for Taskify")
            .setItems(names.toArray(new String[0]),(dialog,index)->{
                prefs.edit().putLong("calendar",ids.get(index)).apply();
                sync(pending,true);
            }).setNegativeButton("Cancel",null).show();
    }
    void disconnect(){prefs.edit().remove("calendar").apply();note("Calendar updates off. Existing copies stay in Calendar.");}
    void close(){queue.shutdown();}
    void sync(JSONArray rows,boolean show) {
        long calendar=prefs.getLong("calendar",-1);
        if(calendar<0)return;
        if(!granted()){note("Calendar updates paused. Check phone permissions.");return;}
        queue.execute(()->{
            try{
                if(prefs.getLong("calendar",-1)!=calendar)return;
                reconcile(calendar,rows);
                if(show)note("Calendar linked. Edit synced events in Taskify.");
            }catch(Exception e){note("Calendar update failed. Check calendar access.");}
        });
    }
    private static long at(String time){
        return LocalDateTime.parse(time).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
    }
    private void reconcile(long calendar,JSONArray rows) throws Exception {
        ContentResolver store=host.getContentResolver();
        String packageName=host.getPackageName();
        Map<String,Long> existing=new HashMap<>();
        String filter=Events.CALENDAR_ID+"=? AND "+Events.CUSTOM_APP_PACKAGE+"=? AND "+Events.DELETED+"=0";
        String[] args={String.valueOf(calendar),packageName};
        try(Cursor c=store.query(Events.CONTENT_URI,new String[]{Events._ID,Events.CUSTOM_APP_URI},filter,args,null)){
            if(c==null)throw new IllegalStateException();
            while(c.moveToNext()){
                String uri=c.getString(1);
                if(uri!=null&&uri.startsWith("taskify://item/"))existing.put(uri,c.getLong(0));
            }
        }
        ArrayList<ContentProviderOperation> batch=new ArrayList<>();
        SharedPreferences.Editor updates=prefs.edit();
        for(int n=0;n<rows.length();n++){
            JSONObject row=rows.getJSONObject(n);
            String key="taskify://item/"+UUID.fromString(row.getString("id"));
            Long id=existing.remove(key);
            String stamp=Integer.toString(Objects.hash(row.toString(),ZoneId.systemDefault()));
            String record=calendar+key;
            if(id!=null&&stamp.equals(prefs.getString(record,"")))continue;
            ContentValues v=new ContentValues();
            v.put(Events.CALENDAR_ID,calendar);
            v.put(Events.CUSTOM_APP_PACKAGE,packageName);
            v.put(Events.CUSTOM_APP_URI,key);
            v.put(Events.TITLE,row.getString("title"));
            v.put(Events.EVENT_TIMEZONE,ZoneId.systemDefault().getId());
            long start=at(row.getString("start")),end=at(row.getString("stop"));
            v.put(Events.DTSTART,start);
            String recurrence=row.getString("rrule");
            if(recurrence.isEmpty()){
                v.put(Events.DTEND,end);
                v.putNull(Events.RRULE);v.putNull(Events.DURATION);
            }else{
                v.put(Events.RRULE,recurrence.substring(6));
                v.put(Events.DURATION,"PT"+((end-start)/1000)+"S");
                v.putNull(Events.DTEND);
            }
            ContentProviderOperation.Builder op=id==null?ContentProviderOperation.newInsert(Events.CONTENT_URI):
                ContentProviderOperation.newUpdate(ContentUris.withAppendedId(Events.CONTENT_URI,id)).withSelection(filter,args);
            batch.add(op.withValues(v).build());
            updates.putString(record,stamp);
        }
        for(Map.Entry<String,Long> old:existing.entrySet()){
            String record=calendar+old.getKey();
            if(!prefs.contains(record))continue;
            batch.add(ContentProviderOperation.newDelete(ContentUris.withAppendedId(Events.CONTENT_URI,old.getValue()))
                .withSelection(filter,args).build());
            updates.remove(record);
        }
        if(!batch.isEmpty())store.applyBatch(CalendarContract.AUTHORITY,batch);
        updates.apply();
    }
}
