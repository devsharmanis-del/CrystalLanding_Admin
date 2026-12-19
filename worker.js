// Cloudflare Pages Function. Needs: KV binding "DB" + env var ADMIN_PASS
const J=(d,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{"content-type":"application/json","cache-control":"no-store"}});
const P=(id,title,cat,price,mrp,desc)=>({id,title,cat,price,mrp,desc,url:"",fileName:""});
const SEED=[P("fx","Forex Trading Complete Guide","trading",99,299,"Forex basics se advanced tak"),P("smc","Smart Money Concept (SMC) Mastery","trading",149,399,"Order blocks, liquidity, structure"),P("ict","ICT Concepts Handbook","trading",149,399,"Killzones, FVG, PD arrays"),P("chart","Chart Reading & Price Action","trading",99,299,"Candles, support/resistance, trends"),P("cndl","Candlestick Patterns Cheat Sheet","trading",49,149,"Quick reference"),P("risk","Risk Management & Trading Psychology","trading",79,249,"Capital bachane ke rules"),P("opt","Options Trading Basics (NIFTY/BANKNIFTY)","trading",99,299,"Options ki shuruaat"),P("fxall","Complete Forex Educational Program (Bundle)","trading",299,999,"Sab kuch ek package me"),P("cl","Claude Tutorials: Zero to Pro","ai",99,299,"Claude use karna seekhein"),P("gem","Gemini Mastery Guide","ai",99,299,"Gemini ke practical use"),P("aib","AI Tools for Business & Freelancing","ai",79,249,"AI se kamai ke tareeke"),P("pe","Prompt Engineering Playbook","ai",79,249,"Behtar prompts likhna"),P("mg","Meta Ads Complete Guide","meta",99,299,"Campaign setup se scaling tak"),P("px","Meta Pixel Setup & Debug Kit","meta",49,149,"Pixel Helper se testing checklist"),P("fc","Fake Click & Tracking Checklist","meta",49,149,"Clicks vs joins match karna")];
const pub=p=>({id:p.id,title:p.title,cat:p.cat,price:p.price,mrp:p.mrp,desc:p.desc,ready:!!(p.url||p.fileName)});
async function onRequest({request,env}){
 if(!env.DB)return J({error:"KV binding DB missing"},500);
 const u=new URL(request.url),r=u.pathname.replace(/^\/api\/?/,""),m=request.method;
 const g=async(k,d)=>(await env.DB.get(k,"json"))??d,s=(k,v)=>env.DB.put(k,JSON.stringify(v));
 const cfg=await g("cfg",{upi:"highgetzitsolutions@ibl",name:"Crystal Infinity Solutions",pagePrice:100,news:"Welcome to Crystal Infinity Solutions!",coupons:{WELCOME10:10,LOYAL15:15}});
 let prods=await g("products",SEED);
 const body=m==="POST"?await request.json().catch(()=>({})):{};
 if(r==="config")return J({upi:cfg.upi,name:cfg.name,pagePrice:cfg.pagePrice,news:cfg.news,coupons:cfg.coupons||{},products:prods.map(pub)});
 if(r==="order"&&m==="POST"){
  const utr=String(body.utr||"").trim(),orders=await g("orders",[]);
  if(!/^\d{12}$/.test(utr))return J({error:"UTR 12 digit ka hona chahiye"},400);
  if(orders.some(o=>o.utr===utr))return J({error:"Ye UTR pehle use ho chuka hai"},400);
  let amt,item=body.item;const pct=(cfg.coupons||{})[String(body.coupon||"").toUpperCase()]||0;
  if(body.type==="page")amt=cfg.pagePrice;else{const p=prods.find(x=>x.id===item);if(!p)return J({error:"Product nahi mila"},404);amt=p.price}
  amt=Math.max(1,Math.round(amt*(100-pct)/100));
  const o={id:crypto.randomUUID().slice(0,8),type:body.type==="page"?"page":"product",item,amt,utr,name:String(body.name||"").slice(0,60),phone:String(body.phone||"").slice(0,15),status:"pending",ts:Date.now(),title:body.type==="page"?"Landing Page":prods.find(x=>x.id===item).title};
  let username;
  if(o.type==="page"&&body.bot&&body.bot.token){
   const b=body.bot,tk=String(b.token).trim(),lk=String(b.link||"").trim();
   if(!/^\d{6,12}:[\w-]{30,}$/.test(tk))return J({error:"Bot token ka format galat hai"},400);
   if(!/^https:\/\/(t|telegram)\.me\/\S+/i.test(lk))return J({error:"Bot ke liye channel link (https://t.me/...) zaroori hai"},400);
   const me=await fetch("https://api.telegram.org/bot"+tk+"/getMe").then(x=>x.json()).catch(()=>({}));
   if(!me.ok)return J({error:"Bot token valid nahi hai"},400);
   username=me.result.username;
   await s("bot:"+o.id,{token:tk,username,secret:crypto.randomUUID().replace(/-/g,""),link:lk,msg:String(b.msg||"").slice(0,300),btn:String(b.btn||"Join").slice(0,40),starts:0,hook:false});
  }
  orders.unshift(o);await s("orders",orders.slice(0,500));return J({id:o.id,username});
 }
 if(r==="order"){const o=(await g("orders",[])).find(x=>x.id===u.searchParams.get("id"));if(!o)return J({error:"not found"},404);
  const out={status:o.status};if(o.type==="page"){const bk=await g("bot:"+o.id,null);if(bk){out.bot=bk.username;out.starts=bk.starts||0}}if(o.status==="approved"&&o.type==="product"){const p=prods.find(x=>x.id===o.item);out.dl=p&&p.url?p.url:"/api/file?oid="+o.id}return J(out)}
 if(r==="file"){const o=(await g("orders",[])).find(x=>x.id===u.searchParams.get("oid"));if(!o||o.status!=="approved"||o.type!=="product")return J({error:"locked"},403);
  const p=prods.find(x=>x.id===o.item),b=await env.DB.get("file:"+o.item);if(!p||!b)return J({error:"file nahi hai"},404);
  const bin=Uint8Array.from(atob(b),c=>c.charCodeAt(0));return new Response(bin,{headers:{"content-disposition":'attachment; filename="'+p.fileName.replace(/[^\w.\- ]/g,"_")+'"',"content-type":"application/octet-stream"}})}
if(r.startsWith("hook/")&&m==="POST"){
  const id=r.slice(5),bk=await g("bot:"+id,null);
  if(!bk||request.headers.get("x-telegram-bot-api-secret-token")!==bk.secret)return J({ok:0},403);
  const mm=body.message;
  if(mm&&typeof mm.text==="string"&&mm.text.startsWith("/start")&&mm.chat&&mm.chat.type==="private"){
   bk.starts=(bk.starts||0)+1;await s("bot:"+id,bk);
   await fetch("https://api.telegram.org/bot"+bk.token+"/sendMessage",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chat_id:mm.chat.id,text:bk.msg||"✅ Verified!",reply_markup:{inline_keyboard:[[{text:bk.btn,url:bk.link}]]}})}).catch(()=>0);
  }
  return J({ok:1});
 }
 if(!r.startsWith("admin/"))return J({error:"not found"},404);
 if(!env.ADMIN_PASS||request.headers.get("x-admin")!==env.ADMIN_PASS)return J({error:"unauthorized"},401);
 const a=r.slice(6);
 if(a==="data")return J({cfg,products:prods,orders:await g("orders",[])});
 if(a==="status"){const orders=await g("orders",[]),o=orders.find(x=>x.id===body.id);if(o){o.status=body.status;await s("orders",orders);
  if(o.type==="page"){const bk=await g("bot:"+o.id,null);if(bk){
   if(body.status==="approved"){const rr=await fetch("https://api.telegram.org/bot"+bk.token+"/setWebhook",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({url:u.origin+"/api/hook/"+o.id,secret_token:bk.secret,allowed_updates:["message"]})}).then(x=>x.json()).catch(()=>({}));bk.hook=!!rr.ok;await s("bot:"+o.id,bk);return J({ok:1,hook:bk.hook})}
   if(body.status==="rejected")await env.DB.delete("bot:"+o.id)}}}
  return J({ok:1})}
 if(a==="settings"){await s("cfg",{upi:String(body.upi).trim(),name:String(body.name).trim(),pagePrice:+body.pagePrice||50,news:String(body.news||""),coupons:body.coupons||cfg.coupons||{}});return J({ok:1})}
 if(a==="product"){const i=prods.findIndex(x=>x.id===body.id),p={id:body.id||crypto.randomUUID().slice(0,6),title:body.title,cat:body.cat,price:+body.price,mrp:+body.mrp,desc:body.desc||"",url:body.url||"",fileName:i>-1?prods[i].fileName:""};
  if(i>-1)prods[i]=p;else prods.push(p);await s("products",prods);return J({ok:1})}
 if(a==="delete"){prods=prods.filter(x=>x.id!==body.id);await s("products",prods);await env.DB.delete("file:"+body.id);return J({ok:1})}
 if(a==="upload"){const p=prods.find(x=>x.id===body.id);if(!p)return J({error:"no product"},404);await env.DB.put("file:"+p.id,body.data);p.fileName=body.name;await s("products",prods);return J({ok:1})}
 return J({error:"not found"},404);
}

export default{async fetch(request,env){const u=new URL(request.url);if(u.pathname.startsWith("/api/"))return onRequest({request,env});return env.ASSETS.fetch(request)}};
