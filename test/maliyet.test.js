// rastgele kronolojik + geçmiş tarihli akış; değişmezler: maliyet >=0, seri sayısı = stok, iptal edilen giriş yokmuş gibi maliyet
const C=require('../www/js/core.js');
let seed=1;const R=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff,ri=(a,b)=>a+Math.floor(R()*(b-a+1));
let neg=0,ser=0,mism=0,tot=0,N=3000,rej=0;
for(let n=0;n<N;n++){seed=n+7;const D=C.emptyD(),S=n%2===1,back=n%4>=2;D.items.A={sku:'A',model:'A',unit:'Adet',vat:20,active:true,serial:S};D.prices.A={buy:1000,sell:2400,cur:'TRY'};let now=1.7e12,I=C.buildIndex(D,now),c=0,hit=0,sh=0;
 for(let i=0;i<14;i++){now+=36e5*ri(1,30);const r=R();let l;const ts=back&&R()<.3?now-36e5*ri(1,90):now;
  if(r<.4){const q=ri(1,4);l=[{ty:'in',rs:'Tedarikçiden mal kabul',q,uc:R()<.25?ri(5000,90000):ri(800,1300),sn:S?Array.from({length:q},()=>'s'+(++c)):undefined}]}
  else if(r<.75){const p=C.serialsInStock(I,'A');l=[{ty:'out',rs:'Satış',q:1,up:2400,sn:S?[p[0]||'yok']:undefined}]}
  else{const v=D.moves.filter(m=>!m.rev&&!I.revOf[m.id]&&m.ty==='in');if(!v.length)continue;const x=C.makeStorno(D,I,v[ri(0,v.length-1)].id,{now});if(x.err)continue;l=[x.move]}
  l.forEach(m=>Object.assign(m,{id:m.id||C.uid(),sku:'A',wh:'MRK',ts:m.ts||ts}));if(C.validateMoves(D,I,l,{now})){rej++;continue}l.forEach(m=>C.stampMove(D,I,m));D.moves.push(...l);D.moves.sort((a,b)=>a.ts-b.ts);I=C.buildIndex(D,now);
  const k=I.cost.A;if(k.qty>0&&(k.avg<0))hit=1;if(Math.abs(k.qty-(I.tot.A||0))>1e-6)mism++;if(S&&C.serialsInStock(I,'A').length!==I.tot.A)sh=1}
 neg+=hit;ser+=sh}
console.log({N,runsNegAvg:neg,runsSerialMismatch:ser,costQtyMismatch:mism,rejected:rej});
require('assert').ok(neg===0&&ser===0&&mism===0,'maliyet ya da seri no değişmezi bozuldu');
