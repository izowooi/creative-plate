package dev.blindarchive;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.graphics.Path;
import android.graphics.Rect;
import android.app.KeyguardManager;
import android.os.Handler;
import android.os.Looper;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.content.SharedPreferences;
import java.util.*;
import java.util.regex.*;
import org.json.JSONObject;

/** Bounded, opt-in UI collector. It only operates while Blind is foreground and unlocked. */
public final class NewsCaptureService extends AccessibilityService {
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final Set<String> visited=new HashSet<>();
    private String stage="idle", title="", body="", channel="";
    private long nextScan=0,deadline=0;
    private int pages=0,items=0,retries=0;
    private SharedPreferences prefs(){return getSharedPreferences("settings",0);}
    private void status(String s){prefs().edit().putString("news_status",s).apply();}
    @Override protected void onServiceConnected(){status("새소식 접근 서비스 연결됨");handler.post(tick);}
    @Override public void onAccessibilityEvent(AccessibilityEvent e){}
    @Override public void onInterrupt(){status("접근성 인터럽트: 다음 화면에서 재확인");}
    @Override public void onDestroy(){handler.removeCallbacksAndMessages(null);super.onDestroy();}
    private final Runnable tick=new Runnable(){public void run(){try{step();}catch(Exception e){status("수집 오류: "+e.getClass().getSimpleName());finish();}handler.postDelayed(this,1800);}};
    private List<AccessibilityNodeInfo> nodes(AccessibilityNodeInfo root){List<AccessibilityNodeInfo> all=new ArrayList<>();walk(root,all);return all;}
    private void walk(AccessibilityNodeInfo n,List<AccessibilityNodeInfo> out){if(n==null||out.size()>5000)return;out.add(n);for(int i=0;i<n.getChildCount();i++)walk(n.getChild(i),out);}
    private String text(AccessibilityNodeInfo n){return n.getText()==null?"":n.getText().toString();}
    private String desc(AccessibilityNodeInfo n){return n.getContentDescription()==null?"":n.getContentDescription().toString();}
    private boolean click(AccessibilityNodeInfo n){for(int i=0;n!=null&&i<5;i++,n=n.getParent())if(n.isClickable()&&n.performAction(AccessibilityNodeInfo.ACTION_CLICK))return true;return false;}
    private AccessibilityNodeInfo find(List<AccessibilityNodeInfo> ns,String id,String description){for(AccessibilityNodeInfo n:ns)if((!id.isEmpty()&&id.equals(n.getViewIdResourceName()))||(!description.isEmpty()&&description.equals(desc(n))))return n;return null;}
    private void tap(AccessibilityNodeInfo n){Rect r=new Rect();n.getBoundsInScreen(r);Path p=new Path();p.moveTo(r.centerX(),r.centerY());dispatchGesture(new GestureDescription.Builder().addStroke(new GestureDescription.StrokeDescription(p,0,70)).build(),null,null);}
    private void swipe(AccessibilityNodeInfo root,boolean forward){Rect r=new Rect();root.getBoundsInScreen(r);float x=r.centerX(),top=r.top+r.height()*.25f,bottom=r.top+r.height()*.78f;Path p=new Path();p.moveTo(x,forward?bottom:top);p.lineTo(x,forward?top:bottom);dispatchGesture(new GestureDescription.Builder().addStroke(new GestureDescription.StrokeDescription(p,0,450)).build(),null,null);}
    private void finish(){stage="idle";nextScan=System.currentTimeMillis()+15*60*1000;status("새소식 순회 완료: "+items+"개 확인 / 다음 순회 약 15분 뒤 (블라인드 화면이 열려 있을 때)");}
    private void step() throws Exception {
        if(!prefs().getBoolean("news_enabled",false)){stage="idle";return;}
        KeyguardManager km=(KeyguardManager)getSystemService(KEYGUARD_SERVICE);
        if(km.isKeyguardLocked()){status("화면 잠금 중: 새소식 화면 수집 대기");stage="idle";return;}
        AccessibilityNodeInfo root=getRootInActiveWindow();if(root==null){status("화면 노드 대기 중");return;}
        String pkg=String.valueOf(root.getPackageName());
        if(!pkg.equals("com.teamblind.blind")&&!pkg.equals("android")){if(!stage.equals("idle")){stage="idle";status("다른 앱 사용 중: 순회 중단");}return;}
        List<AccessibilityNodeInfo> ns=nodes(root);
        prefs().edit().putString("news_debug",stage+" / "+pkg+" / nodes="+ns.size()).apply();
        if(!stage.equals("article")){
            for(AccessibilityNodeInfo n:ns)if(text(n).contains("존재하지 않는 글")){for(AccessibilityNodeInfo b:ns)if(text(b).equals("확인")){click(b);return;}}
        }
        if(stage.equals("idle")){
            if(!pkg.equals("com.teamblind.blind")||System.currentTimeMillis()<nextScan)return;
            stage="navigate";deadline=System.currentTimeMillis()+8*60*1000;pages=0;items=0;retries=0;visited.clear();
        }
        if(System.currentTimeMillis()>deadline){finish();return;}
        if(stage.equals("navigate")){
            AccessibilityNodeInfo tab=find(ns,"","알림 탭");
            if(tab!=null){tap(tab);stage="top";retries=0;return;}
            AccessibilityNodeInfo back=find(ns,"com.teamblind.blind:id/back_button_layout","");
            if(back!=null&&retries++<5){click(back);return;}
            if(retries++>8)finish();return;
        }
        if(stage.equals("top")){
            AccessibilityNodeInfo news=find(ns,"","새 소식(버튼)");
            if(news!=null&&retries==0){tap(news);retries++;return;}
            // Reset to the top through the list's accessibility scroll action.
            swipe(root,false);
            if(++retries>=4){stage="list";retries=0;}return;
        }
        if(stage.equals("list")){
            if(items>=30||pages>=8){finish();return;}
            for(AccessibilityNodeInfo n:ns){
                if(!text(n).contains("직장인 핫게"))continue;
                AccessibilityNodeInfo row=n.getParent();if(row==null)continue;
                List<AccessibilityNodeInfo> children=nodes(row);
                String candidate="";
                for(AccessibilityNodeInfo child:children){String t=text(child).trim();if(t.length()>candidate.length()&&!t.contains("직장인 핫게"))candidate=t;}
                if(candidate.length()<5||visited.contains(candidate))continue;
                title=candidate;body="";channel="";visited.add(title);items++;
                if(click(row)){stage="article";retries=0;status("새소식 열람 중: "+items+"번째 글");return;}
            }
            pages++;swipe(root,true);return;
        }
        if(stage.equals("article")){
            boolean unavailable=false;
            for(AccessibilityNodeInfo n:ns)if(text(n).contains("존재하지 않는 글"))unavailable=true;
            if(unavailable){
                for(AccessibilityNodeInfo n:ns)if(text(n).equals("확인")){click(n);break;}
                JSONObject o=new JSONObject();o.put("event_key","news-unavailable-"+title.hashCode());o.put("title",title);o.put("body","새소식에서 열었으나 블라인드 앱이 존재하지 않는 글이라고 응답했습니다. 기존 보관본은 유지됩니다.");
                try(Queue q=new Queue(this)){q.add(o);}
                new Thread(()->{try(Queue q=new Queue(this)){if(!q.upload(this))Queue.schedule(this);}},"news-status").start();
                stage="return";retries=0;return;
            }
            AccessibilityNodeInfo share=find(ns,"com.teamblind.blind:id/toolbar_share_button_layout","");
            if(share==null){if(++retries>6){performGlobalAction(GLOBAL_ACTION_BACK);stage="list";}return;}
            for(AccessibilityNodeInfo n:ns){String t=text(n);if(t.length()>body.length()&&t.length()>100&&n.getViewIdResourceName()==null)body=t;
                if(Arrays.asList("블라블라","썸·연애","결혼생활").contains(t))channel=t;}
            click(share);stage="share";retries=0;return;
        }
        if(stage.equals("share")){
            // Inspect only the text preview in Android's share sheet, never recipient rows.
            for(AccessibilityNodeInfo n:ns){if(!"android:id/text1".equals(n.getViewIdResourceName()))continue;
                String t=text(n);Matcher m=Pattern.compile("https://www\\.teamblind\\.com/kr/(?:s/[A-Za-z0-9]+|post/[^\\s<>\\\"]+)").matcher(t);
                if(!m.find())continue;
                String url=m.group();JSONObject o=new JSONObject();o.put("event_key","news-"+url+":"+body.hashCode());o.put("title",title);o.put("body","새소식 화면에서 확보한 글");o.put("url",url);
                if(body.length()>=100){JSONObject capture=new JSONObject();capture.put("title",title);capture.put("body",body);capture.put("channel",channel);capture.put("source","android_accessibility");o.put("capture",capture);}
                try(Queue q=new Queue(this)){q.add(o);}
                prefs().edit().putLong("news_last_capture",System.currentTimeMillis()).apply();
                new Thread(()->{try(Queue q=new Queue(this)){if(!q.upload(this))Queue.schedule(this);}},"news-upload").start();
                performGlobalAction(GLOBAL_ACTION_BACK);stage="return";return;
            }
            if(++retries>5){performGlobalAction(GLOBAL_ACTION_BACK);stage="return";}return;
        }
        if(stage.equals("return")){
            AccessibilityNodeInfo back=find(ns,"com.teamblind.blind:id/back_button_layout","");
            if(back!=null){click(back);stage="list";return;}
            if(find(ns,"","알림 탭")!=null){stage="list";return;}
            if(++retries>8)finish();
        }
    }
}
