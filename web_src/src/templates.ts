import { SourceLang, TemplateKey } from './types';

export const TEMPLATES: Record<TemplateKey, string> = {
  bridge: `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <style>
    * { box-sizing:border-box; font-family:system-ui,sans-serif; }
    body { margin:0; padding:16px; background:#090d16; color:#f8fafc; }
    .hero { background:linear-gradient(135deg,#6366f1,#8b5cf6); padding:18px; border-radius:18px; margin-bottom:12px; }
    .card { background:#111827; border:1px solid rgba(148,163,184,.2); border-radius:16px; padding:14px; margin-bottom:12px; }
    input { width:100%; padding:10px; border-radius:10px; border:1px solid #334155; background:#0f172a; color:#fff; margin:8px 0; }
    button { width:100%; padding:10px; border:none; border-radius:10px; background:#6366f1; color:#fff; font-weight:700; margin-top:6px; cursor:pointer; }
    pre { background:#020617; padding:10px; border-radius:10px; font-size:11px; overflow:auto; color:#34d399; direction:ltr; }
  </style>
</head>
<body>
  <div class="hero">
    <h3 style="margin:0 0 4px;">مختبر AndroidBridge v26</h3>
    <small style="opacity:.9;">تحكم كامل في الإشعارات و WakeLock والدعم التجاري</small>
  </div>
  <div class="card">
    <button onclick="testCaps()">فحص القدرات المفعّلة</button>
    <button style="background:#10b981;" onclick="sendNow()">إشعار فوري (BigText)</button>
    <button style="background:#8b5cf6;" onclick="schedule10()">جدولة إشعار بعد 10 ثوانٍ</button>
    <button style="background:#0ea5e9;" onclick="toggleBg()">تشغيل خدمة الخلفية + WakeLock</button>
    <button style="background:#f59e0b;" onclick="openSupport()">فتح رابط الدعم المباشر</button>
    <pre id="out">{ جاهز للفحص }</pre>
  </div>
  <div class="card">
    <h4 style="margin:0 0 4px;">yt-dlp Extractor Test</h4>
    <input id="u" placeholder="https://example.com/video" value="https://www.youtube.com/watch?v=dQw4w9WgXcQ" />
    <button style="background:#334155;" onclick="runYtdlp()">جلب معلومات الفيديو</button>
  </div>
  <script>
    function testCaps(){
      var res = window.AndroidBridge ? AndroidBridge.getCapabilities() : JSON.stringify({mode:'Browser Preview',version:'v26',notifications:true,wakeLock:true});
      document.getElementById('out').textContent = res;
      console.log('Capabilities:', res);
    }
    function sendNow(){
      if(window.AndroidBridge && AndroidBridge.showNotification) AndroidBridge.showNotification(101,'تذكير فوري','رسالة سريعة','هذا نص تفصيلي ممتد يظهر عند توسيع الإشعار داخل نظام أندرويد.');
      else console.log('Preview: showNotification(101) triggered');
    }
    function schedule10(){
      if(window.AndroidBridge && AndroidBridge.scheduleNotification) AndroidBridge.scheduleNotification(102,'منبه مجدول','مرت 10 ثوانٍ بنجاح!',10);
      else console.log('Preview: scheduleNotification(102, 10s) triggered');
    }
    function toggleBg(){
      if(window.AndroidBridge && AndroidBridge.startBackgroundMode) AndroidBridge.startBackgroundMode('العمل بالخلفية','المؤقت والخدمات تعمل بأمان');
      else console.log('Preview: Background WakeLock service triggered');
    }
    function openSupport(){
      if(window.AndroidBridge && AndroidBridge.openSupportLink) AndroidBridge.openSupportLink();
      else console.log('Support link pressed');
    }
    function runYtdlp(){
      window.__onAndroidBridgeResult = function(id, r){ document.getElementById('out').textContent = r; };
      if(window.AndroidBridge && AndroidBridge.extractMediaInfo) AndroidBridge.extractMediaInfo(document.getElementById('u').value,'cb_info');
      else document.getElementById('out').textContent = 'فعّل خيار youtubedl-android قبل بناء APK.';
    }
  </script>
</body>
</html>`,

  store: `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <style>
    * { box-sizing:border-box; font-family:system-ui,sans-serif; }
    body { margin:0; padding:14px 14px 84px; background:#0f172a; color:#f8fafc; }
    .hdr { display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; }
    .cats { display:flex; gap:6px; overflow-x:auto; margin-bottom:12px; }
    .cat { padding:6px 12px; border-radius:99px; border:1px solid #334155; background:#1e293b; color:#cbd5e1; font-size:12px; font-weight:700; cursor:pointer; white-space:nowrap; }
    .cat.active { background:#6366f1; border-color:#6366f1; color:#fff; }
    .grid { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
    .item { background:#1e293b; border-radius:14px; padding:10px; border:1px solid rgba(148,163,184,.18); }
    .pic { height:76px; border-radius:10px; background:linear-gradient(135deg,#6366f1,#ec4899); display:flex; align-items:center; justify-content:center; font-size:28px; margin-bottom:8px; }
    button.add { width:100%; padding:8px; border:none; border-radius:9px; background:#10b981; color:#fff; font-weight:700; cursor:pointer; margin-top:6px; }
    .cartbar { position:fixed; bottom:10px; left:12px; right:12px; background:linear-gradient(135deg,#6366f1,#4f46e5); color:#fff; padding:12px 14px; border-radius:14px; display:flex; justify-content:space-between; align-items:center; font-weight:700; box-shadow:0 10px 24px rgba(0,0,0,.4); }
    .pay { background:#fff; color:#4f46e5; border:none; padding:7px 14px; border-radius:9px; font-weight:800; cursor:pointer; }
  </style>
</head>
<body>
  <div class="hdr"><h3 style="margin:0;">متجر النخبة Pro</h3><button style="background:#334155;color:#fff;border:none;padding:6px 10px;border-radius:8px;cursor:pointer" onclick="cart=[];save()">إفراغ</button></div>
  <div class="cats">
    <button class="cat active" onclick="filterCat('all',this)">الكل</button>
    <button class="cat" onclick="filterCat('tech',this)">إلكترونيات</button>
    <button class="cat" onclick="filterCat('acc',this)">إكسسوارات</button>
  </div>
  <div class="grid" id="items"></div>
  <div class="cartbar"><div><span id="ct">السلة: 0</span> · <span id="tot">$0</span></div><button class="pay" onclick="checkout()">تأكيد الطلب</button></div>
  <script>
    var PRODS=[{id:1,c:'tech',n:'ساعة ذكية Ultra',p:149,i:'⌚'},{id:2,c:'acc',n:'سماعة ANC Pro',p:89,i:'🎧'},{id:3,c:'tech',n:'نظارة ذكية',p:249,i:'🕶️'},{id:4,c:'acc',n:'شاحن GaN 65W',p:39,i:'⚡'}];
    var curCat='all', cart=[];
    try{ cart=JSON.parse(localStorage.getItem('store_v26')||'[]'); }catch(e){}
    function filterCat(c,el){curCat=c;document.querySelectorAll('.cat').forEach(function(x){x.classList.remove('active');});el.classList.add('active');render();}
    function add(id){cart.push(PRODS.find(function(x){return x.id===id;}));if(window.AndroidBridge)AndroidBridge.vibrate(25);save();}
    function save(){try{localStorage.setItem('store_v26',JSON.stringify(cart));}catch(e){}render();}
    function checkout(){if(!cart.length)return;var sum=cart.reduce(function(s,x){return s+x.p;},0);if(window.AndroidBridge&&AndroidBridge.showNotification)AndroidBridge.showNotification(5,'تم استلام طلبك','الإجمالي $'+sum,'شكراً لتسوقك من متجر النخبة.');else console.log('Order confirmed $'+sum);cart=[];save();}
    function render(){
      var list=curCat==='all'?PRODS:PRODS.filter(function(x){return x.c===curCat;});
      document.getElementById('items').innerHTML=list.map(function(x){return '<div class="item"><div class="pic">'+x.i+'</div><div style="font-weight:700;font-size:13px;">'+x.n+'</div><div style="color:#34d399;font-size:12px;">$'+x.p+'</div><button class="add" onclick="add('+x.id+')">+ أضف للسلة</button></div>';}).join('');
      document.getElementById('ct').textContent='السلة: '+cart.length;
      document.getElementById('tot').textContent='$'+cart.reduce(function(s,x){return s+x.p;},0);
    }
    render();
  </script>
</body>
</html>`,

  azkar: `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <style>
    * { box-sizing:border-box; font-family:system-ui,sans-serif; }
    body { margin:0; padding:16px; background:radial-gradient(circle at top,#064e3b,#020617); color:#f8fafc; min-height:100vh; }
    .card { background:rgba(15,23,42,.78); border:1px solid rgba(52,211,153,.28); border-radius:16px; padding:14px; margin-bottom:12px; }
    .ring { width:154px; height:154px; margin:12px auto; border-radius:50%; border:5px solid #10b981; background:rgba(16,185,129,.14); display:flex; flex-direction:column; align-items:center; justify-content:center; font-size:40px; font-weight:900; cursor:pointer; user-select:none; }
    .ring:active { transform:scale(.95); }
    .zekr { font-size:14px; line-height:1.8; color:#ecfdf5; margin:6px 0; }
    .btn { padding:8px 14px; border-radius:10px; border:none; background:#10b981; color:#fff; font-weight:700; cursor:pointer; }
  </style>
</head>
<body>
  <h3 style="margin:0 0 12px;color:#6ee7b7;text-align:center;">أذكار المسلم والمسبحة</h3>
  <div class="card" style="text-align:center;">
    <div style="font-weight:800;color:#a7f3d0;">سبحان الله وبحمده</div>
    <div class="ring" onclick="inc()"><span id="cnt">0</span><small style="font-size:11px;color:#a7f3d0;">اضغط للتسبيح</small></div>
    <button class="btn" style="background:#334155;" onclick="n=0;save()">تصفير</button>
  </div>
  <div class="card">
    <strong style="color:#6ee7b7;">من أذكار الصباح والمساء</strong>
    <p class="zekr">• أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ وَالْحَمْدُ لِلَّهِ لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ.</p>
    <p class="zekr">• حَسْبِيَ اللَّهُ لَا إِلَهَ إِلَّا هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ (7 مرات).</p>
  </div>
  <script>
    var n=0;
    try{ n=Number(localStorage.getItem('azkar_v26')||0); }catch(e){}
    document.getElementById('cnt').textContent=n;
    function save(){try{localStorage.setItem('azkar_v26',String(n));}catch(e){}document.getElementById('cnt').textContent=n;}
    function inc(){n++;save();if(window.AndroidBridge)AndroidBridge.vibrate(n%33===0?75:25);}
  </script>
</body>
</html>`,

  quran: `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <style>
    * { box-sizing:border-box; font-family:system-ui,sans-serif; }
    body { margin:0; padding:16px; background:linear-gradient(160deg,#0f172a,#1e1b4b); color:#f8fafc; min-height:100vh; }
    .player { background:rgba(30,41,59,.85); border:1px solid rgba(165,180,252,.25); border-radius:20px; padding:18px; text-align:center; margin-bottom:12px; }
    .track { background:#1e293b; border-radius:12px; padding:12px; margin-bottom:8px; display:flex; justify-content:space-between; align-items:center; cursor:pointer; border:1px solid transparent; }
    .track.active { border-color:#818cf8; background:rgba(99,102,241,.2); }
    button { padding:9px 16px; border-radius:99px; border:none; background:#6366f1; color:#fff; font-weight:700; cursor:pointer; }
  </style>
</head>
<body>
  <div class="player">
    <div style="font-size:34px;">🕌</div>
    <h3 id="nowTitle" style="margin:6px 0;">سورة الفاتحة — بث صوتي مباشر</h3>
    <audio id="aud" controls style="width:100%;margin:10px 0;"></audio>
    <button onclick="enableBg()">تفعيل التشغيل بالخلفية WakeLock</button>
  </div>
  <div class="track active" onclick="pick('سورة الفاتحة','https://server8.mp3quran.net/afs/001.mp3',this)"><span>1. سورة الفاتحة — مشاري العفاسي</span><span>▶</span></div>
  <div class="track" onclick="pick('سورة الإخلاص','https://server8.mp3quran.net/afs/112.mp3',this)"><span>2. سورة الإخلاص — مشاري العفاسي</span><span>▶</span></div>
  <div class="track" onclick="pick('سورة الفلق','https://server8.mp3quran.net/afs/113.mp3',this)"><span>3. سورة الفلق — مشاري العفاسي</span><span>▶</span></div>
  <script>
    var aud=document.getElementById('aud');
    aud.src='https://server8.mp3quran.net/afs/001.mp3';
    function pick(t,u,el){
      document.querySelectorAll('.track').forEach(function(x){x.classList.remove('active');});
      el.classList.add('active');
      document.getElementById('nowTitle').textContent=t;
      aud.src=u; aud.play().catch(function(){});
    }
    function enableBg(){
      if(window.AndroidBridge && AndroidBridge.startBackgroundMode) AndroidBridge.startBackgroundMode('تلاوة القرآن','جاري التشغيل المستمر في الخلفية');
      else console.log('Background mode enabled in native APK');
    }
  </script>
</body>
</html>`,

  ai: `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <style>
    * { box-sizing:border-box; font-family:system-ui,sans-serif; }
    body { margin:0; background:#070b14; color:#f8fafc; display:flex; flex-direction:column; height:100vh; }
    .top { padding:14px 16px; background:rgba(15,23,42,.95); border-bottom:1px solid #1e293b; font-weight:800; display:flex; justify-content:space-between; }
    .msgs { flex:1; overflow-y:auto; padding:14px; display:flex; flex-direction:column; gap:10px; }
    .msg { max-width:82%; padding:10px 14px; border-radius:16px; font-size:13.5px; line-height:1.5; }
    .bot { background:#1e293b; align-self:flex-start; border-bottom-right-radius:4px; }
    .usr { background:linear-gradient(135deg,#6366f1,#4f46e5); align-self:flex-end; border-bottom-left-radius:4px; }
    .bar { display:flex; gap:8px; padding:10px; background:#0f172a; border-top:1px solid #1e293b; }
    input { flex:1; padding:10px 12px; border-radius:12px; border:1px solid #334155; background:#020617; color:#fff; }
    button { padding:10px 16px; border:none; border-radius:12px; background:#6366f1; color:#fff; font-weight:700; cursor:pointer; }
  </style>
</head>
<body>
  <div class="top"><span>المساعد الذكي AI Pro</span><button style="padding:4px 10px;font-size:11px;background:#334155;" onclick="clearChat()">مسح</button></div>
  <div class="msgs" id="msgs"></div>
  <div class="bar"><input id="inp" placeholder="اكتب رسالتك هنا..." /><button onclick="send()">إرسال</button></div>
  <script>
    var historyList=[{r:'bot',t:'أهلاً بك! هذه واجهة محادثة ذكية جاهزة للربط مع الـ API الخاص بك أو العمل كمساعد محلي.'}];
    try{ historyList=JSON.parse(localStorage.getItem('ai_chat_v26')) || historyList; }catch(e){}
    function draw(){document.getElementById('msgs').innerHTML=historyList.map(function(m){return '<div class="msg '+m.r+'">'+m.t+'</div>';}).join('');document.getElementById('msgs').scrollTop=99999;}
    function clearChat(){historyList=[{r:'bot',t:'تم مسح المحادثة. كيف أساعدك اليوم؟'}];try{localStorage.setItem('ai_chat_v26',JSON.stringify(historyList));}catch(e){}draw();}
    function send(){
      var v=document.getElementById('inp').value.trim(); if(!v) return;
      document.getElementById('inp').value='';
      historyList.push({r:'usr',t:v});
      historyList.push({r:'bot',t:'تم استلام سؤالك: "'+v+'" — يمكنك ربط fetch() بنقطة الخادم الخاصة بك بسهولة.'});
      try{localStorage.setItem('ai_chat_v26',JSON.stringify(historyList));}catch(e){} draw();
      if(window.AndroidBridge) AndroidBridge.vibrate(20);
    }
    draw();
  </script>
</body>
</html>`,

  fitness: `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <style>
    * { box-sizing:border-box; font-family:system-ui,sans-serif; }
    body { margin:0; padding:16px; background:#090d16; color:#f8fafc; text-align:center; }
    .clock { font-size:56px; font-weight:900; margin:20px 0; color:#f59e0b; font-variant-numeric:tabular-nums; }
    .pill { display:inline-block; padding:5px 14px; border-radius:99px; background:rgba(245,158,11,.15); color:#fbbf24; font-weight:700; }
    .row { display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-top:16px; }
    button { padding:12px; border:none; border-radius:12px; font-weight:800; color:#fff; cursor:pointer; }
  </style>
</head>
<body>
  <h3 style="margin:0 0 10px;">مؤقت التمارين HIIT</h3>
  <div class="pill" id="phase">جاهز للتمرين • الجولة 1</div>
  <div class="clock" id="tm">00:30</div>
  <div class="row">
    <button style="background:#10b981;" onclick="startHiit()">بدء التمرين</button>
    <button style="background:#ef4444;" onclick="stopHiit()">إيقاف</button>
  </div>
  <script>
    var sec=30, work=true, round=1, iv=null;
    function fmt(s){return '00:'+String(s).padStart(2,'0');}
    function startHiit(){
      if(iv) return;
      if(window.AndroidBridge && AndroidBridge.startBackgroundMode) AndroidBridge.startBackgroundMode('مؤقت اللياقة','التمرين نشط الآن');
      iv=setInterval(function(){
        sec--;
        if(sec<=0){
          work=!work; if(work) round++;
          sec=work?30:10;
          if(window.AndroidBridge){ AndroidBridge.vibrate(120); if(AndroidBridge.showNotification) AndroidBridge.showNotification(4, work?'وقت التمرين!':'استراحة', 'الجولة '+round, ''); }
        }
        document.getElementById('phase').textContent=(work?'تمرين مكثف':'استراحة')+' • الجولة '+round;
        document.getElementById('tm').textContent=fmt(sec);
      },1000);
    }
    function stopHiit(){clearInterval(iv);iv=null;sec=30;work=true;round=1;document.getElementById('tm').textContent='00:30';document.getElementById('phase').textContent='جاهز للتمرين • الجولة 1';}
  </script>
</body>
</html>`,

  portfolio: `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <style>
    * { box-sizing:border-box; font-family:system-ui,sans-serif; }
    body { margin:0; padding:16px; background:#0f172a; color:#f8fafc; }
    .card { background:#1e293b; border-radius:16px; padding:16px; border:1px solid rgba(148,163,184,.2); margin-bottom:12px; }
    .av { width:64px; height:64px; border-radius:18px; background:linear-gradient(135deg,#6366f1,#06b6d4); display:flex; align-items:center; justify-content:center; font-size:28px; margin-bottom:10px; }
    .tag { display:inline-block; padding:4px 10px; border-radius:99px; background:rgba(99,102,241,.2); color:#a5b4fc; font-size:11px; margin:2px; font-weight:700; }
    .cta { display:block; text-align:center; padding:12px; border-radius:12px; background:#10b981; color:#fff; text-decoration:none; font-weight:800; margin-top:10px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="av">💼</div>
    <h2 style="margin:0 0 4px;">استوديو الإبداع الرقمي</h2>
    <p style="margin:0;color:#94a3b8;font-size:13px;">تطوير تطبيقات أندرويد وواجهات الويب التجارية باحترافية.</p>
    <div style="margin-top:10px;"><span class="tag">Android Native</span><span class="tag">UI/UX</span><span class="tag">E-Commerce</span></div>
  </div>
  <div class="card">
    <strong>أحدث المشاريع</strong>
    <p style="font-size:13px;color:#cbd5e1;">• تطبيق متجر متكامل مع بوابة دفع.<br>• نظام إدارة حجوزات وعيادات ذكي.</p>
    <a class="cta" href="https://wa.me/1234567890" onclick="if(window.AndroidBridge&&AndroidBridge.openSupportLink){AndroidBridge.openSupportLink();return false;}">تواصل معنا الآن</a>
  </div>
</body>
</html>`,

  restaurant: `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <style>
    * { box-sizing:border-box; font-family:system-ui,sans-serif; }
    body { margin:0; padding:14px 14px 80px; background:#111827; color:#f8fafc; }
    .banner { background:linear-gradient(135deg,#f59e0b,#ef4444); padding:16px; border-radius:16px; margin-bottom:12px; }
    .dish { background:#1f2937; border-radius:14px; padding:12px; margin-bottom:8px; display:flex; justify-content:space-between; align-items:center; }
    .qty { display:flex; align-items:center; gap:8px; }
    .qbtn { width:28px; height:28px; border-radius:8px; border:none; background:#374151; color:#fff; font-weight:800; cursor:pointer; }
    .bill { position:fixed; bottom:10px; left:12px; right:12px; background:#f59e0b; color:#111827; padding:12px 16px; border-radius:14px; display:flex; justify-content:space-between; align-items:center; font-weight:900; }
  </style>
</head>
<body>
  <div class="banner"><h3 style="margin:0 0 4px;">مطعم الذواقة 🍽️</h3><small>أشهى المأكولات الساخنة — طلب فوري</small></div>
  <div id="menu"></div>
  <div class="bill"><span id="sum">الإجمالي: 0 ريال</span><button style="background:#111827;color:#fff;border:none;padding:8px 14px;border-radius:10px;font-weight:800;cursor:pointer" onclick="order()">إرسال الطلب</button></div>
  <script>
    var MENU=[{id:1,n:'برجر لحم أنجوس',p:38},{id:2,n:'بيتزا مارجريتا',p:45},{id:3,n:'باستا ألفريدو',p:34},{id:4,n:'عصير برتقال طازج',p:14}];
    var counts={};
    function chg(id,d){counts[id]=Math.max(0,(counts[id]||0)+d);if(window.AndroidBridge)AndroidBridge.vibrate(20);draw();}
    function order(){var t=MENU.reduce(function(s,m){return s+(counts[m.id]||0)*m.p;},0);if(!t)return;if(window.AndroidBridge&&AndroidBridge.showNotification)AndroidBridge.showNotification(8,'تم تأكيد طلبك','بقيمة '+t+' ريال','جاري تجهيز وجبتك الآن!');else console.log('Restaurant order: '+t);counts={};draw();}
    function draw(){
      document.getElementById('menu').innerHTML=MENU.map(function(m){return '<div class="dish"><div><strong>'+m.n+'</strong><div style="color:#fbbf24;font-size:12px;">'+m.p+' ريال</div></div><div class="qty"><button class="qbtn" onclick="chg('+m.id+',-1)">-</button><span>'+(counts[m.id]||0)+'</span><button class="qbtn" onclick="chg('+m.id+',1)">+</button></div></div>';}).join('');
      document.getElementById('sum').textContent='الإجمالي: '+MENU.reduce(function(s,m){return s+(counts[m.id]||0)*m.p;},0)+' ريال';
    }
    draw();
  </script>
</body>
</html>`,
};

export const DEFAULT_SNIPPETS: Record<Exclude<SourceLang, 'zip' | 'demo'>, string> = {
  html: TEMPLATES.bridge,
  js: `console.log("JavaScript App Started!");
document.getElementById("app").innerHTML = "<h2 style='color:#4f46e5'>Hello from JavaScript</h2><p>Edit this script in CodeMirror.</p>";`,
  py: `print("Hello from Python 3!")
for i in range(1, 5):
    print(f"Step {i} -> {i * 25}")`,
  md: `# Book Title

Welcome to offline Markdown reader.

## Chapter 1
- Supports **bold** and *italic*.
- Inline \`code()\` styling.`,
};

export function escapeXml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function u8ToBase64(u8: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < u8.length; i += 0x8000) {
    bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

export function base64ToU8(b64: string): Uint8Array {
  const bin = atob(b64.replace(/\s/g, ''));
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}

export function mdToHtml(md: string, title: string): string {
  const s = escapeXml(md)
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    .replace(/\n/g, '<br>');
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>${escapeXml(title)}</title><style>body{font-family:system-ui,Tahoma,sans-serif;line-height:1.75;padding:20px;background:#f8fafc;color:#0f172a;margin:0}h1,h2,h3{color:#1e293b;margin:14px 0 8px}code{background:#e2e8f0;padding:2px 6px;border-radius:6px;font-family:monospace}li{margin:4px 0}</style></head><body>${s}</body></html>`;
}

export function jsToHtml(js: string, title: string): string {
  const safeJs = js.replace(/<\/script>/gi, '<\\/script>');
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>${escapeXml(title)}</title><style>body{margin:0;font-family:system-ui,Tahoma,sans-serif;background:#f8fafc;color:#0f172a;padding:16px}#console_out{background:#0f172a;color:#38bdf8;padding:12px;border-radius:12px;font-family:monospace;direction:ltr;text-align:left;white-space:pre-wrap;display:none;margin-top:10px}</style></head><body><div id="app"></div><pre id="console_out"></pre><script>(function(){var o=document.getElementById('console_out'),lg=console.log;console.log=function(){o.style.display='block';o.textContent+=Array.from(arguments).join(' ')+'\\n';if(lg)lg.apply(console,arguments);};})();\n${safeJs}\n</script></body></html>`;
}

export function pyToHtml(py: string, title: string): string {
  const b64Py = u8ToBase64(new TextEncoder().encode(py));
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>${escapeXml(title)}</title><script src="https://cdn.jsdelivr.net/npm/brython@3.12.3/brython.min.js"></script><script src="https://cdn.jsdelivr.net/npm/brython@3.12.3/brython_stdlib.js"></script><style>body{margin:0;background:#0f172a;color:#f8fafc;font-family:system-ui,sans-serif;padding:18px}pre{background:#1e293b;color:#34d399;padding:14px;border-radius:12px;direction:ltr;text-align:left;white-space:pre-wrap;font-family:monospace;font-size:14px;min-height:120px}</style></head><body onload="brython()"><h3 style="margin-top:0;color:#60a5fa">${escapeXml(title)} (Python 3)</h3><pre id="py_out">Loading Python...</pre><script type="text/python">
import sys, base64
from browser import document
out = document['py_out']
out.text = ''
class W:
    def write(self, s): out.text += str(s)
sys.stdout = sys.stderr = W()
code = base64.b64decode("${b64Py}").decode("utf-8")
exec(code, globals())
</script></body></html>`;
}

export function compileToHtml(lang: SourceLang, code: string, title: string): string {
  if (lang === 'md') return mdToHtml(code, title);
  if (lang === 'js') return jsToHtml(code, title);
  if (lang === 'py') return pyToHtml(code, title);
  return code;
}

export function injectPreviewConsoleHook(html: string): string {
  const hook = `<style>button,a,[role="button"],input,select,textarea,label{pointer-events:auto!important;touch-action:manipulation;}</style><script>(function(){if(window.__conHooked)return;window.__conHooked=true;['log','warn','error'].forEach(function(lv){var orig=console[lv];console[lv]=function(){try{var msg=Array.from(arguments).map(function(a){return typeof a==='object'?JSON.stringify(a):String(a);}).join(' ');window.parent.postMessage({type:'apk_studio_console',level:lv,text:msg},'*');}catch(e){}if(orig)orig.apply(console,arguments);};});window.addEventListener('error',function(e){try{window.parent.postMessage({type:'apk_studio_console',level:'error',text:e.message+' (Line '+(e.lineno||0)+')',lineno:e.lineno||0,colno:e.colno||0,rawMessage:e.message||'Script error'},'*');}catch(err){}});window.addEventListener('unhandledrejection',function(e){try{var reason=e.reason&&e.reason.message?e.reason.message:String(e.reason||'Unhandled Promise rejection');window.parent.postMessage({type:'apk_studio_console',level:'error',text:'Promise Error: '+reason,lineno:0,colno:0,rawMessage:reason},'*');}catch(err){}});function showPrevToast(msg,isNotif,title){try{var host=document.body||document.documentElement;if(!host)return;var box=document.getElementById('__apk_prev_toast');if(box)box.remove();box=document.createElement('div');box.id='__apk_prev_toast';box.style.cssText=isNotif?'position:fixed;top:10px;left:10px;right:10px;z-index:2147483647;background:rgba(15,23,42,0.96);color:#f8fafc;border:1px solid rgba(99,102,241,0.6);border-radius:14px;padding:10px 12px;font:600 12px/1.45 system-ui,sans-serif;box-shadow:0 12px 30px rgba(0,0,0,0.4);pointer-events:auto;':'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:2147483647;max-width:90%;background:rgba(15,23,42,0.95);color:#fff;border:1px solid rgba(148,163,184,0.35);border-radius:999px;padding:7px 14px;font:600 11.5px/1.35 system-ui,sans-serif;box-shadow:0 8px 22px rgba(0,0,0,0.35);text-align:center;pointer-events:none;';if(isNotif){var tEl=document.createElement('div');tEl.style.cssText='font-weight:800;font-size:12px;color:#818cf8;margin-bottom:2px;';tEl.textContent=title||'Notification';var bEl=document.createElement('div');bEl.style.cssText='font-weight:500;font-size:11.5px;color:#e2e8f0;';bEl.textContent=String(msg||'');box.appendChild(tEl);box.appendChild(bEl);}else{box.textContent=String(msg||'');}host.appendChild(box);setTimeout(function(){try{if(box&&box.parentNode)box.remove();}catch(e){}},isNotif?3200:2200);}catch(e){}}if(!window.AndroidBridge){window.AndroidBridge={showToast:function(m){showPrevToast(m,false);console.log('Toast:',m);},showNotification:function(id,t,m,b){showPrevToast(b||m,true,t);console.log('Notification #'+id+':',t,m);},scheduleNotification:function(id,t,m,sec){var s=Math.max(1,Number(sec)||5);showPrevToast('Scheduled "'+t+'" ('+s+'s)',false);if(s<=20){setTimeout(function(){showPrevToast(m,true,t);},s*1000);}},cancelNotification:function(id){showPrevToast('Cancelled notification #'+id,false);},startBackgroundMode:function(t,m){showPrevToast(m||t,true,t||'Background Service');},stopBackgroundMode:function(){showPrevToast('Background service stopped',false);},vibrate:function(ms){try{if(navigator.vibrate)navigator.vibrate(ms||30);}catch(e){}console.log('Vibrate:',ms);},shareText:function(t,txt){try{if(navigator.clipboard)navigator.clipboard.writeText(txt||t||'');}catch(e){}showPrevToast('Share: '+(t||txt||'Ready'),false);},copyToClipboard:function(txt){try{if(navigator.clipboard)navigator.clipboard.writeText(String(txt||''));}catch(e){}showPrevToast('Copied to clipboard',false);},openSupportLink:function(){showPrevToast('Support action triggered',false);},openCheckout:function(){showPrevToast('Checkout link triggered',false);},scanQrCode:function(cb){var demo='APK-STUDIO-QR-2026';showPrevToast('QR Scanned: '+demo,false);if(cb&&typeof window.__onAndroidBridgeResult==='function'){window.__onAndroidBridgeResult(cb,demo);}else if(cb&&typeof window[cb]==='function'){window[cb](demo);}},getOtaConfig:function(){return JSON.stringify({preview:true,status:'ok'});},getCapabilities:function(){return JSON.stringify({mode:'Live Browser Preview',version:'v28',notifications:true,wakeLock:true,qrScanner:true,checkout:true,ota:true,packageId:'com.studio.preview'});},getInstalledApps:function(){return JSON.stringify([]);},shareInstalledApk:function(pkg){showPrevToast('Share APK: '+pkg,false);},downloadAndInstallApk:function(u,f){showPrevToast('Direct Install: '+(f||'app.apk'),false);},updateYoutubeDL:function(cb){var msg='yt-dlp preview engine ready';showPrevToast(msg,false);if(cb&&typeof window.__onAndroidBridgeResult==='function')window.__onAndroidBridgeResult(cb,msg);},extractMediaInfo:function(u,cb){var res=JSON.stringify({title:'Preview Sample Media',url:u,formats:['1080p MP4','Audio M4A']});showPrevToast('Media info loaded (Preview)',false);if(cb&&typeof window.__onAndroidBridgeResult==='function')window.__onAndroidBridgeResult(cb,res);},startMediaDownload:function(u,f,t,cb){var msg='Preview download queued: '+(t||'media');showPrevToast(msg,false);if(cb&&typeof window.__onAndroidBridgeResult==='function')window.__onAndroidBridgeResult(cb,msg);}};}document.addEventListener('click',function(ev){var a=ev.target&&ev.target.closest?ev.target.closest('a'):null;if(!a)return;var href=a.getAttribute('href')||'';if(href==='#'||href==='javascript:void(0)'){ev.preventDefault();return;}if(/^(tel:|mailto:|whatsapp:|intent:|https:\/\/wa\.me\/)/i.test(href)){ev.preventDefault();showPrevToast('Link action: '+href.slice(0,42),false);}},true);})();</script>`;
  if (/<head>/i.test(html)) return html.replace(/<head>/i, '<head>' + hook);
  return hook + html;
}

export function isFlutterOrDart(code: string): boolean {
  if (!code) return false;
  const hasDart = /\b(StatelessWidget|StatefulWidget|Widget\s+build\s*\(|MaterialApp\s*\(|package:flutter\/|TextStyle\s*\(|Colors\.\w+)/.test(code);
  const hasHtml = /<html|<body|<head|<div|<script|<style/i.test(code);
  return hasDart && !hasHtml;
}
