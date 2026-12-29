package app.speak90.mobile;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Bundle;
import android.speech.tts.*;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.util.*;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final String ROOT="https://appassets.androidplatform.net/";
    private WebView web;
    private TextToSpeech engine;
    private volatile boolean ready;
    private volatile String languages="[]";
    private PermissionRequest mic;
    private ValueCallback<Uri[]> picker;
    private String backup;
    private boolean foreground;

    public void onCreate(Bundle b){
        super.onCreate(b);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        web=new WebView(this);
        setContentView(web);
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new WebViewClient(){
            public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){ return true; }
            public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
                String url=r.getUrl().toString();
                if(url.startsWith(ROOT)){
                    String name=url.substring(ROOT.length());
                    if(name.matches("(icons/)?[a-zA-Z0-9_-]+[.](html|css|js|json|svg|png)")){
                        String mime=name.endsWith(".js")?"application/javascript":
                            name.endsWith(".css")?"text/css":name.endsWith(".png")?"image/png":
                            name.endsWith(".svg")?"image/svg+xml":name.endsWith(".json")?"application/json":"text/html";
                        try{return new WebResourceResponse(mime,"UTF-8",getAssets().open(name));}
                        catch(IOException ignored){}
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",404,"Not found",null,null);
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            public void onPermissionRequest(PermissionRequest r){
                if(!"https".equals(r.getOrigin().getScheme()) || !"appassets.androidplatform.net".equals(r.getOrigin().getHost()) || mic!=null ||
                   !Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)){
                    r.deny();return;
                }
                if(checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED)
                    r.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                else {mic=r;requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO},1);}
            }
            public void onPermissionRequestCanceled(PermissionRequest r){ if(mic==r)mic=null; }
            public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> cb,FileChooserParams params){
                if(picker!=null)picker.onReceiveValue(null);
                picker=cb;
                try{startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json"),2);}
                catch(Exception e){picker=null;cb.onReceiveValue(null);}
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(),"Speak90Native");
        web.loadUrl(ROOT+"index.html");
        initSpeech();
    }
    private void initSpeech(){
        engine=new TextToSpeech(this,status->runOnUiThread(()->{
            if(isDestroyed())return;
            if(status!=TextToSpeech.SUCCESS){notice("Установите синтезатор речи в настройках Android");return;}
            engine.setOnUtteranceProgressListener(new UtteranceProgressListener(){
                public void onStart(String id){event(id,"start");}
                public void onDone(String id){event(id,"end");}
                public void onError(String id){event(id,"error");}
            });
            ready=true;
            refresh();
        }));
    }
    private void refresh(){
        if(!ready)return;
        List<String> tags=new ArrayList<>();
        for(String tag:new String[]{"zh-CN","ar-SA","en-US","ru-RU"})
            if(engine.isLanguageAvailable(Locale.forLanguageTag(tag))>=0) tags.add(tag);
        languages=new org.json.JSONArray(tags).toString();
        web.evaluateJavascript("window.s90voices && window.s90voices()",null);
    }
    private void event(String id,String kind){
        runOnUiThread(()->{if(!isDestroyed())web.evaluateJavascript("window.s90event && window.s90event("+JSONObject.quote(id)+",'"+kind+"')",null);});
    }
    private void notice(String msg){Toast.makeText(this,msg,Toast.LENGTH_LONG).show();}
    public final class Bridge {
        @JavascriptInterface public String voices(){return languages;}
        @JavascriptInterface public void cancel(){runOnUiThread(()->{if(ready)engine.stop();});}
        @JavascriptInterface public void speak(String id,String text,String tag,double rate){
            runOnUiThread(()->{
                if(!foreground || !ready || text==null || tag==null || !tag.matches("zh-CN|ar-SA|en-US|ru-RU")
                    || engine.setLanguage(Locale.forLanguageTag(tag))<0){event(id,"error");return;}
                engine.setSpeechRate((float)Math.max(.5,Math.min(1.5,rate)));
                if(engine.speak(text,TextToSpeech.QUEUE_FLUSH,null,id)==TextToSpeech.ERROR)event(id,"error");
            });
        }
        @JavascriptInterface public void install(){
            runOnUiThread(()->{
                try{startActivity(new Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA));}
                catch(Exception e){notice("Android → Синтез речи → Установить голосовые данные");}
            });
        }
        @JavascriptInterface public void save(String json){
            runOnUiThread(()->{
                if(backup!=null)return;
                backup=json;
                try{startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/json").putExtra(Intent.EXTRA_TITLE,"Speak90.json"),3);}
                catch(Exception e){backup=null;notice("Нет приложения для сохранения файла");}
            });
        }
    }
    public void onRequestPermissionsResult(int code,String[] p,int[] result){
        if(code==1 && mic!=null){
            if(result.length>0 && result[0]==PackageManager.PERMISSION_GRANTED)mic.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            else mic.deny();
            mic=null;
        }
    }
    protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        Uri uri=result==RESULT_OK && data!=null?data.getData():null;
        if(uri!=null && !"content".equals(uri.getScheme()))uri=null;
        if(code==2 && picker!=null){picker.onReceiveValue(uri==null?null:new Uri[]{uri});picker=null;}
        if(code==3){
            if(uri!=null && backup!=null){
                try(OutputStream stream=getContentResolver().openOutputStream(uri,"wt")){
                    stream.write(backup.getBytes("UTF-8"));notice("Копия сохранена");
                }catch(Exception e){notice("Ошибка сохранения");}
            }
            backup=null;
        }
    }
    protected void onResume(){super.onResume();foreground=true;web.onResume();refresh();}
    protected void onPause(){
        foreground=false;
        web.evaluateJavascript("typeof stopAllSpeech==='function' && stopAllSpeech()",null);
        if(ready)engine.stop();
        web.onPause();super.onPause();
    }
    @Override public void onBackPressed(){
        web.evaluateJavascript("typeof window.s90back==='function' && window.s90back()",value->{
            if(!"true".equals(value))moveTaskToBack(true);
        });
    }
    protected void onDestroy(){
        ready=false;
        if(engine!=null)engine.shutdown();
        web.destroy();super.onDestroy();
    }
}
