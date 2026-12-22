package id.my.thecosmic;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.webkit.*;
import android.widget.*;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.util.Collections;

public class MainActivity extends Activity {
    private static final String HOME="https://thecosmic.my.id";
    private LinearLayout root;
    private WebView home, site;
    private Button back;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setOnApplyWindowInsetsListener((v,i)->{
            v.setPadding(i.getSystemWindowInsetLeft(), i.getSystemWindowInsetTop(),
                i.getSystemWindowInsetRight(), i.getSystemWindowInsetBottom());
            return i;
        });
        setContentView(root);
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)
            || !WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            TextView error = new TextView(this);
            error.setText("Profil terpisah belum didukung. Perbarui Android System WebView dan Chrome.");
            root.addView(error);
            return;
        }
        back = new Button(this);
        back.setOnClickListener(v->closeSite());
        back.setVisibility(View.GONE);
        root.addView(back);
        home = makeView(null);
        WebViewCompat.addWebMessageListener(home,"CosmicAndroid",Collections.singleton(HOME),
            (v,msg,origin,main,proxy)->{
                if (!main || site!=null) return;
                String id=msg.getData();
                if (id==null || !id.matches("[1-9][0-9]{0,15}")) return;
                site=makeView("orbit_"+id);
                home.setVisibility(View.GONE);
                back.setVisibility(View.VISIBLE);
                back.setText("‹  The Cosmic    ·    claude.ai");
                site.loadUrl("https://claude.ai/");
            });
        home.loadUrl(HOME+"/");
    }
    private WebView makeView(String profile) {
        WebView v = new WebView(this);
        if(profile!=null) WebViewCompat.setProfile(v,profile);
        WebSettings s=v.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        v.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){
                if(!req.isForMainFrame())return false;
                android.net.Uri u=req.getUrl();
                if(!"https".equals(u.getScheme()) || u.getPort()!=-1)return true;
                String host=u.getHost();
                if(profile==null)return !"thecosmic.my.id".equals(host);
                return host==null || !(host.equals("claude.ai") || host.endsWith(".claude.ai")
                    || host.equals("anthropic.com") || host.endsWith(".anthropic.com"));
            }
            @Override public void onPageFinished(WebView view,String url){
                if(view==site)back.setText("‹  The Cosmic    ·    "+android.net.Uri.parse(url).getHost());
            }
        });
        root.addView(v,new LinearLayout.LayoutParams(-1,0,1));
        return v;
    }
    private void closeSite(){
        if(site==null)return;
        root.removeView(site);
        site.destroy();
        site=null;
        back.setVisibility(View.GONE);
        home.setVisibility(View.VISIBLE);
    }
    @Override public void onBackPressed(){
        if(site!=null)closeSite(); else super.onBackPressed();
    }
    @Override protected void onDestroy(){
        closeSite();
        if(home!=null){root.removeView(home);home.destroy();}
        super.onDestroy();
    }
}
