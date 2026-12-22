package com.dulandrew.taskify;

import android.app.*;
import android.os.*;
import android.content.Intent;
import android.media.*;
import android.net.Uri;

public final class Ring extends Service {
    private MediaPlayer sound;
    private final Handler timer=new Handler(Looper.getMainLooper());
    @Override public IBinder onBind(Intent intent){return null;}
    @Override public int onStartCommand(Intent intent,int flags,int id){
        if(intent==null || "stop".equals(intent.getAction())){stopSelf();return START_NOT_STICKY;}
        PendingIntent stop=PendingIntent.getService(this,1,new Intent(this,Ring.class).setAction("stop"),Alerts.FLAGS);
        Notification controls=new Notification.Builder(this,"wake").setSmallIcon(getApplicationInfo().icon)
            .setContentTitle("Taskify alarm").setContentText(intent.getStringExtra("title"))
            .setVisibility(Notification.VISIBILITY_PRIVATE).setCategory(Notification.CATEGORY_ALARM)
            .setOngoing(true).setContentIntent(Alerts.home(this)).setDeleteIntent(stop)
            .addAction(new Notification.Action.Builder(null,"Stop alarm",stop).build()).build();
        startForeground(9,controls);
        timer.removeCallbacksAndMessages(null);
        timer.postDelayed(()->stopSelf(),300000);
        if(sound==null)try{
            Uri uri=RingtoneManager.getActualDefaultRingtoneUri(this,RingtoneManager.TYPE_ALARM);
            if(uri==null)uri=RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            sound=new MediaPlayer();
            sound.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
            sound.setDataSource(this,uri);
            sound.setLooping(true);
            sound.setOnPreparedListener(MediaPlayer::start);
            sound.prepareAsync();
        }catch(Exception e){stopSelf();}
        return START_NOT_STICKY;
    }
    @Override public void onDestroy(){
        timer.removeCallbacksAndMessages(null);
        if(sound!=null)sound.release();
        super.onDestroy();
    }
}
