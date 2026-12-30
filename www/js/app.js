/* StokShizu — arayüz ve uygulama akışı. İş kuralları core.js'te, kalıcılık storage.js'tedir. */
(function(){
'use strict';
const C=window.SSCore, S=window.SSStore, K=window.SSCari, CH=window.SSCharts;
const {TYPES,REASONS,SALE,RET_SALE,DOC_KINDS,PO_ST,CURS,r2,lc,uid,dayKey,ymKey}=C;

/* ================= Yardımcılar ================= */
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf=new Intl.NumberFormat('tr-TR',{maximumFractionDigits:2});
const cf0=new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY',maximumFractionDigits:0});
const cf2=new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY',minimumFractionDigits:2,maximumFractionDigits:2});
const cfx=(v,cur)=>{try{return new Intl.NumberFormat('tr-TR',{style:'currency',currency:cur||'TRY',minimumFractionDigits:2,maximumFractionDigits:2}).format(v)}catch(e){return nf.format(v)+' '+esc(cur)}};
const dtf=new Intl.DateTimeFormat('tr-TR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
const dtl=new Intl.DateTimeFormat('tr-TR',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'});
const dfl=new Intl.DateTimeFormat('tr-TR',{day:'numeric',month:'long',year:'numeric'});
const fq=n=>nf.format(n);
/** Giriş kutusuna yazılacak sayı: ondalık virgülle, binlik ayırıcısız (1.125 → "1,125"). pnum ile birebir geri okunur. */
const numIn=v=>typeof v==='number'&&isFinite(v)?String(v).replace('.',','):(v==null?'':String(v));
const norm=s=>lc(s).replace(/ç/g,'c').replace(/ğ/g,'g').replace(/ı/g,'i').replace(/ö/g,'o').replace(/ş/g,'s').replace(/ü/g,'u').replace(/[^a-z0-9]/g,'');
const pnum=v=>{if(typeof v==='number')return v;let s=String(v==null?'':v).trim().replace(/\s|₺|TL/gi,'');if(s==='')return NaN;if(s.indexOf(',')>=0&&s.indexOf('.')>=0)s=s.replace(/\./g,'').replace(',','.');else if(/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'');else s=s.replace(',','.');return /^-?\d*\.?\d+$/.test(s)&&isFinite(s)?parseFloat(s):NaN};
const ymLabel=ym=>{const p=ym.split('-');return new Intl.DateTimeFormat('tr-TR',{month:'long',year:'numeric'}).format(new Date(+p[0],+p[1]-1,1))};
/** Tarihe ay ekler; ayın son gününü aşmaz (31 Ocak + 1 ay = 28/29 Şubat, 3 Mart değil). */
const addMonths=(ts,n)=>{const d=new Date(ts),day=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+n);d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));return d};
const splitSn=t=>String(t||'').split(/[\n,;]+/).map(s=>s.trim()).filter(Boolean);

const ST={ok:'Yeterli',low:'Kritik',out:'Tükendi',off:'Pasif'};

/* ================= Durum ================= */
let D=C.emptyD();
let IDX=C.buildIndex(D);
let ready=false;
const WH=()=>SSSube.cur(D);   // bu cihazın şubesi; ikinci şube açılmadıysa hep merkez
const SEK=window.SSSektor,SEKU=window.SSSektorUI,MOD=k=>SEKU.on(k);   // dükkân türü ve isteğe bağlı bölümler (js/sektor.js)
const APP_VERSION='1.3.0';
const DESK=window.SSDesktop||null;   // masaüstü (Electron) sürümünde tanımlı
const ui={tab:'home',q:'',flt:'all',cat:'',lim:30,rtab:'val',days:90,days2:14,ledgerDate:'',
  h:{type:'',q:'',from:'',to:'',lim:30},alim:30,importPrev:null,confirm:'',deletedFiles:null,deletedLoading:false,
  txmode:'sale',dq:'',dkind:'',dlim:30,backups:null,abcDays:365,deadDays:0,turnDays:365,pmonths:12,loadInfo:null,rates:{busy:false,err:''},
  cq:'',cflt:'all',csort:'bal',clim:40,cmonths:6,cst:{pid:'',from:'',to:''}};
const tx={type:'adj',sku:'',qty:'',reason:'',ref:'',note:'',err:'',pq:'',sn:[],uc:'',adjSign:1};
let drafts={}; // tür değişince bekletilen dolu taslaklar (satış yarımken mal kabule bakmak gibi)
let doc=null; // düzenlenen belge taslağı
const partyName=id=>(D.parties[id]||{}).name||'';

/* ================= İndeks yardımcıları ================= */
const stOf=it=>{if(it.active===false)return 'off';const t=IDX.tot[it.sku]||0;return t<=0?'out':(t<=(it.min||0)?'low':'ok')};
const qtyAt=(sku,w)=>C.qtyAt(IDX,sku,w);
const vtxt=it=>[it.renk,it.beden].filter(Boolean).join(' · ');
const label=it=>it?(it.model+(vtxt(it)?' — '+vtxt(it):'')):'';
const itemLabel=sku=>D.items[sku]?label(D.items[sku]):sku;
const avgC=sku=>C.avgCost(IDX,sku);

/* Veri yükleme: eski biçimi taşı (C.migrate), sonra bozuk kayıtları onar (C.repair). Notlar D._notes'ta. */
function migr(raw){const d=C.migrate(raw),n=d._notes||[];try{C.repair(d,n);if(window.SSServis)SSServis.repair(d,n);if(window.SSBelge)SSBelge.repair(d);{const k=SSCek.repair(d)+SSSkt.repair(d)+SSFiyat.repair(d);if(k)n.push('Veri onarımı: '+k+' bozuk çek, son kullanma ya da kampanya kaydı ayıklandı')}if(window.SSKasa){const k=SSKasa.clean(d);if(k)n.push('Veri onarımı: '+k+' bozuk gider/kasa kaydı ayıklandı')}}catch(e){logErr(e)}if(n.length)d._notes=n;return d}
/* ================= Kalıcılık ================= */
let saveT=0,saveState={ok:true,err:'',pending:false},backupDoneDay='',dirty=false,chg=0,saveFast=false;
/** now: kullanıcı işlemi — bekletmeden yazılır; yazarken gelen değişiklik (chg) "kaydedildi" sayılmaz. */
function persist(now){
  if(!ready)return;               // veri yüklenmeden asla yazma (boş durumun gerçek verinin üstüne yazılmasını önler)
  dirty=true;chg++;saveState.pending=true;if(now===true)saveFast=true;
  SSHatirlatUI.sync();
  clearTimeout(saveT);
  saveT=setTimeout(async()=>{
    saveFast=false;const n=chg,r=await S.save(D);if(r.ok&&n===chg)dirty=false;if(window.SSKayit)SSKayit.done(n,r);
    if(r.ls&&r.bytes>36e5&&!ui.lsWarn){ui.lsWarn=true;toast('Bu cihazda kayıt yeri dolmak üzere (%'+Math.round(r.bytes/52400)+'). Ayarlar → Yedekleme’den yedek alın; dolunca yeni kayıt yapılamaz.',9000)}
    if(r.conflict){await onSaveConflict();return}
    saveState={ok:r.ok,err:r.err,pending:false,fileOk:r.fileOk,idbOk:r.idbOk,ts:r.ts,bytes:r.bytes};
    if(r.ok&&!S.hub.remote&&backupDoneDay!==dayKey(Date.now())){
      const b=await S.dailyBackup(D,D.cfg.backupKeep);
      if(b.ok)backupDoneDay=dayKey(Date.now());
    }
    renderSaveBanner();
  },saveFast?0:250);
}
async function flushSave(force){if(!ready||(!dirty&&!force))return {ok:true,skipped:true};clearTimeout(saveT);saveFast=false;const n=chg,r=await S.save(D);if(r.ok&&n===chg)dirty=false;if(window.SSKayit)SSKayit.done(n,r);if(r.conflict){await onSaveConflict();return r}saveState={ok:r.ok,err:r.err,pending:false,fileOk:r.fileOk,idbOk:r.idbOk,ts:r.ts,bytes:r.bytes};renderSaveBanner();return r}
function renderSaveBanner(){
  const b=$('#savebar');if(!b)return;
  if(saveState.ok||saveState.pending){b.hidden=true;return}
  b.hidden=false;
  b.innerHTML='<b>Son değişiklik kaydedilemedi.</b> <span>'+esc(saveState.err||'Bilinmeyen hata')+'</span><button class="btn" data-a="retrysave">Tekrar dene</button>';
}
function changed(days){
  IDX=C.buildIndex(D);SEKU.pin();persist(true);
  scheduleXlsx(days);
  renderHeader();render();
}
function audit(act,sku,det){D.audit.unshift(Object.assign({id:uid(),ts:Date.now(),act,sku:sku||'',det:det||''},AUTH.user?{by:AUTH.user.name}:{}));if(D.audit.length>5000)D.audit.length=5000}

/** Tek kapı: hareketleri doğrular, damgalar, ekler. Hata metni ya da null döner. */
function postMoves(list,opt){
  opt=opt||{};
  list.forEach(m=>{if(!m.id)m.id=uid();if(!m.ts)m.ts=Date.now();if(!m.wh||!SSSube.has(D,m.wh))m.wh=WH();if(AUTH.user)m.by=m.by||AUTH.user.name;else delete m.by});
  const err=C.validateMoves(D,IDX,list,{now:Date.now()});
  if(err)return err;
  list.forEach(m=>C.stampMove(D,IDX,m));
  const backdated=list.some(m=>D.moves.length&&m.ts<D.moves[D.moves.length-1].ts);
  D.moves.push.apply(D.moves,list);
  if(backdated)D.moves.sort((a,b)=>a.ts-b.ts);
  if(!opt.silent)changed(list.map(m=>dayKey(m.ts)));
  return null;
}

document.addEventListener('visibilitychange',()=>{if(document.hidden){flushSave();writeMasterSoon(true)}});
window.addEventListener('pagehide',()=>{flushSave()});
window.addEventListener('shizu-pause',()=>{flushSave();draftSave()});   // telefon.js: uygulama arka plana geçti
const TEL=()=>window.SSTelefon&&SSTelefon.native?SSTelefon:null;

/* ================= Cihaza Excel dosyaları ================= */
const FS_DIR=S.DIR,DAILY_DIR=FS_DIR+'/gunluk-raporlar',MASTER_FILE=FS_DIR+'/tum-hareketler.xlsx',DEL_DIR=FS_DIR+'/silinenler';
const fsMode=()=>S.fsAvailable();
function dayBounds(k){const p=k.split('-').map(Number);const s=new Date(p[0],p[1]-1,p[2]).getTime();return [s,s+86399999]}
const todayStr=()=>dayKey(Date.now());
function movesOnDay(k){const [s,e]=dayBounds(k);return D.moves.filter(m=>m.ts>=s&&m.ts<=e)}
function classOf(m){const b=C.isSale(m)?'Satış':m.ty==='out'?'Çıkış':m.ty==='in'?'Giriş':m.ty==='ret'?'İade':m.ty==='adj'?'Sayım':'Transfer';return m.rev?b+' (iptal)':b}
const MV_HEAD=['Tarih','İşlem','Belge','SKU','Ürün','Miktar','Seri no','Birim fiyat (TL)','Birim maliyet (TL)','KDV %','Neden','Cari','Not'];
const MV_W=[90,55,70,95,140,38,90,62,62,32,95,85,100];
const MV_RIGHT=i=>i===5||i===7||i===8||i===9;
function mvRow(m,timeOnly){
  return [timeOnly?new Date(m.ts).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'}):dtl.format(m.ts),classOf(m),m.rf||'',m.sku,itemLabel(m.sku),m.q,(m.sn||[]).join(', '),
    m.up!=null?m.up:'',IDX.unit[m.id]!=null?r2(IDX.unit[m.id]):(m.uc!=null?m.uc:''),m.vat!=null?m.vat:'',m.rs||'',partyName(m.pt),m.nt||''];
}
function tblDayLedger(k){return {title:'Günlük defter — '+fmtDateTr(k),head:MV_HEAD,rows:movesOnDay(k).map(m=>mvRow(m,true)),w:MV_W,right:MV_RIGHT}}
function tblMaster(){return {title:'Tüm hareketler',head:MV_HEAD,rows:D.moves.map(m=>mvRow(m)),w:MV_W,right:MV_RIGHT}}
const XLSX_MIME='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const xlsxOf=(t,sheet)=>new Blob([SSExcel.write([t.head].concat(t.rows),sheet,t.w.map(x=>Math.max(8,Math.round(x/4.5))))],{type:XLSX_MIME});
async function writeDailyXlsx(k){if(!fsMode())return false;try{await S.fs.writeBase64(DAILY_DIR+'/'+k+'.xlsx',await blobB64(xlsxOf(tblDayLedger(k),'Gunluk')));return true}catch(e){return false}}
async function writeMasterXlsx(){if(!fsMode())return false;try{await S.fs.writeBase64(MASTER_FILE,await blobB64(xlsxOf(tblMaster(),'TumHareketler')));masterDirty=false;masterAt=Date.now();return true}catch(e){return false}}
/* Günlük dosya her değişiklikte (yalnızca o gün); genel tablo en fazla 5 dakikada bir ve uygulama arka plana geçince yazılır. */
let xT=0,masterDirty=false,masterAt=0;const xQ=new Set();
function scheduleXlsx(days){
  if(!fsMode())return;
  (days&&days.length?days:[todayStr()]).forEach(d=>xQ.add(d));masterDirty=true;
  clearTimeout(xT);
  xT=setTimeout(async()=>{const ds=[...xQ];xQ.clear();for(const d of ds)await writeDailyXlsx(d);writeMasterSoon(false)},1500);
}
function writeMasterSoon(force){if(masterDirty&&(force||Date.now()-masterAt>300000))writeMasterXlsx()}

/* ================= Görünüm ================= */
const LOGO_SVG='<i class="logo" aria-hidden="true"></i>';
/* İkon seti js/icons.js dosyasındadır (window.SSIcons). */
const ICON=(window.SSIcons||{}).NAV||{};
/* Ürün listesinde kategoriye göre simge (yalnızca görünüm). */
const CAT_ICON=(window.SSIcons||{}).CAT||{};
/* Tek ikon fonksiyonu: Phosphor duotone paketi (icon-pack.js) — ad → <svg class="ph">. */
const phI=(name,cls)=>window.SSIcons&&SSIcons.svg?SSIcons.svg(name,cls):'';
/* Kategori ikonu: eşleme kuralları icons.js'te (SSIcons.catKey, testli). */
const catKeyOf=it=>window.SSIcons&&SSIcons.catKey?SSIcons.catKey(it.cat,it.model):'box';
/** Ürünün kategori ikonu (tam <svg>). */
function catSvg(it){return phI(CAT_ICON[catKeyOf(it)]||'package')}
const svgI=n=>phI(ICON[n]||'package');
const TABS=[['home','Panel'],['stock','Ürünler'],['tx','İşlemler'],['cari','Cari'],['report','Raporlar'],['set','Ayarlar']];
const THEME_KEY='hmstock-theme';
const THEME_ICON=Object.fromEntries(Object.entries((window.SSIcons||{}).THEME||{}).map(([k,v])=>[k,phI(v)]));
const THEME_L={dark:'Karanlık',light:'Aydınlık',auto:'Sistem'};   // görünüm seçilmemişse gece (astronomik arayüzün asıl hali)
const getTheme=()=>{try{const t=localStorage.getItem(THEME_KEY);return THEME_L[t]?t:'dark'}catch(e){return 'dark'}};
function applyTheme(){const t=getTheme();if(t==='auto')document.documentElement.removeAttribute('data-theme');else document.documentElement.setAttribute('data-theme',t);const b=$('#themeBtn');if(b)b.innerHTML=THEME_ICON[t];return t}
function setTheme(t){try{localStorage.setItem(THEME_KEY,t)}catch(e){}applyTheme()}
/* Fare imleci: StokShizu imleci (varsayılan) ya da sistemin imleci. Tercih bu cihazda saklanır. */
const CURSOR_KEY='hmstock-imlec';
const brandCursor=()=>{try{return localStorage.getItem(CURSOR_KEY)!=='sistem'}catch(e){return true}};
function setBrandCursor(on){try{if(on)localStorage.removeItem(CURSOR_KEY);else localStorage.setItem(CURSOR_KEY,'sistem')}catch(e){}document.documentElement.classList.toggle('sys-cursor',!on)}
function cycleTheme(){const t=getTheme();const o=Object.keys(THEME_L),n=o[(o.indexOf(t)+1)%o.length];setTheme(n);toast('Görünüm: '+THEME_L[n])}

function renderHeader(){
  const n=IDX.alerts.length+IDX.neg.length,b=$('#bell');
  const dot=b.querySelector('.dot');if(dot)dot.remove();
  if(n)b.insertAdjacentHTML('beforeend','<span class="dot">'+n+'</span>');
  b.setAttribute('aria-label','Stok uyarıları'+(n?' ('+n+')':''));
  $('#nav').innerHTML=TABS.filter(t=>canTab(t[0])).map(t=>'<button data-a="tab" data-v="'+t[0]+'"'+(ui.tab===t[0]?' aria-current="page"':'')+'>'+svgI(t[0])+'<span>'+t[1]+'</span></button>').join('');
  $('#fab').hidden=ui.tab!=='stock'||!can('urun');
  const aib=$('.ai-btn');if(aib)aib.hidden=!can('asistan');
  renderUserChip();
}
const pill=it=>{const s=stOf(it);return '<span class="pill '+s+'">'+ST[s]+'</span>'};

function dialSvg(){
  const c=IDX.counts,t=c.ok+c.low+c.out;
  let r=t?Math.round(60*c.out/t):0,l=t?Math.round(60*c.low/t):0;
  if(c.out>0&&r<1)r=1;if(c.low>0&&l<1)l=1;
  let ticks='';
  for(let i=0;i<60;i++){
    const col=!t?'var(--line)':i<r?'var(--red)':i<r+l?'var(--amber)':'var(--green)';
    const big=i%5===0,a=i*6*Math.PI/180,r1=big?76:82,r2_=94;
    ticks+='<line x1="'+(100+r1*Math.sin(a)).toFixed(1)+'" y1="'+(100-r1*Math.cos(a)).toFixed(1)+'" x2="'+(100+r2_*Math.sin(a)).toFixed(1)+'" y2="'+(100-r2_*Math.cos(a)).toFixed(1)+'" stroke="'+col+'" stroke-width="'+(big?3.4:2)+'" stroke-linecap="round"/>';
  }
  return '<svg viewBox="0 0 200 200" role="img" aria-label="Stok sağlığı: '+(c.low+c.out)+' kritik ürün, toplam '+t+' ürün">'+ticks+
    '<text x="100" y="98" text-anchor="middle" font-size="40" font-weight="650" fill="var(--ink)">'+(c.low+c.out)+'</text>'+
    '<text x="100" y="120" text-anchor="middle" font-size="12" fill="var(--muted)">kritik ürün</text>'+
    '<text x="100" y="138" text-anchor="middle" font-size="11" fill="var(--muted)">'+t+' üründen</text></svg>';
}
function txRow(m){
  const t=TYPES[m.ty]||{l:m.ty,s:'?'};
  const delta=m.ty==='out'?-m.q:m.q;
  const voided=IDX.revOf[m.id];
  const cls=m.rev?'storno':C.isSale(m)?'sale':m.ty;
  const f=C.moveFin(D,IDX,m);
  return '<button class="tx'+(voided?' voided':'')+(m.rev?' storno':'')+'" data-a="mv" data-v="'+esc(m.id)+'"><div class="badge '+cls+'" aria-hidden="true">'+(m.rev?'⟲':C.isSale(m)?'₺':t.s)+'</div><div class="mid"><div class="row-t">'+esc(itemLabel(m.sku))+'</div>'+
    '<div class="row-s">'+(voided?'<span class="tag">iptal edildi</span> ':'')+(m.rev?'İptal kaydı · ':'')+classOf(m).replace(' (iptal)','')+(m.rf?' · '+esc(m.rf):'')+(m.pt?' · '+esc(partyName(m.pt)):'')+'</div>'+
    (m.sn&&m.sn.length?'<div class="row-s">Seri: '+esc(m.sn.slice(0,3).join(', '))+(m.sn.length>3?' +'+(m.sn.length-3):'')+'</div>':'')+
    '<div class="row-s">'+dtf.format(m.ts)+(f?' · '+cf0.format(f.gross):'')+'</div></div><div class="amt num '+cls+'">'+(delta>0?'+':'−')+fq(Math.abs(delta))+'</div></button>';
}
/* ================= Grafikler ================= */
function trendSvg(data){
  const W=640,H=160,PAD=8,PB=20;
  const vals=data.map(d=>d.v);
  let max=Math.max.apply(null,vals.concat([0])),min=Math.min.apply(null,vals.concat([0]));if(max===min)max+=1;
  const n=data.length,x=i=>PAD+i*(W-2*PAD)/(n-1||1),y=v=>H-PB-((v-min)/(max-min))*(H-PB-PAD);
  const pts=data.map((d,i)=>[x(i),y(d.v)]);
  const fillPath='M'+pts[0][0].toFixed(1)+' '+(H-PB)+' '+pts.map(p=>'L'+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' ')+' L'+pts[pts.length-1][0].toFixed(1)+' '+(H-PB)+' Z';
  let segs='';
  for(let i=1;i<pts.length;i++){const up=data[i].v>=data[i-1].v;segs+='<line x1="'+pts[i-1][0].toFixed(1)+'" y1="'+pts[i-1][1].toFixed(1)+'" x2="'+pts[i][0].toFixed(1)+'" y2="'+pts[i][1].toFixed(1)+'" stroke="'+(up?'var(--green)':'var(--red)')+'" stroke-width="2.6" stroke-linecap="round"/>'}
  const zero=y(0),last=pts[pts.length-1],lastUp=vals[vals.length-1]>=(vals[0]||0);
  const dl=k=>{const p=k.split('-');return p[2]+'.'+p[1]};
  return '<svg viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none" role="img" aria-label="Günlük ciro trendi, '+n+' gün" style="width:100%;height:'+H+'px;display:block">'+
    '<line x1="'+PAD+'" y1="'+zero.toFixed(1)+'" x2="'+(W-PAD)+'" y2="'+zero.toFixed(1)+'" stroke="var(--line)" stroke-dasharray="3 3"/>'+
    '<path d="'+fillPath+'" fill="var(--accent)" opacity=".12"/>'+segs+
    '<circle cx="'+last[0].toFixed(1)+'" cy="'+last[1].toFixed(1)+'" r="3.6" fill="'+(lastUp?'var(--green)':'var(--red)')+'"/>'+
    '<text x="'+PAD+'" y="'+(H-5)+'" font-size="10" fill="var(--muted)">'+dl(data[0].k)+'</text><text x="'+(W-PAD)+'" y="'+(H-5)+'" font-size="10" text-anchor="end" fill="var(--muted)">'+dl(data[n-1].k)+'</text></svg>';
}
function miniSpark(days){
  const vals=C.revenueDaily(D,IDX,days,Date.now()).map(d=>d.v);
  const W=64,H=22;let max=Math.max.apply(null,vals),min=Math.min.apply(null,vals);if(max===min)max+=1;
  const n=vals.length,x=i=>i*W/(n-1||1),y=v=>H-3-((v-min)/(max-min))*(H-6);
  let path='';vals.forEach((v,i)=>{path+=(i?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1)+' '});
  const up=vals[n-1]>=vals[0];
  return '<svg class="spark" viewBox="0 0 '+W+' '+H+'" style="width:52px;height:20px" aria-hidden="true"><path d="'+path+'" fill="none" stroke="'+(up?'var(--green)':'var(--red)')+'" stroke-width="2" stroke-linecap="round"/></svg>';
}
function barsSvg(rows,key,labelKey){
  const W=640,H=150,PB=22,PAD=6,n=rows.length;
  const vals=rows.map(r=>r[key]);let max=Math.max.apply(null,vals.concat([0])),min=Math.min.apply(null,vals.concat([0]));if(max===min)max+=1;
  const bw=(W-2*PAD)/n,y=v=>PAD+(max-v)/(max-min)*(H-PB-PAD),z=y(0);
  let h='';rows.forEach((r,i)=>{const v=r[key],y1=Math.min(y(v),z),hh=Math.max(1,Math.abs(y(v)-z));
    h+='<rect x="'+(PAD+i*bw+bw*0.15).toFixed(1)+'" y="'+y1.toFixed(1)+'" width="'+(bw*0.7).toFixed(1)+'" height="'+hh.toFixed(1)+'" rx="2" fill="'+(v<0?'var(--red)':'var(--accent)')+'"/>'+
      '<text x="'+(PAD+i*bw+bw/2).toFixed(1)+'" y="'+(H-6)+'" font-size="10" text-anchor="middle" fill="var(--muted)">'+esc(r[labelKey])+'</text>'});
  return '<svg viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none" role="img" aria-label="Aylık grafik" style="width:100%;height:'+H+'px;display:block"><line x1="0" x2="'+W+'" y1="'+z.toFixed(1)+'" y2="'+z.toFixed(1)+'" stroke="var(--line)"/>'+h+'</svg>';
}

/* ================= Panel ================= */
/* İlk açılış: veri yoksa doğrudan başlanabilecek üç yol. */
function welcomeView(){
  const step=(t,d,btn)=>'<div class="wstep"><div class="grow"><b>'+t+'</b><div class="row-s">'+d+'</div></div>'+btn+'</div>';
  return (window.SSVitrin?SSVitrin.html(null):'')+'<div class="card welcome shizu-hos"><i class="shizu-fok" aria-hidden="true"></i><h3>StokShizu’ya hoş geldiniz</h3>'+(SSDil.secili()==='tr'?'<button class="linkbtn" data-a="dilen" lang="en">Use in English (beta)</button>':'')+SEKU.first()+'<p class="row-s">Stoğunuzu nasıl başlatmak istersiniz?</p>'+
    step('Ürünleri tek tek ekleyin','Barkod okutarak ya da elle; açılış stoğunu aynı ekranda girebilirsiniz.','<button class="btn primary" data-a="newitem">İlk ürünü ekle</button>')+
    step('Excel listenizi aktarın','Mevcut ürün listeniz varsa tek seferde içeri alın. Önce şablonu indirebilirsiniz.','<div class="wbtns"><label class="btn">Dosya seç<input type="file" id="fx" accept=".xlsx,.csv" hidden></label><button class="btn" data-a="tmpl">Şablon</button></div>')+
    step('Yedekten devam edin','Başka bir cihazdan ya da eski kurulumdan aldığınız yedek kodunu yapıştırın.','<button class="btn" data-a="rscode">Koddan geri yükle</button>')+
    (window.SSKitap?step('Önce okumak isterseniz','Resimli kullanım kılavuzu: sayfaları kitap gibi çevrilir; her bölümden ilgili ekrana geçilir.','<button class="btn" data-a="guide" data-v="0">'+phI('book')+' Kılavuzu aç</button>'):'')+
    '</div><p class="row-s" style="margin:10px 2px 0">Mağaza adı, KDV oranı ve döviz kurları Ayarlar’dadır. Kurlar internet varken otomatik güncellenir.</p>';
}
const chgPill=(cur,prev)=>{const d=prev!==0?(cur-prev)/Math.abs(prev)*100:(cur>0?100:cur<0?-100:0),dir=Math.abs(d)<0.5?'flat':cur>=prev?'up':'down';return '<span class="chg '+dir+'">'+(dir==='up'?'▲':dir==='down'?'▼':'—')+' %'+Math.abs(d).toLocaleString('tr-TR',{maximumFractionDigits:1})+'</span>'};
const ddmm=k=>{const p=k.split('-');return p[2]+'.'+p[1]};
const CAT_COL=['var(--c1)','var(--c2)','var(--c3)','var(--c4)','var(--c5)'];
function catSplit(){
  const by={};let tot=0;
  active().forEach(it=>{const q=Math.max(0,IDX.tot[it.sku]||0),v=q*avgC(it.sku);if(!v)return;const c=it.cat||'Genel';by[c]=(by[c]||0)+v;tot+=v});
  const ks=Object.keys(by).sort((a,b)=>by[b]-by[a]),items=ks.slice(0,5).map((k,i)=>({label:k,value:by[k],color:CAT_COL[i]}));
  if(ks.length>5)items.push({label:'Diğer ('+(ks.length-5)+')',value:ks.slice(5).reduce((s,k)=>s+by[k],0),color:'var(--cx)'});
  return {items,tot};
}
function healthHtml(){
  const c=IDX.counts,t=c.ok+c.low+c.out;
  const it=[{label:'Yeterli',value:c.ok,color:'var(--green)',i:'✓'},{label:'Kritik',value:c.low,color:'var(--amber)',i:'!'},{label:'Tükendi',value:c.out,color:'var(--red)',i:'×'}];
  return '<div class="health"><div class="panel-h" style="margin:0"><h4>Stok sağlığı</h4><small>'+t+' aktif ürün</small></div>'+
    '<div class="stk">'+(t?it.filter(x=>x.value).map(x=>'<i style="flex:'+x.value+';background:'+x.color+'" tabindex="0" data-tip="'+esc(JSON.stringify({t:x.label,r:[[x.color,'%'+Math.round(x.value/t*100),x.value+' ürün']]}))+'"></i>').join(''):'<i class="empty" style="flex:1"></i>')+'</div>'+
    '<div class="hrow">'+it.map(x=>'<div><span class="st-i" style="background:'+x.color+'">'+x.i+'</span>'+x.label+' <b class="num">'+x.value+'</b></div>').join('')+'</div></div>';
}
/* Panel bölümü güvenli çizim: bir bölüm hata verirse yalnızca o bölümün yerine kısa bir uyarı çıkar, panelin geri kalanı çalışır. */
function sf(fn,label){try{return fn()||''}catch(e){console.error(e);logErr(e);return '<div class="card warn sec-err"><b>'+esc(label)+' bölümü şu an gösterilemedi.</b><div class="row-s">Verileriniz güvende; panelin geri kalanı çalışıyor. Sorun sürerse Ayarlar → Sağlık bölümündeki hata kaydını iletin.</div></div>'}}
function homeView(){
  if(!ready)return '<div class="loading">'+tbI()+'Veriler yükleniyor…</div>';
  if(!IDX.list.length)return welcomeView();
  let units=0,cost=0;
  IDX.list.forEach(it=>{if(it.active===false)return;const q=IDX.tot[it.sku]||0;units+=q;cost+=Math.max(0,q)*avgC(it.sku)});
  let h='';
  if(!fsMode()){
    const lb=D.cfg.lastBackup,days=lb?Math.floor((Date.now()-lb)/864e5):null;
    const first=D.moves.length?D.moves[0].ts:Date.now(),worth=D.moves.length>=20||Date.now()-first>864e5||IDX.list.length>=10;
    if(worth&&(days==null||days>=7&&!SSHatirlat.settings(D).yedek))h+='<div class="card warn has-art">'+artStatus('yedek','Yedek')+'<div><b>'+(days==null?'Hiç yedek alınmamış.':'Son yedek '+days+' gün önce.')+'</b><div class="row-s">Veriler yalnızca bu telefonda, uygulamanın içinde duruyor; uygulama silinirse veya verisi temizlenirse kaybolur. Yedek kodunu kopyalayıp WhatsApp’ta kendinize gönderin.</div><div class="btn-row"><button class="btn primary" data-a="bkcode">Yedek kodu oluştur</button></div></div></div>';
  }
  const miss=missingRates();
  if(miss.length)h+='<div class="card warn"><b>Kur bilgisi yok: '+miss.join(', ')+'</b><div class="row-s">Bu para birimindeki ürünlerin TL fiyatı hesaplanamıyor. İnternete bağlanıp kurları güncelleyin ya da elle girin.</div><div class="btn-row"><button class="btn" data-a="ratefetch">Kurları güncelle</button><button class="btn" data-a="gorates">Elle gir</button></div></div>';
  if(IDX.neg.length)h+='<div class="card warn"><b>Stok tutarsızlığı: '+IDX.neg.length+' ürün eksiye düştü.</b><div class="row-s">Sayım hareketiyle düzeltin.</div><div class="btn-row"><button class="btn" data-a="bell">İncele</button></div></div>';
  const now=Date.now(),t0d=new Date();t0d.setHours(0,0,0,0);const t0=t0d.getTime(),ps=(a,b)=>C.periodSum(D,IDX,a,b);
  const today=ps(t0,now),yest=ps(t0-864e5,t0-1);
  const moS=new Date(t0d.getFullYear(),t0d.getMonth(),1).getTime(),pmoS=new Date(t0d.getFullYear(),t0d.getMonth()-1,1).getTime();
  const mo=ps(moS,now),pmo=ps(pmoS,Math.min(moS-1,pmoS+(now-moS)));
  const d30=C.revenueDaily(D,IDX,30,now),cs=K.summary(D,now);
  const dayNo=Math.round((t0-moS)/864e5)+1,moDays=d30.slice(-dayNo);
  h+='<div class="dash">';
  let B='';const SEC=[];
  // Bir bölüm birden çok kart üretebilir; aralarındaki <\!--sec:kimlik:başlık--> işaretleri onları ayrı bölümlere böler.
  const cut=(id,t)=>{if(!B)return;const pp=B.split(/<\!--sec:([a-z0-9]+):([^>]*?)-->/);if(pp[0])SEC.push({id,t,h:pp[0]});for(let i=1;i<pp.length;i+=3)if(pp[i+2])SEC.push({id:pp[i],t:pp[i+1],h:pp[i+2]});B=''};
  const bizChg=chgPill(today.gross,yest.gross)+' <span class="row-s">dün '+cf0.format(yest.gross)+'</span>'+
    '<div class="row-s" style="margin-top:6px">Brüt kâr <b'+(today.profit<0?' style="color:var(--red)"':'')+'>'+cf0.format(today.profit)+'</b> · <b>'+fq(today.cnt)+'</b> adet net satış</div>'+shiftNote(t0,now);
  B+=sf(()=>komutaHtml(now,today,mo),'Özet');cut('ozet','Özet ve yapılacaklar');
  if(window.SSServisUI)B+=sf(()=>SSServisUI.card(),'Servis');cut('servis','Servistekiler');
  if(window.SSVitrin)B+=sf(()=>SSVitrin.html({today:cf0.format(today.gross),chg:bizChg,health:healthHtml()}),'Vitrin');
  else B+='<div class="card hero2"><div class="hi"><small>Bugünkü ciro · KDV dahil</small><div class="big num">'+cf0.format(today.gross)+'</div><div>'+bizChg+'</div></div>'+healthHtml()+'</div>';cut('vitrin','Vitrin');
  if(MOD('borc')){B+=sf(()=>debtPanelHtml(now,cost,mo),'Borç kapanışı');cut('borc','Borç kapanışı')}
  else{B+=sf(()=>idleCardHtml({remaining:0},now),'Rafta bekleyen para');cut('bekleyen','Rafta bekleyen para')}
  B+=sf(starsCardHtml,'Satış takımyıldızı');cut('yildiz','Satış takımyıldızı');
  B+=sf(insightPanelHtml,'Öneriler');cut('ongoru','Bugün ne yapmalıyım?');
  B+=sf(smartCardHtml,'Akıllı öneriler');cut('akilli','Akıllı öneriler');
  B+='<div class="tiles">'+
    '<div class="card tile"><div class="l">Bu ay ciro</div><div class="v num">'+cf0.format(mo.gross)+'</div><div class="d">'+chgPill(mo.gross,pmo.gross)+' geçen ayın aynı dönemine göre</div>'+CH.spark(moDays.map(d=>d.v),'var(--c1)')+'</div>'+
    '<div class="card tile"><div class="l">Stok değeri</div><div class="v num">'+cf0.format(cost)+'</div><div class="d"><b>'+fq(units)+'</b> adet · ortalama maliyetle</div>'+'<div class="d">'+IDX.list.filter(it=>it.active!==false).length+' aktif ürün</div></div>'+
    '<button class="card tile" data-a="tab" data-v="cari"><div class="l">Alacaklarımız</div><div class="v num">'+cf0.format(cs.recv)+'</div><div class="d">'+cs.nRecv+' cari'+(cs.overdue>0?' · <b class="overdue">'+cf0.format(cs.overdue)+' vadesi geçti</b>':'')+'</div></button>'+
    '<button class="card tile" data-a="tab" data-v="cari"><div class="l">Borçlarımız</div><div class="v num">'+cf0.format(cs.pay)+'</div><div class="d">'+cs.nPay+' cariye'+(cs.overduePay>0?' · <b class="overdue">'+cf0.format(cs.overduePay)+' vadesi geçti</b>':'')+'</div></button></div>';
  cut('kutular','Özet kutuları');B+=sf(()=>orbitCardHtml(now),'Stok yörüngesi');cut('yorunge','Stok yörüngesi');B+=sf(()=>mdialCardHtml(now),'Gün gün satış');cut('kadran','Gün gün satış');
  B+='<div class="card panel s8"><div class="panel-h"><h4>Son 30 gün</h4><button class="btn" data-a="gorep" data-v="trend">Ciro trendi</button></div>'+
    CH.area({data:d30.map(d=>({x:ddmm(d.k),t:fmtDateTr(d.k),v:{g:d.v,p:d.p}})),series:[{key:'g',label:'Ciro (KDV dahil)',color:'var(--c1)'},{key:'p',label:'Brüt kâr',color:'var(--c2)'}],fmt:v=>cf0.format(v),h:200,w:500,label:'Son 30 günün cirosu ve brüt kârı'})+'</div>';
  cut('son30','Son 30 gün');
  const cat=catSplit();
  B+='<div class="card panel s4"><div class="panel-h"><h4>Stok dağılımı</h4><small>kategoriye göre</small></div>'+(cat.tot?CH.donut({items:cat.items,center:CH.compact(cat.tot)+' ₺',sub:'stok değeri',fmt:v=>cf0.format(v),label:'Stok değerinin kategorilere dağılımı'}):'<div class="row-s">Stokta ürün yok.</div>')+'</div>';
  cut('dagilim','Stok dağılımı');
  const hd=C.revenueDaily(D,IDX,112,now);
  B+='<div class="card panel s7"><div class="panel-h"><h4>Satış yoğunluğu</h4><small>son 16 hafta · günlük ciro</small></div>'+CH.heat(hd.map(d=>({k:d.k,v:d.v,t:new Date(d.k+'T12:00:00').toLocaleDateString('tr-TR',{weekday:'long',day:'numeric',month:'long'})})),{name:'Ciro',fmt:v=>cf0.format(v),label:'Son 16 haftanın günlük satış yoğunluğu'})+'</div>';
  cut('yogunluk','Satış yoğunluğu');
  const top=soldRows(30).filter(x=>x.n>0).slice(0,6);
  B+='<div class="card panel s5"><div class="panel-h"><h4>En çok satanlar</h4><small>son 30 gün · net adet</small></div>'+(top.length?CH.hbars(top.map(x=>({label:x.it.model,sub:[x.it.brand,vtxt(x.it)].filter(Boolean).join(' · ')||x.it.sku,value:x.n,text:fq(x.n)+' '+(x.it.unit||'Adet'),act:'open',v:x.it.sku})),{name:'Net satış'}):'<div class="row-s">Son 30 günde satış yok.</div>')+'</div>';
  cut('encok','En çok satanlar');
  const ro=C.reorder(D,IDX).filter(r=>r.sug>0);
  B+='<div class="s6"><h2>Stoğu azalanlar</h2>';
  if(!IDX.alerts.length)B+='<div class="card empty">Tüm ürünler stok uyarısı seviyesinin üstünde.</div>';
  else B+='<div class="list">'+IDX.alerts.slice(0,5).map(it=>{const t=IDX.tot[it.sku]||0;
      return '<button class="row" data-a="open" data-v="'+esc(it.sku)+'"><div class="row-h"><div class="grow"><div class="row-t">'+esc(label(it))+'</div><div class="row-s">'+esc(it.sku)+' · uyarı '+fq(it.min||0)+'</div></div><div class="qty num"><b>'+fq(t)+'</b><span class="u">'+esc(it.unit||'Adet')+'</span><br>'+pill(it)+'</div></div></button>'}).join('')+'</div>';
  if(IDX.alerts.length>5||ro.length)B+='<div class="btn-row">'+(IDX.alerts.length>5?'<button class="btn" data-a="bell">Tüm uyarılar ('+IDX.alerts.length+')</button>':'')+(ro.length?'<button class="btn" data-a="gorep" data-v="reorder">Sipariş önerisi ('+ro.length+')</button>':'')+'</div>';
  B+='</div>';cut('azalan','Stoğu azalanlar');
  B+='<div class="s6"><h2>Son hareketler</h2>';
  B+=IDX.desc.length?'<div class="list">'+IDX.desc.slice(0,5).map(txRow).join('')+'</div>':'<div class="card empty">Henüz hareket yok.</div>';
  B+='</div>';cut('hareket','Son hareketler');
  h+=panelAssemble(SEC)+'</div>';
  return h;
}
/* ---------- Çizimler (js/cizim.js) ---------- */
const ART=window.SSArt;
function tbI(){return window.SSArt?SSArt.tourbillon():''}
const artStatus=(k,l)=>ART?'<div class="cz-wrap">'+ART.status(k,l)+'</div>':'';
/* ---------- Satış takımyıldızları: her satış (belge) bir yıldız; son 6 ay ---------- */
let starCache={idx:null,v:null};
function salesMonths(n){
  if(starCache.idx===IDX&&starCache.v)return starCache.v;
  n=n||6;const d=new Date(),keys=[];
  for(let i=0;i<n;i++){const t=new Date(d.getFullYear(),d.getMonth()-i,1);keys.push(t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0'))}
  const by={};keys.forEach(k=>{by[k]={}});
  for(const m of D.moves){
    if(!C.isSale(m)||!(m.q>0)||m.up==null||m.rev||IDX.revOf[m.id])continue;
    const k=ymOf(m.ts);if(!by[k])continue;
    const id=m.doc||m.id,x=by[k][id]||(by[k][id]={id,ts:m.ts,amt:0});x.amt+=m.q*m.up;if(m.ts<x.ts)x.ts=m.ts;
  }
  let max=1;keys.forEach(k=>Object.values(by[k]).forEach(x=>{if(x.amt>max)max=x.amt}));
  const v=keys.map(k=>{const [y,mm]=k.split('-').map(Number),sales=Object.values(by[k]);return {ym:k,label:AYLAR[mm-1]+(y!==d.getFullYear()?' '+y:'')+' · '+sales.length,sales,max}});
  starCache={idx:IDX,v};return v;
}
function starsCardHtml(){
  if(!ART)return '';
  const ms=salesMonths(),cur=ms[0],tot=cur.sales.reduce((a,x)=>a+x.amt,0);
  let h='<div class="card panel s12 cl-card"><div class="panel-h"><h4>'+phI('star')+' '+AYLAR[new Date().getMonth()]+' takımyıldızı</h4><small>her satış bir yıldız · büyüklüğü tutarı</small></div>';
  h+=cur.sales.length?ART.constellation(cur.sales,{w:640,h:220,maxAmt:cur.max,label:cur.sales.length+' satışın takımyıldızı'}):'<div class="cz-cl cl-empty"><span>Bu ay henüz yıldız yok. İlk satış ilk yıldızı yakar.</span></div>';
  h+='<div class="cl-legend"><span><b>'+cur.sales.length+'</b> yıldız · <b>'+cf0.format(tot)+'</b></span>'+ms.slice(1,5).filter(m=>m.sales.length).map(m=>'<span>'+esc(m.label.replace(' · ',' · '))+' yıldız</span>').join('')+(window.SSHikaye?'<button class="btn" data-a="story" data-v="'+ymOf(Date.now())+'">'+phI('sparkle')+' Ayın hikâyesi</button>':'')+'</div></div>';
  return h;
}
/* ================= Ay sonu hikâyesi (js/hikaye.js oynatıcısı) =================
 * Ayın satışları takımyıldız olarak, satış/kâr, borçtan kapanan kısım (Ay evresiyle), en çok satan ürün,
 * en yüksek satış ve gelecek ayın taksitleri; son sayfada 1080×1920 görsel olarak kaydet / paylaş. */
const prevYm=now=>{const d=new Date(now);return ymOf(new Date(d.getFullYear(),d.getMonth()-1,15).getTime())};
let storySt=null;
function storyData(ym){return BR&&BR.monthStory?BR.monthStory(C,K,D,IDX,ym,Date.now(),{rate:c=>C.rate(D,c)}):null}
const pctTxt0=v=>(v>0?'+':'')+Math.round(v*100)+'%';
function storyOpen(ym){
  if(!window.SSHikaye){toast('Hikâye bu sürümde açılamadı.');return}
  const s=storyData(ym);if(!s){toast('Bu ay için hikâye yok.');return}
  storySt=s;const u='hk'+Date.now()+'-',M=ymLabel(ym),mon=AYLAR[+ym.split('-')[1]-1];
  const fl=(k,v)=>'<b class="num" data-flip="'+u+k+'">'+v+'</b>';
  // kalabalık ayda en büyük 60 satış (yıldızlar üst üste binmesin)
  const sales=(s.list.length>60?s.list.slice().sort((a,b)=>b.amt-a.amt).slice(0,60):s.list).map(x=>({id:x.id,ts:x.ts,amt:x.amt})),max=Math.max(1,...sales.map(x=>x.amt));
  const slides=[];
  // 1) Kapak: takımyıldız
  slides.push({cls:'hk-cover',html:'<small class="hk-k">Ayın hikâyesi</small><h2>'+esc(M)+'</h2>'+
    (sales.length&&ART?'<div class="hk-cl">'+ART.constellation(sales,{w:360,h:300,maxAmt:max,label:sales.length+' satışın takımyıldızı'})+'</div>':'<div class="hk-cl hk-empty">'+(ART?ART.status('sepet','Satış yok'):'')+'</div>')+
    '<p>'+(sales.length?'<b>'+s.list.length+'</b> satış'+(s.list.length>sales.length?', en büyük <b>'+sales.length+'</b> tanesi yıldız oldu.':', <b>'+sales.length+'</b> yıldız.')+' Yıldızın büyüklüğü satış tutarı.':'Bu ay satış kaydı yok.')+(s.partial?'<br><small>Ay henüz bitmedi: bugüne kadarki durum.</small>':'')+'</p>'});
  // 2) Satış ve kâr
  const ch=s.change.gross;
  slides.push({cls:'hk-sales',html:'<small class="hk-k">'+esc(mon)+' satışları</small><div class="hk-big">'+fl('ciro',cf0.format(s.sales.gross))+'<span>ciro</span></div>'+
    '<div class="hk-two"><div>'+fl('kar',cf0.format(s.sales.profit))+'<span>brüt kâr</span></div><div>'+fl('adet',fq(s.sales.cnt))+'<span>ürün satıldı</span></div></div>'+
    (ch!=null?'<p class="hk-cmp '+(ch>=0?'up':'down')+'">Geçen ayın aynı dönemine göre <b>'+pctTxt0(ch)+'</b></p>':'')+
    (s.bestDay?'<p>En hareketli gün: <b>'+s.bestDay.day+' '+esc(mon)+'</b> · '+cf0.format(s.bestDay.amt)+'</p>':'')});
  // 3) Borç
  if(s.debt){const d=s.debt;
    slides.push({cls:'hk-debt',html:'<small class="hk-k">Borç</small>'+(ART?'<div class="hk-moon">'+ART.moon(d.pctEnd)+'</div>':'')+
      '<div class="hk-big">'+fl('odenen',cf0.format(d.paid))+'<span>bu ay ödendi</span></div>'+
      '<div class="hk-prog"><i style="--a:'+(d.pctStart*100).toFixed(1)+'%;--b:'+(d.pctEnd*100).toFixed(1)+'%"></i></div>'+
      '<p>Borcun kapanan kısmı <b>%'+Math.round(d.pctStart*100)+'</b> → <b>%'+Math.round(d.pctEnd*100)+'</b>'+(d.pctEnd>d.pctStart?' · Ay biraz daha doldu.':'')+'</p><p>Kalan: <b>'+cf0.format(d.remaining)+'</b></p>'});
  }
  // 4) En çok satan ürün
  if(s.top&&D.items[s.top.sku]){const it=D.items[s.top.sku],ph=photosOf(it)[0];
    slides.push({cls:'hk-top',html:'<small class="hk-k">Ayın yıldızı</small><div class="hk-watch">'+(ph?phImg(ph,'hk-ph'):typeOfIt(it)?ART.watchSvg(typeOfIt(it),esc(it.model)):catSvg(it))+'</div>'+
      '<h3>'+esc([it.brand,it.model].filter(Boolean).join(' '))+'</h3><p><b>'+fq(s.top.q)+'</b> adet · '+cf0.format(s.top.gross)+'</p><small>En çok satan ürün</small>'});
  }
  // 5) En yüksek satış
  if(s.best){const b=s.best,names=b.skus.map(k=>D.items[k]?D.items[k].model:k).slice(0,3);
    slides.push({cls:'hk-best',html:'<small class="hk-k">En yüksek satış</small><div class="hk-big">'+fl('enyuksek',cf0.format(b.amt))+'<span>'+esc(dfl.format(b.ts))+(b.no?' · '+esc(b.no):'')+'</span></div>'+
      '<ul class="hk-list">'+names.map(n=>'<li>'+phI('package')+esc(n)+'</li>').join('')+(b.skus.length>3?'<li>+'+(b.skus.length-3)+' ürün</li>':'')+'</ul>'});
  }
  // 6) Kapanış
  const nx=s.next;
  slides.push({cls:'hk-end',dur:9000,html:'<small class="hk-k">Sırada</small><h3>'+(nx?'Gelecek ay <b>'+nx.n+'</b> taksit · '+cf0.format(nx.amt):'Gelecek ay için planlı taksit yok')+'</h3>'+
    (nx?'<p>İlki '+esc(dfl.format(nx.first))+'</p>':'')+'<p class="hk-sign">'+esc(D.cfg.company||'StokShizu')+'</p>'+
    '<div class="hk-acts"><button class="btn primary" data-hk-act="save" data-a="storysave" data-v="1">'+phI('download-simple')+' Görsel olarak kaydet</button>'+
    '<button class="btn" data-hk-act="share" data-a="storysave" data-v="">'+phI('share-network')+' Paylaş</button>'+
    '<button class="btn" data-hk-act="re" data-a="story" data-v="'+esc(ym)+'">Baştan izle</button></div>'});
  SSHikaye.open({slides,title:esc(M),label:M+' hikâyesi'});
  try{localStorage.setItem('hmstock-hikaye-goruldu',ym)}catch(e){}
}
/** 1080×1920 özet görsel (hikâye paylaşımına uygun dikey). */
function storyCanvas(s){
  const W=1080,H=1920,cv=document.createElement('canvas');cv.width=W;cv.height=H;const g=cv.getContext('2d');
  const cs=getComputedStyle(document.documentElement),acc=(cs.getPropertyValue('--lime')||'#8F82FF').trim()||'#8F82FF';
  const bg=g.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#0b0d18');bg.addColorStop(1,'#05060a');g.fillStyle=bg;g.fillRect(0,0,W,H);
  const gl=g.createRadialGradient(W*.8,H*.12,10,W*.8,H*.12,700);gl.addColorStop(0,acc+'33');gl.addColorStop(1,'transparent');g.fillStyle=gl;g.fillRect(0,0,W,H);
  let sd=11;const rnd=()=>{sd=(sd*16807)%2147483647;return sd/2147483647};
  g.fillStyle='#fff';for(let i=0;i<160;i++){g.globalAlpha=.15+rnd()*.4;g.beginPath();g.arc(rnd()*W,rnd()*H,.6+rnd()*1.6,0,7);g.fill()}g.globalAlpha=1;
  const F='"DM Sans", Geist, system-ui, sans-serif',M=ymLabel(s.ym);
  g.fillStyle=acc;g.font='600 34px '+F;g.textAlign='left';g.fillText('AYIN HİKÂYESİ',90,150);
  g.fillStyle='#fff';g.font='700 104px '+F;g.fillText(M,90,262);
  // takımyıldız
  const L=s.list.length>60?s.list.slice().sort((a,b)=>b.amt-a.amt).slice(0,60):s.list;
  if(ART&&L.length){const pts=ART.starsOf(L.slice().sort((a,b)=>a.ts-b.ts),Math.max(1,...L.map(x=>x.amt))),X=90,Y=320,w=900,h=520;
    g.strokeStyle=acc;g.globalAlpha=.55;g.lineWidth=2.4;g.beginPath();ART.mstEdges(pts,w,h).forEach(([a,b])=>{g.moveTo(X+pts[a].x*w,Y+pts[a].y*h);g.lineTo(X+pts[b].x*w,Y+pts[b].y*h)});g.stroke();g.globalAlpha=1;
    pts.forEach(p=>{const x=X+p.x*w,y=Y+p.y*h,R=4+p.r*12;const rg=g.createRadialGradient(x,y,0,x,y,R*2);rg.addColorStop(0,acc+'aa');rg.addColorStop(1,acc+'00');g.fillStyle=rg;g.beginPath();g.arc(x,y,R*2,0,7);g.fill();
      g.fillStyle='#fff';g.beginPath();g.moveTo(x,y-R);g.quadraticCurveTo(x,y,x+R,y);g.quadraticCurveTo(x,y,x,y+R);g.quadraticCurveTo(x,y,x-R,y);g.quadraticCurveTo(x,y,x,y-R);g.fill()});
  }
  g.fillStyle='rgba(255,255,255,.7)';g.font='400 34px '+F;g.fillText(s.list.length+' satış'+(s.list.length>60?' · en büyük 60 tanesi yıldız':' · her yıldız bir satış'),90,900);
  const row=(y,l,v,c)=>{g.fillStyle='rgba(255,255,255,.6)';g.font='500 36px '+F;g.fillText(l,90,y);g.fillStyle=c||'#fff';g.font='700 64px '+F;g.fillText(v,90,y+74)};
  rrect(g,60,950,960,2,1);g.fillStyle='rgba(255,255,255,.12)';g.fill();
  row(1040,'Ciro',cf0.format(s.sales.gross));
  g.save();g.translate(540,0);row(1040,'Brüt kâr',cf0.format(s.sales.profit),acc);g.restore();
  row(1220,'Satılan ürün',fq(s.sales.cnt)+' adet');
  if(s.best){g.save();g.translate(540,0);row(1220,'En yüksek satış',cf0.format(s.best.amt));g.restore()}
  let y=1400;
  if(s.debt){const d=s.debt;g.fillStyle='rgba(255,255,255,.6)';g.font='500 36px '+F;g.fillText('Borç: bu ay '+cf0.format(d.paid)+' ödendi',90,y);
    rrect(g,90,y+30,900,28,14);g.fillStyle='rgba(255,255,255,.12)';g.fill();
    rrect(g,90,y+30,Math.max(28,900*d.pctEnd),28,14);g.fillStyle=acc;g.fill();
    rrect(g,90,y+30,Math.max(28,900*d.pctStart),28,14);g.fillStyle='rgba(255,255,255,.35)';g.fill();
    g.fillStyle='#fff';g.font='700 52px '+F;g.fillText('%'+Math.round(d.pctStart*100)+' → %'+Math.round(d.pctEnd*100)+' kapandı',90,y+130);y+=210}
  if(s.top&&D.items[s.top.sku]){const it=D.items[s.top.sku];g.fillStyle='rgba(255,255,255,.6)';g.font='500 36px '+F;g.fillText('Ayın yıldızı',90,y);
    g.fillStyle='#fff';g.font='700 50px '+F;wrapText(g,[it.brand,it.model].filter(Boolean).join(' '),900).slice(0,2).forEach((l,i)=>g.fillText(l,90,y+66+i*60));}
  g.fillStyle=acc;g.font='700 40px '+F;g.fillText(D.cfg.company||'StokShizu',90,H-110);
  return cv;
}
async function storySave(save){
  if(!storySt)return;const cv=storyCanvas(storySt);const b=await new Promise(r=>cv.toBlob(r,'image/jpeg',.92));if(!b){toast('Görsel hazırlanamadı.');return}
  const name='hikaye-'+storySt.ym+'.jpg';
  if(!save&&TEL()){const r=await SSTelefon.shareBlob(name,b);if(!r.ok)toast('Paylaşılamadı: '+(r.error||'bilinmeyen hata'));return}
  if(!save&&navigator.canShare){const f=new File([b],name,{type:'image/jpeg'});if(navigator.canShare({files:[f]})){try{await navigator.share({files:[f],title:ymLabel(storySt.ym)+' hikâyesi'});return}catch(e){if(e&&e.name==='AbortError')return}}}
  await saveBlob(name,b);if(!save)toast('Paylaşım bu cihazda yok; görsel indirildi.');
}
function storyStripHtml(){
  if(!window.SSHikaye||!BR||!BR.monthStory)return '';
  const d=new Date(),ms=[];for(let i=0;i<6;i++){const t=new Date(d.getFullYear(),d.getMonth()-i,15);ms.push(ymOf(t.getTime()))}
  return '<div class="hk-strip" role="group" aria-label="Ay hikâyeleri">'+ms.map((ym,i)=>'<button class="hk-ring'+(i===1?' new':'')+'" data-a="story" data-v="'+ym+'"><span>'+AYLAR[+ym.split('-')[1]-1].slice(0,3)+'</span><small>'+(i===0?'bu ay':ym.split('-')[0])+'</small></button>').join('')+'</div>';
}
/** Borç %25 / %50 / %75 / %100 eşiğini geçince bir kez Ay kutlaması (bu cihazda görülen son oran saklanır). */
const ESIK_KEY='hmstock-borc-esik';
const ESIK_TXT={0.25:['Borcun dörtte biri kapandı','Ay ilk dördünde. Böyle devam!'],0.5:['Yarısı bitti!','Ay yarım: borcun yarısı geride kaldı.'],0.75:['Son çeyrek','Dolunaya az kaldı.'],1:['Borç bitti! Tebrikler','Dolunay: bütün borç kapandı.']};
function milestoneCheck(){
  if(!ART||!MOD('borc'))return;
  const o=debtOv();if(!(o.incurred>0))return;
  // Saklanan: kutlanmış en yüksek eşik. Kayıt iptal edilip geri alınınca oran eşiğin altına inip çıksa da tekrar kutlanmaz;
  // ancak borç ciddi artarsa (oran kutlanan eşiğin %20 altına inerse) eşik sıfırlanır, yeniden geçilince yine kutlanır.
  const floorM=p=>ART.MILESTONES.filter(x=>p>=x-1e-9).pop()||0,save=top=>{try{localStorage.setItem(ESIK_KEY,JSON.stringify({top}))}catch(e){}};
  let st=null;try{st=JSON.parse(localStorage.getItem(ESIK_KEY)||'null')}catch(e){}
  const reached=floorM(o.pct);
  if(st==null){save(reached);return}                         // ilk açılış: o anki durum kutlanmaz
  let top=typeof st==='number'?floorM(st):(+st.top||0);       // eski sürüm oranı saklıyordu
  if(o.pct<top-.2)top=reached;
  save(Math.max(top,reached));
  if(reached<=top)return;
  const m=reached;
  const t=ESIK_TXT[m];
  const el=document.createElement('div');el.className='cel';el.setAttribute('role','dialog');el.setAttribute('aria-label',t[0]);
  el.innerHTML='<div class="cel-c"><div class="cel-m">'+ART.moon(m)+'</div><small>%'+Math.round(m*100)+' kapandı</small><h3>'+t[0]+'</h3><p>'+t[1]+'</p><div class="cel-k"><span>Kalan <b>'+cf0.format(o.remaining)+'</b></span><span>Ödenen <b>'+cf0.format(o.paid)+'</b></span></div><button class="btn primary" data-a="celok">Devam</button></div>';
  document.body.appendChild(el);requestAnimationFrame(()=>el.classList.add('on'));
  setTimeout(()=>{if(window.SSFx)SSFx.burst(innerWidth/2,innerHeight*.38,true)},450);
  duyu('hedef');
}
/* Bu ayın satış hedefi tamamlanınca bir kez kutlanır (ay başına bir kez; ilk açılışta tamamsa sessizce işaretlenir). */
const HEDEF_KEY='hmstock-hedef-tamam';
function targetCheck(){
  const t=MOD('borc')?salesTgt(Date.now()):null;if(!t)return;const ym=ymOf(Date.now());let st=null;try{st=localStorage.getItem(HEDEF_KEY)}catch(e){}
  if(!t.done||st===ym)return;
  try{localStorage.setItem(HEDEF_KEY,ym)}catch(e){}
  toast('Bu ayın satış hedefi tamamlandı: '+t.sold+' ürün, '+cf0.format(t.earned)+' kâr. Bundan sonrası borcu daha hızlı kapatır.',6000);
  duyu('hedef');if(window.SSFx)setTimeout(()=>SSFx.burst(innerWidth/2,innerHeight*.3,true),200);
}
/* ---------- Komuta kartı: işletmenin durumu tek bakışta, bugün yapılacaklar ve sık işlemler ---------- */
function komutaHtml(now,today,mo){
  const o=debtOv(now),ps=planSum(now),d=new Date(now),hr=d.getHours();
  const hi=hr<5?'İyi geceler':hr<12?'Günaydın':hr<18?'İyi günler':'İyi akşamlar';
  const next=ps.list.find(p=>p.st!=='odendi');
  const todo=[];
  o.suspect.slice(0,1).forEach(x=>todo.push({cls:'warn',ic:'warning-circle',t:'Ters girilmiş borç kaydı',s:partyName(x.party)+' · '+cf0.format(x.amt),a:'debtflip',v:x.id,l:'Düzelt'}));
  const borc=MOD('borc'),tg=borc?salesTgt(now):null;
  if(tg&&tg.unit.v>0&&tg.left>0)todo.push({cls:'',ic:'package',t:'Bu ay taksit için <b>'+tg.left+' ürün</b> daha satış',s:'ay sonuna '+tg.daysLeft+' gün',a:'qsale',v:'',l:'Sat'});
  else if(tg&&tg.done)todo.push({cls:'ok',ic:'check-circle',t:'Bu ayın satış hedefi tamam',s:cf0.format(tg.earned)+' brüt kâr',a:'',v:'',l:''});
  if(d.getDate()<=7&&todo.length<4){const pym=prevYm(now);let seen='';try{seen=localStorage.getItem('hmstock-hikaye-goruldu')||''}catch(e){}
    if(seen!==pym&&window.SSHikaye)todo.push({cls:'',ic:'sparkle',t:'<b>'+AYLAR[+pym.split('-')[1]-1]+'</b> hikâyesi hazır',s:'ayın satışları, '+(borc?'borç ve ':'')+'en çok satan ürün',a:'story',v:pym,l:'İzle'})}
  let h='<div class="card kmt">'+(ART?'<div class="kmt-sky" aria-hidden="true">'+ART.dayScene(hr,640)+'</div>':'')+'<div class="kmt-h"><div><small>'+esc(hi)+(D.cfg.company?' · '+esc(D.cfg.company):'')+'</small><b>'+d.toLocaleDateString('tr-TR',{weekday:'long',day:'numeric',month:'long'})+'</b></div>'+
    '<div class="btn-row tight"><button class="btn kmt-mic" data-a="voice" title="Sesli komut (Ctrl M)" aria-label="Sesli komut">'+MIC_SVG+'</button><button class="btn" data-a="palette" title="Ara (Ctrl K)">'+phI('magnifying-glass')+'<span>Ara</span></button></div></div>';
  const kp=(l,v,s,cls,act,art)=>'<'+(act?'button data-a="'+act[0]+'" data-v="'+esc(act[1]||'')+'"':'div')+' class="kmt-k'+(cls?' '+cls:'')+'">'+(art||'')+'<small>'+l+'</small><b class="num" data-flip="km-'+esc(l)+'">'+v+'</b><span>'+s+'</span></'+(act?'button':'div')+'>';
  h+='<div class="kmt-g">'+
    kp('Bugün satış',cf0.format(today.gross),fq(today.cnt)+' adet · kâr '+cf0.format(today.profit),'',['tab','tx'])+
    kp('Bu ay kâr',cf0.format(mo.profit),'ciro '+cf0.format(mo.gross),mo.profit<0?'bad':'',['gorep','trend'])+
    (!borc?kp('Alacaklarımız',cf0.format(K.summary(D,now).recv),K.summary(D,now).nRecv+' cari','',['tab','cari'])+kp('Stoğu azalan',fq(IDX.alerts.length),IDX.alerts.length?'ürün uyarı sınırında':'her ürün yeterli',IDX.alerts.length?'warn':'',['bell','']):
    (o.incurred>0?kp('Kalan borç',cf0.format(o.remaining),'<i class="kmt-bar"><i style="width:'+(o.pct*100).toFixed(1)+'%"></i></i>%'+Math.round(o.pct*100)+' kapandı','debt',['debtlog',''],ART?'<i class="kmt-mech" aria-hidden="true">'+ART.mechanism(o.pct)+'</i>':''):kp('Borç','—','borç kaydı yok','',['debtnew','']))+
    (next?kp('Sıradaki taksit',cf0.format(next.amt),next.st==='gecikti'?'<b class="overdue">'+next.late+' gün gecikti</b>':dfl.format(next.due),next.st==='gecikti'?'bad':next.st==='yakin'?'warn':'',['planpay',next.id]):kp('Sıradaki taksit','—','plan yok','',['plannew',''])))+
    '</div>';
  h+='<div class="kmt-t" id="hatList">'+SSHatirlatUI.listHtml(todo)+'</div>';
  h+='<div class="kmt-q">'+
    '<button data-a="qsale">'+phI('shopping-cart-simple')+'<span>Sat</span></button>'+
    (borc?'<button data-a="slip" data-v="ode">'+phI('hand-coins')+'<span>Para ödedim</span></button>':'<button data-a="slip" data-v="tah">'+phI('hand-coins')+'<span>Para aldım</span></button>')+
    '<button data-a="newitem">'+phI('plus-circle')+'<span>Ürün ekle</span></button>'+
    '<button data-a="tab" data-v="stock">'+phI('package')+'<span>Ürünler</span></button></div></div>';
  return h;
}
/* ---------- Düzenlenebilir panel: bölümleri gizle, sırala, daralt (cihaz başına: telefon / bilgisayar ayrı) ---------- */
const PANEL_KEY=()=>'hmstock-panel-'+(innerWidth<760?'tel':'pc');
/** İlk açılışta sade düzen: komuta kartı ve borç bölümleri açık, analiz grafikleri daraltılmış (bir dokunuşla açılır). */
const panelDefault=()=>innerWidth<760?{col:['kutular','yorunge','kadran','son30','dagilim','yogunluk','encok','borcgrafik','tedarikci','bekleyen','hareket']}:{col:['kutular','yorunge','kadran','dagilim','yogunluk']};
function panelPrefs(){let p=null;try{p=JSON.parse(localStorage.getItem(PANEL_KEY()))}catch(e){}return p||panelDefault()}
function panelSave(p){try{localStorage.setItem(PANEL_KEY(),JSON.stringify(p))}catch(e){}}
function panelOrder(){const p=panelPrefs(),o=p.order||[],ids=(ui.panelSecs||[]).map(x=>x.id),ix=id=>{const i=o.indexOf(id);if(i>=0)return i;if(id==='ozet')return -1;
    // kayıtlı sırada olmayan (sonradan eklenen) bölüm, doğal sıradaki bir önceki bilinen bölümün hemen arkasına gelir
    for(let j=ids.indexOf(id)-1;j>=0;j--){const k=o.indexOf(ids[j]);if(k>=0)return k+.5+ids.indexOf(id)/1000}return -.5};return ids.slice().sort((a,b)=>ix(a)-ix(b))}
function panelAssemble(SEC){
  ui.panelSecs=SEC.map(x=>({id:x.id,t:x.t}));
  const p=panelPrefs(),hid=new Set(p.hidden||[]),col=new Set(p.col||[]),ord=panelOrder(),by={};SEC.forEach(x=>{by[x.id]=x});
  const tools=x=>'<div class="sec-tools"><span class="sec-grip" aria-hidden="true">⠿</span><b class="sec-t">'+esc(x.t)+'</b>'+
    '<button class="sec-b" data-a="secmv" data-v="'+x.id+'" data-d="-1" aria-label="Yukarı taşı">↑</button><button class="sec-b" data-a="secmv" data-v="'+x.id+'" data-d="1" aria-label="Aşağı taşı">↓</button>'+
    '<button class="sec-b" data-a="seccol" data-v="'+x.id+'">'+(col.has(x.id)?'Aç':'Daralt')+'</button><button class="sec-b'+(hid.has(x.id)?' on':'')+'" data-a="sechide" data-v="'+x.id+'">'+(hid.has(x.id)?'Göster':'Gizle')+'</button></div>';
  let h='';
  if(ui.pedit)h+='<div class="pedit-bar s12"><div class="grow"><b>Paneli düzenliyorsunuz</b><div class="row-s">Bölümleri ↑ ↓ ile sıralayın, gizleyin ya da daraltın. Seçim bu '+(innerWidth<760?'telefonda':'bilgisayarda')+' saklanır.</div></div><button class="btn" data-a="pdefault">Varsayılana dön</button><button class="btn primary" data-a="pedit">Bitti</button></div>';
  let chips=[];
  const flush=()=>{if(!chips.length)return;h+='<div class="sec-chips s12" data-sec="'+chips[0].id+'"><span class="row-s">Diğer bölümler</span>'+chips.map(x=>'<button class="chip" data-a="secopen" data-v="'+x.id+'">'+esc(x.t)+' ▾</button>').join('')+'</div>';chips=[]};
  ord.forEach(id=>{
    const x=by[id];if(!x)return;
    if(ui.pedit){h+='<div class="sec-w s12'+(hid.has(id)?' is-hidden':'')+(col.has(id)?' is-col':'')+'" data-sec="'+id+'">'+tools(x)+(hid.has(id)||col.has(id)?'':'<div class="sec-prev">'+x.h+'</div>')+'</div>';return}
    if(hid.has(id))return;
    if(col.has(id)){chips.push(x);return}
    flush();
    h+=x.h.replace(/^\s*<([a-z0-9]+)/i,'<$1 data-sec="'+id+'"');
  });
  flush();
  if(!ui.pedit)h+='<div class="s12 pedit-open"><button class="btn" data-a="pedit">'+phI('pencil-simple')+' Paneli düzenle</button>'+(hid.size?'<span class="row-s">'+hid.size+' bölüm gizli</span>':'')+'</div>';
  return h;
}
/** Bölümler yer değiştirince eski yerlerinden kayarak yenisine gelir (FLIP). */
function flipRender(){
  const before={};document.querySelectorAll('#main [data-sec]').forEach(e=>{before[e.dataset.sec]=e.getBoundingClientRect()});
  render();
  if(document.documentElement.classList.contains('calm'))return;
  document.querySelectorAll('#main [data-sec]').forEach(e=>{const b=before[e.dataset.sec];if(!b)return;const a=e.getBoundingClientRect(),dx=b.left-a.left,dy=b.top-a.top;if(!dx&&!dy)return;
    e.animate([{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'none'}],{duration:520,easing:'cubic-bezier(.2,.9,.3,1.15)'})});
}
/* ---------- Panel: borç takibi ----------
 * Mal borçla alındı; panel borcun nasıl kapandığını gösterir: kapanış kadranı (yüzde, kalan, tahmini bitiş),
 * satışlar ve stok borcu karşılıyor mu, ödeme planı (taksit hatırlatması) ve borç grafikleri. Hesaplar cari.js'te. */
const ayYil=ts=>{const d=new Date(ts);return AYLAR[d.getMonth()]+' '+d.getFullYear()};
const sureTxt=m=>m==null?'':m<1?'1 aydan kısa':m<12?'≈ '+Math.ceil(m)+' ay':'≈ '+String(Math.round(m/12*10)/10).replace('.',',')+' yıl';
/** Borç kadranı: saat bezeli gibi 60 çentik; kapanan kısım çentikleri ve halkayı doldurur. */
function debtDialSvg(pct,remain){
  const c=110,R=92,r=78,C=2*Math.PI*r,on=Math.round(pct*60);let t='';
  for(let i=0;i<60;i++){const a=(i/60)*2*Math.PI-Math.PI/2,big=i%5===0,r1=big?R-11:R-6;
    t+='<line x1="'+(c+R*Math.cos(a)).toFixed(1)+'" y1="'+(c+R*Math.sin(a)).toFixed(1)+'" x2="'+(c+r1*Math.cos(a)).toFixed(1)+'" y2="'+(c+r1*Math.sin(a)).toFixed(1)+'" class="'+(i<on?'on':'')+(big?' big':'')+'" style="--i:'+i+'"/>'}
  const pc=Math.round(pct*100);
  return '<span class="dd-stack"><svg class="dd-svg" viewBox="0 0 220 220" role="img" aria-label="Borcun yüzde '+pc+' kapandı">'+
    '<circle cx="'+c+'" cy="'+c+'" r="'+r+'" class="dd-tr"/>'+
    (pct>0.001?'<circle cx="'+c+'" cy="'+c+'" r="'+r+'" class="dd-arc" style="stroke-dasharray:'+(C*pct).toFixed(1)+' '+C.toFixed(1)+'" transform="rotate(-90 '+c+' '+c+')"/>':'')+
    '<g class="dd-t">'+t+'</g>'+
    '<text x="'+c+'" y="'+(c-2)+'" text-anchor="middle" class="dd-p">%'+pc+'</text>'+
    '<text x="'+c+'" y="'+(c+20)+'" text-anchor="middle" class="dd-s">kapandı</text>'+
    '<text x="'+c+'" y="'+(c+40)+'" text-anchor="middle" class="dd-r">'+esc(CH.compact(remain))+' ₺ kaldı</text></svg>'+
    // nefes alan parıltı: halkanın kopyası kendi katmanında, yalnızca saydamlığı değişir (ekran kartı; yeniden çizim yok)
    (pct>0.001?'<i class="dd-glow" aria-hidden="true"><svg viewBox="0 0 220 220"><circle cx="'+c+'" cy="'+c+'" r="'+r+'" style="stroke-dasharray:'+(C*pct).toFixed(1)+' '+C.toFixed(1)+'" transform="rotate(-90 '+c+' '+c+')"/></svg></i>':'')+'</span>';
}
const PLAN_ST={odendi:['ok','Ödendi'],gecikti:['out','Gecikti'],yakin:['low','Yaklaşıyor'],bekliyor:['','Bekliyor']};
function planRow(p,full){
  const st=PLAN_ST[p.st],when=p.st==='odendi'?'ödendi '+dfl.format(p.paidTs):p.st==='gecikti'?p.late+' gün gecikti':p.days===0?'bugün':p.days===1?'yarın':p.days+' gün sonra';
  return '<div class="pl-row '+p.st+'"'+(p.st!=='odendi'?' data-swipe-r="planpay" data-swipe-rl="Öde" data-v="'+esc(p.id)+'"':'')+'><div class="pl-d"><b>'+new Date(p.due).getDate()+'</b><span>'+AYLAR[new Date(p.due).getMonth()].slice(0,3)+'</span></div>'+
    '<div class="grow"><div class="row-t">'+esc(partyName(p.party))+' <span class="num">'+cf2.format(p.amt)+'</span></div><div class="row-s">'+(st[0]?'<span class="pill '+st[0]+'">'+st[1]+'</span> ':'')+when+(p.note?' · '+esc(p.note):'')+'</div></div>'+
    (p.st!=='odendi'?'<button class="btn'+(p.st==='gecikti'||p.st==='yakin'?' primary':'')+'" data-a="planpay" data-v="'+esc(p.id)+'">Öde</button>':'')+
    (full&&p.st!=='odendi'?'<button class="btn ghost" data-a="plandel" data-v="'+esc(p.id)+'" aria-label="Taksidi sil" title="Taksidi sil">'+phI('trash')+'</button>':'')+'</div>';
}
/** Borç özeti (dövizli borçlar bugünkü kurla). */
/* Aynı veri ve aynı dakika içinde tekrar istenen ağır hesaplar (hedef, plan) önbellekten gelir. */
const memoC={};
function memo(name,now,fn){const k=Math.floor(now/6e4)+'|'+JSON.stringify(D.cfg.rates||{}),c=memoC[name];
  if(c&&c.i===IDX&&c.k===k)return c.v;const v=fn();memoC[name]={i:IDX,k,v};return v}
const planSum=now=>memo('plan',now,()=>K.planSummary(D,now));
const salesTgt=now=>BR?memo('tgt',now,()=>BR.salesTarget(C,K,D,IDX,now)):null;
/* Borç özeti bir çizimde onlarca yerde istenir: veri (IDX), kurlar ve dakika aynıysa önceki sonuç kullanılır. */
let dovC={k:null,i:null,v:null};
const debtOv=now=>{now=now||Date.now();const k=Math.floor(now/6e4)+'|'+JSON.stringify(D.cfg.rates||{});
  if(dovC.i===IDX&&dovC.k===k)return dovC.v;const v=K.debtOverview(D,now,12,{rate:c=>C.rate(D,c)});dovC={k,i:IDX,v};return v};
const BR=window.SSBorc;
const pctTxt=p=>'%'+(p>=0.1?String(Math.round(p*100)):p>=0.001?String(Math.round(p*1000)/10).replace('.',','):p>=0.0001?String(Math.round(p*10000)/100).replace('.',','):p>0?'0,01':'0');
function debtPanelHtml(now,stockCost,mo){
  const o=debtOv(now),ps=planSum(now);
  const head='<div class="panel-h"><h4>'+phI('hand-coins')+' Borç kapanışı</h4><div class="btn-row tight"><button class="btn" data-a="sim">'+phI('target')+' Ya şöyle olursa?</button><button class="btn" data-a="debtlog">'+phI('clock-counter-clockwise')+' Kayıtlar</button><button class="btn" data-a="debtnew">'+phI('plus-circle')+' Borç ekle</button></div></div>';
  if(!(o.incurred>0)&&!ps.list.length)
    return '<div class="card panel debt debt0">'+head+'<div class="debt0-b"><p>Mal borçla alındıysa, borcu buraya bir kez girin; her ödemeyle halka dolar, kalan borç ve tahmini bitiş tarihi kendiliğinden hesaplanır.</p>'+
      '<ol class="row-s"><li><b>Borç kaydet</b>: tedarikçiyi seçip borcun tamamını “Biz cariye borçluyuz” diye açılış bakiyesi olarak girin. (Açık hesap mal kabulleri de kendiliğinden borç sayılır.)</li><li><b>Ödeme planı</b>: taksitleri girin; günü gelen taksit burada hatırlatılır.</li><li>Ödedikçe <b>Öde</b>’ye basın.</li></ol>'+
      '<div class="btn-row"><button class="btn primary" data-a="debtnew">'+phI('plus-circle')+' Borç kaydet</button><button class="btn" data-a="plannew">'+phI('calendar-check')+' Ödeme planı ekle</button></div></div></div>';
  let h='<div class="card panel debt s12">'+head;
  // Ters yönde girilmiş kayıtlar ve yalnızca plandan gelen borç için uyarı + tek dokunuşla düzeltme
  o.suspect.forEach(x=>{h+='<div class="debt-fix"><div class="grow"><b>'+esc(partyName(x.party))+'</b> için '+dfl.format(x.ts)+' tarihli <b class="num">'+cf2.format(x.amt)+'</b> '+
    (x.kind==='acl'?'açılış bakiyesi <b>“Cari bize borçlu”</b> olarak':'<b>borç dekontu</b> olarak')+' kayıtlı. Program bunu <b>onların size borcu</b> sayıyor, sizin borcunuza eklemiyor. Bu tutar <b>sizin onlara borcunuzsa</b> yönünü düzeltin.</div>'+
    '<button class="btn primary" data-a="debtflip" data-v="'+esc(x.id)+'">Benim borcum, düzelt</button></div>'});
  o.parties.filter(x=>x.fromPlan&&!o.suspect.some(y=>y.party===x.pid)).forEach(x=>{h+='<div class="debt-fix info"><div class="grow"><b>'+esc(partyName(x.pid))+'</b>: borç tutarı ödeme planından alındı (<b class="num">'+cf2.format(x.incurred)+'</b>); cari hesapta kayıtlı borç yok. Cariye işlerseniz cari kartında ve ekstrede de görünür.</div>'+
    '<button class="btn" data-a="debtbook" data-v="'+esc(x.pid)+'">Cariye borç olarak işle</button></div>'});
  h+='<div class="debt-g">';
  // 1) Kapanış kadranı ve tahmini bitiş
  const planEnd=ps.open>0?ps.end:null;
  h+='<div class="dd">'+debtDialSvg(o.pct,o.remaining)+'</div><div class="dd-k">'+
    '<div class="kv3"><div><small>Kalan borç</small><b class="num" data-flip="dk-kalan">'+cf0.format(o.remaining)+'</b></div><div><small>Ödenen</small><b class="num ok" data-flip="dk-odenen">'+cf0.format(o.paid)+'</b></div><div><small>Toplam borçlanma</small><b class="num" data-flip="dk-toplam">'+cf0.format(o.incurred)+'</b></div></div>'+
    '<div class="dd-end'+(ART?' has-moon':'')+'">'+(ART?'<div class="dd-moon">'+ART.moon(o.pct)+'</div><div>':'')+(o.remaining<=0&&o.incurred>0?'<b>Borç kapandı.</b> Tebrikler.':o.remaining<=0?'Kayıtlı borç yok.':
      (o.payoff?'Bu ödeme hızıyla <b>'+ayYil(o.payoff)+'</b> civarı biter <span class="row-s">('+sureTxt(o.monthsLeft)+' · ayda ortalama '+cf0.format(o.pace)+')</span>':'Henüz ödeme yok; ilk ödemeden sonra bitiş tarihi tahmin edilir.')+
      (planEnd?'<br>Ödeme planına göre son taksit: <b>'+dfl.format(planEnd)+'</b>'+(ps.open<o.remaining-0.5?' <span class="row-s">(plan '+cf0.format(o.remaining-ps.open)+' eksik)</span>':''):''))+(ART?'</div>':'')+'</div></div>';
  // 2) Satışlar ve stok borcu karşılıyor mu
  const need=ps.month>0?ps.month:o.pace,cov=o.remaining>0?stockCost/o.remaining:0;
  h+='<div class="dd-cov"><div><div class="row-h"><span class="grow">Stoğunuz (maliyetle) kalan borcun</span><b class="num">%'+fq(Math.round(cov*100))+'</b></div>'+CH.meter(Math.min(1,cov),'Stok borcu karşılama')+
      '<div class="row-s">'+(o.remaining<=0?'Borç yok.':cov>=1?'Raftaki mal maliyetiyle satılsa borç kapanır, '+cf0.format(stockCost-o.remaining)+' artar.':'Raftaki mal maliyetiyle satılsa '+cf0.format(o.remaining-stockCost)+' borç kalır.')+'</div></div>'+
    debtCovExtra(o,now)+'</div>';
  h+='</div></div>';
  h+='<\!--sec:hedef:Bu ay kaç ürün satmalıyım?-->'+targetCardHtml(now)+'<\!--sec:bekleyen:Rafta bekleyen para-->'+idleCardHtml(o,now)+'<\!--sec:plan:Ödeme planı-->';
  // 3) Ödeme planı ve hatırlatma
  const open=ps.list.filter(p=>p.st!=='odendi'),shown=open.slice(0,5);
  h+='<div class="card panel s5 debt-plan"><div class="panel-h"><h4>'+phI('calendar-check')+' Ödeme planı</h4><button class="btn" data-a="plannew">'+phI('plus-circle')+' Ekle</button></div>';
  if(ps.nLate)h+='<div class="hint bad-h"><b>'+ps.nLate+' taksit gecikti</b> · '+cf0.format(ps.late)+'</div>';
  h+=shown.length?shown.map(p=>planRow(p)).join(''):(ps.list.length?'':artStatus('plan','Ödeme planı yok'))+'<div class="row-s" style="padding:8px 0">'+(ps.list.length?'Plandaki bütün taksitler ödendi.':'Plan yok. Taksitleri girerseniz günü gelen ödeme burada hatırlatılır.')+'</div>';
  if(ps.list.length)h+='<div class="btn-row"><button class="btn" data-a="planall">Tüm plan ('+ps.list.length+')</button><span class="row-s">bekleyen '+cf0.format(ps.open)+'</span></div>';
  h+='</div>';
  // 4) Borç grafiği ve tedarikçi bazında ilerleme
  const ser=o.series.map(s=>{const [y,m]=s.ym.split('-').map(Number);return {x:AYLAR[m-1].slice(0,3),t:AYLAR[m-1]+' '+y,v:{r:s.remaining,p:s.paid}}});
  h+='<\!--sec:borcgrafik:Borç eğrisi ve aylık ödemeler--><div class="card panel s7"><div class="panel-h"><h4>Borç eğrisi</h4><small>son 12 ay · ay sonundaki kalan borç</small></div>'+
    CH.area({data:ser,series:[{key:'r',label:'Kalan borç',color:'var(--red)'}],fmt:v=>cf0.format(v),h:170,w:560,label:'Son 12 ayda kalan borç'})+
    '<div class="panel-h" style="margin-top:6px"><h4>Aylık ödemeler</h4></div>'+
    CH.columns({data:ser,series:[{key:'p',label:'Ödenen',color:'var(--green)'}],fmt:v=>cf0.format(v),h:140,w:560,label:'Son 12 ayda aylık borç ödemeleri'})+'</div>';
  if(o.parties.length)h+='<\!--sec:tedarikci:Tedarikçi bazında--><div class="card panel s12 debt-sup"><div class="panel-h"><h4>Tedarikçi bazında</h4><small>'+o.parties.length+' cari</small></div><div class="ds-g">'+
    o.parties.map(x=>'<div class="ds-r"><div class="row-h"><b class="grow">'+esc(partyName(x.pid))+'</b><span class="num">%'+Math.round(x.pct*100)+'</span></div>'+
      '<div class="mt ok"><i style="width:'+(x.pct*100).toFixed(1)+'%"></i></div><div class="row-s">'+(x.cur?'kalan <b>'+cfx(x.remCur,x.cur)+'</b> / '+cfx(x.incCur,x.cur)+' · bugünkü kurla '+cf0.format(x.remaining):x.remaining>0?'kalan <b>'+cf0.format(x.remaining)+'</b> / '+cf0.format(x.incurred):'kapandı · '+cf0.format(x.incurred))+(x.last?' · son ödeme '+dfl.format(x.last):'')+'</div>'+
      '<div class="ds-a"><button class="linkbtn" data-a="cari" data-v="'+esc(x.pid)+'">Cari kartı</button><button class="linkbtn" data-a="debtpdf" data-v="'+esc(x.pid)+'">'+phI('file-pdf')+' Ödeme dökümü</button></div></div>').join('')+'</div></div>';
  return h;
}
/** Kadranın yanındaki ikinci sütunun alt kısmı: dövizli borçta kur farkı, değilse bu ayki ödeme. */
function debtCovExtra(o,now){
  const cx=o.parties.filter(x=>x.cur);
  if(!cx.length)return '<div class="row-s">Bu ay ödenen: <b>'+cf0.format(o.thisMonth)+'</b>'+(o.pace>0?' · aylık ortalama '+cf0.format(o.pace):'')+'</div>';
  return '<div class="dd-fx"><div class="row-h"><span class="grow">'+phI('currency-circle-dollar')+' Dövizli borç</span></div>'+cx.map(x=>
    '<div class="row-s"><b>'+esc(partyName(x.pid))+'</b>: kalan <b class="num">'+cfx(x.remCur,x.cur)+'</b> · kur '+fq(x.rate)+' → '+cf0.format(x.remaining)+'<br>'+
    (Math.abs(x.fxDiff)<1?'Kur farkı yok.':x.fxDiff>0?'<span class="overdue">Kur yüzünden borç <b>'+cf0.format(x.fxDiff)+'</b> büyüdü</span> (kayıt kuruyla '+cf0.format(x.remainingBook)+').':'Kur düştüğü için borç <b>'+cf0.format(-x.fxDiff)+'</b> küçüldü (kayıt kuruyla '+cf0.format(x.remainingBook)+').')+'</div>').join('')+
    '<div class="row-s fx-n">Kurları Ayarlar → Döviz kurları’ndan güncelleyin. TL ödemeler, ödeme günündeki kurla dövizden düşülür.</div></div>';
}
/** "Bu ay kaç ürün satmalıyım?" kartı. */
function targetCardHtml(now){
  const d=new Date(now),t=salesTgt(now);
  let h='<div class="card panel s5 debt-tgt"><div class="panel-h"><h4>'+phI('package')+' Bu ay kaç ürün satmalıyım?</h4><small>'+AYLAR[d.getMonth()]+'</small></div>';
  if(!t)return h+'<div class="row-s">Ödeme planı girildiğinde (ya da ilk ödemelerden sonra) bu ayın taksidi için kaç ürün satmanız gerektiği burada hesaplanır.</div></div>';
  if(!(t.unit.v>0))return h+'<div class="row-s">Bu ayın hedefi '+cf0.format(t.target)+'. Ürün başına kâr hesaplanamadı: ürünlerin alış ve satış fiyatlarını girin.</div></div>';
  const max=Math.min(t.units,36);let dots='';
  for(let i=0;i<max;i++)dots+='<i class="'+(i<t.sold?'on':'')+'" style="--d:'+(i*28)+'">'+phI('package')+'</i>';
  if(t.units>max)dots+='<span class="row-s">+'+(t.units-max)+'</span>';
  const dim=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();
  h+='<div class="tg-row"><div class="tg-big">'+(t.done||t.left===0?'<b class="ok">Bu ayın hedefi tamam</b>':'<b class="num">'+t.left+'</b><span>ürün daha</span>')+'</div>'+(ART?ART.hourglass(t.daysLeft/dim,t.units?Math.min(1,t.sold/t.units):1):'')+'</div>'+
    '<div class="tg-dots" aria-label="'+t.units+' ürünlük hedefin '+t.sold+' tanesi satıldı">'+dots+'</div>'+
    '<div class="row-s">'+(t.src==='plan'?'Bu ayın taksitleri'+(t.nInst>1?' ('+t.nInst+' taksit, gecikenler dahil)':''):'Plan yok; aylık ortalama ödeme')+' <b>'+cf0.format(t.target)+'</b> ÷ ürün başı ortalama kâr <b>'+cf0.format(t.unit.v)+'</b> = <b>'+t.units+' ürün</b>.'+
    ' <span class="fx-n">('+(t.unit.src==='satis'?'son 90 günün '+fq(t.unit.n)+' satışından':'liste fiyatlarından; henüz satış yok')+')</span></div>'+
    '<div class="row-s">Satılan <b>'+t.sold+'</b> · kalan <b>'+(t.left||0)+'</b> · ay sonuna <b>'+t.daysLeft+'</b> gün'+(t.left>0&&t.perWeek?' (haftada ≈ '+t.perWeek+')':'')+'</div>'+
    '<div class="row-h tg-m"><span class="grow">Bu ay brüt kâr</span><b class="num">'+cf0.format(t.earned)+' / '+cf0.format(t.target)+'</b></div>'+CH.meter(Math.min(1,Math.max(0,t.earned)/t.target),'Bu ayın kârı hedefe göre')+'</div>';
  return h;
}
/** Rafta bekleyen para: uzun süredir satılmayan ürünler, zararsız en düşük fiyat. */
function idleRow(r){
  return '<button class="row idle-r" data-a="open" data-v="'+esc(r.it.sku)+'"><div class="row-h"><div class="grow"><div class="row-t">'+esc(label(r.it))+'</div><div class="row-s">'+fq(r.q)+' '+esc(r.it.unit||'Adet')+' · '+r.idle+' gündür '+(r.lastSale?'satılmadı':'rafta, hiç satılmadı')+' · maliyet '+cf0.format(r.val)+'</div></div>'+
    '<div class="idle-p"><small>zararsız en düşük</small><b class="num">'+cf0.format(r.minPrice)+'</b>'+(r.price?'<small>'+(r.psrc==='gecmis'?'son satışlar ':r.psrc==='tahmin'?'tahmini ':'liste ')+cf0.format(r.price)+'</small>':r.flex?'<small>mezat · pazarlık</small>':'')+'</div></div></button>';
}
function idleCardHtml(o,now){
  const r=BR?BR.idleMoney(C,D,IDX,o.remaining,now,90):{rows:[]};
  let h='<div class="card panel s7 debt-idle"><div class="panel-h"><h4>'+phI('clock')+' Rafta bekleyen para</h4><small>90 günden uzun süredir satılmayan</small></div>';
  if(!r.rows.length)return h+'<div class="row-s">90 günden uzun süredir satılmadan bekleyen ürün yok.</div></div>';
  h+='<div class="idle-s"><b class="num">'+cf0.format(r.val)+'</b><span>'+fq(r.q)+' ürün'+(o.remaining>0?' · kalan borcun <b>'+pctTxt(Math.min(1,r.pct))+'</b> kadarı':'')+'</span></div>'+
    '<div class="row-s" style="margin-bottom:6px">'+(o.remaining>0?'Bu ürünler <b>maliyetine</b> satılsa bile borcun '+pctTxt(Math.min(1,r.pct))+' kadarı kapanır. ':'')+'“Zararsız en düşük” fiyat maliyet + KDV’dir; bunun altında satış zarar yazar.</div>'+
    r.rows.slice(0,5).map(idleRow).join('');
  if(r.rows.length>5)h+='<div class="btn-row"><button class="btn" data-a="idleall">Tümü ('+r.rows.length+')</button></div>';
  return h+'</div>';
}
function idleAllSheet(){
  const o=debtOv(),r=BR.idleMoney(C,D,IDX,o.remaining,Date.now(),90);
  openSheet('<h3>Rafta bekleyen para</h3><div class="row-s">'+r.rows.length+' ürün · '+cf0.format(r.val)+' (maliyetle)</div><div class="list" style="margin-top:10px">'+r.rows.map(idleRow).join('')+'</div><div class="btn-row"><button class="btn" data-a="close">Kapat</button></div>');
}
/** Ürün kartında: gerçekleşen satış fiyatları (mezat ve pazarlık sonuçları dahil). */
function saleHistHtml(sku){
  if(!BR)return '';
  const h=BR.saleHistory(C,D,IDX,sku,12);if(!h.length)return '';
  const ups=h.map(x=>x.up),avg=h.reduce((a,x)=>a+x.up*x.q,0)/h.reduce((a,x)=>a+x.q,0),c=avgC(sku),vat=C.vatOf(D,sku);
  return '<h2>Satış fiyatları</h2><div class="card pad"><div class="row-s" style="margin-bottom:8px">Son '+h.length+' satış · ortalama <b>'+cf0.format(avg)+'</b>'+(h.length>1?' · en düşük '+cf0.format(Math.min(...ups))+' · en yüksek '+cf0.format(Math.max(...ups)):'')+'</div>'+
    '<div class="scroll"><table class="tbl"><thead><tr><th>Tarih</th><th>Yer</th><th class="r">Fiyat</th><th class="r">Kâr</th></tr></thead><tbody>'+
    h.map(x=>{const pr=x.up/(1+vat/100)-c;return '<tr><td>'+dfl.format(x.ts)+'<div class="row-s">'+esc(x.no)+'</div></td><td>'+(x.chan==='mezat'?'<span class="tag">mezat</span>':'Mağaza')+'</td><td class="r num">'+cf0.format(x.up)+(x.hammer!=null&&x.hammer!==x.up?'<div class="row-s">mezat bedeli '+cf0.format(x.hammer)+'</div>':'')+'</td><td class="r num'+(pr<0?' overdue':'')+'">'+cf0.format(pr)+'</td></tr>'}).join('')+
    '</tbody></table></div><div class="row-s" style="margin-top:6px">Kâr, bugünkü ortalama maliyete göre (KDV hariç).</div></div>';
}
/** Ürün kartında: bu ürün satılırsa borca katkısı. */
function debtImpactLine(sku){
  if(!BR||!MOD('borc'))return '';
  if(!((IDX.tot[sku]||0)>0))return '';
  const o=debtOv();if(!(o.remaining>0))return '';
  const im=BR.itemImpact(C,D,IDX,sku,o.remaining);if(!(im.price>0))return '';
  const how=im.src==='gecmis'?'son '+im.n+' satışın ortalamasıyla ('+cf0.format(im.price)+')':im.src==='tahmin'?'tahmini fiyatla ('+cf0.format(im.price)+')':'liste fiyatından';
  return '<div class="hint debt-imp">'+phI('hand-coins')+' Bu ürün '+how+' satılırsa <b>'+cf0.format(Math.max(0,im.profit))+'</b> brüt kâr bırakır: borcun <b>'+pctTxt(im.pctProfit)+'</b> kadarı. Satış tutarının tamamı ödemeye giderse borcun <b>'+pctTxt(im.pctPrice)+'</b> kadarı kapanır.</div>';
}

/* ---------- Borç kayıtları: iptal ve geri alma ---------- */
let toastFn=null;
/** Düğmeli bildirim (Geri al vb.). */
function toastAct(m,lbl,fn,ms){if(!(window.SSKayit&&SSKayit.hold(m,()=>toastActNow(m,lbl,fn,ms))))toastActNow(m,lbl,fn,ms)}
function toastActNow(m,lbl,fn,ms){
  const t=$('#toast');t.innerHTML='<span>'+esc(m)+'</span><button type="button" class="t-act" data-a="toastact">'+esc(lbl)+'</button>';
  t.classList.add('on','act');toastFn=fn;clearTimeout(toastT);toastT=setTimeout(()=>{t.classList.remove('on','act');toastFn=null},ms||8000);
}
function undoVoid(id,why){const s=(D.cari||[]).find(x=>x.id===id),r=K.voidSlip(D,id,why||'Geri alındı');if(r.err){toast(r.err);return}audit('Cari fişi iptal edildi',s.no,partyName(s.party)+' · '+cf2.format(s.amt)+' · '+s.voidReason);changed(null);refreshDebtLog()}
function undoUnvoid(id){const r=K.unvoidSlip(D,id);if(r.err){toast(r.err);return}audit('Fiş iptali geri alındı',r.slip.no,partyName(r.slip.party)+' · '+cf2.format(r.slip.amt));changed(null);refreshDebtLog()}
const refreshDebtLog=()=>{if($('#debtlog'))debtLogSheet()};
function debtLogSheet(){
  const o=debtOv(),ids={};o.parties.forEach(x=>{ids[x.pid]=1});debtParties().forEach(p=>{ids[p.id]=1});
  const rows=[];
  for(const s of D.cari||[])if(ids[s.party])rows.push({ts:s.ts,s});
  for(const id in D.docs){const d=D.docs[id];if(ids[d.party]&&d.kind==='rcpt'&&K.payOf(d)==='acik')rows.push({ts:d.ts,d})}
  rows.sort((a,b)=>b.ts-a.ts);
  const side=s=>K.KINDS[s.kind].side||s.side;
  let h='<div id="debtlog"><h3>Borç kayıtları</h3><div class="hint" style="margin-top:6px">Borç ve ödeme kayıtları silinmez: <b>İptal et</b> kaydı bakiyeden çıkarır, <b>Geri al</b> yeniden geçerli yapar. Mal kabul belgeleri belgenin kendi ekranından iptal edilir.</div><div class="list dl-list" style="margin-top:10px">';
  h+=rows.length?rows.slice(0,300).map(x=>{
    if(x.d){const d=x.d,v=d.status==='void';return '<div class="row dl-r'+(v?' void':'')+'"><div class="row-h"><div class="grow"><div class="row-t">Mal kabul (açık hesap) <span class="num">'+esc(d.no)+'</span></div><div class="row-s">'+esc(partyName(d.party))+' · '+dfl.format(d.ts)+' · borç <b>'+cf2.format(K.docGrossTRY(d))+'</b>'+(v?' · <span class="pill off">İptal</span>':'')+'</div></div><button class="btn" data-a="doc" data-v="'+esc(d.id)+'">Belgeyi aç</button></div></div>'}
    const s=x.s,v=s.status==='void',sd=side(s);
    return '<div class="row dl-r'+(v?' void':'')+'"><div class="row-h"><div class="grow"><div class="row-t"><button class="linkbtn" data-a="slipview" data-v="'+esc(s.id)+'">'+K.KINDS[s.kind].l+' <span class="num">'+esc(s.no)+'</span></button></div>'+
      '<div class="row-s">'+esc(partyName(s.party))+' · '+dfl.format(s.ts)+' · <b>'+cf2.format(s.amt)+'</b>'+(s.cur&&s.cur!=='TRY'?' ('+cfx(s.camt,s.cur)+')':'')+' · '+(sd==='A'?'borcu artırır':'borcu azaltır')+(s.note?' · '+esc(s.note):'')+
      (v?' · <span class="pill off">İptal</span> '+esc(s.voidReason||''):s.restoredTs?' · <span class="pill ok">Geri alındı</span>':'')+'</div></div>'+
      (v?'<button class="btn" data-a="debtunvoid" data-v="'+esc(s.id)+'">Geri al</button>':'<button class="btn danger" data-a="debtvoid" data-v="'+esc(s.id)+'">İptal et</button>')+'</div></div>'}).join(''):'<div class="card empty">Kayıt yok.</div>';
  h+='</div><div class="btn-row"><button class="btn primary" data-a="debtnew">'+phI('plus-circle')+' Borç ekle</button><button class="btn" data-a="close">Kapat</button></div></div>';
  const sc=($('#sheetHost .sheet')||{}).scrollTop||0,was=!!$('#debtlog');
  openSheet(h);if(was){const sh=$('#sheetHost .sheet');if(sh)sh.scrollTop=sc}
}

/** Tedarikçiye ödeme dökümü (PDF): borç kayıtları, ödemeler, kalan, kalan taksitler. */
function debtPdf(pid){
  const p=D.parties[pid];if(!p)return;
  const o=debtOv(),x=o.parties.find(y=>y.pid===pid)||{incurred:0,paid:0,remaining:0},docs=D.docs;
  const es=K.entries(D,pid).filter(e=>!(e.src==='doc'&&docs[e.ref]&&K.payOf(docs[e.ref])!=='acik'));
  const debts=es.filter(e=>e.a>0),pays=es.filter(e=>e.b>0),P=s=>pdfSafe(s),dt=ts=>new Date(ts).toLocaleDateString('tr-TR');
  const L=[{t:D.cfg.company||'StokShizu',b:1,s:16},{t:'BORÇ ÖDEME DÖKÜMÜ',b:1,s:12,gap:4},{hr:1},
    {t:'Sayın '+p.name+(p.contact?' ('+p.contact+')':''),b:1,gap:4},{t:dt(Date.now())+' tarihi itibarıyla size olan borcumuzun ve yaptığımız ödemelerin dökümü aşağıdadır.',gap:4},{hr:1},
    {t:'Toplam borç',r:P(cf2.format(x.incurred)),b:1},{t:'Ödenen',r:P(cf2.format(x.paid))},
    {t:'Kalan borç',r:P(x.cur?cfx(x.remCur,x.cur)+' (bugünkü kurla '+cf2.format(x.remaining)+')':cf2.format(x.remaining)),b:1,s:12},{hr:1}];
  if(debts.length){L.push({t:'Borç kayıtları',b:1});debts.slice(-8).forEach(e=>L.push({t:dt(e.ts)+'  '+e.no+'  '+e.l,r:P(cf2.format(e.a))}));L.push({hr:1})}
  L.push({t:'Ödemeler ('+pays.length+')',b:1});
  const MAXP=24,old=pays.length>MAXP?pays.slice(0,pays.length-MAXP):[];
  if(old.length)L.push({t:dt(old[0].ts)+' – '+dt(old[old.length-1].ts)+'  önceki '+old.length+' ödeme',r:P(cf2.format(old.reduce((a,e)=>a+e.b,0)))});
  pays.slice(-MAXP).forEach(e=>L.push({t:dt(e.ts)+'  '+e.no+'  '+e.l,r:P(cf2.format(e.b))}));
  if(!pays.length)L.push({t:'Henüz ödeme yok.'});
  const pl=K.planList(D).filter(q=>q.party===pid&&q.st!=='odendi');
  if(pl.length){L.push({hr:1},{t:'Kalan taksitler ('+pl.length+')',b:1});pl.slice(0,8).forEach(q=>L.push({t:dt(q.due)+(q.note?'  '+q.note:''),r:P(cf2.format(q.amt))}));if(pl.length>8)L.push({t:'… ve '+(pl.length-8)+' taksit daha',r:P(cf2.format(pl.slice(8).reduce((a,q)=>a+q.amt,0)))})}
  L.push({hr:1},{t:'Bu döküm StokShizu kayıtlarından hazırlanmıştır.',s:9,gap:4});
  saveBlob('odeme-dokumu-'+norm(p.name).slice(0,24)+'-'+stampName()+'.pdf',new Blob([pdfLetter(L)],{type:'application/pdf'}));
  audit('Ödeme dökümü (PDF)',p.id,p.name+' · kalan '+cf2.format(x.remaining));
}
/** Borcu olan cariler (plan için): tedarikçiler ve bakiyesi eksi olanlar. */
function debtParties(){
  const ids={};debtOv().parties.forEach(x=>{ids[x.pid]=1});
  return Object.values(D.parties).filter(p=>p.kind==='sup'||ids[p.id]).sort((a,b)=>a.name.localeCompare(b.name,'tr'));
}
function planSheet(pid){
  const ps=debtParties();
  if(!ps.length){toast('Önce borçlu olduğunuz tedarikçiyi ekleyin.');partySheet(null,'sup');return}
  if(!pid){const o=debtOv();pid=(o.parties.find(x=>x.remaining>0)||{}).pid||ps[0].id}
  let h='<h3>Ödeme planı ekle</h3><div class="hint" style="margin-top:6px">Taksitler hatırlatma içindir; bakiyeyi değiştirmez. Ödediğinizde “Öde” ile ödeme fişi kesilir.</div><div class="form" style="padding:12px 0 0">';
  h+='<label>Kime<select id="pl-party">'+ps.map(p=>'<option value="'+esc(p.id)+'"'+(p.id===pid?' selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label><div class="hint" id="pl-bal" style="margin-top:-4px"></div>';
  h+='<input type="hidden" id="pl-mode" value="tak"><div class="seg seg2" role="group" aria-label="Plan türü"><button type="button" data-a="plmode" data-v="tak" aria-pressed="true">Taksitli</button><button type="button" data-a="plmode" data-v="tek" aria-pressed="false">Tek ödeme</button></div>';
  h+='<div class="two"><label><span id="pl-amtl">Toplam tutar</span><input type="text" inputmode="decimal" id="pl-amt" autocomplete="off" placeholder="0,00"></label><label><span id="pl-datel">İlk ödeme tarihi</span><input type="date" id="pl-date" value="'+todayStr()+'"></label></div>';
  h+='<div class="two" id="pl-tak"><label>Taksit sayısı<input type="number" id="pl-n" min="1" max="120" value="10"></label><label>Kaç ayda bir<select id="pl-every"><option value="1">Her ay</option><option value="2">2 ayda bir</option><option value="3">3 ayda bir</option></select></label></div>';
  h+='<label><span>Açıklama <span class="opt">isteğe bağlı</span></span><input type="text" id="pl-note" autocomplete="off" placeholder="Örn. senet, çek no"></label>';
  h+='<div class="hint" id="pl-prev"></div><div class="err" id="pl-err" hidden></div>';
  h+='<div class="btn-row"><button class="btn primary" data-a="plansave">Planı kaydet</button><button class="btn" data-a="close">Vazgeç</button></div></div>';
  openSheet(h);planFill();syncPlan();
}
/** Toplam tutarı, carinin plana girmemiş kalan borcuyla doldurur. */
function planFill(){
  const pid=gv('#pl-party'),o=debtOv(),x=o.parties.find(p=>p.pid===pid),rem=x?x.remaining:0;
  const planned=K.planList(D).filter(p=>p.party===pid&&p.st!=='odendi').reduce((s,p)=>s+p.amt,0),left=r2(Math.max(0,rem-planned));
  const a=$('#pl-amt');if(a&&left>0)a.value=numIn(left);
  const b=$('#pl-bal');if(b)b.innerHTML='Kalan borç <b>'+cf2.format(rem)+'</b>'+(planned>0?' · planda zaten <b>'+cf2.format(planned)+'</b>':'');
}
function planInput(){
  const mode=gv('#pl-mode')||'tak',amt=pnum(gv('#pl-amt')),ds=gv('#pl-date'),first=ds?dayBounds(ds)[0]+12*36e5:0;
  const o={party:gv('#pl-party'),note:gv('#pl-note')};
  return mode==='tek'?K.makePlan(D,Object.assign(o,{amt,due:first})):K.makeSchedule(D,Object.assign(o,{total:amt,count:+gv('#pl-n'),every:+gv('#pl-every'),first}));
}
function syncPlan(){
  const p=$('#pl-prev');if(!p)return;
  const mode=gv('#pl-mode')||'tak',t=$('#pl-tak');if(t)t.hidden=mode==='tek';
  const l1=$('#pl-amtl'),l2=$('#pl-datel');if(l1)l1.textContent=mode==='tek'?'Tutar':'Toplam tutar';if(l2)l2.textContent=mode==='tek'?'Ödeme tarihi':'İlk ödeme tarihi';
  const r=planInput();
  p.hidden=true;
  if(r.err||!(pnum(gv('#pl-amt'))>0)){p.innerHTML='';return}
  p.hidden=false;
  const it=r.items||[r.item],last=it[it.length-1];
  p.innerHTML=it.length>1?'<b>'+it.length+' taksit</b> × '+cf2.format(it[0].amt)+(last.amt!==it[0].amt?' (son taksit '+cf2.format(last.amt)+')':'')+' · son taksit <b>'+dfl.format(last.due)+'</b>':'<b>'+cf2.format(last.amt)+'</b> · '+dfl.format(last.due);
}
function savePlan(){
  const r=planInput();
  if(r.err){const e=$('#pl-err');if(e){e.textContent=r.err;e.hidden=false}return}
  const it=r.items||[r.item];D.plan=D.plan||[];it.forEach(x=>D.plan.push(x));
  const tot=it.reduce((s,x)=>s+x.amt,0);
  audit('Ödeme planı eklendi',partyName(it[0].party),it.length+' taksit · '+cf2.format(tot));
  changed(null);closeSheet();const idSet={};it.forEach(x=>{idSet[x.id]=1});toastAct(it.length>1?it.length+' taksit plana eklendi':'Ödeme plana eklendi','Geri al',()=>{D.plan=D.plan.filter(x=>!idSet[x.id]||x.slip);audit('Ödeme planı geri alındı',partyName(it[0].party),it.length+' taksit');changed(null);toast('Plan geri alındı')});
}
function planAllSheet(){
  const L=K.planList(D);
  let h='<h3>Ödeme planı</h3><div class="row-s">'+L.length+' taksit · '+L.filter(p=>p.st==='odendi').length+' ödendi</div><div class="debt-plan" style="margin-top:10px">'+(L.length?L.map(p=>planRow(p,true)).join(''):'<div class="card empty">Plan yok.</div>')+'</div>';
  h+='<div class="btn-row"><button class="btn" data-a="plannew">'+phI('plus-circle')+' Ekle</button><button class="btn" data-a="close">Kapat</button></div>';
  openSheet(h);
}
function planPay(id){
  const p=(D.plan||[]).find(x=>x.id===id);if(!p)return;
  slipSheet('ode',p.party);
  setTimeout(()=>{const a=$('#s-amt');if(a){a.value=numIn(p.amt);syncSlip()}const n=$('#s-note');if(n&&!n.value)n.value=p.note||'Taksit';const f=$('.form');if(f&&!$('#s-plan'))f.insertAdjacentHTML('beforeend','<input type="hidden" id="s-plan" value="'+esc(id)+'">')},60);
}
/* ---------- Panel: imza grafikleri ---------- */
/** Ay kadranı: ayın günleri saat kadranı gibi; her dilim bir günün cirosu, ibre bugün. Ay ‹ › ile değişir. */
const AYLAR=['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
const mdState={seen:{},angle:null};   // seen: giriş hareketi oynamış aylar; angle: ibrenin son açısı (ay değişince oradan döner)
function ymOf(ts){const d=new Date(ts);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')}
function ymShift(ym,k){const [y,m]=ym.split('-').map(Number),d=new Date(y,m-1+k,1);return ymOf(d.getTime())}
const MD_ICO={ay:'calendar-check',ort:'chart-bar',enIyi:'star',hedef:'target'};
function mdialCardHtml(now){
  const curYm=ymOf(now),ym=ui.mdYm&&ui.mdYm<=curYm?ui.mdYm:curYm,[y,m]=ym.split('-').map(Number);
  const md=C.monthDaily(D,IDX,ym,now),isCur=ym===curYm,mm=String(m).padStart(2,'0');
  const wd=dd=>new Date(y,m-1,dd).toLocaleDateString('tr-TR',{weekday:'long'});
  const days=md.days.map(x=>({d:x.d,gross:x.gross,future:x.future,val:x.future?'—':cf0.format(x.gross),
    sub:(x.d===md.today?'bugün':wd(x.d))+(x.future?'':' · '+fq(x.tickets)+' satış'),
    tip:x.d+' '+AYLAR[m-1]+' '+wd(x.d)+': '+(x.future?'henüz gelmedi':cf0.format(x.gross)+' ciro, '+cf0.format(x.profit)+' brüt kâr, '+fq(x.tickets)+' satış')}));
  const defD=md.today||(md.best?md.best.d:md.len),dx=days[defD-1];
  const def={d:defD,val:dx.val,sub:md.today?'bugün · '+dx.sub.split(' · ').slice(1).join(' · '):(md.best?'ayın en iyi günü':wd(defD))};
  const anim=!mdState.seen[ym];mdState.seen[ym]=1;
  const a0=mdState.angle;if(md.today)mdState.angle=(md.today-.5)/md.len*360;
  const svg=CH.monthDial({days,len:md.len,today:md.today,best:md.best?md.best.d:null,avg:md.avg,mm,def,anim,a0,
    label:AYLAR[m-1]+' '+y+' günlük ciro kadranı: toplam '+cf0.format(md.total)+(md.best?', en iyi gün '+md.best.d+' '+AYLAR[m-1]:'')});
  const nav='<div class="md-nav" role="group" aria-label="Ay seçimi">'+
    '<button class="crown" data-a="mdial" data-v="-1" aria-label="Önceki ay" title="Önceki ay"><span class="knurl" aria-hidden="true"></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 6.5-5.5 5.5 5.5 5.5"/></svg></button>'+
    '<div class="md-month"><b>'+AYLAR[m-1]+'</b><span>'+y+'</span></div>'+
    '<button class="crown" data-a="mdial" data-v="1" aria-label="Sonraki ay" title="Sonraki ay"'+(isCur?' disabled':'')+'><span class="knurl" aria-hidden="true"></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 6.5 5.5 5.5-5.5 5.5"/></svg></button>'+
    (isCur?'':'<button class="md-today" data-a="mdial" data-v="0">Bu aya dön</button>')+'</div>';
  const cell=(ico,l,v,d)=>'<div class="md-stat"><span class="md-ico" aria-hidden="true">'+phI(MD_ICO[ico])+'</span><span class="md-st"><small>'+l+'</small><b class="num">'+v+'</b>'+(d?'<em>'+d+'</em>':'')+'</span></div>';
  const stats='<div class="md-stats">'+
    cell('ay',isCur?'Bu ay şimdiye kadar':'Ay toplamı',cf0.format(md.total),md.elapsed?chgPill(md.total,md.prev)+' geçen ayın aynı dönemine göre':'')+
    cell('ort','Günlük ortalama',cf0.format(md.avg),md.elapsed?md.elapsed+' güne göre':'')+
    cell('enIyi','En iyi gün',md.best?md.best.d+' '+AYLAR[m-1]:'—',md.best?cf0.format(md.best.gross)+' · '+wd(md.best.d):'')+
    (isCur?cell('hedef','Bu hızla ay sonu',md.elapsed?'≈ '+cf0.format(md.projection):'—',(md.len-md.today)+' gün kaldı'):cell('hedef','Ayın brüt kârı',cf0.format(md.profit),md.net>0?'KDV hariç ciroya oranı %'+Math.round(md.profit/md.net*100):''))+
    '</div>';
  return '<div class="card panel s5 mdcard" id="mdCard"><div class="panel-h"><h4>Gün gün satış</h4><small>ayın günleri · KDV dahil</small></div>'+nav+
    '<div class="md-face">'+svg+'</div>'+
    (md.total===0&&md.elapsed?'<div class="row-s md-empty">Bu ay henüz satış yok; satış yaptıkça günler dolar.</div>':'')+stats+'</div>';
}
/* Ay kadranı: üzerine gelinen / odaklanılan günü ortadaki pencerede göster. */
function mdialShow(svg,src){
  const q=k=>svg.querySelector(k);
  q('.md-dd').textContent=src?src.dataset.dd:svg.dataset.defDd;
  q('.md-val').textContent=src?src.dataset.val:svg.dataset.defVal;
  q('.md-sub').textContent=src?src.dataset.sub:svg.dataset.defSub;
  svg.querySelectorAll('.hl').forEach(e=>e.classList.remove('hl'));
  if(src){svg.classList.add('hov');const b=svg.querySelector('[data-d="'+src.dataset.day+'"]');if(b)b.classList.add('hl')}else svg.classList.remove('hov');
}
['pointerover','focusin'].forEach(ev=>document.addEventListener(ev,e=>{const h=e.target.closest&&e.target.closest('.mdial .md-hit');if(h)mdialShow(h.ownerSVGElement,h)}));
document.addEventListener('pointerout',e=>{const h=e.target.closest&&e.target.closest('.mdial .md-hit');if(h&&!(e.relatedTarget&&e.relatedTarget.closest&&e.relatedTarget.closest('.mdial .md-hit')))mdialShow(h.ownerSVGElement,null)});
document.addEventListener('focusout',e=>{const h=e.target.closest&&e.target.closest('.mdial .md-hit');if(h)mdialShow(h.ownerSVGElement,null)});
/** Stok yörüngesi: ürünler stoğun kaç gün yeteceği kadar uzakta; merkeze yakın olan önce biter. */
const ORB_LV={kritik:['var(--red)','Tedarik süresinden önce biter'],yakin:['var(--amber)','İki tedarik süresi içinde biter'],rahat:['var(--green)','Rahat'],yok:['var(--cx)','90 günde satılmadı']};
function orbitCardHtml(now){
  const cov=C.coverage(D,IDX,now);
  const head='<div class="panel-h"><h4>Stok yörüngesi</h4><small>merkeze yakın olan önce biter</small></div>';
  if(!cov.length)return '<div class="card panel s7">'+head+'<div class="card empty">Stokta ürün yok.</div></div>';
  const MAXN=60,shown=cov.slice(0,MAXN);
  const catVal={};shown.forEach(r=>{const k=r.it.cat||'Kategorisiz';catVal[k]=(catVal[k]||0)+r.value});
  let cats=Object.keys(catVal).sort((a,b)=>catVal[b]-catVal[a]);
  if(cats.length>6)cats=cats.slice(0,5).concat('Diğer');
  const catOf=r=>{const k=r.it.cat||'Kategorisiz';return cats.indexOf(k)>=0?k:'Diğer'};
  const dtxt=r=>r.days===Infinity?'satış yok':'≈ '+(r.days<10?String(r.days).replace('.',','):fq(Math.round(r.days)))+' gün';
  const items=shown.map(r=>{const lv=r.days===Infinity?'yok':r.level,col=ORB_LV[lv][0];
    return {label:label(r.it),days:r.days,value:r.value,level:lv,color:col,cat:catOf(r),act:'open',v:r.it.sku,
      tip:{t:label(r.it),r:[[col,ORB_LV[lv][1],dtxt(r)],[col,'Stok · günlük satış',fq(r.stock)+' '+(r.it.unit||'Adet')+' · '+String(r.daily).replace('.',',')],[col,'Stok değeri',cf0.format(r.value)]]}}});
  const n={kritik:0,yakin:0,rahat:0,yok:0};items.forEach(i=>n[i.level]++);
  const ico=lv=>'<svg viewBox="0 0 16 16" aria-hidden="true">'+(lv==='kritik'?'<circle cx="8" cy="8" r="6.5" fill="none" stroke="var(--red)" stroke-width="1.5" stroke-dasharray="2.5 2.5"/>':'')+
    '<circle cx="8" cy="8" r="4" style="fill:'+(lv==='yok'?'var(--surface)':ORB_LV[lv][0])+';stroke:'+(lv==='yok'?'var(--cx)':'none')+';stroke-width:2"/></svg>';
  const lg='<div class="orb-lg">'+['kritik','yakin','rahat','yok'].map(lv=>'<div>'+ico(lv)+'<span><b>'+n[lv]+'</b> · '+ORB_LV[lv][1]+'</span></div>').join('')+
    '<div class="orb-note">Uzaklık: kaç gün yeteceği (son 90 günün satış hızıyla). Büyüklük: stok değeri. Dilimler: kategoriler. Bir ürüne tıklayınca kartı açılır.'+(cov.length>MAXN?' En acil '+MAXN+' ürün gösteriliyor ('+fq(cov.length)+' içinden).':'')+'</div></div>';
  const tbl='<details class="orb-list"><summary>Liste olarak göster</summary><table><thead><tr><th>Ürün</th><th class="n">Stok</th><th class="n">Yeter</th><th>Durum</th></tr></thead><tbody>'+
    shown.slice(0,20).map((r,i)=>'<tr><td>'+esc(label(r.it))+'</td><td class="n">'+fq(r.stock)+'</td><td class="n">'+dtxt(r)+'</td><td>'+ORB_LV[items[i].level][1]+'</td></tr>').join('')+'</tbody></table></details>';
  return '<div class="card panel s7">'+head+'<div class="orbwrap">'+CH.orbit({items,cats,label:'Stok yörüngesi: ürünlerin stoğunun kaç gün yeteceği'})+lg+'</div>'+tbl+'</div>';
}
function missingRates(){return CURS.filter(c=>c!=='TRY'&&Object.keys(D.prices).some(k=>D.prices[k].cur===c&&D.items[k]&&D.items[k].active!==false)&&!(D.cfg.rates[c]>0))}
/* ================= Ürünler ================= */
function filtered(){
  const q=lc(ui.q.trim());
  return IDX.list.filter(it=>{
    const st=stOf(it);
    if(ui.flt==='off'){if(st!=='off')return false}else{if(st==='off')return false;if(ui.flt==='low'&&st!=='low')return false;if(ui.flt==='out'&&st!=='out')return false;if(ui.flt==='serial'&&!it.serial)return false}
    if(ui.cat&&it.cat!==ui.cat)return false;
    if(q&&IDX.s[it.sku].indexOf(q)<0)return false;
    return true;
  });
}
/* ---------- Ürün fotoğrafları (js/photo.js) ---------- */
const PH=window.SSPhoto;
const photosOf=it=>it&&Array.isArray(it.photos)?it.photos:[];
const phImg=(id,cls)=>'<span class="ph-frame '+(cls||'')+'"><img data-ph="'+esc(id)+'" alt="" decoding="async"></span>';
ui.pview=(()=>{try{return localStorage.getItem('hmstock-urun-gorunum')||'list'}catch(e){return 'list'}})();
/** Katalog kartı (ızgara görünümü). */
function itemCard(it){
  const t=IDX.tot[it.sku]||0,ph=photosOf(it)[0],lp=C.listPriceTRY(D,it.sku);
  return '<button class="pcard'+(it.active===false?' off':'')+'" data-a="open" data-v="'+esc(it.sku)+'" data-swipe-r="qsadd" data-swipe-rl="Satışa ekle" data-swipe-l="edit" data-swipe-ll="Düzenle">'+
    '<span class="pc-img">'+(ph?phImg(ph):'')+'<span class="pc-ico'+(typeOfIt(it)?' pc-sil':'')+'" aria-hidden="true">'+(typeOfIt(it)?ART.watchSvg(typeOfIt(it)):catSvg(it))+'</span>'+(photosOf(it).length>1?'<span class="pc-n">'+photosOf(it).length+'</span>':'')+'</span>'+
    '<span class="pc-b"><b>'+esc(it.model)+'</b><small>'+esc([it.brand,vtxt(it)].filter(Boolean).join(' · ')||it.sku)+'</small>'+
    '<span class="pc-f"><span class="num pc-p">'+(it.flex?'<span class="tag">mezat</span>':lp.sell?cf0.format(lp.sell):'—')+'</span><span class="pc-q num">'+fq(t)+' '+esc(it.unit||'Adet')+'</span></span>'+pill(it)+'</span></button>';
}
/** Ürün kartının tepesindeki galeri. */
function galleryHtml(it){
  const ps=photosOf(it);
  if(!ps.length)return '<button class="gal-empty" data-a="phadd" data-v="'+esc(it.sku)+'">'+(typeOfIt(it)?'<span class="gal-sil">'+ART.watchSvg(typeOfIt(it))+'</span>':'')+phI('plus-circle')+'<span>Fotoğraf ekle</span><small>kamerayla çekin ya da galeriden seçin</small></button>';
  return '<div class="gal"><div class="gal-track" id="galtrack">'+ps.map((id,i)=>'<button class="gal-s" data-a="phzoom" data-v="'+esc(it.sku)+'" data-i="'+i+'" aria-label="Fotoğraf '+(i+1)+'">'+phImg(id,'kb')+'</button>').join('')+'</div>'+
    (ps.length>1?'<div class="gal-dots">'+ps.map((_,i)=>'<i class="'+(i?'':'on')+'"></i>').join('')+'</div>':'')+'</div>';
}
/** Tam ekran fotoğraf görüntüleyici: büyüyerek açılır, ‹ › ve kaydırma ile gezilir. */
function lightbox(sku,i){
  const ps=photosOf(D.items[sku]);if(!ps.length)return;
  i=((+i||0)+ps.length)%ps.length;
  let el=$('#lbx');
  if(!el){el=document.createElement('div');el.id='lbx';el.className='lbx';document.body.appendChild(el)}
  el.dataset.sku=sku;el.dataset.i=i;
  el.innerHTML='<button class="lbx-x" data-a="lbxclose" aria-label="Kapat">×</button>'+(ps.length>1?'<button class="lbx-p" data-a="lbxgo" data-v="-1" aria-label="Önceki">‹</button><button class="lbx-n" data-a="lbxgo" data-v="1" aria-label="Sonraki">›</button>':'')+
    '<figure class="lbx-f">'+phImg(ps[i],'lbx-im')+'<figcaption>'+esc(D.items[sku].model)+(ps.length>1?' · '+(i+1)+' / '+ps.length:'')+'</figcaption></figure>';
  requestAnimationFrame(()=>el.classList.add('on'));
}
function lightboxClose(){const el=$('#lbx');if(!el)return;el.classList.remove('on');setTimeout(()=>el.remove(),320)}
/** Ürün formundaki fotoğraf şeridi (ui.fph: düzenlenen liste). */
function formPhotosHtml(){
  const ps=ui.fph||[];
  return ps.map((id,i)=>'<div class="fph'+(i?'':' cover')+'">'+phImg(id)+(i?'<button type="button" class="fph-c" data-a="fphcover" data-v="'+i+'" title="Kapak yap" aria-label="Kapak yap">★</button>':'<span class="fph-k">kapak</span>')+
    '<button type="button" class="fph-x" data-a="fphdel" data-v="'+i+'" aria-label="Fotoğrafı çıkar">×</button></div>').join('')+
    '<label class="fph-add">'+phI('plus-circle')+'<span>Kamera</span><input type="file" id="f-phcam" accept="image/*" capture="environment" hidden></label>'+
    '<label class="fph-add">'+phI('folder-open')+'<span>Galeri</span><input type="file" id="f-phgal" accept="image/*" multiple hidden></label>';
}
async function addPhotos(files,onDone){
  if(!PH){toast('Fotoğraf desteği yok.');return []}
  const out=[];
  for(const f of [...files].slice(0,12)){try{out.push(await PH.add(f))}catch(e){toast(e.message||'Fotoğraf eklenemedi')}}
  if(onDone)onDone(out);return out;
}
/* ---------- İlan kartı: ürünün paylaşılabilir görseli (1080×1350, Instagram dikey) ---------- */
const ILAN_THEMES={gece:{l:'Gece',bg:['#05070f','#0d1430'],ink:'#f3f5ff',mut:'#9aa3c7',acc:'#8F82FF',line:'rgba(255,255,255,.14)'},
  gumus:{l:'Gümüş',bg:['#eef0f3','#c9ced6'],ink:'#13161c',mut:'#4d5563',acc:'#2f6b1d',line:'rgba(0,0,0,.14)'},
  altin:{l:'Altın',bg:['#120d05','#2a1d08'],ink:'#fbf3df',mut:'#c9b78d',acc:'#e3b04b',line:'rgba(227,176,75,.25)'}};
const ilanSt={sku:'',ph:0,theme:'gece',price:'liste',ptext:'',note:'',badges:[],frame:'yok'};
const ILAN_BADGES={yeni:'Yeni geldi',mezat:'Mezatta',son:'Son 1 adet',kutu:'Kutulu, belgeli',indirim:'İndirimde'};
function ilanSheet(sku){
  const it=D.items[sku];if(!it)return;
  Object.assign(ilanSt,{sku,ph:0,price:it.flex?'acilis':'liste',ptext:'',note:'',badges:it.flex?['mezat']:(IDX.tot[sku]===1?['son']:[]),frame:'yok'});
  const ps=photosOf(it),lp=C.listPriceTRY(D,sku);
  let h='<h3>İlan kartı</h3><div class="row-s">'+esc(label(it))+' · WhatsApp, Instagram'+(MOD('mezat')?' ya da mezat grubunda':'’da')+' paylaşmak için</div>';
  h+='<div class="ilan-g"><div class="ilan-prev"><canvas id="ilancv" width="1080" height="1350" aria-label="İlan kartı önizlemesi"></canvas></div><div class="form" style="padding:0">';
  if(ps.length>1)h+='<div><span class="row-s">Fotoğraf</span><div class="ilan-phs">'+ps.map((id,i)=>'<button type="button" class="ilan-ph" data-a="ilanph" data-v="'+i+'" aria-pressed="'+(i===0)+'">'+phImg(id)+'</button>').join('')+'</div></div>';
  if(!ps.length)h+='<div class="hint">Bu ürünün fotoğrafı yok; kart fotoğrafsız hazırlanır. <button class="linkbtn" data-a="phadd" data-v="'+esc(sku)+'">Fotoğraf ekle</button></div>';
  h+='<div><span class="row-s">Tema</span><div class="chips" style="margin-top:6px">'+Object.keys(ILAN_THEMES).map(k=>'<button type="button" class="chip" data-a="ilanth" data-v="'+k+'" aria-pressed="'+(k==='gece')+'">'+ILAN_THEMES[k].l+'</button>').join('')+'</div></div>';
  h+='<div><span class="row-s">Fiyat</span><div class="chips" style="margin-top:6px">'+[['liste','Liste fiyatı'+(lp.sell?' ('+cf0.format(lp.sell)+')':'')],['acilis','Açılış fiyatı'],['sor','Fiyat sorunuz'],['yok','Fiyat yok']].filter(x=>x[0]!=='acilis'||MOD('mezat')||it.flex).map(x=>'<button type="button" class="chip" data-a="ilanpr" data-v="'+x[0]+'" aria-pressed="'+(x[0]===ilanSt.price)+'">'+x[1]+'</button>').join('')+'</div></div>';
  h+='<label id="ilan-ptw"'+(ilanSt.price==='acilis'?'':' hidden')+'><span>Açılış fiyatı <span class="opt">TL</span></span><input type="text" inputmode="decimal" id="ilan-pt" placeholder="örn. 25000"></label>';
  h+='<div><span class="row-s">Rozetler <span class="opt">birden çok seçilebilir</span></span><div class="chips" style="margin-top:6px">'+Object.keys(ILAN_BADGES).filter(k=>k!=='mezat'||MOD('mezat')||it.flex).map(k=>'<button type="button" class="chip" data-a="ilanbd" data-v="'+k+'" aria-pressed="'+ilanSt.badges.includes(k)+'">'+ILAN_BADGES[k]+'</button>').join('')+'</div></div>';
  h+='<div><span class="row-s">Çerçeve</span><div class="chips" style="margin-top:6px">'+[['yok','Yok'],['gravur','Gravür'],['ince','İnce altın çizgi']].map(x=>'<button type="button" class="chip" data-a="ilanfr" data-v="'+x[0]+'" aria-pressed="'+(ilanSt.frame===x[0])+'">'+x[1]+'</button>').join('')+'</div></div>';
  h+='<label><span>Üst yazı <span class="opt">örn. '+(MOD('mezat')?'Mezatta · 12 Ekim 21.00':'Hafta sonuna özel')+'</span></span><input type="text" id="ilan-note" value="'+esc(ilanSt.note)+'" maxlength="40"></label>';
  h+='<div class="btn-row"><button class="btn primary" data-a="ilanshare">'+phI('upload-simple')+' Paylaş</button><button class="btn" data-a="ilansave">'+phI('download-simple')+' İndir</button><button class="btn" data-a="close">Kapat</button></div></div></div>';
  openSheet(h);drawIlan();
}
function rrect(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}
function wrapText(g,t,max){const out=[];let line='';for(const w of String(t).split(/\s+/)){const tt=line?line+' '+w:w;if(g.measureText(tt).width>max&&line){out.push(line);line=w}else line=tt}if(line)out.push(line);return out}
async function drawIlan(){
  const cv=$('#ilancv');if(!cv)return;
  const it=D.items[ilanSt.sku];if(!it)return;
  const T=ILAN_THEMES[ilanSt.theme],g=cv.getContext('2d'),W=1080,H=1350,F='"DM Sans", Geist, "Segoe UI", system-ui, sans-serif';
  try{await document.fonts.ready}catch(e){}
  const bg=g.createLinearGradient(0,0,W,H);bg.addColorStop(0,T.bg[0]);bg.addColorStop(1,T.bg[1]);g.fillStyle=bg;g.fillRect(0,0,W,H);
  if(ilanSt.theme!=='gumus'){let s=7;const rnd=()=>{s=(s*16807)%2147483647;return s/2147483647};for(let i=0;i<160;i++){g.globalAlpha=.15+rnd()*.6;g.fillStyle='#fff';g.beginPath();g.arc(rnd()*W,rnd()*H*.62,rnd()*1.8+.3,0,7);g.fill()}g.globalAlpha=1}
  // fotoğraf
  const id=photosOf(it)[ilanSt.ph],px=60,py=150,pw=W-120,ph=760;
  let img=null;if(id&&PH){const u=await PH.url(id);if(u)img=await new Promise(r=>{const im=new Image();im.onload=()=>r(im);im.onerror=()=>r(null);im.src=u})}
  g.save();rrect(g,px,py,pw,ph,36);g.clip();
  if(img){const k=Math.max(pw/img.width,ph/img.height),w=img.width*k,h=img.height*k;g.drawImage(img,px+(pw-w)/2,py+(ph-h)/2,w,h)}
  else{g.fillStyle=T.line;g.fillRect(px,py,pw,ph);g.strokeStyle=T.mut;g.lineWidth=6;g.lineJoin='round';const cx=W/2,cy=py+ph/2;g.beginPath();g.moveTo(cx,cy-130);g.lineTo(cx+120,cy-65);g.lineTo(cx+120,cy+65);g.lineTo(cx,cy+130);g.lineTo(cx-120,cy+65);g.lineTo(cx-120,cy-65);g.closePath();g.moveTo(cx-120,cy-65);g.lineTo(cx,cy);g.lineTo(cx+120,cy-65);g.moveTo(cx,cy);g.lineTo(cx,cy+130);g.stroke()}   // fotoğraf yoksa nötr kutu
  const sh=g.createLinearGradient(0,py+ph-220,0,py+ph);sh.addColorStop(0,'rgba(0,0,0,0)');sh.addColorStop(1,'rgba(0,0,0,.45)');g.fillStyle=sh;g.fillRect(px,py+ph-220,pw,220);
  g.restore();
  g.strokeStyle=T.line;g.lineWidth=2;rrect(g,px,py,pw,ph,36);g.stroke();
  // logo
  g.fillStyle=T.acc;rrect(g,60,52,150,66,14);g.fill();g.fillStyle=ilanSt.theme==='gumus'?'#fff':'#0b0d12';g.font='800 34px '+F;g.textBaseline='middle';g.textAlign='center';g.fillText('Shizu',135,86);
  g.textAlign='left';g.fillStyle=T.ink;g.font='600 26px '+F;g.fillText((D.cfg.company||'StokShizu').toUpperCase(),232,76);g.fillStyle=T.mut;g.font='400 22px '+F;g.fillText(D.cfg.company?'StokShizu':'Stok · satış · cari',232,104);
  const note=(gv('#ilan-note')||'').trim();
  if(note){g.font='700 26px '+F;const w=g.measureText(note).width+44;g.fillStyle=T.acc;rrect(g,W-60-w,56,w,58,29);g.fill();g.fillStyle=ilanSt.theme==='gumus'?'#fff':'#0b0d12';g.textAlign='center';g.fillText(note,W-60-w/2,86);g.textAlign='left'}
  // metin
  let y=py+ph+70;g.textBaseline='alphabetic';
  if(it.brand){g.fillStyle=T.acc;g.font='700 30px '+F;g.fillText(it.brand.toUpperCase().split('').join(' '),60,y);y+=66}
  g.fillStyle=T.ink;g.font='750 58px '+F;
  wrapText(g,it.model,W-120).slice(0,2).forEach(l=>{g.fillText(l,60,y);y+=66});
  const det=[vtxt(it),it.cat&&it.cat!=='Genel'?it.cat:'',it.warr?it.warr+' ay garanti':''].filter(Boolean).join(' · ');
  if(det){g.fillStyle=T.mut;g.font='400 30px '+F;g.fillText(det.slice(0,60),60,y);y+=50}
  // rozetler: "Yeni geldi" fotoğrafın sağ üstünde mühür, diğerleri sol altta şerit
  const bd=ilanSt.badges.filter(k=>ILAN_BADGES[k]);
  if(bd.includes('yeni')){const sx=px+pw-110,sy=py+110,R=82;g.save();g.translate(sx,sy);g.rotate(-.18);g.beginPath();for(let i=0;i<48;i++){const a=i/48*Math.PI*2,r=i%2?R:R-9;g.lineTo(Math.cos(a)*r,Math.sin(a)*r)}g.closePath();g.fillStyle=T.acc;g.fill();
    g.strokeStyle=ilanSt.theme==='gumus'?'rgba(255,255,255,.6)':'rgba(11,13,18,.55)';g.lineWidth=2;g.beginPath();g.arc(0,0,R-20,0,7);g.stroke();
    g.fillStyle=ilanSt.theme==='gumus'?'#fff':'#0b0d12';g.textAlign='center';g.textBaseline='middle';g.font='900 30px '+F;g.fillText('YENİ',0,-12);g.font='700 22px '+F;g.fillText('GELDİ',0,18);g.restore();g.textAlign='left'}
  let bx=px+24,by=py+ph-28;
  bd.filter(k=>k!=='yeni').forEach(k=>{const tt=ILAN_BADGES[k].toUpperCase();g.font='800 24px '+F;const w=g.measureText(tt).width+40;
    g.fillStyle=k==='indirim'?'#ff5d6c':k==='son'?'#ffb020':'rgba(10,12,20,.78)';rrect(g,bx,by-46,w,46,23);g.fill();
    g.strokeStyle=k==='mezat'||k==='kutu'?T.acc:'rgba(255,255,255,.2)';g.lineWidth=2;rrect(g,bx,by-46,w,46,23);g.stroke();
    g.fillStyle=k==='son'?'#1a1200':'#fff';g.textBaseline='middle';g.fillText(tt,bx+20,by-22);g.textBaseline='alphabetic';bx+=w+12});
  // fiyat
  const lp=C.listPriceTRY(D,ilanSt.sku),pt=pnum(gv('#ilan-pt')),pr=ilanSt.price;
  const ptxt=pr==='liste'&&lp.sell?cf0.format(lp.sell):pr==='acilis'&&pt>0?'Açılış '+cf0.format(pt):pr==='sor'?'Fiyat için yazın':'';
  if(ptxt){g.font='800 56px '+F;const w=g.measureText(ptxt).width+60;g.fillStyle=T.acc;rrect(g,60,H-150,w,92,46);g.fill();g.fillStyle=ilanSt.theme==='gumus'?'#fff':'#0b0d12';g.textBaseline='middle';g.fillText(ptxt,90,H-104);g.textBaseline='alphabetic'}
  if(D.cfg.phone){g.fillStyle=T.mut;g.font='500 28px '+F;g.textAlign='right';g.fillText(D.cfg.phone,W-60,H-92);g.textAlign='left'}
  // çerçeve
  if(ilanSt.frame==='ince'){g.strokeStyle=ilanSt.theme==='gumus'?'#9a7b2f':'#d9b25a';g.lineWidth=3;rrect(g,22,22,W-44,H-44,28);g.stroke()}
  if(ilanSt.frame==='gravur'){
    const c=ilanSt.theme==='gumus'?'#5b6270':'#d9b25a';g.strokeStyle=c;g.fillStyle=c;
    g.lineWidth=3;g.strokeRect(18,18,W-36,H-36);g.lineWidth=1.2;g.strokeRect(30,30,W-60,H-60);
    // köşe süsleri: çeyrek kıvrımlar ve baklava
    [[30,30,0],[W-30,30,1],[W-30,H-30,2],[30,H-30,3]].forEach(([x,y,k])=>{g.save();g.translate(x,y);g.rotate(k*Math.PI/2);
      g.lineWidth=2;g.beginPath();g.arc(0,0,34,0,Math.PI/2);g.stroke();g.beginPath();g.arc(0,0,22,0,Math.PI/2);g.stroke();
      g.beginPath();g.moveTo(14,14);g.lineTo(20,8);g.lineTo(26,14);g.lineTo(20,20);g.closePath();g.fill();
      g.lineWidth=1.2;g.beginPath();g.moveTo(40,0);g.quadraticCurveTo(60,10,90,0);g.stroke();g.beginPath();g.moveTo(0,40);g.quadraticCurveTo(10,60,0,90);g.stroke();g.restore()});
    // üst ve alt orta süs
    [[W/2,18],[W/2,H-18]].forEach(([x,y])=>{g.beginPath();g.moveTo(x-10,y);g.lineTo(x,y-9);g.lineTo(x+10,y);g.lineTo(x,y+9);g.closePath();g.fill()});
  }
}
function ilanBlob(){return new Promise(r=>{const cv=$('#ilancv');if(!cv)return r(null);cv.toBlob(b=>r(b),'image/jpeg',.92)})}
async function ilanShare(save){
  await drawIlan();const b=await ilanBlob();if(!b){toast('Kart hazırlanamadı.');return}
  const it=D.items[ilanSt.sku],name='ilan-'+norm(it.model).slice(0,24)+'.jpg';
  if(!save&&TEL()){const r=await SSTelefon.shareBlob(name,b);if(!r.ok)toast('Paylaşılamadı: '+(r.error||'bilinmeyen hata'));return}
  if(!save&&navigator.canShare){const f=new File([b],name,{type:'image/jpeg'});if(navigator.canShare({files:[f]})){try{await navigator.share({files:[f],title:it.model});return}catch(e){if(e&&e.name==='AbortError')return}}}
  await saveBlob(name,b);if(!save)toast('Paylaşım bu cihazda yok; kart indirildi.');
}
function itemRow(it){
  const t=IDX.tot[it.sku]||0;
  const ph=photosOf(it)[0];
  return '<button class="row'+(it.active===false?' off':'')+'" data-a="open" data-v="'+esc(it.sku)+'" data-swipe-r="qsadd" data-swipe-rl="Satışa ekle" data-swipe-l="edit" data-swipe-ll="Düzenle"><div class="row-h"><span class="av'+(ph?' av-ph':'')+'" aria-hidden="true">'+(ph?phImg(ph):catSvg(it))+'</span><div class="grow"><div class="row-t">'+esc(it.model)+(it.serial?' <span class="tag">seri</span>':'')+(it.flex?' <span class="tag">mezat</span>':'')+'</div>'+
    (vtxt(it)?'<div class="row-s">'+esc(vtxt(it))+'</div>':'')+'<div class="row-s">'+esc(it.sku)+(it.brand?' · '+esc(it.brand):'')+'</div></div>'+
    '<div class="qty num"><b>'+fq(t)+'</b><span class="u">'+esc(it.unit||'Adet')+'</span><br>'+pill(it)+'</div></div></button>';
}
function serialHit(){
  const q=lc(ui.q.trim());if(q.length<3)return '';
  const hits=[];for(const k in IDX.snIdx){if(k.indexOf(q)>=0){hits.push([k,IDX.snIdx[k]]);if(hits.length>=5)break}}
  if(!hits.length)return '';
  return '<h2 style="margin-top:0">Seri numarası eşleşmeleri</h2><div class="list" style="margin-bottom:14px">'+hits.map(([k,sku])=>{const r=IDX.sn[sku][k];
    return '<button class="row" data-a="serial" data-v="'+esc(sku)+'" data-s="'+esc(r.sn)+'"><div class="row-h"><div class="grow"><div class="row-t">'+esc(r.sn)+'</div><div class="row-s">'+esc(itemLabel(sku))+'</div></div><div class="qty">'+(r.inStock?'<span class="pill ok">Stokta</span>':'<span class="pill off">'+(r.sale?'Satıldı':'Stokta değil')+'</span>')+'</div></div></button>'}).join('')+'</div>';
}
function listHtml(){
  const r=filtered();
  const sh=serialHit();
  if(!r.length)return sh+(Object.keys(D.items).length?'<div class="card empty">Eşleşen ürün yok. Aramayı ya da filtreyi değiştirin veya yeni ürün ekleyin.</div>':'<div class="card empty">Henüz ürün yok. İlk ürününüzü ekleyin; hazır listeniz varsa Ayarlar → Dosyalar’dan Excel ile yükleyin.</div>');
  // Aramasız düz listede aynı ürünün beden ve renkleri tek satırda toplanır.
  const grp=ui.pview!=='grid'&&ui.flt==='all'&&!ui.q.trim(),all=grp?SSCesit.rows(r):r,shown=all.slice(0,ui.lim);
  return sh+'<div class="row-s" style="margin-bottom:8px">'+fq(r.length)+' ürün'+(shown.length<all.length?' · ilk '+shown.length+' gösteriliyor':'')+'</div>'+(ui.pview==='grid'?'<div class="pgrid">'+shown.map(itemCard).join('')+'</div>':'<div class="list">'+(grp?shown.map(x=>x.g?SSCesit.row(x):itemRow(x.it)).join(''):shown.map(itemRow).join(''))+'</div>')+
    (shown.length<all.length?'<button class="btn block more" data-a="more">Daha fazla göster ('+fq(all.length-shown.length)+')</button>':'');
}
/* Ürünler: kategori yongaları (ikonlu). Kategorinin ikonu, içindeki ürünlerin en sık eşleştiği ikondur. */
function catChipsHtml(){
  if(!IDX.cats.length)return '';
  const keyOf={};
  IDX.list.forEach(it=>{if(!it.cat)return;const k=catKeyOf(it),m=keyOf[it.cat]||(keyOf[it.cat]={});m[k]=(m[k]||0)+1});
  const top=c=>{const m=keyOf[c]||{};let b='box',n=0;for(const k in m)if(m[k]>n){b=k;n=m[k]}return b};
  const ic=k=>phI(CAT_ICON[k]||'package');
  return '<div class="catchips" role="group" aria-label="Kategori">'+
    '<button class="catchip" data-a="catf" data-v="" aria-pressed="'+(!ui.cat)+'"><span class="cc-i">'+ic('box')+'</span>Tümü</button>'+
    IDX.cats.map(c=>'<button class="catchip" data-a="catf" data-v="'+esc(c)+'" aria-pressed="'+(ui.cat===c)+'"><span class="cc-i">'+ic(top(c))+'</span>'+esc(c)+'</button>').join('')+'</div>';
}
function stockView(){
  if(!ready)return '<div class="loading">'+tbI()+'Veriler yükleniyor…</div>';
  const fl=[['all','Aktif'],['low','Kritik'],['out','Tükendi'],['serial','Seri takipli'],['off','Pasif']];
  return '<div class="tools"><input type="search" id="q" placeholder="Ürün, marka, barkod ya da seri no ara" value="'+esc(ui.q)+'" aria-label="Ürün ara" enterkeyhint="search">'+
    catChipsHtml()+
    '<div class="chips">'+fl.map(f=>'<button class="chip" data-a="flt" data-v="'+f[0]+'" aria-pressed="'+(ui.flt===f[0])+'">'+f[1]+'</button>').join('')+SSSkt.chip()+SSFiyat.chip()+SSSube.chip()+'<button class="chip" data-a="lblall" title="Listede görünen ürünlerin her biri için bir etiket">Etiketler (PDF)</button><span class="pview" role="group" aria-label="Görünüm"><button class="chip" data-a="pview" data-v="list" aria-pressed="'+(ui.pview!=='grid')+'" title="Liste">☰</button><button class="chip" data-a="pview" data-v="grid" aria-pressed="'+(ui.pview==='grid')+'" title="Katalog (fotoğraflı)">▦</button></span></div></div><div id="plist">'+listHtml()+'</div>';
}

/* ================= Alt sayfa ================= */
/* Android web görünümünde (HTML-to-APK) geri tuşu açık pencereyi kapatsın, uygulamadan çıkmasın. */
const backNav=()=>inWebView()||!!window.__HM_SINGLE;
let sheetPushed=false;
function sheetPush(){if(!backNav()||sheetPushed)return;try{history.pushState({hm:'sheet'},'');sheetPushed=true}catch(e){}}
window.addEventListener('popstate',()=>{if(!sheetPushed)return;sheetPushed=false;if($('#sheetHost').firstChild)closeSheet()});
/* Pencere açıkken arkası odak almaz; kapanınca odak, pencereyi açan düğmeye döner. */
let sheetFrom=null;
function bgInert(on){
  if(on&&!$('#sheetHost').firstChild)sheetFrom=document.activeElement;
  document.querySelectorAll('.top,#main,.nav,#fab,#qsfab').forEach(e=>{e.inert=on});
  if(!on){const f=sheetFrom;sheetFrom=null;if(f&&f.isConnected&&f.matches('button'))f.focus({preventScroll:true})}
}
function openSheet(h){sheetPush();bgInert(true);$('#sheetHost').innerHTML='<div class="back" data-a="bg"><div class="sheet" role="dialog" aria-modal="true" tabindex="-1"><div class="grab"></div>'+h+'</div></div>';const s=$('#sheetHost .sheet');if(s)s.focus({preventScroll:true})}
/* Kapanan pencere hayalet kaba taşınır ve orada kayarak kaybolur; #sheetHost hemen boşalır (kod hemen yenisini açabilir). */
function closeSheet(){if(vc.on)vcStop();scanStop();const host=$('#sheetHost'),b=host.querySelector('.back');ui.confirm='';
  if(b&&!document.documentElement.classList.contains('calm')){let g=$('#sheetGhost');if(!g){g=document.createElement('div');g.id='sheetGhost';g.setAttribute('aria-hidden','true');document.body.appendChild(g)}
    b.querySelectorAll('[id]').forEach(e=>e.removeAttribute('id'));b.removeAttribute('data-a');b.classList.add('closing');g.appendChild(b);setTimeout(()=>b.remove(),340)}
  host.innerHTML='';bgInert(false)}

/* ---------- Ses: mikrofon simgesi, tarayıcının Türkçe ses tanıma motoru (Stok Kurdu'nun sesli kipi aşağıda) ---------- */
const MIC_SVG='<svg viewBox="0 0 24 24" class="mic-i" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/></svg>';
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
let vc={rec:null,on:false,last:null};
function vcCtx(){
  return {items:IDX.list.filter(it=>it.active!==false).map(it=>({sku:it.sku,brand:it.brand,model:it.model,renk:it.renk,code:it.barcode,beden:it.beden,cat:it.cat,unit:it.unit})),
    parties:Object.values(D.parties||{}).map(p=>({id:p.id,name:p.name,kind:p.kind}))};
}
/** Sesli komut artık Stok Kurdu'nun sesli kipi: pencere mikrofonla açılır, yanıt sesli okunur. */
function voiceOpen(){aiSheet(true)}
function vcStop(){try{if(vc.rec)vc.rec.abort()}catch(e){}vc.on=false;vc.rec=null}
/** Çevrimdışı soru yanıtı (komut ayrıştırıcının sorgusu): kâr, ciro, borç, hedef, stok. */
function vcAnswer(r){
  const now=Date.now(),t0=new Date();t0.setHours(0,0,0,0);
  const from=r.period==='bugun'?t0.getTime():r.period==='hafta'?now-7*864e5:new Date(t0.getFullYear(),t0.getMonth(),1).getTime();
  const pl={bugun:'Bugün',hafta:'Son 7 günde',ay:'Bu ay'}[r.period||'ay'],ps=C.periodSum(D,IDX,from,now);
  if(r.query==='kar')return pl+' brüt kâr <b>'+cf0.format(ps.profit)+'</b> ('+fq(ps.cnt)+' ürün, ciro '+cf0.format(ps.gross)+').';
  if(r.query==='ciro')return pl+' ciro <b>'+cf0.format(ps.gross)+'</b>, '+fq(ps.cnt)+' ürün satıldı.';
  if(r.query==='satis')return pl+' <b>'+fq(ps.cnt)+'</b> ürün satıldı (ciro '+cf0.format(ps.gross)+').';
  if(r.query==='borc'){const o=debtOv(now);return o.incurred>0?'Kalan borç <b>'+cf0.format(o.remaining)+'</b>; borcun <b>%'+Math.round(o.pct*100)+'</b>’i kapandı.'+(o.payoff?' Bu hızla '+new Intl.DateTimeFormat('tr-TR',{month:'long',year:'numeric'}).format(o.payoff)+' civarı biter.':''):'Kayıtlı borç yok.'}
  if(r.query==='hedef'){const g=salesTgt(now);return g?(g.done?'Bu ayın hedefi tamam.':'Bu ay hedefe <b>'+g.left+' ürün</b> kaldı (ay sonuna '+g.daysLeft+' gün).'):'Bu ay için hedef hesaplanamadı (taksit planı yok).'}
  if(r.query==='stok'){if(!r.sku)return 'Hangi ürünü sorduğunuz anlaşılamadı.';const it=D.items[r.sku];return esc(label(it))+': stokta <b>'+fq(IDX.tot[r.sku]||0)+'</b> adet.'}
  const td=C.periodSum(D,IDX,t0.getTime(),now),o=debtOv(now);
  return 'Bugün '+fq(td.cnt)+' ürün, ciro '+cf0.format(td.gross)+', kâr '+cf0.format(td.profit)+'.'+(o.incurred>0?' Kalan borç '+cf0.format(o.remaining)+'.':'');
}
/* ---------- "Ya şöyle olursa?" borç simülatörü (js/borc.js simulate) ---------- */
let simSt=null;
/** Bugünkü gerçek durum: kalan borç, son 3 ayın aylık ödeme hızı, aylık satış adedi, ürün başı kâr, ortalama fiyat. */
function simBase(){
  const now=Date.now(),o=debtOv(now),p90=C.periodSum(D,IDX,now-90*864e5,now),up=BR.unitProfit(C,D,IDX,now);
  const units=Math.max(0,Math.round(p90.cnt/3*10)/10),profit=up.v||0,avgP=p90.cnt>0?p90.gross/p90.cnt:0,potential=units*profit;
  const pace=o.pace||0,share=potential>0&&pace>0?Math.min(1,Math.max(.1,pace/potential)):1;
  return {now,rem:o.remaining,pace,units,profit,avgP,share:Math.round(share*20)/20,vat:D.cfg.vatDefault||20};
}
function simOpen(){
  if(!BR||!BR.simulate){toast('Simülatör bu sürümde yok.');return}
  const b=simBase();
  if(!(b.rem>0)){toast('Kalan borç görünmüyor; önce borcu girin (Cari → tedarikçi → açılış bakiyesi).');return}
  simSt={b,s:{units:b.units,priceDelta:0,share:b.share,extra:0}};
  const um=Math.max(20,Math.ceil(b.units*2.5)),pm=Math.max(5000,Math.round(b.avgP*.3/500)*500);
  const rng=(k,l,min,max,step,val,unit)=>'<label class="sim-l"><span>'+l+'<b id="sim-v-'+k+'"></b></span><input type="range" class="sim-r" data-k="'+k+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+val+'" aria-label="'+l+'"></label>';
  openSheet('<div class="sim"><h3>'+phI('target')+' Ya şöyle olursa?</h3>'+
    '<p class="row-s">Kaydırıcıları oynatın; borcun bitiş tarihi canlı değişir. Başlangıç değerleri son 3 ayınızdan: ayda <b>'+fq(b.units)+'</b> ürün, ürün başı <b>'+cf0.format(b.profit)+'</b> brüt kâr, ayda <b>'+cf0.format(b.pace)+'</b> ödeme.</p>'+
    '<div class="sim-out" id="sim-out"></div><div class="sim-chart" id="sim-chart"></div>'+
    '<div class="sim-rs">'+rng('units','Ayda satılan ürün',0,um,1,b.units)+rng('priceDelta','Ürün başı fiyat farkı',-pm,pm*2,250,0)+rng('share','Kârın borca ayrılan kısmı',.1,1,.05,b.share)+rng('extra','Ek aylık ödeme',0,Math.max(50000,Math.round(b.pace/1000)*1000),1000,0)+'</div>'+
    '<div class="chips sim-pre"><button class="chip" data-a="simpre" data-v="u2">Ayda +2 ürün</button><button class="chip" data-a="simpre" data-v="p10">Fiyatı %10 artır</button><button class="chip" data-a="simpre" data-v="all">Kârın tamamı borca</button><button class="chip" data-a="simpre" data-v="reset">Bugünkü duruma dön</button></div>'+
    '<div class="hint">Hesap: aylık ödeme = satılan ürün × (ürün başı kâr + fiyat farkının KDV’siz kısmı) × borca ayrılan pay + ek ödeme. Gerçek taksit planınızı değiştirmez; yalnızca “ne olurdu” sorusunu yanıtlar.</div>'+
    '<div class="btn-row"><button class="btn" data-a="close">Kapat</button></div></div>');
  simUpdate();
}
function simUpdate(){
  if(!simSt)return;const {b,s}=simSt;
  const base=BR.simulate(b.rem,{units:1,profit:b.pace,share:1},b.now);   // bugünkü ödeme hızı
  // Senaryo bugünkü gerçek ödeme hızına ayarlanır: kaydırıcılar başlangıçtayken aylık ödeme = son 3 ayın ödeme hızı;
  // her değişiklik bu hızı oranında artırır ya da azaltır (satış geçmişi yoksa doğrudan kâr üzerinden hesaplanır).
  const S0=b.units*b.profit*b.share,k=S0>0&&b.pace>0?b.pace/S0:1;
  const sc=BR.simulate(b.rem,{units:s.units,profit:b.profit,priceDelta:s.priceDelta,vat:b.vat,share:s.share*k,extra:s.extra},b.now);
  const mon=t=>t?new Intl.DateTimeFormat('tr-TR',{month:'long',year:'numeric'}).format(t):'—';
  const set=(k,v)=>{const e=$('#sim-v-'+k);if(e)e.textContent=v};
  set('units',fq(s.units)+' ürün');set('priceDelta',(s.priceDelta>0?'+':'')+cf0.format(s.priceDelta));set('share','%'+Math.round(s.share*100));set('extra',cf0.format(s.extra));
  let diff='';
  if(base.months!=null&&sc.months!=null){const d=base.months-sc.months;diff=d>0?'<span class="up">'+d+' ay erken</span>':d<0?'<span class="down">'+(-d)+' ay geç</span>':'<span>aynı ay</span>'}
  const out=$('#sim-out');
  if(out)out.innerHTML='<div class="sim-c"><small>Bu senaryoda borç biter</small><b>'+(sc.months==null?'bitmiyor':sc.months===0?'şimdi':esc(mon(sc.end)))+'</b><span>'+(sc.months?sc.months+' ay · ayda '+cf0.format(sc.monthly):'aylık ödeme '+cf0.format(sc.monthly))+'</span></div>'+
    '<div class="sim-c base"><small>Bugünkü hızla</small><b>'+(base.months==null?'ödeme yok':esc(mon(base.end)))+'</b><span>'+(base.months?base.months+' ay · ayda '+cf0.format(base.monthly):'')+'</span></div>'+
    '<div class="sim-d">'+diff+'</div>';
  // grafik: iki eğri
  const ch=$('#sim-chart');if(!ch)return;
  const W=560,H=150,n=Math.max(base.series.length,sc.series.length,2)-1,mx=b.rem||1;
  const path=ser=>ser.map((p,i)=>(i?'L':'M')+(p.m/n*W).toFixed(1)+' '+(H-8-(p.rem/mx)*(H-20)).toFixed(1)).join('');
  const yr=[];for(let m=12;m<n;m+=12)yr.push('<line x1="'+(m/n*W).toFixed(1)+'" y1="6" x2="'+(m/n*W).toFixed(1)+'" y2="'+(H-8)+'" class="sim-g"/><text x="'+(m/n*W+3).toFixed(1)+'" y="16" class="sim-t">'+(m/12)+'. yıl</text>');
  ch.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Kalan borç: bugünkü hız ve senaryo">'+yr.join('')+
    (base.months!=null?'<path d="'+path(base.series)+'" class="sim-p base"/>':'')+(sc.months!=null||sc.series.length>1?'<path d="'+path(sc.series)+'" class="sim-p"/>':'')+'</svg>'+
    '<div class="sim-leg"><span class="base">Bugünkü hız</span><span>Senaryo</span></div>';
}
/* ---------- Akıllı fiyat ve zamanlama (js/borc.js: priceBand, bestTimes, agingAdvice) ---------- */
/** Saat bölümü açıksa ürünün saat türü (siluet ve benzer satışlar için); saat değilse null. */
const typeOfIt=it=>ART&&MOD('saat')&&/^(watch|smartwatch|strap)$/.test(catKeyOf(it))?ART.watchType(it):null;
const advOpt=()=>({typeOf:typeOfIt,mezat:MOD('mezat')});
const BAND_SRC={urun:'bu ürünün son satışları',marka:'aynı markanın satışları',tur:'aynı türdeki ürünlerin satışları',liste:'liste fiyatı',yok:''};
const bandOf=sku=>BR&&BR.priceBand?BR.priceBand(C,D,IDX,sku,{typeOf:typeOfIt}):null;
/** Ürün kartında: satış aralığı, inilmemesi gereken fiyat ve (rafta bekliyorsa) öneri. */
function smartPriceHtml(sku){
  const b=bandOf(sku);if(!b||b.src==='yok')return '';
  const adv=(BR.agingAdvice(C,D,IDX,Date.now(),advOpt())||[]).find(x=>x.it.sku===sku);
  const W=280,x=v=>{const lo=Math.min(b.floor,b.lo)*.9,hi=Math.max(b.hi,b.floor)*1.08||1;return Math.max(0,Math.min(W,(v-lo)/(hi-lo)*W))};
  let h='<h2>Akıllı fiyat</h2><div class="card pad sp">';
  if(b.n){
    h+='<div class="sp-bar" role="img" aria-label="Satış aralığı"><svg viewBox="0 0 '+W+' 34"><rect x="0" y="14" width="'+W+'" height="6" rx="3" class="sp-tr"/><rect x="'+x(b.lo).toFixed(1)+'" y="11" width="'+Math.max(4,x(b.hi)-x(b.lo)).toFixed(1)+'" height="12" rx="6" class="sp-band"/>'+
      '<line x1="'+x(b.floor).toFixed(1)+'" y1="4" x2="'+x(b.floor).toFixed(1)+'" y2="30" class="sp-floor"/><circle cx="'+x(b.mid).toFixed(1)+'" cy="17" r="5" class="sp-mid"/></svg></div>'+
      '<div class="sp-k"><span>Satış aralığı<b>'+cf0.format(b.lo)+' – '+cf0.format(b.hi)+'</b></span><span>Ortanca<b>'+cf0.format(b.mid)+'</b></span><span class="bad">Zararsız en düşük<b>'+cf0.format(b.floor)+'</b></span></div>'+
      '<div class="row-s">'+esc(BAND_SRC[b.src])+' ('+b.n+' satış). '+(b.under?'<b style="color:var(--amber)">Aralığın alt ucu zararsız fiyatın altında; pazarlıkta '+cf0.format(b.floor)+' altına inmeyin.</b>':'Pazarlıkta <b>'+cf0.format(Math.max(b.floor,b.lo))+'</b> altına inmeyin.')+'</div>';
  } else h+='<div class="row-s">Henüz satış geçmişi yok; liste fiyatı <b>'+cf0.format(b.mid)+'</b>, zararsız en düşük <b>'+cf0.format(b.floor)+'</b>.</div>';
  if(adv)h+='<div class="sp-adv sp-'+adv.act+'">'+phI(adv.act==='mezat'?'scales':adv.act==='indir'?'tag':'star')+'<span>'+esc(adv.text)+'</span></div>';
  return h+'</div>';
}
/** Panel: ne zaman satıyorsunuz + rafta bekleyen ürünler için ilk üç öneri. */
function smartCardHtml(){
  if(!BR||!BR.bestTimes||!IDX.list.length)return '';
  const t=BR.bestTimes(C,D,IDX,Date.now(),180),adv=BR.agingAdvice(C,D,IDX,Date.now(),advOpt()).slice(0,3);
  if(!t.n&&!adv.length)return '';
  let h='<div class="card panel s12 smart"><div class="panel-h"><h4>'+phI('sparkle')+' Akıllı öneriler</h4><small>son 6 ayın satışlarından</small></div>';
  if(t.n){
    const mx=Math.max(1,...t.day.map(d=>d.n));
    h+='<div class="sm-days" role="img" aria-label="Haftanın günlerine göre satış">'+[1,2,3,4,5,6,0].map(i=>{const d=t.day[i];return '<span class="'+(t.topDay&&d.d===t.topDay.d?'top':'')+'"><i style="--h:'+(d.n/mx*100).toFixed(0)+'%"></i><small>'+['Paz','Pzt','Sal','Çar','Per','Cum','Cmt'][d.d]+'</small></span>'}).join('')+'</div>';
    h+='<div class="sm-tip">'+(t.enough&&t.best?'En çok <b>'+t.best.day+' '+t.best.slot+'</b> satıyorsunuz. O gün vitrini yenileyin, ilanları bir gün önce paylaşın.'+(t.lowDay&&t.lowDay.n<t.topDay.n/3?' <b>'+t.lowDay.l+'</b> en sakin gününüz: '+(MOD('mezat')?'mezat ve ilan':'ilan ve sayım')+' hazırlığına ayırabilirsiniz.':''):'Satış saatleri için daha fazla veri gerekiyor ('+t.n+' / 8 satış).')+'</div>';
  }
  if(adv.length)h+='<div class="sm-adv"><div class="kmt-tt">Rafta bekleyenler</div>'+adv.map(a=>'<div class="sm-r"><div class="grow"><b>'+esc(label(a.it))+'</b><small>'+esc(a.text)+' · bağlı para '+cf0.format(a.val)+'</small></div>'+
    (a.act==='mezat'?'<button class="btn" data-a="smmezat" data-v="'+esc(a.it.sku)+'">Mezata koy</button>':a.act==='indir'?'<button class="btn" data-a="edit" data-v="'+esc(a.it.sku)+'">Fiyatı düzenle</button>':'<button class="btn" data-a="ilan" data-v="'+esc(a.it.sku)+'">İlan kartı</button>')+'</div>').join('')+'</div>';
  return h+(MOD('borc')?'<div class="btn-row"><button class="btn" data-a="sim">'+phI('target')+' Ya şöyle olursa? Borç simülatörü</button></div>':'')+'</div>';
}
function detailSheet(sku){
  const it=D.items[sku];if(!it)return;
  const t=IDX.tot[sku]||0,p=D.prices[sku]||{buy:0,sell:0,cur:'TRY'},lp=C.listPriceTRY(D,sku),cst=IDX.cost[sku]||{avg:lp.buy,val:0};
  const recent=IDX.desc.filter(m=>m.sku===sku).slice(0,5);
  const cur=p.cur||'TRY',act=it.active!==false;
  let h=galleryHtml(it)+'<div class="row-h"><span class="av av-lg" aria-hidden="true">'+catSvg(it)+'</span><div class="grow"><h3>'+esc(it.model)+'</h3><div class="row-s">'+esc(vtxt(it))+(it.brand?(vtxt(it)?' · ':'')+esc(it.brand):'')+'</div></div><div class="qty num"><b>'+fq(t)+'</b><span class="u">'+esc(it.unit||'Adet')+'</span><br>'+pill(it)+'</div></div>';
  if(it.serial){
    const ins=C.serialsInStock(IDX,sku);
    h+='<h2>Stoktaki seri numaraları ('+ins.length+')</h2>'+(ins.length?'<div class="snlist">'+ins.map(s=>'<button class="snchip" data-a="serial" data-v="'+esc(sku)+'" data-s="'+esc(s)+'">'+esc(s)+'</button>').join('')+'</div>':'<div class="card empty">Stokta seri yok.</div>');
    const gone=C.serialsGone(IDX,sku);
    if(gone.length)h+='<details class="card pad" style="margin-top:8px"><summary>Satılan / çıkan seriler ('+gone.length+')</summary><div class="snlist" style="margin-top:8px">'+gone.slice(0,60).map(s=>'<button class="snchip off" data-a="serial" data-v="'+esc(sku)+'" data-s="'+esc(s)+'">'+esc(s)+'</button>').join('')+'</div></details>';
  }
  h+=SSSube.block(sku)+SSCesit.block(sku)+SSSkt.block(sku);
  h+='<h2>Ürün bilgisi</h2><dl class="card kv"><dt>Stok kodu</dt><dd>'+esc(it.sku)+'</dd><dt>Barkod</dt><dd>'+esc(it.barcode||'—')+'</dd><dt>Kategori</dt><dd>'+esc(it.cat||'—')+'</dd><dt>Seri takibi</dt><dd>'+(it.serial?'Evet':'Hayır')+'</dd>'+
    '<dt>Stok uyarısı</dt><dd class="num">'+fq(it.min||0)+'</dd><dt>KDV</dt><dd class="num">'+(C.vatOf(D,sku)?'%'+fq(C.vatOf(D,sku)):'Yok')+'</dd>'+(it.warr?'<dt>Garanti</dt><dd>'+esc(it.warr)+' ay</dd>':'')+
    '<dt>Tedarik süresi</dt><dd>'+esc(it.lead||D.cfg.leadDefault)+' gün</dd>'+(it.sup?'<dt>Tedarikçi</dt><dd>'+esc(partyName(it.sup))+'</dd>':'')+
    (it.flex?'<dt>Satış fiyatı</dt><dd><span class="tag">mezat · pazarlık</span> satışta yazılır'+(p.sell?'<br><small class="muted">tahmini '+cfx(p.sell,cur)+'</small>':'')+(it.floor?'<br><small class="muted">taban '+cf0.format(it.floor)+'</small>':'')+'</dd>':
    '<dt>Satış fiyatı</dt><dd class="num">'+cfx(p.sell,cur)+(cur!=='TRY'?'<br><small class="muted">'+(lp.ok?cf2.format(lp.sell):'kur yok')+'</small>':'')+'</dd>')+
    (canCost()?'<dt>Liste alış</dt><dd class="num">'+cfx(p.buy,cur)+'</dd><dt>Ortalama maliyet</dt><dd class="num">'+cf2.format(cst.avg||0)+'</dd><dt>Stok değeri</dt><dd class="num">'+cf0.format(cst.val||0)+'</dd>':'')+'</dl>'+
    (canCost()?smartPriceHtml(sku)+forecastLine(sku)+debtImpactLine(sku)+saleHistHtml(sku):'')+
    '<h2>Barkod etiketi</h2><div class="card pad lblcard">'+labelSvg(it)+
      (it.barcode?'':'<div class="hint" style="margin-top:10px">Bu ürünün barkodu yok; etikete stok kodu basılır, programın okuyucusu onu da tanır. İsterseniz bir barkod oluşturun.</div>')+
      '<div class="btn-row"><label style="flex:0 0 110px"><span>Adet</span><input type="number" id="lblq" min="1" max="500" value="'+Math.max(1,Math.min(21,IDX.tot[sku]>0?IDX.tot[sku]:1))+'"></label>'+
      '<button class="btn primary" data-a="lblpdf" data-v="'+esc(sku)+'" style="align-self:flex-end">Etiket PDF</button>'+(it.barcode?'':'<button class="btn" data-a="genbcsave" data-v="'+esc(sku)+'" style="align-self:flex-end">Barkod oluştur</button>')+'</div></div>'+
    (recent.length?'<h2>Son hareketler</h2><div class="list">'+recent.map(txRow).join('')+'</div>':'')+
    '<div class="btn-row">'+(act&&t>0?'<button class="btn primary" data-a="doSale" data-v="'+esc(sku)+'">Sat</button>':'')+(act?'<button class="btn" data-a="doTx" data-v="'+esc(sku)+'">Hareket gir</button>':'')+'<button class="btn" data-a="edit" data-v="'+esc(sku)+'">Düzenle</button><button class="btn" data-a="phadd" data-v="'+esc(sku)+'">'+phI('plus-circle')+' Fotoğraf</button><button class="btn" data-a="ilan" data-v="'+esc(sku)+'">'+phI('sparkle')+' İlan kartı</button></div>'+
    '<div class="btn-row"><button class="btn danger" data-a="toggle" data-v="'+esc(sku)+'">'+(act?'Pasif yap':'Yeniden aktif yap')+'</button>'+(act?'':'<button class="btn danger" data-a="harddel" data-v="'+esc(sku)+'">Kalıcı olarak sil</button>')+'<button class="btn" data-a="close">Kapat</button></div>';
  openSheet(h);
}
function serialSheet(sku,sn){
  const it=D.items[sku],r=(IDX.sn[sku]||{})[lc(sn)];if(!it||!r)return;
  const moves=r.hist.map(id=>IDX.byId[id]).filter(Boolean).reverse();
  let warr='';
  if(r.sale&&it.warr){const end=addMonths(r.sale.ts,+it.warr);const left=Math.ceil((end-Date.now())/864e5);warr='<dt>Garanti bitişi</dt><dd>'+dfl.format(end)+(left>0?' <span class="pill ok">'+left+' gün</span>':' <span class="pill off">bitti</span>')+'</dd>'}
  const sd=r.sale&&IDX.byId[r.sale.id];
  openSheet('<h3>Seri no '+esc(r.sn)+'</h3><div class="row-s">'+esc(label(it))+' · '+esc(it.sku)+'</div>'+
    '<dl class="card kv" style="margin-top:12px"><dt>Durum</dt><dd>'+(r.inStock?'<span class="pill ok">Stokta</span>':'<span class="pill off">'+(r.sale?'Satıldı':'Stokta değil')+'</span>')+'</dd>'+
    (r.inStock?'<dt>Stokta</dt><dd>'+Math.floor((Date.now()-r.since)/864e5)+' gündür</dd>':'')+
    (r.sale?'<dt>Satış tarihi</dt><dd>'+dfl.format(r.sale.ts)+'</dd>'+(sd&&sd.rf?'<dt>Belge</dt><dd>'+esc(sd.rf)+'</dd>':'')+(sd&&sd.pt?'<dt>Müşteri</dt><dd>'+esc(partyName(sd.pt))+'</dd>':''):'')+warr+'</dl>'+(window.SSBelge?SSBelge.serialButtons(r):'')+
    '<h2>Geçmiş</h2><div class="list">'+moves.map(txRow).join('')+'</div>'+
    '<div class="btn-row"><button class="btn" data-a="open" data-v="'+esc(sku)+'">Ürüne git</button><button class="btn" data-a="close">Kapat</button></div>');
}

/* ---------- Fotoğraftan ürün kartı (js/tanima.js; tanıma merkezdeki asistan ile, çevrimdışı yalnız renk) ---------- */
let aiq=null;   // toplu ekleme kuyruğu: {files, i, jobs:[Promise]}
function aiPhotoBarHtml(){
  const on=aiOnline();
  return '<div class="aiph"><label class="aiph-b">'+phI('sparkle')+'<span><b>Fotoğraftan doldur</b><small>'+(on?'Ürünün fotoğrafını çekin: marka, model, renk ve fiyat önerisi gelir':'Çevrimdışı: fotoğraf ve renk eklenir. Marka / model için Ayarlar → Stok Kurdu')+'</small></span><input type="file" id="f-aiph" accept="image/*" hidden></label>'+
    (aiq?'<button type="button" class="btn aiph-m" data-a="aiqskip">Bu ürünü atla</button>':'<label class="btn aiph-m">'+phI('stack')+' Toplu ekle<input type="file" id="f-aiphm" accept="image/*" multiple hidden></label>')+'</div><div id="aiph-out"></div>';
}
/** Fotoğrafın orta kısmının ortalama rengi → Türkçe renk adı (ürün rengi tahmini). */
async function avgColorName(blob){
  try{const bmp=await createImageBitmap(blob),c=document.createElement('canvas');c.width=c.height=24;const g=c.getContext('2d');
    g.drawImage(bmp,bmp.width*.3,bmp.height*.3,bmp.width*.4,bmp.height*.4,0,0,24,24);if(bmp.close)bmp.close();
    const d=g.getImageData(0,0,24,24).data;let r=0,gg=0,b=0;for(let i=0;i<d.length;i+=4){r+=d[i];gg+=d[i+1];b+=d[i+2]}const n=d.length/4;
    return SSTanima.colorName(r/n,gg/n,b/n)}catch(e){return ''}
}
/** Bir fotoğrafı tanır: {blob, guess|null, err, color}. Asistan yoksa yalnızca renk. */
async function aiRecognize(file){
  const blob=await PH.compress(file),color=await avgColorName(blob);
  if(!aiOnline())return {blob,file,color,guess:null,err:null,offline:true};
  let r;try{r=await S.ai(SSTanima.request(await blobB64(blob),'',SEK.key(D)),90000)}catch(e){r={status:0,json:null}}
  const p=SSTanima.parse(r.status,r.json);
  return {blob,file,color,guess:p.ok?p.guess:null,err:p.ok?null:p.err};
}
/** Benzer ürünlerin satış aralığı: aynı marka (ve varsa aynı tür) — fiyat önerisi için. */
function similarBand(brand,tur){
  if(!BR)return null;const nb=lc(String(brand||'').trim());let ps=[];
  for(const it of IDX.list){
    const same=nb&&lc(it.brand||'')===nb,st=tur&&tur!=='diger'&&ART&&typeOfIt(it)===tur;
    if(!same&&!(st&&!nb))continue;
    BR.saleHistory(C,D,IDX,it.sku,6).forEach(h=>ps.push(h.up));
  }
  if(!ps.length&&tur&&tur!=='diger'&&ART){for(const it of IDX.list)if(typeOfIt(it)===tur)BR.saleHistory(C,D,IDX,it.sku,4).forEach(h=>ps.push(h.up))}
  if(!ps.length)return null;ps.sort((a,b)=>a-b);const q=k=>ps[Math.min(ps.length-1,Math.max(0,Math.round((ps.length-1)*k)))];
  return {lo:q(.25),mid:q(.5),hi:q(.75),n:ps.length};
}
async function aiPhotoFill(src){
  const out=$('#aiph-out');if(!out)return;
  out.innerHTML='<div class="aiph-busy">'+tbI()+'<span>Fotoğraf inceleniyor…</span></div>';
  let res;try{res=await (src instanceof Promise?src:aiRecognize(src))}catch(e){logErr(e);out.innerHTML='<div class="err">Fotoğraf okunamadı: '+esc(e.message||e)+'</div>';return}
  if(!$('#aiph-out'))return;   // form kapandıysa
  // fotoğrafı ürüne ekle (kapak)
  try{const ids=await addPhotos([res.file]);ui.fph=ids.concat(ui.fph||[]);const w=$('#fphs');if(w)w.innerHTML=formPhotosHtml()}catch(e){}
  const set=(id,v)=>{const e=$(id);if(e&&v&&!e.value.trim()){e.value=v;e.classList.add('aiph-set');e.dispatchEvent(new Event('input',{bubbles:true}))}};
  let h='';
  if(res.guess&&(res.guess.urun_mu===false||res.guess.saat_mi===false))h='<div class="aiph-card bad"><b>Fotoğrafta ürün seçilemedi.</b><span>Ürünü yakından, markası görünecek şekilde çekin.</span></div>';
  else if(res.guess){
    const g=res.guess,f=SSTanima.fields(g);
    set('#f-model',f.model);set('#f-brand',f.brand);set('#f-cat',f.cat);set('#f-renk',f.renk||res.color);set('#f-beden',f.beden);if(f.barcode)set('#f-bc',f.barcode);
    const conf=g.guven>=.75?['ok','Emin']:g.guven>=.45?['low','Kısmen emin']:['off','Tahmin'];
    const sb=similarBand(g.marka,g.tur);
    h='<div class="aiph-card"><div class="aiph-h"><b>'+esc([g.marka,g.model].filter(Boolean).join(' ')||(SSTanima.TYPE_L||{})[g.tur]||'Ürün')+'</b><span class="pill '+conf[0]+'">'+conf[1]+'</span></div>'+
      '<span>'+esc((SSTanima.summary?SSTanima.summary(g):[(SSTanima.TYPE_L||{})[g.tur],g.renk||g.kadran_rengi,g.kasa,g.kordon,g.mekanizma&&g.mekanizma!=='bilinmiyor'&&g.mekanizma,g.cap_mm&&g.cap_mm+' mm'].filter(Boolean)).join(' · '))+'</span>'+(g.not?'<small>'+esc(g.not)+'</small>':'')+
      (sb?'<div class="aiph-pr">Benzer ürünler <b>'+cf0.format(sb.lo)+' – '+cf0.format(sb.hi)+'</b> arasında satıldı ('+sb.n+' satış, ortanca '+cf0.format(sb.mid)+'). <button type="button" class="btn" data-a="aiphprice" data-v="'+sb.mid+'">Satış fiyatına yaz</button></div>':'')+
      '<small>Doldurulan alanlar yeşil çerçeveli; yanlışsa düzeltin. Alış fiyatını ve stoğu siz girin.</small></div>';
  } else {
    set('#f-renk',res.color?res.color+(MOD('saat')?' kadran':''):'');
    h='<div class="aiph-card '+(res.offline?'':'bad')+'"><b>'+(res.offline?'Fotoğraf eklendi':'Ürün tanınamadı')+'</b><span>'+(res.offline?'Renk: '+esc(res.color||'—')+'. Marka ve modeli tanımak için Ayarlar → Stok Kurdu bölümüne API anahtarı ekleyin.':esc(res.err||'')+(res.color?' Renk: '+esc(res.color)+'.':''))+'</span></div>';
  }
  out.innerHTML=h;if(window.SSDuyu)SSDuyu.ev(res.guess?'pano':'uyari',4);
}
function aiqStart(files){
  files=[...files].filter(f=>/^image\//.test(f.type)).slice(0,30);if(!files.length)return;
  let chain=Promise.resolve();
  // tanımalar sırayla arka planda başlar; form açıldıkça hazır olan kullanılır
  const jobs=files.map(f=>{const p=chain.then(()=>aiRecognize(f));chain=p.catch(()=>{});return p});
  aiq={files,i:0,jobs};toast(files.length+' fotoğraf sırayla tanınacak; her ürün için form doldurulmuş açılır.',4200);
  formSheet(null);setTimeout(()=>aiPhotoFill(aiq.jobs[0]),60);
}
function aiqNext(){
  if(!aiq)return;aiq.i++;
  if(aiq.i>=aiq.files.length){toast('Toplu ekleme bitti: '+aiq.files.length+' ürün.');aiq=null;return}
  formSheet(null);setTimeout(()=>aiPhotoFill(aiq.jobs[aiq.i]),60);
}
function formSheet(sku){
  if(!can('urun')){toast(noPerm());return}
  const it=sku?D.items[sku]:null,p=(it&&D.prices[sku])||{buy:'',sell:'',cur:'TRY'};
  ui.fph=photosOf(it).slice();
  const v=it||{sku:'',barcode:'',model:'',brand:'',cat:'',beden:'',renk:'',unit:SEK.of(D).birim,min:'',serial:false,vat:'',warr:'',lead:'',sup:''};
  const fd=SEK.fields(D),opt=t=>t?' <span class="opt">'+t+'</span>':'',units=SEK.units(v.unit),hasStock=it&&(IDX.tot[sku]||0)!==0;
  // KDV: yeni üründe “Yeni ürünlerde KDV” ayarı geçerli. Eski kayıtta boş oran "varsayılan" demekti; açık ve varsayılan oranla gösterilir.
  const vatOn=it?!(v.vat!==''&&v.vat!=null&&+v.vat===0):D.cfg.vatNew===true,vatVal=it?(v.vat===''||v.vat==null?D.cfg.vatDefault:v.vat):D.cfg.vatDefault;
  const sups=Object.values(D.parties).filter(x=>x.kind==='sup');
  openSheet('<h3>'+(it?'Ürünü düzenle':'Yeni ürün')+(aiq&&!it?' <span class="pill">Toplu ekleme '+(aiq.i+1)+' / '+aiq.files.length+'</span>':'')+'</h3>'+
    '<div class="form" style="padding:14px 0 0">'+(it||!window.SSTanima?'':aiPhotoBarHtml())+
    '<div class="two"><label><span>Stok kodu'+(it?'':' <span class="opt">boşsa otomatik</span>')+'</span><input type="text" id="f-sku" value="'+esc(v.sku)+'"'+(it?' readonly':'')+' autocapitalize="characters"></label><label><span>Barkod <span class="opt">isteğe bağlı</span></span><span class="scanrow"><input type="text" id="f-bc" inputmode="numeric" autocomplete="off" value="'+esc(v.barcode)+'"><button type="button" class="btn" data-a="genbc" title="Mağaza içi geçerli EAN-13 barkod üret">Oluştur</button></span></label></div>'+
    '<div class="hint" id="bc-hint">'+bcHint(v.barcode)+'</div><div class="bcprev" id="bc-prev"'+(v.barcode?'':' hidden')+'>'+bcPrev(v.barcode)+'</div>'+
    '<div><span class="row-s">Fotoğraflar <span class="opt">ilki kapak · ★ ile kapak yapın</span></span><div class="fphs" id="fphs">'+formPhotosHtml()+'</div></div>'+
    '<label>Ürün / model adı<input type="text" id="f-model" value="'+esc(v.model)+'" placeholder="'+esc(fd.model)+'"></label>'+
    '<div class="two"><label>Marka<input type="text" id="f-brand" value="'+esc(v.brand)+'"></label><label>Kategori<input type="text" id="f-cat" value="'+esc(v.cat)+'" autocomplete="off"></label></div>'+SEKU.catChips(v.cat)+
    '<div class="two"><label><span>'+fd.beden[0]+opt(fd.beden[1])+'</span><input type="text" id="f-beden" value="'+esc(v.beden)+'" placeholder="'+esc(fd.beden[2])+'"></label><label><span>'+fd.renk[0]+opt(fd.renk[1])+'</span><input type="text" id="f-renk" value="'+esc(v.renk)+'" placeholder="'+esc(fd.renk[2])+'"></label></div>'+
    '<label class="check"><input type="checkbox" id="f-serial"'+(v.serial?' checked':'')+(hasStock?' disabled':'')+'><span>'+fd.seri[0]+'<small>Her birim ayrı seri no ile girer ve çıkar'+(hasStock?' · stok sıfırken değiştirilebilir':'')+'</small></span></label>'+
    '<label class="check"><input type="checkbox" id="f-skt"'+(v.skt?' checked':'')+'><span>Son kullanma tarihini takip et<small>Mal kabulde ve ürün kartında tarih yazılır; yaklaşınca uyarılırsınız</small></span></label>'+
    (SSTerazi.ayar(D).on?'<label><span>Terazi kodu (PLU) <span class="opt">isteğe bağlı</span></span><input type="text" inputmode="numeric" id="f-plu" maxlength="5" value="'+esc(v.plu?+v.plu:'')+'" placeholder="Tartıdaki ürün numarası"></label>':'')+
    '<div class="three"><label>Birim<select id="f-unit" data-def="'+(it?'':esc(fd.birim))+'"'+(it?' data-own="1"':'')+'>'+units.map(u=>'<option'+(v.unit===u?' selected':'')+'>'+esc(u)+'</option>').join('')+'</select></label><label><span>Garanti <span class="opt">ay</span></span><input type="text" inputmode="numeric" id="f-warr" value="'+esc(numIn(v.warr))+'"></label><label><span>Tedarik <span class="opt">gün</span></span><input type="text" inputmode="numeric" id="f-lead" value="'+esc(numIn(v.lead))+'" placeholder="'+D.cfg.leadDefault+'"></label></div>'+
    '<div class="three"><label>Para birimi<select id="f-cur">'+CURS.map(c=>'<option'+((p.cur||'TRY')===c?' selected':'')+'>'+c+'</option>').join('')+'</select></label><label><span>Alış <span class="opt" id="f-buyn"></span></span><input type="text" inputmode="decimal" id="f-buy" value="'+esc(numIn(p.buy))+'"></label><label><span><span id="f-selll">Satış</span> <span class="opt" id="f-selln"></span></span><input type="text" inputmode="decimal" id="f-sell" value="'+esc(v.flex&&!+p.sell?'':numIn(p.sell))+'"></label></div>'+
    /* Fiyat türü: sabit liste fiyatı ya da mezatta / pazarlıkla satış anında belirlenen fiyat */
    '<input type="hidden" id="f-flex" value="'+(v.flex?'1':'0')+'"><div'+(MOD('mezat')||v.flex?'':' hidden')+'><span class="row-s">Satış fiyatı nasıl belirleniyor?</span><div class="seg seg2" role="group" aria-label="Fiyat türü" style="margin-top:6px"><button type="button" data-a="fflex" data-v="0" aria-pressed="'+!v.flex+'">Sabit fiyat<small>etiketteki fiyattan satılır</small></button><button type="button" data-a="fflex" data-v="1" aria-pressed="'+!!v.flex+'">Mezat · pazarlık<small>fiyat satışta yazılır</small></button></div></div>'+
    '<div id="f-flexwrap"'+(v.flex?'':' hidden')+'><label><span>Taban fiyat <span class="opt">TL, KDV dahil · isteğe bağlı · bunun altında satışta uyarır</span></span><input type="text" inputmode="decimal" id="f-floor" value="'+esc(numIn(v.floor||''))+'" placeholder="örn. 25000"></label>'+
      '<div class="hint">Satış fişinde fiyat boş gelir; mezatta ya da pazarlıkta çıkan fiyatı yazarsınız. Yazarken maliyet, zararsız en düşük fiyat ve kâr gösterilir. <b>Satış</b> kutusuna yazdığınız tutar yalnızca tahmindir (hedef ve borç hesaplarında, bu ürün hiç satılmamışken kullanılır); satıldıkça son satışların ortalaması kullanılır.</div></div>'+
    /* KDV: yeni üründe kapalı; açılınca oran elle yazılır */
    '<div class="vatrow"><label class="check switch"><input type="checkbox" id="f-vaton"'+(vatOn?' checked':'')+'><span>KDV uygula<small id="f-vatnote"></small></span></label>'+
    '<label id="f-vatwrap"'+(vatOn?'':' hidden')+'><span>KDV oranı %</span><input type="text" inputmode="decimal" id="f-vat" value="'+esc(numIn(vatVal))+'" placeholder="'+D.cfg.vatDefault+'"></label></div>'+
    '<label><span>Tedarikçi <span class="opt">isteğe bağlı</span></span><select id="f-sup"><option value="">—</option>'+sups.map(s=>'<option value="'+esc(s.id)+'"'+(v.sup===s.id?' selected':'')+'>'+esc(s.name)+'</option>').join('')+'</select></label>'+
    /* Stok: miktar ve uyarı eşiği aynı yerde; giriş mal kabul fişi olarak kaydedilir */
    '<fieldset class="stockbox"><legend>Stok</legend>'+
      (it?'':'<div class="seg seg2" role="group" aria-label="Stok girişinin türü"><button type="button" data-a="qsrc" data-v="rcpt" aria-pressed="'+!ilkStok()+'">Mal kabul</button><button type="button" data-a="qsrc" data-v="open" aria-pressed="'+ilkStok()+'">Açılış stoğu</button></div><input type="hidden" id="f-src" value="'+(ilkStok()?'open':'rcpt')+'">')+
      '<div class="two"><label><span>'+(it?'Stok ekle':'Stok miktarı')+' <span class="opt">'+(it?'mal kabul olarak':'isteğe bağlı')+'</span></span><input type="text" inputmode="decimal" id="f-q0" placeholder="örn. 10"></label>'+
      '<label><span>Stok uyarısı <span class="opt">bu sayıya inince</span></span><input type="text" inputmode="numeric" id="f-min" value="'+esc(numIn(v.min))+'" placeholder="örn. 3"></label></div>'+
      '<label id="f-snwrap" hidden><span>'+(it?'Eklenecek':'Stoğa girecek')+' seri numaraları <span class="opt">her satıra bir</span></span><textarea id="f-sn0" rows="3" placeholder="'+esc(fd.seri[1])+'"></textarea></label>'+
      '<div class="hint" id="q0hint"></div>'+
      (it?'<div class="btn-row" style="margin-top:0"><button type="button" class="btn" data-a="editStock" data-v="'+esc(sku)+'">Stok düzelt (Sayım)</button></div>':'')+
    '</fieldset>'+
    '<div class="err" id="f-err" role="alert" hidden></div>'+
    '<div class="btn-row"><button class="btn primary" data-a="saveitem" data-v="'+esc(sku||'')+'">Ürünü kaydet</button><button class="btn" data-a="close">Vazgeç</button></div></div>');
  syncSerialForm();syncVatForm();syncFlexForm();
}
function syncVatForm(){
  const on=!!($('#f-vaton')||{}).checked,w=$('#f-vatwrap');if(w)w.hidden=!on;
  const b=$('#f-buyn'),s=$('#f-selln'),n=$('#f-vatnote');
  if(b)b.textContent=on?'KDV hariç':'';if(s)s.textContent=on?'KDV dahil':'';
  if(n)n.textContent=on?'Satış fiyatı KDV dahil, alış fiyatı KDV hariç girilir.':'Kapalı: ürün KDV’siz (%0) hesaplanır.';
}
function syncFlexForm(){
  const on=gv('#f-flex')==='1',w=$('#f-flexwrap'),l=$('#f-selll'),i=$('#f-sell');
  if(w)w.hidden=!on;if(l)l.textContent=on?'Tahmini satış':'Satış';if(i)i.placeholder=on?'isteğe bağlı':'';
}
function syncSerialForm(){const c=$('#f-serial'),w=$('#f-snwrap'),q=$('#f-q0');if(!c||!w)return;w.hidden=!c.checked;if(q){q.disabled=c.checked;if(c.checked)q.value=String(splitSn(($('#f-sn0')||{}).value).length||'')}syncQ0()}
const syncQ0=()=>{const h=$('#q0hint');if(h)h.innerHTML=q0HintHtml()};
function q0HintHtml(){
  const editSku=(($('[data-a="saveitem"]')||{}).dataset||{}).v||'',cur=editSku?(IDX.tot[editSku]||0):0;
  const ser=!!($('#f-serial')||{}).checked,src=editSku?'rcpt':(gv('#f-src')||'rcpt');
  const q=ser?splitSn(gv('#f-sn0')).length:pnum(gv('#f-q0'));
  const unit=gv('#f-unit')||'Adet',now=editSku?'Şu an stokta <b>'+fq(cur)+' '+esc(unit)+'</b>. ':'';
  if(!ser&&gv('#f-q0')!==''&&(isNaN(q)||q<0))return '<span style="color:var(--red)">Stok miktarı için geçerli bir sayı girin.</span>';
  if(!q)return now+(editSku?'Stok eklemek için miktar yazın; yazmazsanız stok değişmez.':'Boş bırakılırsa ürün <b>0 adetle</b> eklenir.');
  const buy=pnum(gv('#f-buy')),c=gv('#f-cur')||'TRY',sup=D.parties[gv('#f-sup')];
  if(src==='open')return '<b>'+fq(q)+' '+esc(unit)+'</b> “Açılış bakiyesi” olarak stoğa girecek (elinizde zaten olan stok).'+(isNaN(buy)?' <span style="color:var(--amber)">Kaydetmek için alış fiyatını da yazın (maliyet hesabı için; bilmiyorsanız 0).</span>':'');
  return now+'<b>'+fq(q)+' '+esc(unit)+'</b> mal kabul fişiyle (<b>'+C.peekDocNo(D,'rcpt')+'</b>) stoğa girecek'+(editSku?' → yeni stok <b>'+fq(cur+q)+'</b>':'')+
    '; birim maliyet '+(isNaN(buy)?'<span style="color:var(--amber)">alış fiyatını yazın</span>':'<b>'+esc(cfx(buy,c))+'</b>')+(sup?', tedarikçi <b>'+esc(sup.name)+'</b> (tutar tedarikçinin cari hesabına açık hesap olarak yazılır)':'')+'.';
}
const gv=id=>{const e=$(id);return e?String(e.value).trim():''};
const gn=id=>{const v=gv(id);return v===''?NaN:pnum(v)};
/* Marka + model + renkten okunur bir SKU üretir: Örnek Kablosuz Kulaklık Siyah → ORN-KABLOSUZ-SIY */
function autoSku(brand,model,renk){
  const up=x=>norm(x).toUpperCase();
  const firstWord=(String(model||'').trim().split(/\s+/)[0])||'';
  const base=[up(brand).slice(0,3),up(firstWord).slice(0,8),up(renk).slice(0,3)].filter(Boolean).join('-')||'URUN';
  let sku=base,n=2;while(D.items[sku])sku=base+'-'+(n++);
  return sku;
}
/* Kayıt hatasında ilgili alan işaretlenir ve görünür yere kaydırılır (hata metni formun en altında kalıp gözden kaçmasın). */
const ITEM_ERR_FIELD=[[/^Ürün adı/,'#f-model'],[/[Ss]tok kodu/,'#f-sku'],[/barkod/i,'#f-bc'],[/^Alış fiyatı/,'#f-buy'],[/^Satış fiyatı/,'#f-sell'],[/^Stok uyarısı/,'#f-min'],
  [/^KDV/,'#f-vat'],[/^Garanti/,'#f-warr'],[/^Tedarik süresi/,'#f-lead'],[/kuru/,'#f-cur'],[/^Stok miktarı/,'#f-q0'],[/^Seri takibi/,'#f-sn0']];
function itemErr(m){
  const e=$('#f-err');e.textContent=m;e.hidden=false;
  document.querySelectorAll('.sheet [aria-invalid="true"]').forEach(x=>x.removeAttribute('aria-invalid'));
  const hit=ITEM_ERR_FIELD.find(([re])=>re.test(m)),f=hit&&$(hit[1]);
  if(f&&!f.hidden&&!f.disabled){f.setAttribute('aria-invalid','true');f.scrollIntoView({block:'center',behavior:'smooth'});setTimeout(()=>f.focus({preventScroll:true}),250)}
  else e.scrollIntoView({block:'nearest',behavior:'smooth'});
}
/** İlk satıştan önce girilen stok, elde olan maldır: kasadan para çıkmış sayılmaz. */
function ilkStok(){return !D.moves.some(m=>m.ty==='out')}
function saveItem(editSku){
  const err=itemErr;
  const model=gv('#f-model'),sku=gv('#f-sku')||(editSku?'':autoSku(gv('#f-brand'),model,gv('#f-renk'))),bc=gv('#f-bc'),buy=gn('#f-buy');let sell=gn('#f-sell');const min=gv('#f-min')===''?0:gn('#f-min');
  const vatOn=!!($('#f-vaton')||{}).checked,vatS=gv('#f-vat'),vat=vatOn?pnum(vatS):0,warr=gv('#f-warr')===''?0:pnum(gv('#f-warr')),lead=gv('#f-lead')===''?'':pnum(gv('#f-lead'));
  if(!model)return err('Ürün adı boş olamaz.');
  if(!sku)return err('Stok kodu boş olamaz.');
  if(/[\/\\'"\s]/.test(sku))return err('Stok kodu boşluk, eğik çizgi veya tırnak içeremez.');
  if(!editSku&&D.items[sku])return err('Bu stok kodu zaten kayıtlı. Farklı bir stok kodu girin.');
  if(!editSku&&IDX.byCode[lc(sku)]){const o=IDX.byCode[lc(sku)];return err(lc(o)===lc(sku)?'Bu stok kodu büyük/küçük harf farkıyla zaten kayıtlı ('+o+'). Okuyucu ikisini ayırt edemez; farklı bir stok kodu girin.':'Bu stok kodu, '+o+' ürününün barkoduyla aynı. Okuyucu ikisini ayırt edemez; farklı bir stok kodu girin.')}
  if(bc&&IDX.byCode[lc(bc)]&&IDX.byCode[lc(bc)]!==sku)return err('Bu barkod başka bir üründe kayıtlı: '+IDX.byCode[lc(bc)]+'.');
  if(isNaN(buy)||buy<0)return err('Alış fiyatı için 0 veya daha büyük bir sayı girin.');
  const flex=gv('#f-flex')==='1',floor=gv('#f-floor')===''?0:gn('#f-floor');
  if(flex&&isNaN(sell)&&gv('#f-sell')==='')sell=0;
  if(isNaN(sell)||sell<0)return err('Satış fiyatı için 0 veya daha büyük bir sayı girin.');
  if(flex&&(isNaN(floor)||floor<0))return err('Taban fiyat için 0 veya daha büyük bir sayı girin.');
  if(isNaN(min)||min<0)return err('Stok uyarısı için 0 veya daha büyük bir sayı girin.');
  if(vatOn&&vatS==='')return err('KDV açık: oranı yazın (örn. 20) ya da KDV’yi kapatın.');
  if(isNaN(vat)||vat<0||vat>100)return err('KDV oranı 0–100 arasında olmalı.');
  if(isNaN(warr)||warr<0)return err('Garanti süresi geçersiz.');
  if(lead!==''&&(isNaN(lead)||lead<0))return err('Tedarik süresi geçersiz.');
  const cur=gv('#f-cur')||'TRY';
  if(cur!=='TRY'&&!(D.cfg.rates[cur]>0)){fetchRates(false);return err(cur+' kuru henüz yok. Kurlar güncelleniyor; birkaç saniye sonra tekrar kaydedin ya da Ayarlar → Döviz kurları’ndan elle girin.')}
  SEKU.pin(true);
  const old=D.items[sku],oldP=D.prices[sku];
  const serial=$('#f-serial')?$('#f-serial').checked:false;
  const plu=SSTerazi.norm(gv('#f-plu'));
  const item=Object.assign({},old||{},{sku,barcode:bc,model,brand:gv('#f-brand'),cat:gv('#f-cat')||'Genel',beden:gv('#f-beden'),renk:gv('#f-renk'),unit:gv('#f-unit'),min,serial,vat,warr,lead,sup:gv('#f-sup'),active:old?old.active!==false:true});
  if(flex){item.flex=true;if(floor>0)item.floor=floor;else delete item.floor}else{delete item.flex;delete item.floor}
  if($('#f-skt')&&$('#f-skt').checked)item.skt=true;else delete item.skt;
  if($('#f-plu')){if(gv('#f-plu')&&!plu)return err('Terazi kodu en çok 5 rakam olmalı.');const o=SSTerazi.taken(D,plu,sku);if(o)return err('Bu terazi kodu '+o+' ürününde kullanılıyor.');if(plu)item.plu=plu;else delete item.plu}
  const phOld=photosOf(old),phNew=(ui.fph||[]).slice();
  if(phNew.length)item.photos=phNew;else delete item.photos;
  const phGone=phOld.filter(x=>!phNew.includes(x));
  // Stok girişi: yeni üründe "Mal kabul" (varsayılan) ya da "Açılış stoğu"; düzenlemede eklenen miktar mal kabuldür.
  const src=old?'rcpt':(gv('#f-src')||'rcpt');
  const sns=serial?splitSn(gv('#f-sn0')):[];
  const qIn=serial?sns.length:(gv('#f-q0')===''?0:gn('#f-q0'));
  if(!serial&&(isNaN(qIn)||qIn<0))return err('Stok miktarı için 0 veya daha büyük bir sayı girin.');
  if(serial&&old&&!old.serial&&sns.length)return err('Seri takibi yeni açıldı: önce ürünü kaydedin, sonra seri numaralarıyla stok ekleyin.');
  let moves=[],rcpt=null;
  if(qIn>0&&src==='open')moves=[serial?{ty:'in',sku,q:sns.length,sn:sns,rs:'Açılış bakiyesi'}:{ty:'in',sku,q:qIn,rs:'Açılış bakiyesi'}];
  const prevItem=D.items[sku],prevPrice=D.prices[sku];
  D.items[sku]=item;D.prices[sku]={buy,sell,cur};
  const rollback=e=>{if(prevItem)D.items[sku]=prevItem;else delete D.items[sku];if(prevPrice)D.prices[sku]=prevPrice;else delete D.prices[sku];IDX=C.buildIndex(D);return err(e)};
  if(moves.length){
    IDX=C.buildIndex(D);
    const e=postMoves(moves,{silent:true});
    if(e)return rollback(e);
  }
  if(qIn>0&&src==='rcpt'){
    IDX=C.buildIndex(D);
    const fx=cur==='TRY'?1:C.rate(D,cur);
    rcpt={id:uid(),kind:'rcpt',no:C.peekDocNo(D,'rcpt'),ts:Date.now(),party:item.sup||'',wh:WH(),cur,fx,
      lines:[{sku,q:qIn,price:buy,vat:C.vatOf(D,sku),sn:serial?sns:undefined}],note:'Ürün kartından stok girişi',ext:'',status:'posted',pay:item.sup?'acik':'nakit'};
    const mv=C.docMoves(D,rcpt);
    const e=postMoves(mv,{silent:true});
    if(e)return rollback(e);
    moves=mv;rcpt.no=C.takeDocNo(D,'rcpt');D.docs[rcpt.id]=rcpt;
    mv.forEach(m=>{m.rf=rcpt.no});
    audit('Mal kabul kaydedildi',rcpt.no,fq(qIn)+' adet · '+sku+(item.sup?' · '+partyName(item.sup):'')+' · ürün kartından');
  }
  if(old){
    const ch=[];if(oldP&&(oldP.buy!==buy||(oldP.cur||'TRY')!==cur))ch.push('alış '+oldP.buy+' '+(oldP.cur||'TRY')+'→'+buy+' '+cur);if(oldP&&oldP.sell!==sell)ch.push('satış '+oldP.sell+'→'+sell);
    ['model','brand','cat','beden','renk','unit','min','barcode','serial','vat','warr','lead','sup'].forEach(k=>{if(String(old[k]==null?'':old[k])!==String(item[k]==null?'':item[k]))ch.push(k+': '+(old[k]===''||old[k]==null?'—':old[k])+'→'+(item[k]===''||item[k]==null?'—':item[k]))});
    if(ch.length||!rcpt)audit('Ürün güncellendi',sku,ch.join('; ')||'Değişiklik yok');
    toast(rcpt?'Stok eklendi: '+fq(qIn)+' '+(item.unit||'Adet')+' ('+rcpt.no+')':'Ürün güncellendi');
  }else{audit('Ürün oluşturuldu',sku,model);toast('Ürün eklendi: '+model+(qIn>0?' · '+fq(qIn)+' '+(item.unit||'Adet')+(rcpt?' ('+rcpt.no+')':' açılış'):''))}
  if(PH&&phGone.length)phGone.forEach(x=>PH.remove(x).catch(()=>{}));
  ui.fph=[];
  closeSheet();changed(moves.map(m=>dayKey(m.ts)));
}

/* ================= İşlemler: belgeler ================= */
const TXMODES=[['sale','Satış'],['sret','İade'],['rcpt','Mal kabul'],['po','Sipariş'],['single','Sayım'],['servis','Servis'],['kasa','Kasa'],['docs','Belgeler']];
const partyKind=k=>(k==='rcpt'||k==='po')?'sup':'cus';
/* Telefon karşılaştırması için son 10 hane: 0532 123 45 67, +90 532…, 5321234567 aynı sayılır. */
const phoneKey=p=>{const d=String(p||'').replace(/\D/g,'');return d.length>=10?d.slice(-10):d};
const custByPhone=p=>{const k=phoneKey(p);if(k.length<10)return null;return Object.values(D.parties).find(x=>x.kind==='cus'&&phoneKey(x.phone)===k)||null};
/* Satış ve iade fişinde müşteri bilgisi zorunlu mu: seri takipli ürün varsa ya da Ayarlar'da her satış için açıksa. */
const custRequired=()=>doc&&(doc.kind==='sale'||doc.kind==='sret')&&(D.cfg.custAll||doc.lines.some(l=>D.items[l.sku]&&D.items[l.sku].serial));
function custHintHtml(){
  const p=doc.party&&D.parties[doc.party];
  if(p){const n=Object.values(D.docs).filter(d=>d.party===p.id&&d.kind==='sale'&&d.status!=='void').length;
    return 'Kayıtlı müşteri: <b>'+esc(p.name)+'</b>'+(n?' · '+n+' satış':'')+' <button class="btn" style="padding:2px 10px;min-height:0" data-a="cari" data-v="'+esc(p.id)+'">Cari kartı</button>'}
  const k=phoneKey(doc.cphone);
  if(k.length>=10||(doc.cname||'').trim())return 'Yeni müşteri: fiş kaydedilince müşteri kartı da oluşturulur.';
  return custRequired()?'<span style="color:var(--red)">Seri takipli ürün satışında müşteri adı ve telefonu zorunludur.</span>':'Telefonu yazın; kayıtlı müşteriyse adı kendiliğinden gelir.';
}
/** Tarihine dokunulmamış taslak gece yarısını geçince bugüne kayar; elle seçilen tarih korunur. */
function docDay(){const t=todayStr();if(doc&&doc.day!==t){if(doc.date===doc.day)doc.date=t;doc.day=t}}
/* Yarım fiş cihazda saklanır: uygulama kapanır ya da sayfa yeniden yüklenirse geri gelir. */
const DRAFT='hmstock-taslak';let draftJ='';
function draftSave(){if(!ready||S.hub.remote||!doc)return;const pk={};for(const k in drafts)if(k!==doc.kind&&drafts[k].lines.length)pk[k]=drafts[k];const j=doc.lines.length||Object.keys(pk).length?JSON.stringify(Object.assign({},doc,{parked:pk})):'';if(j===draftJ)return;draftJ=j;try{if(j)localStorage.setItem(DRAFT,j);else localStorage.removeItem(DRAFT)}catch(e){}}
function draftLoad(){
  if(S.hub.remote||(doc&&doc.lines.length))return;
  try{const o=JSON.parse(localStorage.getItem(DRAFT)||'null');if(!o||!DOC_KINDS[o.kind]||!Array.isArray(o.lines))return;
    const fit=x=>{x.lines=x.lines.filter(l=>l&&D.items[l.sku]);return x.lines.length>0},pk=o.parked||{};delete o.parked;
    for(const k in pk)if(DOC_KINDS[k]&&pk[k]&&pk[k].kind===k&&Array.isArray(pk[k].lines)&&fit(pk[k]))drafts[k]=pk[k];   // başka türe bakarken bekletilen yarım fişler
    if(!fit(o)){const k=Object.keys(drafts)[0];if(k)setTimeout(()=>toast('Yarım kalan fiş geri getirildi ('+DOC_KINDS[k].l+'). İşlemler sekmesinde.',6000),900);return}
    newDoc(o.kind,o);docDay();ui.txmode=o.kind;setTimeout(()=>toast('Yarım kalan fiş geri getirildi ('+o.lines.length+' satır). İşlemler sekmesinde.',6000),900)}catch(e){}
}
setInterval(draftSave,1500);window.addEventListener('pagehide',draftSave);document.addEventListener('visibilitychange',draftSave);
const minDate=()=>D.cfg.lockTs?dayKey(D.cfg.lockTs+864e5):'';
function newDoc(kind,pre){
  if(doc&&doc.kind!==kind&&doc.lines.length)drafts[doc.kind]=doc;
  const kept=drafts[kind];delete drafts[kind];
  if(kept&&!pre)return doc=kept;
  doc=Object.assign({kind,wh:WH(),party:'',cname:'',cphone:'',date:todayStr(),day:todayStr(),cur:'TRY',lines:[],note:'',ext:'',po:'',err:'',pq:'',pay:kind==='rcpt'?'acik':'nakit'},pre||{});
  return doc;
}
function defPrice(sku,kind,cur,sn){
  const p=D.prices[sku]||{buy:0,sell:0,cur:'TRY'},lp=C.listPriceTRY(D,sku);
  if(kind==='sale')return D.items[sku]&&D.items[sku].flex?'':SSFiyat.price(D,sku,doc&&doc.party,todayStr()).v;
  if(kind==='sret'){
    if(sn){const r=(IDX.sn[sku]||{})[lc(sn)];const m=r&&r.sale&&IDX.byId[r.sale.id];if(m&&m.up!=null)return m.up}
    const ok=m=>m.sku===sku&&C.isSale(m)&&m.q>0&&!IDX.revOf[m.id]&&m.up!=null&&!(sn&&m.sn&&m.sn.length),pid=doc&&doc.party;
    const last=(pid&&IDX.desc.find(m=>ok(m)&&m.pt===pid))||IDX.desc.find(ok);return last?last.up:lp.sell;
  }
  if((p.cur||'TRY')===cur)return p.buy||0;
  const fx=C.rate(D,cur);return fx?r2(lp.buy/fx):0;
}
/** Müşteri seçilince elle değiştirilmemiş satırlar o müşterinin fiyatına döner. */
function docReprice(){doc.lines.forEach((l,i)=>{if(l.pe)return;l.price=defPrice(l.sku,'sale','TRY');const e=$('[data-l="'+i+'"][data-k="price"]');if(e)e.value=numIn(l.price);const h=$('#fh-'+i);if(h)h.innerHTML=priceWhy(l)});const dt=$('#dtotals');if(dt)dt.innerHTML=docTotalsHtml()}
function priceWhy(l){const r=SSFiyat.price(D,l.sku,doc.party,todayStr());return r.why&&Math.abs((pnum(l.price)||0)-r.v)<0.005?esc(r.why)+' · liste '+cf2.format(r.list):''}
function docAdd(sku,sn,n){
  const it=D.items[sku];if(!it){toast('Ürün bulunamadı.');return}
  if(it.active===false){toast(it.sku+' pasif.');return}
  let l=doc.lines.find(x=>x.sku===sku);
  if(it.serial&&sn){
    const r=(IDX.sn[sku]||{})[lc(sn)];
    if(doc.kind==='sale'&&!(r&&r.inStock)){toast('Seri '+sn+' stokta değil.');return}
    if(doc.kind==='rcpt'&&r&&r.inStock){toast('Seri '+sn+' zaten stokta.');return}
    if(doc.kind==='sret'&&!(r&&!r.inStock)){toast('Seri '+sn+' satılmış görünmüyor.');return}
    if(doc.lines.some(x=>(x.sn||[]).some(s=>lc(s)===lc(sn)))){toast('Bu seri zaten fişte.');return}
  }
  if(!l){l={sku,q:it.serial?0:n||1,price:defPrice(sku,doc.kind,doc.cur,sn),vat:C.vatOf(D,sku),sn:[]};doc.lines.push(l)}
  else if(!it.serial){const o=pnum(l.q);l.q=Math.round(((o>0?o:0)+(n||1))*1e6)/1e6}   // kutuya elle yazılan miktar metindir
  if(it.serial&&sn){l.sn.push(sn);l.q=l.sn.length}
  doc.err='';doc.pq='';render();
  if(it.serial&&!sn)setTimeout(()=>{const e=$('[data-snl="'+doc.lines.indexOf(l)+'"]');if(e)e.focus()},30);
}
/** Barkodla ürün: EAN-13'ün baştaki 0'ı okuyucuya göre düşer (UPC-A 12 hane); iki yazım da aynı üründür. */
const bcFind=k=>IDX.byCode[k]||(/^\d{12}$/.test(k)?IDX.byCode['0'+k]:/^0\d{12}$/.test(k)?IDX.byCode[k.slice(1)]:undefined);
function docAddCode(code){
  code=String(code||'').trim();if(!code)return false;
  const k=lc(code),ssku=IDX.snIdx[k];
  if(ssku){docAdd(ssku,IDX.sn[ssku][k].sn);return true}
  const sku=bcFind(k);
  if(sku){docAdd(sku);return true}
  const tz=SSTerazi.parse(D,code);if(tz){if(tz.err){toast(tz.err,5000);return false}docAdd(tz.sku,null,tz.q);return true}
  toast('“'+code.slice(0,30)+'” ile eşleşen ürün veya seri yok.');return false;
}
function snOptions(l){
  const it=D.items[l.sku];if(!it||!it.serial)return [];
  const used=new Set(doc.lines.flatMap(x=>(x.sn||[]).map(lc)));
  const pool=doc.kind==='sale'?C.serialsInStock(IDX,l.sku):doc.kind==='sret'?C.serialsGone(IDX,l.sku):[];
  return pool.filter(s=>!used.has(lc(s)));
}
function docLineHtml(l,i){
  const it=D.items[l.sku]||{sku:l.sku,model:l.sku};
  const buy=doc.kind==='rcpt'||doc.kind==='po',cur=buy?doc.cur:'TRY';
  let h='<div class="dline"><div class="row-h"><div class="grow"><div class="row-t">'+esc(label(it))+'</div><div class="row-s">'+esc(it.sku)+' · stok '+fq(SSSube.here(D,IDX,l.sku,doc.wh))+' · KDV %'+fq(l.vat)+'</div></div><button class="xbtn" data-a="dldel" data-v="'+i+'" aria-label="Satırı sil">×</button></div>'+
    '<div class="two" style="margin-top:8px"><label>Miktar<input type="text" inputmode="decimal" data-l="'+i+'" data-k="q" value="'+esc(numIn(l.q))+'"'+(it.serial&&doc.kind!=='po'?' readonly':'')+'></label>'+
    '<label>'+(buy?'Birim maliyet ('+(cur==='TRY'?'TL':cur)+', KDV hariç)':doc.kind==='sale'&&it.flex?(doc.chan==='mezat'?'Mezattaki satış bedeli':'Satış fiyatı')+' <span class="tag">'+(doc.chan==='mezat'?'mezat':'mezat · pazarlık')+'</span>':doc.kind==='sale'&&doc.chan==='mezat'?'Mezattaki satış bedeli (TL, KDV dahil)':'Birim fiyat (TL, KDV dahil)')+
      '<input type="text" inputmode="decimal" data-l="'+i+'" data-k="price" value="'+esc(numIn(l.price))+'"'+(doc.kind==='sale'&&it.flex?' placeholder="Fiyatı yazın"':'')+'></label></div>'+
    (doc.kind==='sale'?'<div class="row-s fy-w" id="fh-'+i+'">'+priceWhy(l)+'</div>':'')+
    (doc.kind==='sale'?'<div class="lhint" id="lh-'+i+'">'+lineHint(l)+'</div>':'');
  if(it.serial&&doc.kind!=='po'){
    h+='<div class="snlist" style="margin-top:8px">'+(l.sn||[]).map((s,j)=>'<span class="snchip">'+esc(s)+'<button data-a="sndel" data-v="'+i+'" data-s="'+j+'" aria-label="Seriyi çıkar">×</button></span>').join('')+'</div>';
    const opts=snOptions(l);
    h+='<div class="scanrow" style="margin-top:8px"><input type="text" data-snl="'+i+'" placeholder="Seri no okut / yaz, Enter" aria-label="Seri no" autocomplete="off"><button class="btn" data-a="snadd" data-v="'+i+'">Ekle</button></div>'+
      (opts.length?'<select data-snpick="'+i+'" aria-label="Listeden seri seç" style="margin-top:8px"><option value="">'+(doc.kind==='sale'?'Stoktan seç ('+opts.length+')':'Satılanlardan seç ('+opts.length+')')+'</option>'+opts.slice(0,300).map(s=>'<option>'+esc(s)+'</option>').join('')+'</select>':'')+
      (!l.sn.length?'<div class="row-s" style="color:var(--amber);margin-top:6px">Bu ürün seri takipli: kaydetmeden önce seri numarasını ekleyin.</div>':'')+SSDuzeltme.retHtml(doc,l,i);
  }
  if(doc.kind==='rcpt')h+=SSSkt.lineHtml(l,i);
  return h+'</div>';
}
/** Satış satırının altındaki canlı ipucu: maliyet, zararsız en düşük fiyat, taban, beklenen fiyat ve yazılan fiyatla kâr. */
function lineHint(l){
  const it=D.items[l.sku];if(!it||!BR||!canCost())return '';
  const c=avgC(l.sku),vat=l.vat!=null?+l.vat:C.vatOf(D,l.sku),be=BR.breakEven(C,D,IDX,l.sku),ep=BR.expectedPrice(C,D,IDX,l.sku),fl=+it.floor||0;
  let price=pnum(l.price);const q=it.serial?Math.max(1,(l.sn||[]).length):(pnum(l.q)>0?pnum(l.q):1);
  let feeNote='';
  if(doc.chan==='mezat'&&price>0){const fee=pnum(doc.fee)||0,g=doc.lines.reduce((a,x)=>a+(pnum(x.price)||0)*(D.items[x.sku]&&D.items[x.sku].serial?Math.max(1,(x.sn||[]).length):(pnum(x.q)||1)),0);
    if(fee>0&&g>0){price=price*(1-fee/g);feeNote=' (masraf düşülünce birim '+cf0.format(price)+')'}}
  const base='Maliyet '+cf0.format(c)+' · zararsız en düşük <b>'+cf0.format(be)+'</b>'+(fl?' · taban <b>'+cf0.format(fl)+'</b>':'')+
    (ep.v>0&&(it.flex||ep.src!=='liste')?' · '+(ep.src==='gecmis'?'son '+ep.n+' satış ort. '+cf0.format(ep.v)+(ep.n>1?' ('+cf0.format(ep.min)+'–'+cf0.format(ep.max)+')':''):'tahmini '+cf0.format(ep.v)):'');
  const bd=bandOf(l.sku),bandTxt=bd&&bd.n>=2?' · satış aralığı <b>'+cf0.format(bd.lo)+'–'+cf0.format(bd.hi)+'</b>':'';
  if(!(price>0))return '<span class="row-s">'+base+bandTxt+'</span>';
  const prof=(price/(1+vat/100)-c)*q,raw=pnum(l.price);
  let tag='',cls='ok';
  if(prof<0){cls='bad';tag='Zararına satış: birimde '+cf0.format(be-price)+' eksik'}
  else if(fl&&raw<fl){cls='warn';tag='Taban fiyatın '+cf0.format(fl-raw)+' altında'}
  else if(ep.v>0&&it.flex){const d=(price-ep.v)/ep.v;tag=Math.abs(d)<0.005?'Beklenen fiyatta':(d>0?'Beklenenden %'+Math.round(d*100)+' yüksek':'Beklenenden %'+Math.round(-d*100)+' düşük');if(d<-0.1)cls='warn'}
  let rem=0;try{rem=MOD('borc')?debtOv().remaining:0}catch(e){}
  if(!tag&&bd&&bd.n>=3&&raw>0){if(raw<bd.lo){tag='Satış aralığının altında';if(cls==='ok')cls='warn'}else if(raw>bd.hi)tag='Satış aralığının üstünde'}
  return '<span class="lh-k '+cls+'"><b>'+(prof<0?'Zarar ':'Kâr ')+cf0.format(Math.abs(prof))+'</b>'+feeNote+(tag?' · '+tag:'')+(prof>0&&rem>0?' · borcun '+pctTxt(prof/rem)+' kadarı':'')+'</span><span class="row-s">'+base+bandTxt+'</span>';
}
/** Satış yeri (mağaza / mezat) ve mezat masrafı. */
function chanHtml(){
  if(!MOD('mezat')&&doc.chan!=='mezat')return '';
  return '<div><span class="row-s">Nerede satıldı?</span><div class="seg seg2" role="group" aria-label="Satış yeri" style="margin-top:6px"><button type="button" data-a="dchan" data-v="magaza" aria-pressed="'+(doc.chan!=='mezat')+'">Mağaza</button><button type="button" data-a="dchan" data-v="mezat" aria-pressed="'+(doc.chan==='mezat')+'">Mezat</button></div>'+
    (doc.chan==='mezat'?'<div class="two" style="margin-top:8px"><label><span>Mezat masrafı <span class="opt">komisyon, ilan vb. · TL · isteğe bağlı</span></span><input type="text" inputmode="decimal" data-d="fee" value="'+esc(numIn(doc.fee||''))+'" placeholder="0"></label><div class="hint" style="align-self:end">Fiyata mezatta çıkan bedeli yazın; masraf satırlara oranla dağıtılır, <b>eline geçen tutar</b> satış ve kâr olarak kaydedilir.</div></div>':'')+'</div>';
}
/* ---------- Hızlı satış: telefonda tek elle (okut → fiyat → ödeme → kaydet) ---------- */
function qsOpen(){
  if(ui.tab==='tx'){if(!doc||doc.kind!=='sale')newDoc('sale');ui.txmode='sale';render();focusSoon('#dbc');return}
  if(!doc||doc.kind!=='sale')newDoc('sale');
  openSheet('<div id="qs" class="qs">'+qsHtml()+'</div>');
  const sh=$('#sheetHost .sheet');if(sh)sh.classList.add('qs-sheet');
}
function qsHtml(){
  let h='<div class="qs-h"><h3>'+phI('shopping-cart-simple')+' Hızlı satış</h3><span class="row-s num">'+esc(C.peekDocNo(D,'sale'))+'</span><button class="btn kmt-mic" data-a="voice" aria-label="Sesle söyle">'+MIC_SVG+'</button></div>';
  h+='<button class="qs-cam" data-a="qscan">'+phI('barcode')+'<span><b>Barkodu okut</b><small>kamera · seri no da olur</small></span></button>';
  h+='<input type="search" id="qsq" placeholder="ya da ara: model, marka, renk" value="'+esc(doc.pq||'')+'" autocomplete="off" aria-label="Ürün ara"><div class="res" id="qsres">'+pickResults(doc.pq,'qspick')+'</div>';
  h+=doc.lines.length?'<div class="qs-lines">'+doc.lines.map(docLineHtml).join('')+'</div>':'<div class="qs-empty">'+(ART?ART.status('sepet','Boş sepet'):phI('package'))+'<span>Okuttuğunuz ürün burada görünür</span></div>';
  h+=chanHtml()+payselHtml();
  if(doc.pay==='acik')h+='<div class="two"><label><span>Telefon</span><input type="tel" data-c="cphone" value="'+esc(doc.cphone)+'" placeholder="05xx xxx xx xx"></label><label><span>Ad Soyad</span><input type="text" data-c="cname" value="'+esc(doc.cname)+'"></label></div>';
  h+='<div id="dtotals">'+docTotalsHtml()+'</div>';
  if(doc.err)h+='<div class="err" role="alert">'+esc(doc.err)+'</div>';
  h+='<div class="qs-foot"><button class="btn" data-a="close">Kapat</button><button class="btn primary qs-save" data-a="docsave"'+(doc.lines.length?'':' disabled')+'>Satışı kaydet</button></div>';
  return h;
}
function qsRefresh(){const q=$('#qs');if(!q)return;const sc=($('#sheetHost .sheet')||{}).scrollTop||0;q.innerHTML=qsHtml();const sh=$('#sheetHost .sheet');if(sh)sh.scrollTop=sc}
function docTotalsHtml(){
  if(!doc||!doc.lines.length)return '';
  const cur=doc.kind==='rcpt'||doc.kind==='po'?doc.cur:'TRY';
  const tot=C.docTotals({kind:doc.kind,lines:doc.lines.map(l=>({q:+pnum(l.q)||0,price:+pnum(l.price)||0,vat:l.vat}))});
  if(doc.kind==='sale'&&doc.chan==='mezat'){const fee=pnum(doc.fee)||0;
    return '<dl class="kv totals"><dt>Toplam adet</dt><dd class="num">'+fq(tot.qty)+'</dd><dt>Mezattaki satış bedeli</dt><dd class="num">'+cf2.format(tot.gross)+'</dd><dt>Mezat masrafı</dt><dd class="num">− '+cf2.format(fee)+'</dd><dt><b>Eline geçen (satış olarak kaydedilir)</b></dt><dd class="num"><b>'+cf2.format(Math.max(0,tot.gross-fee))+'</b></dd></dl>'}
  return '<dl class="kv totals"><dt>Toplam adet</dt><dd class="num">'+fq(tot.qty)+'</dd><dt>KDV hariç</dt><dd class="num">'+cfx(tot.net,cur)+'</dd><dt>KDV</dt><dd class="num">'+cfx(tot.vat,cur)+'</dd><dt><b>Genel toplam</b></dt><dd class="num"><b>'+cfx(tot.gross,cur)+'</b></dd></dl>';
}
const PAYBTN={sale:{nakit:'Nakit',kart:'Kart',havale:'Havale / EFT',acik:'Veresiye'},rcpt:{acik:'Açık hesap',nakit:'Nakit',kart:'Kart',havale:'Havale / EFT'},sret:{nakit:'Nakit iade',kart:'Karta iade',havale:'Havale iade',acik:'Hesaba alacak'}};
function payHintHtml(){
  if(!doc||doc.kind==='po')return '';
  const k=doc.kind;
  if(doc.pay!=='acik')return k==='rcpt'?'Peşin ödendi: tedarikçinin cari hesabında alış ve ödemesi birlikte görünür, bakiye değişmez.':k==='sret'?'İade tutarı müşteriye hemen ödenir.':'Peşin satış: müşteri kayıtlıysa ekstresinde satış ve tahsilatı birlikte görünür.';
  if(k==='rcpt')return doc.party?'Açık hesap: tutar tedarikçinin cari hesabına yazılır (borcumuz). Ödeyince <b>Cari → Para ödedim</b>.':'Açık hesap için tedarikçi seçin; tedarikçisiz mal kabul cari hesaba yazılmaz (peşin sayılır).';
  if(k==='sret')return 'Hesaba alacak: iade tutarı müşterinin cari borcundan düşülür, para ödenmez.';
  let t='Veresiye: tutar müşterinin cari hesabına borç yazılır. Müşterinin adı ve telefonu gerekir.';
  if(doc.party&&D.parties[doc.party]){const tot=C.docTotals({kind:'sale',lines:doc.lines.map(l=>({q:+pnum(l.q)||0,price:+pnum(l.price)||0,vat:l.vat}))});const b=(K.balances(D)[doc.party]||{bal:0}).bal,lim=K.limitCheck(D,doc.party,tot.gross);
    t+=' Güncel bakiye: '+balHtml(b)+'.';if(lim&&lim.over)t+=' <span style="color:var(--red)"><b>Risk limiti aşılıyor</b> ('+cf0.format(lim.after)+' / '+cf0.format(lim.limit)+').</span>'}
  return t;
}
function payselHtml(){
  const opts=doc.kind==='sale'?K.PAY_SALE:doc.kind==='rcpt'?K.PAY_RCPT:K.PAY_SRET;
  return '<div><span class="row-s">'+(doc.kind==='sret'?'İade şekli':'Ödeme şekli')+'</span><div class="paysel" style="margin-top:6px">'+opts.map(m=>'<button type="button" data-a="dpay" data-v="'+m+'" aria-pressed="'+(doc.pay===m)+'">'+PAYBTN[doc.kind][m]+'</button>').join('')+'</div><div class="hint" id="payhint" style="margin-top:8px">'+payHintHtml()+'</div></div>';
}
function docFormHtml(){
  const k=doc.kind,K=DOC_KINDS[k];
  docDay();
  const pk=partyKind(k),parties=Object.values(D.parties).filter(p=>p.kind===pk).sort((a,b)=>a.name.localeCompare(b.name,'tr'));
  const fxc=k==='rcpt'||k==='po';
  let h='<div class="card form">';
  h+='<div class="row-h"><b>'+K.l+' · '+C.peekDocNo(D,k)+'</b>'+(doc.po?'<span class="tag">'+esc((D.docs[doc.po]||{}).no||'')+' siparişinden</span>':'')+'</div>';
  const dateRow='<div class="two">'+(k==='po'?'<label><span>Beklenen teslim <span class="opt">isteğe bağlı</span></span><input type="date" data-d="exp" value="'+esc(doc.exp||'')+'"></label>':'<label>Belge tarihi<input type="date" data-d="date" value="'+esc(doc.date)+'" max="'+todayStr()+'"'+(minDate()?' min="'+minDate()+'"':'')+'></label>')+
    (fxc?'<label>Para birimi<select data-d="cur">'+CURS.map(c=>'<option'+(doc.cur===c?' selected':'')+'>'+c+'</option>').join('')+'</select></label>':'<div></div>')+'</div>';
  const scan='<div class="scanrow"><input type="text" id="dbc" autocomplete="off" placeholder="Barkod okut ya da yaz" aria-label="Barkod, stok kodu veya seri no"><button class="btn" data-a="dscan">Kamera</button></div>'+
    '<div><input type="search" id="dpk" placeholder="Ürün ara: ad, marka, renk" value="'+esc(doc.pq)+'" aria-label="Ürün ara" autocomplete="off"><div class="res" id="dpkres">'+pickResults(doc.pq,'dpick')+'</div></div>';
  const lines=(doc.lines.length?'<div class="list">'+doc.lines.map(docLineHtml).join('')+'</div>':'<div class="hint">Henüz satır yok. Barkod okutun ya da ürün arayın.</div>')+'<div id="dtotals">'+docTotalsHtml()+'</div>';
  const note='<label><span>Not <span class="opt">isteğe bağlı</span></span><input type="text" data-d="note" value="'+esc(doc.note)+'"></label>';
  const foot=(doc.err?'<div class="err" role="alert">'+esc(doc.err)+'</div>':'')+
    '<div class="btn-row"><button class="btn primary" data-a="docsave">'+(k==='sale'?'Satışı kaydet':k==='rcpt'?'Mal kabulü kaydet':k==='sret'?'İadeyi kaydet':'Siparişi kaydet')+'</button>'+(doc.lines.length?'<button class="btn" data-a="docclear">Temizle</button>':'')+'</div></div>';
  if(pk==='cus'){
    // Satış / iade: önce ne satıldığı (okut, ara), sonra tutar ve ödeme; müşteri bilgisi ve tarih gerekmedikçe katlı.
    const req=custRequired(),need=req||doc.pay==='acik',custOpen=ui.dCust||need||!!(doc.cphone||doc.cname),dateOpen=ui.dDate||doc.date!==todayStr()||!!doc.note;
    const cust='<div class="two"><label><span>Telefon'+(need?'':' <span class="opt">isteğe bağlı</span>')+'</span><input type="tel" data-c="cphone" value="'+esc(doc.cphone)+'" placeholder="05xx xxx xx xx" autocomplete="off"></label>'+
      '<label><span>Ad Soyad'+(need?'':' <span class="opt">isteğe bağlı</span>')+'</span><input type="text" data-c="cname" value="'+esc(doc.cname)+'" autocomplete="off"></label></div>'+
      '<div class="hint" id="custhint" style="margin-top:-4px">'+custHintHtml()+'</div>';
    const custSum=doc.cname||doc.cphone?esc([doc.cname,doc.cphone].filter(Boolean).join(' · ')):doc.pay==='acik'?'veresiye için gerekli':'isteğe bağlı';
    h+=scan+lines;
    if(k==='sale')h+=chanHtml();
    h+=payselHtml();
    h+='<details class="dfold" id="d-cust"'+(custOpen?' open':'')+'><summary>'+phI('users-three')+'<span><b>Müşteri</b><small>'+custSum+'</small></span></summary>'+cust+'</details>';
    h+='<details class="dfold" id="d-date"'+(dateOpen?' open':'')+'><summary>'+phI('calendar-check')+'<span><b>Tarih ve not</b><small>'+(doc.date===todayStr()?'bugün':esc(fmtDateTr(doc.date)))+(doc.note?' · '+esc(doc.note):'')+'</small></span></summary>'+dateRow+note+'</details>';
    return h+foot;
  }
  h+=dateRow;
  if(fxc&&doc.cur!=='TRY')h+='<div class="hint">Kur: <b>'+(C.rate(D,doc.cur)?fq(C.rate(D,doc.cur))+' ₺':'yok — Ayarlar’dan güncelleyin')+'</b>. Kaydedildiği andaki kur belgeye sabitlenir.</div>';
  h+='<div class="scanrow"><select data-d="party" aria-label="Tedarikçi ya da müşteri"><option value="">'+(pk==='sup'?'Tedarikçi seçin':'Müşteri (isteğe bağlı)')+'</option>'+parties.map(p=>'<option value="'+esc(p.id)+'"'+(doc.party===p.id?' selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select><button class="btn" data-a="newparty" data-v="'+pk+'">+ Yeni</button></div>';
  if(k==='rcpt'&&!doc.po){
    const pos=Object.values(D.docs).filter(d=>d.kind==='po'&&d.status!=='cancelled'&&(!doc.party||d.party===doc.party)).map(d=>({d,p:C.poProgress(D,IDX,d)})).filter(x=>x.p.open>0);
    if(pos.length)h+='<label>Açık siparişten doldur<select data-d="frompo"><option value="">—</option>'+pos.map(x=>'<option value="'+esc(x.d.id)+'">'+esc(x.d.no)+' · '+esc(partyName(x.d.party))+' · '+fq(x.p.open)+' adet açık</option>').join('')+'</select></label>';
  }
  if(k!=='po')h+=payselHtml();
  h+=scan+lines+note;
  return h+foot;
}
/* Satış formundaki katlı bölümlerin açık/kapalı durumu yeniden çizimde korunur. */
document.addEventListener('toggle',e=>{const t=e.target;if(t&&t.id==='d-cust')ui.dCust=t.open;else if(t&&t.id==='d-date')ui.dDate=t.open},true);
function saveDoc(){
  docDay();
  const k=doc.kind,fail=m=>{doc.err=m;duyu('uyari');render()};
  if(!doc.lines.length)return fail('En az bir satır ekleyin.');
  if(k==='po'&&!doc.party)return fail('Sipariş için tedarikçi seçin.');
  const fxc=k==='rcpt'||k==='po';
  if(fxc&&doc.cur!=='TRY'&&!C.rate(D,doc.cur))return fail(doc.cur+' kuru yok. Ayarlar → Döviz kurları’ndan güncelleyin.');
  const lines=[];
  for(let i=0;i<doc.lines.length;i++){
    const l=doc.lines[i],it=D.items[l.sku],q=pnum(l.q),price=pnum(l.price);
    if(!it)return fail((i+1)+'. satır ('+l.sku+'): ürün artık kayıtlı değil; satırı silin.');
    if(it.serial&&k!=='po'&&!l.sn.length)return fail((i+1)+'. satır ('+it.sku+'): seri numarası ekleyin.');
    if(!it.serial&&(isNaN(q)||q<=0))return fail((i+1)+'. satır: miktar 0’dan büyük olmalı.');
    if(it.serial&&k==='po'&&(isNaN(q)||q<=0||q!==Math.round(q)))return fail((i+1)+'. satır: miktar tam sayı olmalı.');
    if(k==='sale'&&it.flex&&!(price>0))return fail((i+1)+'. satır ('+it.model+'): mezatta / pazarlıkta çıkan satış fiyatını yazın.');
    if(isNaN(price)||price<0)return fail((i+1)+'. satır: fiyat geçersiz.');
    if(q>1e6||price>1e9)return fail((i+1)+'. satır: '+(q>1e6?'miktar':'fiyat')+' çok büyük; kutuya barkod okutulmuş olabilir.');
    if(it.serial&&k==='po'){lines.push({sku:l.sku,q,price,vat:l.vat});continue}
    lines.push({sku:l.sku,q:it.serial?l.sn.length:q,price,vat:l.vat,sn:it.serial?l.sn.slice():undefined});
  }
  let auction=null;
  if(k==='sale'&&doc.chan==='mezat'){
    const fee=doc.fee===''||doc.fee==null?0:pnum(doc.fee);
    if(isNaN(fee))return fail('Mezat masrafı geçersiz.');
    const r=BR.applyAuctionFee(lines,fee);if(r.err)return fail(r.err);
    lines.splice(0,lines.length,...r.lines);auction={fee:r2(fee),gross:r.gross!=null?r.gross:r2(lines.reduce((a,l)=>a+l.q*l.price,0))};
  }
  let newParty=null;
  if(k==='sale'||k==='sret'){
    const name=(doc.cname||'').trim(),pkey=phoneKey(doc.cphone);
    // Cari kartından seçilmiş kayıtlı müşteri (telefonu kayıtlı olmayabilir): ad değişmediyse aynı kart kullanılır.
    const pre=doc.party&&D.parties[doc.party]&&D.parties[doc.party].kind==='cus'?D.parties[doc.party]:null;
    const keepPre=!!(pre&&pkey.length<10&&(!name||name===pre.name));
    if(doc.pay==='acik'&&!keepPre&&(!name||pkey.length<10))return fail(k==='sale'?'Veresiye satış için müşterinin adı soyadı ve telefonu gerekli.':'Hesaba alacak iadesi için müşterinin adı soyadı ve telefonu gerekli.');
    if(custRequired()&&(!name||pkey.length<10))return fail(D.cfg.custAll?'Müşterinin adı soyadı ve telefonu gerekli.':'Seri takipli ürün '+(k==='sale'?'satışında':'iadesinde')+' müşterinin adı soyadı ve telefonu gerekli.');
    if(String(doc.cphone||'').trim()&&pkey.length<10)return fail('Telefon numarası eksik: en az 10 hane girin (örn. 0532 123 45 67).');
    const ex=pkey.length>=10?custByPhone(doc.cphone):null;
    if(ex)doc.party=ex.id;
    else if(keepPre)doc.party=pre.id;
    else if(name||pkey){newParty={id:'P'+uid(),kind:'cus',name:name||doc.cphone.trim(),phone:String(doc.cphone||'').trim(),email:'',taxNo:'',note:''};doc.party=newParty.id}
    else doc.party='';
  }
  let ts=Date.now();
  if(k!=='po'&&doc.date&&doc.date!==todayStr()){
    if(doc.date>todayStr())return fail('İleri tarihli belge girilemez.');
    ts=dayBounds(doc.date)[0]+12*36e5;
    // Satış/iade, o gün aynı ürünlerin canlı girilmiş hareketlerinden sonraya yazılır.
    if(k!=='rcpt'){const end=dayBounds(doc.date)[1],sk=new Set(lines.map(l=>l.sku));for(const m of D.moves)if(sk.has(m.sku)&&m.ts>=ts&&m.ts<=end)ts=Math.min(end,m.ts+1)}
  }
  const d={id:uid(),kind:k,no:C.peekDocNo(D,k),ts,party:doc.party||'',wh:doc.wh,cur:fxc?doc.cur:'TRY',fx:fxc?C.rate(D,doc.cur):1,lines,note:doc.note||'',ext:doc.ext||'',status:k==='po'?'open':'posted'};
  if(ts<Date.now()-6e4)d.cts=Date.now();   // geçmiş tarihli belgenin girildiği an (kasa sayımı için)
  if(doc.po)d.po=doc.po;
  if(doc.exp)d.exp=doc.exp;
  if(auction){d.chan='mezat';d.auction=auction}
  if(k!=='po')d.pay=(doc.pay==='acik'&&!d.party)?'nakit':(doc.pay||'nakit');   // carisiz belge cari hesaba yazılmaz
  let saleProfit=0;
  if(k!=='po'){
    let moves=C.docMoves(D,d);
    if(k==='sret'){moves=C.linkSaleReturns(D,IDX,moves);
      const un=moves.reduce((s,m)=>s+(m.os?0:m.q),0);
      if(un>0&&doc.retOk!==un){doc.retOk=un;if(newParty)doc.party='';return fail(fq(un)+' adet için kayıtlı satış bulunamadı. Miktar doğruysa kaydetmek için tekrar dokunun.')}}
    if(k==='sale')saleProfit=moves.reduce((a,m)=>m.ty==='out'?a+m.q*((m.up||0)/(1+(m.vat!=null?m.vat:C.vatOf(D,m.sku))/100)-avgC(m.sku)):a,0);
    const e=postMoves(moves,{silent:true});
    if(e){if(newParty)doc.party='';return fail(e)}
  }
  if(newParty){D.parties[newParty.id]=newParty;audit('Cari eklendi',newParty.id,newParty.name+(newParty.phone?' · '+newParty.phone:''))}
  else if(d.party&&D.parties[d.party]&&!D.parties[d.party].name&&(doc.cname||'').trim())D.parties[d.party].name=doc.cname.trim();
  d.no=C.takeDocNo(D,k);
  D.docs[d.id]=d;
  if(k==='rcpt')doc.lines.forEach(l=>{const it=D.items[l.sku];if(it&&it.skt&&l.skt)SSSkt.add(D,{sku:l.sku,day:l.skt,q:it.serial?l.sn.length:pnum(l.q),doc:d.id,now:ts})});
  const tot=C.docTotals(d);
  audit(DOC_KINDS[k].l+' kaydedildi',d.no,fq(tot.qty)+' adet · '+cfx(tot.gross,d.cur)+(d.party?' · '+partyName(d.party):''));
  const lim=d.pay==='acik'&&k==='sale'&&d.party?K.limitCheck(D,d.party,0):null;
  newDoc(k,k==='sale'?{chan:doc.chan||''}:{cur:doc.cur});
  draftSave();changed(k==='po'?null:[dayKey(ts)]);
  let imp='';
  if(k==='sale'&&saleProfit>0&&canCost()){const rem=MOD('borc')?debtOv().remaining:0;if(rem>0)imp=' · '+cf0.format(saleProfit)+' kâr: borcun '+pctTxt(saleProfit/rem)+' kadarı'}
  toast(d.no+' kaydedildi'+imp+(lim&&lim.over?' · UYARI: '+partyName(d.party)+' risk limitini aştı':''),imp?6000:0);
  duyu(lim&&lim.over?'uyari':k==='sale'?'satis':'onay');
  if(k==='sale')setTimeout(targetCheck,imp?6200:3300);
  if(!ui.kurtQuiet)docSheet(d.id);
  if(k==='sale')SSYazici.sonra(d.id);
}
function fillFromPo(poId){
  const po=D.docs[poId];if(!po)return;
  const pr=C.poProgress(D,IDX,po);
  newDoc('rcpt',{party:po.party,cur:po.cur,po:po.id,lines:pr.lines.filter(l=>l.open>0).map(l=>({sku:l.sku,q:D.items[l.sku]&&D.items[l.sku].serial?0:l.open,price:l.price,vat:l.vat!=null?l.vat:C.vatOf(D,l.sku),sn:[]}))});
  ui.txmode='rcpt';closeSheet();go('tx');
  if(doc.lines.some(l=>D.items[l.sku]&&D.items[l.sku].serial))toast('Seri takipli satırlar için seri numaralarını okutun.');
}

/* ---- Belge listesi ve belge sayfası ---- */
function docStatus(d){
  if(d.kind==='po'){const p=C.poProgress(D,IDX,d);return {k:p.status,l:PO_ST[p.status]}}
  return d.status==='void'?{k:'void',l:'İptal'}:{k:'posted',l:'Kayıtlı'};
}
const ST_CLS={posted:'ok',open:'low',partial:'low',closed:'ok',cancelled:'off',void:'off'};
function docsView(){
  return '<div class="tools"><input type="search" id="dq" placeholder="Belge no, müşteri adı ya da telefonu ara" value="'+esc(ui.dq)+'" aria-label="Belge ara">'+
    '<div class="chips">'+[['','Tümü']].concat(Object.keys(DOC_KINDS).map(k=>[k,DOC_KINDS[k].l])).map(x=>'<button class="chip" data-a="dkind" data-v="'+x[0]+'" aria-pressed="'+(ui.dkind===x[0])+'">'+x[1]+'</button>').join('')+'</div></div>'+
    '<div id="dlist">'+docsListHtml()+'</div>';
}
function docsListHtml(){
  const q=lc(ui.dq.trim());
  const all=Object.values(D.docs).filter(d=>(d.kind==='sale'||d.kind==='sret'||canCost())&&(!ui.dkind||d.kind===ui.dkind)&&(!q||lc(d.no+' '+partyName(d.party)+' '+phoneKey((D.parties[d.party]||{}).phone)+' '+(d.ext||'')+' '+(d.note||'')+' '+d.lines.map(l=>l.sku+' '+(l.sn||[]).join(' ')).join(' ')).indexOf(q)>=0)).sort((a,b)=>b.ts-a.ts);
  const shown=all.slice(0,ui.dlim);
  if(!shown.length)return '<div class="card empty">'+(Object.keys(D.docs).length?'Aramaya uyan belge yok.':'Henüz belge yok. Satış, mal kabul ve siparişler burada listelenir.')+'</div>';
  return '<div class="list">'+shown.map(d=>{const s=docStatus(d),t=C.docTotals(d);
      return '<button class="row" data-a="doc" data-v="'+esc(d.id)+'"><div class="row-h"><div class="grow"><div class="row-t">'+esc(d.no)+' <span class="row-s" style="font-weight:400">'+DOC_KINDS[d.kind].l+'</span></div><div class="row-s">'+dtf.format(d.ts)+(d.party?' · '+esc(partyName(d.party)):'')+' · '+fq(t.qty)+' adet</div></div>'+
        '<div class="qty num"><b style="font-size:15px">'+cfx(t.gross,d.cur)+'</b><br><span class="pill '+ST_CLS[s.k]+'">'+s.l+'</span></div></div></button>'}).join('')+'</div>'+
    (shown.length<all.length?'<button class="btn block more" data-a="dmore">Daha fazla göster ('+fq(all.length-shown.length)+')</button>':'');
}
function docSheet(id){
  const d=D.docs[id];if(!d)return;if(d.kind!=='sale'&&d.kind!=='sret'&&!canCost()){toast(noPerm());return}
  const s=docStatus(d),t=C.docTotals(d);
  const pr=d.kind==='po'?C.poProgress(D,IDX,d):null;
  let h='<div class="row-h"><div class="grow"><h3>'+esc(d.no)+'</h3><div class="row-s">'+DOC_KINDS[d.kind].l+' · '+dtl.format(d.ts)+'</div></div><span class="pill '+ST_CLS[s.k]+'">'+s.l+'</span></div>';
  const pp=D.parties[d.party]||{};
  const info=(d.party?'<dt>'+(partyKind(d.kind)==='cus'?'Müşteri':'Tedarikçi')+'</dt><dd><button class="linkbtn" data-a="cari" data-v="'+esc(d.party)+'">'+esc(partyName(d.party))+'</button>'+(pp.phone?' · '+esc(pp.phone):'')+'</dd>':'')+(d.kind!=='po'?'<dt>Ödeme</dt><dd>'+esc(d.kind==='sret'&&K.payOf(d)==='acik'?'Hesaba alacak':K.PAY_L[K.payOf(d)]||K.payOf(d))+'</dd>':'')+(d.po?'<dt>Sipariş</dt><dd>'+esc((D.docs[d.po]||{}).no||'')+'</dd>':'')+(d.exp?'<dt>Beklenen teslim</dt><dd>'+fmtDateTr(d.exp)+'</dd>':'')+
    (d.cur!=='TRY'?'<dt>Para birimi</dt><dd>'+esc(d.cur)+' · kur '+fq(d.fx)+' ₺</dd>':'')+(d.auction?'<dt>Mezat</dt><dd>satış bedeli <b class="num">'+cf2.format(d.auction.gross)+'</b> − masraf '+cf2.format(d.auction.fee)+' = eline geçen <b class="num">'+cf2.format(r2(d.auction.gross-d.auction.fee))+'</b></dd>':'')+(d.note?'<dt>Not</dt><dd>'+esc(d.note)+'</dd>':'')+(d.voidReason?'<dt>İptal nedeni</dt><dd>'+esc(d.voidReason)+'</dd>':'');
  if(info)h+='<dl class="card kv" style="margin-top:12px">'+info+'</dl>';
  h+='<h2>Satırlar</h2><div class="card scroll"><table class="tbl"><thead><tr><th>Ürün</th><th class="r">Miktar</th>'+(pr?'<th class="r">Gelen</th>':'')+'<th class="r">Birim</th><th class="r">Tutar</th></tr></thead><tbody>'+
    d.lines.map((l,i)=>'<tr><td>'+esc(itemLabel(l.sku))+'<div class="row-s">'+esc(l.sku)+(l.sn&&l.sn.length?' · '+esc(l.sn.join(', ')):'')+'</div></td><td class="r num">'+fq(l.q)+'</td>'+(pr?'<td class="r num">'+fq(pr.lines[i].got)+'</td>':'')+'<td class="r num">'+cfx(l.price,d.cur)+'</td><td class="r num">'+cfx(l.q*l.price,d.cur)+'</td></tr>').join('')+'</tbody></table></div>';
  h+='<dl class="card kv" style="margin-top:8px"><dt>KDV hariç</dt><dd class="num">'+cfx(t.net,d.cur)+'</dd><dt>KDV</dt><dd class="num">'+cfx(t.vat,d.cur)+'</dd><dt><b>Genel toplam</b></dt><dd class="num"><b>'+cfx(t.gross,d.cur)+'</b></dd></dl>';
  h+='<div class="btn-row">'+'<button class="btn" data-a="docpdf" data-v="'+esc(id)+'">PDF</button>'+(inWebView()?'<button class="btn" data-a="doccopy" data-v="'+esc(id)+'">Metin olarak kopyala</button>':'');
  if(pr&&(pr.status==='open'||pr.status==='partial'))h+='<button class="btn primary" data-a="porecv" data-v="'+esc(id)+'">Mal kabul yap</button>';
  h+='</div>'+(window.SSBelge?SSBelge.docButtons(d):'');
  if(pr&&(pr.status==='open'||pr.status==='partial'))h+='<div class="btn-row"><button class="btn danger" data-a="pocancel" data-v="'+esc(id)+'">'+(pr.got?'Kalan miktarı iptal et':'Siparişi iptal et')+'</button></div>';
  if(d.kind!=='po'&&d.status!=='void')h+='<details class="card pad" style="margin-top:14px"><summary>Belgeyi iptal et</summary><div class="form" style="padding:10px 0 0"><div class="hint">İptal, tüm satırlar için ters kayıt oluşturur; stok ve ciro geri alınır. Orijinal kayıtlar silinmez.</div><label>İptal nedeni<input type="text" id="voidr" placeholder="Örn. yanlış ürün okutuldu"></label>'+SSDuzeltme.voidHtml(D.moves.filter(m=>m.doc===id).map(m=>m.id))+'<button class="btn danger" data-a="docvoid" data-v="'+esc(id)+'">Ters kayıtla iptal et</button></div></details>';
  h+='<div class="btn-row"><button class="btn" data-a="close">Kapat</button></div>';
  openSheet(h);
}
function docText(id){
  const d=D.docs[id],t=C.docTotals(d);
  const ph=(D.parties[d.party]||{}).phone;
  return [(D.cfg.company||'StokShizu')+' — '+DOC_KINDS[d.kind].l+' '+d.no,dtl.format(d.ts)+(d.party?' · '+partyName(d.party)+(ph?' · '+ph:''):'')+(d.status==='void'?' · İPTAL EDİLDİ':''),'']
    .concat(d.lines.map(l=>fq(l.q)+' × '+itemLabel(l.sku)+(l.sn&&l.sn.length?' ['+l.sn.join(', ')+']':'')+' — '+cfx(l.q*l.price,d.cur)))
    .concat(['','KDV hariç: '+cfx(t.net,d.cur),'KDV: '+cfx(t.vat,d.cur),'Toplam: '+cfx(t.gross,d.cur)]).join('\n');
}
/** Belgeyi ters kayıtla iptal eder. quiet: pencere kapanmaz (Stok Kurdu). Hata varsa metni döner. */
function voidDoc(id,reason,quiet,sns){
  const d=D.docs[id];if(!d||d.status==='void')return 'Belge bulunamadı ya da zaten iptal.';
  if(!reason){toast('İptal nedeni yazın.');return 'İptal nedeni yazın.'}
  const list=[];
  for(const m of D.moves){
    if(m.doc!==id||m.rev||IDX.revOf[m.id])continue;
    const r=C.makeStorno(D,IDX,m.id,{reason:d.no+' iptali: '+reason,sn:(sns||{})[m.id]});
    if(r.err){toast(r.err);return r.err}
    list.push(r.move);
  }
  const e=postMoves(list,{silent:true});
  if(e){toast('İptal edilemedi: '+e);return e}
  if(d.ts<=(D.cfg.lockTs||0))d.voidLate=true;
  d.status='void';d.voidReason=reason;d.voidTs=Date.now();
  audit('Belge iptal edildi',d.no,reason);
  if(!quiet)closeSheet();changed([todayStr()]);if(!quiet)toast(d.no+' iptal edildi');
  return null;
}

/* Başka güne yazılan iade/iptalleri açıklar: iade günü eksiye düşmediği için kullanıcı nedenini görsün. */
function shiftNote(from,to){
  const x=C.shiftedFin(D,IDX,from,to),p=[];
  if(x.retQty)p.push('Bu tarihte önceki satışlardan <b>'+fq(x.retQty)+' adet iade</b> alındı ('+cf0.format(-x.retGross)+'). Tutar, satışın yapıldığı günün cirosundan düşüldü.');
  if(x.voidQty)p.push('Bu tarihte önceki günlere ait <b>'+fq(x.voidQty)+' adet satış iptal</b> edildi ('+cf0.format(-x.voidGross)+'). Tutar, satış gününün cirosundan düşüldü.');
  if(x.laterRetQty)p.push('Bu tarihteki satışlardan <b>'+fq(x.laterRetQty)+' adet</b> sonradan iade alındı; ciro ve kâr buna göre azaltıldı ('+cf0.format(-x.laterRetGross)+').');
  if(x.laterVoidQty)p.push('Bu tarihteki satışlardan <b>'+fq(x.laterVoidQty)+' adet</b> sonradan iptal edildi ('+cf0.format(-x.laterVoidGross)+').');
  return p.length?'<div class="hint" style="margin-top:10px">'+p.join('<br>')+'</div>':'';
}

/* ---- Hareket ayrıntısı ve ters kayıt ---- */
function moveSheet(id){
  const m=IDX.byId[id];if(!m)return;
  const rv=IDX.revOf[id]&&IDX.byId[IDX.revOf[id]],orig=m.rev&&IDX.byId[m.rev];
  const f=C.moveFin(D,IDX,m);
  let h='<h3>'+classOf(m)+'</h3><div class="row-s">'+esc(itemLabel(m.sku))+' · '+esc(m.sku)+'</div>'+
    '<dl class="card kv" style="margin-top:12px"><dt>Tarih</dt><dd>'+dtl.format(m.ts)+'</dd><dt>Stok etkisi</dt><dd class="num">'+((m.ty==='out'?-m.q:m.q)>0?'+':'−')+fq(Math.abs(m.q))+'</dd><dt>Neden</dt><dd>'+esc(m.rs||'')+'</dd>'+
    (m.sn&&m.sn.length?'<dt>Seri no</dt><dd>'+esc(m.sn.join(', '))+'</dd>':'')+(m.rf?'<dt>Belge / fiş</dt><dd>'+esc(m.rf)+'</dd>':'')+(m.pt?'<dt>Cari</dt><dd>'+esc(partyName(m.pt))+'</dd>':'')+
    (m.up!=null?'<dt>Birim fiyat</dt><dd class="num">'+cf2.format(m.up)+(m.cur&&m.cur!=='TRY'?' <small class="muted">('+m.cur+' '+fq(m.fx)+')</small>':'')+'</dd>':'')+
    (canCost()&&IDX.unit[m.id]!=null?'<dt>Birim maliyet</dt><dd class="num">'+cf2.format(IDX.unit[m.id])+'</dd>':'')+
    (f&&canCost()?'<dt>Brüt kâr</dt><dd class="num">'+cf2.format(f.profit)+(f.est?' <small class="muted">tahmini</small>':'')+'</dd>':'')+
    (m.os&&IDX.byId[m.os]?'<dt>İade edilen satış</dt><dd>'+esc(IDX.byId[m.os].rf||'')+' · '+dfl.format(IDX.byId[m.os].ts)+'</dd>':'')+
    (m.fts!=null&&f?'<dt>Ciroya yazıldığı gün</dt><dd>'+dfl.format(m.fts)+' <small class="muted">(satış günü)</small></dd>':'')+
    (m.nt?'<dt>Not</dt><dd>'+esc(m.nt)+'</dd>':'')+'</dl>';
  if(rv)h+='<div class="card note" style="margin-top:10px"><b>Bu hareket iptal edildi.</b><div class="row-s">'+dtl.format(rv.ts)+(rv.nt?' · '+esc(rv.nt):'')+'</div></div>';
  if(orig)h+='<div class="card note" style="margin-top:10px"><b>Bu bir ters kayıttır.</b><div class="btn-row"><button class="btn" data-a="mv" data-v="'+esc(orig.id)+'">Orijinal hareketi aç</button></div></div>';
  if(m.doc&&D.docs[m.doc])h+='<div class="btn-row"><button class="btn" data-a="doc" data-v="'+esc(m.doc)+'">Belgeyi aç ('+esc(D.docs[m.doc].no)+')</button></div>';
  else if(!m.rev&&!rv)h+='<details class="card pad" style="margin-top:14px"><summary>Ters kayıtla iptal et</summary><div class="form" style="padding:10px 0 0"><div class="hint">Hareket silinmez; etkisini tersine çeviren yeni bir kayıt eklenir.</div><label>Neden<input type="text" id="stornor" placeholder="Örn. yanlış miktar girildi"></label>'+SSDuzeltme.voidHtml([id])+'<button class="btn danger" data-a="storno" data-v="'+esc(id)+'">Ters kayıt oluştur</button></div></details>';
  h+='<div class="btn-row"><button class="btn" data-a="close">Kapat</button></div>';
  openSheet(h);
}
function doStorno(id,reason){
  if(!reason)return toast('Neden yazın.');
  const r=C.makeStorno(D,IDX,id,{reason,sn:SSDuzeltme.readSn()[id]});
  if(r.err)return toast(r.err);
  const e=postMoves([r.move],{silent:true});if(e)return toast(e);
  audit('Hareket iptal edildi (ters kayıt)',r.move.sku,reason);
  closeSheet();changed([todayStr()]);toast('Ters kayıt oluşturuldu');
}

/* ---- Tekil hareket ---- */
function pickResults(q,act){
  q=lc(String(q||'').trim());if(!q)return '';
  const out=[];
  for(const it of IDX.list){if(it.active!==false&&IDX.s[it.sku].indexOf(q)>=0){out.push(it);if(out.length>=6)break}}
  if(!out.length)return '<div class="row-s">Eşleşen ürün yok.</div>';
  return out.map(it=>'<button data-a="'+act+'" data-v="'+esc(it.sku)+'"><b>'+esc(label(it))+'</b>'+(it.serial?' <span class="tag">seri</span>':'')+'<div class="row-s">'+esc(it.sku)+' · stok '+fq(IDX.tot[it.sku]||0)+'</div></button>').join('');
}
/* Tekil hareket: fiş dışındaki stok düzeltmeleri. Satış, mal kabul ve müşteri iadesi fiş ekranlarından yapılır. */
const SINGLE_TYPES={adj:'Sayım',out:'Çıkış',in:'Giriş'};
const singleReasons=t=>REASONS[t].filter(r=>r!==SALE&&r!=='Tedarikçiden mal kabul');
function hintHtml(){
  const it=D.items[tx.sku];if(!it)return 'Önce bir ürün seçin ya da barkodu okutun.';
  const cur=SSSube.here(D,IDX,tx.sku),q=it.serial?tx.sn.length:pnum(tx.qty);
  let s='Şu an stokta: <b class="num">'+fq(cur)+' '+esc(it.unit||'Adet')+'</b>';
  if(!isNaN(q)&&q>=0&&(it.serial||String(tx.qty).trim()!=='')){const after=tx.type==='in'?cur+q:tx.type==='adj'?(it.serial?cur+(tx.adjSign<0?-q:q):q):cur-q;s+=' · işlem sonrası: <b class="num"'+(after<0?' style="color:var(--red)"':'')+'>'+fq(after)+'</b>'}
  return s;
}
function txSnOptions(){
  const it=D.items[tx.sku];if(!it||!it.serial)return [];
  const used=new Set(tx.sn.map(lc));
  const leaving=tx.type==='out'||(tx.type==='adj'&&tx.adjSign<0);
  return leaving?C.serialsInStock(IDX,tx.sku,SSSube.on(D)?WH():undefined).filter(s=>!used.has(lc(s))):[];
}
function singleView(){
  if(!SINGLE_TYPES[tx.type])tx.type='adj';
  const rs=singleReasons(tx.type);
  if(!rs.includes(tx.reason))tx.reason=rs[0];
  const it=D.items[tx.sku];
  let snBlock='';
  if(it&&it.serial){
    const o=txSnOptions();
    snBlock=(tx.type==='adj'?'<div class="chips"><button class="chip" data-a="adjsign" data-v="1" aria-pressed="'+(tx.adjSign>=0)+'">Fazla bulunan seriler</button><button class="chip" data-a="adjsign" data-v="-1" aria-pressed="'+(tx.adjSign<0)+'">Eksik çıkan seriler</button></div>':'')+
      '<div><b style="font-size:14px">Seri numaraları ('+tx.sn.length+')</b><div class="snlist" style="margin-top:6px">'+tx.sn.map((s,j)=>'<span class="snchip">'+esc(s)+'<button data-a="txsndel" data-v="'+j+'" aria-label="Seriyi çıkar">×</button></span>').join('')+'</div>'+
      '<div class="scanrow" style="margin-top:8px"><input type="text" id="txsn" placeholder="Seri no okut / yaz, Enter" aria-label="Seri no" autocomplete="off"><button class="btn" data-a="txsnadd">Ekle</button></div>'+
      (o.length?'<select id="txsnpick" style="margin-top:8px"><option value="">Stoktan seç ('+o.length+')</option>'+o.slice(0,300).map(s=>'<option>'+esc(s)+'</option>').join('')+'</select>':'')+'</div>';
  }
  return '<div class="card form">'+
    '<div class="seg seg3" role="group" aria-label="Hareket türü">'+Object.keys(SINGLE_TYPES).map(k=>'<button data-a="txtype" data-v="'+k+'" aria-pressed="'+(tx.type===k)+'">'+SINGLE_TYPES[k]+'</button>').join('')+'</div>'+
    '<div class="hint">'+(tx.type==='adj'?'Rafta saydığınız gerçek miktarı girin; fark otomatik düzeltme olarak kaydedilir.':tx.type==='out'?'Fire, servise gönderim, numune gibi satış dışı çıkışlar.':'Servisten dönüş gibi alış dışı girişler. Tedarikçiden gelen mal için “Mal kabul” fişini kullanın.')+'</div>'+
    '<div class="scanrow"><input type="text" id="bc" autocomplete="off" placeholder="Barkod okut ya da yaz" aria-label="Barkod, stok kodu veya seri no"><button class="btn" data-a="txscan">Kamera</button></div>'+
    (it?'<div class="pick"><div><b>'+esc(label(it))+'</b><div class="row-s">'+esc(it.sku)+(it.serial?' · seri takipli':'')+'</div></div><button class="btn" data-a="txclear">Değiştir</button></div>':
      '<div><input type="search" id="pk" placeholder="Ürün ara: ad, marka, renk" value="'+esc(tx.pq)+'" aria-label="Ürün ara" autocomplete="off"><div class="res" id="pkres">'+pickResults(tx.pq,'txpick')+'</div></div>')+
    (it&&it.serial?snBlock:'<label>'+(tx.type==='adj'?'Sayılan gerçek miktar':'Miktar')+'<input type="text" inputmode="decimal" data-f="qty" value="'+esc(tx.qty)+'" placeholder="0"></label>')+
    (tx.type==='in'?'<label><span>Birim maliyet (TL, KDV hariç) <span class="opt">boşsa liste alış fiyatı</span></span><input type="text" inputmode="decimal" data-f="uc" value="'+esc(tx.uc)+'"></label>':'')+
    '<div class="hint" id="hint">'+hintHtml()+'</div>'+
    '<label>Neden<select data-f="reason">'+rs.map(r=>'<option'+(tx.reason===r?' selected':'')+'>'+esc(r)+'</option>').join('')+'</select></label>'+
    '<label><span>Not <span class="opt">isteğe bağlı</span></span><input type="text" data-f="note" value="'+esc(tx.note)+'"></label>'+
    (tx.err?'<div class="err" role="alert">'+esc(tx.err)+'</div>':'')+
    '<button class="btn primary block" data-a="txsave">Kaydet</button></div>';
}
function txAddSn(v){
  v=C.normSn(v);if(!v)return;
  if(tx.sn.some(s=>lc(s)===lc(v))){toast('Bu seri zaten listede.');return}
  tx.sn.push(v);tx.err='';render();setTimeout(()=>{const e=$('#txsn');if(e)e.focus()},30);
}
function saveTx(){
  const it=D.items[tx.sku],fail=m=>{tx.err=m;render()};
  if(!it)return fail('Bir ürün seçin ya da barkod okutun.');
  if(!tx.reason)return fail('Nedeni seçin.');
  const m={ty:tx.type,sku:tx.sku,rs:tx.reason};
  if(tx.note.trim())m.nt=tx.note.trim();
  if(it.serial){
    if(!tx.sn.length)return fail('En az bir seri no ekleyin.');
    m.sn=tx.sn.slice();m.q=tx.type==='adj'&&tx.adjSign<0?-tx.sn.length:tx.sn.length;
  }else{
    const q=pnum(tx.qty);
    if(isNaN(q)||q<0||(tx.type!=='adj'&&q===0))return fail(tx.type==='adj'?'Sayılan miktar için 0 veya daha büyük bir sayı girin.':'Miktar için 0’dan büyük bir sayı girin.');
    if(tx.type==='adj'){const d=Math.round((q-SSSube.here(D,IDX,tx.sku))*1e6)/1e6;if(d===0)return fail('Sayılan miktar mevcut stokla aynı; düzeltme gerekmiyor.');m.q=d}else m.q=q;
  }
  if(tx.type==='in'&&String(tx.uc).trim()!==''){const uc=pnum(tx.uc);if(isNaN(uc)||uc<0)return fail('Birim maliyet geçersiz.');m.uc=uc}
  const e=postMoves([m]);if(e)return fail(e);
  const l2=SINGLE_TYPES[tx.type];
  tx.sku='';tx.qty='';tx.note='';tx.err='';tx.pq='';tx.sn=[];tx.uc='';
  render();toast(l2+' kaydedildi');
}
function txView(){
  if(!ready)return '<div class="loading">'+tbI()+'Veriler yükleniyor…</div>';
  const TXA=TXMODES.filter(m=>canTx(m[0]));
  if(!TXA.some(m=>m[0]===ui.txmode))ui.txmode=(TXA[0]||['sale'])[0];
  let h='<div class="chips txtabs">'+TXA.map(m=>'<button class="chip" data-a="txmode" data-v="'+m[0]+'" aria-pressed="'+(ui.txmode===m[0])+'">'+m[1]+'</button>').join('')+'</div>';
  {const c=SSSube.chip();if(c)h+='<div class="chips" style="margin:0 0 12px">'+c+'</div>'}
  if(ui.txmode==='docs')return h+docsView();
  if(ui.txmode==='servis')return h+SSServisUI.view();
  if(ui.txmode==='kasa')return h+SSKasaUI.view();
  if(ui.txmode==='single')h+=singleView();
  else{if(!doc||doc.kind!==ui.txmode)newDoc(ui.txmode);h+=docFormHtml()}
  h+='<h2>Son hareketler</h2>'+(IDX.desc.length?'<div class="list">'+IDX.desc.slice(0,8).map(txRow).join('')+'</div>':'<div class="card empty">Henüz hareket yok. Satış ya da mal kabul kaydettikçe burada listelenir.</div>');
  return h;
}
function partySheet(id,kind){
  const p=id?D.parties[id]:{id:'',kind:kind||'sup',name:'',phone:'',email:'',taxNo:'',note:''};
  const f=(k,l,type,ph,opt)=>'<label><span>'+l+(opt===false?'':' <span class="opt">isteğe bağlı</span>')+'</span><input type="'+(type||'text')+'" id="p-'+k+'" value="'+esc(p[k]==null?'':p[k])+'"'+(ph?' placeholder="'+ph+'"':'')+(type==='text'&&/limit|term/.test(k)?' inputmode="decimal"':'')+'></label>';
  openSheet('<h3>'+(id?'Cari kartını düzenle':'Yeni cari')+'</h3><div class="form" style="padding:14px 0 0">'+
    '<div class="chips"><button class="chip" data-a="pkind" data-v="cus" aria-pressed="'+(p.kind==='cus')+'">Müşteri</button><button class="chip" data-a="pkind" data-v="sup" aria-pressed="'+(p.kind==='sup')+'">Tedarikçi</button></div>'+
    '<input type="hidden" id="p-kind" value="'+esc(p.kind)+'">'+
    '<label>Ad soyad / unvan<input type="text" id="p-name" value="'+esc(p.name)+'"></label>'+
    '<div class="two">'+f('phone','Telefon','tel','05xx xxx xx xx')+f('email','E-posta','email')+'</div>'+
    '<div class="two">'+f('contact','Yetkili kişi')+f('taxOffice','Vergi dairesi')+'</div>'+
    '<div class="two">'+f('taxNo','Vergi no / TC kimlik no')+f('iban','IBAN','text','TR..')+'</div>'+
    '<label><span>Adres <span class="opt">isteğe bağlı</span></span><textarea id="p-address" rows="2">'+esc(p.address||'')+'</textarea></label>'+
    '<fieldset class="stockbox"><legend>Cari hesap</legend><div class="two">'+f('term','Vade (gün)','text','0 = peşin')+f('limit','Risk limiti (₺)','text','sınırsız')+'</div>'+
    '<div class="hint">Vade: açık hesap satış ve mal kabullerin kaç gün sonra ödeneceği; vadesi geçen tutarlar kırmızı görünür. Risk limiti: müşterinin en fazla ne kadar borçlanabileceği; aşılırsa satışta uyarı verilir.</div></fieldset>'+
    f('note','Not')+
    '<div class="err" id="p-err" hidden></div>'+
    '<div class="btn-row"><button class="btn primary" data-a="saveparty" data-v="'+esc(id||'')+'">Cariyi kaydet</button><button class="btn" data-a="'+(id?'cari':'close')+'" data-v="'+esc(id||'')+'">Vazgeç</button></div></div>');
}
/* Carinin belgeleri; müşteride ayrıca elindeki seri numaralı ürünler ve garanti durumu. */
function partyHistoryHtml(id){
  const docs=Object.values(D.docs).filter(d=>d.party===id).sort((a,b)=>b.ts-a.ts);
  let h='<h2>Belgeler ('+docs.length+')</h2>';
  h+=docs.length?'<div class="list">'+docs.slice(0,50).map(d=>{const t=C.docTotals(d);return '<button class="row" data-a="doc" data-v="'+esc(d.id)+'"><div class="row-h"><div class="grow"><div class="row-t">'+esc(d.no)+' <span class="row-s" style="font-weight:400">'+DOC_KINDS[d.kind].l+'</span></div><div class="row-s">'+dtf.format(d.ts)+' · '+fq(t.qty)+' adet'+(d.status==='void'?' · iptal':'')+'</div></div><div class="qty num"><b style="font-size:15px">'+cfx(t.gross,d.cur)+'</b></div></div></button>'}).join('')+'</div>':'<div class="card empty">Henüz belge yok.</div>';
  const owned=[];
  for(const sku in IDX.sn)for(const k in IDX.sn[sku]){const r=IDX.sn[sku][k];const sm=r.sale&&IDX.byId[r.sale.id];if(sm&&sm.pt===id&&!r.inStock)owned.push({sku,r,sm})}
  if(owned.length){
    h+='<h2>Aldığı seri numaralı ürünler ('+owned.length+')</h2><div class="list">'+owned.sort((a,b)=>b.sm.ts-a.sm.ts).map(o=>{const it=D.items[o.sku]||{};let w='';
      if(it.warr){const end=addMonths(o.sm.ts,+it.warr);const left=Math.ceil((end-Date.now())/864e5);w=left>0?'<span class="pill ok">garanti '+left+' gün</span>':'<span class="pill off">garanti bitti</span>'}
      return '<button class="row" data-a="serial" data-v="'+esc(o.sku)+'" data-s="'+esc(o.r.sn)+'"><div class="row-h"><div class="grow"><div class="row-t">'+esc(itemLabel(o.sku))+'</div><div class="row-s">Seri '+esc(o.r.sn)+' · '+dfl.format(o.sm.ts)+'</div></div><div class="qty">'+w+'</div></div></button>'}).join('')+'</div>';
  }
  return h;
}
function saveParty(id){
  const name=gv('#p-name');if(!name){const e=$('#p-err');e.textContent='Ad boş olamaz.';e.hidden=false;return}
  const term=gv('#p-term')===''?0:pnum(gv('#p-term')),limit=gv('#p-limit')===''?0:pnum(gv('#p-limit'));
  if(isNaN(term)||term<0||term!==Math.round(term)){const e=$('#p-err');e.textContent='Vade gün sayısı 0 ya da pozitif tam sayı olmalı.';e.hidden=false;return}
  if(isNaN(limit)||limit<0){const e=$('#p-err');e.textContent='Risk limiti geçersiz.';e.hidden=false;return}
  const p=Object.assign({},id?D.parties[id]:{},{id:id||('P'+uid()),kind:gv('#p-kind')||'sup',name,phone:gv('#p-phone'),email:gv('#p-email'),taxNo:gv('#p-taxNo'),taxOffice:gv('#p-taxOffice'),contact:gv('#p-contact'),iban:gv('#p-iban').replace(/\s+/g,' '),address:gv('#p-address'),term,limit,note:gv('#p-note')});
  if(p.kind==='cus'&&p.phone){const k=phoneKey(p.phone),o=Object.values(D.parties).find(x=>x.id!==p.id&&x.kind==='cus'&&k.length>=10&&phoneKey(x.phone)===k);if(o){const e=$('#p-err');e.textContent='Bu telefon numarası başka bir müşteride kayıtlı: '+o.name+'.';e.hidden=false;return}}
  D.parties[p.id]=p;audit(id?'Cari güncellendi':'Cari eklendi',p.id,name);
  if(doc&&!id&&partyKind(doc.kind)===p.kind)doc.party=p.id;
  const back=doc&&!id&&ui.tab==='tx';changed(null);toast('Cari kaydedildi');if(back)closeSheet();else cariSheet(p.id);
}

/* ================= Cari hesap (iş kuralları js/cari.js) ================= */
const initials=n=>String(n||'?').trim().split(/\s+/).slice(0,2).map(w=>w[0]||'').join('').toLocaleUpperCase('tr-TR')||'?';
const BAL_L={B:'bize borçlu',A:'biz borçluyuz',Z:'hesap kapalı'};
const balSide=b=>b>0.004?'B':b<-0.004?'A':'Z';
const balHtml=b=>{const s=balSide(b);return s==='Z'?'<span class="bal Z">'+cf2.format(0)+'</span>':'<span class="bal '+s+'" title="'+BAL_L[s]+'">'+cf2.format(Math.abs(b))+'<small>'+(s==='B'?'bize borçlu':'biz borçluyuz')+'</small></span>'};
const kindL=k=>k==='sup'?'Tedarikçi':'Müşteri';
const tsFromDate=s=>s&&s!==todayStr()?dayBounds(s)[0]+12*36e5:Date.now();
const QA_I={tah:'hand-coins',ode:'money',bdek:'plus-circle',adek:'minus-circle',acl:'flag',sale:'shopping-cart-simple',pdf:'file-pdf',xls:'file-xls',msg:'chat-text',mut:'check-circle',edit:'pencil-simple'};
const QA_SUB={tah:'tahsilat',ode:'ödeme',bdek:'borç dekontu',adek:'alacak dekontu'};
const qa=(a,v,k,t,extra)=>'<button class="btn'+(QA_SUB[k]?' qa2':'')+'" data-a="'+a+'" data-v="'+esc(v)+'"'+(extra||'')+'>'+phI(QA_I[k])+'<span>'+t+(QA_SUB[k]?'<small>'+QA_SUB[k]+'</small>':'')+'</span></button>';

function cariRows(){
  const now=Date.now(),bs=K.balances(D),sub=K.byParty(D),q=lc(ui.cq.trim());
  let rows=Object.values(D.parties).map(p=>{const b=bs[p.id]||{bal:0,last:0,n:0};return {p,b,od:b.bal>0.004?K.openItems(sub(p.id),p.id,now).overdue:0}});
  const f=ui.cflt;
  rows=rows.filter(r=>(f==='all'||(f==='cus'&&r.p.kind==='cus')||(f==='sup'&&r.p.kind==='sup')||(f==='B'&&r.b.bal>0.004)||(f==='A'&&r.b.bal<-0.004)||(f==='od'&&r.od>0))&&
    (!q||lc(r.p.name+' '+(r.p.phone||'')+' '+phoneKey(r.p.phone)+' '+(r.p.taxNo||'')+' '+(r.p.contact||'')).indexOf(q)>=0));
  const s=ui.csort;
  rows.sort(s==='name'?(a,b)=>a.p.name.localeCompare(b.p.name,'tr'):s==='last'?(a,b)=>b.b.last-a.b.last:(a,b)=>Math.abs(b.b.bal)-Math.abs(a.b.bal)||a.p.name.localeCompare(b.p.name,'tr'));
  return rows;
}
function cariListHtml(){
  const rows=cariRows(),shown=rows.slice(0,ui.clim);
  if(!rows.length)return '<div class="card empty">'+(Object.keys(D.parties).length?'Filtreye uyan cari yok.':'Henüz cari yok. Müşteri ya da tedarikçi ekleyin; satışta telefonu girilen müşteriler de burada listelenir.')+'</div>';
  return '<div class="list">'+shown.map(r=>'<button class="row" data-a="cari" data-v="'+esc(r.p.id)+'"><div class="row-h"><span class="cav'+(r.p.kind==='sup'?' sup':'')+'" aria-hidden="true">'+esc(initials(r.p.name))+'</span><div class="grow"><div class="row-t">'+esc(r.p.name)+'</div>'+
    '<div class="row-s">'+kindL(r.p.kind)+(r.p.phone?' · '+esc(r.p.phone):'')+(r.b.last?' · son işlem '+dfl.format(r.b.last):'')+'</div>'+
    (r.od>0?'<div class="row-s overdue">Vadesi geçen '+cf2.format(r.od)+'</div>':'')+'</div><div class="qty">'+balHtml(r.b.bal)+(balSide(r.b.bal)==='Z'?'<div class="row-s">'+BAL_L.Z+'</div>':'')+'</div></div></button>').join('')+'</div>'+
    (shown.length<rows.length?'<button class="btn block more" data-a="cmore">Daha fazla göster ('+fq(rows.length-shown.length)+')</button>':'');
}
function cariView(){
  if(!ready)return '<div class="loading">'+tbI()+'Veriler yükleniyor…</div>';
  const now=Date.now(),cs=K.summary(D,now),bs=K.balances(D);
  const t0=new Date();t0.setHours(0,0,0,0);const mo=new Date(t0.getFullYear(),t0.getMonth(),1).getTime();
  let h='<div class="tiles">'+
    '<div class="card tile"><div class="l">Toplam alacağımız</div><div class="v num">'+cf0.format(cs.recv)+'</div><div class="d">'+cs.nRecv+' cari bize borçlu</div></div>'+
    '<div class="card tile"><div class="l">Toplam borcumuz</div><div class="v num">'+cf0.format(cs.pay)+'</div><div class="d">'+cs.nPay+' cariye borçluyuz</div></div>'+
    '<div class="card tile"><div class="l">Net durum</div><div class="v num"'+(cs.net<0?' style="color:var(--red)"':'')+'>'+cf0.format(cs.net)+'</div><div class="d">alacak − borç</div></div>'+
    '<div class="card tile"><div class="l">Vadesi geçen alacak</div><div class="v num"'+(cs.overdue>0?' style="color:var(--red)"':'')+'>'+cf0.format(cs.overdue)+'</div><div class="d">'+(cs.nOver?cs.nOver+' cari gecikmede':'gecikme yok')+'</div></div></div>';
  h+='<div class="qa">'+qa('slip','tah','tah','Para aldım')+qa('slip','ode','ode','Para ödedim')+qa('slip','bdek','bdek','Onun borcunu artır')+qa('slip','adek','adek','Bizim borcumuzu artır')+
    '<button class="btn" data-a="newparty" data-v="cus">+ Müşteri</button><button class="btn" data-a="newparty" data-v="sup">+ Tedarikçi</button></div>';
  const top=Object.values(D.parties).map(p=>({p,b:(bs[p.id]||{bal:0}).bal})).filter(x=>Math.abs(x.b)>0.004).sort((a,b)=>Math.abs(b.b)-Math.abs(a.b)).slice(0,8);
  h+='<div class="dash" style="margin-top:14px">';
  h+='<div class="card panel s7"><div class="panel-h"><h4>En yüksek bakiyeler</h4><small>ilk '+top.length+' cari</small></div>'+(top.length?CH.diverge(top.map(x=>({label:x.p.name,value:x.b,text:cf0.format(Math.abs(x.b)),act:'cari',v:x.p.id})),{pos:'Bize borçlu (alacak)',neg:'Bizim borcumuz'}):'<div class="row-s">Açık bakiye yok.</div>')+'</div>';
  const ramp=['var(--a1)','var(--a2)','var(--a3)','var(--a4)'];
  h+='<div class="card panel s5"><div class="panel-h"><h4>Alacak yaşı</h4><small>satış tarihinden bu yana</small></div>'+CH.stack(cs.buckets.map((b,i)=>({label:b.l,value:b.v,color:ramp[i]})),{fmt:v=>cf0.format(v)})+
    '<p class="row-s" style="margin:12px 0 0">Tahsilatlar en eski satıştan başlayarak düşülür. Vade, cari kartındaki vade gününe göre hesaplanır.</p></div>';
  h+=SSCek.card();
  const cf=K.cashFlow(D,ui.cmonths,now);
  h+='<div class="card panel s12"><div class="panel-h"><h4>Tahsilat ve ödemeler</h4><select id="cmonths" aria-label="Dönem" style="width:auto;min-height:32px">'+[6,12,24].map(m=>'<option value="'+m+'"'+(ui.cmonths===m?' selected':'')+'>Son '+m+' ay</option>').join('')+'</select></div>'+
    CH.columns({data:cf.map(r=>({x:r.ym.slice(5)+'.'+r.ym.slice(2,4),t:ymLabel(r.ym),v:{in:r.in,out:r.out}})),series:[{key:'in',label:'Tahsilat (giren)',color:'var(--c1)'},{key:'out',label:'Ödeme (çıkan)',color:'var(--c2)'}],fmt:v=>cf0.format(v),h:200,label:'Aylık tahsilat ve ödemeler'})+'</div>';
  const bmT=K.byMethod(D,t0.getTime(),now),bmM=K.byMethod(D,mo,now),ms=[...new Set(Object.keys(bmM).concat(Object.keys(bmT)))];
  h+='<div class="card panel s12"><div class="panel-h"><h4>Kasa özeti</h4><small>ödeme şekline göre · bugün / bu ay</small></div>'+(ms.length?'<div class="method-grid">'+ms.map(m=>{const a=bmT[m]||{in:0,out:0},b=bmM[m]||{in:0,out:0};
      return '<div class="card"><div class="l">'+esc(K.METHODS[m]||K.PAY_L[m]||m)+'</div><div class="v"><span>Bugün</span><span>'+cf0.format(a.in-a.out)+'</span></div><div class="v" style="font-weight:500"><span class="row-s">Bu ay +'+cf0.format(b.in)+' / −'+cf0.format(b.out)+'</span></div></div>'}).join('')+'</div>':'<div class="row-s">Bu ay tahsilat ya da ödeme yok.</div>')+'</div>';
  h+='</div>';
  h+='<h2>Cariler</h2><div class="tools"><input type="search" id="cq" placeholder="Ad, telefon, vergi no ara" value="'+esc(ui.cq)+'" aria-label="Cari ara">'+
    '<select id="csort" aria-label="Sırala"><option value="bal"'+(ui.csort==='bal'?' selected':'')+'>Bakiyeye göre</option><option value="name"'+(ui.csort==='name'?' selected':'')+'>Ada göre</option><option value="last"'+(ui.csort==='last'?' selected':'')+'>Son işleme göre</option></select>'+
    '<div class="chips">'+[['all','Tümü'],['cus','Müşteriler'],['sup','Tedarikçiler'],['B','Bize borçlu olanlar'],['A','Borçlu olduğumuzlar'],['od','Vadesi geçen']].map(x=>'<button class="chip" data-a="cflt" data-v="'+x[0]+'" aria-pressed="'+(ui.cflt===x[0])+'">'+x[1]+'</button>').join('')+'</div></div>'+
    '<div id="clist">'+cariListHtml()+'</div>';
  h+=note('Peşin satış ve peşin mal kabul bakiyeyi değiştirmez. Veresiye satış müşterinin size borcunu, açık hesap mal kabul sizin tedarikçiye borcunuzu artırır. Dökümlerde <b>B</b> “cari bize borçlu”, <b>A</b> “biz cariye borçluyuz” demektir.');
  h+='<div class="btn-row"><button class="btn" data-a="cbalx">Bakiye listesi (Excel)</button><button class="btn" data-a="cbalp">Bakiye listesi (PDF)</button></div>';
  return h;
}

function stmtRange(){const f=ui.cst.from?dayBounds(ui.cst.from)[0]:null,t=ui.cst.to?dayBounds(ui.cst.to)[1]:null;return [f,t]}
function cariSheet(pid){
  const p=D.parties[pid];if(!p)return;
  if(ui.cst.pid!==pid)ui.cst={pid,from:'',to:''};
  const now=Date.now(),b=K.balances(D)[pid]||{borc:0,alacak:0,bal:0},oi=K.openItems(D,pid,now),[f,t]=stmtRange(),st=K.statement(D,pid,f,t),side=balSide(b.bal);
  const hasAcl=(D.cari||[]).some(s=>s.party===pid&&s.kind==='acl'&&s.status!=='void');
  let h='<div class="cari-top"><span class="cav'+(p.kind==='sup'?' sup':'')+'" style="width:52px;height:52px;font-size:17px" aria-hidden="true">'+esc(initials(p.name))+'</span><div class="grow"><h3>'+esc(p.name)+'</h3><div class="row-s">'+kindL(p.kind)+(p.phone?' · '+esc(p.phone):'')+(p.taxNo?' · VKN/TC '+esc(p.taxNo):'')+(p.term?' · vade '+esc(p.term)+' gün':'')+'</div></div>'+qa('partyedit',pid,'edit','Düzenle')+'</div>';
  h+='<div class="cari-bal"><div class="card"><div class="l">Bakiye'+(side==='Z'?' · '+BAL_L.Z:'')+'</div><div class="v">'+balHtml(b.bal)+'</div></div><div class="card"><div class="l">Toplam borç</div><div class="v num">'+cf2.format(b.borc)+'</div></div><div class="card"><div class="l">Toplam alacak</div><div class="v num">'+cf2.format(b.alacak)+'</div></div></div>';
  const info=[];
  if(oi.overdue>0)info.push('<span class="overdue">Vadesi geçen: '+cf2.format(oi.overdue)+'</span>');
  if(oi.nextDue)info.push('Sonraki vade: <b>'+dfl.format(oi.nextDue)+'</b>');
  if(oi.oldest)info.push('En eski açık kalem: '+dfl.format(oi.oldest));
  if(info.length)h+='<div class="row-s" style="margin-top:6px">'+info.join(' · ')+'</div>';
  const lim=K.limitCheck(D,pid,0);
  if(lim)h+='<div class="limitbox"><div class="row-s"><span>Risk limiti kullanımı</span><b>'+cf0.format(Math.max(0,lim.after))+' / '+cf0.format(lim.limit)+'</b></div>'+CH.meter(lim.use,'Risk limiti kullanımı')+'</div>';
  h+='<div class="qa">'+qa('slip','tah','tah','Para aldım',' data-p="'+esc(pid)+'"')+qa('slip','ode','ode','Para ödedim',' data-p="'+esc(pid)+'"')+qa('slip','bdek','bdek','Onun borcunu artır',' data-p="'+esc(pid)+'"')+qa('slip','adek','adek','Bizim borcumuzu artır',' data-p="'+esc(pid)+'"')+
    (hasAcl?'':qa('slip','acl','acl','Açılış bakiyesi',' data-p="'+esc(pid)+'"'))+(p.kind==='cus'?qa('cariSale',pid,'sale','Satış yap'):qa('cariRcpt',pid,'sale','Mal kabul'))+
    qa('cstmtpdf',pid,'pdf','Ekstre PDF')+qa('cstmtx',pid,'xls','Ekstre Excel')+qa('cmutabakat',pid,'mut','Mutabakat')+qa('cremind',pid,'msg','Hatırlatma')+'</div>';
  if(st.rows.length>1){
    const pts=st.rows.slice(-60).map(r=>({x:new Date(r.ts).toLocaleDateString('tr-TR',{day:'2-digit',month:'2-digit'}),t:dfl.format(r.ts)+' · '+r.no,v:{b:r.bal}}));
    h+='<h2>Bakiye seyri</h2><div class="card panel">'+CH.area({data:pts,series:[{key:'b',label:'Bakiye',color:'var(--c1)'}],fmt:v=>cf2.format(Math.abs(v))+' '+(balSide(v)==='Z'?'':balSide(v)),h:170,label:'Bakiye seyri'})+'<p class="row-s" style="margin:6px 0 0">Sıfırın üstü: cari bize borçlu · altı: biz cariye borçluyuz.</p></div>';
  }
  h+='<h2>Ekstre</h2><div class="card pad"><div class="two"><label>Başlangıç<input type="date" id="cs-from" value="'+esc(ui.cst.from)+'"></label><label>Bitiş<input type="date" id="cs-to" value="'+esc(ui.cst.to)+'"></label></div>'+
    '<div class="card scroll" style="margin-top:10px;box-shadow:none"><table class="tbl stmt"><thead><tr><th>Tarih</th><th>Belge</th><th>Açıklama</th><th class="r">Borç</th><th class="r">Alacak</th><th class="r">Bakiye</th></tr></thead><tbody>'+
    (f!=null?'<tr class="open"><td colspan="5">Devreden bakiye</td><td class="r num">'+balHtml(st.open)+'</td></tr>':'')+
    (st.rows.length?st.rows.map(r=>'<tr><td class="num">'+new Date(r.ts).toLocaleDateString('tr-TR')+'</td><td><button class="linkbtn" data-a="'+(r.src==='doc'?'doc':'slipview')+'" data-v="'+esc(r.ref)+'">'+esc(r.no)+'</button></td><td>'+esc(r.l)+(r.due&&r.b&&r.due>r.ts+864e5?'<div class="row-s">vade '+dfl.format(r.due)+'</div>':'')+'</td><td class="r num b">'+(r.b?cf2.format(r.b):'')+'</td><td class="r num a">'+(r.a?cf2.format(r.a):'')+'</td><td class="r num">'+balHtml(r.bal)+'</td></tr>').join(''):'<tr><td colspan="6" class="row-s">Bu aralıkta hareket yok.</td></tr>')+
    '</tbody><tfoot><tr><th colspan="3">Toplam</th><th class="r num">'+cf2.format(st.borc)+'</th><th class="r num">'+cf2.format(st.alacak)+'</th><th class="r num">'+balHtml(st.close)+'</th></tr></tfoot></table></div></div>';
  if(oi.items.length)h+='<h2>Açık kalemler ('+oi.items.length+')</h2><div class="card scroll"><table class="tbl"><thead><tr><th>Belge</th><th>Tarih</th><th>Vade</th><th class="r">Kalan</th><th class="r">Gecikme</th></tr></thead><tbody>'+
    oi.items.map(x=>'<tr><td>'+esc(x.no)+'<div class="row-s">'+esc(x.l)+'</div></td><td class="num">'+new Date(x.ts).toLocaleDateString('tr-TR')+'</td><td class="num">'+new Date(x.due).toLocaleDateString('tr-TR')+'</td><td class="r num">'+cf2.format(x.rest)+'</td><td class="r num'+(x.late?' overdue':'')+'">'+(x.late?x.late+' gün':'—')+'</td></tr>').join('')+'</tbody></table></div>';
  const slips=(D.cari||[]).filter(s=>s.party===pid&&s.status==='void');
  if(slips.length)h+='<details class="card pad" style="margin-top:12px"><summary>İptal edilen cari fişleri ('+slips.length+')</summary><div class="list" style="margin-top:10px">'+slips.map(s=>'<button class="row" data-a="slipview" data-v="'+esc(s.id)+'"><div class="row-h"><div class="grow"><div class="row-t">'+esc(s.no)+' · '+K.KINDS[s.kind].l+'</div><div class="row-s">'+esc(s.voidReason||'')+'</div></div><div class="qty num">'+cf2.format(s.amt)+'</div></div></button>').join('')+'</div></details>';
  h+=SSFiyat.block(pid)+partyHistoryHtml(pid);
  h+='<div class="btn-row"><button class="btn" data-a="close">Kapat</button></div>';
  openSheet(h);
}

/* Tahsilat / ödeme / dekont / açılış bakiyesi formu */
function slipSheet(kind,pid){
  if(!can(kind==='tah'?'cari.tahsilat':'cari')){toast(noPerm());return}
  const Kd=K.KINDS[kind];if(!Kd)return;
  const ps=Object.values(D.parties).sort((a,b)=>a.name.localeCompare(b.name,'tr'));
  if(!ps.length){toast('Önce bir cari ekleyin.');partySheet(null,kind==='ode'?'sup':'cus');return}
  const pay=kind==='tah'||kind==='ode';
  const H={tah:'<b>Para aldım:</b> müşteriden (ya da tedarikçiden) gelen para. Onun bize borcu azalır.',ode:'<b>Para ödedim:</b> tedarikçiye ya da borç aldığımız kişiye ödeme. Bizim borcumuz azalır.',bdek:'<b>Onun borcunu artır:</b> kargo, vade farkı, belge dışı masraf vb. Karşı taraf bize daha çok borçlu olur.',adek:'<b>Bizim borcumuzu artır:</b> indirim, fiyat farkı, sonradan gelen fatura vb. Biz karşı tarafa daha çok borçlu oluruz.',acl:'<b>Eski borç / alacak:</b> programı kullanmaya başlamadan önceki tutar. Bir kez girilir.'}[kind];
  let h='<h3>'+Kd.l+' · <span class="num">'+K.peekNo(D,kind)+'</span></h3><div class="hint" style="margin-top:6px">'+H+'</div><div class="form" style="padding:12px 0 0">';
  h+='<label>Cari<select id="s-party">'+(pid?'':'<option value="">Cari seçin</option>')+ps.map(p=>'<option value="'+esc(p.id)+'"'+(p.id===pid?' selected':'')+'>'+esc(p.name)+' · '+kindL(p.kind)+'</option>').join('')+'</select></label>';
  h+='<div class="hint" id="s-bal" style="margin-top:-4px"></div>';
  if(kind==='acl')h+='<input type="hidden" id="s-side" value="B"><div class="seg seg2" role="group" aria-label="Yön"><button type="button" data-a="sside" data-v="B" aria-pressed="true">Cari bize borçlu<small>onlar bize ödeyecek</small></button><button type="button" data-a="sside" data-v="A" aria-pressed="false">Biz cariye borçluyuz<small>biz onlara ödeyeceğiz</small></button></div>';
  h+='<div class="two"><label>Tutar<input type="text" inputmode="decimal" id="s-amt" autocomplete="off" placeholder="0,00"></label><label>Para birimi<select id="s-cur">'+CURS.map(c=>'<option>'+c+'</option>').join('')+'</select></label></div>';
  h+='<div class="hint" id="s-fx" hidden></div>';
  if(pay)h+='<input type="hidden" id="s-method" value="nakit"><div><span class="row-s">Ödeme şekli</span><div class="paysel" style="margin-top:6px;grid-template-columns:repeat(3,minmax(0,1fr))">'+Object.keys(K.METHODS).map(m=>'<button type="button" data-a="smethod" data-v="'+m+'" aria-pressed="'+(m==='nakit')+'">'+K.METHODS[m]+'</button>').join('')+'</div></div>';
  h+='<div class="two"><label>Tarih<input type="date" id="s-date" value="'+todayStr()+'" max="'+todayStr()+'"'+(minDate()?' min="'+minDate()+'"':'')+'></label><label><span>Vade tarihi <span class="opt" id="s-duenote">'+(pay?'çek / senette zorunlu':'isteğe bağlı')+'</span></span><input type="date" id="s-due"></label></div>';
  h+='<div class="two"><label><span>Belge no <span class="opt">çek, senet, dekont</span></span><input type="text" id="s-docno" autocomplete="off"></label><label><span>Açıklama <span class="opt">isteğe bağlı</span></span><input type="text" id="s-note" autocomplete="off"></label></div>';
  h+='<div class="hint" id="s-after"></div><div class="err" id="s-err" hidden></div>';
  h+='<div class="btn-row"><button class="btn primary" data-a="slipsave" data-v="'+kind+'">'+Kd.l+' kaydet</button><button class="btn" data-a="'+(pid?'cari':'close')+'" data-v="'+esc(pid||'')+'">Vazgeç</button></div></div>';
  openSheet(h);if(kind==='acl'&&pid&&D.parties[pid]&&D.parties[pid].kind==='sup'){const b=document.querySelector('[data-a="sside"][data-v="A"]');if(b)b.click()}syncSlip();setTimeout(()=>{const a=$('#s-amt');if(a)a.focus()},60);
}
function slipKindOpen(){const b=$('[data-a="slipsave"]');return b?b.dataset.v:''}
function syncSlip(){
  const kind=slipKindOpen();if(!kind)return;
  const pid=gv('#s-party'),cur=gv('#s-cur')||'TRY',amt=pnum(gv('#s-amt')),fx=cur==='TRY'?1:C.rate(D,cur);
  const bal=pid?(K.balances(D)[pid]||{bal:0}).bal:0;
  const sb=$('#s-bal');if(sb)sb.innerHTML=pid?'Güncel bakiye: '+balHtml(bal)+(balSide(bal)==='Z'?' '+BAL_L.Z:''):'';
  const x=$('#s-fx');if(x){x.hidden=cur==='TRY';x.innerHTML=cur==='TRY'?'':(fx?'Kur: <b>'+fq(fx)+' ₺</b> — kayıt anındaki kur fişe sabitlenir.':'<span style="color:var(--red)">'+cur+' kuru yok; Ayarlar → Döviz kurları.</span>')}
  const side=K.KINDS[kind].side||gv('#s-side')||'B',tl=(amt>0&&fx)?r2(amt*fx):0;
  const after=r2(bal+(side==='B'?tl:-tl));
  const pk=pid&&D.parties[pid]&&D.parties[pid].kind,warn=pk==='sup'&&side==='B'&&(kind==='acl'||kind==='bdek')?'<div style="color:var(--amber);margin-top:4px"><b>Dikkat:</b> bu kayıt tedarikçiyi <b>size borçlu</b> yapar. Tedarikçiye <b>sizin borcunuzu</b> giriyorsanız '+(kind==='acl'?'“Biz cariye borçluyuz”u seçin.':'“Alacak dekontu” kullanın.')+'</div>':'';
  const a=$('#s-after');if(a)a.innerHTML=(pid&&tl?'Kayıttan sonra bakiye: '+balHtml(after)+(balSide(after)==='Z'?' '+BAL_L.Z:'')+(cur!=='TRY'?' · '+cf2.format(tl):''):'')+warn;
}
function saveSlip(kind){
  const err=m=>{const e=$('#s-err');if(e){e.textContent=m;e.hidden=false}};
  const pid=gv('#s-party'),cur=gv('#s-cur')||'TRY',amt=pnum(gv('#s-amt'));
  const ds=gv('#s-date');if(ds&&ds>todayStr())return err('İleri tarihli kayıt girilemez.');
  const due=gv('#s-due');
  const dcur=kind==='ode'&&pid?K.debtCur(D,pid):null;
  const r=K.makeSlip(D,{kind,party:pid,amt,cur,fx:cur==='TRY'?1:C.rate(D,cur),dcur,dfx:dcur?C.rate(D,dcur):undefined,method:gv('#s-method')||undefined,side:gv('#s-side')||undefined,ts:tsFromDate(ds),due:due?dayBounds(due)[0]+12*36e5:undefined,docNo:gv('#s-docno'),note:gv('#s-note')});
  if(r.err)return err(r.err);
  const s=r.slip;s.no=K.takeNo(D,kind);
  D.cari.push(s);if(kind==='ode')K.fxClose(D,pid,c=>C.rate(D,c),s.ts,s.id);
  const plId=gv('#s-plan'),pl=plId&&(D.plan||[]).find(x=>x.id===plId);if(pl&&kind==='ode'&&s.party===pl.party){
    if(s.amt<pl.amt-0.005){D.plan.push(Object.assign({},pl,{id:uid(),amt:r2(pl.amt-s.amt),note:(pl.note?pl.note+' · ':'')+'kalan'}));pl.amt=s.amt}
    pl.slip=s.id}
  audit(K.KINDS[kind].l+' kaydedildi',s.no,partyName(pid)+' · '+cf2.format(s.amt)+(s.method?' · '+K.METHODS[s.method]:''));
  duyu(kind==='ode'||kind==='tah'?'odeme':'onay');
  changed(null);slipView(s.id);toastAct(s.no+' kaydedildi','Geri al',()=>{undoVoid(s.id,'Kaydedildikten hemen sonra geri alındı');closeSheet();toast(s.no+' geri alındı (iptal edildi)')});
}
function slipView(id){
  const s=(D.cari||[]).find(x=>x.id===id);if(!s)return;
  const Kd=K.KINDS[s.kind],side=Kd.side||s.side;
  let h='<div class="row-h"><div class="grow"><h3>'+esc(s.no)+'</h3><div class="row-s">'+Kd.l+' · '+dtl.format(s.ts)+'</div></div><span class="pill '+(s.status==='void'?'off':'ok')+'">'+(s.status==='void'?'İptal':'Kayıtlı')+'</span></div>';
  h+='<dl class="card kv" style="margin-top:12px"><dt>Cari</dt><dd><button class="linkbtn" data-a="cari" data-v="'+esc(s.party)+'">'+esc(partyName(s.party))+'</button></dd><dt>Tutar</dt><dd class="num"><b>'+cf2.format(s.amt)+'</b>'+(s.cur&&s.cur!=='TRY'?' · '+cfx(s.camt,s.cur)+' (kur '+fq(s.fx)+')':'')+'</dd>'+
    '<dt>Cari hesaba etkisi</dt><dd>'+(side==='B'?'Borç (cari borçlanır)':'Alacak (cari alacaklanır)')+'</dd>'+(s.method?'<dt>Ödeme şekli</dt><dd>'+esc(K.METHODS[s.method]||s.method)+'</dd>':'')+(s.due&&s.due!==s.ts?'<dt>Vade</dt><dd>'+dfl.format(s.due)+'</dd>':'')+
    (s.docNo?'<dt>Belge no</dt><dd>'+esc(s.docNo)+'</dd>':'')+(s.note?'<dt>Açıklama</dt><dd>'+esc(s.note)+'</dd>':'')+(s.voidReason?'<dt>İptal nedeni</dt><dd>'+esc(s.voidReason)+'</dd>':'')+'</dl>';
  h+='<div class="btn-row"><button class="btn" data-a="slippdf" data-v="'+esc(id)+'">'+(s.kind==='tah'?'Tahsilat makbuzu (PDF)':'Fiş PDF')+'</button><button class="btn" data-a="cari" data-v="'+esc(s.party)+'">Cari kartına dön</button></div>';
  if(SSCek.find(D,id))h+='<button class="btn block" style="margin-top:10px" data-a="cekac" data-v="'+esc(id)+'">Çek / senet durumu</button>';
  if(s.status==='void')h+='<div class="card pad" style="margin-top:14px"><div class="row-s">Bu fiş iptal edilmiş; bakiyeye etkisi yok. Yanlışlıkla iptal edildiyse geri alabilirsiniz.</div><div class="btn-row"><button class="btn primary" data-a="slipunvoid" data-v="'+esc(id)+'">İptali geri al</button></div></div>';
  if(s.status!=='void')h+='<details class="card pad" style="margin-top:14px"><summary>Fişi iptal et</summary><div class="form" style="padding:10px 0 0"><div class="hint">İptal edilen fiş silinmez; ekstreden ve bakiyeden çıkar, denetim kaydında kalır.</div><label>İptal nedeni<input type="text" id="slipvr" placeholder="Örn. yanlış tutar"></label><button class="btn danger" data-a="slipvoid" data-v="'+esc(id)+'">Fişi iptal et</button></div></details>';
  h+='<div class="btn-row"><button class="btn" data-a="close">Kapat</button></div>';
  openSheet(h);
}

/* Basit A4 dikey metin PDF'i (makbuz, mutabakat mektubu). lines: [{t, b(kalın), s(punto), gap}] */
function pdfLetter(lines){
  const Y=SSPdfYazi,W=595.28,H=841.89,M=56,IW=W-2*M,store=[];let y=H-M,c='';
  const T=Y.text,need=h=>{if(y-h<M-8){store.push(c);c='';y=H-M}};
  for(const l of lines){
    if(l.hr){need(14);c+='0.8 G 0.6 w '+M+' '+y.toFixed(1)+' m '+(W-M)+' '+y.toFixed(1)+' l S 0 G\n';y-=14;continue}
    const fs=l.s||10.5,B=l.b?'F2':'F1';y-=(l.gap||0);
    if(l.r){const lw=l.t?Y.w(l.t,fs,l.b)+14:0;Y.wrap(l.r,Math.max(IW*.4,IW-lw),fs,1).forEach((s,i)=>{need(fs);if(!i)c+=T(M,y,fs,B,l.t||'');c+=T(W-M-Y.w(s,fs,1),y,fs,'F2',s);y-=fs*1.5});continue}
    for(const s of Y.wrap(l.t,IW,fs,l.b)){need(fs);c+=T(M,y,fs,B,s);y-=fs*1.45}
  }
  store.push(c);const ft=(D.cfg.company||'StokShizu')+' - '+new Date().toLocaleString('tr-TR'),n=store.length;
  return Y.file(store.map((x,i)=>x+T(M,28,7,'F1',ft+(n>1?' - Sayfa '+(i+1)+'/'+n:''))),W,H);
}
const pdfSafe=s=>String(s).replace(/ | /g,' ');
function slipPdf(id){
  const s=(D.cari||[]).find(x=>x.id===id);if(!s)return;
  const p=D.parties[s.party]||{},Kd=K.KINDS[s.kind];
  const L=[{t:D.cfg.company||'StokShizu',b:1,s:16},{t:(s.kind==='tah'?'TAHSİLAT MAKBUZU':Kd.l.toLocaleUpperCase('tr-TR'))+(s.status==='void'?' - İPTAL EDİLDİ':''),b:1,s:12,gap:4},{hr:1},
    {t:'Fiş no',r:s.no},{t:'Tarih',r:new Date(s.ts).toLocaleString('tr-TR')},{t:'Cari',r:p.name||''}];
  if(p.taxNo)L.push({t:'Vergi / TC no',r:p.taxNo});
  if(s.method)L.push({t:'Ödeme şekli',r:K.METHODS[s.method]||s.method});
  if(s.docNo)L.push({t:'Belge no',r:s.docNo});
  if(s.due&&s.due!==s.ts)L.push({t:'Vade',r:new Date(s.due).toLocaleDateString('tr-TR')});
  if(s.cur&&s.cur!=='TRY')L.push({t:'Döviz tutarı',r:pdfSafe(cfx(s.camt,s.cur))+' (kur '+fq(s.fx)+')'});
  L.push({hr:1},{t:'Tutar',r:pdfSafe(cf2.format(s.amt)),b:1,s:13});
  if(s.note)L.push({t:'Açıklama: '+s.note,gap:6});
  if(s.kind==='tah')L.push({t:'Yukarıda yazılı tutar '+(p.name||'')+' tarafından '+(K.METHODS[s.method]||'').toLocaleLowerCase('tr-TR')+' olarak tahsil edilmiştir.',gap:10},{t:'Teslim eden',gap:40,r:'Teslim alan'},{t:'..............................',r:'..............................'});
  saveBlob(s.no+'.pdf',new Blob([pdfLetter(L)],{type:'application/pdf'}));
}
function stmtTable(pid){
  const p=D.parties[pid],[f,t]=stmtRange(),st=K.statement(D,pid,f,t);
  const rows=[];if(f!=null)rows.push(['','','Devreden bakiye','','',pdfSafe(cf2.format(Math.abs(st.open)))+' '+balSide(st.open)]);
  st.rows.forEach(r=>rows.push([new Date(r.ts).toLocaleDateString('tr-TR'),r.no,r.l,r.b?pdfSafe(cf2.format(r.b)):'',r.a?pdfSafe(cf2.format(r.a)):'',pdfSafe(cf2.format(Math.abs(r.bal)))+' '+balSide(r.bal)]));
  const range=(ui.cst.from?fmtDateTr(ui.cst.from):'başlangıç')+' - '+(ui.cst.to?fmtDateTr(ui.cst.to):fmtDateTr(todayStr()));
  return {p,st,range,head:['Tarih','Belge','Açıklama','Borç','Alacak','Bakiye'],rows,w:[70,90,300,90,90,110]};
}
function stmtPdf(pid){
  const x=stmtTable(pid);if(!x.p)return;
  const foot=['Toplam borç: '+pdfSafe(cf2.format(x.st.borc)),'Toplam alacak: '+pdfSafe(cf2.format(x.st.alacak)),'Bakiye: '+pdfSafe(cf2.format(Math.abs(x.st.close)))+' ('+BAL_L[balSide(x.st.close)]+')'];
  saveBlob('ekstre-'+norm(x.p.name).slice(0,24)+'-'+stampName()+'.pdf',new Blob([pdfBytes((D.cfg.company?D.cfg.company+' - ':'')+'Cari hesap ekstresi - '+x.p.name,x.range+(x.p.phone?' - '+x.p.phone:'')+(x.p.taxNo?' - VKN/TC '+x.p.taxNo:''),x.head,x.rows,x.w,i=>i>=3,foot)],{type:'application/pdf'}));
}
function stmtXlsx(pid){
  const x=stmtTable(pid);if(!x.p)return;
  const rows=[[x.p.name+' — cari hesap ekstresi ('+x.range+')'],[],x.head].concat(x.rows).concat([[],['','','Toplam',x.st.borc,x.st.alacak,x.st.close]]);
  saveBlob('ekstre-'+norm(x.p.name).slice(0,24)+'-'+stampName()+'.xlsx',new Blob([SSExcel.write(rows,'Ekstre',x.w.map(v=>Math.max(10,Math.round(v/5))))],{type:XLSX_MIME}));
}
function mutabakatPdf(pid){
  const p=D.parties[pid];if(!p)return;
  const b=(K.balances(D)[pid]||{bal:0}).bal,s=balSide(b),d=new Date().toLocaleDateString('tr-TR');
  const L=[{t:D.cfg.company||'StokShizu',b:1,s:16},{t:'CARİ HESAP MUTABAKAT MEKTUBU',b:1,s:12,gap:4},{hr:1},
    {t:'Sayın '+p.name+(p.contact?' ('+p.contact+')':''),b:1,gap:6},
    {t:'Kayıtlarımıza göre '+d+' tarihi itibarıyla cari hesabınızın bakiyesi aşağıdadır. Kayıtlarınızla uyuşuyorsa bu mektubu imzalayıp bize iletmenizi, uyuşmuyorsa hesap ekstrenizi göndermenizi rica ederiz.',gap:8},
    {hr:1},{t:'Bakiye',r:pdfSafe(cf2.format(Math.abs(b))),b:1,s:13},{t:'Durum',r:s==='B'?'Borçlusunuz':s==='A'?'Alacaklısınız':'Hesap kapalı'},{hr:1},
    {t:'[  ] Mutabıkız        [  ] Mutabık değiliz',gap:14},{t:'Ad soyad / kaşe',gap:30,r:'İmza / tarih'},{t:'..............................',r:'..............................'}];
  if(p.taxNo)L.splice(4,0,{t:'Vergi / TC no: '+p.taxNo});
  saveBlob('mutabakat-'+norm(p.name).slice(0,24)+'-'+stampName()+'.pdf',new Blob([pdfLetter(L)],{type:'application/pdf'}));
  audit('Mutabakat mektubu',p.id,p.name+' · '+cf2.format(Math.abs(b))+' '+BAL_L[s]);
}
function reminderText(pid){
  const p=D.parties[pid],b=(K.balances(D)[pid]||{bal:0}).bal,oi=K.openItems(D,pid,Date.now());
  if(b<=0.004)return 'Merhaba '+p.name+', '+(D.cfg.company||'mağazamız')+' kayıtlarında açık borcunuz bulunmuyor. Teşekkür ederiz.';
  return 'Merhaba '+p.name+', '+(D.cfg.company||'mağazamız')+' kayıtlarına göre '+new Date().toLocaleDateString('tr-TR')+' itibarıyla '+cf2.format(b)+' tutarında bakiyeniz bulunmaktadır'+(oi.overdue>0?'; bunun '+cf2.format(oi.overdue)+' tutarının vadesi geçmiştir':'')+'. Ödemeniz için şimdiden teşekkür ederiz.';
}
function balanceTable(){
  const bs=K.balances(D),rows=Object.values(D.parties).sort((a,b)=>a.name.localeCompare(b.name,'tr')).map(p=>{const b=bs[p.id]||{borc:0,alacak:0,bal:0};const od=b.bal>0.004?K.openItems(D,p.id,Date.now()).overdue:0;
    return [p.name,kindL(p.kind),p.phone||'',p.taxNo||'',b.borc,b.alacak,Math.abs(b.bal),BAL_L[balSide(b.bal)],od]});
  return {title:'Cari bakiye listesi',head:['Cari','Tür','Telefon','Vergi/TC no','Borç','Alacak','Bakiye','Durum','Vadesi geçen'],rows,w:[170,70,90,90,80,80,80,60,80],right:i=>i>=4&&i!==7};
}

/* ================= Çoklu cihaz (eşitleme merkezi: hub/ ve storage.js) ================= */
const SYNC={mode:'',info:null,stopW:null,stopS:null,reloading:false};   // mode: desktop | remote | unpaired | ''
async function detectSync(){
  try{if(DESK&&DESK.hub){const h=await DESK.hub();if(h&&h.token){S.useHub(h.token,false);SYNC.mode='desktop';SYNC.info=h;return}}}catch(e){}
  const mb=S.hub.base;if(mb)SSMerkez.token();
  if(!mb&&(location.protocol==='file:'||window.AndroidAPI||location.hostname==='appassets.androidplatform.net'))return;   // paketlenmiş uygulama: merkez bu adreste olamaz
  let t='';
  try{const u=new URL(location.href);t=u.searchParams.get('t')||'';if(t){localStorage.setItem('hmstock-token',t);u.searchParams.delete('t');history.replaceState(null,'',u.pathname+u.search+u.hash)}else t=localStorage.getItem('hmstock-token')||''}catch(e){}
  try{
    let r;if(mb){S.hub.token=t;const x=await S.hubInfo(SSMerkez.bekle());r={ok:x.status===200&&x.json&&x.json.app==='hmstock',status:500,json:async()=>x.json}}   // bağlı telefonda merkez yanıt vermezse yerel kayıt açılmaz
    else r=await fetch('/api/info'+(t?'?t='+encodeURIComponent(t):''),{cache:'no-store'});
    if(!r.ok){if(r.status>=500)throw 0;return}
    const j=await r.json();if(!j||j.app!=='hmstock'||!j.remote)return;
    if(j.accounts){S.useHub(t,true);SYNC.mode='remote';SYNC.info=j;return}   // kullanıcı adı + parola ile girilir
    if(!j.paired){SYNC.mode='unpaired';SYNC.info=j;return}
    S.useHub(t,true);SYNC.mode='remote';SYNC.info=j;
  }catch(e){if(t||mb){S.useHub(t,true);SYNC.mode='remote';SYNC.info={}}}   // eşleşmiş cihaz, merkez yanıt vermedi: boş yerel depoyla açılmaz
}
function startSync(){
  S.onOther(()=>{if(!ready||S.hub.on||dirty||saveState.pending||SYNC.reloading)return;reloadFromHub('Başka bir sekmedeki değişiklik alındı')});
  if(SYNC.mode!=='desktop'&&SYNC.mode!=='remote')return;
  SYNC.stopW=S.watch(async rev=>{if(dirty||saveState.pending||SYNC.reloading)return;await reloadFromHub('Başka bir cihazdaki değişiklik alındı')});
  if(SYNC.mode==='desktop'||(SYNC.info&&SYNC.info.server&&matchMedia('(pointer:fine)').matches))SYNC.stopS=S.scans(onPhoneScan);
  setInterval(refreshSyncInfo,20000);
}
async function refreshSyncInfo(){
  try{
    if(SYNC.mode==='desktop'&&DESK.hub){SYNC.info=await DESK.hub()}
    else if(SYNC.mode==='remote'){const r=await S.hubInfo();if(r.status===200)SYNC.info=r.json}
  }catch(e){}
  renderSyncPill();const b=$('#lanBox');if(b)b.innerHTML=lanBoxHtml();
}
/** Merkezdeki son veriyi yükler (kendi yerel kopyasıyla karıştırmadan). */
async function reloadFromHub(msg,force){
  SYNC.reloading=true;
  try{
    // İndirme sürerken işlem yapıldıysa veri değiştirilmez: eski sürüm no kalır, bekleyen kayıt çakışma olarak bildirilir.
    let u;const busy=()=>!force&&(dirty||saveState.pending);
    if(S.hub.on){const rev=S.hub.rev,data=await S.hubState();if(busy()){S.hub.rev=rev;return}u=data&&S.unpack(data)}
    else{u=await S.load();if(busy())return;if(u)S.seen(u.tok)}
    if(!u)return;
    D=migr(u.raw);delete D._notes;IDX=C.buildIndex(D);SEKU.pin();
    if(doc)doc.lines=doc.lines.filter(l=>D.items[l.sku]);
    render();if(msg)toast(msg);
  }catch(e){}finally{SYNC.reloading=false}
}
/** Kayıt başka bir cihazın kaydıyla çakıştı: en son veri yüklenir, kullanıcı işlemi tekrarlar. */
async function onSaveConflict(){
  const lr=S.lastResult();dirty=false;saveState={ok:true,err:'',pending:false};
  await reloadFromHub('',true);
  if(lr.refused){toast('Kaydedilmedi: '+lr.err+' Güncel veri yüklendi.',8000);return}
  toast('Başka bir '+(S.hub.on?'cihaz':'sekme')+' aynı anda kaydetti. Son işleminiz kaydedilmedi; güncel veri yüklendi, lütfen tekrarlayın.',8000);
}
/** Telefondan okutulan barkod: açık ekrana göre işlenir. */
function onPhoneScan(s){
  const code=s.code;
  if(ui.tab==='tx'&&doc&&ui.txmode!=='single'&&ui.txmode!=='docs'&&ui.txmode!=='servis'&&ui.txmode!=='kasa'&&!$('#sheetHost').firstChild){if(docAddCode(code))toast('📱 '+code+' fişe eklendi');return}
  if(ui.tab==='tx'&&ui.txmode==='single'&&!$('#sheetHost').firstChild){if(txCode(code))toast('📱 '+code);return}
  const f=$('#f-bc');if(f&&!f.value.trim()){f.value=code;syncBc(code);toast('📱 Barkod forma yazıldı');return}
  toast('📱 Telefondan okundu: '+code);lookupCode(code);
}
function renderSyncPill(){
  let p=$('#syncpill');const top=$('.top-r');if(!top)return;
  const show=SYNC.mode==='remote'||(SYNC.mode==='desktop'&&SYNC.info&&SYNC.info.lan);
  if(!show){if(p)p.remove();return}
  if(!p){p=document.createElement('button');p.id='syncpill';p.className='syncpill';p.setAttribute('data-a',SYNC.mode==='remote'?'rscan':'golan');top.insertBefore(p,top.querySelector('.ib'))}
  const n=((SYNC.info||{}).devices||[]).length;
  p.innerHTML='<i></i>'+(SYNC.mode==='remote'?(SYNC.info&&SYNC.info.server?'Sunucuya bağlı':'Bilgisayara bağlı'):'Yerel ağ açık'+(n?' · '+n+' cihaz':''));
  p.title=SYNC.mode==='remote'?'Telefonu barkod okuyucu olarak kullan':'Çoklu cihaz ayarları';
}
function qrSvg(text){
  if(!window.qrcode)return '';
  try{const q=qrcode(0,'M');q.addData(text);q.make();return q.createSvgTag({cellSize:5,margin:2,scalable:true})}catch(e){return ''}
}
function lanBoxHtml(){
  const i=SYNC.info||{},on=!!i.lan,urls=i.urls||[],dev=i.devices||[];
  let h='<label class="check switch"><input type="checkbox" id="lanon"'+(on?' checked':'')+'><span>Yerel ağdaki telefon ve bilgisayarlar bağlanabilsin<small>Aynı Wi-Fi ağındaki cihazlar bu bilgisayardaki verilerle çalışır; kayıtlar anında eşitlenir.</small></span></label>';
  if(i.lanErr)h+='<div class="err">'+esc(i.lanErr)+'</div>';
  if(on&&urls.length){
    h+='<div class="lanqr"><div class="qr">'+qrSvg(urls[0])+'</div><div class="grow"><b>Telefonun kamerasıyla okutun</b><ol class="row-s" style="margin:6px 0 0;padding-left:18px">'+
      '<li>Telefon bu bilgisayarla aynı Wi-Fi ağında olsun.</li><li>QR kodu okutun. Tarayıcı “bağlantı gizli değil” uyarısı gösterirse <b>Gelişmiş → Devam et</b> deyin (sertifika bu bilgisayarda üretildi, trafik şifrelidir).</li><li>Açılan sayfayı “Ana ekrana ekle” ile uygulama gibi kullanabilirsiniz.</li></ol>'+
      '<div class="row-s" style="margin-top:8px;word-break:break-all">'+urls.map(u=>esc(u.replace(/\?t=.*/,''))).join('<br>')+'</div></div></div>'+
      '<div class="btn-row"><button class="btn" data-a="lancopy">Bağlantıyı kopyala</button><button class="btn danger" data-a="lantoken">'+(ui.confirm==='lantoken'?'Onaylamak için tekrar dokunun':'Eşleştirmeyi yenile (bağlı cihazların erişimi kesilir)')+'</button></div>';
    h+='<div class="row-s" style="margin-top:6px">'+(dev.length?'Bağlı cihazlar: '+dev.map(d=>esc(devName(d.ua))+' ('+esc(d.addr)+')').join(', '):'Şu an bağlı cihaz yok.')+'</div>';
  }else if(on)h+='<div class="hint">Bu bilgisayarın yerel ağ adresi bulunamadı. Wi-Fi ya da kablo bağlantısını kontrol edin.</div>';
  h+='<div class="hint" style="margin-top:8px">Windows ilk açışta “Güvenlik Duvarı” izni sorar: <b>Özel ağlar</b> için izin verin. Veriler yalnızca bu bilgisayarda durur; telefonlar internete değil, doğrudan bu bilgisayara bağlanır.</div>';
  return h;
}
const devName=ua=>/iPhone|iPad/.test(ua||'')?'iPhone':/Android/.test(ua||'')?'Android':/Windows/.test(ua||'')?'Windows':/Mac/.test(ua||'')?'Mac':'Cihaz';
/* Telefon: sürekli okuma, her kod bilgisayara gider */
function remoteScanSheet(){
  const sent=[];
  openSheet('<h3>Telefon = barkod okuyucu</h3><div class="row-s">Okuttuğunuz her barkod bilgisayardaki açık ekrana gider: satış fişindeyse fişe eklenir, ürün formundaysa barkod alanına yazılır.</div><div class="vid"><video id="vid" playsinline muted></video><i></i></div><div class="hint" id="scmsg">Kamera başlatılıyor…</div>'+
    '<div class="scanrow"><input type="text" id="rsman" placeholder="Barkodu yazıp gönderin" inputmode="numeric" autocomplete="off"><button class="btn" data-a="rsend">Gönder</button></div><div class="list" id="rslist" style="margin-top:10px"></div><button class="btn block" data-a="close" style="margin-top:10px">Kapat</button>');
  let lastCode='',lastAt=0;
  const push=async code=>{code=String(code||'').trim();if(!code)return;const now=Date.now();if(code===lastCode&&now-lastAt<1800)return;lastCode=code;lastAt=now;
    const row={code,ok:null};sent.unshift(row);draw();try{navigator.vibrate&&navigator.vibrate(60)}catch(e){}
    try{const r=await S.sendScan(code,devName(navigator.userAgent));row.ok=r.status===200}catch(e){row.ok=false}draw()};
  const draw=()=>{const l=$('#rslist');if(l)l.innerHTML=sent.slice(0,12).map(r=>'<div class="row"><div class="row-h"><div class="grow num">'+esc(r.code)+'</div><span class="pill '+(r.ok==null?'low':r.ok?'ok':'out')+'">'+(r.ok==null?'gönderiliyor':r.ok?'bilgisayara gitti':'gönderilemedi')+'</span></div></div>').join('')};
  SYNC.rpush=push;
  scanContinuous($('#vid'),push,m=>{const e=$('#scmsg');if(e)e.textContent=m});
}
async function scanContinuous(video,onCode,msg){
  try{scan.stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});video.srcObject=scan.stream;await video.play()}
  catch(e){msg(window.isSecureContext?'Kamera açılamadı; izin verin ya da barkodu yazın.':'Kamera yalnızca güvenli (https) bağlantıda açılır. Bilgisayardaki QR kodunu okutarak bağlanın.');scan.stream=null;return}
  msg('Barkodu çerçeveye getirin; her okuma bilgisayara gider.');
  if('BarcodeDetector' in window){let det;try{det=new BarcodeDetector({formats:['ean_13','ean_8','upc_a','code_128','code_39','qr_code']})}catch(e){det=null}
    if(det){const loop=async()=>{if(!scan.stream)return;try{const r=await det.detect(video);if(r.length)onCode(r[0].rawValue);bad=0}catch(e){if(++bad>=5&&window.ZXing)return zx()}scan.timer=setTimeout(loop,220)};let bad=0;loop();return}}
  if(zx())return;
  function zx(){if(window.ZXing){try{scan.reader=new ZXing.BrowserMultiFormatReader();scan.reader.decodeFromVideoElement(video,res=>{if(res)onCode(res.getText())});return true}catch(e){}}return false}
  msg('Bu tarayıcıda canlı okuma yok; barkodu yazıp gönderin.');
}
function unpairedView(){
  return '<div class="card welcome">'+artStatus('kopuk','Bağlantı yok')+'<h3>Bu cihaz henüz bağlı değil</h3><p class="row-s">'+(SYNC.info&&SYNC.info.server?'Sunucunun kurulu olduğu bilgisayarda <b>localhost:8480/bagla</b> sayfasını açın ve oradaki QR kodu bu cihazın kamerasıyla okutun.</p>':'Bilgisayardaki StokShizu’da <b>Ayarlar → Çoklu cihaz</b> bölümünü açın ve oradaki QR kodu bu telefonun kamerasıyla okutun.</p>')+'<p class="row-s">Eşleştirme yenilendiyse eski bağlantı çalışmaz; yeni QR kodu okutmanız gerekir.</p><div class="btn-row">'+SSMerkez.bagla()+SSMerkez.kes()+'</div></div>';
}

/* ================= Öngörüler (js/insight.js) ================= */
const INSX=window.SSInsight;
let insCache={idx:null,v:null};
const insights=()=>{if(!INSX)return {cards:[],forecast:{items:{},weekday:{factor:[1,1,1,1,1,1,1],enough:false,avg:[0,0,0,0,0,0,0],names:[]}}};if(insCache.idx!==IDX)insCache={idx:IDX,v:INSX.insights(C,D,IDX,Date.now(),K)};return insCache.v};
const HIDE_KEY='hmstock-gizli-oneriler';
const hiddenIns=()=>{try{const o=JSON.parse(localStorage.getItem(HIDE_KEY)||'{}'),t=todayStr();for(const k in o)if(o[k]!==t)delete o[k];return o}catch(e){return {}}};
const LV_UI={kritik:['Acil','out','!'],uyari:['Dikkat','low','!'],firsat:['Fırsat','blue','↗'],bilgi:['Bilgi','off','i'],iyi:['İyi','ok','✓']};
function insRow(c){
  const l=LV_UI[c.lvl]||LV_UI.bilgi;
  return '<div class="ins ins-'+c.lvl+'"><span class="ins-i" aria-hidden="true">'+l[2]+'</span><div class="grow"><div class="row-t">'+esc(c.title)+' <span class="pill '+l[1]+'">'+l[0]+'</span></div><div class="row-s">'+esc(c.text)+'</div>'+
    '<div class="ins-a">'+(c.act?'<button class="btn" data-a="'+esc(c.act.a)+'" data-v="'+esc(c.act.v)+'">'+esc(c.act.l)+'</button>':'')+(c.key!=='allgood'?'<button class="linkbtn" data-a="inshide" data-v="'+esc(c.key)+'">Bugünlük gizle</button>':'')+'</div></div></div>';
}
function insightPanelHtml(){
  const hid=hiddenIns(),all=insights().cards.filter(c=>!hid[c.key]),top=all.slice(0,4);
  return '<div class="card panel insp"><div class="panel-h"><h4>Bugün ne yapmalıyım?</h4><button class="btn" data-a="gorep" data-v="insight">Tüm öngörüler ('+all.length+')</button></div>'+(top.length?top.map(insRow).join(''):'<div class="row-s">Gizlediğiniz öneriler yarın yeniden görünür.</div>')+'</div>';
}
function insightView(){
  const r=insights(),hid=hiddenIns(),cards=r.cards.filter(c=>!hid[c.key]),fc=r.forecast;
  let h='<div class="card panel insp">'+(cards.length?cards.map(insRow).join(''):'<div class="row-s">Bugün için gösterilecek öneri yok.</div>')+'</div>';
  const w=fc.weekday;
  h+='<h2>Haftalık satış profili</h2><div class="card panel">'+(w.enough?CH.columns({data:[1,2,3,4,5,6,0].map(i=>({x:w.names[i].slice(0,3),t:w.names[i]+' · ortalamanın %'+Math.round(w.factor[i]*100)+'’i',v:{a:w.avg[i]}})),series:[{key:'a',label:'Ortalama günlük ciro',color:'var(--c1)'}],fmt:v=>cf0.format(v),h:190,label:'Haftanın günlerine göre ortalama ciro'})+'<p class="row-s" style="margin:6px 0 0">Son 12 haftanın ortalaması. Tükenme tahminleri bu profile göre yapılır (yoğun günlerde stok daha hızlı erir).</p>':'<div class="row-s">Profil için en az 3 haftalık satış kaydı gerekiyor.</div>')+'</div>';
  const rows=IDX.list.filter(it=>it.active!==false).map(it=>({it,f:fc.items[it.sku]})).filter(x=>x.f&&x.f.rate>0).sort((a,b)=>(a.f.left==null?1e9:a.f.left)-(b.f.left==null?1e9:b.f.left));
  h+='<h2>Tükenme tahmini ('+rows.length+' ürün)</h2>'+(rows.length?'<div class="card scroll"><table class="tbl"><thead><tr><th>Ürün</th><th class="r">Stok</th><th class="r">Günlük satış</th><th class="r">Kalan gün</th><th>Tahmini tükenme</th><th>Güven</th></tr></thead><tbody>'+
    rows.slice(0,80).map(x=>{const lead=+x.it.lead||+D.cfg.leadDefault||14,late=x.f.left!=null&&x.f.left<=lead;return '<tr><td><button class="linkbtn" data-a="open" data-v="'+esc(x.it.sku)+'">'+esc(label(x.it))+'</button><div class="row-s">tedarik '+lead+' gün</div></td><td class="r num">'+fq(x.f.stock)+'</td><td class="r num">'+fq(x.f.rate)+'</td><td class="r num'+(late?' overdue':'')+'">'+(x.f.left==null?'—':fq(x.f.left))+'</td><td>'+(x.f.date?dfl.format(x.f.date):'—')+'</td><td>'+x.f.conf+'</td></tr>'}).join('')+'</tbody></table></div>':'<div class="card empty">Son 8 haftada satış yok.</div>');
  return h+note('Tahmin, son 8 haftanın satışlarından yakın günlere daha çok ağırlık vererek hesaplanır; iadeler düşülür. Güven düzeyi, ürünün kaç gün satış gördüğüne göredir. Hepsi bu cihazda, internetsiz hesaplanır.');
}
function forecastLine(sku){
  const f=insights().forecast.items[sku];if(!f||!(f.rate>0))return '';
  return '<div class="hint" style="margin-top:10px">Tahmin: günde <b>'+fq(f.rate)+'</b> adet satılıyor'+(f.left!=null&&f.stock>0?' · yaklaşık <b>'+fq(f.left)+' gün</b> sonra ('+dfl.format(f.date)+') tükenir':'')+' <span class="row-s">(güven: '+f.conf+')</span>'+CH.spark(f.series,'var(--c1)')+'</div>';
}

/* ================= Komut paleti ve kısayollar ================= */
const PAL={q:'',sel:0,items:[]};
const PAL_CMDS=[
  ['Yeni satış','satis kasa fis',()=>{ui.txmode='sale';if(!doc||doc.kind!=='sale')newDoc('sale');go('tx');focusSoon('#dbc')},'F2'],
  ['Ürün ara','urun stok liste',()=>{go('stock');focusSoon('#q')},'F3'],
  ['Para aldım','cari tahsilat al para odeme musteri',()=>slipSheet('tah',''),'F4'],
  ['Para ödedim','cari odeme yap tedarikci borc',()=>slipSheet('ode','')],
  ['Yeni ürün','urun ekle kart',()=>formSheet(null)],
  ['Mal kabul','tedarikci giris alis',()=>{ui.txmode='rcpt';go('tx');focusSoon('#dbc')},'F6'],
  ['Kullanım kılavuzu','kilavuz yardim kitap nasil kullanilir rehber',()=>openGuide(),''],
  ['Borç simülatörü','ya soyle olursa senaryo borc bitis hesap',()=>simOpen(),''],
  ['Stok Kurdu ile konuş','ses mikrofon konus soyle sesle satis sesli komut kurt',()=>voiceOpen(),'Ctrl+M'],
  ['Fotoğraftan ürün ekle','foto kamera tani yapay zeka resim urun ekle toplu',()=>formSheet(null),''],
  ['Müşteri iadesi','iade geri',()=>{ui.txmode='sret';go('tx');focusSoon('#dbc')}],
  ['Sayım / düzeltme','sayim stok duzelt',()=>{ui.txmode='single';tx.type='adj';go('tx')}],
  ['Belgeler','belge liste satis alis',()=>{ui.txmode='docs';go('tx')}],
  ['Stok Kurdu’na sor','yapay zeka asistan soru yardim kurt',()=>aiSheet(),'Ctrl+J'],
  ['Öngörüler','tahmin oneri yapmaliyim',()=>{ui.rtab='insight';go('report')}],
  ['Cari hesaplar','musteri tedarikci bakiye',()=>go('cari')],
  ['Panel','ana sayfa ozet',()=>go('home')],
  ['Raporlar','kar zarar ciro',()=>go('report')],
  ['Ayarlar','yedek kur magaza',()=>go('set')],
  ['Kâr / zarar raporu','rapor kar',()=>{ui.rtab='pl';go('report')}],
  ['Sipariş önerisi','rapor siparis',()=>{ui.rtab='reorder';go('report')}],
  ['Stok uyarıları','kritik bitti',()=>alertSheet()],
  ['Barkod okut','kamera tara',()=>scanSheet(lookupCode)],
  ['Görünümü değiştir','tema karanlik aydinlik',()=>{cycleTheme();render()}],
  ['Yedek al','yedek kod dosya',()=>{go('set')}],
  ['Kasa / gün sonu','kasa sayim gunu kapat banka para nakit',()=>{ui.txmode='kasa';go('tx')}],
  ['Gider ekle','gider masraf kira maas fatura kargo',()=>SSKasaUI.act('ksgider','')],
  ['Giderler','gider rapor net kar masraf',()=>{ui.rtab='gider';go('report')}],
  ['Kısayolları göster','klavye yardim',()=>shortcutSheet(),'?']
];
const focusSoon=sel=>setTimeout(()=>{const e=$(sel);if(e)e.focus()},60);
function palItems(q){
  const n=norm(q),out=[];
  for(const c of PAL_CMDS)if(palAllowed(c[0])&&(!n||norm(c[0]+' '+c[1]).includes(n)))out.push({k:'Komut',t:c[0],s:c[3]||'',run:c[2]});
  if(n.length>=2){
    let k=0;for(const it of IDX.list){if(k>=6)break;if(norm(IDX.s[it.sku]).includes(n)){k++;out.push({k:'Ürün',t:label(it),s:it.sku+' · stok '+fq(IDX.tot[it.sku]||0),run:()=>detailSheet(it.sku)})}}
    k=0;for(const p of Object.values(D.parties)){if(k>=5)break;if(norm(p.name+' '+(p.phone||'')).includes(n)){k++;const b=(K.balances(D)[p.id]||{bal:0}).bal;out.push({k:'Cari',t:p.name,s:kindL(p.kind)+(Math.abs(b)>0.004?' · '+cf0.format(Math.abs(b))+' '+balSide(b):''),run:()=>cariSheet(p.id)})}}
    k=0;for(const d of Object.values(D.docs)){if(k>=4)break;if(norm(d.no).includes(n)){k++;out.push({k:'Belge',t:d.no,s:DOC_KINDS[d.kind].l+' · '+dtf.format(d.ts),run:()=>docSheet(d.id)})}}
    if(/^\d{4,}$/.test(q.trim())&&!out.some(o=>o.k==='Ürün'))out.push({k:'Barkod',t:'“'+q.trim()+'” okut',s:'',run:()=>lookupCode(q.trim())});
  }
  return out.slice(0,14);
}
function palette(){
  PAL.q='';PAL.sel=0;PAL.items=palItems('');
  closeSheet();sheetPush();
  bgInert(true);$('#sheetHost').innerHTML='<div class="back pal-back" data-a="bg"><div class="pal" role="dialog" aria-modal="true" aria-label="Komut paleti"><div class="pal-in">'+phI('magnifying-glass')+'<input id="palq" placeholder="Komut, ürün, cari ya da belge no ara…" autocomplete="off" aria-label="Ara"><kbd>Esc</kbd></div><div class="pal-list" id="pallist" role="listbox"></div><div class="pal-f"><span><kbd>↑</kbd><kbd>↓</kbd> seç</span><span><kbd>Enter</kbd> aç</span><span><kbd>Ctrl</kbd>+<kbd>K</kbd> palet</span></div></div></div>';
  palDraw();setTimeout(()=>{const i=$('#palq');if(i)i.focus()},20);
}
function palDraw(){
  const l=$('#pallist');if(!l)return;
  let last='';l.innerHTML=PAL.items.length?PAL.items.map((o,i)=>{const hd=o.k!==last?'<div class="pal-k">'+o.k+'</div>':'';last=o.k;return hd+'<button class="pal-i'+(i===PAL.sel?' on':'')+'" data-a="palrun" data-v="'+i+'" role="option" aria-selected="'+(i===PAL.sel)+'"><span class="grow">'+esc(o.t)+'</span><small>'+esc(o.s)+'</small></button>'}).join(''):'<div class="row-s" style="padding:14px">Sonuç yok.</div>';
  const on=l.querySelector('.on');if(on)on.scrollIntoView({block:'nearest'});
}
function palRun(i){const o=PAL.items[i];if(!o)return;closeSheet();o.run()}
function shortcutSheet(){
  const K2=[['Ctrl + K','Komut paleti: her şeyi ara ve aç'],['Ctrl + J','Stok Kurdu’na yaz'],['Ctrl + M','Stok Kurdu ile konuş (mikrofon)'],['F2','Yeni satış (barkod kutusu hazır)'],['F3','Ürün ara'],['F4','Para aldım (tahsilat)'],['F6','Mal kabul'],['F8','Açık fişi / hareketi kaydet'],['Alt + 1…6','Panel, Ürünler, İşlemler, Cari, Raporlar, Ayarlar'],['Enter','Barkod kutusunda: ürünü fişe ekle'],['Esc','Açık pencereyi kapat'],['?','Bu liste']];
  openSheet('<h3>Klavye kısayolları</h3><div class="card" style="margin-top:12px"><table class="tbl"><tbody>'+K2.map(k=>'<tr><td style="width:40%"><kbd>'+k[0].split(' + ').join('</kbd> + <kbd>')+'</kbd></td><td>'+k[1]+'</td></tr>').join('')+'</tbody></table></div><div class="btn-row"><button class="btn" data-a="close">Kapat</button></div>');
}
const typing=e=>{const t=e.target;return t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.tagName==='SELECT'||t.isContentEditable)};
document.addEventListener('keydown',e=>{
  if(!ready)return;
  const k=e.key,mod=e.ctrlKey||e.metaKey;
  if(mod&&(k==='k'||k==='K')){e.preventDefault();palette();return}
  if(mod&&(k==='j'||k==='J')){e.preventDefault();aiSheet();return}
  if(mod&&(k==='m'||k==='M')){e.preventDefault();voiceOpen();return}
  if($('#palq')&&e.target.id==='palq'){
    if(k==='ArrowDown'){e.preventDefault();PAL.sel=Math.min(PAL.items.length-1,PAL.sel+1);palDraw()}
    else if(k==='ArrowUp'){e.preventDefault();PAL.sel=Math.max(0,PAL.sel-1);palDraw()}
    else if(k==='Enter'){e.preventDefault();palRun(PAL.sel)}
    return;
  }
  if(e.altKey&&/^[1-6]$/.test(k)){e.preventDefault();closeSheet();go(TABS[+k-1][0]);return}
  if(k==='F2'){e.preventDefault();closeSheet();PAL_CMDS[0][2]();return}
  if(k==='F3'){e.preventDefault();closeSheet();PAL_CMDS[1][2]();return}
  if(k==='F4'){e.preventDefault();slipSheet('tah','');return}
  if(k==='F6'){e.preventDefault();closeSheet();PAL_CMDS[5][2]();return}
  if(k==='F8'){e.preventDefault();if($('#sheetHost').firstChild){const b=$('#sheetHost [data-a="slipsave"],#sheetHost [data-a="saveitem"],#sheetHost [data-a="saveparty"]');if(b)b.click();return}if(ui.tab==='tx'){if(ui.txmode==='single')saveTx();else if(doc&&ui.txmode!=='docs'&&ui.txmode!=='servis'&&ui.txmode!=='kasa')saveDoc()}return}
  if(k==='?'&&!typing(e)){e.preventDefault();shortcutSheet()}
},true);
document.addEventListener('input',e=>{if(e.target.id==='palq'){PAL.q=e.target.value;PAL.sel=0;PAL.items=palItems(PAL.q);palDraw()}});


/* ================= Stok Kurdu (yapay zekâ asistanı) =================
 * Çevrimiçi: Claude (Go tarafındaki eşitleme merkezi resmi Anthropic SDK'sı ile çağırır; anahtar arayüze inmez).
 * Kimlik, bilgi ve araç tanımları js/kurt.js'te; araçlar burada, bu bilgisayardaki veride çalışır. Kayıt yapan araçlar
 * öneri kartı üretir: kullanıcı onaylayınca (ya da Ayarlar'da "onaysız uygulasın" açıksa hemen) programın kendi kayıt
 * yollarıyla yapılır. Ayar ve ekran araçları hemen uygulanır. Sesli kipte söz Claude'a gider, yanıt sesli okunur.
 * Çevrimdışı (anahtar yok / internet yok): komut ayrıştırıcı (js/komut.js) + kural tabanlı hızlı yanıt, aynı araçlarla. */
const AI={msgs:[],log:[],busy:false,props:{},req:0,ctrl:null,done:[],after:null,voice:false};
const AI_SYSTEM=()=>window.SSKurt?(SSKurt.system?SSKurt.system({sektor:SEK.key(D),modul:{mezat:MOD('mezat'),borc:MOD('borc'),saat:MOD('saat')}}):SSKurt.SYSTEM):'Sen Stok Kurdu adlı Türkçe stok asistanısın.';
const obj=(props,req)=>({type:'object',properties:props,required:req||Object.keys(props),additionalProperties:false});
const AI_TOOLS=[
  {name:'satis_ozeti',description:'Son N günün satış özeti: ciro (KDV dahil), net ciro, brüt kâr, satılan adet, fiş sayısı, en çok satan 5 ürün ve bir önceki eşit dönemle karşılaştırma. Bugün için 1, bu hafta için 7, bu ay için ayın başından bugüne gün sayısını ver.',input_schema:obj({gun_sayisi:{type:'integer',description:'1 ile 730 arası'}})},
  {name:'urun_bul',description:'Ürün arar (ad, marka, SKU, barkod, renk). Stok, fiyat, ortalama maliyet, stok uyarı eşiği, son 30 gün satış ve tahmini tükenme günü döner.',input_schema:obj({arama:{type:'string'}})},
  {name:'cok_satanlar',description:'Son N günde en çok satan ürünler (net adet ve ciro).',input_schema:obj({gun_sayisi:{type:'integer'},adet:{type:'integer',description:'en fazla 20'}})},
  {name:'stok_durumu',description:'Stok uyarısındaki (kritik/tükenen) ürünler ve tedarik süresinden önce tükenecek ürünlerin tahmini.',input_schema:obj({})},
  {name:'cari_bul',description:'Müşteri ya da tedarikçi arar: bakiye (borçlu/alacaklı), vadesi geçen tutar, risk limiti, son 5 hareket.',input_schema:obj({arama:{type:'string'}})},
  {name:'cari_listesi',description:'Carileri listeler.',input_schema:obj({filtre:{type:'string',enum:['borclu','alacakli','vadesi_gecen','tumu']}})},
  {name:'ongoruler',description:'Programın hesapladığı öncelikli öneriler: tükenecekler, zararına satış, düşük marj, olağandışı gün, fire, ölü stok, vadesi geçen alacak.',input_schema:obj({})},
  {name:'belge_bul',description:'Belge numarasıyla (SAT-…, MKB-…, IAD-…, SIP-…, THS-…) fiş ya da cari fişini bulur.',input_schema:obj({no:{type:'string'}})},
  {name:'oner_siparis',description:'Tedarikçiye satın alma siparişi TASLAĞI önerir. Kayıt yapmaz; kullanıcı ekranda "Taslağı aç" ile inceler ve kendisi kaydeder. sku değerlerini urun_bul ile doğrula.',input_schema:obj({tedarikci:{type:'string',description:'tedarikçi adı; bilinmiyorsa boş'},satirlar:{type:'array',items:obj({sku:{type:'string'},miktar:{type:'number'}})},aciklama:{type:'string'}})},
].map(t=>Object.assign({strict:true},t)).concat(window.SSKurt?SSKurt.TOOLS:[]);
const cleanNum=n=>Math.round(n*100)/100;
function aiTool(name,a){
  a=a||{};
  if(Object.prototype.hasOwnProperty.call(KURT_FN,name))return KURT_FN[name](a);
  const now=Date.now(),t0=new Date();t0.setHours(0,0,0,0);
  const findParty=partyFind;
  switch(name){
    case 'satis_ozeti':{
      const g=Math.max(1,Math.min(730,Math.round(+a.gun_sayisi||1))),from=t0.getTime()-(g-1)*864e5,prevFrom=from-g*864e5;
      const ps=C.periodSum(D,IDX,from,now),pp=C.periodSum(D,IDX,prevFrom,from-1);
      const docs=Object.values(D.docs).filter(d=>d.kind==='sale'&&d.status!=='void'&&d.ts>=from).length;
      const sb=C.salesBySku(D,IDX,from,now),top=Object.keys(sb).sort((x,y)=>sb[y].net-sb[x].net).slice(0,5).map(s=>({urun:itemLabel(s),sku:s,adet:cleanNum(sb[s].qty),net_ciro:cleanNum(sb[s].net)}));
      return {donem:fmtDateTr(dayKey(from))+' – '+fmtDateTr(todayStr()),ciro_kdv_dahil:ps.gross,net_ciro:ps.net,brut_kar:ps.profit,satilan_adet:ps.cnt,satis_fisi:docs,onceki_donem_ciro:pp.gross,onceki_donem_kar:pp.profit,en_cok_satanlar:top};
    }
    case 'urun_bul':{
      const n=norm(a.arama);if(!n)return {hata:'arama boş'};
      const fc=insights().forecast.items;
      const r=IDX.list.filter(it=>norm(IDX.s[it.sku]).includes(n)).slice(0,8).map(it=>{const lp=C.listPriceTRY(D,it.sku),f=fc[it.sku]||{};return {sku:it.sku,ad:label(it),marka:it.brand||'',kategori:it.cat||'',stok:IDX.tot[it.sku]||0,birim:it.unit||'Adet',stok_uyarisi:it.min||0,satis_fiyati_tl:lp.sell,ortalama_maliyet_tl:cleanNum(avgC(it.sku)),kdv:C.vatOf(D,it.sku),son30gun_satis:f.sold30||0,gunluk_satis:f.rate||0,tahmini_kalan_gun:f.left==null?null:f.left,durum:ST[stOf(it)],tedarikci:partyName(it.sup)||''}});
      return r.length?{sonuc:r}:{sonuc:[],not:'Eşleşen ürün yok.'};
    }
    case 'cok_satanlar':{
      const g=Math.max(1,Math.min(730,Math.round(+a.gun_sayisi||30))),n=Math.max(1,Math.min(20,Math.round(+a.adet||10)));
      const sb=C.salesBySku(D,IDX,now-g*864e5,now);
      return {gun:g,urunler:Object.keys(sb).filter(s=>sb[s].qty>0).sort((x,y)=>sb[y].qty-sb[x].qty).slice(0,n).map(s=>({urun:itemLabel(s),sku:s,adet:cleanNum(sb[s].qty),net_ciro:cleanNum(sb[s].net),kar:cleanNum(sb[s].profit)}))};
    }
    case 'stok_durumu':{
      const fc=insights().forecast.items;
      return {uyari:IDX.alerts.slice(0,30).map(it=>({urun:label(it),sku:it.sku,stok:IDX.tot[it.sku]||0,esik:it.min||0,durum:ST[stOf(it)]})),
        yakinda_tukenecek:IDX.list.filter(it=>{const f=fc[it.sku];return f&&f.rate>0&&f.stock>0&&f.left<=(+it.lead||+D.cfg.leadDefault||14)}).map(it=>({urun:label(it),sku:it.sku,kalan_gun:fc[it.sku].left,tedarik_gun:+it.lead||+D.cfg.leadDefault||14,tedarikci:partyName(it.sup)||''}))};
    }
    case 'cari_bul':{
      const ps=findParty(a.arama).slice(0,5);if(!ps.length)return {sonuc:[],not:'Eşleşen cari yok.'};
      const bs=K.balances(D);
      return {sonuc:ps.map(p=>{const b=bs[p.id]||{bal:0,borc:0,alacak:0},oi=K.openItems(D,p.id,now),st=K.statement(D,p.id);
        return {cari:p.name,tur:kindL(p.kind),telefon:p.phone?(/telefon|numaras|whats|sms/i.test((AI.log.filter(x=>x.role==='user').pop()||{}).text||'')?p.phone:'kayıtlı'):'',bakiye:Math.abs(b.bal),durum:BAL_L[balSide(b.bal)],vadesi_gecen:oi.overdue,sonraki_vade:oi.nextDue?fmtDateTr(dayKey(oi.nextDue)):null,risk_limiti:+p.limit||null,
          son_hareketler:st.rows.slice(-5).map(r=>({tarih:fmtDateTr(dayKey(r.ts)),belge:r.no,aciklama:r.l,borc:r.b,alacak:r.a}))}})};
    }
    case 'cari_listesi':{
      const bs=K.balances(D),f=a.filtre;
      let ps=Object.values(D.parties).map(p=>({p,b:(bs[p.id]||{bal:0}).bal}));
      if(f==='borclu')ps=ps.filter(x=>x.b>0.004);else if(f==='alacakli')ps=ps.filter(x=>x.b<-0.004);else if(f==='vadesi_gecen')ps=ps.filter(x=>x.b>0.004&&K.openItems(D,x.p.id,now).overdue>0);
      ps.sort((x,y)=>Math.abs(y.b)-Math.abs(x.b));
      return {toplam:ps.length,cariler:ps.slice(0,25).map(x=>({cari:x.p.name,tur:kindL(x.p.kind),bakiye:Math.abs(x.b),durum:BAL_L[balSide(x.b)],vadesi_gecen:x.b>0?K.openItems(D,x.p.id,now).overdue:0}))};
    }
    case 'ongoruler':return {oneriler:insights().cards.slice(0,10).map(c=>({oncelik:c.lvl,baslik:c.title,aciklama:c.text}))};
    case 'belge_bul':{
      const n=String(a.no||'').trim().toUpperCase();
      const d=Object.values(D.docs).find(x=>x.no===n);
      if(d){const t=C.docTotals(d);return {belge:d.no,tur:DOC_KINDS[d.kind].l,tarih:dtl.format(d.ts),cari:partyName(d.party)||'',durum:d.status==='void'?'iptal':'kayıtlı',odeme:d.kind!=='po'?K.PAY_L[K.payOf(d)]:null,toplam:t.gross,satirlar:d.lines.map(l=>({urun:itemLabel(l.sku),miktar:l.q,birim_fiyat:l.price}))}}
      const s=(D.cari||[]).find(x=>x.no===n);
      if(s)return {belge:s.no,tur:K.KINDS[s.kind].l,tarih:dtl.format(s.ts),cari:partyName(s.party),tutar:s.amt,odeme_sekli:s.method?K.METHODS[s.method]:null,durum:s.status==='void'?'iptal':'kayıtlı'};
      return {hata:'Belge bulunamadı: '+n};
    }
    case 'oner_siparis':{
      const lines=(a.satirlar||[]).map(l=>({sku:String(l.sku||''),q:+l.miktar})).filter(l=>D.items[l.sku]&&l.q>0);
      if(!lines.length)return {hata:'Geçerli satır yok; SKU değerlerini urun_bul ile doğrula.'};
      const sup=findParty(a.tedarikci||'').find(p=>p.kind==='sup')||D.parties[D.items[lines[0].sku].sup]||null;
      const id='p'+uid();AI.props[id]={type:'po',sup:sup?sup.id:'',lines,note:a.aciklama||''};
      return {durum:'Kullanıcının onayına sunuldu (kayıt yapılmadı).',oneri_no:id,tedarikci:sup?sup.name:'(seçilmedi)',satirlar:lines.map(l=>({urun:itemLabel(l.sku),miktar:l.q}))};
    }
  }
  return {hata:'Bilinmeyen araç: '+name};
}
const AI_TOOL_L=Object.assign({satis_ozeti:'Satış özeti',urun_bul:'Ürün arandı',cok_satanlar:'Çok satanlar',stok_durumu:'Stok durumu',cari_bul:'Cari arandı',cari_listesi:'Cari listesi',ongoruler:'Öngörüler',belge_bul:'Belge arandı',oner_siparis:'Sipariş önerisi'},window.SSKurt?SSKurt.TOOL_L:{});
const aiOnline=()=>!!(S.hub.on&&SYNC.info&&SYNC.info.ai);
/** Stok Kurdu penceresi. voice: mikrofonla başlar, yanıtlar sesli okunur. */
/** Örnek istekler mağazanın kendi verisinden: stokta olan bir ürün ve kendi liste fiyatı, gerçek tedarikçi ve
 *  sıradaki gerçek taksit tutarı. Uydurma ürün ya da fiyat yok; veri yoksa o örnek çıkmaz. */
function kurtExamples(){
  const out=['Bu ay ne kadar kâr ettim?'],now=Date.now();
  const inStock=IDX.list.filter(it=>it.active!==false&&(IDX.tot[it.sku]||0)>0);
  const name=it=>[it.brand,it.model].filter(Boolean).join(' ');
  // en son gelen, sabit fiyatlı ve liste fiyatı olan ürün
  const fixed=inStock.filter(it=>!it.flex&&C.listPriceTRY(D,it.sku).sell>0).sort((a,b)=>(IDX.lastIn[b.sku]||0)-(IDX.lastIn[a.sku]||0))[0];
  if(fixed)out.push(name(fixed)+' sattım, '+cf0.format(C.listPriceTRY(D,fixed.sku).sell)+' nakit');
  const o=debtOv(now);
  if(o.incurred>0&&o.remaining>0){
    out.push('Borcum ne zaman biter?');
    const next=K.planList(D).filter(p=>p.st!=='odendi').sort((a,b)=>a.due-b.due)[0];
    if(next&&D.parties[next.party])out.push(partyName(next.party)+' taksidini ödedim, '+cf0.format(next.amt)+' havale');
  }
  const ask=inStock.filter(it=>it!==fixed).sort((a,b)=>(IDX.lastIn[a.sku]||0)-(IDX.lastIn[b.sku]||0))[0]||fixed;   // rafta en uzun bekleyen
  if(ask)out.push(name(ask)+' kaça satmalıyım?');
  if(inStock.length)out.push('Hangi ürünler uzun süredir satılmıyor?');
  out.push('Bugün ne yapmalıyım?','Ay hikâyesini göster');
  return out;
}
function aiSheet(voice){
  if(!can('asistan')){toast(noPerm());return}
  AI.voice=!!voice;
  const on=aiOnline();
  openSheet('<div class="kurt"><div class="ai-h kurt-h">'+KURT_SVG+'<div class="grow"><h3>Stok Kurdu</h3><span class="pill '+(on?'ok':'off')+'">'+(on?'Claude · çevrimiçi':'Çevrimdışı · komut ve hızlı yanıt')+'</span></div><button class="linkbtn" data-a="aiclear">Temizle</button></div>'+
    '<div class="ai-log" id="ailog">'+aiLogHtml()+'</div>'+
    '<div class="row-s kurt-st" id="kurt-st" aria-live="polite" hidden></div>'+
    '<div class="chips ai-ex">'+kurtExamples().map(q=>'<button class="chip" data-a="aiex" data-v="'+esc(q)+'">'+esc(q)+'</button>').join('')+'</div>'+
    '<div class="scanrow ai-in"><button class="btn kurt-mic" data-a="kurtmic" aria-pressed="false" aria-label="Sesle söyle" title="Sesle söyle (Ctrl+M)">'+MIC_SVG+'<i></i><i></i></button><input type="text" id="aiq" placeholder="Sorun ya da söyleyin: “'+esc(SEK.of(D).soz)+'”" autocomplete="off" enterkeyhint="send"><button class="btn primary" data-a="aisend">Gönder</button></div>'+
    '<div class="row-s kurt-foot">'+(kurtAuto()?'<b>Onaysız uygulama açık:</b> söylediğiniz işler hemen kaydedilir; bildirimdeki “Geri al” ile dönebilirsiniz.':'Kayıtlar onayınızla yapılır: kartta <b>Onayla</b>’ya dokunun ya da “evet” deyin.')+
      (on?'':' '+(SYNC.mode==='desktop'?'Uzun cümleleri anlaması için <b>Ayarlar → Stok Kurdu</b> bölümüne API anahtarı ekleyin.':'Uzun cümleleri anlaması için bilgisayardaki programa API anahtarı eklenmeli.'))+'</div></div>');
  const sh=$('#sheetHost .sheet');if(sh)sh.classList.add('kurt-sheet');
  setTimeout(()=>{const l=$('#ailog');if(l)l.scrollTop=l.scrollHeight;if(voice)kurtListen();else{const i=$('#aiq');if(i)i.focus()}},voice?260:30);
}
const mdLite=t=>esc(t).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/^#{1,4}\s*(.+)$/gm,'<b>$1</b>').replace(/^\s*[-•*]\s+/gm,'• ').replace(/\n/g,'<br>');
function aiPropHtml(id){
  const p=AI.props[id];if(!p)return '';
  if(p.type==='act'){
    const st=p.st;
    return '<div class="ai-p kurt-p '+st+'"><b>'+esc(p.title)+'</b>'+(p.rows&&p.rows.length?'<ul>'+p.rows.map(r=>'<li>'+esc(r)+'</li>').join('')+'</ul>':'')+
      (st==='wait'?'<div class="btn-row"><button class="btn primary" data-a="kurtok" data-v="'+id+'">'+phI('check-circle')+' Onayla</button>'+(p.edit?'<button class="btn" data-a="kurted" data-v="'+id+'">Düzenle</button>':'')+'<button class="btn" data-a="kurtno" data-v="'+id+'">Vazgeç</button></div>'
        :'<div class="kurt-r">'+(st==='done'?'✓ '+esc(p.msg||'Yapıldı'):st==='no'?esc(p.msg||'Vazgeçildi'):'✗ '+esc(p.msg||'Yapılamadı'))+(st==='fail'&&p.edit?' <button class="linkbtn" data-a="kurted" data-v="'+id+'">Formda düzelt</button>':'')+'</div>')+'</div>';
  }
  return '<div class="ai-p"><b>Sipariş taslağı: '+esc(partyName(p.sup)||'tedarikçi seçilmedi')+' · '+p.lines.length+' satır</b><div class="btn-row" style="margin-top:6px"><button class="btn primary" data-a="aiprop" data-v="'+id+'">Taslağı aç</button></div></div>';
}
function aiLogHtml(){
  if(!AI.log.length)return '<div class="ai-empty kurt-empty">'+KURT_SVG+'<div><b>Merhaba, ben Stok Kurdu!</b> Dükkânınızın her köşesini bilirim. Sorun: kâr, borç, stok, en iyi satış günü… Söyleyin, yapayım: satış, ödeme, tahsilat, yeni ürün, fiyat, sayım, ödeme planı, tema ve ayarlar, ekranlar. Kayıtlar siz onaylayınca yapılır.</div></div>';
  return AI.log.map(m=>{
    if(m.role==='user')return '<div class="ai-m u">'+esc(m.text)+'</div>';
    if(m.role==='tool')return '<div class="ai-t">🔎 '+esc(m.text)+'</div>';
    if(m.role==='prop')return aiPropHtml(m.id);
    if(m.role==='err')return '<div class="ai-m e">'+esc(m.text)+'</div>';
    return '<div class="ai-m a">'+mdLite(m.text)+'</div>';
  }).join('')+(AI.busy?'<div class="ai-m a busy"><i></i><i></i><i></i></div>':'');
}
function aiDraw(){const l=$('#ailog');if(l){l.innerHTML=aiLogHtml();l.scrollTop=l.scrollHeight}}
async function aiAsk(text){
  text=String(text||'').trim();if(!text||AI.busy)return;
  const mark=AI.log.length;
  // Bekleyen öneriye kısa "evet / hayır" yanıtı: Claude'a gitmeden uygulanır; sonuç bir sonraki mesajla Claude'a bildirilir.
  const pend=kurtPending(),yn=pend.length&&window.SSKurt?SSKurt.yesNo(text):null;
  if(yn){
    AI.log.push({role:'user',text});
    const res=pend.map(id=>yn==='yes'?kurtRun(id):(kurtNo(id),null));
    const ok=res.filter(r=>r&&r.ok),bad=res.filter(r=>r&&!r.ok);
    AI.log.push({role:'assistant',text:yn==='no'?'Tamam, vazgeçtim; hiçbir şey kaydedilmedi.':(ok.length?'Tamamdır: '+ok.map(r=>r.msg).join('; ')+'.':'')+(bad.length?' Yapamadım: '+bad.map(r=>r.msg).join('; ')+'.':'')});
    aiDraw();kurtSpeak(AI.log[AI.log.length-1].text);return;
  }
  AI.req++;AI.log.push({role:'user',text});AI.busy=true;AI.after=null;aiDraw();
  try{
    if(aiOnline()){const ok=await aiOnlineAsk(text);if(!ok)aiOffline(text,true)}
    else aiOffline(text,false);
  }finally{
    AI.busy=false;aiDraw();
    const said=(AI.log.slice(mark).filter(m=>m.role==='assistant').pop()||{}).text||'';   // ara notlar değil, son yanıt okunur
    kurtSpeak(said);
    if(AI.after){const f=AI.after;AI.after=null;setTimeout(()=>{try{f()}catch(e){logErr(e)}},AI.voice?1500:900)}
  }
}
const TAB_TR={home:'Panel',stock:'Ürünler',tx:'İşlemler',cari:'Cari',report:'Raporlar',set:'Ayarlar'};
async function aiOnlineAsk(text){
  const mark=AI.msgs.length;
  const ctx='[Bugün: '+fmtDateTr(todayStr())+', '+new Date().toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'})+'] [Kip: '+(AI.voice?'sesli':'yazılı')+'] [Ekran: '+(TAB_TR[ui.tab]||ui.tab)+'] [Onaysız uygulama: '+(kurtAuto()?'açık':'kapalı')+']'+
    (AI.done.length?' [Önceki önerilerin sonucu: '+AI.done.join(' | ')+']':'')+(kurtPending().length?' [Onay bekleyen: '+kurtPending().map(k=>AI.props[k].title).join(' | ')+']':'');
  const done=AI.done.slice();AI.done=[];let wrote=false;const ran=[];
  AI.msgs.push({role:'user',content:ctx+' '+text});
  for(let turn=0;turn<10;turn++){
    let r;try{r=await S.ai({system:[{type:'text',text:AI_SYSTEM(),cache_control:{type:'ephemeral'}}],messages:AI.msgs,tools:AI_TOOLS})}catch(e){r={status:0,json:null}}
    if(r.status!==200){
      AI.msgs.length=mark;AI.done=done.concat(AI.done,ran);   // yarım kalan turu geçmişten çıkar (sonraki istek geçerli kalsın)
      // Kayıt / öneri zaten üretildiyse aynı cümle çevrimdışı ayrıştırıcıya verilmez (çift kayıt olur).
      AI.log.push({role:'err',text:((r.json&&r.json.error)||'Stok Kurdu Claude’a ulaşamadı.')+(wrote?' Yukarıdaki işlemler geçerli; yeniden söylemeyin.':' Çevrimdışı yanıt veriliyor.')});
      return wrote;
    }
    const m=r.json;AI.msgs.push({role:'assistant',content:m.content});   // içerik olduğu gibi (düşünme blokları dahil) geri gönderilir
    if(m.stop_reason==='refusal'){AI.log.push({role:'assistant',text:'Bu isteğe yanıt veremiyorum. Başka nasıl yardımcı olabilirim?'});return true}
    for(const b of m.content)if(b.type==='text'&&b.text.trim())AI.log.push({role:'assistant',text:b.text});
    if(m.stop_reason!=='tool_use'){if(m.stop_reason==='max_tokens')AI.log.push({role:'err',text:'Yanıt uzunluk sınırında kesildi.'});aiDraw();return true}
    const results=[];
    for(const b of m.content){
      if(b.type!=='tool_use')continue;
      let out,err=false;
      try{if(!b.input||typeof b.input!=='object')throw new Error('Geçersiz girdi');out=aiTool(b.name,b.input);if(out&&out.hata)err=true}catch(e){logErr(e);out={hata:String(e.message||e)};err=true}
      if(SSKurt.WRITE.includes(b.name)&&!err){wrote=true;if(out&&out.sonuc)ran.push(out.durum+': '+out.sonuc)}
      const x=b.input||{},det=x.arama||x.no||x.urun||x.cari||(x.ayar?x.ayar+' → '+x.deger:'')||(x.ekran?(SSKurt.SCREENS[x.ekran]||x.ekran):'')||x.model||'';
      AI.log.push({role:'tool',text:(AI_TOOL_L[b.name]||b.name)+(det?': '+det:'')+(err&&out.hata?' — '+out.hata:'')});
      if(out&&out.oneri_no)AI.log.push({role:'prop',id:out.oneri_no});
      results.push({type:'tool_result',tool_use_id:b.id,content:JSON.stringify(out),is_error:err});
    }
    AI.msgs.push({role:'user',content:results});aiDraw();
  }
  AI.log.push({role:'err',text:'İstek çok adım gerektirdi; daha dar bir şey deneyin.'});return true;
}
/** Çevrimdışı: önce ekran / ayar cümleleri, sonra satış ve ödeme komutları (öneri kartı), sonra kural tabanlı yanıt. */
function kurtOffline(text){
  const say=t=>AI.log.push({role:'assistant',text:t});
  if(window.SSKurt){
    const it=SSKurt.intent(text);
    if(it&&it.kind==='setting'){const v=SSKurt.setting(it.ayar,it.deger);if(v.ok&&!(v.ayar==='onaysiz'&&v.deger)){say('Tamam. '+kurtSetting(v.ayar,v.deger)+'.');return true}}
    if(it&&it.kind==='screen'){say((SSKurt.SCREENS[it.ekran]||'Ekran')+' açılıyor.');AI.after=()=>kurtScreen({ekran:it.ekran});return true}
  }
  if(!window.SSKomut)return false;
  const n=' '+SSKomut.norm(text)+' ',r=SSKomut.parse(text,vcCtx());
  const show=out=>{if(out.hata){say(out.hata+(out.adaylar?'\n'+out.adaylar.map(x=>'- '+(x.ad||x.cari)+(x.sku?' ('+x.sku+', stok '+fq(x.stok)+')':'')).join('\n'):''));return true}
    if(out.oneri_no)AI.log.push({role:'prop',id:out.oneri_no});
    say(/^Yapıldı/.test(out.durum||'')?'Tamamdır: '+out.sonuc+'.':/^Yapılamadı/.test(out.durum||'')?'Yapamadım: '+out.sonuc:'Onayınıza sundum; “evet” derseniz kaydederim.');return true};
  // Eşit uyan birden çok ürün / cari varsa seçim kullanıcıya bırakılır.
  if(r.kind==='sale'&&r.lines.length){const l=r.lines[0];let t=l.tie||[];const s=t.filter(k=>(IDX.tot[k]||0)>0);if(s.length)t=s;
    if(t.length>1)return show({hata:'Birden çok ürün uyuyor; hangisi?',adaylar:t.slice(0,6).map(k=>({sku:k,ad:label(D.items[k]),stok:IDX.tot[k]||0}))});
    if(t.length===1)l.sku=t[0]}
  if((r.kind==='payment'||r.kind==='collect')&&(r.partyTie||[]).length>1)return show({hata:'Birden çok cari uyuyor; hangisi?',adaylar:r.partyTie.slice(0,6).map(k=>({cari:partyName(k)}))});
  if(r.kind==='sale'&&r.lines.length&&/ (sat|sattim|sattik|satildi|satis|verdim|gitti)[ .,]/.test(n)&&!/ kaca /.test(n))
    {if(r.lines[0].price==null)say('Fiyat anlaşılmadı; liste fiyatı kullanıldı, onaylamadan önce kontrol edin.')}
  if(r.kind==='sale'&&r.lines.length&&/ (sat|sattim|sattik|satildi|satis|verdim|gitti)[ .,]/.test(n)&&!/ kaca /.test(n))
    return show(aiTool('satis_yap',{satirlar:r.lines.map(l=>({urun:l.sku,adet:l.q,fiyat:l.price})),odeme:r.pay||'nakit',mezat:r.chan==='mezat',musteri_adi:r.partyName||''}));
  if((r.kind==='payment'||r.kind==='collect')&&r.party&&r.amount)
    return show(aiTool(r.kind==='payment'?'odeme_yap':'tahsilat_al',{cari:r.party,tutar:r.amount,odeme_sekli:r.pay&&r.pay!=='acik'?r.pay:'nakit'}));
  // fiyat önerisi: "X kaça satmalıyım?"
  if(/ kaca (sat|ver)| fiyati? ne olmali| ne kadara sat/.test(n)){
    const m=SSKomut.matchItem(SSKomut.tokens(text.replace(/kaça.*$/i,'')),vcCtx().items);
    if(m){const f=aiTool('akilli_fiyat',{urun:m.sku});if(!f.hata){say('**'+f.urun+'**: '+(f.ornek_sayisi?'son satışlara göre '+cf0.format(f.alt)+' – '+cf0.format(f.ust)+' arası (orta '+cf0.format(f.orta)+', '+f.dayanak+')':'henüz satış yok; liste fiyatı '+cf0.format(f.liste_fiyati))+'. Zararsız en düşük fiyat '+cf0.format(f.zararsiz_en_dusuk)+'.'+(f.raf_onerisi?' '+f.raf_onerisi+'.':''));return true}}
  }
  // rafta bekleyenler
  if(/ (uzun sure|satilmiyor|satilmayan|rafta bekle|olu stok|bekleyen)/.test(n)){
    const r2x=aiTool('raf_onerileri',{});
    say(r2x.oneriler.length?'**Rafta bekleyenler** (bağlı para '+cf0.format(r2x.bagli_para)+')\n'+r2x.oneriler.slice(0,6).map(x=>'- '+x.urun+': '+x.oneri).join('\n'):'60 günden uzun süredir rafta bekleyen ürün yok.');return true;
  }
  if(r.kind==='query'&&(r.query==='borc'||r.query==='hedef'||(r.query==='stok'&&r.sku))){say(vcAnswer(r).replace(/<b>(.*?)<\/b>/g,'**$1**').replace(/<[^>]+>/g,''));return true}
  return false;
}
/** Çevrimdışı hızlı yanıt: aynı araçlarla, anahtar kelimeye göre. */
function aiOffline(text,fallback){
  if(kurtOffline(text))return;
  const n=' '+lc(text)+' ',say=t=>AI.log.push({role:'assistant',text:t});
  const days=/bugün/.test(n)?1:/dün/.test(n)?2:/hafta/.test(n)?7:/bu ay|ay /.test(n)?new Date().getDate():/yıl/.test(n)?365:(n.match(/(\d+)\s*gün/)||[])[1]?+(n.match(/(\d+)\s*gün/)[1]):30;
  const money=v=>cf0.format(v);
  if(/ne yapmal|öneri|oneri|öngörü|tavsiye|dikkat/.test(n)){const c=aiTool('ongoruler',{}).oneriler.slice(0,5);say('**Öncelikli konular**\n'+c.map(x=>'- **'+x.baslik+'** — '+x.aciklama).join('\n'));return}
  if(/tüken|bit(er|ecek|iyor|mek|ti)|azal|kritik|eksik/.test(n)){const s=aiTool('stok_durumu',{});say((s.yakinda_tukenecek.length?'**Yakında tükenecekler**\n'+s.yakinda_tukenecek.slice(0,8).map(x=>'- '+x.urun+': ~'+x.kalan_gun+' gün (tedarik '+x.tedarik_gun+' gün)').join('\n'):'Tedarik süresinden önce tükenecek ürün görünmüyor.')+(s.uyari.length?'\n\n**Stok uyarısındakiler ('+s.uyari.length+')**\n'+s.uyari.slice(0,8).map(x=>'- '+x.urun+': '+x.stok+' ('+x.durum+')').join('\n'):''));return}
  if(/çok sat|en çok|popüler|en iyi/.test(n)){const r=aiTool('cok_satanlar',{gun_sayisi:days,adet:5});say(r.urunler.length?'**Son '+r.gun+' günde en çok satanlar**\n'+r.urunler.map((x,i)=>(i+1)+'. '+x.urun+' — '+fq(x.adet)+' adet, '+money(x.net_ciro)).join('\n'):'Bu dönemde satış yok.');return}
  if(/borç|borc|alacak|bakiye|vade|cari|tahsil/.test(n)){
    const STOP=/^(borcu|borç|borc|borcum|borçlu|borclu|alacak|alacağım|alacağı|bakiye|bakiyesi|kadar|ne|nedir|vadesi|geçmiş|geçen|olan|kimin|var|mı|mi|mu|cari|carisi|müşteri|tedarikçi|tahsilat|hesabı|hesap|ödeme|toplam|bana|söyle|göster|durum|durumu)$/i;
    const words=text.replace(/[?.,!]/g,' ').split(/\s+/).map(w=>w.replace(/[’'](ın|in|un|ün|nın|nin|nun|nün|a|e|ya|ye|dan|den)$/i,'')).filter(w=>w.length>1&&!STOP.test(w));
    for(let k=words.length;k>=1;k--){for(let i=0;i+k<=words.length;i++){const q=words.slice(i,i+k).join(' ');const r=aiTool('cari_bul',{arama:q});if(r.sonuc&&r.sonuc.length&&r.sonuc.length<=3){say(r.sonuc.map(c=>'**'+c.cari+'** ('+c.tur+'): '+money(c.bakiye)+' '+c.durum.toLocaleLowerCase('tr-TR')+(c.vadesi_gecen>0?' · vadesi geçen '+money(c.vadesi_gecen):'')+(c.sonraki_vade?' · sonraki vade '+c.sonraki_vade:'')).join('\n'));return}}}
    const f=/vade/.test(n)?'vadesi_gecen':/alacaklı|borcum|borçluyuz|tedarik/.test(n)?'alacakli':'borclu',r=aiTool('cari_listesi',{filtre:f});
    say(r.cariler.length?'**'+(f==='vadesi_gecen'?'Vadesi geçen alacaklar':f==='alacakli'?'Borçlu olduğunuz cariler':'Size borçlu cariler')+'**\n'+r.cariler.slice(0,10).map(c=>'- '+c.cari+': '+money(c.bakiye)+(c.vadesi_gecen?' (vadesi geçen '+money(c.vadesi_gecen)+')':'')).join('\n'):'Bu durumda cari yok.');return}
  if(/ciro|satış|satis|kazan|kâr|kar |gelir|sattım/.test(n)){const r=aiTool('satis_ozeti',{gun_sayisi:days});const ch=r.onceki_donem_ciro?Math.round((r.ciro_kdv_dahil-r.onceki_donem_ciro)/Math.abs(r.onceki_donem_ciro)*100):null;
    say('**'+r.donem+'**\n- Ciro (KDV dahil): '+money(r.ciro_kdv_dahil)+(ch!=null?' ('+(ch>=0?'+':'')+ch+'% önceki döneme göre)':'')+'\n- Brüt kâr: '+money(r.brut_kar)+'\n- Satılan: '+fq(r.satilan_adet)+' adet, '+r.satis_fisi+' fiş'+(r.en_cok_satanlar.length?'\n- En çok ciro: '+r.en_cok_satanlar.slice(0,3).map(x=>x.urun).join(', '):''));return}
  if(/sipariş|siparis/.test(n)){const ro=C.reorder(D,IDX,Date.now()).filter(r=>r.sug>0);if(!ro.length){say('Şu an sipariş önerisi yok.');return}
    const bySup={};ro.forEach(r=>{(bySup[r.sup]||(bySup[r.sup]=[])).push(r)});
    say('**Sipariş önerisi**\n'+ro.slice(0,10).map(r=>'- '+label(r.it)+': '+fq(r.sug)+' adet').join('\n'));
    Object.keys(bySup).slice(0,3).forEach(s=>{const id='p'+uid();AI.props[id]={type:'po',sup:s,lines:bySup[s].map(r=>({sku:r.it.sku,q:r.sug})),note:'Stok Kurdu önerisi'};AI.log.push({role:'prop',id})});return}
  // Türkçe harfler JavaScript'in \b sınırına uymadığı için kelimeler boşluktan bölünüp tek tek ayıklanır.
  const PSTOP=/^(stok|stoğu|stokta|stoklarda|kaç|kac|tane|adet|var|mı|mi|mu|fiyat|fiyatı|fiyatı|ne|kadar|elimde|kaldı|kalan|ürün|ürünü|bana|söyle|göster)$/i;
  const pw=text.replace(/[?.,!]/g,' ').split(/\s+/).map(w=>w.replace(/[’'](ın|in|un|ün|nın|nin|nun|nün|dan|den|da|de)$/i,'')).filter(w=>w&&!PSTOP.test(w));
  let r={sonuc:[]};
  for(let k=pw.length;k>=1&&!r.sonuc.length;k--)for(let i=0;i+k<=pw.length;i++){const x=aiTool('urun_bul',{arama:pw.slice(i,i+k).join(' ')});if(x.sonuc&&x.sonuc.length){r=x;break}}
  if(r.sonuc&&r.sonuc.length){say(r.sonuc.slice(0,5).map(u=>'**'+u.ad+'** ('+u.sku+'): stok '+fq(u.stok)+' '+u.birim+', satış '+cf2.format(u.satis_fiyati_tl)+(u.tahmini_kalan_gun!=null&&u.gunluk_satis>0?', ~'+u.tahmini_kalan_gun+' günlük stok':'')).join('\n'));return}
  say((fallback?'':'Çevrimdışıyım; şunları anlarım:\n')+'- “'+SEK.of(D).soz+'”\n- “Toptancıya 50 bin ödedim”\n- “Bu ay ne kadar kâr ettim?”\n- “Kalan borcum ne kadar?”\n- “Hangi ürünler bitiyor?”\n- “Raporları aç”, “sade modu kapat”');
}
function aiProp(id){
  const p=AI.props[id];if(!p)return;
  if(p.type==='po'){closeSheet();ui.txmode='po';newDoc('po',{party:p.sup||'',note:p.note||'Stok Kurdu önerisi',lines:p.lines.map(l=>({sku:l.sku,q:l.q,price:defPrice(l.sku,'po','TRY'),vat:C.vatOf(D,l.sku),sn:[]}))});go('tx');toast('Sipariş taslağı açıldı; kontrol edip kaydedin.')}
}
/* ================= Stok Kurdu: kayıt yapan ve ayar / ekran değiştiren araçlar =================
 * Kayıt yapan her araç bir ÖNERİ kartı üretir (AI.props, type:'act'). Varsayılan: kullanıcı "Onayla" der / dokunur, kayıt
 * o zaman yapılır. Ayarlar → Stok Kurdu → "Onaysız uygulasın" açıksa kayıt hemen yapılır, bildirimde "Geri al" çıkar
 * (belge iptali her zaman onay ister). Ayar ve ekran araçları hemen uygulanır. Hepsi programın kendi kayıt yollarını
 * (saveDoc, K.makeSlip, postMoves, K.makePlan …) kullanır; doğrulamalar ve denetim kaydı aynıdır. */
const KURT_AUTO='hmstock-kurt-onaysiz',KURT_TTS='hmstock-kurt-ses';
const kurtAuto=()=>{try{return localStorage.getItem(KURT_AUTO)==='1'}catch(e){return false}};
const kurtTts=()=>{try{return localStorage.getItem(KURT_TTS)!=='0'}catch(e){return true}};
function kurtPref(k,on){try{if(k===KURT_AUTO){if(on)localStorage.setItem(k,'1');else localStorage.removeItem(k)}else{if(on)localStorage.removeItem(k);else localStorage.setItem(k,'0')}}catch(e){}}
const KURT_SVG='<svg viewBox="0 0 32 32" class="kurt-i" aria-hidden="true"><path class="k-f" d="M6 2.5l5.6 8h8.8L26 2.5l1.2 11.3 3.3 4.2-6.2 2.6-5 8.4h-6.6l-5-8.4-6.2-2.6 3.3-4.2z"/><path class="k-l" d="M9.8 14.6l3.4 1.6M22.2 14.6l-3.4 1.6M16 18.5v6.3M14.3 25.5h3.4L16 27.4z"/></svg>';
const PAY_TR={nakit:'Nakit',kart:'Kart',havale:'Havale / EFT',acik:'Veresiye'};
/** Ürün çözümleme: SKU, barkod, ad / marka / renk sözcükleri. Satışta stokta olan tercih edilir. */
function kurtItem(q,sale){
  q=String(q==null?'':q).trim();if(!q)return {err:'Ürün belirtilmedi.'};
  if(D.items[q])return {sku:q};
  const bc=IDX.byCode[lc(q)];if(bc&&D.items[bc])return {sku:bc};
  const n=norm(q);let m=IDX.list.filter(it=>norm(IDX.s[it.sku]).includes(n));
  if(!m.length){const ws=n.split(/\s+/).filter(w=>w.length>1);if(ws.length)m=IDX.list.filter(it=>{const s=norm(IDX.s[it.sku]);return ws.every(w=>s.includes(w))})}
  if(!m.length&&window.SSKomut){const r=SSKomut.matchItem(SSKomut.tokens(q),vcCtx().items);if(r){if(r.tie.length===1&&!r.miss)return {sku:r.sku};return {err:'“'+q+'” tam eşleşmedi; hangisi olduğunu kullanıcıya sor.',adaylar:r.tie.slice(0,6).map(k=>({sku:k,ad:label(D.items[k]),stok:IDX.tot[k]||0}))}}}
  if(m.length>1){const a=m.filter(it=>it.active!==false);if(a.length)m=a}
  if(m.length>1&&sale){const s=m.filter(it=>(IDX.tot[it.sku]||0)>0);if(s.length)m=s}
  if(m.length===1)return {sku:m[0].sku};
  if(!m.length)return {err:'“'+q+'” adlı ürün bulunamadı.'};
  return {err:'“'+q+'” birden çok ürüne uyuyor; hangisi olduğunu kullanıcıya sor.',adaylar:m.slice(0,6).map(it=>({sku:it.sku,ad:label(it),stok:IDX.tot[it.sku]||0}))};
}
function partyFind(q){const n=norm(q);if(!n)return [];return Object.values(D.parties).filter(p=>norm(p.name+' '+(p.phone||'')+' '+phoneKey(p.phone)).includes(n))}
/** Cari çözümleme: tam ad, içeren ad, sözcüklerin hepsi; kinds verilirse o türler öne alınır. */
function kurtParty(q,kinds){
  q=String(q||'').trim();if(!q)return {err:'Cari belirtilmedi.'};
  if(D.parties[q])return {id:q};
  const n=norm(q),all=Object.values(D.parties);
  let m=all.filter(p=>norm(p.name)===n);
  if(!m.length)m=partyFind(q);
  if(!m.length){const ws=n.split(/\s+/).filter(w=>w.length>2);if(ws.length)m=all.filter(p=>{const s=norm(p.name);return ws.every(w=>s.includes(w.slice(0,Math.max(3,w.length-3))))})}
  if(m.length>1&&kinds){const k=m.filter(p=>p.kind===kinds[0]);if(k.length)m=k}
  if(m.length===1)return {id:m[0].id};
  if(!m.length)return {err:'“'+q+'” adlı cari bulunamadı.'};
  return {err:'“'+q+'” birden çok cariye uyuyor; hangisi?',adaylar:m.slice(0,6).map(p=>({cari:p.name,tur:kindL(p.kind)}))};
}
const kurtHata=r=>Object.assign({hata:r.err},r.adaylar?{adaylar:r.adaylar}:{});
/** Öneri kartı. o: {tool, title, rows[], run()→{ok,msg}, edit?(), risky?} */
function kurtProp(o){
  // aynı türden bekleyen öneri varsa yenisi onun yerini alır ("evet ama fiyat 13 bin olsun")
  kurtPending().forEach(k=>{const q=AI.props[k];if(q.tool===o.tool&&(q.req!==AI.req||q.title===o.title)){q.st='no';q.msg='Yenisiyle değiştirildi';AI.done.push('Yenisiyle değiştirildi, kaydedilmedi: '+q.title)}});
  const id='k'+uid();AI.props[id]=Object.assign({type:'act',st:'wait',req:AI.req},o);
  if(kurtAuto()&&!o.risky){const r=kurtRun(id,true);return {durum:r.ok?'Yapıldı':'Yapılamadı',sonuc:r.msg,oneri_no:id}}
  return {durum:'Kullanıcının onayına sunuldu; kayıt henüz yapılmadı. Kullanıcı "evet / onayla" derse ya da düğmeye basarsa yapılır.',oneri_no:id,ozet:o.title,ayrinti:o.rows};
}
function kurtRun(id,inline){
  const p=AI.props[id];if(!p||p.type!=='act')return {ok:false,msg:'Öneri bulunamadı.'};
  if(p.st==='done')return {ok:true,msg:p.msg};
  if(!can('asistan')){toast(noPerm());return {ok:false,msg:noPerm()}}
  let r;try{r=p.run()||{ok:false,msg:'Yapılamadı.'}}catch(e){logErr(e);r={ok:false,msg:String(e&&e.message||e)}}
  p.st=r.ok?'done':'fail';p.msg=r.msg;
  if(!inline)AI.done.push((r.ok?'Yapıldı: ':'Yapılamadı: ')+p.title+' — '+r.msg);
  aiDraw();return r;
}
function kurtNo(id){const p=AI.props[id];if(!p||p.st!=='wait')return;p.st='no';AI.done.push('Kullanıcı vazgeçti: '+p.title);aiDraw()}
function kurtEdit(id){const p=AI.props[id];if(!p||!p.edit)return;if(p.st==='wait')p.st='no';closeSheet();setTimeout(()=>{try{p.edit()}catch(e){logErr(e)}},380)}
const kurtPending=()=>Object.keys(AI.props).filter(id=>{const p=AI.props[id];return p.type==='act'&&p.st==='wait'});
/** Kurt'un açtığı fiş, kullanıcının yarım bıraktığı fişi bozmasın: işten sonra eski fiş geri konur. */
function kurtWithDoc(build,fn){const prev=doc;build();try{return fn()}finally{if(prev&&prev.lines&&prev.lines.length)doc=prev}}

const KURT_FN={
  /* ----- okuma ----- */
  borc_durumu(){
    const o=debtOv(),now=Date.now();
    if(!(o.incurred>0))return {not:'Kayıtlı borç yok. Borç, tedarikçinin açılış bakiyesi ya da açık hesap mal kabulle girilir.'};
    return {toplam_borc:o.incurred,odenen:o.paid,kalan:o.remaining,kapanma_yuzdesi:Math.round(o.pct*1000)/10,aylik_odeme_hizi:cleanNum(o.pace||0),
      tahmini_bitis:o.payoff?new Intl.DateTimeFormat('tr-TR',{month:'long',year:'numeric'}).format(o.payoff):null,kalan_ay:o.monthsLeft==null?null:Math.round(o.monthsLeft*10)/10,kur_farki:o.fxDiff||0,
      cariler:o.parties.map(x=>({cari:partyName(x.pid),kalan:x.remaining})),
      sirada_taksitler:K.planList(D).filter(p=>p.st!=='odendi').slice(0,6).map(p=>({tarih:fmtDateTr(dayKey(p.due)),cari:partyName(p.party),tutar:p.amt,gecikti:p.due<now}))};
  },
  hedef(){
    const g=salesTgt(Date.now());if(!g)return {not:'Bu ay için hedef hesaplanamadı (kalan borç ya da ödeme planı yok).'};
    return {bu_ay_odenmesi_gereken:g.target,urun_basi_kar:cleanNum((g.unit&&g.unit.v)||0),gereken_adet:g.units,satilan_adet:g.sold,kalan_adet:g.left,kazanilan_kar:cleanNum(g.earned||0),kalan_kar:g.profitLeft,kalan_gun:g.daysLeft,haftada_adet:g.perWeek,tamamlandi:g.done};
  },
  akilli_fiyat(a){
    const r=kurtItem(a.urun);if(r.err)return kurtHata(r);
    const it=D.items[r.sku],b=BR.priceBand(C,D,IDX,r.sku,{typeOf:typeOfIt})||{},adv=(BR.agingAdvice(C,D,IDX,Date.now(),advOpt())||[]).find(x=>x.it.sku===r.sku);
    return {urun:label(it),sku:r.sku,stok:IDX.tot[r.sku]||0,liste_fiyati:C.listPriceTRY(D,r.sku).sell,mezat_urunu:!!it.flex,alt:b.lo,orta:b.mid,ust:b.hi,
      dayanak:{urun:'bu ürünün satışları',marka:'aynı markanın satışları',tur:'aynı türün satışları',liste:'liste fiyatı (satış yok)',yok:'veri yok'}[b.src]||'',ornek_sayisi:b.n||0,
      zararsiz_en_dusuk:Math.round(b.floor||0),uyari:b.under?'aralığın alt ucu zarar ettirir':null,raf_onerisi:adv?adv.text:null};
  },
  satis_zamanlari(){
    const t=BR.bestTimes(C,D,IDX,Date.now(),180);
    return {satis_sayisi:t.n,guvenilir:t.enough,en_iyi:t.best?t.best.day+' '+t.best.slot:null,en_cok_gun:t.topDay?t.topDay.l:null,en_az_gun:t.lowDay?t.lowDay.l:null,
      gunler:t.day.map(d=>({gun:d.l,satis:d.n,tutar:d.amt})),dilimler:t.slot.map(s=>({dilim:s.l,satis:s.n,tutar:s.amt}))};
  },
  raf_onerileri(){
    const l=BR.agingAdvice(C,D,IDX,Date.now(),advOpt())||[];
    return {toplam:l.length,bagli_para:Math.round(l.reduce((s,x)=>s+x.val,0)),oneriler:l.slice(0,10).map(x=>({urun:label(x.it),sku:x.it.sku,rafta_gun:x.idle,bagli_para:Math.round(x.val),eylem:x.act,oneri:x.text}))};
  },
  simulasyon(a){
    const b=simBase();if(!(b.rem>0))return {not:'Kalan borç yok.'};
    const S0=b.units*b.profit*b.share,k=S0>0&&b.pace>0?b.pace/S0:1,num=(v,d)=>v==null||v===''||isNaN(+v)?d:+v;
    const s={units:Math.max(0,num(a.ayda_adet!=null?a.ayda_adet:a.ayda_saat,b.units)),priceDelta:num(a.fiyat_farki,0),share:Math.min(1,Math.max(0,num(a.borca_pay,b.share))),extra:Math.max(0,num(a.ek_odeme,0))};
    const base=BR.simulate(b.rem,{units:1,profit:b.pace,share:1},b.now),sc=BR.simulate(b.rem,{units:s.units,profit:b.profit,priceDelta:s.priceDelta,vat:b.vat,share:s.share*k,extra:s.extra},b.now);
    const mon=t=>t?new Intl.DateTimeFormat('tr-TR',{month:'long',year:'numeric'}).format(t):null;
    return {kalan_borc:b.rem,bugun:{ayda_adet:b.units,urun_basi_kar:cleanNum(b.profit),aylik_odeme:cleanNum(b.pace),bitis:base.months==null?'bitmiyor':mon(base.end),ay:base.months},
      senaryo:{ayda_adet:s.units,fiyat_farki:s.priceDelta,borca_pay:s.share,ek_odeme:s.extra,aylik_odeme:sc.monthly,bitis:sc.months==null?'bitmiyor (aylık ödeme borcu 20 yılda kapatmaya yetmiyor)':mon(sc.end),ay:sc.months},
      fark_ay:base.months!=null&&sc.months!=null?base.months-sc.months:null};
  },
  ay_ozeti(a){
    const ym=/^\d{4}-\d{2}$/.test(a.ay||'')?a.ay:ymOf(Date.now()),s=storyData(ym);
    if(!s)return {hata:'Bu ay için özet yok ('+ym+').'};
    const pc=v=>v==null?null:Math.round(v*100);
    return {ay:ym,devam_ediyor:s.partial,ciro:s.sales.gross,kar:s.sales.profit,satilan_adet:s.sales.cnt,satis_fisi:s.sales.docs,
      onceki_ay:{ciro:s.prev.gross,kar:s.prev.profit,adet:s.prev.cnt},ciro_degisim_yuzde:pc(s.change.gross),kar_degisim_yuzde:pc(s.change.profit),
      en_cok_satan:s.top?{urun:itemLabel(s.top.sku),adet:s.top.q}:null,en_buyuk_satis:s.best?{belge:s.best.no,tutar:s.best.amt}:null,en_iyi_gun:s.bestDay?{gun:s.bestDay.day,tutar:s.bestDay.amt}:null,
      borc:s.debt?{bu_ay_odenen:s.debt.paid,ay_basi_kapanan_yuzde:pc(s.debt.pctStart),ay_sonu_kapanan_yuzde:pc(s.debt.pctEnd),kalan:s.debt.remaining}:null,
      gelecek_ay_taksit:s.next?{adet:s.next.n,tutar:s.next.amt}:null};
  },
  ayarlar(){
    const sl=window.SSVitrin&&SSVitrin.slides?SSVitrin.slides():{},du=window.SSDuyu?SSDuyu.get():{};
    return {tema:{dark:'gece',light:'gumus',auto:'sistem'}[getTheme()],saate_gore_renk:window.SSFaz?SSFaz.on():null,ses:!!du.ses,titresim:!!du.tit,
      sade_mod:document.documentElement.classList.contains('calm'),yazi_boyutu:{n:'normal',b:'buyuk',xb:'cok_buyuk'}[fontSz()],vitrin_slayt:!!sl.on,vitrin_fiyat:!!sl.price,
      imlec:brandCursor(),yildiz_izi:window.SSTrail?SSTrail.enabled():false,sesli_yanit:kurtTts(),onaysiz:kurtAuto(),firma_adi:D.cfg.company||'',varsayilan_kdv:D.cfg.vatDefault,tedarik_gun:D.cfg.leadDefault,
      claude_bagli:aiOnline(),degistirilebilir:Object.keys(SSKurt.SETTINGS)};
  },
  /* ----- kayıt ----- */
  satis_yap(a){
    if(!can('islem.satis'))return {hata:noPerm()};
    const lines=[],warn=[];
    for(const l of a.satirlar||[]){
      const r=kurtItem(l.urun,true);if(r.err)return kurtHata(r);
      const it=D.items[r.sku],q=!(+l.adet>0)?1:it.serial?Math.max(1,Math.round(+l.adet)):+l.adet,lp=defPrice(r.sku,'sale','TRY');
      const price=+l.fiyat>0?+l.fiyat:+lp||0;
      if(it.flex&&!(+l.fiyat>0))return {hata:label(it)+' mezat / pazarlık ürünü: satış fiyatını kullanıcıya sor.'};
      if(!(price>0))return {hata:label(it)+' için liste fiyatı yok; satış fiyatını sor.'};
      if((IDX.tot[r.sku]||0)<q)warn.push(label(it)+' stokta '+fq(IDX.tot[r.sku]||0)+' adet görünüyor');
      if(it.flex&&it.floor>0&&price<it.floor)warn.push(label(it)+' taban fiyatın ('+cf0.format(it.floor)+') altında');
      lines.push({sku:r.sku,q,price,serial:!!it.serial});
    }
    if(!lines.length)return {hata:'Satılan ürün belirtilmedi.'};
    const pay=PAY_TR[a.odeme]?a.odeme:'nakit',mezat=!!a.mezat||lines.every(l=>D.items[l.sku].flex)&&a.mezat!==false&&!!a.mezat_masrafi,fee=mezat&&+a.mezat_masrafi>0?+a.mezat_masrafi:0;
    let party='',cname=String(a.musteri_adi||'').trim(),cphone=String(a.musteri_tel||'').trim();
    if(cname&&!cphone){const p=kurtParty(cname,['cus']);if(p.id&&D.parties[p.id].kind==='cus'){party=p.id;cname=D.parties[p.id].name}}
    if(pay==='acik'&&!party&&(!cname||phoneKey(cphone).length<10))return {hata:'Veresiye satış için müşterinin adı soyadı ve telefonu gerekli (kayıtlı müşteriyse adı yeter). Kullanıcıya sor.'};
    const total=lines.reduce((s,l)=>s+l.q*l.price,0);
    const build=()=>{newDoc('sale',{chan:mezat?'mezat':'',pay,party,cname:party?'':cname,cphone:party?'':cphone,note:a.not||'',fee:fee?numIn(fee):''});
      lines.forEach(l=>doc.lines.push({sku:l.sku,q:l.serial?0:l.q,price:l.price,vat:C.vatOf(D,l.sku),sn:[]}))};
    const serial=lines.some(l=>l.serial);
    return kurtProp({tool:'satis_yap',title:'Satış: '+lines.map(l=>itemLabel(l.sku)+(l.q!==1?' × '+fq(l.q):'')).join(', '),
      rows:['Tutar '+cf0.format(total)+' · '+PAY_TR[pay]+(mezat?' · mezat'+(fee?' (masraf '+cf0.format(fee)+')':''):''),cname||party?'Müşteri: '+(party?partyName(party):cname)+(cphone?' · '+cphone:''):'',serial?'Seri numaralı ürün: fiş açılır, seri numarasını okutup kaydedersiniz.':''].concat(warn).filter(Boolean),
      run:()=>{
        if(serial){build();closeSheet();setTimeout(qsOpen,380);return {ok:true,msg:'Fiş açıldı; seri numarasını okutup kaydedin.'}}
        const no=C.peekDocNo(D,'sale');
        return kurtWithDoc(build,()=>{
          ui.kurtQuiet=true;try{saveDoc()}finally{ui.kurtQuiet=false}
          const d=Object.values(D.docs).find(x=>x.no===no&&x.kind==='sale');
          if(!d)return {ok:false,msg:doc.err||'Kaydedilemedi.'};
          toastAct(no+' kaydedildi','Geri al',()=>{voidDoc(d.id,'Stok Kurdu ile geri alındı',true);toast(no+' iptal edildi')});
          return {ok:true,msg:no+' kaydedildi · '+cf0.format(C.docTotals(d).gross)};
        });
      },
      edit:()=>{build();qsOpen()}});
  },
  odeme_yap(a){return kurtSlip('ode',a)},
  tahsilat_al(a){return kurtSlip('tah',a)},
  urun_ekle(a){
    if(!can('urun'))return {hata:noPerm()};
    const model=String(a.model||'').trim();if(!model)return {hata:'Model adı gerekli.'};
    const brand=String(a.marka||'').trim(),renk=String(a.renk||'').trim(),cat=String(a.kategori||'').trim()||(MOD('saat')?'Saat':'Genel'),beden=String(a.cap||a.beden||'').trim();
    const buy=Math.max(0,+a.alis||0),sell=Math.max(0,+a.satis||0),flex=!!a.mezat,floor=Math.max(0,+a.taban||0),q=Math.max(0,Math.round(+a.stok||0)),min=Math.max(0,+a.stok_uyarisi||0);
    if(!flex&&!(sell>0))return {hata:'Satış fiyatını sor'+(MOD('mezat')?' (ya da mezat ürünü olarak ekle)':'')+'.'};
    let sup='';if(a.tedarikci){const p=kurtParty(a.tedarikci,['sup']);if(p.err)return kurtHata(p);sup=p.id}
    const dupe=IDX.list.find(it=>norm(it.model)===norm(model)&&norm(it.brand)===norm(brand)&&norm(it.renk)===norm(renk));
    const sku=autoSku(brand,model,renk);
    return kurtProp({tool:'urun_ekle',title:'Yeni ürün: '+[brand,model,renk].filter(Boolean).join(' '),
      rows:['Stok kodu '+sku+(beden?' · '+beden:'')+' · '+cat,(buy?'Alış '+cf0.format(buy)+' · ':'')+(flex?'Mezat · pazarlık'+(floor?' (taban '+cf0.format(floor)+')':''):'Satış '+cf0.format(sell)),
        q?'Stok '+fq(q)+' adet'+(sup?' · '+partyName(sup)+' borcuna yazılır ('+cf0.format(q*buy)+')':' (açılış stoğu)'):'Stok 0',dupe?'Benzer kart var: '+dupe.sku:''].filter(Boolean),
      run:()=>itemDirect({sku:autoSku(brand,model,renk),model,brand,cat,beden,renk,buy,sell,flex,floor,q,min,sup}),
      edit:()=>{formSheet(null);setTimeout(()=>{const f=(id,v)=>{const e=$(id);if(e&&v!=null&&v!=='')e.value=v};f('#f-model',model);f('#f-brand',brand);f('#f-cat',cat);f('#f-renk',renk);f('#f-beden',beden);f('#f-buy',buy?numIn(buy):'');f('#f-sell',sell?numIn(sell):'');f('#f-q0',q||'');
        if(flex){const b=document.querySelector('[data-a="fflex"][data-v="1"]');if(b)b.click();f('#f-floor',floor?numIn(floor):'')}},60)}});
  },
  urun_guncelle(a){
    if(!can('urun'))return {hata:noPerm()};
    const r=kurtItem(a.urun);if(r.err)return kurtHata(r);
    const sku=r.sku,it=D.items[sku],p=D.prices[sku]||{buy:0,sell:0,cur:'TRY'},ch=[],pi={},pp={};
    const str=(k,f,l)=>{if(a[k]!=null&&String(a[k]).trim()!==''&&String(a[k]).trim()!==String(it[f]||'')){pi[f]=String(a[k]).trim();ch.push(l+': '+(it[f]||'—')+' → '+pi[f])}};
    str('model','model','Model');str('marka','brand','Marka');str('kategori','cat','Kategori');str('renk','renk','Renk');str(a.cap!=null?'cap':'beden','beden',SEK.fields(D).beden[0]);
    const cur=p.cur||'TRY',money=v=>cur==='TRY'?cf0.format(v):cfx(v,cur);
    if(a.alis!=null&&+a.alis>=0&&+a.alis!==+p.buy){pp.buy=+a.alis;ch.push('Alış: '+money(p.buy)+' → '+money(pp.buy))}
    if(a.satis!=null&&+a.satis>=0&&+a.satis!==+p.sell){pp.sell=+a.satis;ch.push('Satış: '+money(p.sell)+' → '+money(pp.sell))}
    if(a.mezat!=null&&!!a.mezat!==!!it.flex){pi.flex=!!a.mezat;ch.push(a.mezat?'Fiyat türü: mezat · pazarlık':'Fiyat türü: sabit fiyat')}
    if(a.taban!=null&&+a.taban>=0&&+a.taban!==+(it.floor||0)){pi.floor=+a.taban;ch.push('Taban fiyat: '+cf0.format(+(it.floor||0))+' → '+cf0.format(pi.floor))}
    if(a.stok_uyarisi!=null&&+a.stok_uyarisi>=0&&+a.stok_uyarisi!==+(it.min||0)){pi.min=+a.stok_uyarisi;ch.push('Stok uyarısı: '+fq(+(it.min||0))+' → '+fq(pi.min))}
    if(a.aktif!=null&&!!a.aktif!==(it.active!==false)){pi.active=!!a.aktif;ch.push(a.aktif?'Satışa açılır':'Satıştan kaldırılır (pasif)')}
    if(!ch.length)return {durum:'Değişiklik yok; kart zaten böyle.',urun:label(it)};
    if(pi.flex===false&&!((pp.sell!=null?pp.sell:+p.sell)>0))return {hata:'Sabit fiyata geçerken satış fiyatı da gerekli.'};
    return kurtProp({tool:'urun_guncelle',title:'Ürün kartı: '+label(it),rows:ch,
      run:()=>{
        const o=D.items[sku],op=D.prices[sku];if(!o)return {ok:false,msg:'Ürün bulunamadı.'};
        const prevI=Object.assign({},o),prevP=op?Object.assign({},op):null;
        const ni=Object.assign({},o,pi);if(ni.flex===false){delete ni.flex;delete ni.floor}if(ni.floor===0)delete ni.floor;
        D.items[sku]=ni;D.prices[sku]=Object.assign({buy:0,sell:0,cur:'TRY'},op||{},pp);
        audit('Ürün güncellendi',sku,ch.join('; ')+' · Stok Kurdu');changed(null);
        toastAct('Ürün güncellendi: '+sku,'Geri al',()=>{D.items[sku]=prevI;if(prevP)D.prices[sku]=prevP;audit('Ürün güncellemesi geri alındı',sku,'');changed(null);toast('Geri alındı')});
        return {ok:true,msg:sku+' güncellendi'};
      },
      edit:()=>formSheet(sku)});
  },
  stok_duzelt(a){
    if(!can('islem.depo'))return {hata:noPerm()};
    const r=kurtItem(a.urun);if(r.err)return kurtHata(r);
    const sku=r.sku,it=D.items[sku],cur=IDX.tot[sku]||0,to=Math.round(+a.yeni_stok);
    if(!(to>=0))return {hata:'Yeni stok 0 ya da daha büyük bir sayı olmalı.'};
    if(to===cur)return {durum:'Stok zaten '+fq(cur)+' adet; değişiklik gerekmiyor.'};
    if(it.serial)return {hata:'Seri takipli ürün: sayım seri numarasıyla yapılır. ekran_ac ile "sayim" ekranını açabilirsin.'};
    return kurtProp({tool:'stok_duzelt',title:'Sayım düzeltmesi: '+label(it),rows:['Stok '+fq(cur)+' → '+fq(to)+' adet ('+(to>cur?'+':'')+fq(to-cur)+')',a.neden?'Neden: '+a.neden:''].filter(Boolean),
      run:()=>{const d=to-(IDX.tot[sku]||0);if(!d)return {ok:true,msg:'Stok zaten '+fq(to)};
        const e=postMoves([{ty:'adj',sku,q:d,rs:'Periyodik sayım',nt:(a.neden||'')+(a.neden?' · ':'')+'Stok Kurdu'}]);
        if(e)return {ok:false,msg:e};audit('Stok düzeltildi',sku,fq(to-d)+' → '+fq(to)+' · Stok Kurdu');return {ok:true,msg:label(it)+' stoğu '+fq(to)+' adet'}},
      edit:()=>{tx.sku=sku;tx.sn=[];tx.type='adj';tx.err='';ui.txmode='single';go('tx')}});
  },
  belge_iptal(a){
    const no=String(a.no||'').trim().toUpperCase(),why=String(a.neden||'').trim()||'Stok Kurdu ile iptal';
    const d=Object.values(D.docs).find(x=>x.no===no);
    if(d){
      if(!can('islem.iptal'))return {hata:noPerm()};
      if(d.kind==='po')return {hata:'Sipariş iptali belge ekranından yapılır.'};
      if(d.status==='void')return {hata:no+' zaten iptal edilmiş.'};
      const t=C.docTotals(d);
      return kurtProp({tool:'belge_iptal',risky:true,title:'İptal: '+no+' ('+DOC_KINDS[d.kind].l+')',rows:[fq(t.qty)+' adet · '+cfx(t.gross,d.cur)+(d.party?' · '+partyName(d.party):''),'Neden: '+why,'Ters kayıt yapılır; stok ve ciro geri alınır.'],
        run:()=>{const e=voidDoc(d.id,why,true);return e?{ok:false,msg:e}:{ok:true,msg:no+' iptal edildi'}},edit:()=>docSheet(d.id)});
    }
    const s=(D.cari||[]).find(x=>x.no===no);
    if(s){
      if(!can('cari'))return {hata:noPerm()};
      if(s.status==='void')return {hata:no+' zaten iptal edilmiş.'};
      return kurtProp({tool:'belge_iptal',risky:true,title:'İptal: '+no+' ('+K.KINDS[s.kind].l+')',rows:[partyName(s.party)+' · '+cf2.format(s.amt),'Neden: '+why],
        run:()=>{const r=K.voidSlip(D,s.id,why);if(r.err)return {ok:false,msg:r.err};audit('Cari fişi iptal edildi',s.no,partyName(s.party)+' · '+cf2.format(s.amt)+' · '+why);changed(null);
          toastAct(no+' iptal edildi','Geri al',()=>undoUnvoid(s.id));return {ok:true,msg:no+' iptal edildi'}},edit:()=>slipView(s.id)});
    }
    return {hata:'Belge bulunamadı: '+no};
  },
  odeme_plani_ekle(a){
    if(!can('cari'))return {hata:noPerm()};
    let pid='';
    if(a.cari){const p=kurtParty(a.cari,['sup']);if(p.err)return kurtHata(p);pid=p.id}
    else{const o=debtOv();pid=(o.parties.find(x=>x.remaining>0)||{}).pid||((debtParties()[0]||{}).id)||''}
    if(!pid)return {hata:'Borçlu olunan cari yok; önce borcu girin.'};
    const amt=r2(+a.tutar),n=Math.max(1,Math.min(120,Math.round(+a.taksit||1))),every=[1,2,3].includes(+a.aralik_ay)?+a.aralik_ay:1;
    if(!(amt>0))return {hata:'Tutar geçersiz.'};
    const ds=/^\d{4}-\d{2}-\d{2}$/.test(a.ilk_tarih||'')?a.ilk_tarih:todayStr(),first=dayBounds(ds)[0]+12*36e5,note=String(a.aciklama||'');
    const mk=()=>n===1?K.makePlan(D,{party:pid,note,amt,due:first}):K.makeSchedule(D,{party:pid,note,total:amt,count:n,every,first});
    const r=mk();if(r.err)return {hata:r.err};
    const it=r.items||[r.item],last=it[it.length-1];
    return kurtProp({tool:'odeme_plani_ekle',title:'Ödeme planı: '+partyName(pid),rows:[it.length>1?it.length+' taksit × '+cf2.format(it[0].amt)+(every>1?' · '+every+' ayda bir':' · her ay'):'Tek ödeme '+cf2.format(last.amt),'İlk '+dfl.format(it[0].due)+(it.length>1?' · son '+dfl.format(last.due):''),note?'Not: '+note:''].filter(Boolean),
      run:()=>{const x=mk();if(x.err)return {ok:false,msg:x.err};const L=x.items||[x.item];D.plan=D.plan||[];L.forEach(p=>D.plan.push(p));const ids={};L.forEach(p=>{ids[p.id]=1});
        audit('Ödeme planı eklendi',partyName(pid),L.length+' taksit · '+cf2.format(amt)+' · Stok Kurdu');changed(null);
        toastAct(L.length>1?L.length+' taksit plana eklendi':'Ödeme plana eklendi','Geri al',()=>{D.plan=D.plan.filter(p=>!ids[p.id]||p.slip);audit('Ödeme planı geri alındı',partyName(pid),L.length+' taksit');changed(null);toast('Plan geri alındı')});
        return {ok:true,msg:L.length+' taksit plana eklendi'}},
      edit:()=>planSheet(pid)});
  },
  /* ----- denetim ----- */
  ayar_degistir(a){
    const v=SSKurt.setting(a.ayar,a.deger);if(!v.ok)return {hata:v.err};
    if(v.ayar==='onaysiz'&&v.deger)return {hata:'Onaysız uygulamayı yalnızca kullanıcı Ayarlar → Stok Kurdu bölümünden açabilir.'};
    if(['firma_adi','varsayilan_kdv','tedarik_gun'].includes(v.ayar)&&!can('ayarlar'))return {hata:noPerm()};
    return {durum:'Yapıldı',sonuc:kurtSetting(v.ayar,v.deger)};
  },
  ekran_ac(a){
    const e=a.ekran;if(!SSKurt.SCREENS[e])return {hata:'Bilinmeyen ekran: '+e};
    if(e==='urun_karti'){const r=kurtItem(a.urun);if(r.err)return kurtHata(r);a=Object.assign({},a,{urun:r.sku})}
    if(e==='cari_karti'){const r=kurtParty(a.cari);if(r.err)return kurtHata(r);a=Object.assign({},a,{cari:r.id})}
    const tabOf={panel:'home',urunler:'stock',islemler:'tx',belgeler:'tx',sayim:'tx',cari:'cari',raporlar:'report',ayarlar:'set',saglik:'set',yedek:'set'}[e];
    if(tabOf&&!canTab(tabOf))return {hata:noPerm()};
    AI.after=()=>kurtScreen(a);
    return {durum:'Açılıyor',ekran:SSKurt.SCREENS[e]};
  }
};
function kurtSlip(kind,a){
  if(!can(kind==='tah'?'cari.tahsilat':'cari'))return {hata:noPerm()};
  const p=kurtParty(a.cari,kind==='ode'?['sup','cus']:['cus','sup']);if(p.err)return kurtHata(p);
  const pid=p.id,amt=r2(+a.tutar);if(!(amt>0))return {hata:'Tutar geçersiz.'};
  const method=K.METHODS[a.odeme_sekli]?a.odeme_sekli:'nakit',note=String(a.aciklama||'');
  const bal=(K.balances(D)[pid]||{bal:0}).bal,after=r2(kind==='ode'?bal+amt:bal-amt);
  const L=kind==='ode'?'Ödeme (para ödedim)':'Tahsilat (para aldım)';
  return kurtProp({tool:kind==='ode'?'odeme_yap':'tahsilat_al',title:L+': '+partyName(pid)+' · '+cf2.format(amt),
    rows:[K.METHODS[method]+(note?' · '+note:''),'Bakiye '+cf2.format(Math.abs(bal))+' '+BAL_L[balSide(bal)].toLocaleLowerCase('tr-TR')+' → '+cf2.format(Math.abs(after))+' '+BAL_L[balSide(after)].toLocaleLowerCase('tr-TR')],
    run:()=>slipDirect(kind,pid,amt,method,note),
    edit:()=>{slipSheet(kind,pid);setTimeout(()=>{const x=$('#s-amt');if(x){x.value=numIn(amt);syncSlip()}const b=document.querySelector('[data-a="smethod"][data-v="'+method+'"]');if(b)b.click();const n=$('#s-note');if(n&&note)n.value=note},60)}});
}
/** Cari fişini formsuz keser (saveSlip ile aynı kurallar). Ödeme bekleyen bir taksitle aynı tutardaysa taksit ödendi sayılır. */
function slipDirect(kind,pid,amt,method,note){
  const dcur=kind==='ode'&&pid?K.debtCur(D,pid):null;
  const r=K.makeSlip(D,{kind,party:pid,amt,cur:'TRY',fx:1,dcur,dfx:dcur?C.rate(D,dcur):undefined,method,ts:Date.now(),docNo:'',note:note||''});
  if(r.err)return {ok:false,msg:r.err};
  const s=r.slip;s.no=K.takeNo(D,kind);D.cari.push(s);
  if(kind==='ode'){K.fxClose(D,pid,c=>C.rate(D,c),s.ts,s.id);const op=K.planList(D).find(x=>x.party===pid&&x.st!=='odendi'&&Math.abs(x.amt-s.amt)<0.01),pl=op&&D.plan.find(x=>x.id===op.id);if(pl)pl.slip=s.id}
  audit(K.KINDS[kind].l+' kaydedildi',s.no,partyName(pid)+' · '+cf2.format(s.amt)+(s.method?' · '+K.METHODS[s.method]:'')+' · Stok Kurdu');
  duyu('odeme');changed(null);
  toastAct(s.no+' kaydedildi','Geri al',()=>{undoVoid(s.id,'Stok Kurdu ile geri alındı');toast(s.no+' geri alındı (iptal edildi)')});
  return {ok:true,msg:s.no+' kaydedildi · '+cf2.format(s.amt)};
}
/** Oranı söylenmemiş yeni ürünün KDV'si (Ayarlar → Mağaza, ilk açılış sorusu). */
const newVat=()=>D.cfg.vatNew===true?+D.cfg.vatDefault||0:0;
/** Ürün kartını formsuz açar (saveItem ile aynı kayıt biçimi). Stok: tedarikçi varsa açık hesap mal kabul, yoksa açılış. */
function itemDirect(o){
  const sku=o.sku;if(D.items[sku])return {ok:false,msg:'Bu stok kodu zaten var: '+sku};
  SEKU.pin(true);
  const item={sku,barcode:'',model:o.model,brand:o.brand,cat:o.cat,beden:o.beden,renk:o.renk,unit:SEK.of(D).birim,min:o.min||0,serial:false,vat:newVat(),warr:0,lead:'',sup:o.sup||'',active:true};
  if(o.flex){item.flex=true;if(o.floor>0)item.floor=o.floor}
  D.items[sku]=item;D.prices[sku]={buy:o.buy,sell:o.sell,cur:'TRY'};IDX=C.buildIndex(D);
  const back=e=>{delete D.items[sku];delete D.prices[sku];IDX=C.buildIndex(D);return {ok:false,msg:e}};
  let moves=[],no='';
  if(o.q>0&&!o.sup){moves=[{ty:'in',sku,q:o.q,rs:'Açılış bakiyesi'}];const e=postMoves(moves,{silent:true});if(e)return back(e)}
  if(o.q>0&&o.sup){
    const rc={id:uid(),kind:'rcpt',no:C.peekDocNo(D,'rcpt'),ts:Date.now(),party:o.sup,wh:WH(),cur:'TRY',fx:1,lines:[{sku,q:o.q,price:o.buy,vat:C.vatOf(D,sku)}],note:'Stok Kurdu ile ürün kartından stok girişi',ext:'',status:'posted',pay:'acik'};
    const mv=C.docMoves(D,rc),e=postMoves(mv,{silent:true});if(e)return back(e);
    moves=mv;rc.no=C.takeDocNo(D,'rcpt');D.docs[rc.id]=rc;mv.forEach(m=>{m.rf=rc.no});no=rc.no;
    audit('Mal kabul kaydedildi',rc.no,fq(o.q)+' adet · '+sku+' · '+partyName(o.sup)+' · Stok Kurdu');
  }
  audit('Ürün oluşturuldu',sku,o.model+' · Stok Kurdu');changed(moves.map(m=>dayKey(m.ts)));
  toastAct('Ürün eklendi: '+sku+(no?' ('+no+')':''),'Kartı aç',()=>detailSheet(sku));
  return {ok:true,msg:'Ürün eklendi: '+sku+(o.q?' · '+fq(o.q)+' adet':'')+(no?' · '+no:'')};
}
/** Ayarı uygular; okunur sonuç metni döner. */
function kurtSetting(k,v){
  const S2=SSKurt.SETTINGS[k],onoff=b=>b?'açık':'kapalı';
  switch(k){
    case 'tema':setTheme({gece:'dark',gumus:'light',sistem:'auto'}[v]);return 'Görünüm: '+THEME_L[getTheme()];
    case 'saate_gore_renk':if(!window.SSFaz)return 'Bu sürümde yok';SSFaz.set(v);if(window.SSStars)SSStars.kick();break;
    case 'ses':if(window.SSDuyu)SSDuyu.set('ses',v);break;
    case 'titresim':if(window.SSDuyu)SSDuyu.set('tit',v);break;
    case 'sade_mod':setCalm(v);break;
    case 'yazi_boyutu':setFontSz({normal:'n',buyuk:'b',cok_buyuk:'xb'}[v]);return 'Yazı boyutu: '+{normal:'normal',buyuk:'büyük',cok_buyuk:'çok büyük'}[v];
    case 'vitrin_slayt':if(window.SSVitrin)SSVitrin.setSlide('on',v);break;
    case 'vitrin_fiyat':if(window.SSVitrin)SSVitrin.setSlide('price',v);break;
    case 'imlec':setBrandCursor(v);break;
    case 'yildiz_izi':if(window.SSTrail)SSTrail.set(v);break;
    case 'sesli_yanit':kurtPref(KURT_TTS,v);if(!v&&window.speechSynthesis)speechSynthesis.cancel();break;
    case 'onaysiz':kurtPref(KURT_AUTO,v);break;
    case 'firma_adi':D.cfg.company=v;audit('Ayar değişti','Mağaza adı',v+' · Stok Kurdu');changed(null);return 'Mağaza adı: '+v;
    case 'varsayilan_kdv':D.cfg.vatDefault=v;audit('Ayar değişti','Varsayılan KDV','%'+v+' · Stok Kurdu');changed(null);return 'Varsayılan KDV: %'+v;
    case 'tedarik_gun':D.cfg.leadDefault=v;audit('Ayar değişti','Tedarik süresi',v+' gün · Stok Kurdu');changed(null);return 'Tedarik süresi: '+v+' gün';
  }
  if(ui.tab==='set'&&!['firma_adi','varsayilan_kdv','tedarik_gun'].includes(k))render();
  return S2.l+': '+onoff(v);
}
/** Ekran açar (konuşma penceresi kapanır). */
function kurtScreen(a){
  const e=a.ekran,later=f=>{closeSheet();setTimeout(f,380)},tab=t=>{closeSheet();go(t)};
  switch(e){
    case 'panel':tab('home');break;case 'urunler':tab('stock');break;case 'islemler':tab('tx');break;case 'cari':tab('cari');break;case 'raporlar':tab('report');break;case 'ayarlar':tab('set');break;
    case 'belgeler':ui.txmode='docs';tab('tx');break;
    case 'sayim':ui.txmode='single';tx.type='adj';tab('tx');break;
    case 'saglik':case 'yedek':tab('set');setTimeout(()=>{const el=document.getElementById('sx-'+e);if(el)el.scrollIntoView({behavior:'smooth',block:'start'})},220);break;
    case 'hizli_satis':later(qsOpen);break;
    case 'yeni_urun':later(()=>formSheet(null));break;
    case 'urun_karti':later(()=>detailSheet(a.urun));break;
    case 'cari_karti':later(()=>cariSheet(a.cari));break;
    case 'simulator':later(simOpen);break;
    case 'ay_hikayesi':later(()=>storyOpen(/^\d{4}-\d{2}$/.test(a.ay||'')?a.ay:ymOf(Date.now())));break;
    case 'vitrin':closeSheet();if(window.SSVitrin)setTimeout(()=>SSVitrin.open(),380);break;
    case 'kilavuz':later(()=>openGuide());break;
    case 'borc_kayitlari':later(debtLogSheet);break;
    case 'odeme_plani':later(planAllSheet);break;
    case 'komut_paleti':later(palette);break;
  }
}

/* ---------- Stok Kurdu: ses (tanıma tarayıcının Türkçe motoru, yanıt speechSynthesis tr-TR) ---------- */
function kurtMicUi(){const b=$('.kurt-mic');if(b){b.classList.toggle('on',vc.on);b.setAttribute('aria-pressed',String(vc.on))}}
function kurtStatus(t){const e=$('#kurt-st');if(e){e.textContent=t||'';e.hidden=!t}}
/** Windows programı: WebView2 ses tanımayı desteklemez; mikrofon Edge'de küçük bir dinleme penceresi açar
 *  (www/ses.html). Söylenen metin canlı olarak kutuya yazılır, cümle bitince Stok Kurdu'na gider (window.__ssVoice). */
const deskVoice=()=>!!(DESK&&DESK.listen);
let vcDeskT=0;
window.__ssVoice=(t,fin)=>{
  t=String(t||'').trim();
  if(!$('#ailog')){if(!t)return;aiSheet(false)}
  const i=$('#aiq');
  if(!fin){if(i&&t)i.value=t;kurtStatus(t?'Duyuyorum…':'Dinliyorum… (Edge penceresinde konuşun)');return}
  clearTimeout(vcDeskT);vc.on=false;kurtMicUi();
  if(!t){kurtStatus('');if(i)i.value='';return}
  if(i)i.value='';kurtStatus('');AI.voice=true;aiAsk(t);
};
function kurtListenDesk(){
  if(vc.on){vc.on=false;kurtMicUi();kurtStatus('');return}
  if(window.speechSynthesis)try{speechSynthesis.cancel()}catch(e){}
  vc.on=true;kurtMicUi();kurtStatus('Dinliyorum… (Edge penceresinde konuşun)');
  if(window.SSDuyu)SSDuyu.ev('onay');
  Promise.resolve().then(()=>DESK.listen()).catch(e=>{vc.on=false;kurtMicUi();kurtStatus('Dinleme penceresi açılamadı: '+String(e&&e.message||e)+'. Klavyedeki Windows + H (sesle yazma) ile de söyleyebilirsiniz.')});
  clearTimeout(vcDeskT);vcDeskT=setTimeout(()=>{if(vc.on){vc.on=false;kurtMicUi();kurtStatus('')}},90000);
}
function kurtListen(){
  if(deskVoice()){kurtListenDesk();return}
  if(TEL()){if(window.speechSynthesis)try{speechSynthesis.cancel()}catch(e){}SSTelefon.startVoice().then(t=>window.__ssVoice(t,true));return}
  if(!SR){kurtStatus('Bu tarayıcı sesle yazmayı desteklemiyor: kutuya dokunup klavyedeki mikrofon tuşuyla söyleyin.');const i=$('#aiq');if(i)i.focus();return}
  if(vc.on){vcStop();kurtMicUi();kurtStatus('');return}
  if(window.speechSynthesis)try{speechSynthesis.cancel()}catch(e){}
  try{
    const r=new SR();r.lang='tr-TR';r.interimResults=true;r.continuous=false;r.maxAlternatives=1;
    r.onresult=e=>{let t='';for(const x of e.results)t+=x[0].transcript;const i=$('#aiq');if(i)i.value=t;
      if(e.results[e.results.length-1].isFinal){if(i)i.value='';AI.voice=true;kurtStatus('');aiAsk(t)}};
    r.onerror=e=>kurtStatus(e.error==='not-allowed'?'Mikrofon izni verilmedi; tarayıcı ayarlarından izin verin ya da yazın.':e.error==='no-speech'?'Ses duyulmadı; mikrofona yeniden dokunun.':e.error==='network'?'Ses tanıma için internet gerekiyor; yazarak deneyin.':e.error==='aborted'?'':'Ses tanınamadı ('+e.error+').');
    r.onend=()=>{vc.on=false;vc.rec=null;kurtMicUi();const s=$('#kurt-st');if(s&&s.textContent==='Dinliyorum…')kurtStatus('')};
    vc.rec=r;r.start();vc.on=true;kurtMicUi();kurtStatus('Dinliyorum…');
    if(window.SSDuyu)SSDuyu.ev('onay');
  }catch(e){logErr(e);kurtStatus('Ses tanıma başlatılamadı; yazarak deneyin.')}
}
/** Yanıtı sesli okur (sesli kipte ve "sesli yanıt" açıksa). Okuma bitince onay bekleyen bir öneri varsa yeniden dinler. */
function kurtSpeak(t){
  const relisten=()=>{if(AI.voice&&kurtPending().length&&$('#ailog')&&!vc.on)setTimeout(kurtListen,250)};
  if(!AI.voice||!t)return;
  if(!kurtTts()||!window.speechSynthesis||!window.SpeechSynthesisUtterance){relisten();return}
  try{
    speechSynthesis.cancel();
    const u=new SpeechSynthesisUtterance(SSKurt.speakable(t));u.lang='tr-TR';u.rate=1.04;
    const vv=speechSynthesis.getVoices().find(v=>/^tr/i.test(v.lang));if(vv)u.voice=vv;
    u.onend=relisten;speechSynthesis.speak(u);
  }catch(e){relisten()}
}

/* ================= Raporlar ================= */
const active=()=>IDX.list.filter(it=>it.active!==false);
const RTABS=[['insight','Öngörüler'],['val','Stok değeri'],['pl','Kâr / zarar'],['gider','Giderler'],['trend','Ciro trendi'],['ledger','Günlük defter'],['sold','Çok / az satan'],['reorder','Sipariş önerisi'],['abc','ABC analizi'],['aging','Stok yaşı'],['dead','Ölü stok'],['turn','Devir hızı'],['hist','Hareket geçmişi']];
function exportBar(kind){
  const wv=inWebView();
  return '<div class="btn-row" style="margin-top:10px">'+(wv?'<button class="btn primary" data-a="tcopy" data-v="'+kind+'">Tabloyu kopyala</button>':'')+'<button class="btn" data-a="xlsx" data-v="'+kind+'">Excel (.xlsx)</button><button class="btn" data-a="pdf" data-v="'+kind+'">PDF</button>'+(wv?'':'<button class="btn" data-a="tcopy" data-v="'+kind+'">Kopyala</button>')+'</div>'+
    (wv?'<p class="row-s" style="margin:6px 2px 0">Bu APK dosya indirmeyi desteklemeyebilir. “Tabloyu kopyala” her zaman çalışır: Excel veya Google E-Tablolar’a yapıştırın.</p>':'');
}
const kpi=(l,v,style)=>'<div class="card kpi"><div class="l">'+l+'</div><div class="v num"'+(style?' style="'+style+'"':'')+'>'+v+'</div></div>';
const note=t=>'<p class="row-s" style="margin:10px 2px 0">'+t+'</p>';

/* --- tablolar (ekran + Excel/PDF ortak) --- */
function tblStock(){
  const head=['SKU','Barkod','Ürün','Renk','Ölçü','Marka','Kategori','Stok','Ort. maliyet','Stok değeri','Liste satış (TL)','Satış değeri'];
  const w=[100,76,120,60,44,70,64,36,56,64,56,64];
  const rows=active().map(it=>{const t=IDX.tot[it.sku]||0,lp=C.listPriceTRY(D,it.sku),c=IDX.cost[it.sku]||{avg:0,val:0};
    return [it.sku,it.barcode||'',it.model||'',it.renk||'',it.beden||'',it.brand||'',it.cat||'',t,r2(c.avg),r2(c.val),lp.sell,r2(lp.sell*Math.max(0,t))]});
  return {title:'Stok değeri raporu (ağırlıklı ortalama maliyet)',head,rows,w,right:i=>i>=7};
}
function tblPL(){
  const rows=C.profitByMonth(D,IDX,ui.pmonths,Date.now());
  return {title:'Kâr / zarar — son '+ui.pmonths+' ay',head:['Ay','Net adet','Ciro (KDV dahil)','Ciro (KDV hariç)','SMM','Brüt kâr','Marj %'],
    rows:rows.flatMap(r=>{const x=C.lateAdjustments(D,IDX,r.ym),o=[[ymLabel(r.ym)+(r.est?' *':''),r.qty,r.gross,r.net,r.cogs,r.profit,r.margin]];
      if(x.cnt)o.push(['  ↳ kapanıştan sonra iade/iptal',-x.qty,x.gross,x.net,r2(x.net-x.profit),x.profit,'']);return o}),w:[80,40,70,70,70,70,40],right:i=>i>=1};
}
function tblTrend(){
  const data=C.revenueDaily(D,IDX,ui.days2,Date.now());
  return {title:'Ciro trendi — son '+ui.days2+' gün',head:['Tarih','Ciro (KDV dahil)','Brüt kâr'],rows:data.map(d=>{const p=d.k.split('-');return [p[2]+'.'+p[1]+'.'+p[0],d.v,d.p]}),w:[50,60,60],right:i=>i>=1};
}
function tblAbc(){
  const r=C.abc(D,IDX,ui.abcDays,Date.now());
  return {title:'ABC analizi — son '+ui.abcDays+' gün net ciro',head:['Sınıf','SKU','Ürün','Net adet','Net ciro (KDV hariç)','Pay %','Kümülatif %'],rows:r.rows.map(x=>[x.cls,x.it.sku,label(x.it),x.qty,x.net,x.share,x.cum]),w:[30,100,150,40,70,40,50],right:i=>i>=3};
}
function tblAging(){
  const a=C.aging(D,IDX,Date.now());
  return {title:'Stok yaşlandırma',head:['SKU','Ürün','Miktar','Değer'].concat(a.buckets,['Ort. yaş (gün)']),rows:a.rows.map(r=>[r.it.sku,label(r.it),r.q,r.val].concat(r.buckets,[r.avgAge])),w:[100,140,40,60,40,40,40,40,40,50],right:i=>i>=2};
}
function tblDead(){
  const days=ui.deadDays||D.cfg.deadDays;
  return {title:'Ölü stok — '+days+' gündür satılmayan',head:['SKU','Ürün','Miktar','Değer','Son satış','Bekleme (gün)'],rows:C.deadStock(D,IDX,days,Date.now()).map(r=>[r.it.sku,label(r.it),r.q,r.val,r.last?new Date(r.last).toLocaleDateString('tr-TR'):'Hiç satılmadı',r.idle==null?'—':r.idle]),w:[100,150,40,60,60,50],right:i=>i===2||i===3||i===5};
}
function tblTurn(){
  const t=C.turnover(D,IDX,ui.turnDays,Date.now());
  return {title:'Stok devir hızı — son '+ui.turnDays+' gün',head:['SKU','Ürün','SMM','Stok değeri','Yıllık devir','Stok gün sayısı'],rows:t.rows.map(r=>[r.it.sku,label(r.it),r.cogs,r.val,r.turns===Infinity?'—':r.turns,r.dos===Infinity?'satış yok':r.dos]),w:[100,150,60,60,50,60],right:i=>i>=2};
}
function tblReorder(){
  return {title:'Yeniden sipariş önerisi',head:['SKU','Ürün','Tedarikçi','Günlük satış','Tedarik (gün)','Emniyet','Sipariş noktası','Stok','Yoldaki','Önerilen'],
    rows:C.reorder(D,IDX,Date.now()).map(r=>[r.it.sku,label(r.it),partyName(r.sup),r.daily,r.lead,r.safety,r.rop,r.stock,r.po,r.sug]),w:[90,130,80,40,40,40,45,35,40,45],right:i=>i>=3};
}
function soldRows(days){
  const sb=C.salesBySku(D,IDX,Date.now()-days*864e5,Date.now());
  return active().map(it=>{const x=sb[it.sku]||{qty:0,net:0,profit:0};return {it,n:x.qty,net:r2(x.net),profit:r2(x.profit),t:IDX.tot[it.sku]||0}}).sort((a,b)=>b.n-a.n||a.it.model.localeCompare(b.it.model,'tr'));
}
function tblSold(){
  const rows=soldRows(ui.days);
  return {title:'Satış performansı — son '+ui.days+' gün',head:['Sıra','SKU','Ürün','Marka','Net satış','Mevcut stok','Net ciro (KDV hariç)','Brüt kâr'],
    rows:rows.map((x,i)=>[i+1,x.it.sku,label(x.it),x.it.brand||'',x.n,x.t,x.net,x.profit]),w:[28,105,150,80,46,50,64,64],right:i=>i>=4};
}
const HIST_TYPES=[['sale','Satış',m=>C.isSale(m)],['in','Giriş',m=>m.ty==='in'],['out','Diğer çıkış',m=>m.ty==='out'&&!C.isSale(m)],['ret','İade',m=>m.ty==='ret'],['adj','Sayım',m=>m.ty==='adj']];
function histFiltered(){
  const h=ui.h,q=lc(h.q),from=h.from?new Date(h.from+'T00:00:00').getTime():0,to=h.to?new Date(h.to+'T23:59:59').getTime():Infinity;
  const tf=(HIST_TYPES.find(x=>x[0]===h.type)||[])[2];
  return IDX.desc.filter(m=>(!tf||tf(m))&&m.ts>=from&&m.ts<=to&&(!q||lc(m.sku+' '+itemLabel(m.sku)+' '+(m.rf||'')+' '+(m.rs||'')+' '+(m.sn||[]).join(' ')+' '+partyName(m.pt)+' '+(m.nt||'')).indexOf(q)>=0));
}
function tblHist(){return {title:'Hareket geçmişi',head:MV_HEAD,rows:histFiltered().map(m=>mvRow(m)),w:MV_W,right:i=>i===7||i===9||i===10}}
function tblFor(kind){return ({cbal:balanceTable,val:tblStock,pl:tblPL,trend:tblTrend,abc:tblAbc,aging:tblAging,dead:tblDead,turn:tblTurn,reorder:tblReorder,sold:tblSold,hist:tblHist,gider:()=>SSKasaUI.tblGider(),netkar:()=>SSKasaUI.tblNet()})[kind]()}

/* --- ekranlar --- */
function indicatorRow(lbl,cur,prev){
  const chg=prev.gross!==0?(cur.gross-prev.gross)/Math.abs(prev.gross)*100:(cur.gross>0?100:(cur.gross<0?-100:0));
  const dir=Math.abs(chg)<0.5?'flat':(cur.gross>=prev.gross?'up':'down');
  return '<div class="ind-row"><div class="ind-l"><b>'+lbl+'</b><span class="row-s">'+fq(cur.cnt)+' adet net · kâr '+cf0.format(cur.profit)+'</span></div>'+
    '<div class="ind-r"><b class="num"'+(cur.gross<0?' style="color:var(--red)"':'')+'>'+cf0.format(cur.gross)+'</b><span class="chgpill '+dir+' sm">'+(dir==='up'?'▲':dir==='down'?'▼':'—')+' %'+Math.abs(chg).toFixed(1).replace('.',',')+'</span></div></div>';
}
function trendView(){
  const now=new Date(),sod=new Date(now);sod.setHours(0,0,0,0);const t0=sod.getTime(),n=Date.now(),ps=(a,b)=>C.periodSum(D,IDX,a,b);
  const moS=new Date(now.getFullYear(),now.getMonth(),1).getTime(),pmoS=new Date(now.getFullYear(),now.getMonth()-1,1).getTime();
  let h='<div class="card indboard">'+indicatorRow('Bugün',ps(t0,n),ps(t0-864e5,t0-1))+indicatorRow('Son 7 gün',ps(t0-6*864e5,n),ps(t0-13*864e5,t0-6*864e5-1))+indicatorRow('Bu ay',ps(moS,n),ps(pmoS,Math.min(moS-1,pmoS+(n-moS))))+'</div>';
  const data=C.revenueDaily(D,IDX,ui.days2,n),total=data.reduce((s,d)=>s+d.v,0),profit=data.reduce((s,d)=>s+d.p,0);
  h+='<h2>Dönem grafiği</h2><div class="tools"><select id="days2" aria-label="Dönem">'+[7,14,30,90].map(d=>'<option value="'+d+'"'+(ui.days2===d?' selected':'')+'>Son '+d+' gün</option>').join('')+'</select></div>'+
    '<div class="card trendcard"><div class="trend-h"><div><div class="l">Toplam ciro (KDV dahil)</div><div class="v num">'+cf0.format(total)+'</div></div><div style="text-align:right"><div class="l">Brüt kâr</div><div class="v num" style="font-size:18px">'+cf0.format(profit)+'</div></div></div>'+CH.area({data:data.map(d=>({x:ddmm(d.k),t:fmtDateTr(d.k),v:{g:d.v,p:d.p}})),series:[{key:'g',label:'Ciro (KDV dahil)',color:'var(--c1)'},{key:'p',label:'Brüt kâr',color:'var(--c2)'}],fmt:v=>cf0.format(v),h:240,label:'Günlük ciro ve brüt kâr'})+'</div>';
  return h+note('Ciro, satış anında kaydedilen fiyattan; kâr, KDV hariç ciro eksi ağırlıklı ortalama maliyetten hesaplanır. Sonradan yapılan fiyat değişiklikleri geçmişi değiştirmez.');
}
function plView(){
  const rows=C.profitByMonth(D,IDX,ui.pmonths,Date.now());
  const s=rows.reduce((a,r)=>({gross:a.gross+r.gross,net:a.net+r.net,cogs:a.cogs+r.cogs,profit:a.profit+r.profit}),{gross:0,net:0,cogs:0,profit:0});
  const est=rows.some(r=>r.est);
  let h='<div class="tools"><select id="pmonths" aria-label="Dönem">'+[3,6,12,24].map(m=>'<option value="'+m+'"'+(ui.pmonths===m?' selected':'')+'>Son '+m+' ay</option>').join('')+'</select></div>';
  h+='<div class="kpis">'+kpi('Ciro (KDV hariç)',cf0.format(s.net))+kpi('Satılan malın maliyeti',cf0.format(s.cogs))+kpi('Brüt kâr',cf0.format(s.profit),s.profit<0?'color:var(--red)':'')+kpi('Brüt marj',s.net?'%'+(s.profit/s.net*100).toFixed(1).replace('.',','):'—')+'</div>';
  h+='<h2>Aylık ciro ve brüt kâr</h2><div class="card trendcard">'+CH.columns({data:rows.map(r=>({x:r.ym.slice(5)+'.'+r.ym.slice(2,4),t:ymLabel(r.ym)+' · marj %'+fq(r.margin),v:{n:r.net,p:r.profit}})),series:[{key:'n',label:'Ciro (KDV hariç)',color:'var(--c1)'},{key:'p',label:'Brüt kâr',color:'var(--c2)',neg:'var(--c5)'}],fmt:v=>cf0.format(v),h:230,label:'Aylık ciro ve brüt kâr'})+'</div>';
  h+='<div class="card scroll" style="margin-top:10px"><table class="tbl"><thead><tr><th>Ay</th><th class="r">Ciro (hariç)</th><th class="r">Maliyet</th><th class="r">Kâr</th><th class="r">Marj</th></tr></thead><tbody>'+
    rows.slice().reverse().map(r=>'<tr><td>'+ymLabel(r.ym)+(r.est?' *':'')+'</td><td class="r num">'+cf0.format(r.net)+'</td><td class="r num">'+cf0.format(r.cogs)+'</td><td class="r num"'+(r.profit<0?' style="color:var(--red)"':'')+'>'+cf0.format(r.profit)+'</td><td class="r num">%'+fq(r.margin)+'</td></tr>'+lateRow(r.ym,5)).join('')+'</tbody></table></div>';
  if(rows.some(r=>C.lateAdjustments(D,IDX,r.ym).cnt))h+=note('↳ satırları: ay kapatıldıktan sonra alınan, o aya ait satışların iadeleri ve iptalleri. Kapanış rakamları değişmez; bu tutarlar iadenin yapıldığı aya yazılmıştır. Ayın gerçek sonucu = üstteki satır + ↳ satırı.');
  if(est)h+=note('* Bu aylarda, bu sürümden önce kaydedilmiş satışlar var; onların fiyatı harekete kaydedilmediği için güncel liste fiyatıyla tahmin edildi.');
  return h+exportBar('pl')+SSKasaUI.plHtml(rows);
}
function valView(){
  const byCat={};let units=0,cost=0,costP=0,retail=0,retailNet=0,noRate=0,noPrice=0;
  active().forEach(it=>{
    const lp=C.listPriceTRY(D,it.sku),t=Math.max(0,IDX.tot[it.sku]||0),avg=avgC(it.sku);
    if(!lp.ok&&t)noRate++;else if(t&&!(lp.sell>0))noPrice++;
    if(lp.sell>0)costP+=t*avg;
    units+=t;cost+=t*avg;retail+=t*lp.sell;retailNet+=t*lp.sell/(1+C.vatOf(D,it.sku)/100);
    const c=byCat[it.cat||'—']||(byCat[it.cat||'—']={q:0,v:0});c.q+=t;c.v+=t*avg;
  });
  let h='<div class="kpis">'+kpi('Toplam adet',fq(units))+kpi('Stok değeri (maliyet)',cf0.format(cost))+kpi('Satış değeri (liste)',cf0.format(retail))+kpi('Potansiyel brüt kâr',cf0.format(retailNet-costP))+'</div>';
  if(noPrice)h+=note(noPrice+' ürünün liste fiyatı yok (mezat / pazarlık); satış değerine ve potansiyel kâra katılmadı.');
  if(noRate)h+=note(noRate+' ürünün kuru olmadığı için satış değerine katılmadı.');
  const cats=Object.keys(byCat).sort((a,b)=>byCat[b].v-byCat[a].v);
  const cs=catSplit();if(cs.tot)h+='<h2>Stok değeri dağılımı</h2><div class="card panel">'+CH.donut({items:cs.items,center:CH.compact(cs.tot)+' ₺',sub:'maliyet değeri',fmt:v=>cf0.format(v),label:'Stok değerinin kategorilere dağılımı'})+'</div>';
  if(cats.length>1)h+='<h2>Kategoriye göre</h2><div class="card scroll"><table class="tbl"><thead><tr><th>Kategori</th><th class="r">Adet</th><th class="r">Maliyet değeri</th><th class="r">Pay</th></tr></thead><tbody>'+
    cats.map(k=>'<tr><td>'+esc(k)+'</td><td class="r num">'+fq(byCat[k].q)+'</td><td class="r num">'+cf0.format(byCat[k].v)+'</td><td class="r num">%'+(cost?(byCat[k].v/cost*100).toFixed(1).replace('.',','):'0')+'</td></tr>').join('')+'</tbody></table></div>';
  h+=note('Stok değeri ağırlıklı ortalama maliyetle hesaplanır: her mal kabulde gerçek alış maliyeti ortalamaya katılır, satışlar o anki ortalamayla maliyetlenir. Potansiyel kâr, satış değerinden her ürünün kendi KDV oranı düşülerek hesaplanır.');
  return h+exportBar('val');
}
function abcView(){
  const r=C.abc(D,IDX,ui.abcDays,Date.now());
  let h='<div class="tools"><select id="abcDays" aria-label="Dönem">'+[90,180,365].map(d=>'<option value="'+d+'"'+(ui.abcDays===d?' selected':'')+'>Son '+d+' gün</option>').join('')+'</select></div>';
  h+='<div class="abcbar">'+['A','B','C'].map(k=>'<div class="abc-'+k+'" style="flex:'+Math.max(1,r.sum[k].n)+'"><b>'+k+'</b><span>'+r.sum[k].n+' ürün</span><small>'+cf0.format(r.sum[k].net)+'</small></div>').join('')+'</div>';
  h+=note('A: cironun ilk %80’ini getiren ürünler — sıkı takip, stoksuz kalmamalı. B: sonraki %15. C: kalan %5 ve satışsız ürünler — az stok, kampanya adayı.');
  ['A','B','C'].forEach(k=>{
    const rows=r.rows.filter(x=>x.cls===k);if(!rows.length)return;
    h+='<h2>'+k+' sınıfı ('+rows.length+')</h2><div class="card scroll"><table class="tbl"><thead><tr><th>Ürün</th><th class="r">Net adet</th><th class="r">Ciro</th><th class="r">Pay</th></tr></thead><tbody>'+
      rows.slice(0,k==='C'?30:100).map(x=>'<tr><td>'+esc(label(x.it))+'<div class="row-s">'+esc(x.it.sku)+'</div></td><td class="r num">'+fq(x.qty)+'</td><td class="r num">'+cf0.format(x.net)+'</td><td class="r num">%'+fq(x.share)+'</td></tr>').join('')+'</tbody></table></div>';
  });
  return h+exportBar('abc');
}
function agingView(){
  const a=C.aging(D,IDX,Date.now()),tv=a.tot.reduce((s,x)=>s+x.v,0)||1;
  let h='<div class="card panel"><div class="panel-h"><h4>Stok değerinin yaşı</h4><small>toplam '+cf0.format(tv>1?tv:0)+'</small></div>'+CH.stack(a.tot.map((x,i)=>({label:x.l,value:x.v,color:['var(--q1)','var(--q2)','var(--q3)','var(--q4)','var(--q5)'][i]})),{fmt:v=>cf0.format(v)})+'</div>';
  h+=note('Seri takipli ürünlerde her ürünün gerçek giriş tarihi kullanılır; diğerlerinde eldeki miktarın en son girişlerden kaldığı varsayılır (FIFO).');
  h+='<h2>En uzun bekleyenler</h2><div class="list">'+a.rows.slice(0,30).map(r=>'<button class="row" data-a="open" data-v="'+esc(r.it.sku)+'"><div class="row-h"><div class="grow"><div class="row-t">'+esc(label(r.it))+'</div><div class="row-s">'+esc(r.it.sku)+' · '+fq(r.q)+' adet · '+cf0.format(r.val)+'</div></div><div class="qty num"><b>'+r.avgAge+'</b><span class="u">gün ort.</span><div class="row-s">en eski '+r.maxAge+' gün</div></div></div></button>').join('')+'</div>';
  return h+exportBar('aging');
}
function deadView(){
  const days=ui.deadDays||D.cfg.deadDays,rows=C.deadStock(D,IDX,days,Date.now()),tv=rows.reduce((s,r)=>s+r.val,0);
  let h='<div class="tools"><select id="deadDays" aria-label="Süre">'+[60,90,180,365].map(d=>'<option value="'+d+'"'+(days===d?' selected':'')+'>'+d+' gündür satılmayan</option>').join('')+'</select></div>';
  h+='<div class="kpis">'+kpi('Ürün sayısı',fq(rows.length))+kpi('Bağlı sermaye',cf0.format(tv))+'</div>';
  h+=rows.length?'<div class="list" style="margin-top:10px">'+rows.slice(0,50).map(r=>'<button class="row" data-a="open" data-v="'+esc(r.it.sku)+'"><div class="row-h"><div class="grow"><div class="row-t">'+esc(label(r.it))+'</div><div class="row-s">'+esc(r.it.sku)+' · son satış '+(r.last?new Date(r.last).toLocaleDateString('tr-TR'):'yok')+'</div></div><div class="qty num"><b>'+cf0.format(r.val)+'</b><div class="row-s">'+fq(r.q)+' adet</div></div></div></button>').join('')+'</div>':'<div class="card empty" style="margin-top:10px">Bu süre içinde satılmayan stok yok.</div>';
  return h+exportBar('dead');
}
function turnView(){
  const t=C.turnover(D,IDX,ui.turnDays,Date.now());
  let h='<div class="tools"><select id="turnDays" aria-label="Dönem">'+[90,180,365].map(d=>'<option value="'+d+'"'+(ui.turnDays===d?' selected':'')+'>Son '+d+' gün</option>').join('')+'</select></div>';
  h+='<div class="kpis">'+kpi('Yıllık devir hızı',t.turns?fq(t.turns)+'×':'—')+kpi('Stok kaç günlük',t.dos==null?'—':fq(t.dos)+' gün')+'</div>';
  h+=note('Devir hızı = dönemdeki satılan malın maliyeti ÷ mevcut stok değeri (yıllığa çevrilmiş). Stok gün sayısı, bugünkü stoğun mevcut satış hızıyla kaç günde biteceğidir.');
  h+='<h2>En yavaş dönenler</h2><div class="card scroll"><table class="tbl"><thead><tr><th>Ürün</th><th class="r">Stok değeri</th><th class="r">Devir</th><th class="r">Gün</th></tr></thead><tbody>'+
    t.rows.slice(0,40).map(r=>'<tr><td>'+esc(label(r.it))+'</td><td class="r num">'+cf0.format(r.val)+'</td><td class="r num">'+(r.turns===Infinity?'—':fq(r.turns)+'×')+'</td><td class="r num">'+(r.dos===Infinity?'satış yok':fq(r.dos))+'</td></tr>').join('')+'</tbody></table></div>';
  return h+exportBar('turn');
}
function reorderView(){
  const rows=C.reorder(D,IDX,Date.now()),sug=rows.filter(r=>r.sug>0);
  let h=note('Sipariş noktası = günlük ortalama satış (son 90 gün) × tedarik süresi + emniyet stoğu (min. stok). Önerilen miktar, sipariş noktasına ek olarak '+esc(D.cfg.coverDays)+' günlük satışı karşılar; yoldaki (açık sipariş) miktarlar düşülür.').replace('margin:10px 2px 0','margin:0 2px 10px');
  if(!sug.length)return h+'<div class="card empty">Şu an sipariş önerisi yok.</div>';
  const bySup={};sug.forEach(r=>{(bySup[r.sup||'']||(bySup[r.sup||'']=[])).push(r)});
  Object.keys(bySup).forEach(s=>{
    h+='<h2>'+(s?esc(partyName(s)):'Tedarikçisi tanımsız')+' ('+bySup[s].length+')</h2><div class="card scroll"><table class="tbl"><thead><tr><th>Ürün</th><th class="r">Stok</th><th class="r">Yoldaki</th><th class="r">S. noktası</th><th class="r">Öneri</th></tr></thead><tbody>'+
      bySup[s].map(r=>'<tr><td>'+esc(label(r.it))+'<div class="row-s">'+fq(r.daily)+'/gün · '+r.lead+' gün tedarik</div></td><td class="r num">'+fq(r.stock)+'</td><td class="r num">'+fq(r.po)+'</td><td class="r num">'+fq(r.rop)+'</td><td class="r num"><b>'+fq(r.sug)+'</b></td></tr>').join('')+'</tbody></table></div>'+
      '<div class="btn-row"><button class="btn" data-a="mkpo" data-v="'+esc(s)+'">Sipariş taslağı oluştur</button></div>';
  });
  return h+exportBar('reorder');
}
function fmtDateTr(k){const p=k.split('-');return p[2]+'.'+p[1]+'.'+p[0]}
function shiftDay(k,n){const [s]=dayBounds(k);return dayKey(s+n*864e5+43200000)}
function ledgerView(){
  const k=ui.ledgerDate||todayStr();
  const all=movesOnDay(k);
  const groups=[['Girişler',m=>m.ty==='in'],['Satışlar',m=>C.isSale(m)],['Diğer çıkışlar',m=>m.ty==='out'&&!C.isSale(m)],['İadeler',m=>m.ty==='ret'],['Sayım düzeltmeleri',m=>m.ty==='adj']];
  const isToday=k===todayStr();
  const ps=C.periodSum(D,IDX,dayBounds(k)[0],dayBounds(k)[1]);
  let h='<div class="card pad" style="display:flex;align-items:center;gap:10px"><button class="btn" data-a="ledgerNav" data-v="-1" aria-label="Önceki gün">◀</button>'+
    '<input type="date" id="ledgerDate" value="'+k+'" style="flex:1;text-align:center" max="'+todayStr()+'"><button class="btn" data-a="ledgerNav" data-v="1" aria-label="Sonraki gün"'+(isToday?' disabled':'')+'>▶</button></div>'+
    (isToday?'':'<div class="btn-row" style="margin-top:8px"><button class="btn block" data-a="ledgerToday">Bugüne dön</button></div>');
  h+='<div class="kpis" style="margin-top:14px">'+kpi('Toplam hareket',all.length)+kpi('Satış adedi (net)',fq(ps.cnt))+kpi('Günlük ciro',cf0.format(ps.gross))+kpi('Brüt kâr',cf0.format(ps.profit))+'</div>'+shiftNote(dayBounds(k)[0],dayBounds(k)[1]);
  if(D.cfg.lockTs&&dayBounds(k)[1]<=D.cfg.lockTs)h+='<div class="hint" style="margin-top:10px">Bu gün kapatılmış bir döneme ait; yeni kayıt girilemez.</div>';
  if(!all.length)return h+'<div class="card empty" style="margin-top:14px">Bu tarihte hareket kaydı yok.</div>';
  groups.forEach(([t,f])=>{const ms=all.filter(f);if(ms.length)h+='<h2>'+t+' <span class="row-s" style="font-weight:400">('+ms.length+')</span></h2><div class="list">'+ms.map(txRow).join('')+'</div>'});
  if(fsMode())h+='<div class="btn-row"><button class="btn" data-a="exportDay" data-v="'+k+'">Bu günü Excel olarak yeniden yaz</button></div>';
  return h;
}
function soldView(){
  const rows=soldRows(ui.days),top=rows.filter(x=>x.n>0).slice(0,8),low=rows.filter(x=>x.t>0).sort((a,b)=>a.n-b.n||b.t-a.t).slice(0,8);
  const mk=x=>'<button class="row" data-a="open" data-v="'+esc(x.it.sku)+'"><div class="row-h"><div class="grow"><div class="row-t">'+esc(label(x.it))+'</div><div class="row-s">'+esc(x.it.sku)+' · stok '+fq(x.t)+'</div></div><div class="qty num"><b>'+fq(x.n)+'</b><span class="u">net satış</span></div></div></button>';
  let h='<div class="tools"><select id="days" aria-label="Dönem">'+[30,90,180,365].map(d=>'<option value="'+d+'"'+(ui.days===d?' selected':'')+'>Son '+d+' gün</option>').join('')+'</select></div>';
  if(top.length)h+='<div class="card panel" style="margin-top:4px"><div class="panel-h"><h4>En çok satan '+top.length+' ürün</h4><small>net adet</small></div>'+CH.hbars(top.map(x=>({label:x.it.model,sub:[x.it.brand,vtxt(x.it)].filter(Boolean).join(' · ')||x.it.sku,value:x.n,text:fq(x.n),act:'open',v:x.it.sku})),{name:'Net satış'})+'</div>';
  h+='<h2>En çok satanlar</h2>'+(top.length?'<div class="list">'+top.map(mk).join('')+'</div>':'<div class="card empty">Bu dönemde satış kaydı yok.</div>');
  h+='<h2>En az satanlar (stokta olup)</h2>'+(low.length?'<div class="list">'+low.map(mk).join('')+'</div>':'<div class="card empty">Stokta ürün yok.</div>');
  return h+exportBar('sold');
}
function histListHtml(){
  const all=histFiltered(),shown=all.slice(0,ui.h.lim);
  return '<div class="row-s" style="margin-bottom:8px">'+fq(all.length)+' hareket</div>'+(shown.length?'<div class="list">'+shown.map(txRow).join('')+'</div>':'<div class="card empty">Filtreye uyan hareket yok.</div>')+
    (shown.length<all.length?'<button class="btn block more" data-a="hmore">Daha fazla göster ('+fq(all.length-shown.length)+')</button>':'');
}
function histView(){
  const f=ui.h;
  return '<div class="tools"><input type="search" id="hq" placeholder="Ürün, belge, seri no ya da cari ara" value="'+esc(f.q)+'" aria-label="Geçmişte ara">'+
    '<select id="ht" aria-label="İşlem türü"><option value="">Tüm işlemler</option>'+HIST_TYPES.map(x=>'<option value="'+x[0]+'"'+(f.type===x[0]?' selected':'')+'>'+x[1]+'</option>').join('')+'</select>'+
    '<div class="two"><label>Başlangıç<input type="date" id="hf" value="'+esc(f.from)+'"></label><label>Bitiş<input type="date" id="hto" value="'+esc(f.to)+'"></label></div></div>'+
    '<div id="hlist">'+histListHtml()+'</div>'+exportBar('hist');
}
function reportView(){
  if(!ready)return '<div class="loading">'+tbI()+'Veriler yükleniyor…</div>';
  const tabs=RTABS;
  if(!tabs.some(t=>t[0]===ui.rtab))ui.rtab=tabs[0][0];
  const h='<div class="chips rtabs" role="group" aria-label="Rapor seçin">'+tabs.map(t=>'<button class="chip" data-a="rtab" data-v="'+t[0]+'" aria-pressed="'+(ui.rtab===t[0])+'">'+t[1]+'</button>').join('')+'</div>';
  const V={insight:insightView,val:valView,pl:plView,gider:()=>SSKasaUI.report(),trend:()=>trendView()+exportBar('trend'),ledger:ledgerView,abc:abcView,aging:agingView,dead:deadView,turn:turnView,reorder:reorderView,sold:soldView,hist:histView};
  return storyStripHtml()+h+V[ui.rtab]();
}
function makePoFromReorder(sup){
  const rows=C.reorder(D,IDX,Date.now()).filter(r=>r.sug>0&&(r.sup||'')===sup);
  if(!rows.length)return;
  const cur=(D.prices[rows[0].it.sku]||{}).cur||'TRY';
  newDoc('po',{party:sup,cur,lines:rows.map(r=>({sku:r.it.sku,q:r.sug,price:defPrice(r.it.sku,'po',cur),vat:C.vatOf(D,r.it.sku),sn:[]}))});
  ui.txmode='po';go('tx');toast('Taslak hazır; kontrol edip kaydedin.');
}

/* ================= Ayarlar ================= */
/* Kapanmış ayın satışlarına sonradan gelen iade/iptaller: tabloya bilgi satırı. */
function lateRow(ym,cols){
  const x=C.lateAdjustments(D,IDX,ym);if(!x.cnt)return '';
  return '<tr class="late"><td class="row-s">↳ Kapanıştan sonra iade/iptal ('+fq(x.qty)+' adet)</td>'+(cols===5?'<td class="r num row-s">'+cf0.format(x.net)+'</td><td class="r num row-s">'+cf0.format(x.net-x.profit)+'</td><td class="r num row-s" style="color:var(--red)">'+cf0.format(x.profit)+'</td><td></td>':'<td class="r num row-s">'+fq(-x.qty)+'</td><td></td><td class="r num row-s" style="color:var(--red)">'+cf0.format(x.profit)+'</td>')+'</tr>';
}
function periodsHtml(){
  const fo=C.firstOpenYm(D,Date.now()),ce=C.canClose(D,fo,Date.now());
  let h='<div class="card form"><div class="hint">'+(D.cfg.lockTs?'<b>'+dfl.format(D.cfg.lockTs)+'</b> ve öncesi kilitli. Bu tarihlere belge ya da hareket girilemez; düzeltmeler açık dönemde ters kayıtla yapılır.':'Henüz kapatılmış dönem yok.')+'</div>';
  if(!ce)h+='<button class="btn primary" data-a="closeperiod" data-v="'+fo+'">'+(ui.confirm==='cp'+fo?'Onaylamak için tekrar dokunun':ymLabel(fo)+' dönemini kapat')+'</button>';
  else h+='<div class="row-s">'+esc(ce)+'</div>';
  if(D.periods.length){
    h+='<div class="scroll"><table class="tbl"><thead><tr><th>Dönem</th><th class="r">Stok adedi</th><th class="r">Stok değeri</th><th class="r">Brüt kâr</th></tr></thead><tbody>'+
      D.periods.slice().reverse().map(p=>'<tr><td>'+ymLabel(p.ym)+'<div class="row-s">kapanış '+dtf.format(p.closedAt)+'</div></td><td class="r num">'+fq(p.units)+'</td><td class="r num">'+cf0.format(p.value)+'</td><td class="r num">'+cf0.format(p.profit)+'</td></tr>'+lateRow(p.ym,4)).join('')+'</tbody></table></div>';
    if(D.periods.some(p=>C.lateAdjustments(D,IDX,p.ym).cnt))h+='<div class="row-s" style="margin-top:6px">↳ satırları: kapanıştan sonra alınan, o aya ait satışların iadeleri. Kapanış rakamları değişmez; iade, yapıldığı aya yazılır.</div>';
    h+='<button class="btn danger" data-a="reopen">'+(ui.confirm==='reopen'?'Onaylamak için tekrar dokunun':'Son kapanan dönemi yeniden aç')+'</button>';
  }
  return h+'</div>';
}
function closePeriod(ym){
  const e=C.canClose(D,ym,Date.now());if(e)return toast(e);
  const snap=C.periodSnapshot(D,IDX,ym);
  D.periods.push(Object.assign(snap,{closedAt:Date.now()}));
  D.cfg.lockTs=snap.end;
  audit('Dönem kapatıldı',ym,'Stok değeri '+cf0.format(snap.value)+' · brüt kâr '+cf0.format(snap.profit));
  ui.confirm='';changed(null);toast(ymLabel(ym)+' kapatıldı');
}
function reopenPeriod(){
  const p=D.periods.pop();if(!p)return;
  const prev=D.periods[D.periods.length-1];
  D.cfg.lockTs=prev?prev.end:0;
  audit('Dönem yeniden açıldı',p.ym,'');ui.confirm='';changed(null);toast(ymLabel(p.ym)+' yeniden açıldı');
}
/* ================= Ayarlar → Yedek ve veri ================= */
/** Son yedekten bu yana geçen gün ve durumu (kadran ve gösterge şeridi için). */
function backupState(){
  const lb=D.cfg.lastBackup,days=lb?Math.floor((Date.now()-lb)/864e5):null;
  const st=days==null?'yok':days<=3?'iyi':days<=7?'yakin':'gec';
  return {lb,days,st,label:{iyi:'Güvende',yakin:'Yedek zamanı',gec:'Yedek alın',yok:'Hiç yedek yok'}[st]};
}
function backupDial(b){
  const k=b.days==null?1:Math.min(1,b.days/14),C=2*Math.PI*44;
  let ticks='';for(let i=0;i<14;i++){const a=(i/14)*2*Math.PI-Math.PI/2,r1=52,r2=i%7===0?58:56;ticks+='<line x1="'+(60+r1*Math.cos(a)).toFixed(1)+'" y1="'+(60+r1*Math.sin(a)).toFixed(1)+'" x2="'+(60+r2*Math.cos(a)).toFixed(1)+'" y2="'+(60+r2*Math.sin(a)).toFixed(1)+'"/>'}
  return '<svg class="bk-dial st-'+b.st+'" viewBox="0 0 120 120" aria-hidden="true"><g class="bk-t">'+ticks+'</g><circle class="bk-track" cx="60" cy="60" r="44"/>'+
    '<circle class="bk-arc" cx="60" cy="60" r="44" style="stroke-dasharray:'+(C*k).toFixed(1)+' '+C.toFixed(1)+'" transform="rotate(-90 60 60)"/>'+
    '<text x="60" y="'+(b.days==null?'66':'63')+'" text-anchor="middle" class="bk-n">'+(b.days==null?'—':b.days)+'</text>'+(b.days==null?'':'<text x="60" y="80" text-anchor="middle" class="bk-u">'+(b.days===0?'bugün':'gün önce')+'</text>')+'</svg>';
}
function backupHtml(){
  const fs=fsMode(),b=backupState();
  const tile=(a,ico,t,d,extra,cls)=>'<button class="sx-tile'+(cls?' '+cls:'')+'" data-a="'+a+'"'+(extra||'')+'><span class="sx-ti">'+phI(ico)+'</span><span class="sx-tt"><b>'+t+'</b><small>'+d+'</small></span>'+phI('caret-right','sx-go')+'</button>';
  let h='<div class="card sx-card bk-hero"><div class="bk-top">'+backupDial(b)+'<div class="bk-info"><span class="bk-st st-'+b.st+'">'+b.label+'</span>'+
    '<div class="bk-last">'+(b.lb?'Son yedek <b>'+dtf.format(b.lb)+'</b>'+(D.cfg.lastBackupHow?' · '+esc(D.cfg.lastBackupHow):''):'Bu cihazda henüz yedek alınmadı.')+'</div>'+
    '<p class="bk-note">'+(fs?(DESK?'Veriler bu bilgisayarda, uygulamanın veri klasöründe duruyor. Disk arızasına veya bilgisayar değişikliğine karşı düzenli olarak <b>Belgeler/'+S.DOC_DIR+'</b> klasörüne yedek alıp bu klasörü USB belleğe ya da buluta kopyalayın; yedek kodunu da kullanabilirsiniz.':'Android, uygulama kaldırıldığında uygulama klasörünü de siler. Düzenli olarak <b>Belgeler/'+S.DOC_DIR+'</b> klasörüne yedek alın ya da yedek kodunu kendinize gönderin.'):'Veriler yalnızca bu telefonda, uygulamanın içinde duruyor. <b>Yedek kodunu</b> kopyalayıp WhatsApp’ta kendinize, Notlar’a ya da e-postanıza yapıştırın; yeni telefonda “Koddan geri yükle” ile geri gelir (ürün fotoğrafları hariç).')+(photoIds().length?' <b>'+fq(photoIds().length)+' ürün fotoğrafı</b> yedek koduna girmez; telefon değiştirmeden önce <b>Dosya ile yedekleme → Fotoğraflı yedek</b> alın.':'')+'</p></div></div>'+
    passRow()+SSOtoYedek.html()+'<div class="sx-tiles">'+
    tile('bkcode','qr-code','Yedek kodu oluştur','Kodu WhatsApp’a, Notlar’a ya da e-postanıza yapıştırın','', 'main')+
    tile('rscode','key','Koddan geri yükle','Başka cihazdan aldığınız kodla verileri getirin')+
    (fs?tile('bkdocs','folder-open','Belgeler klasörüne yedekle','Belgeler/'+S.DOC_DIR+' içine tarihli bir kopya'):'')+
    (fs&&DESK?tile('openfolder','folder-open','Yedek klasörünü aç','USB belleğe ya da buluta kopyalamak için',' data-v="docs"'):'')+
    '</div><div class="sx-more">'+
    '<details><summary>'+phI('floppy-disk')+'Dosya ile yedekleme</summary><div class="btn-row"><button class="btn" data-a="backup">Yedek dosyası indir (fotoğrafsız)</button>'+(photoIds().length?'<button class="btn" data-a="backupph">Fotoğraflı yedek ('+fq(photoIds().length)+')</button>':'')+'<label class="btn" style="font-weight:600">Dosyadan geri yükle<input type="file" id="frestore" hidden></label></div>'+
    (inWebView()&&!(window.AndroidAPI&&AndroidAPI.onBlobDownloaded)?'<p class="row-s">Dosya indirme ve seçme, APK’yı üreten servise bağlıdır; çalışmayabilir. Yedek kodu her durumda çalışır.</p>':'')+'</details>'+
    '<details><summary>'+phI('clock-counter-clockwise')+'Otomatik anlık yedekler</summary><div class="form" style="padding:10px 0 0"><div class="hint">Her gün ilk kayıtta '+(fs?'“'+S.BK_DIR+'/” klasörüne':'uygulamanın içine')+' bir kopya alınır. Yanlışlıkla silme veya hatalı geri yüklemeye karşı korur'+(fs?'':'; uygulamanın silinmesine karşı korumaz')+'.</div><label>Saklanacak gün sayısı<select id="bkkeep">'+[7,14,30,60,90].map(n=>'<option'+(+D.cfg.backupKeep===n?' selected':'')+'>'+n+'</option>').join('')+'</select></label>'+
    '<div class="btn-row" style="margin-top:0"><button class="btn" data-a="bknow">Şimdi anlık yedek al</button><button class="btn" data-a="bklist">'+(ui.backups?'Listeyi yenile':'Yedekleri listele')+'</button></div>'+
    (ui.backups?(ui.backups.length?'<div class="list">'+ui.backups.map(f=>'<div class="row-h" style="padding:6px 0;border-bottom:1px solid var(--line)"><span>'+bkName(f)+'</span><button class="btn" data-a="bkrestore" data-v="'+esc(f)+'">Geri yükle</button></div>').join('')+'</div>':'<div class="row-s">Henüz anlık yedek yok.</div>'):'')+'</div></details>'+
    '<details><summary>'+phI('shield-check')+'Kayıt durumu</summary><dl class="kv" style="padding:8px 0 0"><dt>Kayıt yeri</dt><dd>'+(fs?'Cihaz dosyası + uygulama deposu':'Uygulama deposu')+'</dd>'+
    '<dt>Son kayıt</dt><dd>'+(saveState.ts?dtf.format(saveState.ts)+' · '+(saveState.ok?'<span style="color:var(--green)">başarılı</span>':'<span style="color:var(--red)">başarısız</span>'):'bu oturumda yok')+'</dd>'+
    (saveState.bytes?'<dt>Veri boyutu</dt><dd>'+fq(Math.round(saveState.bytes/1024))+' KB</dd>':'')+'<dt>Kayıtlar</dt><dd>'+fq(IDX.list.length)+' ürün · '+fq(D.moves.length)+' hareket · '+fq(Object.keys(D.docs).length)+' belge</dd>'+
    (ui.loadInfo?'<dt>Açılışta okunan</dt><dd>'+esc(ui.loadInfo)+'</dd>':'')+'</dl>'+
    (fs?'<div class="hint" style="margin-top:8px">Klasör: <b>'+esc(DESK?(ui.deskPaths?ui.deskPaths.data:'uygulama veri klasörü'):'Android/data/…/files/'+FS_DIR+'/')+'</b></div><div class="btn-row"><button class="btn" data-a="fstest">Dosya yazmayı test et</button>'+(DESK?'<button class="btn" data-a="openfolder" data-v="data">Veri klasörünü aç</button>':'')+'</div>':'')+'</details>';
  h+='</div></div>';
  return h;
}
/** Ayarlar → Dosyalar: Excel dosyaları ve silinen ürünler arşivi (yalnızca dosya sistemli kurulumlarda). */
function filesHtml(){
  if(!fsMode())return '';
  let h='';
    h+='<div class="card form sx-card"><div class="sx-sub">'+phI('file-xls')+'<b>Excel dosyaları</b></div><div class="hint">Günlük defter her işlemden sonra “'+DAILY_DIR+'/YYYY-AA-GG.xlsx” olarak yazılır. Tüm hareketlerin tablosu (“tum-hareketler.xlsx”) en fazla 5 dakikada bir ve uygulama arka plana alınınca güncellenir.</div>'+
      '<div class="btn-row" style="margin-top:0"><button class="btn" data-a="exportAllDays">Tüm günleri Excel’e aktar</button><button class="btn" data-a="exportMaster">Genel tabloyu şimdi yaz</button>'+(DESK?'<button class="btn" data-a="openfolder" data-v="data">Klasörü aç</button>':'')+'</div></div>';
    h+='<div class="card form sx-card"><div class="sx-sub">'+phI('archive')+'<b>Silinen ürünler arşivi</b></div><div class="hint">Pasif yapılan veya kalıcı olarak silinen ürünler “'+DEL_DIR+'/” klasöründe saklanır.</div><button class="btn" data-a="loadDeleted">'+(ui.deletedLoading?'Yükleniyor…':'Arşivi listele')+'</button>'+deletedListHtml()+'</div>';
  return h;
}
function deletedListHtml(){
  if(ui.deletedFiles===null)return '';
  if(!ui.deletedFiles.length)return '<div class="card empty" style="margin-top:10px">Arşiv boş.</div>';
  return '<div class="list" style="margin-top:10px">'+ui.deletedFiles.map(f=>'<div class="row"><div class="row-t">'+esc(f.replace(/\.json$/i,''))+'</div><div class="btn-row" style="margin-top:10px"><button class="btn" data-a="restoreDeleted" data-v="'+esc(f)+'">Geri yükle</button><button class="btn danger" data-a="purgeDeleted" data-v="'+esc(f)+'">'+(ui.confirm==='pg'+f?'Onaylamak için tekrar dokunun':'Temizle')+'</button></div></div>').join('')+'</div>';
}
function auditHtml(){
  if(!D.audit.length)return '<div class="card empty">Henüz kayıt yok.</div>';
  const shown=D.audit.slice(0,ui.alim);
  return '<div class="list">'+shown.map(a=>'<div class="row"><div class="row-t">'+esc(a.act)+(a.sku?' · '+esc(a.sku):'')+'</div>'+(a.det?'<div class="row-s">'+esc(a.det)+'</div>':'')+'<div class="row-s">'+dtf.format(a.ts)+(a.by?' · <b>'+esc(a.by)+'</b>':'')+'</div></div>').join('')+'</div>'+
    (shown.length<D.audit.length?'<button class="btn block more" data-a="amore">Daha fazla göster</button>':'');
}
function ratesHtml(){
  const c=D.cfg,r=ui.rates,age=c.ratesTs?Date.now()-c.ratesTs:null;
  let h='<div class="card form"><div class="hint">1 birim döviz kaç TL eder. Satış ve mal kabul anındaki kur belgeye sabitlenir; kur sonradan değişse de geçmiş kayıtlar değişmez.</div>';
  h+='<dl class="kv" style="padding:0">'+(c.ratesTs?'<dt>Son güncelleme</dt><dd>'+dtf.format(c.ratesTs)+(age>36*36e5?' <span class="pill low">eski</span>':'')+'</dd><dt>Kaynak</dt><dd>'+esc(c.ratesSrc||'Elle girildi')+(c.ratesDate?' · '+esc(c.ratesDate):'')+'</dd>':'<dt>Durum</dt><dd>Henüz alınmadı</dd>')+'</dl>';
  if(r.err)h+='<div class="err">'+esc(r.err)+'</div>';
  h+='<div class="two">'+CURS.filter(k=>k!=='TRY').map(k=>'<label>'+k+'<input type="text" inputmode="decimal" id="rate-'+k+'" value="'+(c.rates[k]?fq(c.rates[k]):'')+'" placeholder="0"></label>').join('')+'</div>'+
    '<div class="btn-row" style="margin-top:0"><button class="btn primary" data-a="ratefetch"'+(r.busy?' disabled':'')+'>'+(r.busy?'Alınıyor…':'İnternetten güncelle')+'</button><button class="btn" data-a="ratesave">Elle girilenleri kaydet</button></div>'+
    '<label class="check"><input type="checkbox" id="autorates"'+(c.autoRates!==false?' checked':'')+'><span>Açılışta otomatik güncelle<small>İnternet varsa günde birkaç kez, arka planda. Bağlantı yoksa son kurlar kullanılmaya devam eder.</small></span></label></div>';
  return h;
}
/* ================= Ayarlar: kontrol odası =================
 * Tepede gösterge şeridi (yedek durumu, veri, bağlantı, sürüm); masaüstünde solda sabit bölüm menüsü (kaydırdıkça
 * bulunduğunuz bölüm yanar), telefonda üstte kayan ikonlu sekmeler. Her bölüm ikonlu başlıklı bir paneldir. */
const sxSec=(id,ico,t,d,body)=>body?'<section class="sx-sec" id="sx-'+id+'" data-sx="'+id+'"><header class="sx-h"><span class="sx-hi">'+phI(ico)+'</span><div><h3>'+t+'</h3>'+(d?'<p>'+d+'</p>':'')+'</div></header>'+body+'</section>':'';
const noH2=h=>String(h||'').replace(/^\s*<h2[^>]*>.*?<\/h2>/,'');
function sxShell(secs,strip){
  const nav=secs.filter(x=>x[4]).map(x=>'<button class="sx-link" data-a="sxgo" data-v="'+x[0]+'">'+phI(x[1])+'<span>'+x[2]+'</span></button>').join('');
  return '<div class="setx">'+(strip||'')+'<div class="sx-wrap"><nav class="sx-nav" aria-label="Ayar bölümleri">'+nav+'</nav><div class="sx-body">'+
    secs.map(x=>sxSec(x[0],x[1],x[2],x[3],x[4])).join('')+'<p class="sx-ver">StokShizu '+APP_VERSION+'</p></div></div></div>';
}
/** Gösterge şeridi: dört küçük kadran gibi okunan bilgi. */
function sxStrip(){
  const b=backupState(),mode=SYNC.mode==='desktop'?'Bu bilgisayar':SYNC.mode==='remote'?(SYNC.info&&SYNC.info.server?'StokShizu sunucusuna bağlı':'Bilgisayara bağlı'):'Yalnızca bu cihaz';
  const kb=saveState.bytes?fq(Math.round(saveState.bytes/1024))+' KB':'—';
  const g=(ico,l,v,d,cls)=>'<div class="sx-g'+(cls?' '+cls:'')+'"><span class="sx-gi">'+phI(ico)+'</span><span><small>'+l+'</small><b>'+v+'</b><em>'+d+'</em></span></div>';
  return '<div class="sx-strip">'+
    (S.hub.remote?'':g('cloud-arrow-up','Yedek',b.label,b.lb?(b.days===0?'bugün alındı':b.days+' gün önce'):'hiç alınmadı','st-'+b.st))+
    g('database','Veri',fq(IDX.list.length)+' ürün',fq(D.moves.length)+' hareket · '+kb)+
    g(SYNC.mode==='remote'?'wifi-high':'devices','Bağlantı',mode,SYNC.mode==='desktop'&&SYNC.info&&SYNC.info.lan?'yerel ağ açık':'')+
    g('planet','Görünüm',THEME_L[getTheme()],'StokShizu '+APP_VERSION)+'</div>';
}
function setView(){
  if(!ready)return '<div class="loading">'+tbI()+'Veriler yükleniyor…</div>';
  if(!can('ayarlar'))return accountOnlyView();

  const ksw=(id,on,t,d)=>'<label class="sx-sw"><span><b>'+t+'</b><small>'+d+'</small></span><span class="switch-wrap"><input type="checkbox" role="switch" id="'+id+'"'+(on?' checked':'')+'><i></i></span></label>';
  let aiBody='<div class="card form sx-card kurt-set">'+'<div class="kurt-set-h">'+KURT_SVG+'<div><b>Stok Kurdu</b><div class="row-s">Programın tamamını bilir; sorularınızı yanıtlar, söylediğiniz işleri yapar: satış, ödeme, tahsilat, yeni ürün, fiyat ve stok düzeltme, ödeme planı, belge iptali, ayarlar ve ekranlar. Yazarak (Ctrl+J) ya da konuşarak (Ctrl+M, mikrofon) kullanılır.</div></div></div>'+
    '<div class="sx-sws">'+ksw('kurtauto',kurtAuto(),'Onaysız uygulasın','Açıkken Stok Kurdu söylediğiniz kaydı onay beklemeden yapar; bildirimdeki “Geri al” ile dönülür. Belge iptali her zaman onay ister. Kapalıyken (önerilen) önce özet kartı gösterir, “evet” ya da Onayla ile kaydeder.')+
    ksw('kurttts',kurtTts(),'Sesli yanıt','Mikrofonla konuşurken yanıtları Türkçe sesle okur; onay beklerken yeniden dinler.')+'</div></div>';
  if(SYNC.mode==='desktop'){
    const ai=SYNC.info&&SYNC.info.ai;
    aiBody+='<div class="card form sx-card"><div class="hint">Stok Kurdu uzun ve serbest cümleleri Claude ile anlar: satış, stok, cari, borç ve ayarlar bu cihazdaki veriden okunur; yalnızca istekle ilgili bilgiler Anthropic’e gönderilir (cari sorularında kişinin adı, bakiyesi ve son hareketleri; fotoğraftan doldururken ürün fotoğrafı; telefon yalnızca siz sorarsanız). Anahtar yokken çevrimdışı komutlar ve hızlı yanıt çalışır. Anahtarı <b>console.anthropic.com</b> adresinden alabilirsiniz; kullanım ücretlidir.</div>'+
      '<div class="row-s">Durum: <b>'+(ai?'Claude bağlı (API anahtarı kayıtlı)':'Anahtar yok — çevrimdışı mod')+'</b></div>'+
      '<div class="scanrow"><input type="password" id="aikey" placeholder="sk-ant-…" autocomplete="off" aria-label="API anahtarı"><button class="btn" data-a="aikeysave">Kaydet</button>'+(ai?'<button class="btn danger" data-a="aikeydel">Kaldır</button>':'')+'</div><div class="row-s">Anahtar yalnızca bu bilgisayardaki program ayarlarında saklanır; arayüze ve yedeklere girmez.</div></div>';
  }
  const storeBody='<div class="card form sx-card"><label>Mağaza adı / unvan<input type="text" id="c-company" value="'+esc(D.cfg.company)+'" placeholder="Raporlarda ve etiketlerde görünür"></label>'+
    '<div class="two"><label>Varsayılan KDV %<input type="text" inputmode="numeric" id="c-vat" value="'+esc(D.cfg.vatDefault)+'"></label><label>Tedarik süresi (gün)<input type="text" inputmode="numeric" id="c-lead" value="'+esc(D.cfg.leadDefault)+'"></label></div>'+
    '<div class="two"><label>Sipariş kapsama (gün)<input type="text" inputmode="numeric" id="c-cover" value="'+esc(D.cfg.coverDays)+'"></label><label>Ölü stok eşiği (gün)<input type="text" inputmode="numeric" id="c-dead" value="'+esc(D.cfg.deadDays)+'"></label></div>'+
    '<div class="two"><label><span>Uyarı e-postası <span class="opt">isteğe bağlı</span></span><input type="email" id="cmail" value="'+esc(D.cfg.mail)+'" placeholder="ornek@eposta.com"></label><label><span>Uyarı SMS numarası <span class="opt">isteğe bağlı</span></span><input type="tel" id="cphone" value="'+esc(D.cfg.phone)+'" placeholder="05xx xxx xx xx"></label></div>'+
    '<label class="check"><input type="checkbox" id="c-vatnew"'+(D.cfg.vatNew===true?' checked':'')+'><span>Yeni ürünlerde KDV açık gelsin<small>Var olan ürünleriniz değişmez.</small></span></label>'+
    '<label class="check"><input type="checkbox" id="custall"'+(D.cfg.custAll?' checked':'')+'><span>Her satışta müşteri adı ve telefonu zorunlu<small>Kapalıyken yalnızca seri takipli ürünlerin satışında ve iadesinde zorunludur.</small></span></label>'+
    '<button class="btn" data-a="cosave">Kaydet</button></div>';
  const impBody='<div class="card form sx-card"><div class="sx-sub">'+phI('file-xls')+'<b>Excel’den içe aktar</b></div><div class="hint">Sütunlar: SKU, Barkod, Ürün, Marka, Kategori, Beden, Renk, Birim, Para birimi, Alış, Satış, KDV, Min stok, Seri (evet/hayır), Stok. SKU, ürünün stok kodudur; aynı SKU varsa ürün güncellenir. Seri takipli ürünlerin stoğu mal kabulde seri okutarak girilir.</div>'+
    '<div class="btn-row" style="margin-top:0"><button class="btn" data-a="tmpl">Şablonu indir</button><label class="btn" style="font-weight:600">Dosya seç<input type="file" id="fx" accept=".xlsx,.csv" hidden></label></div></div>';
  const dangerBody='<details class="card pad danger-zone sx-card"><summary>Tüm verileri sil</summary><div class="form" style="padding:10px 0 0"><div class="hint">Ürünler, hareketler, belgeler ve ayarlar silinir. Önce yedek kodu alın.</div><button class="btn danger" data-a="wipe">'+(ui.confirm==='wipe'?'Emin misiniz? Onaylamak için tekrar dokunun':'Tüm verileri sil')+'</button></div></details>';

  const remoteBody=S.hub.remote?'<div class="card note" style="margin-top:2px"><b>Bu cihaz '+(SYNC.info&&SYNC.info.server?'StokShizu sunucusuna':'bilgisayara')+' bağlı.</b><div class="row-s">Veriler bilgisayarda durur ve oradan yedeklenir; burada yaptığınız her kayıt anında bilgisayara yazılır.</div><div class="btn-row"><button class="btn primary" data-a="rscan">Telefonu barkod okuyucu yap</button></div></div>':'';
  return sxShell([
    ['yedek','cloud-arrow-up','Yedek ve veri','Verilerinizi güvende tutun; başka cihaza taşıyın.',S.hub.remote?'':backupHtml()],
    ['bagli','wifi-high','Bağlantı','Bu cihaz verileri bilgisayardan alıyor.',remoteBody],
    ['kullanici','users-three','Kullanıcılar ve giriş','Kim girebilir, ne yapabilir.',noH2(accountsSectionHtml())],
    ['merkez','devices','Merkeze bağlan','Dükkândaki bütün telefonlar aynı kayıtlarla çalışsın.',SSMerkez.html()],
    ['cihaz','devices','Çoklu cihaz','Telefonlar ve ikinci bilgisayar aynı veriyle çalışır.',SYNC.mode==='desktop'?'<div class="card form sx-card" id="lanBox">'+lanBoxHtml()+'</div>':''],
    ['asistan','sparkle','Stok Kurdu','Yapay zekâ asistanı: sorar, söyler, yaptırırsınız.',aiBody],
    ['magaza','storefront','Mağaza','Unvan, KDV, tedarik ve uyarı varsayılanları.',storeBody],
    ['sube','storefront','Şubeler','İkinci dükkân ya da depo, aralarında ürün aktarma.',SSSube.settings()],
    ['terazi','barcode','Terazi barkodu','Kiloyla satılan ürünler için tartı etiketleri.',SSTerazi.settings(D)],
    ['kilit','lock-key','Uygulama kilidi','PIN ya da parmak iziyle açılsın.',SSKilit.settings()],
    ['sektor','package','Dükkân türü','Ne sattığınıza göre öneriler ve ek bölümler.',SEKU.settings()],
    ['belge','file-pdf','Belge ve garanti','Garanti belgesi ve bilgi fişinde görünenler.',(window.SSBelge?SSBelge.settings():'')+SSYazici.settings()],
    ['hatirlat','calendar-check','Hatırlatmalar','Bugün yapılacaklar, telefon bildirimi ve müşteriye mesaj.',SSHatirlatUI.settingsHtml()],
    ['doviz','currency-circle-dollar','Döviz kurları','Dövizli ürünlerin TL karşılığı.','<div id="ratesBox">'+ratesHtml()+'</div>'],
    ['gorunum','palette','Görünüm','Tema, saate göre renk, ses, titreşim ve yazı boyutu.',appearanceHtml()],
    ['vitrin','monitor-play','Vitrin','Panelin tepesindeki video ve vitrin modu.',noH2(vitrinSettingsHtml())],
    ['dosya','file-xls','Dosyalar','Excel’den içe aktarma ve dışa yazılan dosyalar.',impBody+filesHtml()],
    ['donem','lock-key','Dönem kapama','Kapanan ayın kayıtları değiştirilemez.',periodsHtml()],
    ['denetim','clock-counter-clockwise','Denetim kaydı','Kim, ne zaman, neyi değiştirdi.',auditHtml()],
    ['kilavuz','book','Kullanım kılavuzu','Sayfaları çevrilen resimli kitapçık.',guideSecHtml()],
    ['saglik','shield-check','Sağlık','Veri denetimi, depolama ve hata kaydı.',healthSecHtml()],
    ['tehlike','warning-circle','Tehlikeli bölge','Geri alınamaz işlemler.',dangerBody]
  ],sxStrip());
}
/* Ayarlar: kaydırdıkça bulunulan bölümün menü bağlantısı yanar. */
let sxRaf=0;
addEventListener('scroll',()=>{if(sxRaf||ui.tab!=='set')return;sxRaf=requestAnimationFrame(()=>{sxRaf=0;const secs=[...document.querySelectorAll('.sx-sec')];if(!secs.length)return;
  let cur=secs[0].dataset.sx;for(const s of secs){if(s.getBoundingClientRect().top<150)cur=s.dataset.sx}
  document.querySelectorAll('.sx-link').forEach(l=>l.classList.toggle('on',l.dataset.v===cur));
  const on=document.querySelector('.sx-link.on');if(on&&innerWidth<1000)on.scrollIntoView({block:'nearest',inline:'center'})})},{passive:true});
/* ---------- Kullanım kılavuzu: sayfaları çevrilen kitapçık (js/kitap.js + js/kilavuz.js) ---------- */
const KITAP_KEY='hmstock-kitap-sayfa';
const guidePage=()=>{try{return +localStorage.getItem(KITAP_KEY)||0}catch(e){return 0}};
function openGuide(start){
  if(!window.SSKitap||!window.SSKilavuz){toast('Kılavuz bu sürümde açılamadı.');return}
  const pages=SSKilavuz.pages({ART,version:APP_VERSION,company:D&&D.cfg?D.cfg.company:''});
  SSKitap.open({pages,start:start==null?guidePage():start,title:'Kullanım kılavuzu',toc:2,onAct:guideAct,onPage:i=>{try{localStorage.setItem(KITAP_KEY,String(i))}catch(e){}}});
}
/** Kitaptaki "uygulamada göster" düğmeleri: kitap kapanır, ilgili ekran açılır. */
function guideAct(act){
  const [k,v]=String(act).split(':');
  const click=(a,val)=>{const b=document.createElement('button');b.dataset.a=a;if(val)b.dataset.v=val;b.hidden=true;document.body.appendChild(b);b.click();b.remove()};
  if(k==='tab')go(v);
  else if(k==='set'){go('set');setTimeout(()=>{const e=document.getElementById('sx-'+v);if(e)e.scrollIntoView({behavior:'smooth',block:'start'})},160)}
  else if(k==='slip')click('slip',v);
  else if(k==='story')storyOpen(ymOf(Date.now()));
  else if(k==='vitrin'){if(window.SSVitrin)SSVitrin.open()}
  else click(k,v||'');
}
function guideSecHtml(){
  if(!window.SSKitap)return '';
  const pg=guidePage();
  return '<div class="card sx-card"><div class="kv-guide"><div class="kv-book" aria-hidden="true"><i class="shizu-ikon"></i></div><div class="grow"><b>Resimli kullanım kılavuzu</b>'+
    '<div class="row-s">'+(window.SSKilavuz?SSKilavuz.chapters(null).length:16)+' bölüm: satış, borç takibi, ödeme planı, hikâye, vitrin, yedekleme ve kısayollar. Sayfaları kitap gibi çevrilir; her bölümden ilgili ekrana geçilir.</div>'+
    '<div class="btn-row"><button class="btn primary" data-a="guide" data-v="">'+phI('book')+' '+(pg>2?'Kaldığım yerden aç (sayfa '+(pg+1)+')':'Kitapçığı aç')+'</button>'+(pg>2?'<button class="btn" data-a="guide" data-v="0">Baştan</button>':'')+'</div></div></div></div>';
}
/* ---------- Sağlık: veri denetimi, depolama izni, hata kaydı ---------- */
const errList=()=>{try{return JSON.parse(localStorage.getItem(ERR_KEY)||'[]')}catch(e){return []}};
/** Verinin bir kopyası üzerinde onarım denenir; bulunan sorun sayısı döner (asıl veri değişmez). */
function dataCheck(){try{const cp=JSON.parse(JSON.stringify(D)),n=[],r=C.repair(cp,n);return {issues:r.fixed+r.dropped,notes:n,neg:IDX.neg.length}}catch(e){logErr(e);return {issues:-1,notes:[String(e.message||e)],neg:0}}}
let storePersist=null;
function dataCheckHtml(){
  const c=dataCheck();
  return '<div class="sg-row"><span class="sg-i '+(c.issues===0&&!c.neg?'ok':'warn')+'">'+phI(c.issues===0&&!c.neg?'check-circle':'warning-circle')+'</span><div class="grow"><b>Veri denetimi</b><div class="row-s">'+
    (c.issues===0?'Kayıtlar sağlam: bozuk, eksik ya da çakışan kayıt yok.':c.issues>0?esc(c.notes.join(' · ')):'Denetim çalışmadı: '+esc(c.notes[0]||''))+
    (c.neg?' · <b>'+c.neg+'</b> üründe stok eksiye düşmüş (sayım hareketiyle düzeltin).':'')+'</div></div>'+
    (c.issues>0?'<button class="btn primary" data-a="sgfix">Onar</button>':'')+'</div>'+SSDuzeltme.row();
}
/* Denetim bütün kayıtları kopyalayıp gezer; binlerce kayıtta ekranı bekletir. Bu yüzden ekran çizildikten sonra,
   bölüm görünmeye yaklaşınca çalışır ve kayıtlar değişene kadar (aynı IDX) sonucu saklanır. */
let sgMemo={idx:null,h:''};
function healthLater(){
  const b=$('#sg-data');if(!b||sgMemo.idx===IDX)return;
  const run=()=>{if(!b.isConnected)return;if(sgMemo.idx!==IDX)sgMemo={idx:IDX,h:dataCheckHtml()};b.innerHTML=sgMemo.h};
  if(!window.IntersectionObserver){setTimeout(run,300);return}
  const o=new IntersectionObserver(l=>{if(l.some(x=>x.isIntersecting)){o.disconnect();setTimeout(run,60)}},{rootMargin:'200px'});o.observe(b);
}
function healthSecHtml(){
  const errs=errList().slice().reverse(),bytes=saveState.bytes;
  let h='<div class="card form sx-card sg"><div id="sg-data">'+(sgMemo.idx===IDX?sgMemo.h:'<div class="sg-row"><div class="grow"><b>Veri denetimi</b><div class="row-s">Kayıtlar denetleniyor…</div></div></div>')+'</div>';
  h+='<div class="sg-row"><span class="sg-i">'+phI('database')+'</span><div class="grow"><b>Depolama</b><div class="row-s">'+
    (storePersist===true?'Tarayıcı verileri kalıcı tutuyor (yer azalınca silinmez).':storePersist===false?'Tarayıcı kalıcı depolama izni vermedi; düzenli yedek alın.':'Kalıcı depolama bilgisi yok.')+
    (bytes?' · Veri boyutu <b>'+(bytes/1024).toFixed(0)+' KB</b>':'')+(saveState.ts?' · Son kayıt '+dtl.format(saveState.ts):'')+'</div></div></div>';
  h+='<div class="sg-row"><span class="sg-i">'+phI('info')+'</span><div class="grow"><b>Hata kaydı</b><div class="row-s">'+(errs.length?'Bu cihazda son '+errs.length+' beklenmeyen hata (yeniden eskiye). Destek için kopyalayıp iletin.':'Bu cihazda kayıtlı hata yok.')+'</div></div></div>';
  if(errs.length)h+='<ol class="sg-err">'+errs.slice(0,8).map(x=>'<li><small>'+esc(dtl.format(x.t))+' · '+esc(x.v||'')+' · '+esc(x.tab||'')+'</small><span>'+esc(x.m)+'</span></li>').join('')+'</ol><div class="btn-row"><button class="btn" data-a="sgcopy">'+phI('copy')+' Kopyala</button><button class="btn" data-a="sgclr">Kaydı temizle</button></div>';
  return h+'</div>';
}
function sgFix(){
  const n=[];let r;try{r=C.repair(D,n)}catch(e){logErr(e);toast('Onarım yapılamadı: '+(e.message||e));return}
  n.forEach(x=>audit('Veri onarımı','',x));changed(null);toast(r.fixed+r.dropped?'Onarıldı: '+n.join(' · '):'Onarılacak bir şey yok.',5200);
}
/* Hata kaydı: son 20 beklenmeyen hata yerel olarak saklanır (Ayarlar → Hakkında'dan kopyalanabilir). */
const ERR_KEY='hmstock-hatalar';
function logErr(e){try{const a=JSON.parse(localStorage.getItem(ERR_KEY)||'[]');a.push({t:Date.now(),v:APP_VERSION,tab:ui&&ui.tab,m:String(e&&e.message||e).slice(0,300),s:String(e&&e.stack||'').split('\n').slice(0,4).join(' | ').slice(0,500)});localStorage.setItem(ERR_KEY,JSON.stringify(a.slice(-20)))}catch(x){}}
let errToastT=0;
addEventListener('error',e=>{if(!e.error)return;logErr(e.error);if(Date.now()-errToastT>60000&&ready){errToastT=Date.now();toast('Beklenmeyen bir sorun oldu; verileriniz güvende. Sürerse sayfayı yenileyin.',4200)}});
addEventListener('unhandledrejection',e=>{logErr(e.reason);if(Date.now()-errToastT>60000&&ready){errToastT=Date.now();toast('Bu işlem tamamlanamadı: '+String(e.reason&&e.reason.message||e.reason||'bilinmeyen hata').slice(0,90)+'. Verileriniz güvende.',5200)}});
function render(){
  renderHeader();
  const m=$('#main');
  // Bir görünüm hata verirse sayfa boş kalmaz: verilerin güvende olduğunu söyleyen, yeniden denenebilir bir kart çıkar
  let vh;
  try{vh=ui.tab==='home'?homeView():ui.tab==='stock'?stockView():ui.tab==='tx'?txView():ui.tab==='report'?reportView():ui.tab==='cari'?cariView():setView()}
  catch(e){console.error(e);logErr(e);vh='<div class="card warn has-art">'+artStatus('kopuk','Hata')+'<div><b>Bu sayfa çizilirken bir sorun oldu.</b><div class="row-s">Verileriniz güvende; hiçbir kayıt silinmedi. Yeniden deneyin, sorun sürerse Ayarlar → Yedek’ten yedek alıp bize hata kaydını iletin.</div><div class="row-s mono" style="opacity:.7">'+esc(String(e&&e.message||e).slice(0,160))+'</div><div class="btn-row"><button class="btn primary" data-a="tab" data-v="'+esc(ui.tab)+'">Yeniden dene</button>'+(ui.tab!=='home'?'<button class="btn" data-a="tab" data-v="home">Panele dön</button>':'')+'</div></div></div>'}
  m.innerHTML=vh;
  m.classList.remove('fade');void m.offsetWidth;m.classList.add('fade');
  renderSaveBanner();
  if(ui.tab==='report'){const r=$('.rtabs'),c=r&&r.querySelector('[aria-pressed="true"]');if(c)r.scrollLeft=c.offsetLeft-r.offsetLeft-(r.clientWidth-c.offsetWidth)/2}
  if(ui.tab==='home'&&window.SSVitrin)SSVitrin.mount();
  if(ui.tab==='set')healthLater();
  // her sekmede gök kadranı birkaç derece döner (sekme değişiminin hareketi)
  if(window.SSSky&&ui.lastTab!==ui.tab){ui.lastTab=ui.tab;SSSky.turn(-TABS.findIndex(t=>t[0]===ui.tab)*7)}
  document.body.dataset.tab=ui.tab;
  if(ready)SSHatirlatUI.sync();
  if(ready&&window.SSStars){const f=()=>{try{SSStars.set(salesMonths())}catch(e){}};window.requestIdleCallback?requestIdleCallback(f,{timeout:800}):setTimeout(f,60)}
  if(ui.tab==='home'&&ready)setTimeout(()=>{milestoneCheck();if(!document.querySelector('.cel'))targetCheck()},700);
  if($('#qs')&&ui.tab!=='tx')qsRefresh();
  if(!$('#qsfab'))document.body.insertAdjacentHTML('beforeend','<button class="qs-fab" id="qsfab" data-a="qsale" aria-label="Hızlı satış">'+phI('shopping-cart-simple')+'<span>Sat</span></button>');
}
function go(t){if(!canTab(t)){toast(noPerm());return}const run=()=>{ui.tab=t;ui.confirm='';render();window.scrollTo(0,0)};if(window.SSPage&&ui.tab!==t){const i0=TABS.findIndex(x=>x[0]===ui.tab),i1=TABS.findIndex(x=>x[0]===t);document.documentElement.dataset.dir=i1>=i0?'r':'l';SSPage.turn(run)}else run()}

/* ================= PDF ================= */
function pdfBytes(title,sub,head,rows,widths,right,foot){
  const W=842,H=595,M=28,RH=15;
  const tot=widths.reduce((a,b)=>a+b,0),sc=(W-2*M)/tot,cw=widths.map(x=>x*sc),FS=tot>850?7:8;
  const Y=SSPdfYazi,T=Y.text;
  const xs=[];let acc=M;cw.forEach(x=>{xs.push(acc);acc+=x});
  // Sağa yaslı sütun (tutar) kesilmez, sığmazsa küçülür; yazı sütunu üç noktayla kısalır.
  const cell=(i,v,b)=>{const m=cw[i]-6,F=b?'F2':'F1';if(!right(i))return T(xs[i]+3,y,FS,F,Y.fit(v,m,FS,b));const w=Y.w(v,FS,b),z=w>m?FS*m/w:FS;return T(xs[i]+cw[i]-3-Y.w(v,z,b),y,z,F,v)};
  const store=[];let cur,y;
  const start=()=>{cur='';y=H-M-8;cur+=T(M,y,14,'F2',Y.fit(title,W-2*M,14,1));y-=15;cur+=T(M,y,8,'F1',Y.fit(sub,W-2*M,8));y-=22;
    cur+='0.90 g '+M+' '+(y-4)+' '+(W-2*M)+' '+RH+' re f 0 g\n';head.forEach((hd,i)=>{cur+=cell(i,hd,1)});y-=RH};
  start();
  rows.forEach(r=>{
    if(y<M+24){store.push(cur);start()}
    cur+='0.85 G 0.4 w '+M+' '+(y-4)+' m '+(W-M)+' '+(y-4)+' l S 0 G\n';
    r.forEach((v,i)=>{cur+=cell(i,typeof v==='number'?nf.format(v):v)});
    y-=RH;
  });
  (foot||[]).forEach(f=>{if(y<M+24){store.push(cur);start()}y-=4;cur+=T(W-M-3-Y.w(f,9,1),y,9,'F2',f);y-=RH});
  store.push(cur);
  const n=store.length,stamp=new Date().toLocaleString('tr-TR');
  return Y.file(store.map((c,i)=>c+T(M,16,7,'F1',(D.cfg.company||'StokShizu')+' - '+stamp+' - Sayfa '+(i+1)+'/'+n)),W,H);
}
async function blobB64(blob){const buf=new Uint8Array(await blob.arrayBuffer());let s='';for(let i=0;i<buf.length;i+=0x8000)s+=String.fromCharCode.apply(null,buf.subarray(i,i+0x8000));return btoa(s)}
/* Android WebView'de <a download> çalışmaz; APK'da ve masaüstünde dosya Belgeler/StokShizu altına yazılır. */
async function saveBlob(name,blob){
  if(TEL()){const r=await SSTelefon.saveBlob(name,blob);toast(r.ok?'Kaydedildi: '+(r.path||name):'Dosya kaydedilemedi: '+(r.error||'bilinmeyen hata'),r.ok?undefined:6000);return {ok:!!r.ok}}
  if(fsMode()){
    try{await S.fs.writeBase64(S.DOC_DIR+'/'+name,await blobB64(blob),'DOCUMENTS');toast('Kaydedildi: Belgeler/'+S.DOC_DIR+'/'+name);return {ok:true}}
    catch(e){try{await S.fs.writeBase64(FS_DIR+'/disa-aktarim/'+name,await blobB64(blob));toast('Kaydedildi: '+FS_DIR+'/disa-aktarim/'+name);return {ok:true}}catch(x){toast('Dosya kaydedilemedi: '+((x&&x.message)||x));return {ok:false}}}
  }
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);
  if(inWebView()&&!(window.AndroidAPI&&AndroidAPI.onBlobDownloaded))setTimeout(()=>toast('İndirme başlamadıysa bu APK dosya indirmeyi desteklemiyor. Yedek için “Yedek kodu”, tablolar için “Tabloyu kopyala”yı kullanın.'),900);
  return {ok:inWebView()&&!(window.AndroidAPI&&AndroidAPI.onBlobDownloaded)?null:true};   // tarayıcı indirmenin bittiğini bildirmez
}
const stampName=()=>{const d=new Date();return d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0')};
function exportXlsx(kind){
  const t=tblFor(kind);
  saveBlob('stokshizu-'+kind+'-'+stampName()+'.xlsx',xlsxOf(t,'Rapor'));
}
function exportPdf(kind){
  const t=tblFor(kind),sub=(D.cfg.company?D.cfg.company+' - ':'')+t.rows.length+' satır - '+new Date().toLocaleDateString('tr-TR');
  saveBlob('stokshizu-'+kind+'-'+stampName()+'.pdf',new Blob([pdfBytes(t.title,sub,t.head,t.rows,t.w,t.right)],{type:'application/pdf'}));
}
/* ---------- Barkod ve etiket (js/barcode.js) ---------- */
const BCX=window.SSBarcode;
const bcTaken=code=>!!IDX.byCode[lc(code)];
function bcHint(code){
  code=String(code||'').trim();
  if(!BCX)return '';
  if(!code)return 'Barkodu yoksa <b>Oluştur</b> ile mağaza içi geçerli bir EAN-13 barkod üretin; etiketini ürün kartından yazdırabilirsiniz.';
  const r=BCX.inspect(code);
  const fixB=(c,t)=>' <button type="button" class="btn" style="min-height:28px;padding:2px 10px;margin-left:4px" data-a="fixbc" data-v="'+esc(c)+'">'+t+'</button>';
  if(r.gtin&&!r.valid)return '<span style="color:var(--amber)">'+r.gtin+' kontrol hanesi hatalı; doğrusu <b>'+esc(r.expected)+'</b> olmalı.</span>'+fixB(r.expected,'Düzelt')+(r.complete?' ya da EAN-13: <b>'+esc(r.complete)+'</b>'+fixB(r.complete,'13. haneyi ekle'):'')+'<br>Böyle kaydederseniz etikete yazdığınız rakamlarla <b>Code 128</b> olarak basılır.';
  if(r.complete)return (code.length===12?'12 hane girildi: EAN-13 için kontrol hanesi eksik olabilir → <b>':'7 hane girildi: EAN-8 için kontrol hanesi eksik olabilir → <b>')+esc(r.complete)+'</b>'+fixB(r.complete,'Kontrol hanesini ekle')+'<br>Eklemezseniz yazdığınız rakamlarla <b>Code 128</b> olarak basılır.';
  if(r.valid)return '✓ Geçerli '+r.type+' barkodu'+(code.startsWith('2')&&code.length===13?' (mağaza içi)':'')+'. Etikette çubukların altındaki rakamlar: <b class="num">'+esc(code)+'</b>';
  if(r.type)return 'Etikete yazdığınız haliyle (<b class="num">'+esc(code)+'</b>) <b>Code 128</b> olarak basılır.';
  return '<span style="color:var(--red)">Barkodda Türkçe harf veya özel işaret olamaz; etikete basılamaz.</span>';
}
/** Formda canlı önizleme: yazılan kod hangi sembolojiyle ve hangi rakamlarla basılacaksa aynen onu çizer. */
function bcPrev(code){code=String(code||'').trim();if(!code||!BCX)return '';try{return BCX.svg(code,{module:2,height:54})}catch(e){return '<span class="err">'+esc(e.message)+'</span>'}}
function syncBc(code){const h=$('#bc-hint');if(h)h.innerHTML=bcHint(code);const p=$('#bc-prev');if(p){const c=String(code||'').trim();p.hidden=!c;p.innerHTML=bcPrev(c)}}
/** Ürünün etikete basılacak kodu: barkodu, yoksa SKU (Code 128). Programın okuyucusu ikisini de tanır. */
const labelCode=it=>it.barcode||it.sku;
function labelSvg(it){
  let bars='';
  try{bars=BCX.svg(labelCode(it),{module:2,height:58})}catch(e){bars='<div class="err">'+esc(e.message)+'</div>'}
  const p=D.prices[it.sku]||{sell:0,cur:'TRY'};
  return '<div class="lbl"><div class="lbl-h"><b>'+esc(label(it))+'</b><span>'+(it.flex?'':esc(cfx(p.sell||0,p.cur||'TRY')))+'</span></div><div class="lbl-s">'+esc(it.sku)+(D.cfg.company?' · '+esc(D.cfg.company):'')+'</div><div class="lbl-b">'+bars+'</div></div>';
}
/** A4 etiket sayfası: 3×7, 63,5×38,1 mm (Avery L7160 ölçüsü); düz kâğıtta kesim çerçevesi. */
function labelPdf(list){
  const mm=v=>v*72/25.4,PW=595.28,PH=841.89,LW=mm(63.5),LH=mm(38.1),X0=mm(7.2),Y0=mm(15.1),PX=mm(66),PY=mm(38.1),PER=21;
  const Y=SSPdfYazi,T=Y.text;
  const pages=[];let cur='',skipped=0;
  list.forEach((it,k)=>{
    const i=k%PER;if(i===0&&k>0){pages.push(cur);cur=''}
    const col=i%3,row=Math.floor(i/3),x=X0+col*PX,top=PH-Y0-row*PY,pad=8,iw=LW-2*pad;
    cur+='0.85 G 0.3 w '+x.toFixed(2)+' '+(top-LH).toFixed(2)+' '+LW.toFixed(2)+' '+LH.toFixed(2)+' re S 0 G\n';
    const p=D.prices[it.sku]||{sell:0,cur:'TRY'},price=it.flex?'':new Intl.NumberFormat('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2}).format(p.sell||0)+' '+(!p.cur||p.cur==='TRY'?'TL':p.cur);
    cur+=T(x+pad,top-15,8.5,'F2',Y.fit(label(it),iw,8.5,1));
    cur+=T(x+pad,top-26,6.5,'F1',Y.fit(it.sku,iw-Y.w(price,10,1)-8,6.5));
    cur+=T(x+LW-pad-Y.w(price,10,1),top-26,10,'F2',price);
    let enc;try{enc=BCX.encode(labelCode(it))}catch(e){skipped++;cur+=T(x+pad,top-60,7,'F1','Barkod basılamadı');return}
    const total=enc.modules.length+enc.quiet*2,mw=Math.min(1.4,iw/total),bw=total*mw,bx=x+(LW-bw)/2+enc.quiet*mw,bh=LH-50,by=top-LH+14;
    cur+='0 g\n';
    const gd=enc.type==='Code 128'?0:5;
    for(const b of BCX.bars(enc))cur+=(bx+b.x*mw).toFixed(3)+' '+(by-(b.guard?gd:0)).toFixed(2)+' '+(b.w*mw).toFixed(3)+' '+(bh+(b.guard?gd:0)).toFixed(2)+' re\n';
    cur+='f\n';
    // rakamlar çubukların altında GS1 düzeniyle: kodlanan kodun aynısı, aynı hizada
    const sx=bx-enc.quiet*mw,fsd=enc.type==='Code 128'?Math.min(8,iw/Math.max(.1,Y.w(enc.text,1))):Math.min(8.5,mw*6.2);
    for(const p of BCX.textLayout(enc)){const fs=p.small?fsd*0.8:fsd,w=Y.w(p.s,fs),px=sx+p.x*mw-(p.a==='middle'?w/2:p.a==='end'?w:0);cur+=T(px,top-LH+5.5,fs,'F1',p.s)}
  });
  pages.push(cur);
  return {bytes:Y.file(pages,PW,PH),pages:pages.length,skipped};
}
function saveLabels(list,name){
  if(!list.length){toast('Etiket basılacak ürün yok.');return}
  const r=labelPdf(list);
  saveBlob(name,new Blob([r.bytes],{type:'application/pdf'}));
  audit('Etiket PDF',list.length===1?list[0].sku:'',list.length+' etiket · '+r.pages+' sayfa'+(r.skipped?' · '+r.skipped+' basılamadı':''));
}

function docPdf(id){
  const d=D.docs[id];if(!d)return;
  const fin=true,t=C.docTotals(d);
  const head=['SKU','Ürün','Seri no','Miktar'].concat(fin?['Birim','KDV %','Tutar']:[]);
  // Seri numaraları kesilmez: hücreye sığmayanlar alt satırlara yazılır.
  const snRows=l=>{const o=[];for(const s of l.sn||[]){const i=o.length-1;if(i>=0&&(o[i]+', '+s).length<=26)o[i]+=', '+s;else o.push(s)}return o.length?o:['']};
  const rows=d.lines.flatMap(l=>snRows(l).map((s,i)=>i?['','',s,''].concat(fin?['','','']:[]):[l.sku,itemLabel(l.sku),s,l.q].concat(fin?[cfx(l.price,d.cur),l.vat,cfx(l.q*l.price,d.cur)]:[])));
  const ph=(D.parties[d.party]||{}).phone;
  const sub=DOC_KINDS[d.kind].l+' - '+new Date(d.ts).toLocaleString('tr-TR')+(d.party?' - '+partyName(d.party)+(ph?' '+ph:''):'')+(d.kind!=='po'?' - Ödeme: '+(K.PAY_L[K.payOf(d)]||''):'')+(d.status==='void'?' - İPTAL EDİLDİ':'');
  const foot=fin?['KDV hariç: '+cfx(t.net,d.cur),'KDV: '+cfx(t.vat,d.cur),'Genel toplam: '+cfx(t.gross,d.cur)]:[];
  saveBlob(d.no+'.pdf',new Blob([pdfBytes((D.cfg.company?D.cfg.company+' - ':'')+d.no,sub,head,rows,fin?[90,170,120,40,70,35,80]:[100,220,160,50],i=>i>=3&&i!==5,foot)],{type:'application/pdf'}));
}

/* ================= Excel içe aktarma ================= */
const FIELD_ALIAS={sku:['sku','stokkodu','urunkodu','kod'],barcode:['barkod','barcode','ean'],model:['urun','urunadi','model','ad','adi','aciklama','name'],brand:['marka','brand'],cat:['kategori','category','grup'],beden:['beden','olcu','boyut','kasa','size'],renk:['renk','color','kadran'],unit:['birim','unit'],buy:['alis','alisfiyati','maliyet','buy'],sell:['satis','satisfiyati','fiyat','sell'],min:['min','minstok','minimum','minimumstok','kritikstok'],cur:['parabirimi','doviz','currency','kur'],vat:['kdv','vat','kdvorani'],serial:['seri','seritakibi','serial']};
/* Stok sütunu: “Stok”, “Miktar”, “Adet” ya da eski şablonlardaki “Stok: <depo>” sütunları (birden çoksa toplanır). */
function mapHeaders(keys){
  const fm={},wm=[];
  keys.forEach(k=>{const n=norm(String(k).replace(/\((tl|try|₺|kdv dahil|kdv hariç|%)\)/gi,''));
    for(const f in FIELD_ALIAS){if(fm[f]===undefined&&FIELD_ALIAS[f].includes(n)){fm[f]=k;return}}
    if(n==='stok'||n==='miktar'||n==='adet'||n==='mevcut'||n==='stokmiktari'||n==='stokadedi'||/^\s*stok\s*:/i.test(k))wm.push(k);
  });
  return {fm,wm};
}
function parseImport(rows){
  if(!rows.length)return {err:['Dosyada veri satırı bulunamadı.'],ok:[],news:0,upd:0,bad:0};
  const {fm,wm}=mapHeaders(Object.keys(rows[0]));
  const errs=[];if(fm.sku===undefined)errs.push('“SKU” sütunu bulunamadı.');if(fm.model===undefined)errs.push('“Ürün” sütunu bulunamadı.');
  if(errs.length)return {err:errs,ok:[],news:0,upd:0,bad:0};
  const own0=fm.renk===undefined&&['Ort. maliyet','Stok değeri','Satış değeri'].every(k=>k in rows[0]);   // renk sütunu olmayan eski stok raporumuz: Ürün = "model — renk · ölçü"
  const ok=[],seen=new Set(),seenBc=new Set(),rowErr=[];let news=0,upd=0,bad=0;
  rows.forEach((r,i)=>{
    const line=i+2,g=f=>fm[f]===undefined?'':String(r[fm[f]]==null?'':r[fm[f]]).trim();
    const sku=g('sku');let model=g('model'),pr=g('renk'),pb=g('beden');
    const x0=D.items[sku];if(x0&&x0.model&&model!==x0.model&&(model===label(x0)||(own0&&model.startsWith(x0.model+' — '))))model=x0.model;
    else if(own0&&!x0){const p=SSCore.splitLabel(model);model=p.model;pr=p.renk;pb=p.beden}
    if(!sku&&!model&&Object.values(r).every(v=>String(v).trim()===''))return;
    const bad1=m=>{bad++;if(rowErr.length<8)rowErr.push('Satır '+line+': '+m)};
    if(!sku)return bad1('SKU boş.');if(/[\/\\'"\s]/.test(sku))return bad1('SKU geçersiz karakter içeriyor ('+sku+').');
    if(seen.has(lc(sku)))return bad1('SKU dosyada tekrar ediyor ('+sku+').');
    const own=IDX.byCode[lc(sku)];if(own&&own!==sku)return bad1('SKU başka bir ürünün SKU’su ya da barkoduyla çakışıyor ('+sku+' ↔ '+own+').');
    const bcv=g('barcode');if(bcv){const o=IDX.byCode[lc(bcv)];if((o&&o!==sku)||seenBc.has(lc(bcv)))return bad1('Barkod başka bir üründe kayıtlı ya da dosyada tekrar ediyor ('+bcv+').')}if(!model)return bad1('Ürün adı boş ('+sku+').');
    const num=f=>g(f)===''?NaN:pnum(typeof r[fm[f]]==='number'?r[fm[f]]:f==='vat'?g(f).replace('%',''):g(f)),buy=num('buy'),sell=num('sell'),min=num('min');let vat=num('vat');
    if(typeof r[fm.vat]==='number'&&vat>0&&vat<1)vat=r2(vat*100);   // yüzde biçimli hücre: %20 = 0,2
    if(g('vat')!==''&&!(vat>=0&&vat<=100))return bad1('KDV geçersiz ('+sku+').');
    if(g('buy')!==''&&(isNaN(buy)||buy<0))return bad1('Alış fiyatı geçersiz ('+sku+').');
    if(g('sell')!==''&&(isNaN(sell)||sell<0))return bad1('Satış fiyatı geçersiz ('+sku+').');
    if(g('min')!==''&&(isNaN(min)||min<0))return bad1('Min stok geçersiz ('+sku+').');
    const cur=g('cur').toUpperCase().replace('TL','TRY');if(cur&&!CURS.includes(cur))return bad1('Para birimi geçersiz ('+cur+').');
    const ex=D.items[sku],serial=g('serial')?/^(e|evet|1|x|true|yes)/i.test(g('serial')):(ex?!!ex.serial:false);
    const qty={};let qbad=false;
    let tq=null;for(const k of wm){const raw=r[k];if(String(raw).trim()==='')continue;const q=pnum(raw);if(isNaN(q)||q<0){qbad=true;break}tq=(tq||0)+q}
    if(tq!=null)qty[WH()]=tq;
    if(qbad)return bad1('Stok miktarı geçersiz ('+sku+').');
    if(serial&&Object.keys(qty).length&&!(ex&&tq===(IDX.tot[sku]||0)))return bad1(sku+' seri takipli: stok içe aktarılamaz, mal kabulde seri okutun.');
    seen.add(lc(sku));if(bcv)seenBc.add(lc(bcv));ex?upd++:news++;
    ok.push({sku,barcode:g('barcode'),model,brand:g('brand'),cat:g('cat'),beden:pb,renk:pr,unit:g('unit'),buy,sell,min,vat,cur,serial,qty,exists:!!ex});
  });
  const un=Object.keys(rows[0]).filter(k=>!/^__EMPTY/.test(k)&&!Object.values(fm).includes(k)&&!wm.includes(k));
  const warn=[];if(fm.buy===undefined||fm.sell===undefined)warn.push((fm.buy===undefined&&fm.sell===undefined?'Alış ve satış fiyatı':fm.buy===undefined?'Alış fiyatı':'Satış fiyatı')+' sütunu bulunamadı; yeni ürünlerde 0 yazılır.');
  if(un.length)warn.push('Kullanılmayan sütunlar: '+un.join(', '));
  return {err:rowErr,warn,ok,news,upd,bad};
}
async function readFile(file){
  try{
    const rows=SSExcel.toRows(SSExcel.read(new Uint8Array(await file.arrayBuffer())));
    const p=ui.importPrev=parseImport(rows);
    openSheet('<h3>İçe aktarma önizleme</h3><div class="kpis" style="margin-top:12px">'+kpi('Yeni ürün',p.news)+kpi('Güncellenecek',p.upd)+'</div>'+
      (p.bad?'<div class="card kpi" style="margin-top:10px"><div class="l">Hatalı satır (atlanacak)</div><div class="v num" style="color:var(--red)">'+p.bad+'</div></div>':'')+
      (p.err.length?'<div class="err" style="margin-top:10px">'+p.err.map(esc).join('<br>')+'</div>':'')+
      ((p.warn||[]).length?'<div class="hint" style="margin-top:10px;color:var(--amber)">'+p.warn.map(esc).join('<br>')+'</div>':'')+
      (p.ok.length?'<div class="hint" style="margin-top:10px">İlk satırlar: '+p.ok.slice(0,3).map(r=>esc(r.model)+' · alış '+(isNaN(r.buy)?'—':fq(r.buy))+' · satış '+(isNaN(r.sell)?'—':fq(r.sell))).join('<br>')+'</div>':'')+
      '<div class="hint" style="margin-top:10px">Yeni ürünlerde stok “açılış bakiyesi”, mevcut ürünlerde fark “sayım” olarak kaydedilir.</div>'+
      '<div class="btn-row"><button class="btn primary" data-a="importgo"'+(p.ok.length?'':' disabled')+'>'+p.ok.length+' satırı içe aktar</button><button class="btn" data-a="close">Vazgeç</button></div>');
  }catch(e){toast('Dosya okunamadı: '+(e.message||e),7000)}
}
function runImport(){
  const p=ui.importPrev;if(!p||!p.ok.length)return;
  SEKU.pin(true);
  const snap={items:Object.assign({},D.items),prices:Object.assign({},D.prices)};
  const moves=[];
  p.ok.forEach(r=>{
    const ex=D.items[r.sku],ep=D.prices[r.sku]||{buy:0,sell:0,cur:'TRY'};
    D.items[r.sku]=Object.assign({},ex||{},{sku:r.sku,barcode:r.barcode||(ex&&ex.barcode)||'',model:r.model,brand:r.brand||(ex&&ex.brand)||'',cat:r.cat||(ex&&ex.cat)||'Genel',beden:r.beden||(ex&&ex.beden)||'',renk:r.renk||(ex&&ex.renk)||'',unit:r.unit||(ex&&ex.unit)||SEK.of(D).birim,min:isNaN(r.min)?(ex?ex.min||0:0):r.min,vat:isNaN(r.vat)?(ex?ex.vat:newVat()):r.vat,serial:ex&&(IDX.tot[r.sku]||0)!==0?!!ex.serial:r.serial,active:ex?ex.active!==false:true});
    D.prices[r.sku]={buy:isNaN(r.buy)?ep.buy:r.buy,sell:isNaN(r.sell)?ep.sell:r.sell,cur:r.cur||ep.cur||'TRY'};
    for(const w in r.qty){const cur=r.exists?SSSube.here(D,IDX,r.sku):0,d=r.qty[w]-cur;if(d===0)continue;
      moves.push(r.exists?{ty:'adj',sku:r.sku,wh:w,q:d,rs:'Periyodik sayım',nt:'Excel içe aktarma'}:{ty:'in',sku:r.sku,wh:w,q:r.qty[w],rs:'Açılış bakiyesi',nt:'Excel içe aktarma'})}
  });
  IDX=C.buildIndex(D);
  if(moves.length){const e=postMoves(moves,{silent:true});if(e){D.items=snap.items;D.prices=snap.prices;IDX=C.buildIndex(D);toast('İçe aktarılamadı: '+e);return}}
  audit('Excel içe aktarma','',p.news+' yeni, '+p.upd+' güncelleme, '+moves.length+' stok hareketi');
  ui.importPrev=null;closeSheet();changed(moves.map(m=>dayKey(m.ts)));toast(p.ok.length+' ürün içe aktarıldı');
}
function downloadTemplate(){
  const head=['SKU','Barkod','Ürün','Marka','Kategori','Beden','Renk','Birim','Para birimi','Alış','Satış','KDV','Min stok','Seri','Stok'];
  const ex1=['ORN-KULAK-SIY','8690101000010','Kablosuz Kulaklık','Örnek Marka','Elektronik','','Siyah','Adet','TRY',450,899,20,5,'hayır',10];
  const ex2=['ORN-TERMOS-GRI','8690101000027','Termos 750 ml','Örnek Marka','Ev','750 ml','Gri','Adet','USD',12,25,'',2,'evet',''];
  saveBlob('stokshizu-sablon.xlsx',new Blob([SSExcel.write([head,ex1,ex2],'Ürünler',head.map(h=>Math.max(10,h.length+2)))],{type:XLSX_MIME}));
}
/** Yedek parolası kuruluysa dosya şifrelenir ve uzantısı .shizu olur. */
async function saveBackup(name,blob){const a=await SSSifre.oku();return saveBlob(name+'-'+stampName()+(a?'.shizu':'.json'),a?await SSSifre.kilitle(blob,a):blob)}
async function fullExport(){backupSaved(await saveBackup('stokshizu-yedek',new Blob([S.pack(D)],{type:'application/json'})),'Yedek dosyası (indirme)')}
/** Yedek ancak dosya yazılınca "alındı" sayılır; sonucu öğrenilemeyen eski web görünümünde kullanıcıya sorulur. */
function backupSaved(r,how){if(r.ok)markBackup(how);else if(r.ok===null)setTimeout(()=>toastAct('Dosya indiyse onaylayın; inmediyse yedek alınmış sayılmaz.','Dosya indi',()=>{markBackup(how);toast('Yedek alındı')},20000),1000);return r.ok}
/** Yedeği denetler, şu anki verinin kopyasını alır, sonra değiştirir. Herhangi bir adım olmazsa veri olduğu gibi kalır. */
async function applyRestore(raw,src){
  const bad=S.checkBackup(raw,C.MAX_VER);if(bad){toast(bad,6000);return false}
  let nd;try{nd=migr(raw);C.buildIndex(nd)}catch(e){logErr(e);toast('Yedek okunamadı; verileriniz değişmedi.',6000);return false}
  if(!ready||D.moves.length||Object.keys(D.items).length||Object.keys(D.parties).length||D.cari.length||D.gider.length||D.kasa.length){
    const u=await S.undoCopy(ready?S.pack(D):'');
    if(!u.ok&&!ui.noUndo){ui.noUndo=true;toast('Şu anki verinin kopyası alınamadı ('+u.reason+'). Yine de geri yüklemek için işlemi tekrarlayın.',8000);return false}
  }
  ui.noUndo=false;ui.backups=null;
  const first=!ready;D=nd;ready=true;
  const notes=D._notes||[];delete D._notes;
  const nph=await restorePhotos(raw.photos);
  audit('Yedekten geri yüklendi','',src);
  notes.forEach(n=>audit('Veri taşındı','',n));
  if(first){IDX=C.buildIndex(D);await flushSave(true);location.reload();return true}
  changed(null);const miss=await missingPhotos();
  toast('Yedek geri yüklendi'+(nph?' · '+nph+' fotoğraf':'')+(miss?' · '+miss+' fotoğraf bu yedekte yok':'')+'. Önceki veri “Yedekleri listele”de duruyor.',7000);
  return true;
}
/* Fotoğraflar ayrı depodadır; “Fotoğraflı yedek” onları dosyaya ekler, geri yükleme yalnız eksik olanları yazar. */
const photoIds=()=>[...new Set(IDX.list.flatMap(photosOf).concat(window.SSServis?SSServis.photoIds(D):[]))];
async function missingPhotos(){let n=0;if(PH)for(const id of photoIds())if(!await PH.blob(id).catch(()=>null))n++;return n}
async function restorePhotos(o){
  let n=0;if(!PH||!o||typeof o!=='object')return 0;
  for(const id in o){const m=/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(o[id]);if(!m||!/^[a-z0-9]{1,40}$/i.test(id))continue;
    try{if(await PH.blob(id))continue;const s=atob(m[2]),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);await PH.put(id,new Blob([u],{type:'image/'+m[1]}));n++}catch(e){logErr(e)}}
  return n;
}
async function photoExport(){
  const ids=photoIds(),parts=[];let n=0;toast(ids.length+' fotoğraf ekleniyor…',20000);
  for(const id of ids){const b=await PH.blob(id).catch(()=>null);if(b){parts.push((n++?',':'')+JSON.stringify(id)+':"data:'+(b.type||'image/jpeg')+';base64,',await blobB64(b),'"')}}
  const r=await saveBackup('stokshizu-fotografli-yedek',new Blob([S.pack(D).slice(0,-1)+',"photos":{',...parts,'}}'],{type:'application/json'}));if(!backupSaved(r,'Fotoğraflı yedek dosyası'))return;
  toast(n+' fotoğraf yedeğe eklendi'+(n<ids.length?' · '+(ids.length-n)+' fotoğraf bu cihazda yok':''),6000);
}
/** Geri yükleme öncesi özet ve onay (kod ve dosya için ortak). */
function restorePreview(r){
  const bad=S.checkBackup(r.raw,C.MAX_VER);if(bad)throw new Error(bad);
  const nd=migr(r.raw);C.buildIndex(nd);bk.restore=r;
  const n=Object.keys(nd.items).length,np=new Set(Object.values(nd.items).flatMap(photosOf).concat(window.SSServis?SSServis.photoIds(nd):[])).size,inc=Object.keys(r.raw.photos||{}).length;
  return '<dl class="card kv" style="margin-top:8px"><dt>Yedek tarihi</dt><dd>'+(r.savedAt?dtl.format(r.savedAt):'—')+'</dd><dt>Ürün</dt><dd>'+fq(n)+'</dd><dt>Hareket</dt><dd>'+fq(nd.moves.length)+'</dd><dt>Belge</dt><dd>'+fq(Object.keys(nd.docs).length)+'</dd>'+(np?'<dt>Fotoğraf</dt><dd>'+(inc?fq(inc)+' / '+fq(np):'yok ('+fq(np)+' fotoğraf ayrı taşınmalı)')+'</dd>':'')+'</dl>'+
    (!n&&IDX.list.length?'<div class="err">Bu yedekte hiç ürün yok; şu an '+fq(IDX.list.length)+' ürününüz var.</div>':'')+
    '<div class="hint" style="margin-top:8px">Geri yükleme şu anki verinin <b>yerine geçer</b>. Şu anki veri önce ayrı bir kopyaya kaydedilir (Yedekleri listele → “geri yükleme öncesi”).</div>'+
    '<button class="btn danger block" style="margin-top:10px" data-a="rsgo">Bu yedeği geri yükle</button>';
}
const bkName=f=>{const p=f.replace(/^(yedek|geri)-|\.json$/g,'');return fmtDateTr(p.slice(0,10))+(/^geri-/.test(f)?' '+p.slice(11,13)+':'+p.slice(13,15)+' · geri yükleme öncesi':'')};
async function fullImport(file){
  try{let b=file;
    if(await SSSifre.baslik(file)){b=await SSSifre.sakliIle(file);if(!b){askPass(file.name,p=>SSSifre.parolaIle(file,p),x=>importOpen(file,x));return}}
    await importOpen(file,b);
  }catch(e){logErr(e);toast('Yedek dosyası kullanılamadı: '+(e.message||e),6000)}
}
/** Şifreli yedek için parola sorar. open(parola) blobu verir ya da hata atar; done(blob) devam eder. */
let passAsk=null;
function askPass(src,open,done){
  passAsk={open,done};
  openSheet('<h3>Yedek parolası</h3><div class="row-s">'+esc(src)+'</div><div class="form" style="padding:14px 0 0"><div class="hint">Bu yedek parolayla kilitlenmiş. Yedeği alırken belirlediğiniz parolayı yazın.</div>'+
    '<label>Parola<input type="password" id="bkp-open" autocomplete="off"></label><div class="err" id="bkp-err" role="alert" hidden></div><button class="btn primary block" data-a="bkpopen">Yedeği aç</button></div><div class="btn-row"><button class="btn" data-a="close">Vazgeç</button></div>');
  setTimeout(()=>{const i=$('#bkp-open');if(i)i.focus()},60);
}
async function passOpen(el){
  const e=$('#bkp-err'),q=passAsk;if(!q)return;el.disabled=true;el.textContent='Açılıyor…';let b;
  try{b=await q.open(gvRaw('#bkp-open'))}catch(x){if(e){e.textContent=x.message||String(x);e.hidden=false}el.disabled=false;el.textContent='Yedeği aç';return}
  passAsk=null;try{await q.done(b)}catch(x){logErr(x);toast('Yedek kullanılamadı: '+(x.message||x),6000)}
}
const gvRaw=s=>($(s)||{}).value||'';
/* Yedek parolası: bu cihazda bir kez kurulur; sonraki dosya, fotoğraflı, otomatik yedek ve yedek kodu onunla kilitlenir. */
function passRow(){
  const on=SSSifre.acikMi();
  return '<div class="sg-row bk-pass"><span class="sg-i '+(on?'ok':'')+'">'+phI(on?'check-circle':'lock-key')+'</span><div class="grow"><b>Yedek parolası '+(on?'açık':'kapalı')+'</b><div class="row-s">'+
    (on?'Bu cihazda aldığınız yedekler parolayla kilitleniyor.':SSSifre.var()?'Yedeklerinizi eline geçiren herkes okuyabilir. Parola koyarsanız yalnız siz açarsınız.':'Bu adreste şifreleme çalışmıyor; yedekler parolasız alınır.')+'</div></div>'+(SSSifre.var()?'<button class="btn'+(on?'':' primary')+'" data-a="bkpass">'+(on?'Değiştir':'Parola koy')+'</button>':'')+'</div>';
}
function passSheet(){
  const on=SSSifre.acikMi();
  openSheet('<h3>'+(on?'Yedek parolasını değiştir':'Yedeklere parola koy')+'</h3><div class="form" style="padding:14px 0 0"><div class="card note"><b>Parolayı unutursanız yedek açılamaz.</b><div class="row-s">Kimse, biz de dahil, parolayı bulamaz ya da sıfırlayamaz. Kâğıda yazıp güvenli bir yere koyun.</div></div>'+
    (on?'<div class="hint">Eski yedekleriniz eski parolayla açılmaya devam eder; yeni parola bundan sonraki yedekler içindir.</div>':'')+
    '<label>Parola<input type="password" id="bkp-1" autocomplete="new-password"></label><label>Parola (yeniden)<input type="password" id="bkp-2" autocomplete="new-password"></label><div class="err" id="bkp-err" role="alert" hidden></div>'+
    '<button class="btn primary block" data-a="bkpsave">Kaydet</button>'+(on?'<button class="btn danger block" data-a="bkpoff">Parolayı kaldır</button>':'')+'</div><div class="btn-row"><button class="btn" data-a="close">Vazgeç</button></div>');
}
async function passSave(el){
  const m=SSSifre.denetle(gvRaw('#bkp-1'),gvRaw('#bkp-2')),e=$('#bkp-err');if(m){e.textContent=m;e.hidden=false;return}
  el.disabled=true;el.textContent='Kaydediliyor…';
  try{await SSSifre.koy(gvRaw('#bkp-1'))}catch(x){e.textContent='Parola kaydedilemedi: '+(x.message||x);e.hidden=false;el.disabled=false;el.textContent='Kaydet';return}
  audit('Yedek parolası kuruldu','','');persist();closeSheet();render();toast('Bundan sonraki yedekler parolalı. Şimdi yeni bir yedek alın.',6000);
}
async function importOpen(file,blob){
  try{const u=S.unpack(await blob.text());if(!u){toast('Geçersiz yedek dosyası.');return}
    openSheet('<h3>Dosyadan geri yükle</h3><div class="row-s">'+esc(file.name)+'</div>'+restorePreview({raw:u.raw,savedAt:u.savedAt,src:file.name})+'<div class="btn-row"><button class="btn" data-a="close">Vazgeç</button></div>')}
  catch(e){logErr(e);toast('Yedek dosyası kullanılamadı: '+(e.message||e),6000)}
}

/* ================= Barkod / QR ================= */
const scan={stream:null,timer:0,reader:null,cb:null};
function scanStop(){clearTimeout(scan.timer);scan.timer=0;if(scan.reader){try{scan.reader.reset()}catch(e){}scan.reader=null}if(scan.stream){scan.stream.getTracks().forEach(t=>t.stop());scan.stream=null}}
async function scanStart(video,onCode,msg){
  try{scan.stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});video.srcObject=scan.stream;await video.play()}
  catch(e){msg('Kamera açılamadı. Fotoğraf çekerek okutabilir ya da barkodu yazabilirsiniz.');scan.stream=null;return}
  msg('Barkodu çerçevenin içine getirin.');
  if('BarcodeDetector' in window){let det;try{det=new BarcodeDetector({formats:['ean_13','ean_8','upc_a','code_128','code_39','qr_code']})}catch(e){det=null}
    if(det){const loop=async()=>{if(!scan.stream)return;try{const r=await det.detect(video);if(r.length){onCode(r[0].rawValue);return}bad=0}catch(e){if(++bad>=5&&window.ZXing)return zx()}scan.timer=setTimeout(loop,180)};let bad=0;loop();return}}
  if(zx())return;
  function zx(){if(window.ZXing){try{scan.reader=new ZXing.BrowserMultiFormatReader();scan.reader.decodeFromVideoElement(video,res=>{if(res)onCode(res.getText())});return true}catch(e){}}return false}
  msg('Bu cihazda canlı okuma yok. Fotoğraf çekerek okutun ya da yazın.');
}
async function decodePhoto(file){
  const url=URL.createObjectURL(file);
  try{if('BarcodeDetector' in window)try{const r=await new BarcodeDetector().detect(await createImageBitmap(file));if(r.length)return r[0].rawValue}catch(e){}
    if(window.ZXing){const res=await new ZXing.BrowserMultiFormatReader().decodeFromImageUrl(url);return res.getText()}}catch(e){}finally{URL.revokeObjectURL(url)}
  return null;
}
/* onRaw(code) -> true ise okuma tüketildi */
function scanSheet(onRaw){
  scan.cb=onRaw;
  openSheet('<h3>Barkod / QR / seri no okut</h3><div class="vid"><video id="vid" playsinline muted></video><i></i></div><div class="hint" id="scmsg">Kamera başlatılıyor…</div>'+
    '<div class="form" style="padding:14px 0 0"><label class="btn" style="font-weight:600">Fotoğraf çekerek okut<input type="file" id="fph" accept="image/*" capture="environment" hidden></label>'+
    '<div class="scanrow"><input type="text" id="scman" placeholder="Barkod ya da seri no yazın" aria-label="Kod"><button class="btn" data-a="scanman">Ara</button></div><button class="btn block" data-a="close">Kapat</button></div>');
  scanStart($('#vid'),code=>{scanStop();scanResolve(code)},m=>{const e=$('#scmsg');if(e)e.textContent=m});
}
function scanResolve(code){const cb=scan.cb;if(!cb)return;if(cb(String(code).trim())!==false){scan.cb=null;closeSheet()}}
function lookupCode(code){
  const k=lc(code),ssku=IDX.snIdx[k];
  if(ssku){closeSheet();serialSheet(ssku,IDX.sn[ssku][k].sn);return true}
  const sku=bcFind(k);if(sku){closeSheet();detailSheet(sku);return true}
  toast('“'+String(code).slice(0,30)+'” ile eşleşen ürün veya seri yok.');return false;
}
function txCode(code){
  const k=lc(code),ssku=IDX.snIdx[k];
  if(ssku){tx.sku=ssku;tx.sn=[IDX.sn[ssku][k].sn];tx.err='';render();return true}
  const sku=bcFind(k);if(sku){if(tx.sku!==sku)tx.sn=[];tx.sku=sku;tx.err='';if(!tx.qty)tx.qty='1';render();return true}
  toast('“'+String(code).slice(0,30)+'” ile eşleşen ürün yok.');return false;
}

/* ================= Döviz kurları =================
 * Birincil kaynak: fawazahmed0/currency-api (jsDelivr CDN üzerinden, ücretsiz, limitsiz, günlük güncellenir).
 * jsDelivr yanıt vermezse: aynı verinin Cloudflare Pages yedeği (pages.dev).
 * O da olmazsa: Avrupa Merkez Bankası verisine dayanan Frankfurter API (yalnızca ana para birimleri, TRY dahil).
 * Her istek 6 saniyede zaman aşımına uğrar; hiçbiri yanıt vermezse son bilinen kurlar sessizce korunur. */
const RATE_SOURCES=[
  {name:'currency-api (jsDelivr)',url:'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/try.min.json',parse:j=>{const r=j.try;const out={};CURS.forEach(c=>{if(c!=='TRY'&&r[c.toLowerCase()])out[c]=1/r[c.toLowerCase()]});return out}},
  {name:'currency-api (yedek)',url:'https://latest.currency-api.pages.dev/v1/currencies/try.min.json',parse:j=>{const r=j.try;const out={};CURS.forEach(c=>{if(c!=='TRY'&&r[c.toLowerCase()])out[c]=1/r[c.toLowerCase()]});return out}},
  {name:'Frankfurter (ECB)',url:'https://api.frankfurter.dev/v1/latest?base=TRY&symbols=USD,EUR,CHF,GBP',parse:j=>{const out={};for(const c in j.rates)if(j.rates[c]>0)out[c]=1/j.rates[c];return out}}
];
function fetchJson(url,ms){
  const ctrl=new AbortController(),t=setTimeout(()=>ctrl.abort(),ms||6000);
  return fetch(url,{signal:ctrl.signal,cache:'no-store'}).then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}).finally(()=>clearTimeout(t));
}
let ratesInFlight=null;
/** Gelen kur kayıtlı kurdan makul ölçüde mi farklı? Sınır 1,5 kat; son güncellemeden geçen her yıl için genişler. */
function ratesSane(out){
  const c=D.cfg;if(!(c.ratesTs>0))return true;
  const lim=1.5*(1+Math.max(0,Date.now()-c.ratesTs)/(365*864e5));
  return CURS.every(k=>{const o=c.rates[k];if(k==='TRY'||!(o>0))return true;const x=out[k]/o;return x<lim&&x>1/lim});
}
async function fetchRates(manual){
  if(!navigator.onLine){if(manual)toast('İnternet bağlantısı yok. Son bilinen kurlar kullanılıyor.');return}
  if((D.cfg.autoRates===false&&!manual)||!can('ayarlar'))return;   // kurlar mağaza ayarıdır: sunucu başka rolden kabul etmez
  if(ratesInFlight)return ratesInFlight;
  ui.rates.busy=true;ui.rates.err='';if(ui.tab==='set')render();
  ratesInFlight=(async()=>{
    let sus=null;
    for(const src of RATE_SOURCES){
      try{
        const j=await fetchJson(src.url);
        const out=src.parse(j);
        const ok=CURS.filter(c=>c!=='TRY').every(c=>out[c]>0);
        if(!ok)throw new Error('eksik veri');
        // Şüpheli kur ancak başka bir kurumdan gelen kur da onu doğrularsa kaydedilir.
        if(!ratesSane(out)){const fam=src.name.split(' ')[0];if(!(sus&&sus.fam!==fam&&CURS.every(c=>c==='TRY'||Math.abs(out[c]/sus.out[c]-1)<.1))){if(!sus)sus={fam,out};continue}}
        CURS.forEach(c=>{if(c!=='TRY')D.cfg.rates[c]=r2(out[c])});
        D.cfg.ratesTs=Date.now();D.cfg.ratesSrc=src.name;D.cfg.ratesDate=j.date||'';
        audit('Döviz kurları güncellendi',src.name,CURS.filter(c=>c!=='TRY').map(c=>c+' '+D.cfg.rates[c]).join(', '));
        persist();IDX=C.buildIndex(D);ui.rates.busy=false;ui.rates.err='';
        if(manual)toast('Kurlar güncellendi ('+src.name+')');
        if(ui.tab==='set'||ui.tab==='home')render();
        return true;
      }catch(e){/* sıradaki kaynağı dene */}
    }
    ui.rates.busy=false;ui.rates.err=sus?'Gelen kur kayıtlı kurdan çok farklı (USD '+fq(r2(sus.out.USD))+' ₺, kayıtlı '+fq(D.cfg.rates.USD||0)+' ₺) ve kaydedilmedi. Doğruysa elle girip kaydedin.':'Kurlar alınamadı; internet yok ya da kaynaklar geçici olarak yanıt vermiyor. Son bilinen kurlar kullanılmaya devam ediyor.';
    if(manual)toast(sus?ui.rates.err:'Kurlar alınamadı. Az sonra tekrar deneyin ya da elle girin.');
    if(ui.tab==='set')render();
    return false;
  })();
  const r=await ratesInFlight;ratesInFlight=null;return r;
}
setInterval(()=>fetchRates(false),6*3600*1000);
window.addEventListener('online',()=>fetchRates(false));

/* ================= Uyarılar ================= */
function alertText(){
  const L=IDX.alerts.map(it=>'- '+label(it)+' ['+it.sku+']: '+fq(IDX.tot[it.sku]||0)+' '+(it.unit||'Adet')+' (uyarı '+fq(it.min||0)+')');
  return 'Kritik stok uyarısı — '+new Date().toLocaleDateString('tr-TR')+'\n\n'+L.join('\n')+'\n\nToplam '+IDX.alerts.length+' ürün stok uyarısı seviyesinde veya altında.';
}
function alertSheet(){
  const txt=alertText(),subj='Kritik stok uyarısı ('+IDX.alerts.length+' ürün)';
  let h='<h3>Stok uyarıları</h3>';
  if(IDX.neg.length)h+='<h2>Eksiye düşen stok</h2><div class="list">'+IDX.neg.map(n=>'<button class="row" data-a="open" data-v="'+esc(n.sku)+'"><div class="row-h"><div class="grow"><div class="row-t">'+esc(itemLabel(n.sku))+'</div><div class="row-s">Sayımla düzeltin</div></div><div class="qty num"><b style="color:var(--red)">'+fq(n.q)+'</b></div></div></button>').join('')+'</div>';
  h+='<h2>Stok uyarısındakiler ('+IDX.alerts.length+')</h2>';
  if(!IDX.alerts.length)h+='<div class="card empty">Şu an uyarı yok.</div>';
  else{
    h+='<div class="list">'+IDX.alerts.slice(0,40).map(it=>'<button class="row" data-a="open" data-v="'+esc(it.sku)+'"><div class="row-h"><div class="grow"><div class="row-t">'+esc(label(it))+'</div><div class="row-s">'+esc(it.sku)+' · uyarı '+fq(it.min||0)+'</div></div><div class="qty num"><b>'+fq(IDX.tot[it.sku]||0)+'</b><br>'+pill(it)+'</div></div></button>').join('')+'</div>';
    h+='<h2>Bildirim taslağı</h2><pre class="msg">'+esc(txt)+'</pre><div class="btn-row"><a class="btn" href="mailto:'+encodeURIComponent(D.cfg.mail||'')+'?subject='+encodeURIComponent(subj)+'&body='+encodeURIComponent(txt)+'">E-posta taslağı</a>'+
      '<a class="btn" href="sms:'+encodeURIComponent(D.cfg.phone||'')+'?body='+encodeURIComponent(txt.slice(0,600))+'">SMS taslağı</a><button class="btn" data-a="copy">Metni kopyala</button></div>';
    h+='<div class="btn-row"><button class="btn" data-a="gorep" data-v="reorder">Sipariş önerisine git</button></div>';
  }
  openSheet(h+'<div class="btn-row"><button class="btn" data-a="close">Kapat</button></div>');
}
function copySync(t){
  const ta=document.createElement('textarea');ta.value=t;ta.setAttribute('readonly','');ta.style.cssText='position:fixed;top:0;left:0;width:1px;height:1px;opacity:0';
  document.body.appendChild(ta);ta.focus();ta.select();try{ta.setSelectionRange(0,t.length)}catch(e){}
  let ok=false;try{ok=document.execCommand('copy')}catch(e){}
  ta.remove();return ok;
}
async function copyText(t,quiet){
  let ok=copySync(t);
  if(!ok){try{await navigator.clipboard.writeText(t);ok=true}catch(e){}}
  if(!quiet)toast(ok?'Kopyalandı':'Kopyalanamadı. Metni basılı tutup elle seçin.');
  return ok;
}

/* ================= Yedek kodu (dosya indirmeyi desteklemeyen APK'lar için) =================
 * Tüm veri sıkıştırılıp (gzip) metne çevrilir. Bu metin panoya kopyalanıp WhatsApp'ta "kendime mesaj",
 * Google Keep, Notlar veya e-posta taslağı gibi herhangi bir yere yapıştırılarak saklanır.
 * WhatsApp mesaj sınırı nedeniyle uzun kodlar 60.000 karakterlik parçalara bölünür.
 * Biçim: SSTOK.<sürüm>.<kimlik>.<parça>.<toplam>.<crc>.<veri>~   (sürüm: 1=gzip, 0=sıkıştırmasız, 2=parolalı; içi gzip ya da düz)
 * Sondaki ~ işareti sayesinde parçalar arasına giren yazılar, boşluklar ve satır kaymaları okumayı bozmaz.
 */
const CODE_CHUNK=60000;
const UA=navigator.userAgent||'';
const inWebView=()=>!fsMode()&&!TEL()&&(/; wv\)|\bwv\b/.test(UA)||/htmltoapk/i.test(UA));
function crc32(str){let c,crc=0xFFFFFFFF;for(let i=0;i<str.length;i++){c=(crc^str.charCodeAt(i))&0xFF;for(let k=0;k<8;k++)c=c&1?(c>>>1)^0xEDB88320:c>>>1;crc=(crc>>>8)^c}return ((crc^0xFFFFFFFF)>>>0).toString(36)}
function bytesToB64(u8){let s='';for(let i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function b64ToBytes(b){b=b.replace(/-/g,'+').replace(/_/g,'/');while(b.length%4)b+='=';const s=atob(b),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u}
async function streamBytes(u8,Ctor,fmt){const st=new Blob([u8]).stream().pipeThrough(new Ctor(fmt));return new Uint8Array(await new Response(st).arrayBuffer())}
async function makeBackupCode(){
  const json=S.pack(D),raw=new TextEncoder().encode(json);
  let ver='0',body=raw;
  if(typeof CompressionStream!=='undefined'){try{body=await streamBytes(raw,CompressionStream,'gzip');ver='1'}catch(e){body=raw;ver='0'}}
  const key=await SSSifre.oku();if(key){body=new Uint8Array(await (await SSSifre.kilitle(new Blob([body]),key)).arrayBuffer());ver='2'}
  const b64=bytesToB64(body),id=Date.now().toString(36),crc=crc32(b64);
  const n=Math.max(1,Math.ceil(b64.length/CODE_CHUNK)),parts=[];
  for(let i=0;i<n;i++)parts.push('SSTOK.'+ver+'.'+id+'.'+(i+1)+'.'+n+'.'+crc+'.'+b64.slice(i*CODE_CHUNK,(i+1)*CODE_CHUNK)+'~');
  return {parts,rawKB:Math.round(raw.length/1024),codeKB:Math.round(b64.length/1024),id,kilit:ver==='2'};
}
/* Yapıştırılan metinden (sırası karışık, araya başka yazı girmiş olabilir) parçaları toplar ve çözer. */
async function readBackupCode(text){
  const re=/SSTOK\.([0-2])\.([a-z0-9]+)\.(\d+)\.(\d+)\.([a-z0-9]+)\.([A-Za-z0-9_-]+)~/g;
  const sets={};let m;
  while((m=re.exec(String(text||'').replace(/\s+/g,'')))){
    const k=m[2],st=sets[k]||(sets[k]={ver:m[1],n:+m[4],crc:m[5],parts:{}});st.parts[+m[3]]=m[6];
  }
  const ids=Object.keys(sets).sort().reverse();
  if(!ids.length)throw new Error('Metinde yedek kodu bulunamadı. Kod “SSTOK.” ile başlar.');
  const st=sets[ids[0]];
  const missing=[];for(let i=1;i<=st.n;i++)if(!st.parts[i])missing.push(i);
  if(missing.length)throw new Error(st.n+' parçadan '+missing.length+' tanesi eksik: '+missing.join(', ')+'. Tüm parçaları arka arkaya yapıştırın.');
  let b64='';for(let i=1;i<=st.n;i++)b64+=st.parts[i];
  if(crc32(b64)!==st.crc)throw new Error('Kod bozulmuş (doğrulama tutmadı). Kopyalarken eksik kalmış olabilir.');
  let bytes=b64ToBytes(b64);
  if(st.ver==='2'){
    const box=new Blob([bytes]),mine=await SSSifre.sakliIle(box);
    if(!mine)throw Object.assign(new Error('Bu kod parolayla kilitli.'),{kilit:async p=>codeData(new Uint8Array(await (await SSSifre.parolaIle(box,p)).arrayBuffer()),null,ids[0])});
    bytes=new Uint8Array(await mine.arrayBuffer());
  }
  return codeData(bytes,st.ver,ids[0]);
}
async function codeData(bytes,ver,id){
  if(ver==='1'||(ver!=='0'&&bytes[0]===0x1F&&bytes[1]===0x8B)){if(typeof DecompressionStream==='undefined')throw new Error('Bu cihaz sıkıştırılmış kodu açamıyor (WebView çok eski).');bytes=await streamBytes(bytes,DecompressionStream,'gzip')}
  const u=S.unpack(new TextDecoder().decode(bytes));
  if(!u)throw new Error('Kod çözüldü ama içindeki veri geçersiz.');
  return {raw:u.raw,savedAt:u.savedAt,id};
}
const bk={code:null,cur:0,copied:{},restore:null,err:''};
function markBackup(how){D.cfg.lastBackup=Date.now();D.cfg.lastBackupHow=how;audit('Yedek alındı','',how);persist()}
async function backupCodeSheet(){
  bk.code=null;bk.cur=0;bk.copied={};bk.marked=false;
  openSheet('<h3>Yedek kodu</h3><div class="loading">'+tbI()+'Veri sıkıştırılıyor…</div>');
  await flushSave(true);
  try{bk.code=await makeBackupCode()}catch(e){openSheet('<h3>Yedek kodu</h3><div class="err">Kod oluşturulamadı: '+esc(e.message||e)+'</div><div class="btn-row"><button class="btn" data-a="close">Kapat</button></div>');return}
  renderBackupCode();
}
function renderBackupCode(){
  const c=bk.code,n=c.parts.length,done=Object.keys(bk.copied).length;
  let h='<h3>Yedek kodu</h3><div class="hint" style="margin-top:10px">Bu kod fotoğraflar <b>dışındaki</b> tüm verinizi ('+fq(IDX.list.length)+' ürün, '+fq(D.moves.length)+' hareket) içerir'+(photoIds().length?'; '+fq(photoIds().length)+' fotoğraf için ayrıca <b>Dosya ile yedekleme → Fotoğraflı yedek</b> alın':'')+'. Kopyalayıp <b>WhatsApp’ta kendinize</b>, <b>Google Keep / Notlar</b>’a veya <b>kendinize e-posta</b> olarak yapıştırın. Geri yüklerken aynı metni Ayarlar → “Koddan geri yükle”ye yapıştırmanız yeterli.</div>'+
    '<dl class="kv" style="padding:10px 0 0"><dt>Veri</dt><dd>'+fq(c.rawKB)+' KB → kod '+fq(c.codeKB)+' KB</dd><dt>Parola</dt><dd>'+(c.kilit?'var; geri yüklerken sorulur':'yok')+'</dd><dt>Parça</dt><dd>'+n+(n>1?' (WhatsApp sınırı için bölündü)':'')+'</dd></dl>';
  if(n===1){
    h+='<div class="btn-row"><button class="btn primary" data-a="bkcopy" data-v="0">'+(bk.copied[0]?'✓ Kopyalandı — tekrar kopyala':'Kodu kopyala')+'</button></div>';
  }else{
    h+='<div class="list" style="margin-top:10px">'+c.parts.map((p,i)=>'<button class="btn'+(bk.copied[i]?'':' primary')+'" data-a="bkcopy" data-v="'+i+'">'+(bk.copied[i]?'✓ ':'')+'Parça '+(i+1)+' / '+n+' kopyala</button>').join('')+'</div>'+
      '<p class="row-s">Her parçayı kopyalayıp ayrı mesaj olarak gönderin. Geri yüklerken tüm parçaları herhangi bir sırayla tek kutuya yapıştırabilirsiniz.</p>';
  }
  h+='<details class="card pad" style="margin-top:10px"><summary>Kopyalama çalışmıyorsa: kodu elle seçin</summary><textarea id="bktext" rows="5" readonly style="margin-top:8px;font-size:11px">'+esc(c.parts[bk.cur])+'</textarea>'+
    (n>1?'<div class="chips" style="margin-top:8px">'+c.parts.map((p,i)=>'<button class="chip" data-a="bkshow" data-v="'+i+'" aria-pressed="'+(bk.cur===i)+'">'+(i+1)+'</button>').join('')+'</div>':'')+
    '<div class="row-s">Kutuya uzun basıp “Tümünü seç” → “Kopyala”.</div></details>';
  if(done>=n)h+='<div class="okmsg" style="margin-top:10px">Tüm parçalar kopyalandı. Yapıştırdığınız yerde kodun göründüğünden emin olun.</div>';
  h+='<div class="btn-row"><button class="btn" data-a="close">Kapat</button></div>';
  openSheet(h);
}
function restoreCodeSheet(){
  bk.restore=null;bk.err='';
  openSheet('<h3>Koddan geri yükle</h3><div class="form" style="padding:14px 0 0"><div class="hint">Yedek kodunu (birden çok parçaysa hepsini, sırası önemli değil) aşağıya yapıştırın.</div>'+
    '<textarea id="rstext" rows="6" placeholder="SSTOK.1.…" autocomplete="off" spellcheck="false"></textarea>'+
    '<div class="btn-row" style="margin-top:0"><button class="btn" data-a="rspaste">Panodan yapıştır</button><button class="btn primary" data-a="rscheck">Kodu kontrol et</button></div><div id="rsout"></div></div>'+
    '<div class="btn-row"><button class="btn" data-a="close">Vazgeç</button></div>');
}
async function checkRestoreCode(){
  const out=$('#rsout');if(!out)return;
  out.innerHTML='<div class="loading" style="padding:10px">'+tbI()+'Çözülüyor…</div>';
  try{
    const r=await readBackupCode(($('#rstext')||{}).value);
    out.innerHTML='<div class="okmsg">Kod geçerli.</div>'+restorePreview(r);
  }catch(e){bk.restore=null;if(e.kilit){askPass('Yedek kodu',e.kilit,r=>openSheet('<h3>Koddan geri yükle</h3><div class="okmsg">Parola doğru.</div>'+restorePreview(r)+'<div class="btn-row"><button class="btn" data-a="close">Vazgeç</button></div>'));return}out.innerHTML='<div class="err">'+esc(e.message||String(e))+'</div>'}
}
async function tableCopy(kind){
  const t=tblFor(kind),cell=v=>String(v==null?'':v).replace(/[\t\r\n]+/g,' ');
  const tsv=[t.head].concat(t.rows.map(r=>r.map(v=>typeof v==='number'?String(v).replace('.',','):v))).map(r=>r.map(cell).join('\t')).join('\n');
  const ok=await copyText(tsv,true);
  toast(ok?t.rows.length+' satır kopyalandı. Excel veya Google E-Tablolar’da bir hücreye yapıştırın.':'Kopyalanamadı.');
}
let toastT;
/* Duyu dili (ses + titreşim, js/ses.js): satis | odeme | uyari | hedef */
function duyu(t){if(window.SSKayit&&(t==='satis'||t==='odeme'))SSKayit.after(()=>duyuNow(t),()=>duyuNow('uyari'));else duyuNow(t)}
function duyuNow(t){try{document.dispatchEvent(new CustomEvent('hm:duyu',{detail:{t}}))}catch(e){}}
function toast(m,ms){if(!(window.SSKayit&&SSKayit.hold(m,()=>toastNow(m,ms))))toastNow(m,ms)}
function toastNow(m,ms){const t=$('#toast');t.textContent=m;t.classList.remove('act');toastFn=null;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),ms||3200)}
window.toast=toast;
if(window.SSKayit)SSKayit.init({state:()=>({dirty,chg}),show:toastNow});

/* ================= Olaylar ================= */
async function archiveDeletedItem(sku,reason){
  if(!fsMode())return;const it=D.items[sku];if(!it)return;
  try{await S.fs.writeText(DEL_DIR+'/'+sku+'.json',JSON.stringify({sku,item:it,price:D.prices[sku]||null,stock:IDX.bal[sku]||{},reason,ts:Date.now()}))}catch(e){toast('Arşiv dosyası yazılamadı.')}
}
function arm(key,el,txt){if(ui.confirm!==key){ui.confirm=key;if(el){el.textContent=txt||'Onaylamak için tekrar dokunun';el.classList.add('armed')}return false}ui.confirm='';return true}
/* Düğme olmayan tıklanabilir öğeler (grafikteki ürün noktaları gibi, tabindex=0) klavyeyle de seçilebilsin. */
document.addEventListener('keydown',e=>{
  if(e.key!=='Enter'&&e.key!==' ')return;const el=e.target;
  if(!el||!el.matches||!el.matches('[data-a][tabindex]:not(button):not(input):not(select):not(textarea):not(a)'))return;
  e.preventDefault();el.dispatchEvent(new MouseEvent('click',{bubbles:true}));
});
document.addEventListener('click',async e=>{
  const el=e.target.closest('[data-a]');if(!el)return;
  const a=el.dataset.a,v=el.dataset.v;
  if(a==='bg'){if(e.target===el)closeSheet();return}
  const need=ACT_PERM[a];if(need&&!can(need)){toast(noPerm());return}
  if(await authAction(a,v,el))return;
  if(window.SSServisUI&&await SSServisUI.act(a,v,el))return;
  if(a==='dilen'){await flushSave(true);SSDil.sec('en');return}
  if(SEKU.act(a,v,el)||SSKilit.act(a,v,el)||SSOtoYedek.act(a,v,el)||SSYazici.act(a,v)||SSCek.act(a,v,el)||SSSkt.act(a,v)||SSCesit.act(a,v,el)||SSFiyat.act(a,v,el)||SSSube.act(a,v))return;
  if(SSKasaUI.act(a,v,el)||SSDuzeltme.act(a))return;
  if(SSMerkez.act(a,{openSheet,scanSheet,toast}))return;
  if(window.SSBelge&&await SSBelge.act(a,v))return;
  switch(a){
    /* genel */
    case 'tab':go(v);break;
    case 'theme':cycleTheme();render();break;
    case 'setTheme':setTheme(v);render();break;
    case 'retrysave':{const r=await flushSave(true);toast(r.ok?'Kaydedildi':'Yine kaydedilemedi: '+r.err);break}
    case 'bell':alertSheet();break;
    case 'scan':scanSheet(lookupCode);break;
    case 'scanman':{const i=$('#scman');if(i&&i.value.trim())scanResolve(i.value);break}
    case 'close':if(aiq&&$('#sheetHost [data-a="saveitem"]')){toast('Toplu ekleme durduruldu ('+(aiq.i)+' / '+aiq.files.length+' kaydedildi).');aiq=null}closeSheet();break;
    case 'aiqskip':closeSheet();setTimeout(aiqNext,380);break;
    case 'copy':copyText(alertText());break;
    /* ürünler */
    case 'flt':ui.flt=v;ui.lim=30;render();break;
    case 'more':ui.lim+=30;$('#plist').innerHTML=listHtml();break;
    case 'mdial':{const cur=ymOf(Date.now());ui.mdYm=v==='0'?cur:ymShift(ui.mdYm||cur,+v);if(ui.mdYm>cur)ui.mdYm=cur;const el=document.getElementById('mdCard');if(el)el.outerHTML=mdialCardHtml(Date.now());break}
    case 'vtclear':await SSVitrin.clear();toast('Bu cihazdaki vitrin videosu kaldırıldı');vitrinInfoFill();break;
    case 'vtopen':SSVitrin.open();break;
    case 'catf':ui.cat=v||'';ui.lim=30;document.querySelectorAll('.catchip').forEach(b=>b.setAttribute('aria-pressed',String((b.dataset.v||'')===ui.cat)));{const p=$('#plist');if(p)p.innerHTML=listHtml()}break;
    case 'sxgo':{const el=document.getElementById('sx-'+v);if(el)el.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});break}
    case 'open':detailSheet(v);break;
    case 'serial':serialSheet(v,el.dataset.s);break;
    case 'newitem':formSheet(null);break;
    case 'edit':formSheet(v);break;
    case 'pview':ui.pview=v==='grid'?'grid':'list';try{localStorage.setItem('hmstock-urun-gorunum',ui.pview)}catch(e){}document.querySelectorAll('[data-a="pview"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===ui.pview)));{const p=$('#plist');if(p)p.innerHTML=listHtml()}break;
    case 'phadd':{let inp=$('#ph-quick');if(!inp){inp=document.createElement('input');inp.type='file';inp.accept='image/*';inp.multiple=true;inp.id='ph-quick';inp.hidden=true;document.body.appendChild(inp)}inp.dataset.sku=v;inp.value='';if(TEL())SSTelefon.photoMenu(inp);else inp.click();break}
    case 'phzoom':lightbox(v,el.dataset.i);break;
    case 'lbxclose':lightboxClose();break;
    case 'lbxgo':{const b=$('#lbx');if(b)lightbox(b.dataset.sku,+b.dataset.i+(+v))}break;
    case 'fphdel':{const i=+v,id=(ui.fph||[])[i];if(id==null)break;ui.fph.splice(i,1);const w=$('#fphs');if(w)w.innerHTML=formPhotosHtml();break}
    case 'fphcover':{const i=+v;if(!ui.fph||!ui.fph[i])break;ui.fph.unshift(ui.fph.splice(i,1)[0]);const w=$('#fphs');if(w)w.innerHTML=formPhotosHtml();break}
    case 'ilan':ilanSheet(v);break;
    case 'ilanph':ilanSt.ph=+v;document.querySelectorAll('[data-a="ilanph"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===v)));drawIlan();break;
    case 'ilanth':ilanSt.theme=v;document.querySelectorAll('[data-a="ilanth"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===v)));drawIlan();break;
    case 'ilanpr':ilanSt.price=v;document.querySelectorAll('[data-a="ilanpr"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===v)));{const w=$('#ilan-ptw');if(w)w.hidden=v!=='acilis'}drawIlan();break;
    case 'ilanbd':{const i=ilanSt.badges.indexOf(v);if(i<0)ilanSt.badges.push(v);else ilanSt.badges.splice(i,1);el.setAttribute('aria-pressed',String(i<0));drawIlan();break}
    case 'ilanfr':ilanSt.frame=v;document.querySelectorAll('[data-a="ilanfr"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===v)));drawIlan();break;
    case 'ilanshare':ilanShare(false);break;
    case 'ilansave':ilanShare(true);break;
    case 'pedit':ui.pedit=!ui.pedit;flipRender();if(ui.pedit){const b=$('.pedit-bar');if(b)b.scrollIntoView({behavior:'smooth',block:'start'})}break;
    case 'pdefault':try{localStorage.removeItem(PANEL_KEY())}catch(e){}flipRender();toast('Panel varsayılan düzene döndü');break;
    case 'secmv':{const ord=panelOrder(),i=ord.indexOf(v),j=i+(+el.dataset.d);if(i<0||j<0||j>=ord.length)break;[ord[i],ord[j]]=[ord[j],ord[i]];const p=panelPrefs();p.order=ord;panelSave(p);flipRender();break}
    case 'seccol':case 'secopen':{const p=panelPrefs(),c=new Set(p.col||[]);if(a==='secopen'||c.has(v))c.delete(v);else c.add(v);p.col=[...c];panelSave(p);flipRender();break}
    case 'sechide':{const p=panelPrefs(),c=new Set(p.hidden||[]);if(c.has(v))c.delete(v);else c.add(v);p.hidden=[...c];panelSave(p);flipRender();break}
    case 'story':storyOpen(v);break;
    case 'storysave':storySave(v==='1');break;
    case 'smmezat':{const it=D.items[v];if(!it)break;if(it.flex){toast('Zaten mezat / pazarlık ürünü.');break}it.flex=true;audit('Mezata konuldu',v,label(it));changed(null);toast(label(it)+' mezat / pazarlık ürünü yapıldı: satışta fiyat yazılır.');break}
    case 'sim':simOpen();break;
    case 'voice':voiceOpen();break;
    case 'kurtmic':kurtListen();break;
    case 'kurtok':kurtRun(v);{const p=AI.props[v];if(p&&p.st!=='wait')kurtSpeak(p.st==='done'?'Tamamdır. '+p.msg:'Yapamadım. '+p.msg)}break;
    case 'kurtno':kurtNo(v);break;
    case 'kurted':kurtEdit(v);break;
    case 'simpre':{if(!simSt)break;const {b,s:st}=simSt;
      if(v==='u2')st.units=Math.round((st.units+2)*10)/10;else if(v==='p10')st.priceDelta=Math.round(b.avgP*.1/250)*250;else if(v==='all')st.share=1;else{st.units=b.units;st.priceDelta=0;st.share=b.share;st.extra=0}
      document.querySelectorAll('.sim-r').forEach(r=>{r.value=st[r.dataset.k]});simUpdate();break}
    case 'guide':openGuide(v===''?null:+v);break;
    case 'sgfix':sgFix();break;
    case 'sgcopy':copyText(JSON.stringify({surum:APP_VERSION,cihaz:navigator.userAgent,hatalar:errList()},null,1));break;
    case 'sgclr':try{localStorage.removeItem(ERR_KEY)}catch(e){}render();toast('Hata kaydı temizlendi');break;
    case 'sesdemo':if(!window.SSDuyu||!SSDuyu.demo())toast('Bu tarayıcı ses çalamıyor.');else toast('Satış · ödeme · uyarı · onay · hedef');break;
    case 'fontsz':setFontSz(v);document.querySelectorAll('[data-a="fontsz"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===v)));toast('Yazı boyutu: '+({n:'normal',b:'büyük',xb:'çok büyük'}[v]));break;
    case 'celok':{const c=document.querySelector('.cel');if(c){c.classList.remove('on');setTimeout(()=>c.remove(),350)}break}
    case 'fflex':{const h=$('#f-flex');if(h)h.value=v;document.querySelectorAll('[data-a="fflex"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===v)));syncFlexForm();break}
    case 'dchan':doc.chan=v==='mezat'?'mezat':'';if(!doc.chan)doc.fee='';doc.err='';render();break;
    case 'qsrc':{const h=$('#f-src');if(h)h.value=v;document.querySelectorAll('[data-a="qsrc"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===v)));syncQ0();break}
    case 'genbc':{const e=$('#f-bc');if(!e||!BCX)break;const code=BCX.internal(bcTaken);e.value=code;syncBc(code);toast('Barkod oluşturuldu: '+code);break}
    case 'fixbc':{const e=$('#f-bc');if(e){e.value=v;syncBc(v)}break}
    case 'genbcsave':{const it=D.items[v];if(!it||it.barcode||!BCX)break;const code=BCX.internal(bcTaken);D.items[v]=Object.assign({},it,{barcode:code});audit('Ürün güncellendi',v,'barcode: —→'+code);changed(null);detailSheet(v);toast('Barkod oluşturuldu: '+code);break}
    case 'lblpdf':{const it=D.items[v];if(!it)break;const q=Math.max(1,Math.min(500,Math.round(pnum(($('#lblq')||{}).value)||1)));saveLabels(Array(q).fill(it),'etiket-'+v+'.pdf');break}
    case 'lblall':saveLabels(filtered().filter(it=>it.active!==false),'etiketler-'+stampName()+'.pdf');break;
    case 'saveitem':{const n0=Object.keys(D.items).length;saveItem(v);if(aiq&&!v&&Object.keys(D.items).length>n0)setTimeout(aiqNext,450);break}
    case 'aiphprice':{const e=$('#f-sell');if(e){e.value=numIn(+v);e.classList.add('aiph-set');e.dispatchEvent(new Event('input',{bubbles:true}))}break}
    case 'toggle':{
      const it=D.items[v];if(!it)break;const goingPassive=it.active!==false;
      if(goingPassive)await archiveDeletedItem(v,'Pasif yapıldı');
      D.items[v]=Object.assign({},it,{active:!goingPassive});
      audit(goingPassive?'Ürün pasif yapıldı':'Ürün aktifleştirildi',v,it.model);
      closeSheet();changed(null);toast(goingPassive?'Ürün pasif yapıldı':'Ürün aktif');break}
    case 'harddel':{
      if(!arm('hd'+v,el))break;
      const it=D.items[v];if(!it)break;
      if((IDX.tot[v]||0)!==0){toast('Stoğu olan ürün silinemez. Önce sayımla sıfırlayın.');break}
      await archiveDeletedItem(v,'Kalıcı olarak silindi');
      delete D.items[v];delete D.prices[v];
      audit('Ürün kalıcı olarak silindi',v,it.model);closeSheet();changed(null);toast('Ürün silindi; geçmiş hareketler korunuyor');break}
    /* işlemler */
    case 'txmode':ui.txmode=v;render();break;
    case 'doTx':tx.sku=v;tx.sn=[];tx.err='';tx.pq='';ui.txmode='single';closeSheet();go('tx');break;
    case 'editStock':tx.sku=v;tx.sn=[];tx.type='adj';tx.err='';ui.txmode='single';closeSheet();go('tx');break;
    case 'doSale':ui.txmode='sale';if(!doc||doc.kind!=='sale')newDoc('sale');closeSheet();go('tx');docAdd(v);break;
    case 'txtype':tx.type=v;tx.err='';tx.sn=[];render();break;
    case 'adjsign':tx.adjSign=+v;tx.sn=[];render();break;
    case 'txpick':tx.sku=v;tx.pq='';tx.err='';tx.sn=[];render();break;
    case 'txclear':tx.sku='';tx.sn=[];render();break;
    case 'txscan':scanSheet(txCode);break;
    case 'txsave':saveTx();break;
    case 'txsnadd':{const i=$('#txsn');if(i)txAddSn(i.value);break}
    case 'txsndel':tx.sn.splice(+v,1);render();break;
    case 'dpick':docAdd(v);break;
    case 'qsale':qsOpen();break;
    case 'qsadd':{const it=D.items[v];if(!it)break;if(it.active===false){toast(it.sku+' pasif.');break}if(!(IDX.tot[v]>0)){toast('Stokta yok: '+it.model);break}if(!doc||doc.kind!=='sale')newDoc('sale');docAdd(v);qsOpen();break}
    case 'qspick':doc.pq='';docAdd(v);qsRefresh();break;
    case 'qscan':scanSheet(code=>{const ok=docAddCode(code);if(ok!==false)setTimeout(qsOpen,40);return ok});break;
    case 'dscan':scanSheet(docAddCode);break;
    case 'dldel':doc.lines.splice(+v,1);render();break;
    case 'snadd':{const i=$('[data-snl="'+v+'"]');if(i&&i.value.trim())docAddSnToLine(+v,i.value);break}
    case 'snyeni':{const k=doc.snAsk;if(k&&k.i===+v)docAddSnToLine(k.i,k.s,true);break}
    case 'snvaz':doc.snAsk=null;render();break;
    case 'sndel':{const l=doc.lines[+v];l.sn.splice(+el.dataset.s,1);l.q=l.sn.length;render();break}
    case 'docsave':saveDoc();break;
    case 'docclear':newDoc(doc.kind,{cur:doc.cur});render();break;
    case 'doccopy':copyText(docText(v));break;
    case 'newparty':partySheet(null,v);break;
    case 'partyedit':partySheet(v);break;
    /* cari hesap */
    case 'cari':if(D.parties[v])cariSheet(v);break;
    case 'cflt':ui.cflt=v;ui.clim=40;render();break;
    case 'cmore':ui.clim+=40;{const l=$('#clist');if(l)l.innerHTML=cariListHtml()}break;
    case 'slip':slipSheet(v,el.dataset.p||'');break;
    case 'smethod':{const m=$('#s-method');if(m)m.value=v;document.querySelectorAll('[data-a="smethod"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===v)));const n=$('#s-duenote');if(n)n.textContent=(v==='cek'||v==='senet')?'zorunlu':'çek / senette zorunlu';syncSlip();break}
    case 'sside':{const m=$('#s-side');if(m)m.value=v;document.querySelectorAll('[data-a="sside"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===v)));syncSlip();break}
    case 'slipsave':saveSlip(v);break;
    /* borç takibi */
    case 'debtnew':slipSheet('acl','');setTimeout(()=>{const b=document.querySelector('[data-a="sside"][data-v="A"]');if(b)b.click()},70);break;
    case 'plannew':planSheet('');break;
    case 'plansave':savePlan();break;
    case 'toastact':{const f=toastFn;toastFn=null;$('#toast').classList.remove('on','act');if(f)f();break}
    case 'debtlog':debtLogSheet();break;
    case 'debtpdf':debtPdf(v);break;
    case 'idleall':idleAllSheet();break;
    case 'debtvoid':{const s0=(D.cari||[]).find(x=>x.id===v);if(!s0)break;undoVoid(v,'Borç kayıtlarından iptal');if(s0.status==='void')toastAct(s0.no+' iptal edildi','Geri al',()=>{undoUnvoid(v);toast(s0.no+' yeniden geçerli')});break}
    case 'debtunvoid':case 'slipunvoid':{const s0=(D.cari||[]).find(x=>x.id===v);if(!s0)break;undoUnvoid(v);if(s0.status!=='void'){toastAct(s0.no+' yeniden geçerli','Tekrar iptal et',()=>{undoVoid(v,'Geri alma vazgeçildi');toast(s0.no+' iptal edildi')});if(a==='slipunvoid')slipView(v)}break}
    case 'debtflip':{const r=K.flipSlip(D,v);if(r.err){toast(r.err);break}audit('Cari fişinin yönü düzeltildi',r.old.no+' → '+r.slip.no,partyName(r.slip.party)+' · '+cf2.format(r.slip.amt)+' · bizim borcumuz');changed(null);toastAct('Düzeltildi: '+cf0.format(r.slip.amt)+' artık sizin borcunuz','Geri al',()=>{K.voidSlip(D,r.slip.id,'Düzeltme geri alındı');K.unvoidSlip(D,r.old.id);audit('Yön düzeltmesi geri alındı',r.old.no,partyName(r.old.party));changed(null);toast('Eski hâline döndü')});break}
    case 'debtbook':{const o=debtOv(),x=o.parties.find(p=>p.pid===v);if(!x)break;
      const fp=(D.cari||[]).filter(e=>e.party===v&&e.status!=='void').reduce((m,e)=>Math.min(m,e.ts),Date.now());
      const hasAcl=(D.cari||[]).some(e=>e.party===v&&e.kind==='acl'&&e.status!=='void');
      const r=K.makeSlip(D,{kind:hasAcl?'adek':'acl',side:'A',party:v,amt:x.incurred,ts:fp-6e4,note:'Ödeme planındaki borç'});if(r.err){toast(r.err);break}
      r.slip.no=K.takeNo(D,r.slip.kind);D.cari.push(r.slip);audit('Borç cariye işlendi',r.slip.no,partyName(v)+' · '+cf2.format(r.slip.amt));changed(null);toastAct('Borç cariye işlendi','Geri al',()=>{undoVoid(r.slip.id,'Geri alındı');toast('Geri alındı')});break}
    case 'planall':planAllSheet();break;
    case 'planpay':planPay(v);break;
    case 'plandel':{const i=(D.plan||[]).findIndex(x=>x.id===v);if(i<0)break;const p=D.plan[i];D.plan.splice(i,1);audit('Taksit silindi',partyName(p.party),dfl.format(p.due)+' · '+cf2.format(p.amt));changed(null);planAllSheet();toastAct('Taksit silindi','Geri al',()=>{D.plan.splice(Math.min(i,D.plan.length),0,p);audit('Taksit geri alındı',partyName(p.party),dfl.format(p.due)+' · '+cf2.format(p.amt));changed(null);if($('#sheetHost .debt-plan'))planAllSheet();toast('Taksit geri geldi')});break}
    case 'plmode':{const m=$('#pl-mode');if(m)m.value=v;document.querySelectorAll('[data-a="plmode"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===v)));syncPlan();break}
    case 'slipview':slipView(v);break;
    case 'slippdf':slipPdf(v);break;
    case 'slipvoid':{const s0=(D.cari||[]).find(x=>x.id===v),r=K.voidSlip(D,v,gv('#slipvr'));if(r.err){toast(r.err);break}audit('Cari fişi iptal edildi',s0.no,partyName(s0.party)+' · '+cf2.format(s0.amt)+' · '+s0.voidReason);changed(null);cariSheet(s0.party);toastAct(s0.no+' iptal edildi','Geri al',()=>{undoUnvoid(v);toast(s0.no+' yeniden geçerli')});break}
    case 'cstmtpdf':stmtPdf(v);break;
    case 'cstmtx':stmtXlsx(v);break;
    case 'cmutabakat':mutabakatPdf(v);break;
    case 'cremind':SSHatirlatUI.openMsg([v]);break;
    case 'cariSale':{const p=D.parties[v];ui.txmode='sale';newDoc('sale',{party:v,cname:p.name,cphone:p.phone||'',pay:'acik'});closeSheet();go('tx');break}
    case 'cariRcpt':{ui.txmode='rcpt';newDoc('rcpt',{party:v});closeSheet();go('tx');break}
    case 'cbalx':exportXlsx('cbal');break;
    case 'cbalp':exportPdf('cbal');break;
    case 'palette':palette();break;
    case 'palrun':palRun(+v);break;
    case 'inshide':{const o=hiddenIns();o[v]=todayStr();try{localStorage.setItem(HIDE_KEY,JSON.stringify(o))}catch(x){}render();break}
    case 'golan':go('set');setTimeout(()=>{const b=$('#lanBox');if(b)b.scrollIntoView({block:'center'})},80);break;
    case 'lancopy':copyText(((SYNC.info||{}).urls||[])[0]||'');break;
    case 'lantoken':{if(!arm('lantoken',el))break;SYNC.info=await DESK.newToken();S.useHub(SYNC.info.token,false);toast('Eşleştirme yenilendi; telefonlarda yeni QR kodu okutun.');const b=$('#lanBox');if(b)b.innerHTML=lanBoxHtml();break}
    case 'rscan':remoteScanSheet();break;
    case 'rsend':{const i=$('#rsman');if(i&&i.value.trim()&&SYNC.rpush){SYNC.rpush(i.value);i.value=''}break}
    case 'ai':aiSheet();break;
    case 'aisend':{const i=$('#aiq');if(i){const q=i.value;i.value='';if(vc.on)vcStop();else AI.voice=false;aiAsk(q)}break}
    case 'aiex':AI.voice=false;aiAsk(v);break;
    case 'aiclear':AI.msgs=[];AI.log=[];AI.props={};AI.done=[];if(window.speechSynthesis)try{speechSynthesis.cancel()}catch(e){}aiDraw();break;
    case 'aiprop':aiProp(v);break;
    case 'aikeysave':{const k=gv('#aikey');if(!/^sk-ant-/.test(k)){toast('Anahtar “sk-ant-” ile başlamalı.');break}SYNC.info=Object.assign(SYNC.info||{},await DESK.setAIKey(k));audit('Stok Kurdu anahtarı kaydedildi','','');persist();render();toast('Anahtar kaydedildi; Stok Kurdu Claude ile çalışacak.');break}
    case 'aikeydel':SYNC.info=Object.assign(SYNC.info||{},await DESK.setAIKey(''));render();toast('Anahtar kaldırıldı.');break;
    case 'dpay':if(doc){doc.pay=v;doc.err='';render()}break;
    case 'pkind':{const k=$('#p-kind');if(k)k.value=v;document.querySelectorAll('[data-a="pkind"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===v)));break}
    case 'saveparty':saveParty(v);break;
    case 'dkind':ui.dkind=v;ui.dlim=30;render();break;
    case 'dmore':ui.dlim+=30;render();break;
    case 'doc':docSheet(v);break;
    case 'docpdf':docPdf(v);break;
    case 'docvoid':voidDoc(v,gv('#voidr'),false,SSDuzeltme.readSn());break;
    case 'porecv':fillFromPo(v);break;
    case 'pocancel':{if(!arm('pc'+v,el))break;const d=D.docs[v];d.status='cancelled';d.cancelTs=Date.now();audit('Sipariş iptal edildi',d.no,'');closeSheet();changed(null);toast(d.no+' iptal edildi');break}
    case 'mv':moveSheet(v);break;
    case 'storno':doStorno(v,gv('#stornor'));break;
    /* raporlar */
    case 'rtab':ui.rtab=v;if(v==='ledger'&&!ui.ledgerDate)ui.ledgerDate=todayStr();render();break;
    case 'gorep':closeSheet();ui.rtab=v;go('report');break;
    case 'mkpo':makePoFromReorder(v);break;
    case 'ledgerNav':ui.ledgerDate=shiftDay(ui.ledgerDate||todayStr(),+v);if(ui.ledgerDate>todayStr())ui.ledgerDate=todayStr();render();break;
    case 'ledgerToday':ui.ledgerDate=todayStr();render();break;
    case 'hmore':ui.h.lim+=30;$('#hlist').innerHTML=histListHtml();break;
    case 'xlsx':exportXlsx(v);break;
    case 'pdf':exportPdf(v);break;
    case 'exportDay':{el.disabled=true;const ok=await writeDailyXlsx(v);el.disabled=false;toast(ok?DAILY_DIR+'/'+v+'.xlsx yazıldı':'Dosya yazılamadı');break}
    /* ayarlar */
    case 'tmpl':downloadTemplate();break;
    case 'importgo':{el.disabled=true;runImport();break}
    case 'amore':ui.alim+=30;render();break;
    case 'ratefetch':fetchRates(true);break;
    case 'gorates':go('set');setTimeout(()=>{const e=$('#ratesBox');if(e)e.scrollIntoView({block:'center'})},80);break;
    case 'ratesave':{
      const ch=[];
      for(const c of CURS){if(c==='TRY')continue;const s=gv('#rate-'+c),n=s===''?0:pnum(s);if(isNaN(n)||n<0){toast(c+' kuru geçersiz.');return}if(n!==(D.cfg.rates[c]||0))ch.push(c+' '+(D.cfg.rates[c]||0)+'→'+n);D.cfg.rates[c]=n}
      D.cfg.ratesSrc='Elle girildi';D.cfg.ratesTs=Date.now();D.cfg.ratesDate='';
      audit('Döviz kurları elle güncellendi','',ch.join('; ')||'Değişiklik yok');changed(null);toast('Kurlar kaydedildi');break}
    case 'cosave':{
      const vat=pnum(gv('#c-vat')),lead=pnum(gv('#c-lead')),cov=pnum(gv('#c-cover')),dead=pnum(gv('#c-dead'));
      if([vat,lead,cov,dead].some(x=>isNaN(x)||x<0)){toast('Sayısal alanları kontrol edin.');break}
      Object.assign(D.cfg,{company:gv('#c-company'),vatDefault:vat,vatNew:$('#c-vatnew').checked?true:D.cfg.vatNew===true?false:D.cfg.vatNew,leadDefault:lead,coverDays:cov,deadDays:dead,mail:gv('#cmail'),phone:gv('#cphone')});
      audit('Mağaza ayarları güncellendi','','KDV %'+vat+', tedarik '+lead+' gün');changed(null);toast('Kaydedildi');break}
    case 'closeperiod':if(arm('cp'+v,el))closePeriod(v);break;
    case 'reopen':if(arm('reopen',el))reopenPeriod();break;
    case 'fstest':{el.disabled=true;const r=await S.test();el.disabled=false;
      toast(r.ok?'✓ Başarılı: '+FS_DIR+'/test.txt yazıldı ve okundu':r.reason==='no-bridge'?'✗ Dosya sistemi köprüsü yok. Dosyaya yalnızca Capacitor ile derlenen APK ve masaüstü sürümü yazabilir.':'✗ Yazma başarısız: '+r.reason);break}
    case 'backup':fullExport();break;
    case 'bkpass':passSheet();break;
    case 'bkpsave':await passSave(el);break;
    case 'bkpopen':await passOpen(el);break;
    case 'bkpoff':await SSSifre.kaldir();audit('Yedek parolası kaldırıldı','','');persist();closeSheet();render();toast('Yedekler artık parolasız.');break;
    case 'backupph':el.disabled=true;try{await photoExport()}catch(x){logErr(x);toast('Fotoğraflı yedek oluşturulamadı: '+(x.message||x),6000)}el.disabled=false;break;
    case 'bkdocs':{if(await SSSifre.oku()){await fullExport();break}el.disabled=true;await flushSave(true);const r=await S.exportToDocuments(D);el.disabled=false;
      if(r.ok){D.cfg.lastDocBackup=Date.now();markBackup('Belgeler/'+S.DOC_DIR)}
      toast(r.ok?'Yedek: '+r.path:'Yedeklenemedi: '+r.reason);break}
    case 'bknow':{const r=await S.dailyBackup(D,D.cfg.backupKeep,true);toast(r.ok?'Anlık yedek alındı ('+r.name.replace('yedek-','').replace('.json','')+')':'Yedeklenemedi: '+r.reason);ui.backups=null;render();break}
    case 'bkcode':backupCodeSheet();break;
    case 'bkcopy':{const i=+v,ok=copySync(bk.code.parts[i]);
      if(ok){bk.copied[i]=true;if(Object.keys(bk.copied).length===bk.code.parts.length&&!bk.marked){bk.marked=true;markBackup('Yedek kodu ('+bk.code.parts.length+' parça)')}toast(bk.code.parts.length>1?'Parça '+(i+1)+' kopyalandı. Şimdi yapıştırıp gönderin.':'Kod kopyalandı. Şimdi yapıştırıp gönderin.')}
      else{bk.cur=i;toast('Otomatik kopyalama çalışmadı. Aşağıdaki kutudan elle seçin.')}
      renderBackupCode();if(!ok){const d=document.querySelector('#sheetHost details');if(d)d.open=true}break}
    case 'bkshow':bk.cur=+v;renderBackupCode();{const d=document.querySelector('#sheetHost details');if(d)d.open=true}break;
    case 'rscode':restoreCodeSheet();break;
    case 'rspaste':{try{const t=await navigator.clipboard.readText();const ta=$('#rstext');if(ta&&t){ta.value=t;checkRestoreCode()}else toast('Pano boş.')}catch(x){toast('Pano okunamadı. Kutuya uzun basıp “Yapıştır”ı seçin.')}break}
    case 'rscheck':checkRestoreCode();break;
    case 'rsgo':{if(!bk.restore)break;if(!arm('rsgo',el,'Emin misiniz? Onaylamak için tekrar dokunun'))break;
      const r=bk.restore;el.disabled=true;if(await applyRestore(r.raw,r.src||'Yedek kodu')){bk.restore=null;closeSheet()}else{el.disabled=false;el.textContent='Bu yedeği geri yükle'}break}
    case 'tcopy':tableCopy(v);break;
    case 'openfolder':if(DESK)DESK.openFolder(v);break;
    case 'bootempty':if(!arm('bootempty',el,'Kayıtlar açılmadan boş başlanır. Onaylamak için tekrar dokunun'))break;await S.undoCopy('');try{sessionStorage.setItem('hmstock-bos','1')}catch(x){}location.reload();break;
    case 'bklist':ui.backups=await S.listBackups();render();break;
    case 'bkrestore':{if(!arm('bk'+v,el,'Onayla'))break;const raw=await S.readBackup(v).catch(()=>null);if(!raw){toast('Yedek okunamadı.');break}await applyRestore(raw,v);break}
    case 'exportAllDays':{if(!fsMode())break;el.disabled=true;el.textContent='Yazılıyor…';const days=[...new Set(D.moves.map(m=>dayKey(m.ts)))];let ok=0;for(const d of days)if(await writeDailyXlsx(d))ok++;el.disabled=false;el.textContent='Tüm günleri Excel’e aktar';toast(ok===days.length?ok+' günlük dosya yazıldı':ok+' / '+days.length+' günlük dosya yazıldı (bazıları başarısız)');break}
    case 'exportMaster':{el.disabled=true;const ok=await writeMasterXlsx();el.disabled=false;toast(ok?MASTER_FILE+' yazıldı':'Dosya yazılamadı');break}
    case 'loadDeleted':ui.deletedLoading=true;render();ui.deletedFiles=await S.fs.list(DEL_DIR);ui.deletedLoading=false;render();break;
    case 'restoreDeleted':{
      let rec=null;try{rec=JSON.parse(await S.fs.readText(DEL_DIR+'/'+v))}catch(x){}
      if(!rec||!rec.item){toast('Dosya okunamadı.');break}
      D.items[rec.sku]=Object.assign({},rec.item,{active:true});if(rec.price&&!D.prices[rec.sku])D.prices[rec.sku]=rec.price;
      audit('Arşivden geri yüklendi',rec.sku,rec.item.model);changed(null);toast('Ürün geri yüklendi: '+rec.sku);break}
    case 'purgeDeleted':{if(!arm('pg'+v,el))break;try{await S.fs.del(DEL_DIR+'/'+v)}catch(x){}ui.deletedFiles=(ui.deletedFiles||[]).filter(f=>f!==v);render();toast('Arşiv dosyası silindi');break}
    case 'wipe':
      if(!arm('wipe',el))break;
      {D=C.emptyD();doc=null;drafts={};tx.sku='';tx.sn=[];audit('Tüm veriler silindi','','');ui.confirm='';changed(null);toast('Veriler silindi')}
      break;
  }
});
function docAddSnToLine(i,val,ok){
  const l=doc.lines[i];if(!l)return;
  const s=C.normSn(val);if(!s)return;
  const r=(IDX.sn[l.sku]||{})[lc(s)];
  if(doc.lines.some(x=>(x.sn||[]).some(q=>lc(q)===lc(s)))){toast('Bu seri zaten fişte.');return}
  if(doc.kind==='sale'&&!(r&&r.inStock&&r.wh===doc.wh)){toast('Seri '+s+' bu konumda stokta değil.');return}
  if(!ok&&!r&&SSDuzeltme.ask(doc,i,s)){render();return}
  if(doc.kind==='sret'&&!(r?!r.inStock:ok)){toast('Seri '+s+' bu mağazadan satılmış görünmüyor.');return}
  if(doc.kind==='rcpt'&&r&&r.inStock){toast('Seri '+s+' zaten stokta.');return}
  doc.snAsk=null;l.sn.push(r?r.sn:s);l.q=l.sn.length;
  if(doc.kind==='sret'&&l.sn.length===1)l.price=defPrice(l.sku,'sret','TRY',s);
  doc.err='';render();setTimeout(()=>{const e=$('[data-snl="'+i+'"]');if(e)e.focus()},30);
}
/* Galeri noktaları ve görüntüleyici klavyesi */
document.addEventListener('scroll',e=>{const t=e.target;if(!t||t.id!=='galtrack')return;const i=Math.round(t.scrollLeft/Math.max(1,t.clientWidth));t.parentNode.querySelectorAll('.gal-dots i').forEach((d,k)=>d.classList.toggle('on',k===i))},true);
document.addEventListener('keydown',e=>{const b=$('#lbx');if(!b)return;if(e.key==='Escape'){e.preventDefault();e.stopPropagation();lightboxClose()}else if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();lightbox(b.dataset.sku,+b.dataset.i+(e.key==='ArrowRight'?1:-1))}},true);
let qT;
document.addEventListener('input',e=>{
  const t=e.target;if(t.getAttribute&&t.getAttribute('aria-invalid')==='true')t.removeAttribute('aria-invalid');
  if(t.id==='q'){ui.q=t.value;ui.lim=30;clearTimeout(qT);qT=setTimeout(()=>{const p=$('#plist');if(p)p.innerHTML=listHtml()},120);return}
  if(t.id==='hq'){ui.h.q=t.value;ui.h.lim=30;clearTimeout(qT);qT=setTimeout(()=>{const p=$('#hlist');if(p)p.innerHTML=histListHtml()},150);return}
  if(t.id==='cq'){ui.cq=t.value;ui.clim=40;clearTimeout(qT);qT=setTimeout(()=>{const l=$('#clist');if(l)l.innerHTML=cariListHtml()},150);return}
  if(t.id==='ilan-pt'||t.id==='ilan-note'){clearTimeout(qT);qT=setTimeout(drawIlan,150);return}
  if(t.classList&&t.classList.contains('sim-r')&&simSt){simSt.s[t.dataset.k]=+t.value;simUpdate();return}
  if(t.id==='qsq'){doc.pq=t.value;const r=$('#qsres');if(r)r.innerHTML=pickResults(t.value,'qspick');return}
  if(t.id==='s-amt'){syncSlip();return}
  if(t.id&&t.id.slice(0,3)==='pl-'){syncPlan();return}
  if(t.id==='dq'){ui.dq=t.value;clearTimeout(qT);qT=setTimeout(()=>{const pos=t.selectionStart;render();const n=$('#dq');if(n){n.focus();n.setSelectionRange(pos,pos)}},250);return}
  if(t.id==='pk'){tx.pq=t.value;$('#pkres').innerHTML=pickResults(t.value,'txpick');return}
  if(t.id==='dpk'){doc.pq=t.value;$('#dpkres').innerHTML=pickResults(t.value,'dpick');return}
  if(t.id==='f-bc'){syncBc(t.value);return}
  if(t.id==='f-q0'||t.id==='f-buy'){syncQ0();return}
  if(t.id==='f-sn0'){syncSerialForm();return}
  if(t.dataset.l!=null){const l=doc.lines[+t.dataset.l];if(l){l[t.dataset.k]=t.value;if(t.dataset.k==='price')l.pe=1;doc.err='';const er=(t.closest('.form,#qs')||t).querySelector('.err');if(er)er.remove();const ph=$('#payhint');if(ph)ph.innerHTML=payHintHtml();const lh=$('#lh-'+t.dataset.l);if(lh)lh.innerHTML=lineHint(l);const dt=$('#dtotals');if(dt)dt.innerHTML=docTotalsHtml()}return}
  if(t.dataset.d==='fee'){doc.fee=t.value;doc.err='';const dt=$('#dtotals');if(dt)dt.innerHTML=docTotalsHtml();for(let i=0;i<doc.lines.length;i++){const lh=$('#lh-'+i);if(lh)lh.innerHTML=lineHint(doc.lines[i])}return}
  if(t.dataset.d==='note'||t.dataset.d==='ext'){doc[t.dataset.d]=t.value;return}
  if(t.dataset.c&&doc){
    doc[t.dataset.c]=t.value;doc.err='';
    if(t.dataset.c==='cphone'){
      const p=custByPhone(t.value);
      if(p){if(doc.party!==p.id){doc.party=p.id;doc.cname=p.name;const n=$('[data-c="cname"]');if(n)n.value=p.name}}
      else if(doc.party){doc.party=''}
      if(doc.kind==='sale')docReprice();
      if(doc.kind==='sret'){doc.lines.forEach((l,i)=>{if(l.pe||(l.sn||[]).length)return;l.price=defPrice(l.sku,'sret','TRY');const e=$('[data-l="'+i+'"][data-k="price"]');if(e)e.value=numIn(l.price)});const dt=$('#dtotals');if(dt)dt.innerHTML=docTotalsHtml()}
    }else if(doc.party&&D.parties[doc.party]&&t.value.trim()!==D.parties[doc.party].name){/* ad değişirse kayıtlı müşteri telefondan bulunmaya devam eder */}
    const h=$('#custhint');if(h)h.innerHTML=custHintHtml();const ph=$('#payhint');if(ph)ph.innerHTML=payHintHtml();return;
  }
  const f=t.dataset&&t.dataset.f;
  if(f==='qty'||f==='ref'||f==='note'||f==='uc'){tx[f]=t.value;tx.err='';const h=$('#hint');if(h)h.innerHTML=hintHtml()}
});
/* Miktar / fiyat kutusundan çıkınca sayfa yeniden çizilmez (sıradaki kutunun odağı ve yazılanlar silinirdi); yalnız satır ipuçları tazelenir. */
document.addEventListener('focusout',e=>{if(e.target.dataset&&e.target.dataset.l!=null&&doc)doc.lines.forEach((l,i)=>{const h=$('#lh-'+i);if(h)h.innerHTML=lineHint(l)})});
document.addEventListener('change',async e=>{
  const t=e.target,id=t.id;
  const sel={days:'days',days2:'days2',pmonths:'pmonths',abcDays:'abcDays',deadDays:'deadDays',turnDays:'turnDays'};
  if(sel[id]){ui[sel[id]]=+t.value;render();return}
  if(id==='lanon'&&DESK&&DESK.lan){t.disabled=true;SYNC.info=Object.assign(SYNC.info||{},await DESK.lan(t.checked));audit('Çoklu cihaz',"",t.checked?'Yerel ağ açıldı':'Yerel ağ kapatıldı');const b=$('#lanBox');if(b)b.innerHTML=lanBoxHtml();renderSyncPill();return}
  if(id==='f-aiph'&&t.files&&t.files[0]){const f=t.files[0];t.value='';aiPhotoFill(f);return}
  if(id==='f-aiphm'&&t.files&&t.files.length){const fs=[...t.files];t.value='';closeSheet();setTimeout(()=>aiqStart(fs),380);return}
  if((id==='f-phcam'||id==='f-phgal')&&t.files&&t.files.length){const fs=[...t.files];t.value='';const w=$('#fphs');if(w)w.insertAdjacentHTML('afterbegin','<div class="fph busy">'+(tbI()||'<span class="spin"></span>')+'</div>');addPhotos(fs,ids=>{ui.fph=(ui.fph||[]).concat(ids);const w2=$('#fphs');if(w2)w2.innerHTML=formPhotosHtml()});return}
  if(id==='ph-quick'&&t.files&&t.files.length){const sku=t.dataset.sku,fs=[...t.files];t.value='';const it=D.items[sku];if(!it)return;toast('Fotoğraf kaydediliyor…');
    addPhotos(fs,ids=>{if(!ids.length)return;it.photos=photosOf(it).concat(ids);audit('Fotoğraf eklendi',sku,ids.length+' fotoğraf');changed(null);detailSheet(sku);toast(ids.length+' fotoğraf eklendi')});return}
  if(id==='vtfile'&&t.files&&t.files[0]){const f=t.files[0];t.value='';try{toast('Video kaydediliyor…');await SSVitrin.choose(f);toast('Vitrin videosu ayarlandı');vitrinInfoFill()}catch(err){toast(err.message||String(err))}return}
  if(id==='vtslon'){SSVitrin.setSlide('on',t.checked);toast(t.checked?'Vitrinde ürün fotoğrafları gösterilecek':'Slayt gösterisi kapalı');return}
  if(id==='vtslpr'){SSVitrin.setSlide('price',t.checked);toast(t.checked?'Vitrinde fiyatlar görünür':'Vitrinde fiyat gizli');return}
  if(id==='vtslsec'){SSVitrin.setSlide('sec',+t.value);toast('Her ürün '+t.value+' saniye gösterilir');return}
  if(id==='vtidle'){SSVitrin.setIdle(+t.value);toast(+t.value?'Vitrin modu '+t.value+' dakika boşta kalınca açılır':'Boşta vitrin modu kapalı');return}
  if(id==='tzon'&&window.SSFaz){SSFaz.set(t.checked);toast(t.checked?'Saate göre renk açık: '+FAZ_TXT[SSFaz.of(Date.now())]:'Renk sabit: Shizu lilası');if(window.SSStars)SSStars.kick();return}
  if(id==='seson'&&window.SSDuyu){SSDuyu.set('ses',t.checked);if(t.checked)duyu('satis');toast(t.checked?'Ses efektleri açık':'Sesler kapalı');return}
  if(id==='titon'&&window.SSDuyu){SSDuyu.set('tit',t.checked);if(t.checked)duyu('odeme');toast(t.checked?'Titreşim dili açık':'Titreşim kapalı');return}
  if(id==='kurtauto'){kurtPref(KURT_AUTO,t.checked);audit('Ayar değişti','Stok Kurdu onaysız uygulama',t.checked?'açık':'kapalı');toast(t.checked?'Stok Kurdu artık onay beklemeden kaydeder (Geri al bildirimde)':'Stok Kurdu kayıttan önce onay ister');return}
  if(id==='kurttts'){kurtPref(KURT_TTS,t.checked);if(!t.checked&&window.speechSynthesis)speechSynthesis.cancel();toast(t.checked?'Sesli yanıt açık':'Sesli yanıt kapalı');return}
  if(id==='calmon'){setCalm(t.checked);toast(t.checked?'Sade mod açık: animasyonlar kapalı':'Sade mod kapalı: animasyonlar açık');return}
  if(id==='trailon'){if(window.SSTrail)SSTrail.set(t.checked);toast(t.checked?'Kayan yıldız izi açık':'Kayan yıldız izi kapalı');return}
  if(id==='brandcursor'){setBrandCursor(t.checked);toast(t.checked?'StokShizu imleci açık':'Sistem imleci kullanılıyor');return}
  if(id==='cmonths'){ui.cmonths=+t.value;render();return}
  if(id==='csort'){ui.csort=t.value;const l=$('#clist');if(l)l.innerHTML=cariListHtml();return}
  if(id==='s-party'&&$('#s-side')){const pk=(D.parties[t.value]||{}).kind,b=pk&&document.querySelector('[data-a="sside"][data-v="'+(pk==='sup'?'A':'B')+'"]');if(b)b.click()}
  if(id==='s-party'||id==='s-cur'){syncSlip();return}
  if(id==='pl-party'){planFill();syncPlan();return}
  if(id==='pl-every'||id==='pl-date'||id==='pl-n'){syncPlan();return}
  if(id==='cs-from'||id==='cs-to'){ui.cst[id==='cs-from'?'from':'to']=t.value;const sc=($('#sheetHost .sheet')||{}).scrollTop||0;cariSheet(ui.cst.pid);const sh=$('#sheetHost .sheet');if(sh)sh.scrollTop=sc;return}
  if(id==='whsel'){ui.wh=t.value;ui.lim=30;render();return}
  if(id==='catf'){ui.cat=t.value;ui.lim=30;const p=$('#plist');if(p)p.innerHTML=listHtml();return}
  if(id==='ht'){ui.h.type=t.value;ui.h.lim=30;render();return}
  if(id==='hw'){ui.h.wh=t.value;ui.h.lim=30;render();return}
  if(id==='hf'){ui.h.from=t.value;ui.h.lim=30;render();return}
  if(id==='hto'){ui.h.to=t.value;ui.h.lim=30;render();return}
  if(id==='ledgerDate'){ui.ledgerDate=t.value>todayStr()?todayStr():t.value;render();return}
  if(id==='fx'&&t.files&&t.files[0]){await readFile(t.files[0]);t.value='';return}
  if(id==='frestore'&&t.files&&t.files[0]){await fullImport(t.files[0]);t.value='';return}
  if(id==='fph'&&t.files&&t.files[0]){const code=await decodePhoto(t.files[0]);t.value='';if(code)scanResolve(code);else toast('Fotoğraftan barkod okunamadı. Daha yakından ve net çekin ya da yazın.');return}
  if(id==='f-serial'){syncSerialForm();return}
  if(id==='f-vaton'){syncVatForm();if(t.checked){const v=$('#f-vat');if(v){v.focus();v.select()}}return}
  if(id==='f-sup'||id==='f-cur'||id==='f-unit'){syncQ0();return}
  if(id==='autolock'){D.cfg.autoLockMin=+t.value;audit('Otomatik kilit',"",t.value+' dk');persist();toast('Kaydedildi');return}
  if(id==='bkkeep'){D.cfg.backupKeep=+t.value;persist();toast('Kaydedildi');return}
  if(id==='custall'){D.cfg.custAll=t.checked;audit('Ayar değişti','',t.checked?'Her satışta müşteri bilgisi zorunlu':'Müşteri bilgisi yalnızca seri takipli üründe zorunlu');persist();toast('Kaydedildi');return}
  if(id==='autorates'){D.cfg.autoRates=t.checked;persist();toast(t.checked?'Kurlar açılışta otomatik güncellenecek':'Otomatik kur güncelleme kapatıldı');return}
  if(id==='txsnpick'&&t.value){txAddSn(t.value);return}
  if(t.dataset.snpick!=null&&t.value){docAddSnToLine(+t.dataset.snpick,t.value);return}
  const dd=t.dataset.d;
  if(dd){
    if(dd==='frompo'){if(t.value)fillFromPo(t.value);return}
    if(dd==='date'){if(t.value>todayStr())t.value=todayStr();if(minDate()&&t.value<minDate()){toast('Bu tarih kapalı döneme düşüyor.');t.value=doc.date;return}}
    const oc=doc.cur;doc[dd]=t.value;doc.err='';
    if(dd==='cur'){const a=C.rate(D,oc),b=C.rate(D,doc.cur);doc.lines.forEach(l=>{const p=pnum(l.price);l.price=a&&b&&p>0?r2(p*a/b):defPrice(l.sku,doc.kind,doc.cur)})}
    if(dd==='party'&&doc.kind==='rcpt')doc.po='';
    render();return;
  }
  const f=t.dataset&&t.dataset.f;
  if(f==='reason'){tx[f]=t.value;tx.err='';render()}
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&$('#sheetHost').firstChild){closeSheet();return}
  if(e.key!=='Enter')return;
  const t=e.target;
  if(t.id==='bc'){e.preventDefault();const c=t.value.trim();if(c&&txCode(c)){const q=$('[data-f="qty"]')||$('#txsn');if(q)q.focus()}else t.select()}
  else if(t.id==='dbc'){e.preventDefault();const c=t.value.trim();if(c&&docAddCode(c))setTimeout(()=>{const n=$('#dbc');if(n)n.focus()},30);else t.select()}
  else if(t.dataset.snl!=null){e.preventDefault();if(t.value.trim())docAddSnToLine(+t.dataset.snl,t.value)}
  else if(t.id==='txsn'){e.preventDefault();txAddSn(t.value)}
  else if(t.id==='aiq'){e.preventDefault();const q=t.value;t.value='';if(vc.on)vcStop();else AI.voice=false;aiAsk(q)}
  else if(t.id==='rsman'){e.preventDefault();if(t.value.trim()&&SYNC.rpush){SYNC.rpush(t.value);t.value=''}}
  else if(t.id==='scman'){e.preventDefault();if(t.value.trim())scanResolve(t.value)}
  else if(t.id==='q'){const c=t.value.trim(),k=lc(c);if(IDX.snIdx[k]){e.preventDefault();serialSheet(IDX.snIdx[k],IDX.sn[IDX.snIdx[k]][k].sn)}else if(IDX.byCode[k]){e.preventDefault();detailSheet(IDX.byCode[k])}}
});


/* ================= Kullanıcılar ve giriş =================
 * Merkezde (Windows programı ya da stokshizu-sunucu) kullanıcı girişi açıksa program açılışta
 * kullanıcı adı + parola ister. Roller: yönetici, personel, kasiyer. Merkez kimin girebileceğini,
 * kullanıcı yönetimini ve oturumları denetler; rol sınırları burada, arayüzde uygulanır. */
const AUTH={user:null,accounts:false,setup:false,hasUsers:false,users:null,loginOpen:false};
const ROLE_L={yonetici:'Yönetici',personel:'Personel',kasiyer:'Kasiyer'};
const ROLE_D={yonetici:'Her şey: ayarlar, kullanıcılar, raporlar, silme ve dönem işlemleri.',
  personel:'Satış, iade, mal kabul, sayım, ürün kartları, cari ve raporlar. Ayarlar ve kullanıcılar hariç.',
  kasiyer:'Satış, müşteri iadesi, tahsilat ve gün sonu kasa sayımı. Ürünleri görür; maliyet, rapor ve ayarları göremez.'};
const ROLE_PERMS={yonetici:null,
  personel:['urun','islem.satis','islem.depo','islem.iptal','cari','cari.tahsilat','rapor','asistan','kasa','kasa.para','gider'],
  kasiyer:['islem.satis','cari.tahsilat','kasa']};
/** Yetki: kullanıcı girişi kapalıysa (tek kullanıcı) her şey serbesttir. */
function can(p){if(!AUTH.user)return true;const ps=ROLE_PERMS[AUTH.user.role];if(ps===null)return true;return !!ps&&ps.includes(p)}
const noPerm=()=>'Bu işlem için yetkiniz yok'+(AUTH.user?' ('+(ROLE_L[AUTH.user.role]||AUTH.user.role)+')':'')+'.';
/** Maliyet ve kâr yalnız rapor yetkisi olanlara gösterilir (kasiyer göremez). */
const canCost=()=>can('rapor');
function canTab(t){return t==='stock'||t==='set'||(t==='home'?can('rapor'):t==='tx'?can('islem.satis')||can('islem.depo'):t==='cari'?can('cari')||can('cari.tahsilat'):t==='report'?can('rapor'):true)}
function canTx(m){return m==='kasa'?can('kasa'):m==='rcpt'||m==='po'||m==='single'?can('islem.depo'):can('islem.satis')}
const ACT_PERM={fyler:'urun',fyyeni:'urun',fykaydet:'urun',fydur:'urun',fypct:'cari',fyekle:'cari',fysil:'cari',sbekle:'ayarlar',sbsil:'ayarlar',sbaktar:'islem.depo',sbaktargo:'islem.depo',cekler:'cari',cekac:'cari',cekson:'cari',cekbilgi:'cari',cekflt:'cari',sktadd:'urun',sktoff:'urun',cesitekle:'urun',cesitliste:'urun',cesitkaydet:'urun',cesitfiyat:'urun',yzfis:'islem.satis',blfis:'islem.satis',blgarl:'islem.satis',blgar:'islem.satis',blpay:'islem.satis',blpdf:'islem.satis',blpng:'islem.satis',blwa:'islem.satis',blyeni:'urun',blset:'ayarlar',bldef:'ayarlar',blgoset:'ayarlar',
  newitem:'urun',edit:'urun',saveitem:'urun',serial:'urun',toggle:'urun',genbc:'urun',fixbc:'urun',genbcsave:'urun',editStock:'urun',qsrc:'urun',lblall:'urun',importgo:'urun',tmpl:'urun',
  doTx:'islem.depo',txsave:'islem.depo',porecv:'islem.depo',mkpo:'islem.depo',cariRcpt:'islem.depo',cariSale:'islem.satis',
  docvoid:'islem.iptal',storno:'islem.iptal',slipvoid:'islem.iptal',slipunvoid:'islem.iptal',debtvoid:'islem.iptal',debtunvoid:'islem.iptal',smmezat:'urun',ratefetch:'ayarlar',
  debtnew:'cari',debtlog:'cari',debtpdf:'cari',debtflip:'cari',debtbook:'cari',plannew:'cari',plansave:'cari',planpay:'cari',plandel:'cari',planall:'cari',pocancel:'islem.iptal',
  partyedit:'cari',cbalx:'cari',cbalp:'cari',cmutabakat:'cari',cremind:'cari',cstmtpdf:'cari',cstmtx:'cari',
  gorep:'rapor',rtab:'rapor',xlsx:'rapor',pdf:'rapor',exportDay:'rapor',exportAllDays:'rapor',exportMaster:'rapor',ledgerNav:'rapor',ledgerToday:'rapor',hmore:'rapor',
  ai:'asistan',aisend:'asistan',aiex:'asistan',aiprop:'asistan',kurtmic:'asistan',kurtok:'asistan',kurtno:'asistan',kurted:'asistan',voice:'asistan',
  harddel:'ayarlar',purgeDeleted:'ayarlar',restoreDeleted:'ayarlar',loadDeleted:'ayarlar',ratesave:'ayarlar',cosave:'ayarlar',closeperiod:'ayarlar',reopen:'ayarlar',
  fstest:'ayarlar',backup:'ayarlar',bkpass:'ayarlar',bkpsave:'ayarlar',bkpoff:'ayarlar',bkpopen:'ayarlar',oysec:'ayarlar',oysimdi:'ayarlar',oykapat:'ayarlar',bkdocs:'ayarlar',bknow:'ayarlar',bkcode:'ayarlar',bkcopy:'ayarlar',bkshow:'ayarlar',rscode:'ayarlar',rspaste:'ayarlar',rscheck:'ayarlar',rsgo:'ayarlar',
  tcopy:'ayarlar',openfolder:'ayarlar',bklist:'ayarlar',bkrestore:'ayarlar',wipe:'ayarlar',golan:'ayarlar',lancopy:'ayarlar',lantoken:'ayarlar',aikeysave:'ayarlar',aikeydel:'ayarlar',amore:'ayarlar',
  acnew:'ayarlar',acsave:'ayarlar',acedit:'ayarlar',acupd:'ayarlar',acdisable:'ayarlar',
  dzopen:'ayarlar',dzgo:'ayarlar',
  ksopen:'kasa',kscount:'kasa',ksclose:'kasa',ksview:'kasa',ksshare:'kasa',kscopy:'kasa',kspdf:'kasa',ksmove:'kasa.para',ksmsave:'kasa.para',ksvoid:'kasa.para',ksrec:'kasa.para',
  ksgider:'gider',ksgsave:'gider',ksgview:'gider',ksgvoid:'gider',ksgback:'gider',kscat:'gider',ksduego:'gider',ksdueskip:'gider',kststop:'gider'};
const PAL_PERM={'Kasa / gün sonu':'kasa','Gider ekle':'gider','Giderler':'rapor','Yeni satış':'islem.satis','Müşteri iadesi':'islem.satis','Belgeler':'islem.satis','Para aldım':'cari.tahsilat','Para ödedim':'cari','Yeni ürün':'urun','Fotoğraftan ürün ekle':'urun',
  'Mal kabul':'islem.depo','Sayım / düzeltme':'islem.depo','Stok Kurdu’na sor':'asistan','Stok Kurdu ile konuş':'asistan','Öngörüler':'rapor','Panel':'rapor','Raporlar':'rapor','Kâr / zarar raporu':'rapor',
  'Sipariş önerisi':'rapor','Yedek al':'ayarlar'};
const palAllowed=label=>label==='Borç simülatörü'&&!MOD('borc')?false:label==='Cari hesaplar'?canTab('cari'):!PAL_PERM[label]||can(PAL_PERM[label]);

/** Açılışta: merkezde kullanıcı girişi açıksa geçerli oturum yoksa giriş ekranı. */
async function authGate(){
  if(SYNC.mode!=='desktop'&&SYNC.mode!=='remote')return;
  let r=null;for(let i=0;i<3&&!(r&&r.status===200&&r.json);i++){if(i)await new Promise(x=>setTimeout(x,700*i));try{r=await S.hubInfo()}catch(e){r=null}}
  if(!r||r.status!==200||!r.json){
    if(SYNC.mode!=='remote'||!(SYNC.info&&SYNC.info.accounts))return;
    // Hesaplar açık ama kim olduğu öğrenilemedi: yetkisiz tam erişim yerine açılış burada durur.
    $('#main').innerHTML='<div class="card warn"><b>Bilgisayara ulaşılamadı.</b><div class="row-s">Kullanıcı bilgisi alınamadığı için program açılmadı.</div><div class="btn-row"><button class="btn primary" data-reload="1">Tekrar dene</button>'+SSMerkez.kes()+'</div></div>';
    $('#nav').innerHTML='';hideSplash();return new Promise(()=>{});
  }
  const j=r.json;AUTH.accounts=!!j.accounts;AUTH.setup=!!j.setup;AUTH.hasUsers=!!j.accounts||((SYNC.mode==='desktop'||j.local)&&!j.setup);   // bu bilgisayarda setup yalnızca hiç hesap yokken gelir
  if(!AUTH.accounts){if(S.hub.session)S.setSession('');return}
  if(j.user){AUTH.user=j.user}else{hideSplash();await showLogin(false)}
  // Oturum açılınca merkez tam bilgiyi verir (sunucu mu, asistan açık mı, bağlı cihazlar).
  if(SYNC.mode==='remote'){try{const r2=await S.hubInfo();if(r2.status===200&&r2.json)SYNC.info=r2.json}catch(e){}}
  if(!canTab(ui.tab))ui.tab=['home','tx','stock'].find(canTab)||'stock';
}
/** Giriş ekranı; oturum açılınca çözülür. relogin: kullanım sırasında oturum kapandı. */
function showLogin(relogin){
  if(AUTH.loginOpen)return AUTH.loginOpen;
  const where=SYNC.mode==='desktop'?'Bu bilgisayar':(SYNC.info&&SYNC.info.server?'StokShizu sunucusu':'Mağaza bilgisayarı')+' · '+esc((S.hub.base||'').replace('https://','')||location.host);
  const el=document.createElement('div');el.id='login';el.className='login';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-labelledby','lg-h');
  el.innerHTML='<div class="login-bg" aria-hidden="true"></div><form class="login-card" id="lg-form" novalidate>'+LOGO_SVG.replace('class="logo"','class="login-logo"')+
    '<h1 id="lg-h">'+(relogin?'Oturumunuz kapandı':'StokShizu’ya giriş')+'</h1><p class="login-sub">'+(relogin?'Devam etmek için yeniden giriş yapın. Yaptığınız son işlem kaydedilmediyse giriş yapınca yeniden denenir.':where)+'</p>'+
    '<label>Kullanıcı adı<input type="text" id="lg-u" autocomplete="username" autocapitalize="none" spellcheck="false" value="'+esc(relogin&&AUTH.user?AUTH.user.username:'')+'"></label>'+
    '<label>Parola<span class="pwrow"><input type="password" id="lg-p" autocomplete="current-password"><button type="button" class="pwshow" id="lg-show" aria-label="Parolayı göster">Göster</button></span></label>'+
    '<label class="check"><input type="checkbox" id="lg-r"><span>Beni hatırla<small>Bu cihazda 30 gün boyunca oturum açık kalır. Ortak kullanılan cihazlarda işaretlemeyin.</small></span></label>'+
    '<div class="err" id="lg-err" role="alert" hidden></div><button class="btn primary block" type="submit" id="lg-go">Giriş yap</button>'+
    '<p class="login-foot">Parolanızı unuttuysanız yöneticinize başvurun.</p>'+(relogin?'':SSMerkez.kes().replace('class="btn"','type="button" class="btn block"'))+'</form>';
  document.body.appendChild(el);
  const u=el.querySelector('#lg-u'),p=el.querySelector('#lg-p');
  setTimeout(()=>(u.value?p:u).focus(),60);
  el.querySelector('#lg-show').addEventListener('click',e=>{const b=e.currentTarget;const on=p.type==='password';p.type=on?'text':'password';b.textContent=on?'Gizle':'Göster';b.setAttribute('aria-label',on?'Parolayı gizle':'Parolayı göster')});
  AUTH.loginOpen=new Promise(resolve=>{
    el.querySelector('#lg-form').addEventListener('submit',async e=>{
      e.preventDefault();
      const err=el.querySelector('#lg-err'),go=el.querySelector('#lg-go');
      if(!u.value.trim()||!p.value){err.textContent='Kullanıcı adı ve parola girin.';err.hidden=false;return}
      go.disabled=true;go.textContent='Giriş yapılıyor…';err.hidden=true;
      let r;try{r=await S.login(u.value,p.value,el.querySelector('#lg-r').checked)}catch(x){r={ok:false,err:'Merkeze ulaşılamadı. Bağlantınızı kontrol edin.'}}
      go.disabled=false;go.textContent='Giriş yap';
      if(!r.ok){err.textContent=r.err;err.hidden=false;p.select();el.querySelector('.login-card').classList.remove('shake');void el.offsetWidth;el.querySelector('.login-card').classList.add('shake');return}
      const prev=AUTH.user;AUTH.user=r.user;AUTH.accounts=true;
      el.classList.add('out');setTimeout(()=>el.remove(),350);
      AUTH.loginOpen=false;
      if(prev&&prev.username!==r.user.username){location.reload();return}   // başka kullanıcı: temiz başlangıç
      resolve(r.user);
    });
  });
  return AUTH.loginOpen;
}
document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('[data-reload]'))location.reload()});   // satır içi onclick'i içerik politikası (CSP) engeller
window.addEventListener('hm-login-required',()=>{
  if(!ready||!AUTH.accounts||AUTH.loginOpen)return;
  showLogin(true).then(()=>{renderHeader();render();if(dirty||!saveState.ok)flushSave(true)});
});

/* Üst çubukta oturumdaki kullanıcı: tıklayınca hesap penceresi. */
function renderUserChip(){
  const top=$('.top-r');if(!top)return;let c=$('#userchip');
  if(!AUTH.user){if(c)c.remove();return}
  if(!c){c=document.createElement('button');c.id='userchip';c.className='userchip';c.setAttribute('data-a','usermenu');top.appendChild(c)}
  c.title=AUTH.user.name+' · '+(ROLE_L[AUTH.user.role]||AUTH.user.role);
  c.setAttribute('aria-label','Hesabım: '+c.title);
  c.innerHTML='<i class="av-'+esc(AUTH.user.role)+'">'+esc(initials(AUTH.user.name))+'</i><span><b>'+esc(AUTH.user.name)+'</b><small>'+esc(ROLE_L[AUTH.user.role]||AUTH.user.role)+'</small></span>';
}
function accountCardHtml(){
  const u=AUTH.user;
  return '<div class="card pad acct"><div class="acct-h"><i class="acct-av av-'+esc(u.role)+'">'+esc(initials(u.name))+'</i><div><b>'+esc(u.name)+'</b><div class="row-s">'+esc(u.username)+' · '+esc(ROLE_L[u.role]||u.role)+'</div></div></div>'+
    '<div class="hint" style="margin-top:12px">'+esc(ROLE_D[u.role]||'')+'</div>'+
    '<details style="margin-top:12px"><summary>Parolamı değiştir</summary><div class="form" style="padding:12px 0 0">'+
    '<label>Mevcut parola<input type="password" id="pw-cur" autocomplete="current-password"></label>'+
    '<div class="two"><label>Yeni parola<input type="password" id="pw-new" autocomplete="new-password" placeholder="en az 8 karakter"></label><label>Yeni parola (tekrar)<input type="password" id="pw-new2" autocomplete="new-password"></label></div>'+
    '<div class="err" id="pw-err" hidden></div><div class="btn-row" style="margin-top:0"><button class="btn primary" data-a="pwsave">Parolayı değiştir</button></div>'+
    '<div class="row-s">Değiştirince diğer cihazlardaki oturumlarınız kapanır; bu cihazda açık kalır.</div></div></details>'+
    '<div class="btn-row"><button class="btn danger" data-a="logout">Çıkış yap</button></div></div>';
}
function userMenu(){openSheet('<h3>Hesabım</h3><div style="margin-top:12px">'+accountCardHtml()+'</div>'+(can('ayarlar')?'<div class="btn-row"><button class="btn" data-a="tab" data-v="set">Kullanıcıları yönet (Ayarlar)</button></div>':''))}
/** Ayarlar yetkisi olmayan kullanıcıların Ayarlar ekranı: hesabı ve görünüm. */
function accountOnlyView(){return sxShell([['hesap','user-circle','Hesabım','',accountCardHtml()],['kilit','lock-key','Uygulama kilidi','',SSKilit.settings()],['merkez','devices','Merkez','',SSMerkez.html()],['gorunum','palette','Görünüm','Tema, saate göre renk, ses, titreşim ve yazı boyutu.',appearanceHtml()],['vitrin','monitor-play','Vitrin','',noH2(vitrinSettingsHtml())]])}
const fontSz=()=>{const c=document.documentElement.classList;return c.contains('fs-xb')?'xb':c.contains('fs-b')?'b':'n'};
function setFontSz(v){const c=document.documentElement.classList;c.remove('fs-b','fs-xb');if(v==='b'||v==='xb')c.add('fs-'+v);try{if(v==='n')localStorage.removeItem('hmstock-yazi');else localStorage.setItem('hmstock-yazi',v)}catch(e){}}
function setCalm(on){document.documentElement.classList.toggle('calm',on);try{if(on)localStorage.setItem('hmstock-sade','1');else localStorage.removeItem('hmstock-sade')}catch(e){}if(window.SSSky)SSSky.draw()}
/* Saate göre renk anahtarı (js/sihir.js SSFaz): şu anki evre ve dört rengin önizlemesi */
const FAZ_TXT={sabah:'Sabah · altın',gunduz:'Öğlen · gümüş-mavi',aksam:'Akşam · mor',gece:'Gece · lila'};
function tzSw(){
  if(!window.SSFaz)return '';const on=SSFaz.on(),f=SSFaz.of(Date.now());
  const dots='<span class="tz-dots" aria-hidden="true">'+[['sabah','#F4C860'],['gunduz','#8ED8FF'],['aksam','#D3A6FF'],['gece','#8F82FF']].map(x=>'<i class="'+(x[0]===f?'on':'')+'" style="background:'+x[1]+'"></i>').join('')+'</span>';
  return '<label class="sx-sw"><span><b>Saate göre renk</b><small>Vurgu rengi gün boyunca değişir: sabah altın, öğlen gümüş-mavi, akşam mor, gece lila. Şu an: '+FAZ_TXT[f]+'.</small>'+dots+'</span><span class="switch-wrap"><input type="checkbox" role="switch" id="tzon"'+(on?' checked':'')+'><i></i></span></label>';
}
function appearanceHtml(){
  const cur=getTheme(),tr=window.SSTrail?SSTrail.enabled():false;
  const card=(t,l,d)=>'<button class="th-card th-'+t+'" data-a="setTheme" data-v="'+t+'" aria-pressed="'+(cur===t)+'"><span class="th-pv" aria-hidden="true"><i></i><i></i><i></i></span><b>'+l+'</b><small>'+d+'</small></button>';
  const sw=(id,on,t,d)=>'<label class="sx-sw"><span><b>'+t+'</b><small>'+d+'</small></span><span class="switch-wrap"><input type="checkbox" role="switch" id="'+id+'"'+(on?' checked':'')+'><i></i></span></label>';
  return '<div class="card form sx-card">'+SSDil.settings()+'</div><div class="card sx-card"><div class="th-row">'+card('dark','Karanlık','Gece göğü, koyu kartlar')+card('light','Aydınlık','Açık gök, beyaz kartlar')+card('auto','Sistem','Cihazın ayarına uyar')+'</div>'+
    '<div class="sx-sws">'+sw('brandcursor',brandCursor(),'StokShizu fare imleci','Lila ok, el ve yazı imleci. Kapalıyken Windows’un imleci kullanılır.')+
    sw('trailon',tr&&brandCursor(),'Kayan yıldız izi','Fare hareket ettikçe arkasında sönen bir kuyruk ve parıltılar bırakır. Dokunmatik ekranda görünmez.')+
    sw('calmon',document.documentElement.classList.contains('calm'),'Sade mod','Gök dönmesi, kayan yıldız, kart ve geçiş animasyonları kapanır. Eski telefonlarda daha akıcı çalışır, pili korur.')+
    (window.SSDuyu?sw('seson',SSDuyu.get().ses,'Ses efektleri','Satışta tıkırtı, ödemede çan, basılı tutarken kısa sesler. Sade modda çalmaz.')+
      sw('titon',SSDuyu.get().tit,'Titreşim dili (telefon)','Satış: tek kısa · ödeme: iki vuruş · uyarı: uzun · hedef tamam: kalp atışı.')+
      '<div class="btn-row" style="margin:4px 0 2px"><button class="btn" data-a="sesdemo">Sesleri dinle</button></div>':'')+
    tzSw()+'</div>'+
    '<div class="fs-row"><span><b>Yazı boyutu</b><small>Bu cihazda geçerli</small></span><div class="seg" role="group" aria-label="Yazı boyutu">'+[['n','Normal','A'],['b','Büyük','A'],['xb','Çok büyük','A']].map((x,i)=>'<button type="button" data-a="fontsz" data-v="'+x[0]+'" aria-pressed="'+(fontSz()===x[0])+'" style="font-size:'+(13+i*3)+'px">'+x[2]+'<small>'+x[1]+'</small></button>').join('')+'</div></div></div>';
}
/* Ayarlar → Vitrin: vitrin videosu (bu cihaz / programın yanındaki vitrin.mp4) ve boşta vitrin modu. */
/* Vitrin slayt gösterisi: aktif, stokta ve fotoğraflı ürünler; rozetler ilan kartıyla aynı dilde. */
function vitrinSlides(){
  if(!ready)return [];const now=Date.now(),out=[];
  for(const it of IDX.list){
    const q=IDX.tot[it.sku]||0,ph=photosOf(it)[0];if(it.active===false||!(q>0)||!ph)continue;
    const bd=[],li=IDX.lastIn[it.sku]||0;
    if(li&&now-li<14*864e5)bd.push(ILAN_BADGES.yeni);
    if(it.flex)bd.push(ILAN_BADGES.mezat);
    if(q===1)bd.push(ILAN_BADGES.son);
    const lp=C.listPriceTRY(D,it.sku);
    out.push({ph,brand:it.brand||'',model:it.model||it.sku,line:vtxt(it),badges:bd,price:it.flex?'Mezatta':lp.sell>0?cf0.format(lp.sell):''});
  }
  return out;
}
if(window.SSVitrin&&SSVitrin.setSlides)SSVitrin.setSlides(vitrinSlides);
function vitrinSettingsHtml(){
  if(!window.SSVitrin)return '';
  const idle=SSVitrin.idleMin();
  setTimeout(vitrinInfoFill,0);
  return '<h2>Vitrin</h2><div class="card form sx-card">'+
    '<div class="vt-set"><div class="vt-set-i" aria-hidden="true">'+phI('monitor-play')+'</div>'+
    '<div class="grow"><b>Vitrin videosu</b><div class="row-s" id="vtinfo">Bakılıyor…</div></div></div>'+
    '<div class="btn-row" style="margin-top:0"><label class="btn">Video seç…<input type="file" id="vtfile" accept="video/mp4,video/webm,video/*" hidden></label><button class="btn" data-a="vtclear" id="vtclear" hidden>Bu cihazdaki videoyu kaldır</button><button class="btn" data-a="vtopen">Vitrin modunu aç</button></div>'+
    '<div class="hint">Seçtiğiniz video <b>yalnızca bu cihazda</b> saklanır. Tüm cihazlarda (telefonlar dahil) aynı videonun oynaması için dosyayı <b>vitrin.mp4</b> adıyla programın yanına koyun. Video sessiz başlar; sesi vitrindeki hoparlör düğmesiyle açılır.</div>'+
    '<label>Boşta kalınca vitrin modu<select id="vtidle">'+[[0,'Kapalı'],[2,'2 dakika sonra'],[5,'5 dakika sonra'],[10,'10 dakika sonra'],[30,'30 dakika sonra']].map(o=>'<option value="'+o[0]+'"'+(idle===o[0]?' selected':'')+'>'+o[1]+'</option>').join('')+'</select></label>'+
    (SSVitrin.slides?(()=>{const c=SSVitrin.slides(),n=vitrinSlides().length;return '<div class="sx-sws">'+
      '<label class="sx-sw"><span><b>Ürün fotoğrafları slayt gösterisi</b><small>Vitrin modunda stoktaki fotoğraflı ürünler ('+n+' ürün) yavaşça yakınlaşarak sırayla gösterilir; rozetler (Yeni geldi, '+(MOD('mezat')?'Mezatta, ':'')+'Son 1 adet) otomatik. Video varsa arada video oynar.</small></span><span class="switch-wrap"><input type="checkbox" role="switch" id="vtslon"'+(c.on?' checked':'')+'><i></i></span></label>'+
      '<label class="sx-sw"><span><b>Fiyatı göster</b><small>Kapalıyken vitrinde yalnızca marka, model ve rozetler görünür.</small></span><span class="switch-wrap"><input type="checkbox" role="switch" id="vtslpr"'+(c.price?' checked':'')+'><i></i></span></label></div>'+
      '<label>Her ürün ekranda<select id="vtslsec">'+[5,8,12,20].map(x=>'<option value="'+x+'"'+(c.sec===x?' selected':'')+'>'+x+' saniye</option>').join('')+'</select></label>'})():'')+
    '<div class="hint">Vitrin modu mağaza camındaki ekran içindir: dokunulunca ya da bir tuşa basılınca kapanır.</div></div>';
}
async function vitrinInfoFill(){
  const el=$('#vtinfo');if(!el||!window.SSVitrin)return;
  const i=await SSVitrin.info();
  el.textContent=i.kind==='cihaz'?'Bu cihazda seçilen video oynuyor: '+i.name:i.kind==='sunucu'?'Programın yanındaki vitrin.mp4 oynuyor.':'Video yok; vitrinde canlı gökyüzü döner.';
  const c=$('#vtclear');if(c)c.hidden=i.kind!=='cihaz';
}
/* Ayarlar → Kullanıcılar ve giriş (yönetici; kullanıcı girişi kapalıyken tek kullanıcıya açık). */
function accountsSectionHtml(){
  let h='<h2>Kullanıcılar ve giriş</h2>';
  if(SYNC.mode!=='desktop'&&SYNC.mode!=='remote')
    return h+'<div class="card pad"><div class="row-s">Kullanıcı adı ve parola ile giriş, programın <b>bilgisayar sürümünde</b> ya da <b>StokShizu sunucusunda</b> çalışır. Bu cihazda veri yalnızca bu cihazdadır.</div></div>';
  if(AUTH.user)return h+'<div class="card pad" id="usersBox">'+usersBoxHtml()+'</div>';
  if(SYNC.mode!=='desktop'&&!(SYNC.info&&SYNC.info.local))return h+'<div class="card pad"><div class="row-s">Kullanıcı girişi kapalı. Açmak için StokShizu’nun kurulu olduğu bilgisayarda <b>Ayarlar → Kullanıcılar ve giriş</b> bölümünü kullanın.</div></div>';
  if(AUTH.hasUsers)return h+'<div class="card form"><div class="hint">Kullanıcı girişi kapalı; kayıtlı hesaplar korunuyor. Açınca program ve bağlı cihazlar yeniden kullanıcı adı ve parola ister.</div><div class="btn-row" style="margin-top:0"><button class="btn primary" data-a="acenable">Kullanıcı girişini yeniden aç</button></div></div>';
  return h+'<div class="card form acsetup"><div class="acsetup-h"><b>Her çalışana kendi girişi</b><div class="row-s">Kullanıcı girişi açılınca program açılırken kullanıcı adı ve parola ister. Kasiyer yalnızca satış yapar, personel stok ve cari işlerini görür, ayarları yalnızca yönetici değiştirir. Her satış ve düzeltme, yapan kişinin adıyla kaydedilir.</div></div>'+
    '<div class="row-s" style="font-weight:650;color:var(--ink)">Önce kendi yönetici hesabınızı oluşturun:</div>'+
    '<div class="two"><label>Adınız soyadınız<input type="text" id="su-name" autocomplete="name"></label><label>Kullanıcı adı<input type="text" id="su-user" autocomplete="username" autocapitalize="none" placeholder="ör. ayse"></label></div>'+
    '<div class="two"><label>Parola<input type="password" id="su-pass" autocomplete="new-password" placeholder="en az 8 karakter"></label><label>Parola (tekrar)<input type="password" id="su-pass2" autocomplete="new-password"></label></div>'+
    '<div class="hint">Parolanızı unutursanız: programı kapatın, <b>Ayarlar → Yedekleme → Veri klasörünü aç</b> ile açılan klasördeki <code>kullanicilar.json</code> dosyasını silin. Kullanıcı girişi kapanır, verileriniz yerinde kalır.</div>'+
    '<div class="err" id="su-err" hidden></div><div class="btn-row" style="margin-top:0"><button class="btn primary" data-a="acsetup">Kullanıcı girişini aç</button></div></div>';
}
function usersBoxHtml(){
  if(!AUTH.users){loadUsers();return '<div class="row-s">Kullanıcılar yükleniyor…</div>'}
  const df=new Intl.DateTimeFormat('tr-TR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
  return '<div class="userlist">'+AUTH.users.map(u=>'<button class="urow'+(u.active?'':' off')+'" data-a="acedit" data-v="'+esc(u.username)+'"><i class="acct-av av-'+esc(u.role)+'">'+esc(initials(u.name))+'</i>'+
    '<span class="grow"><b>'+esc(u.name)+(u.username===AUTH.user.username?' <span class="tag">siz</span>':'')+'</b><small>'+esc(u.username)+' · '+(u.lastLogin?'son giriş '+df.format(u.lastLogin):'henüz giriş yapmadı')+'</small></span>'+
    '<span class="role role-'+esc(u.role)+'">'+esc(ROLE_L[u.role]||u.role)+'</span>'+(u.active?'':'<span class="tag">pasif</span>')+'</button>').join('')+'</div>'+
    '<div class="btn-row"><button class="btn primary" data-a="acnew">+ Kullanıcı ekle</button><button class="btn danger" data-a="acdisable">Kullanıcı girişini kapat</button></div>';
}
async function loadUsers(){
  const r=await S.account('GET','/api/users');
  if(r.status===200){AUTH.users=r.json;const b=$('#usersBox');if(b)b.innerHTML=usersBoxHtml()}
}
function roleSelect(id,cur){return '<select id="'+id+'">'+Object.keys(ROLE_L).map(k=>'<option value="'+k+'"'+(cur===k?' selected':'')+'>'+ROLE_L[k]+'</option>').join('')+'</select>'}
function roleHelp(){return '<div class="rolehelp">'+Object.keys(ROLE_L).map(k=>'<div><span class="role role-'+k+'">'+ROLE_L[k]+'</span><small>'+ROLE_D[k]+'</small></div>').join('')+'</div>'}
function userFormSheet(u){
  openSheet('<h3>'+(u?esc(u.name):'Yeni kullanıcı')+'</h3><div class="form" style="padding:14px 0 0">'+
    '<div class="two"><label>Ad soyad<input type="text" id="uf-name" value="'+esc(u?u.name:'')+'"></label>'+
    (u?'<label>Kullanıcı adı<input type="text" value="'+esc(u.username)+'" readonly></label>':'<label>Kullanıcı adı<input type="text" id="uf-user" autocapitalize="none" placeholder="ör. kasa1"></label>')+'</div>'+
    '<label>Rol'+roleSelect('uf-role',u?u.role:'kasiyer')+'</label>'+roleHelp()+
    '<label><span>'+(u?'Yeni parola <span class="opt">değiştirmek istemiyorsanız boş bırakın</span>':'Parola <span class="opt">en az 8 karakter; kişiye kendisi değiştirmesini söyleyin</span>')+'</span><input type="password" id="uf-pass" autocomplete="new-password"></label>'+
    (u?'<label class="check"><input type="checkbox" id="uf-active"'+(u.active?' checked':'')+'><span>Hesap etkin<small>Pasif hesap giriş yapamaz; açık oturumları hemen kapanır. Geçmiş kayıtları korunur.</small></span></label>':'')+
    '<div class="err" id="uf-err" hidden></div><div class="btn-row"><button class="btn primary" data-a="'+(u?'acupd':'acsave')+'" data-v="'+esc(u?u.username:'')+'">'+(u?'Kaydet':'Kullanıcıyı ekle')+'</button><button class="btn" data-a="close">Vazgeç</button></div></div>');
}
const fieldErr=(id,m)=>{const e=$(id);if(e){e.textContent=m;e.hidden=false}};
async function authAction(a,v,el){
  switch(a){
    case 'usermenu':userMenu();return true;
    case 'logout':await S.logout();location.reload();return true;
    case 'pwsave':{
      const c=gv('#pw-cur'),n=$('#pw-new').value,n2=$('#pw-new2').value;
      if(n!==n2)return fieldErr('#pw-err','Yeni parolalar aynı değil.'),true;
      const r=await S.account('POST','/api/password',{current:c,new:n});
      if(r.status!==200)return fieldErr('#pw-err',(r.json&&r.json.error)||'Parola değiştirilemedi.'),true;
      closeSheet();toast('Parolanız değiştirildi');if(ui.tab==='set')render();return true}
    case 'acsetup':{
      const n=gv('#su-name'),u=gv('#su-user'),p=$('#su-pass').value,p2=$('#su-pass2').value;
      if(!n||!u)return fieldErr('#su-err','Ad ve kullanıcı adı zorunlu.'),true;
      if(p!==p2)return fieldErr('#su-err','Parolalar aynı değil.'),true;
      const r=await S.setupAccounts(u,n,p);
      if(!r.ok)return fieldErr('#su-err',r.err),true;
      AUTH.user=r.user;AUTH.accounts=true;AUTH.hasUsers=true;AUTH.users=null;
      audit('Kullanıcı girişi açıldı','','Yönetici: '+r.user.name+' ('+r.user.username+')');persist();
      renderHeader();render();toast('Kullanıcı girişi açıldı. Şimdi çalışanlarınızı ekleyin.',6000);return true}
    case 'acenable':{
      const r=await S.account('POST','/api/accounts',{enabled:true});
      if(r.status!==200){toast((r.json&&r.json.error)||'Açılamadı');return true}
      AUTH.accounts=true;await showLogin(false);renderHeader();render();return true}
    case 'acdisable':{
      if(!arm('acdisable',el,'Herkes girişsiz kullanabilecek. Onaylamak için tekrar dokunun'))return true;
      const r=await S.account('POST','/api/accounts',{enabled:false});
      if(r.status!==200){toast((r.json&&r.json.error)||'Kapatılamadı');return true}
      audit('Kullanıcı girişi kapatıldı','','');persist();
      S.setSession('');AUTH.user=null;AUTH.accounts=false;AUTH.users=null;renderHeader();render();toast('Kullanıcı girişi kapatıldı; hesaplar korunuyor.');return true}
    case 'acnew':userFormSheet(null);return true;
    case 'acedit':{const u=(AUTH.users||[]).find(x=>x.username===v);if(u)userFormSheet(u);return true}
    case 'acsave':case 'acupd':{
      const body={name:gv('#uf-name'),role:gv('#uf-role')},pw=$('#uf-pass').value;
      let r;
      if(a==='acsave'){body.username=gv('#uf-user');body.password=pw;r=await S.account('POST','/api/users',body)}
      else{if(pw)body.password=pw;body.active=$('#uf-active').checked;r=await S.account('PATCH','/api/users/'+encodeURIComponent(v),body)}
      if(r.status!==200&&r.status!==201)return fieldErr('#uf-err',(r.json&&r.json.error)||'Kaydedilemedi.'),true;
      audit(a==='acsave'?'Kullanıcı eklendi':'Kullanıcı güncellendi',r.json.username,r.json.name+' · '+(ROLE_L[r.json.role]||r.json.role)+(r.json.active?'':' · pasif')+(a==='acupd'&&pw?' · parola yenilendi':''));persist();
      closeSheet();AUTH.users=null;toast(a==='acsave'?r.json.name+' eklendi':'Kaydedildi');
      if(a==='acupd'&&v===AUTH.user.username&&(body.role!==AUTH.user.role||pw||!body.active)){location.reload();return true}
      render();return true}
  }
  return false;
}

/* ================= Başlangıç ================= */
function hideSplash(){
  const s=$('#splash');if(!s)return;
  s.classList.add('hide');setTimeout(()=>s.remove(),500);
  const p=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.SplashScreen;if(p)p.hide().catch(()=>{});
}
/** Açılış yarıda kaldı: ready=false kalır (hiçbir şey yazılmaz); yeniden deneme ve otomatik yedekler sunulur. */
async function bootFail(t,e){
  let bs=[];try{bs=await S.listBackups()}catch(x){}
  $('#main').innerHTML='<div class="card warn"><b>'+t+'.</b><div class="row-s">Kayıtlarınıza dokunulmadı. Uygulamayı kapatıp yeniden açın ya da tekrar deneyin. ('+esc(e&&e.message||e)+')</div><div class="btn-row"><button class="btn primary" data-reload="1">Tekrar dene</button><button class="btn" data-a="bootempty">Boş başlat</button></div>'+
    (bs.length?'<div class="row-s" style="margin-top:10px">Bu cihazdaki otomatik yedekler:</div>'+bs.slice(0,14).map(f=>'<div class="row-h" style="padding:6px 0"><span>'+bkName(f)+'</span><button class="btn" data-a="bkrestore" data-v="'+esc(f)+'">Geri yükle</button></div>').join(''):'')+'</div>';
  $('#nav').innerHTML='';hideSplash();
}
if(window.SSServisUI)SSServisUI.init({get D(){return D},get IDX(){return IDX},esc,cf2,dtf,fq,pnum,numIn,phI,phImg,itemLabel,partyName,phoneKey,custByPhone,dayBounds,todayStr,openSheet,closeSheet,toast,toastAct,audit,changed,postMoves,undoVoid,
  addPhotos,pickResults,copyText,saveBlob,pdfLetter,pdfSafe,can,canTab,noPerm,render,userName:()=>AUTH.user?AUTH.user.name:'',openTx:m=>{ui.txmode=m;closeSheet();go('tx')}});
SSFiyat.init({get D(){return D},get IDX(){return IDX},esc,fq,cf2,numIn,pnum,todayStr,fmtDate:fmtDateTr,itemLabel,openSheet,toast,audit,changed,can,cari:cariSheet});
SSSube.init({get D(){return D},get IDX(){return IDX},esc,fq,cf0,pnum,itemLabel,openSheet,toast,audit,changed,can,canCost,render,detail:detailSheet,postMoves:m=>postMoves(m,{silent:true}),reset:()=>{if(doc)doc.wh=WH();for(const k in drafts)if(drafts[k])drafts[k].wh=WH()}});
document.addEventListener('change',async e=>{if(e.target.id==='dil-sec'){await flushSave(true);SSDil.sec(e.target.value)}});
SSDil.basla();
document.addEventListener('change',e=>{if(/^tz-/.test(e.target.id)&&can('ayarlar')&&SSTerazi.change(D,e.target.id,e.target)){audit('Terazi barkodu ayarı','','');changed(null);toast('Kaydedildi')}});
SSYazici.init({esc,phI,toast,openSheet,closeSheet,render,model:id=>{const d=D.docs[id];return d&&d.kind==='sale'?SSBelge.receiptModel(D,IDX,d,{fq,date:ts=>dfl.format(ts),money:cfx}):null},shop:()=>({name:D.cfg.company,addr:D.cfg.belgeAdres,tel:D.cfg.belgeTel,note:D.cfg.belgeNot})});
SSCek.init({get D(){return D},esc,cf0,cf2,todayStr,fmtDate:fmtDateTr,partyName,openSheet,toast,audit,changed,can,arm,user:()=>AUTH.user?AUTH.user.name:''});
SSSkt.init({get D(){return D},get IDX(){return IDX},esc,fq,numIn,pnum,todayStr,fmtDate:fmtDateTr,itemLabel,openSheet,toast,toastAct,audit,changed,can,detail:detailSheet});
SSCesit.init({get D(){return D},get IDX(){return IDX},esc,fq,pnum,pill,catSvg,openSheet,toast,toastAct,audit,changed,can,arm,detail:detailSheet,reindex:()=>{IDX=C.buildIndex(D)},postMoves:m=>postMoves(m,{silent:true})});
SSKilit.init({openSheet,closeSheet,audit,persist,render,toast,uid});
SSOtoYedek.init({ready:()=>ready,hub:()=>S.hub.on||S.hub.remote,pack:()=>S.pack(D),todayStr,markBackup,toast,audit,persist,esc,phI,fmtDate:fmtDateTr,renderSet:()=>{if(ui.tab==='set'&&!document.querySelector('#sheetHost > *'))render()}});
SEKU.init({get D(){return D},get IDX(){return IDX},esc,can,noPerm,audit,changed,toast,render,catIcon:c=>catSvg({cat:c,model:''})});
if(window.SSBelge)SSBelge.init({get D(){return D},get IDX(){return IDX},esc,fq,cfx,dfl,addMonths,itemLabel,partyName,openSheet,closeSheet,toast,audit,changed,saveBlob,can,go});
SSKasaUI.init({D:()=>D,ui,can,esc,nf,cf0,cf2,cfx,dtf,dtl,dfl,numIn,pnum,ymLabel,phI,openSheet,closeSheet,changed,persist,render,audit,toast,toastAct,copyText,saveBlob,pdfLetter,exportBar,user:()=>AUTH.user?AUTH.user.name:'',profitByMonth:n=>C.profitByMonth(D,IDX,n,Date.now()),idx:()=>IDX});
SSHatirlatUI.init({get D(){return D},get IDX(){return IDX},get ready(){return ready},C,esc,phI,dtl,can,canTab,noPerm,openSheet,toast,toastAct,copyText,persist,audit,render,oldText:reminderText,
  remote:()=>!!S.hub.remote,user:()=>AUTH.user?AUTH.user.role:'',bkCard:()=>!fsMode()});
SSDuzeltme.init({get D(){return D},get IDX(){return IDX},esc,cf2,cfx,dfl,fq,phI,itemLabel,partyName,openSheet,closeSheet,toast,toastAct,audit,changed,postMoves,can});
(async function init(){
  window.__appStarted=true;
  if(window.SSIcons&&SSIcons.fill)SSIcons.fill();
  // boş ekranlar: metne göre duruma özel illüstrasyon (astro.css: .card.empty[data-ill])
  const ILL=[[/eşleşen|filtreye|aramaya/i,'ara'],[/uyarı yok|üstünde|öneri|satılmayan stok yok/i,'ok'],[/cari/i,'cari'],[/stokta/i,'stok'],[/satış/i,'satis'],[/hareket|kayıt|belge|arşiv/i,'kayit']];
  const tagEmpty=root=>root.querySelectorAll&&root.querySelectorAll('.card.empty:not([data-ill])').forEach(el=>{const t=el.textContent||'';const m=ILL.find(([re])=>re.test(t));el.setAttribute('data-ill',m?m[1]:'bos')});
  new MutationObserver(ms=>{for(const m of ms)m.addedNodes.forEach(n=>{if(n.nodeType===1){if(n.matches&&n.matches('.card.empty:not([data-ill])'))tagEmpty(n.parentNode||document);else tagEmpty(n)}})}).observe(document.body,{childList:true,subtree:true});
  applyTheme();if(window.SSSky)try{SSSky.init()}catch(e){console.error(e)}
  renderHeader();render();
  const t0=Date.now();
  await detectSync();
  if(SYNC.mode==='unpaired'){$('#main').innerHTML=unpairedView();$('#nav').innerHTML='';setTimeout(hideSplash,300);return}
  await authGate();
  SSSifre.oku().catch(logErr);
  let r=null;try{if(S.hub.base)await SSMerkez.first({migr,hide:hideSplash,user:()=>AUTH.user});r=await S.load()}catch(e){
    if(SYNC.mode==='remote'){$('#main').innerHTML='<div class="card warn">'+artStatus('kopuk','Bilgisayara ulaşılamadı')+'<b>Bilgisayara ulaşılamadı.</b><div class="row-s">StokShizu bilgisayarda açık mı ve bu telefon aynı Wi-Fi ağında mı? ('+esc(e.message||e)+')</div><div class="btn-row"><button class="btn primary" data-reload="1">Tekrar dene</button>'+SSMerkez.kes()+'</div></div>';$('#nav').innerHTML='';setTimeout(hideSplash,300);return}
    logErr(e);await bootFail('Verileriniz okunamadı',e);return;
  }
  if(r){
    D=migr(r.raw);
    const notes=D._notes||[];delete D._notes;
    ui.loadInfo=r.src+(r.sources.length>1?' (en yeni '+r.sources.length+' kaynaktan)':'');
    if(notes.length){notes.forEach(n=>audit('Veri taşındı','',n));persist();const rp=notes.find(n=>/^Veri onarımı/.test(n));if(rp)setTimeout(()=>toast(rp+'. Ayrıntı: Ayarlar → Denetim kaydı.',6000),1500)}
  }
  IDX=C.buildIndex(D);ready=true;SEKU.pin();
  // tarayıcıdan kalıcı depolama iste: yer azalınca veriler silinmesin
  try{if(navigator.storage&&navigator.storage.persisted)navigator.storage.persisted().then(p=>p||!navigator.storage.persist?p:navigator.storage.persist()).then(p=>{storePersist=!!p}).catch(()=>{})}catch(e){}
  if(DESK){
    DESK.paths().then(p=>{ui.deskPaths=p}).catch(()=>{});
    // Pencere kapanırken bekleyen kayıt ve Excel tablosu diske yazılsın.
    DESK.onBeforeQuit(async()=>{await flushSave();if(masterDirty)await writeMasterXlsx()});
  }
  draftLoad();
  fetchRates(false);
  startSync();
  render();renderSyncPill();
  setTimeout(hideSplash,Math.max(0,550-(Date.now()-t0)));
})().catch(e=>{ready=false;logErr(e);bootFail('StokShizu başlatılamadı',e)});
window.addEventListener('beforeunload',()=>{flushSave()});
})();

