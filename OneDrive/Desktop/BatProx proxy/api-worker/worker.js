const AI_BOT='batprox-ai';
const FILTER_SUB=[
  /n+[il]+g{2,}(?:e+r+|a+h*|u+h+)/,
  /f+a+g{2,}o+t+/,
  /b+i+t+c+h+/
];
const FILTER_WHOLE=[
  /^n+[il]+g+a+h*[sz]*$/,
  /^n+[il]+g{2,}[sz]*$/,
  /^f+a+g+[sz]*$/,
  /^f+a+g+o+t+[sz]*$/,
  /^k+[il]+k+e+[sz]*$/,
  /^s+p+[il]+c+[sz]*$/,
  /^c+h+[il]+n+k+[sz]*$/,
  /^w+e+t+b+a+c+k+[sz]*$/,
  /^b+e+a+n+e+r+[sz]*$/,
  /^g+o+o+k+[sz]*$/,
  /^r+a+g+h+e+a+d+[sz]*$/,
  /^t+o+w+e+l+h+e+a+d+[sz]*$/,
  /^t+r+a+n+n+(?:y+|i+e+[sz]+)$/
];
const FILTER_ALLOW=new Set(['snigger','sniggers','sniggered','sniggering','niggard','niggards','niggardly','niggardliness']);
const FILTER_HOMO={'\u0430':'a','\u0435':'e','\u043e':'o','\u0440':'p','\u0441':'c','\u0443':'y','\u0445':'x','\u0456':'i','\u0457':'i','\u0458':'j','\u0455':'s','\u0501':'d','\u0261':'g','\u0131':'i','\u04cf':'l','\u03b1':'a','\u03b5':'e','\u03b9':'i','\u03bf':'o','\u03c1':'p','\u03c4':'t','\u03ba':'k','\u03bd':'v'};
const FILTER_JOIN=FILTER_SUB.slice(0,2);
const FILTER_ALLOW_I=new Set([...FILTER_ALLOW].map(w=>w.replace(/l/g,'i')));
function allowed(w){ return FILTER_ALLOW.has(w)||FILTER_ALLOW_I.has(w); }
function tokenHit(w){ return !!w && !allowed(w) && (FILTER_SUB.some(r=>r.test(w)) || FILTER_WHOLE.some(r=>r.test(w))); }
function joinHit(w){ return !!w && !allowed(w) && FILTER_JOIN.some(r=>r.test(w)); }
function scanVariant(low){
  const words=low.split(/\s+/).map(w=>w.replace(/[^a-z]/g,'')).filter(Boolean);
  for(let i=0;i<words.length;i++){
    if(allowed(words[i])) continue;
    if(tokenHit(words[i])) return true;
    let joined=words[i];
    let spelled=words[i].length===1;
    for(let k=i+1;k<Math.min(words.length,i+8);k++){
      if(words[k].length>4||allowed(words[k])) break;
      joined+=words[k];
      spelled=spelled&&words[k].length===1;
      if(joined.length>20) break;
      if(joinHit(joined)) return true;
      if(spelled&&FILTER_WHOLE.some(r=>r.test(joined))) return true;
    }
  }
  const letters=words.filter(w=>!allowed(w)).join('');
  return letters.length<=24 && joinHit(letters);
}
function normChat(text){
  return String(text||'').normalize('NFKD').replace(/[\u0300-\u036f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u3164\ufe00-\ufe0f\ufeff\uffa0]/g,'').toLowerCase().replace(/[\u0250-\u02af\u0370-\u03ff\u0400-\u052f]/g,c=>FILTER_HOMO[c]||c);
}
function isFilteredText(text){
  const base=normChat(text);
  if(scanVariant(base)) return true;
  const leet=base.replace(/[1!|\u00a1]/g,'i').replace(/3/g,'e').replace(/[@4]/g,'a').replace(/0/g,'o').replace(/[5$]/g,'s').replace(/7/g,'t').replace(/[69]/g,'g').replace(/8/g,'b');
  if(leet!==base && scanVariant(leet)) return true;
  const ell=leet.replace(/l/g,'i');
  return ell!==leet && scanVariant(ell);
}

const CHAT_OWNER='realalex';
const MUTED_MSG='You cannot speak you have been muted from an admin.';
const MUTE_DEFAULT_MS=300000;
function parseMuteTime(v){
  const m=/^(\d+(?:\.\d+)?)(s|secs?|seconds?|m|mins?|minutes?|h|hrs?|hours?|d|days?|w|wks?|weeks?)?$/i.exec(String(v||''));
  if(!m) return 0;
  const n=parseFloat(m[1]);
  const u=(m[2]||'m').toLowerCase();
  const mult=u[0]==='s'?1000:u[0]==='h'?3600000:u[0]==='d'?86400000:u[0]==='w'?604800000:60000;
  return Math.min(Math.round(n*mult), 365*86400000);
}
async function chatMuteOf(chatGet, chatPut, name){
  const k=String(name||'').toLowerCase();
  if(!k) return null;
  const mutes=await chatGet('chat_mutes',{});
  const m=mutes&&mutes[k];
  if(!m) return null;
  if(!(Number(m.until)>Date.now())){ delete mutes[k]; await chatPut('chat_mutes',mutes); return null; }
  return m;
}
async function runChatCommand(o){
  const {t, rm, h, kv, chatGet, chatPut}=o;
  const parts=t.slice(1).trim().split(/\s+/).filter(Boolean);
  const cmd=(parts.shift()||'').toLowerCase();
  const done=(extra)=>new Response(JSON.stringify(Object.assign({success:true, command:true}, extra||{})),{headers:h});
  const fail=(msg)=>new Response(JSON.stringify({success:false, command:true, error:msg}),{status:400, headers:h});
  const say=async(text)=>{
    const after=await chatGet('chat_messages',[]);
    const nid=after.length?Math.max(...after.map(m=>m.id||0))+1:1;
    after.push({id:nid, room:rm, user:AI_BOT, display:AI_BOT, text, ts:Date.now()});
    await chatPut('chat_messages',trimRooms(after));
  };
  const findUser=async(raw)=>{
    const want=String(raw||'').replace(/^@+/,'').trim().toLowerCase();
    if(!want) return '';
    try{
      const rawU=kv?await kv.get('users'):null;
      const arr=rawU?JSON.parse(rawU):[];
      const f=arr.find(x=>x&&String(x.username).toLowerCase()===want);
      if(f) return String(f.username);
    }catch{}
    const names=await chatGet('chat_names',{});
    return Object.keys(names||{}).find(u=>u.toLowerCase()===want||String(names[u]||'').toLowerCase()===want)||'';
  };
  if(cmd==='mute'){
    if(!parts.length) return fail('Use it like this: /mute @user 10m reason');
    const name=await findUser(parts.shift());
    if(!name) return fail('I could not find that user.');
    const low=name.toLowerCase();
    if(low===CHAT_OWNER||low==='admin'||low===AI_BOT) return fail('That account cannot be muted.');
    let ms=parseMuteTime(parts[0]);
    const timed=ms>0;
    if(timed) parts.shift(); else ms=MUTE_DEFAULT_MS;
    const reason=parts.join(' ').trim().slice(0,200);
    if(reason&&isFilteredText(reason)) return fail('That reason has a filtered word in it.');
    const until=Date.now()+ms;
    const mutes=await chatGet('chat_mutes',{});
    mutes[low]={user:name, until, reason, by:CHAT_OWNER, at:Date.now()};
    await chatPut('chat_mutes',mutes);
    await say(reason?'@'+name+' has been muted for '+reason:(timed?'@'+name+' has been muted.':'@'+name+' has been timed for 5mins.'));
    return done({muted:name, until});
  }
  if(cmd==='unmute'){
    if(!parts.length) return fail('Use it like this: /unmute @user');
    const name=await findUser(parts.shift());
    if(!name) return fail('I could not find that user.');
    const low=name.toLowerCase();
    const mutes=await chatGet('chat_mutes',{});
    if(!mutes[low]||!(Number(mutes[low].until)>Date.now())){
      if(mutes[low]){ delete mutes[low]; await chatPut('chat_mutes',mutes); }
      return fail('@'+name+' is not muted.');
    }
    delete mutes[low];
    await chatPut('chat_mutes',mutes);
    await say('@'+name+' has been unmuted.');
    return done({unmuted:name});
  }
  if(cmd==='clear'){
    const n=parseInt(parts[0]||'',10);
    if(!(n>=1)) return fail('Use it like this: /clear 10');
    const count=Math.min(n,500);
    const all=await chatGet('chat_messages',[]);
    const drop=new Set();
    for(let i=all.length-1;i>=0&&drop.size<count;i--) if(all[i]&&all[i].room===rm) drop.add(i);
    await chatPut('chat_messages',all.filter((_,i)=>!drop.has(i)));
    return done({cleared:drop.size});
  }
  return fail('Unknown command. Use /mute, /unmute or /clear.');
}

const VALID_CODES = new Set(['BATPROX-2026','WELCOME-BAT','NIGHT-PROX','FOX-CORE','batprox-admin$$']);
function b64url(s){ return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }
function sign(payload, secret){
  const h=b64url(JSON.stringify({alg:'HS256',typ:'JWT'}));
  const p=b64url(JSON.stringify(payload));
  const data=h+'.'+p;
  return data+'.'+b64url(secret.slice(0,16)+data.slice(-8));
}
let SITE_DOMAINS=['stealthybat.org','stealthlybat.it.com'];

function domainOk(host){
  const hh=String(host||'').toLowerCase();
  if(hh.endsWith('.workers.dev')||hh.endsWith('.pages.dev')) return true;
  return SITE_DOMAINS.some(d=>hh===d||hh.endsWith('.'+d));
}

async function loadDomains(kv){
  try{
    const raw=kv?await kv.get('site_domains'):null;
    const arr=raw?JSON.parse(raw):null;
    if(Array.isArray(arr)&&arr.length) SITE_DOMAINS=arr.map(x=>String(x).toLowerCase()).filter(Boolean).slice(0,40);
  }catch{}
}

function cors(h, origin){
  let allow='https://'+(SITE_DOMAINS[0]||'stealthybat.org');
  try{
    const o=String(origin||'');
    if(!o || o==='null'){
      h.set('Access-Control-Allow-Origin','*');
      h.set('Access-Control-Allow-Methods','GET, POST, PUT, DELETE, OPTIONS');
      h.set('Access-Control-Allow-Headers','*');
      return h;
    }
    if(o.indexOf('blob:')===0) allow=o;
    else {
      const host=new URL(o).hostname;
      if(domainOk(host)) allow=o;
    }
  }catch{}
  h.set('Access-Control-Allow-Origin', allow);
  h.set('Access-Control-Allow-Credentials','true');
  h.set('Access-Control-Allow-Methods','GET, POST, PUT, DELETE, OPTIONS');
  h.set('Access-Control-Allow-Headers','*');
  return h;
}
function xmlText(s){ return String(s||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&apos;/g,"'"); }
function escHtml(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
async function collectSearch(q){
  const items=[];
  const seen=new Set();
  const add=(title,link,desc)=>{
    if(!link||!title) return;
    let href=String(link).trim();
    try{ href=new URL(href).href; }catch{ return; }
    if(!/^https?:/i.test(href)) return;
    if(seen.has(href)) return;
    seen.add(href);
    items.push({title:xmlText(title).replace(/<[^>]+>/g,'').trim(), link:href, desc:xmlText(desc).replace(/<[^>]+>/g,'').trim()});
  };
  try{
    const r=await fetch('https://www.bing.com/search?q='+encodeURIComponent(q)+'&format=rss',{headers:{'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36','Accept':'application/rss+xml, application/xml, text/xml, */*'}});
    const t=await r.text();
    const re=/<item>([\s\S]*?)<\/item>/gi;
    let m;
    while((m=re.exec(t))){
      const block=m[1];
      add((block.match(/<title>([\s\S]*?)<\/title>/i)||[])[1]||'', (block.match(/<link>([\s\S]*?)<\/link>/i)||[])[1]||'', (block.match(/<description>([\s\S]*?)<\/description>/i)||[])[1]||'');
    }
  }catch{}
  if(items.length<3){
    try{
      const r=await fetch('https://www.bing.com/search?q='+encodeURIComponent(q),{headers:{'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36','Accept':'text/html'}});
      const t=await r.text();
      const re=/<li class="b_algo"[\s\S]*?<h2[^>]*>\s*<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
      let m;
      while((m=re.exec(t))) add(m[2], m[1], '');
    }catch{}
  }
  return items.slice(0,12);
}
function searchPage(engine, q, items){
  const names={batnight:'BatNight Engine',scry:'Scry engine',scremjet:'Scremjet',google:'Google',ddg:'DuckDuckGo',ask:'Ask',yahoo:'Yahoo',bing:'Bing'};
  const name=names[engine]||'BatNight Engine';
  const accent=engine==='scry'?'#22d3ee':engine==='scremjet'?'#fb923c':engine==='google'?'#60a5fa':'#c084fc';
  const rows=items.map(it=>{
    return '<a class="hit" href="#" data-go="'+escHtml(it.link)+'"><div class="t">'+escHtml(it.title||it.link)+'</div><div class="u">'+escHtml(it.link)+'</div>'+(it.desc?'<div class="d">'+escHtml(it.desc)+'</div>':'')+'</a>';
  }).join('');
  const empty=(!q)?'<p class="empty">Type a search.</p>':(items.length?'':'<p class="empty">No results. Try another query.</p>');
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escHtml(name)+'</title><style>html,body{margin:0;background:#07070b;color:#f5f5f5;font-family:system-ui,sans-serif}body{padding:20px 18px 40px}.bar{display:flex;gap:10px;align-items:center;margin:0 auto 22px;max-width:860px}h1{font-size:18px;margin:0 8px 0 0;color:'+accent+';white-space:nowrap}form{flex:1;display:flex;gap:8px}input{flex:1;border:1px solid #ffffff22;background:#12121a;color:#fff;border-radius:999px;padding:10px 16px;font-size:14px;outline:none}button{border:0;background:'+accent+';color:#0b0b10;border-radius:999px;padding:10px 16px;font-weight:700;cursor:pointer}.list{max-width:860px;margin:0 auto;display:flex;flex-direction:column;gap:10px}.hit{display:block;text-decoration:none;color:inherit;background:#0f0f16;border:1px solid #ffffff12;border-radius:16px;padding:14px 16px}.hit:hover{border-color:'+accent+'66}.t{font-size:16px;font-weight:650;color:#fff}.u{font-size:12px;color:'+accent+';margin:4px 0;word-break:break-all}.d{font-size:13px;color:#c4c4d4;line-height:1.45}.empty{max-width:860px;margin:24px auto;color:#9ca3af;text-align:center}</style></head><body><div class="bar"><h1>'+escHtml(name)+'</h1><form method="GET" action="/api/search"><input type="hidden" name="engine" value="'+escHtml(engine)+'"><input name="q" value="'+escHtml(q)+'" autofocus><button type="submit">Search</button></form></div><div class="list">'+rows+empty+'</div><script>(function(){document.addEventListener("click",function(e){var t=e.target;var a=t&&t.closest?t.closest("a.hit"):null;if(!a)return;e.preventDefault();e.stopPropagation();var u=a.getAttribute("data-go")||"";if(!u)return;try{parent.postMessage({type:"batprox-nav",url:u},"*");}catch(x){}});})();<\/script></body></html>';
}
function b64urlBytes(buf){ const b=new Uint8Array(buf); let s=''; for(let i=0;i<b.length;i++) s+=String.fromCharCode(b[i]); return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }
async function hmacKey(secret){ return crypto.subtle.importKey('raw', new TextEncoder().encode(secret), {name:'HMAC',hash:'SHA-256'}, false, ['sign','verify']); }
async function hmacSign(payload, secret){
  const h=b64url(JSON.stringify({alg:'HS256',typ:'JWT'}));
  const p=b64url(JSON.stringify(payload));
  const data=h+'.'+p;
  const sig=await crypto.subtle.sign('HMAC', await hmacKey(secret), new TextEncoder().encode(data));
  return data+'.'+b64urlBytes(sig);
}
async function hmacVerify(token, secret){
  try{
    const parts=token.split('.');
    if(parts.length!==3) return null;
    const ok=await crypto.subtle.verify('HMAC', await hmacKey(secret), Uint8Array.from(atob(parts[2].replace(/-/g,'+').replace(/_/g,'/')), c=>c.charCodeAt(0)), new TextEncoder().encode(parts[0]+'.'+parts[1]));
    if(!ok) return null;
    return JSON.parse(atob(parts[1].replace(/-/g,'+').replace(/_/g,'/')));
  }catch{ return null; }
}
async function tokenPayload(request, env){
  const token=(request.headers.get('Authorization')||'').split(' ')[1]||'';
  if(!token) return null;
  const secret=env.JWT_SECRET||'stealthybat-fallback-secret';
  let p=await hmacVerify(token, secret);
  if(!p){
    try{
      const legacy=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
      if(sign({id:legacy.id||1, username:legacy.username, isAdmin:!!legacy.isAdmin}, secret)===token) p=legacy;
    }catch{}
  }
  if(!p||!p.username) return null;
  if(p.exp&&p.exp<Math.floor(Date.now()/1000)) return null;
  return p;
}
const RL_MAP=new Map();
function rl(key, limit, winMs){
  const now=Date.now();
  let arr=RL_MAP.get(key)||[];
  arr=arr.filter(t=>now-t<winMs);
  if(arr.length>=limit) return false;
  arr.push(now);
  if(RL_MAP.size>2000) RL_MAP.clear();
  RL_MAP.set(key, arr);
  return true;
}
const CHAT_MAX=4000;

const CHAT_BUDGET=6000000;

const INFERFORGE_BASE='https://inferforge.org';
const INFERFORGE_MODEL='batprox-ai';
const MODEL_V2='batprox-ai-2.0';
const MODEL_AGENTIC='batprox-agentic';
const AGENTIC_KEY='sk-embed-37e5b0162af94bf598fa15cc';
const MODEL_CODEX='inferforge-codex';
const CODEX_KEY='sk-embed-0fff677b1baf4be1a474f023';
const MODEL_PRYSMIS='prysmis-ai-beta';
const PRYSMIS_KEY='sk-embed-0e2e7d2541c24da39bccf225';
const V2_KEY='sk-embed-c0c12685c7a04bdb9b328d6f';
const TOKEN_LIMIT=120000;
function approxTokens(t){ return Math.ceil(String(t||'').length/4); }
function usageKey(u){ return 'ai_usage_'+String(u||'anonymous').toLowerCase(); }
async function getUsage(kv,u){
  try{
    const raw=kv?await kv.get(usageKey(u)):null;
    const j=raw?JSON.parse(raw):null;
    if(!j||!j.since||Date.now()-j.since>86400000) return {used:0, since:Date.now()};
    return {used:Number(j.used)||0, since:Number(j.since)||Date.now()};
  }catch{ return {used:0, since:Date.now()}; }
}
async function addUsage(kv,u,n){
  try{
    const cur=await getUsage(kv,u);
    cur.used=Math.max(0,cur.used+Math.max(0,Number(n)||0));
    if(kv) await kv.put(usageKey(u), JSON.stringify(cur));
    return cur;
  }catch{ return {used:0, since:Date.now()}; }
}
async function isStaffUser(kv,u){
  const name=String(u||'').toLowerCase();
  if(!name||name==='anonymous') return false;
  if(name==='realalex'||name==='admin') return true;
  try{
    const raw=kv?await kv.get('users'):null;
    const arr=raw?JSON.parse(raw):[];
    const f=arr.find(x=>x&&String(x.username).toLowerCase()===name);
    return !!(f&&(f.admin===true||(f.rank&&f.rank!=='user')));
  }catch{ return false; }
}

function dataUrlToBytes(u){
  try{
    const b64=String(u).split(',')[1]||'';
    const bin=atob(b64);
    const out=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++) out[i]=bin.charCodeAt(i);
    return [...out];
  }catch{ return null; }
}
async function askVision(env, messages){
  if(!env||!env.AI) return '';
  let prompt='Describe this image.';
  let img=null;
  try{
    for(let i=messages.length-1;i>=0;i--){
      const c=messages[i]&&messages[i].content;
      if(Array.isArray(c)){
        for(const part of c){
          if(part&&part.type==='text'&&part.text) prompt=String(part.text);
          if(part&&part.type==='image_url'&&part.image_url&&part.image_url.url&&!img) img=dataUrlToBytes(part.image_url.url);
        }
        if(img) break;
      }
    }
  }catch{}
  if(!img) return '';
  const models=['@cf/meta/llama-3.2-11b-vision-instruct','@cf/llava-hf/llava-1.5-7b-hf'];
  for(const m of models){
    try{
      const r=await env.AI.run(m, m.includes('llava')?{image:img, prompt, max_tokens:768}:{messages:[{role:'user', content:prompt}], image:img, max_tokens:768});
      const out=String((r&&(r.description||r.response||r.result))||'').trim();
      if(out) return out;
    }catch{}
  }
  return '';
}
function stripCodeComments(text){
  const src=String(text||'');
  if(!src.includes('```')) return src;
  const lines=src.split('\n');
  const out=[];
  let inCode=false;
  let inBlock=false;
  for(const line of lines){
    const t=line.trim();
    if(t.startsWith('```')){ inCode=!inCode; inBlock=false; out.push(line); continue; }
    if(!inCode){ out.push(line); continue; }
    if(inBlock){ if(t.includes('*/')) inBlock=false; continue; }
    if(t.startsWith('/*')){ if(!t.includes('*/')) inBlock=true; continue; }
    if(t.startsWith('//')) continue;
    if(t.startsWith('{/*')) continue;
    if(t.startsWith('#') && !t.startsWith('#!') && !t.startsWith('#include')) continue;
    out.push(line);
  }
  let joined=out.join('\n');
  joined=joined.replace(/\n{3,}/g,'\n\n');
  return joined;
}
function aiText(c){
  if(c===null||c===undefined) return '';
  if(typeof c==='string') return c;
  if(Array.isArray(c)) return c.map(x=>typeof x==='string'?x:(x&&typeof x.text==='string'?x.text:'')).join('');
  try{ return JSON.stringify(c); }catch{ return ''; }
}
async function askBatprox(kv, env, messages, want){
  let hasImages=false;
  try{ for(const m of (messages||[])) if(m&&typeof m.content!=='string'&&Array.isArray(m.content)) { for(const c of m.content) if(c&&c.type==='image_url') hasImages=true; } }catch{}
  let rec=null;
  try{ const raw=kv?await kv.get('ai_origin'):null; rec=raw?JSON.parse(raw):null; }catch{}
  if(rec&&rec.origin&&Date.now()-(rec.ts||0)<180000){
    try{
      const ctl=new AbortController();
      const tmr=setTimeout(()=>ctl.abort(), 30000);
      const modelToUse=hasImages ? (rec.model&&String(rec.model).includes('vision')?rec.model:'qwen2.5vl:7b') : (rec.model||INFERFORGE_MODEL);
      const r=await fetch(rec.origin+'/api/chat',{method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({model:modelToUse, messages, stream:false, keep_alive:-1}), signal:ctl.signal});
      clearTimeout(tmr);
      if(r.ok){
        const d=await r.json().catch(()=>null);
        const out=aiText(d?.message?.content);
        if(out) return {text:out, backend:'local'};
      }
    }catch{}
  }
  if(hasImages){
    const seen=await askVision(env, messages);
    if(seen) return {text:seen, backend:'vision'};
  }
  const key=String(env.INFERFORGE_KEY||'');
  if(!key&&String(want||'')!==MODEL_V2&&String(want||'')!==MODEL_AGENTIC&&String(want||'')!==MODEL_CODEX&&String(want||'')!==MODEL_PRYSMIS) return {text:'', backend:'none'};
  const v2=String(want||'')===MODEL_V2;
  const agentic=String(want||'')===MODEL_AGENTIC;
  const codex=String(want||'')===MODEL_CODEX;
  const prysmis=String(want||'')===MODEL_PRYSMIS;
  const visionModels=hasImages?['inferforge-beta-vision','qwen2.5vl:7b',INFERFORGE_MODEL]:(prysmis?[MODEL_PRYSMIS,MODEL_V2,INFERFORGE_MODEL]:(codex?[MODEL_CODEX,MODEL_AGENTIC,INFERFORGE_MODEL]:(agentic?[MODEL_AGENTIC,MODEL_V2,INFERFORGE_MODEL]:(v2?[MODEL_V2,INFERFORGE_MODEL]:[INFERFORGE_MODEL]))));
  for(const mdl of visionModels){
    for(let a=0;a<1;a++){
      try{
        const ctl=new AbortController();
        const tmr=setTimeout(()=>ctl.abort(), 45000);
        const useKey=mdl===MODEL_PRYSMIS?PRYSMIS_KEY:(mdl===MODEL_CODEX?CODEX_KEY:(mdl===MODEL_AGENTIC?AGENTIC_KEY:(mdl===MODEL_V2?V2_KEY:key)));
        const r=await fetch(INFERFORGE_BASE+'/v1/chat/completions',{method:'POST', headers:{'Content-Type':'application/json','Authorization':'Bearer '+useKey,'Origin':'https://stealthybat.org'}, body:JSON.stringify({model:mdl, messages, stream:false}), signal:ctl.signal});
        clearTimeout(tmr);
        if(!r.ok) continue;
        const d=await r.json().catch(()=>null);
        const out=aiText(d?.choices?.[0]?.message?.content);
        if(out) return {text:out, backend:'inferforge'};
      }catch{}
    }
  }
  return {text:'', backend:'none'};
}

async function logAi(kv, entry){
  if(!kv) return;
  try{
    const raw=await kv.get('ai_logs');
    const arr=raw?JSON.parse(raw):[];
    arr.push(entry);
    const keep=arr.slice(-4000);
    let load=keep.reduce((n,x)=>n+((x&&x.prompt?x.prompt.length:0)+(x&&x.response?x.response.length:0)+120),0);
    while(keep.length>1 && load>4000000){ const g=keep.shift(); load-=((g.prompt||'').length+(g.response||'').length+120); }
    await kv.put('ai_logs', JSON.stringify(keep));
  }catch{}
}

function nlj(a){ return '\n'+a.join('\n'); }

function trimRooms(all){
  const perRoom={};
  const keep=[];
  let load=0;
  for(let i=all.length-1;i>=0;i--){
    const m=all[i];
    const r=m&&m.room?m.room:'community';
    perRoom[r]=(perRoom[r]||0)+1;
    if(perRoom[r]>400) continue;
    load+=(m&&m.text?m.text.length:0)+220;
    if(load>CHAT_BUDGET) break;
    keep.push(m);
  }
  keep.reverse();
  return keep.slice(-6000);
}
function codeJobId(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,8); }
async function loadCodeJobs(kv){
  try{
    const raw=kv?await kv.get('code_jobs'):null;
    const arr=raw?JSON.parse(raw):[];
    return Array.isArray(arr)?arr:[];
  }catch{ return []; }
}
async function saveCodeJobs(kv, jobs){
  try{ if(kv) await kv.put('code_jobs', JSON.stringify(jobs.slice(-40))); }catch{}
}
function expireCodeJobs(jobs){
  const now=Date.now();
  let changed=false;
  for(const j of jobs){
    if((j.status==='running'||j.status==='pending') && now-(j.startedAt||j.ts||now)>900000){
      j.status='error';
      j.reply=j.target==='ai'?'batprox-ai timed out on this request. Send it again.':'The local agent never picked this request up.';
      j.doneAt=now;
      changed=true;
    }
  }
  return changed;
}
async function bridgeState(kv){
  try{
    const raw=kv?await kv.get('code_bridge'):null;
    const b=raw?JSON.parse(raw):null;
    if(!b||!b.ts||b.down) return {live:false, host:'', seen:b&&b.ts?b.ts:0};
    return {live:Date.now()-b.ts<30000, host:String(b.host||''), seen:b.ts};
  }catch{ return {live:false, host:'', seen:0}; }
}
function blockedHost(host){
  const h=String(host||'').toLowerCase().replace(/\.$/,'');
  if(!h) return true;
  if(h==='localhost'||h==='::1'||h==='[::1]'||h==='0.0.0.0') return true;
  if(domainOk(h)) return true;
  if(/^127\./.test(h)||/^10\./.test(h)||/^192\.168\./.test(h)||/^169\.254\./.test(h)) return true;
  const m=h.match(/^172\.(1[6-9]|2[0-9]|3[01])\./);
  if(m) return true;
  if(/^[0-9a-f:]+$/.test(h)&&(h.startsWith('fe80')||h.startsWith('fc')||h.startsWith('fd'))) return true;
  return false;
}
 export default {
  async fetch(request, env, ctx){
   const url=new URL(request.url);
   const rawKv=env.batprox_data;
   const kv=rawKv?{
     get: async (k)=>{
       try{
         if(env.batprox){
           try{ const r=await env.batprox.prepare('SELECT v FROM kvstore WHERE k=?').bind(k).first(); if(r&&r.v!==undefined&&r.v!==null) return r.v; }catch{}
         }
       }catch{}
       try{ return await rawKv.get(k); }catch{ return null; }
     },
     put: async (k,v)=>{
       const s=typeof v==='string'?v:JSON.stringify(v);
       if(env.batprox){
         try{ await env.batprox.prepare('INSERT INTO kvstore (k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(k,s).run(); return; }catch{}
       }
       await rawKv.put(k,s);
     }
   }:rawKv;
   const chatGet=async (k, fb)=>{ try{ const r=kv?await kv.get(k):null; return r?JSON.parse(r):fb; }catch{ return fb; } };
   const chatPut=async (k, v)=>{ if(kv) await kv.put(k, JSON.stringify(v)); };
   await loadDomains(kv);
   const getIP=()=>request.headers.get('cf-connecting-ip')||request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()||request.headers.get('x-real-ip')||'unknown';
   if(request.method==='OPTIONS'){
    return new Response(null,{status:204, headers:cors(new Headers(), request.headers.get('Origin'))});
  }
  if(url.pathname==='/' ){
    return new Response(JSON.stringify({message:'StealthyBat backend — not hello world', docs:'https://stealthybat.org/api-status/docs', health:'/health'}),{headers:{'Content-Type':'application/json',...Object.fromEntries(cors(new Headers(), request.headers.get('Origin')))}});
  }
  if(url.pathname==='/health'){
    return new Response(JSON.stringify({status:'StealthyBat API online — backend is handling accounts & proxy', domain:'api.stealthybat.org', timestamp:new Date().toISOString()}),{headers:{'Content-Type':'application/json',...Object.fromEntries(cors(new Headers(), request.headers.get('Origin')))}});
  }
  if(url.pathname==='/api/search' && (request.method==='GET'||request.method==='HEAD')){
    const q=String(url.searchParams.get('q')||'').trim();
    const engine=String(url.searchParams.get('engine')||'batnight').toLowerCase();
    const items=q?await collectSearch(q):[];
    const html=searchPage(engine,q,items);
    const h=cors(new Headers(), request.headers.get('Origin'));
    h.set('Content-Type','text/html; charset=utf-8');
    h.set('Cache-Control','no-store');
    h.delete('X-Frame-Options');
    return new Response(html,{status:200, headers:h});
  }
  if(url.pathname==='/api/auth/login' && request.method==='POST'){
    const jh=()=>{ const hb=cors(new Headers(), request.headers.get('Origin')); hb.set('Content-Type','application/json'); return hb; };
    try{
      const body=await request.json();
      const username=body.username, inviteCode=body.inviteCode;
      if(!username||!inviteCode) return new Response(JSON.stringify({success:false, error:'Username and invite code are required'}),{status:200, headers:jh()});
      const cu=String(username).trim(), cc=String(inviteCode).trim();
      if(cu.length<3||cu.length>20) return new Response(JSON.stringify({success:false, error:'Username must be between 3 and 20 characters'}),{status:200, headers:jh()});
      try{
        const rawU=kv?await kv.get('users'):null;
        const users=rawU?JSON.parse(rawU||'[]'):[];
        const found=users.find(x=>x.username===cu);
        if(found){
          if(found.invite_code!==cc) return new Response(JSON.stringify({success:false, error:'Invite code does not match this account'}),{status:200, headers:jh()});
        } else {
          if(!VALID_CODES.has(cc)) return new Response(JSON.stringify({success:false, error:'Invalid invite code'}),{status:200, headers:jh()});
        }
      }catch{}
      const isAdmin= cc==='FOX-CORE'||cc==='batprox-admin$$'||cu==='realalex'||cu==='admin';
      try{
        const raw=kv?await kv.get('users'):null;
        let arr=raw?JSON.parse(raw||'[]'):[];
        let u=arr.find(x=>x.username===cu);
        if(u){ u.lastIp=getIP(); u.lastLogin=new Date().toISOString(); if(kv) await kv.put('users', JSON.stringify(arr));}
      }catch{}
      const blRaw=kv?await kv.get('blacklist_users'):null;
      const blUsers=blRaw?JSON.parse(blRaw):[];
      const blIpsRaw=kv?await kv.get('blacklist_ips'):null;
      const blIps=blIpsRaw?JSON.parse(blIpsRaw):[];
      const ip=getIP();
      const now2=Date.now();
      const blFiltered=blIps.filter(x=> typeof x==='string' ? true : (!x.expiresAt || new Date(x.expiresAt).getTime()>now2));
      const ipBanned=blFiltered.some(x=> typeof x==='string' ? false : (x.ip===ip && x.username===cu));
      if(blUsers.includes(cu) || ipBanned){
        const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json');
        return new Response(JSON.stringify({success:false, error:'You are banned from using this site.', banned:true}),{status:200, headers:h});
      }
      const secret=env.JWT_SECRET||'stealthybat-fallback-secret';
      let isAdminUser=isAdmin;
      try{ const rawA=kv?await kv.get('users'):null; const arrA=rawA?JSON.parse(rawA||'[]'):[]; const fa=arrA.find(x=>x.username===cu); if(fa&&fa.admin===true) isAdminUser=true; }catch{}
      const ttl=body.remember===true?60*60*24*30:86400;
      const token=await hmacSign({id:1,username:cu,isAdmin:isAdminUser,exp:Math.floor(Date.now()/1000)+ttl},secret);
      const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json');
      return new Response(JSON.stringify({success:true, token, user:{id:1, username:cu}}),{headers:h});
    }catch(e){ return new Response(JSON.stringify({success:false, error:'Login failed: '+(e.message||'unknown')}),{status:200, headers:jh()});}
  }
  if(url.pathname==='/api/auth/recover' && request.method==='POST'){
    const jh=()=>{ const hb=cors(new Headers(), request.headers.get('Origin')); hb.set('Content-Type','application/json'); return hb; };
    try{
      const {username,answer}=await request.json();
      const cu=String(username||'').trim();
      if(String(answer||'').trim().toLowerCase()!=='micahg') return new Response(JSON.stringify({success:false, error:'Wrong answer'}),{status:200, headers:jh()});
      const raw=kv?await kv.get('users'):null;
      const arr=raw?JSON.parse(raw||'[]'):[];
      const u=arr.find(x=>x.username===cu);
      if(!u) return new Response(JSON.stringify({success:false, error:'No account found for that username'}),{status:200, headers:jh()});
      u.lastIp=getIP(); u.lastLogin=new Date().toISOString();
      if(kv) await kv.put('users', JSON.stringify(arr));
      const secret=env.JWT_SECRET||'stealthybat-fallback-secret';
      const isAdminUser=u.admin===true||cu==='realalex'||cu==='admin';
      const token=await hmacSign({id:u.id||1,username:cu,isAdmin:isAdminUser,exp:Math.floor(Date.now()/1000)+86400},secret);
      return new Response(JSON.stringify({success:true, token, user:{id:u.id||1, username:cu}}),{headers:jh()});
    }catch{ return new Response(JSON.stringify({success:false, error:'Recovery failed'}),{status:200, headers:jh()});}
  }
  if(url.pathname==='/api/auth/me'){
    const auth=request.headers.get('Authorization')||'';
    const token=auth.split(' ')[1]||'';
    if(!token) return new Response(JSON.stringify({error:'Access token required'}),{status:401});
    try{
      const secret=env.JWT_SECRET||'stealthybat-fallback-secret';
      let payload=await hmacVerify(token, secret);
      if(!payload){
        try{
          const legacy=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
          const expect=sign({id:legacy.id||1, username:legacy.username, isAdmin:!!legacy.isAdmin}, secret);
          if(expect===token) payload=legacy;
        }catch{}
      }
      if(!payload) return new Response(JSON.stringify({error:'Invalid token'}),{status:403});
      if(payload.exp && payload.exp < Math.floor(Date.now()/1000)) return new Response(JSON.stringify({error:'Token expired'}),{status:403});
      let rank='user';
      try{ const rawU=kv?await kv.get('users'):null; const arr=rawU?JSON.parse(rawU||'[]'):[]; const f=arr.find(x=>x.username===payload.username); if(f&&f.rank) rank=f.rank; }catch{}
      const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json');
      return new Response(JSON.stringify({user:{id:payload.id||1, username:payload.username||'user'}, isAdmin:!!payload.isAdmin, rank, isMod:(rank&&rank!=='user')||!!payload.isAdmin}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid token'}),{status:403});}
  }
  if(url.pathname==='/api/account/share' || url.pathname==='/api/account/shares' || url.pathname==='/api/account/switch' || url.pathname==='/api/account/unshare'){
    const jh=()=>{ const hb=cors(new Headers(), request.headers.get('Origin')); hb.set('Content-Type','application/json'); hb.set('Cache-Control','no-store'); return hb; };
    const secret=env.JWT_SECRET||'stealthybat-fallback-secret';
    const auth=request.headers.get('Authorization')||'';
    const tok=auth.split(' ')[1]||'';
    if(!tok) return new Response(JSON.stringify({success:false, error:'Sign in first'}),{status:401, headers:jh()});
    let me=await hmacVerify(tok, secret);
    if(!me){
      try{
        const legacy=JSON.parse(atob(tok.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
        const expect=sign({id:legacy.id||1, username:legacy.username, isAdmin:!!legacy.isAdmin}, secret);
        if(expect===tok) me=legacy;
      }catch{}
    }
    if(!me||!me.username) return new Response(JSON.stringify({success:false, error:'Invalid token'}),{status:403, headers:jh()});
    if(me.exp && me.exp<Math.floor(Date.now()/1000)) return new Response(JSON.stringify({success:false, error:'Session expired, log in again'}),{status:403, headers:jh()});
    const meName=String(me.username);
    const loadUsers=async()=>{ try{ const raw=kv?await kv.get('users'):null; const a=raw?JSON.parse(raw||'[]'):[]; return Array.isArray(a)?a:[]; }catch{ return []; } };
    const loadShares=async()=>{ try{ const raw=kv?await kv.get('account_shares'):null; const o=raw?JSON.parse(raw):{}; return (o&&typeof o==='object')?o:{}; }catch{ return {}; } };
    const saveShares=async(o)=>{ try{ if(kv) await kv.put('account_shares', JSON.stringify(o)); }catch{} };
    if(url.pathname==='/api/account/shares' && request.method==='GET'){
      const shares=await loadShares();
      const mine=Array.isArray(shares[meName])?shares[meName]:[];
      const users=await loadUsers();
      const out=mine.filter(x=>x&&x.owner&&x.owner!==meName).map(x=>{
        const u=users.find(y=>y.username===x.owner);
        return {owner:x.owner, ts:x.ts||0, rank:(u&&u.rank)||'user'};
      });
      const granted=[];
      for(const k of Object.keys(shares)){
        for(const x of (Array.isArray(shares[k])?shares[k]:[])){
          if(x&&x.owner===meName) granted.push({to:k, ts:x.ts||0});
        }
      }
      return new Response(JSON.stringify({success:true, accounts:out, granted}),{headers:jh()});
    }
    if(request.method!=='POST') return new Response(JSON.stringify({success:false, error:'POST required'}),{status:405, headers:jh()});
    const body=await request.json().catch(()=>({}));
    if(url.pathname==='/api/account/share'){
      const to=String(body.to||'').trim();
      if(!to) return new Response(JSON.stringify({success:false, error:'Enter a username'}),{status:200, headers:jh()});
      if(to.toLowerCase()===meName.toLowerCase()) return new Response(JSON.stringify({success:false, error:'That is your own account'}),{status:200, headers:jh()});
      const users=await loadUsers();
      let target=users.find(u=>String(u.username).toLowerCase()===to.toLowerCase());
      if(!target){
        if(!/^[A-Za-z0-9._$-]{3,20}$/.test(to)) return new Response(JSON.stringify({success:false, error:'Username must be 3 to 20 characters, letters numbers . _ - $'}),{status:200, headers:jh()});
        const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        let code='';
        for(let i=0;i<6;i++) code+=chars[Math.floor(Math.random()*chars.length)];
        target={id:users.length?Math.max(...users.map(u=>u.id||0))+1:1, username:to, invite_code:code.slice(0,3)+'-'+code.slice(3), created_at:new Date().toISOString(), temp:true, createdBy:meName};
        users.push(target);
        try{ if(kv) await kv.put('users', JSON.stringify(users)); }catch{}
      }
      const shares=await loadShares();
      const list=Array.isArray(shares[target.username])?shares[target.username]:[];
      if(list.some(x=>x&&x.owner===meName)) return new Response(JSON.stringify({success:false, error:'You already shared your account with '+target.username}),{status:200, headers:jh()});
      list.push({owner:meName, ts:Date.now()});
      shares[target.username]=list.slice(-20);
      await saveShares(shares);
      return new Response(JSON.stringify({success:true, to:target.username, temporary:!!target.temp, invite_code:target.temp?target.invite_code:undefined}),{headers:jh()});
    }
    if(url.pathname==='/api/account/unshare'){
      const to=String(body.to||'').trim();
      const shares=await loadShares();
      for(const k of Object.keys(shares)){
        if(k.toLowerCase()!==to.toLowerCase()) continue;
        shares[k]=(Array.isArray(shares[k])?shares[k]:[]).filter(x=>!(x&&x.owner===meName));
        if(!shares[k].length) delete shares[k];
      }
      await saveShares(shares);
      let removed=false;
      try{
        const users=await loadUsers();
        const t=users.find(u=>String(u.username).toLowerCase()===to.toLowerCase());
        if(t&&t.temp&&t.createdBy===meName){
          const stillShared=Object.keys(shares).some(k=>k.toLowerCase()===to.toLowerCase());
          if(!stillShared){
            const left=users.filter(u=>String(u.username).toLowerCase()!==to.toLowerCase());
            if(kv) await kv.put('users', JSON.stringify(left));
            removed=true;
          }
        }
      }catch{}
      return new Response(JSON.stringify({success:true, removedTempAccount:removed}),{headers:jh()});
    }
    const want=String(body.account||'').trim();
    if(!want) return new Response(JSON.stringify({success:false, error:'Pick an account'}),{status:200, headers:jh()});
    const shares=await loadShares();
    const mine=Array.isArray(shares[meName])?shares[meName]:[];
    const grant=mine.find(x=>x&&String(x.owner).toLowerCase()===want.toLowerCase());
    if(!grant) return new Response(JSON.stringify({success:false, error:'That account has not been shared with you'}),{status:403, headers:jh()});
    const users=await loadUsers();
    const owner=users.find(u=>String(u.username).toLowerCase()===String(grant.owner).toLowerCase());
    if(!owner) return new Response(JSON.stringify({success:false, error:'That account no longer exists'}),{status:200, headers:jh()});
    const blRaw=kv?await kv.get('blacklist_users'):null;
    const blUsers=blRaw?JSON.parse(blRaw):[];
    if(blUsers.includes(owner.username)) return new Response(JSON.stringify({success:false, error:'That account is not available'}),{status:200, headers:jh()});
    const isAdminUser=owner.admin===true||owner.username==='realalex'||owner.username==='admin';
    const token=await hmacSign({id:owner.id||1, username:owner.username, isAdmin:isAdminUser, via:meName, exp:Math.floor(Date.now()/1000)+86400}, secret);
    try{
      const rawL=kv?await kv.get('account_switch_log'):null;
      const log=rawL?JSON.parse(rawL):[];
      log.push({ts:Date.now(), from:meName, to:owner.username, ip:getIP()});
      if(kv) await kv.put('account_switch_log', JSON.stringify(log.slice(-200)));
    }catch{}
    return new Response(JSON.stringify({success:true, token, user:{id:owner.id||1, username:owner.username}}),{headers:jh()});
  }
  if(url.pathname==='/api/bridge/ping' || url.pathname==='/api/bridge/jobs' || url.pathname==='/api/bridge/result'){
    const jh=()=>{ const hb=cors(new Headers(), request.headers.get('Origin')); hb.set('Content-Type','application/json'); return hb; };
    const want=String(env.BRIDGE_TOKEN||'');
    const got=String(request.headers.get('x-bridge-token')||'');
    if(!want) return new Response(JSON.stringify({success:false, error:'BRIDGE_TOKEN is not set on the worker'}),{status:503, headers:jh()});
    if(!got||got!==want) return new Response(JSON.stringify({success:false, error:'Bad bridge token'}),{status:403, headers:jh()});
    let down=false;
    if(url.pathname==='/api/bridge/ping' && request.method==='POST'){
      const pb=await request.clone().json().catch(()=>({}));
      down=!!pb.down;
    }
    try{ if(kv) await kv.put('code_bridge', JSON.stringify({ts:Date.now(), down, host:String(request.headers.get('x-bridge-host')||'pc').slice(0,60)})); }catch{}
    if(url.pathname==='/api/bridge/ping') return new Response(JSON.stringify({success:true, ts:Date.now(), down}),{headers:jh()});
    let jobs=await loadCodeJobs(kv);
    if(url.pathname==='/api/bridge/jobs'){
      const take=jobs.filter(j=>j.status==='pending'&&j.target==='pc');
      if(take.length){
        take.forEach(j=>{ j.status='running'; j.startedAt=Date.now(); });
        await saveCodeJobs(kv, jobs);
      }
      return new Response(JSON.stringify({success:true, jobs:take}),{headers:jh()});
    }
    if(request.method!=='POST') return new Response(JSON.stringify({success:false, error:'POST required'}),{status:405, headers:jh()});
    const body=await request.json().catch(()=>({}));
    const job=jobs.find(x=>x.id===String(body.id||''));
    if(!job) return new Response(JSON.stringify({success:false, error:'Unknown request id'}),{status:200, headers:jh()});
    job.status=body.error?'error':'done';
    job.reply=String(body.error||body.reply||'').slice(0,20000);
    job.doneAt=Date.now();
    await saveCodeJobs(kv, jobs);
    return new Response(JSON.stringify({success:true}),{headers:jh()});
  }
  if(url.pathname.startsWith('/api/admin/') && url.pathname!=='/api/admin/code-request' && request.method!=='OPTIONS'){
    const ap=await tokenPayload(request, env);
    let adminOk=!!(ap&&ap.isAdmin);
    if(ap&&!adminOk){
      try{ const rawU=kv?await kv.get('users'):null; const arr=rawU?JSON.parse(rawU):[]; const f=arr.find(x=>x.username===ap.username); adminOk=!!(f&&(f.admin===true||f.rank==='admin'||f.rank==='owner')); }catch{}
    }
    if(!adminOk){
      const hh=cors(new Headers(), request.headers.get('Origin')); hh.set('Content-Type','application/json'); hh.set('Cache-Control','no-store');
      return new Response(JSON.stringify({error:ap?'Admin only':'Admin token required'}),{status:ap?403:401, headers:hh});
    }
  }
  if(url.pathname==='/api/admin/code-request'){
    const jh=()=>{ const hb=cors(new Headers(), request.headers.get('Origin')); hb.set('Content-Type','application/json'); return hb; };
    const auth=request.headers.get('Authorization')||'';
    const tok=auth.split(' ')[1]||'';
    if(!tok) return new Response(JSON.stringify({success:false, error:'Admin token required'}),{status:401, headers:jh()});
    const secret=env.JWT_SECRET||'stealthybat-fallback-secret';
    let payload=await hmacVerify(tok, secret);
    if(!payload){
      try{
        const legacy=JSON.parse(atob(tok.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
        const expect=sign({id:legacy.id||1, username:legacy.username, isAdmin:!!legacy.isAdmin}, secret);
        if(expect===tok) payload=legacy;
      }catch{}
    }
    if(!payload || !payload.isAdmin) return new Response(JSON.stringify({success:false, error:'Admin only'}),{status:403, headers:jh()});
    const pcState=await bridgeState(kv);
    const pcLive=pcState.live;
    if(request.method==='GET'){
      let jobs=await loadCodeJobs(kv);
      if(expireCodeJobs(jobs)) await saveCodeJobs(kv, jobs);
      const id=url.searchParams.get('id');
      if(id){
        const job=jobs.find(x=>x.id===id);
        if(!job) return new Response(JSON.stringify({success:false, error:'Request not found'}),{status:200, headers:jh()});
        return new Response(JSON.stringify({success:true, job, pc:pcLive, pcHost:pcState.host, pcSeen:pcState.seen}),{headers:jh()});
      }
      return new Response(JSON.stringify({success:true, jobs:jobs.slice(-12).reverse(), pc:pcLive, pcHost:pcState.host, pcSeen:pcState.seen}),{headers:jh()});
    }
    if(request.method!=='POST') return new Response(JSON.stringify({success:false, error:'POST required'}),{status:405, headers:jh()});
    try{
      const body=await request.json();
      const provider=String(body.provider||MODEL_AGENTIC).toLowerCase();
      const prompt=String(body.prompt||'').trim();
      if(!prompt) return new Response(JSON.stringify({success:false, error:'Type the request you want'}),{status:200, headers:jh()});
      if(!pcLive){
        const job={id:codeJobId(), ts:Date.now(), user:payload.username||'admin', provider, prompt:prompt.slice(0,8000), status:'running', target:'ai', reply:'', startedAt:Date.now()};
        let jobs=await loadCodeJobs(kv);
        expireCodeJobs(jobs);
        jobs.push(job);
        await saveCodeJobs(kv, jobs);
        const isCodex=provider===MODEL_CODEX;
        const sys=(isCodex?'You are InferForge Codex, the backend engineering agent for the BatProx website.':'You are BatProx Agentic, the coding agent for the BatProx website.')+' The frontend is Vite, React, TypeScript and Tailwind in src/, routed in src/App.tsx. The backend is one Cloudflare Worker at api-worker/worker.js, plain JavaScript only, never TypeScript syntax or the esbuild step fails. Cloudflare Pages Functions live in functions/, and functions/api/[[path]].ts proxies /api routes to the worker using two arrays named known and direct; a new /api route must be added to BOTH or it returns 404 in production while working against the worker URL. Storage is Cloudflare D1 database batprox, table kvstore, columns k and v, not key and value. Cloudflare replaces 5xx response bodies with its own error page and strips CORS headers, so return 424 or 400 for expected failures. The admin describes a change or a problem. Reply with a short plan of one to three sentences, then the exact code for every file you would add or change. Put the file path on its own line right before each fenced code block, and only when you know the real file. Never write code comments. Keep everything else short.';
        const history=(Array.isArray(body.history)?body.history:[]).slice(-6).map(m=>({role:m&&m.role==='assistant'?'assistant':'user', content:String((m&&m.content)||'').slice(0,4000)})).filter(m=>m.content);
        let out='';
        const pickAgent=provider===MODEL_CODEX?MODEL_CODEX:MODEL_AGENTIC;
        try{ const r=await askBatprox(kv, env, [{role:'system', content:sys}].concat(history, [{role:'user', content:prompt.slice(0,8000)}]), pickAgent); out=String(r.text||''); }catch{}
        jobs=await loadCodeJobs(kv);
        const saved=jobs.find(x=>x.id===job.id);
        const target=saved||job;
        target.status=out?'done':'error';
        target.reply=out?stripCodeComments(out).slice(0,20000):'The agent did not answer. Try again in a moment.';
        target.doneAt=Date.now();
        if(!saved) jobs.push(target);
        await saveCodeJobs(kv, jobs);
        return new Response(JSON.stringify({success:true, id:job.id, status:target.status, target:'ai', job:target}),{headers:jh()});
      }
      const job={id:codeJobId(), ts:Date.now(), user:payload.username||'admin', provider, prompt:prompt.slice(0,8000), status:'pending', target:'pc', reply:''};
      const jobs=await loadCodeJobs(kv);
      expireCodeJobs(jobs);
      jobs.push(job);
      await saveCodeJobs(kv, jobs);
      return new Response(JSON.stringify({success:true, id:job.id, status:'pending', target:'pc'}),{headers:jh()});
    }catch(e){
      return new Response(JSON.stringify({success:false, error:'Code request failed'}),{status:200, headers:jh()});
    }
  }
  if(url.pathname.includes('/csp_report') || url.pathname.includes('/storage_report') || url.pathname.includes('/logClientError') || url.pathname.includes('/trace/trace')){
    return new Response(null,{status:204, headers:cors(new Headers(), request.headers.get('Origin'))});
  }
  if(url.pathname==='/proxy' || url.pathname.startsWith('/proxy/')){
    let targetUrl=url.searchParams.get('url');
    try{ const b64=decodeURIComponent(targetUrl); const dec=decodeURIComponent(escape(atob(b64))); if(/^https?:\/\//.test(dec)) targetUrl=dec; }catch{} try{ const dec2=decodeURIComponent(escape(atob(targetUrl))); if(/^https?:\/\//.test(dec2)) targetUrl=dec2; }catch{}
    if(!targetUrl) return new Response('URL parameter is required',{status:400});
    try{
      const parsed=new URL(targetUrl);
      if(!['http:','https:'].includes(parsed.protocol)) return new Response('Only HTTP and HTTPS allowed',{status:400});
      if(targetUrl.includes('sentry.io')||targetUrl.includes('ingest')||targetUrl.includes('cdn-cgi/rum')||targetUrl.includes('/_/_/csp_report')||targetUrl.includes('/_/_/trace')||targetUrl.includes('&quot;')){const hd=new Headers();hd.set('Access-Control-Allow-Origin','*');hd.set('Access-Control-Allow-Methods','GET, POST, OPTIONS');hd.set('Access-Control-Allow-Headers','*');hd.set('Content-Type','application/json');return new Response('{}',{status:200, headers:hd});}
      let fUrl=targetUrl;
      try{ fUrl=decodeURIComponent(targetUrl).replace(/&quot;/g,'').replace(/&amp;/g,'&').trim(); if(fUrl!==targetUrl) try{ new URL(fUrl); }catch{ fUrl=targetUrl; } }catch{}
      if(fUrl.includes('stealthybat.org')||fUrl.includes('stealthlybat.it.com')||fUrl.includes('banned.stealthybat.org')) return new Response('',{status:204, headers:{'Access-Control-Allow-Origin':'*'}});
      if(!rl('proxy:'+getIP(), 600, 60000)) return new Response('',{status:204, headers:{'Access-Control-Allow-Origin':'*'}});
      try{ if(blockedHost(new URL(fUrl).hostname)) return new Response('',{status:204, headers:{'Access-Control-Allow-Origin':'*'}}); }catch{ return new Response('',{status:204, headers:{'Access-Control-Allow-Origin':'*'}}); }
      const fwdCt=request.headers.get('content-type');
      const fwdBody=(request.method==='GET'||request.method==='HEAD')?undefined:await request.arrayBuffer().catch(()=>undefined);
      const fwdH={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36','Accept':request.headers.get('accept')||'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8','Accept-Language':'en-US,en;q=0.9','Referer':parsed.origin+'/'};
      if(fwdCt) fwdH['Content-Type']=fwdCt;
      const pctl=new AbortController();
      const ptimer=setTimeout(()=>pctl.abort(), 10000);
      let r;
      try{ r=await fetch(fUrl,{method:request.method, headers:fwdH, body:fwdBody, redirect:'follow', signal:pctl.signal}); }
      finally{ clearTimeout(ptimer); }
      const ct=r.headers.get('content-type')||'text/html';
      let body=await r.arrayBuffer();
      if(body.byteLength>10*1024*1024) return new Response('',{status:200, headers:{'Content-Type':ct,'Access-Control-Allow-Origin':'*','X-Proxy-Response':'true'}});
      const base = r.url ? new URL(r.url).href : parsed.href;
      const isText=/html|css|javascript|json|xml|svg|text\//i.test(ct);
      let text=isText?new TextDecoder().decode(body):null;
      if(text!==null && /javascript/i.test(ct) && (fUrl.toLowerCase().includes('sentry')||text.includes('Keep your account safe'))){const sb='self.Sentry={init:function(){},captureException:function(){},captureMessage:function(){},captureEvent:function(){},addBreadcrumb:function(){},withScope:function(c){try{c({addBreadcrumb:function(){}})}catch(e){}},configureScope:function(){},getCurrentHub:function(){return{captureException:function(){}}}};window.Sentry=self.Sentry;window.__SENTRY__={hub:{captureException:function(){}}};';const hb=new Headers();hb.set('Content-Type','application/javascript');hb.set('Access-Control-Allow-Origin','*');hb.set('X-Proxy-Response','true');return new Response(sb,{status:200, headers:hb});}
      if(text!==null && ct.includes('html')){
        const proxyAsset=(raw, b)=>{ if(!raw) return raw; const t=String(raw).trim(); if(!t||t.indexOf('&quot;')>-1||t.indexOf('&amp;')>-1||t.startsWith('data:')||t.startsWith('javascript:')||t.startsWith('mailto:')||t.startsWith('#')||t.startsWith('blob:')||t.startsWith('/proxy')||t.length>2000) return t; try{ const abs=new URL(t,b).href; try{return '/proxy?url='+encodeURIComponent(btoa(unescape(encodeURIComponent(abs))))}catch{return '/proxy?url='+encodeURIComponent(abs)}}catch{return t;}};
        const rewriteCss=(css,b)=>css.replace(/url\((['"]?)([^'")]+)\1\)/gi,(m,q,u)=>{ if(u.indexOf('&quot;')>-1||u.indexOf('data:')===0) return m; return 'url('+q+proxyAsset(u,b)+q+')';});
        text=text.replace(/<meta[^>]+http-equiv=["']?content-security-policy["']?[^>]*>/gi,'');
        text=text.replace(/<meta[^>]+http-equiv=["']?Content-Security-Policy["']?[^>]*>/gi,'');
        text=text.replace(/\s+integrity="[^"]*"/gi,'');
        text=text.replace(/\s+integrity='[^']*'/gi,'');
        text=text.replace(/<link[^>]+\brel=["']?preload["']?[^>]*>/gi, m=>m.replace(/\s+crossorigin(?:="[^"]*"|='[^']*'|=[^\s>]+)?/gi,''));
        let parts=text.split(/(<script[\s\S]*?<\/script>)/gi);
        for(let i=0;i<parts.length;i++){
          if(/^<script/i.test(parts[i])){
            const m=parts[i].match(/^<script([^>]*)>([\s\S]*?)<\/script>/i);
            if(m){
              let open='<script'+m[1]+'>';
              open=open.replace(/\s+integrity="[^"]*"/gi,'').replace(/\s+integrity='[^']*'/gi,'');
              open=open.replace(/(src|href)=(["'])([^"']+)\2/gi,(mm,a,q,u)=>a+'='+q+proxyAsset(u,base)+q);
              parts[i]=open+m[2]+'</script>';
            }
            continue;
          }
          parts[i]=parts[i].replace(/(src|href|action|poster|data-src|data-href)=(["'])([^"']+)\2/gi,(m,a,q,u)=>a+'='+q+proxyAsset(u,base)+q);
          parts[i]=rewriteCss(parts[i],base);
          parts[i]=parts[i].replace(/srcset=(["'])([^"']+)\1/gi,(m,q,v)=>{const ps=v.split(',').map(p=>{const b=p.trim().split(/\s+/);b[0]=proxyAsset(b[0],base);return b.join(' ');});return 'srcset='+q+ps.join(', ')+q;});
        }
        text=parts.join('');
        const inject=`<script>(function(){window.Sentry={init:function(){},captureException:function(){},captureMessage:function(){},captureEvent:function(){},addBreadcrumb:function(){},withScope:function(c){try{c({})}catch(e){}},configureScope:function(){}};window.__SENTRY__={hub:{captureException:function(){}}};window.GoogleAnalyticsEvents={trigger:function(){},send:function(){}};window.ga=function(){};window.OneTrust={OnConsentChanged:function(){},GetDomainData:function(){return{}},setOTDataLayer:function(){},init:function(){}};try{var _lg=console.log;console.log=function(){var m=String(arguments[0]||'');if(/Keep your account safe|_______|stealthybat|rbxcdn|cdn-cgi|sentry/i.test(m))return;return _lg.apply(console,arguments);};}catch(e){}try{if(navigator.sendBeacon){var _sb=navigator.sendBeacon;navigator.sendBeacon=function(u,d){try{var su=String(u);if(su.indexOf('sentry')>-1||su.indexOf('ingest')>-1||su.indexOf('cdn-cgi')>-1||su.indexOf('metrics.roblox.com')>-1||su.indexOf('bundle-metrics')>-1)return true;}catch(e){}return _sb.call(navigator,u,d);};}}catch(e){}window.__bpBase=${JSON.stringify(base)};var PASSES=['proxy','api/auth','api/admin','api/suggestions','api/my-games','api/ai','api/status','api/changelogs','api/sites','api/check-blacklist','api/user/settings','wisp','uv','epoxy','baremux','site'];function p(u){try{if(!u||typeof u!=='string')return u;if(u.indexOf('apis.stealthybat.org')>-1)return '/proxy?url='+encodeURIComponent(btoa(unescape(encodeURIComponent(u.replace('apis.stealthybat.org','apis.roblox.com')))));if(u.indexOf('stealthybat.org/w/')>-1&&window.__bpBase){try{var _u=new URL(u);var _b=new URL(window.__bpBase);if(_u.hostname==='stealthybat.org'&&_b.hostname!=='stealthybat.org'){_u.hostname=_b.hostname;_u.protocol=_b.protocol;return '/proxy?url='+encodeURIComponent(btoa(unescape(encodeURIComponent(_u.href))))}}catch(e){}}if(u.indexOf('stealthybat.org')>-1||u.indexOf('stealthlybat.it.com')>-1)return u;if(u.indexOf('roblox.com')>-1){try{return '/proxy?url='+encodeURIComponent(btoa(unescape(encodeURIComponent(new URL(u, window.__bpBase||document.baseURI).href))));}catch(e){}}if(u.charAt(0)==='#'||u.indexOf('data:')===0||u.indexOf('blob:')===0||u.indexOf('javascript:')===0||u.indexOf('mailto:')===0)return u;if(u.indexOf('about:')===0)return u;if(u.indexOf('/proxy?url=')===0)return u;var a=new URL(u,window.__bpBase||document.baseURI);if(a.hostname.indexOf('stealthybat.org')>-1||a.hostname.indexOf('stealthlybat.it.com')>-1)return u;for(var i=0;i<PASSES.length;i++){if(a.pathname==='/' + PASSES[i]||a.pathname.indexOf('/' + PASSES[i]+'/')===0)return a.pathname+a.search+a.hash;}var b=new URL(window.__bpBase||document.baseURI);if(a.origin===window.location.origin)return '/proxy?url='+encodeURIComponent(b.protocol+'//'+b.host+a.pathname+a.search+a.hash);return '/proxy?url='+encodeURIComponent(btoa(unescape(encodeURIComponent(a.href))));}catch(e){return u;}}function stayIn(e){try{var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;if(!a)return;var t=a.target||'';if(t==='_blank'||t==='_new'){e.preventDefault();e.stopPropagation();a.target='_self';a.href=p(a.href);return;}}catch(x){}}document.addEventListener('click',stayIn,true);document.addEventListener('auxclick',stayIn,true);document.addEventListener('submit',function(e){try{var f=e.target;if(f&&f.tagName==='FORM'&&(f.target==='_blank'||f.target==='_new'))f.target='_self';}catch(x){}},true);setInterval(function(){try{var as=document.querySelectorAll('a[target="_blank"],a[target="_new"]');for(var i=0;i<as.length;i++){as[i].target='_self';as[i].href=p(as[i].href);}}catch(e){}},1200);try{var _la=window.location.assign.bind(window.location);window.location.assign=function(u){try{return _la(p(String(u)))}catch(e){return _la(u)}};var _lr=window.location.replace.bind(window.location);window.location.replace=function(u){try{return _lr(p(String(u)))}catch(e){return _lr(u)}};}catch(e){}try{var _ps=History.prototype.pushState,_rs=History.prototype.replaceState;History.prototype.pushState=function(a,b,u){try{if(typeof u==='string')u=p(u)}catch(e){}return _ps.call(this,a,b,u)};History.prototype.replaceState=function(a,b,u){try{if(typeof u==='string')u=p(u)}catch(e){}return _rs.call(this,a,b,u)};}catch(e){}var ow=window.open;var AUTHRE=/oauth|openid|signin|sign-in|login|logon|sso|authorize|authenticate|accounts|identity|connect/i;window.open=function(u,f,feats){try{if(typeof u==='string'&&u!=='about:blank'){var pu=p(u);if(AUTHRE.test(u)){var w=null;try{w=ow.call(window,pu,f&&f!=='_self'?f:'bpauth',feats||'width=520,height=660,menubar=no,toolbar=no');}catch(e){}if(w){try{window.parent.postMessage({type:'batprox-popup',url:pu},'*');}catch(e){}return w;}}try{window.parent.postMessage({type:'batprox-nav',url:pu},'*');}catch(e){}return null;}}catch(e){}return ow(u,f,feats);};var of=window.fetch;window.fetch=function(i,n){try{var u=typeof i==='string'?i:(i&&i.url?i.url:null);if(!u)return of(i,n);if(u==='about:blank'||u==='about:srcdoc'||u.indexOf('about:blank')===0||u.indexOf('about:srcdoc')===0)return Promise.resolve(new Response('',{status:200,headers:{'Content-Type':'text/html'}}));if(u.indexOf('sentry.io')>-1||u.indexOf('cdn-cgi')>-1||u.indexOf('/_/_/')>-1||u.indexOf('ingest.sentry.io')>-1||u.indexOf('passkey')>-1||u.indexOf('StartAuthentication')>-1||u.indexOf('accounts.google.com/gsi')>-1||u.indexOf('fedcm')>-1||u.indexOf('FedCM')>-1)return Promise.resolve(new Response('',{status:200,headers:{'Content-Type':'text/plain'}}));if(typeof i==='string')return of(p(i),n);if(i&&typeof Request!=='undefined'&&i instanceof Request)return of(new Request(p(i.url),i),n);if(i&&i.url)return of(new Request(p(i.url),i),n);}catch(e){}return of(i,n);};var oo=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(){var a=[].slice.call(arguments);if(typeof a[1]==='string'){if(a[1].indexOf('sentry.io')>-1||a[1].indexOf('cdn-cgi')>-1||a[1].indexOf('/_/_/')>-1||a[1].indexOf('ingest.')>-1||a[1].indexOf('passkey')>-1||a[1].indexOf('StartAuthentication')>-1||a[1].indexOf('accounts.google.com/gsi')>-1||a[1].indexOf('fedcm')>-1){a[1]='data:text/plain,';}else a[1]=p(a[1]);}return oo.apply(this,a);};(function(){function hk(pr,pp){try{var dd=Object.getOwnPropertyDescriptor(pr,pp);if(!dd||!dd.get||!dd.set)return;Object.defineProperty(pr,pp,{get:dd.get,set:function(v){try{if(typeof v==='string'&&v.indexOf('data:')!==0&&v.indexOf('blob:')!==0&&v.indexOf('javascript:')!==0&&v.indexOf('about:')!==0&&v.charAt(0)!=='#'&&v.indexOf('/proxy?url=')!==0)v=p(v);}catch(e){}return dd.set.call(this,v);},configurable:true});}catch(e){}}try{hk(HTMLScriptElement.prototype,'src');hk(HTMLLinkElement.prototype,'href');hk(HTMLImageElement.prototype,'src');hk(HTMLMediaElement.prototype,'src');hk(HTMLSourceElement.prototype,'src');hk(HTMLIFrameElement.prototype,'src');hk(HTMLElement.prototype,'src');}catch(e){}})();var osa=Element.prototype.setAttribute;Element.prototype.setAttribute=function(n,v){try{if(typeof v==='string'&&(n==='src'||n==='href'||n==='action')&&v.indexOf('data:')!==0&&v.indexOf('blob:')!==0&&v.indexOf('javascript:')!==0&&v.indexOf('about:')!==0&&v.charAt(0)!=='#')v=p(v);}catch(e){}return osa.call(this,n,v);};var ael=EventTarget.prototype.addEventListener;EventTarget.prototype.addEventListener=function(t,fn,opts){try{if(t==='unload'||t==='beforeunload'||t==='pagehide')return;}catch(e){}return ael.call(this,t,fn,opts);};document.addEventListener('keydown',function(e){try{var tg=e.target;if(tg&&(tg.tagName==='INPUT'||tg.tagName==='TEXTAREA'||tg.tagName==='SELECT'||tg.isContentEditable))return;var s=JSON.parse(localStorage.getItem('batprox-settings')||'{}');if(!s.panicKey)return;if(['Control','Shift','Alt','Meta'].indexOf(e.key)>-1)return;var c=(e.ctrlKey?'Ctrl+':'')+(e.altKey?'Alt+':'')+(e.shiftKey?'Shift+':'')+e.key;if(c.toLowerCase()!==String(s.panicKey).toLowerCase()&&e.key.toLowerCase()!==String(s.panicKey).toLowerCase())return;e.preventDefault();e.stopPropagation();var d=s.panicUrl||'https://www.google.com/';try{window.parent.postMessage({type:'bp-parent',redirect:d},'*');}catch(x){}try{if(window.top&&window.top!==window)window.top.location.href=d;}catch(x){}}catch(x){}},true);window.addEventListener('unhandledrejection',function(e){e.preventDefault();},{capture:true});window.addEventListener('error',function(e){if(e&&e.message&&(e.message.indexOf('hasAttribute')>-1||e.message.indexOf('setOTDataLayer')>-1||e.message.indexOf('Failed to fetch')>-1||e.message.indexOf('ERR_NAME_NOT_RESOLVED')>-1||e.message.indexOf('ERR_FAILED')>-1||e.message.indexOf('net::')>-1||e.message.indexOf('WebSocket')>-1||e.message.indexOf('CORS')>-1||e.message.indexOf('AngularJS')>-1||e.message.indexOf('ApolloClient')>-1||e.message.indexOf('PurchaseDialog')>-1||e.message.indexOf('Sentry')>-1||e.message.indexOf('RealTime')>-1||e.message.indexOf('SignalR')>-1||e.message.indexOf('cdn-cgi')>-1||e.message.indexOf('sentry')>-1||e.message.indexOf('GoogleAnalyticsEvents')>-1||e.message.indexOf('Invalid regular expression')>-1||e.message.indexOf('OW is not defined')))e.preventDefault();},{capture:true});(function(){var _w=console.warn,_e=console.error;console.warn=function(){var m=Array.from(arguments).join(' ');if(/AngularJS|ApolloClient|PurchaseDialog|RealTime|SignalR|Sentry|cdn-cgi|bare-mux|preload|OTS|Failed to decode|AnalyticsTrackingStore|GSI_LOGGER|FedCM|fedcm|One Tap|passkey|StartAuthentication|pointer-lock|allowfullscreen|Unrecognized feature|SDUI|RegistryCompositionWarning|sdui-core|Grammarly|grm ERROR|createAgentDirectory|metrics\.roblox|bundle-metrics|rotating-client|discord\.com.api|apis\.roblox|apis\.stealthybat|GoogleAnalyticsEvents|CORS|Access to XMLHttpRequest|net::ERR_FAILED|Invalid regular expression/i.test(m))return;return _w.apply(console,arguments);};console.error=function(){var m=Array.from(arguments).join(' ');if(/AngularJS|ApolloClient|PurchaseDialog|RealTime|SignalR|Sentry|cdn-cgi|bare-mux|MessagePort|SharedWorker|preload|OTS|Failed to decode|Failed to fetch initial|AnalyticsTrackingStore|GSI_LOGGER|FedCM|fedcm|passkey|StartAuthentication|pointer-lock|allowfullscreen|Unrecognized feature|Failed to load|ERR_NAME_NOT_RESOLVED|ERR_FAILED|net::|SDUI|RegistryCompositionWarning|sdui-core|Grammarly|grm ERROR|createAgentDirectory|metrics\.roblox|bundle-metrics|rotating-client|discord\.com.api|apis\.roblox|apis\.stealthybat|GoogleAnalyticsEvents|CORS|Access to XMLHttpRequest|net::ERR_FAILED|Invalid regular expression|Uncaught|ReferenceError/i.test(m))return;return _e.apply(console,arguments);};})();(function(){var OWS=window.WebSocket;if(!OWS)return;window.WebSocket=function(u,pt){try{if(typeof u==='string'&&(u.indexOf('realtime.roblox.com')>-1||u.indexOf('sentry.io')>-1||u.indexOf('signalr')>-1)){var m=new EventTarget();setTimeout(function(){m.dispatchEvent(new CloseEvent('close'));if(m.onclose)m.onclose({});},50);m.send=function(){};m.close=function(){};m.readyState=3;return m;}}catch(x){}return new OWS(u,pt);};window.WebSocket.prototype=OWS.prototype;})();})();<\/script>`;
        const headOpen=text.match(/<head[^>]*>/i);
        if(headOpen) text=text.replace(headOpen[0], headOpen[0]+inject);
        else if(text.includes('</head>')) text=text.replace('</head>', inject+'</head>');
        else text=inject+text;
        body=new TextEncoder().encode(text);
      } else if(text!==null && ct.includes('css')){
        const proxyAsset=(raw,b)=>{ if(!raw) return raw; const t=String(raw).trim(); if(!t||t.startsWith('data:')) return t; try{return '/proxy?url='+encodeURIComponent(new URL(t,b).href);}catch{return t;}};
        text=text.replace(/url\((['"]?)([^'")]+)\1\)/gi,(m,q,u)=>'url('+q+proxyAsset(u,parsed.href)+q+')');
        body=new TextEncoder().encode(text);
      }
      if(text!==null && text.indexOf('Bad Worker Origin')>-1) { const hb=new Headers(); hb.set('Content-Type','application/javascript'); hb.set('Access-Control-Allow-Origin','*'); hb.set('X-Proxy-Response','true'); return new Response('/* blocked */',{status:200, headers:hb}); }
      if(r.status===400 && text!==null && /javascript/i.test(ct)) { const hb=new Headers(); hb.set('Content-Type','application/javascript'); hb.set('Access-Control-Allow-Origin','*'); hb.set('X-Proxy-Response','true'); return new Response('/* blocked */',{status:200, headers:hb}); }
      if(r.status===400 && text===null && fUrl.endsWith('.js')) { const hb=new Headers(); hb.set('Content-Type','application/javascript'); hb.set('Access-Control-Allow-Origin','*'); hb.set('X-Proxy-Response','true'); return new Response('/* blocked */',{status:200, headers:hb}); }
      const h=new Headers(r.headers); for(const k of [...h.keys()]){ const lk=k.toLowerCase(); if(lk==='content-security-policy'||lk==='content-security-policy-report-only'||lk==='x-frame-options'||lk==='x-content-type-options'||lk==='content-encoding'||lk==='content-length'||lk==='transfer-encoding') h.delete(k); } h.delete('content-security-policy'); h.delete('x-frame-options'); h.delete('content-encoding'); h.delete('content-length'); h.delete('transfer-encoding'); h.set('Access-Control-Allow-Origin','*'); h.set('Access-Control-Allow-Methods','GET, POST, PUT, DELETE, OPTIONS'); h.set('Access-Control-Allow-Headers','*'); h.set('X-Proxy-Response','true');
      if(text===null){ const ext=fUrl.split('?')[0].split('.').pop().toLowerCase(); const map={js:'application/javascript',mjs:'application/javascript',css:'text/css',woff2:'font/woff2',woff:'font/woff',ttf:'font/ttf',otf:'font/otf',svg:'image/svg+xml',json:'application/json',wasm:'application/wasm'}; if(map[ext] && !ct.includes(map[ext])) h.set('Content-Type', map[ext]); else h.set('Content-Type', ct); }
      else h.set('Content-Type', ct);
      const s=r.status<500?r.status:200;
      if(text===null && (s===404||s===204) && body.byteLength<500) return new Response(body,{status:200, headers:h});
      return new Response(body,{status:s, headers:h});
    }catch(e){ return new Response('',{status:200, headers:cors(new Headers(), request.headers.get('Origin'))});}
  }
  if(url.pathname==='/api/check-blacklist' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const ip=getIP();
    const username=url.searchParams.get('user')||'';
    const blRaw=kv?await kv.get('blacklist_ips'):null;
    const bl=blRaw?JSON.parse(blRaw):[];
    const blUsersRaw=kv?await kv.get('blacklist_users'):null;
    const blUsersList=blUsersRaw?JSON.parse(blUsersRaw):[];
    if(username && blUsersList.includes(username)) return new Response(JSON.stringify({banned:true, ip}),{headers:h});
    const now=Date.now();
    const filtered=bl.filter(x=> typeof x==='string' ? false : (!x.expiresAt || new Date(x.expiresAt).getTime()>now));
    const isBanned=filtered.some(x=> x.ip===ip && (!x.username || x.username===username));
    return new Response(JSON.stringify({banned:isBanned, ip}),{headers:h});
  }
  if(url.pathname==='/api/my-games' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    return new Response(JSON.stringify({games:[{name:'6 Nights At Detention', filename:'five-nights-at-detention', url:'/my-games/five-nights-at-detention/', thumbnail:'/my-games/five-nights-at-detention/cover.jpg'}]}),{headers:h});
  }
  if(url.pathname==='/api/suggestions' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json');
    try{
      const {content,userIdentifier,genre,title}=await request.json();
      const raw=kv?await kv.get('feedbacks'):null;
      let arr=raw?JSON.parse(raw):[];
      arr.push({id:arr.length+1, title:String(title||'').slice(0,80), content:String(content).slice(0,1000), user_identifier:userIdentifier||'anonymous', genre:genre||'Feedback suggestions', submitted_at:new Date().toISOString(), status:'pending'});
      if(kv) await kv.put('feedbacks', JSON.stringify(arr));
      return new Response(JSON.stringify({success:true, id:arr.length}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/ai/register' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const want=String(env.BRIDGE_TOKEN||'');
    const got=String(request.headers.get('x-bridge-token')||'');
    if(!want) return new Response(JSON.stringify({success:false, error:'BRIDGE_TOKEN is not set on the worker'}),{status:503, headers:h});
    if(!got||got!==want) return new Response(JSON.stringify({success:false, error:'Bad bridge token'}),{status:403, headers:h});
    try{
      const {origin,model,host}=await request.json();
      const clean=String(origin||'').trim().replace(/\/+$/,'');
      if(!/^https:\/\//.test(clean)) return new Response(JSON.stringify({success:false, error:'origin must be https'}),{status:400, headers:h});
      const rec={origin:clean.slice(0,200), model:String(model||'batprox-ai').slice(0,60), host:String(host||'pc').slice(0,60), ts:Date.now()};
      if(kv) await kv.put('ai_origin', JSON.stringify(rec));
      return new Response(JSON.stringify({success:true, registered:rec}),{headers:h});
    }catch{ return new Response(JSON.stringify({success:false, error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/domains' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    return new Response(JSON.stringify({domains:SITE_DOMAINS}),{headers:h});
  }
  if(url.pathname==='/api/domains' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const want=String(env.BRIDGE_TOKEN||'');
    const got=String(request.headers.get('x-bridge-token')||'');
    if(!want) return new Response(JSON.stringify({error:'BRIDGE_TOKEN is not set on the worker'}),{status:503, headers:h});
    if(!got||got!==want) return new Response(JSON.stringify({error:'Bad bridge token'}),{status:403, headers:h});
    try{
      const {add,remove}=await request.json();
      const clean=(v)=>String(v||'').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\/.*$/,'').slice(0,80);
      let list=SITE_DOMAINS.slice();
      const a=clean(add);
      const r=clean(remove);
      if(a && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(a) && list.indexOf(a)<0) list.push(a);
      if(r) list=list.filter(x=>x!==r);
      list=list.slice(0,40);
      if(kv) await kv.put('site_domains', JSON.stringify(list));
      SITE_DOMAINS=list;
      return new Response(JSON.stringify({success:true, domains:list}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/music/library' || url.pathname==='/api/music/like' || url.pathname==='/api/music/playlists' || url.pathname==='/api/music/play' || url.pathname==='/api/music/ai'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const send=(o,s)=>new Response(JSON.stringify(o),{status:s||200, headers:h});
    const who=await tokenPayload(request, env);
    if(!who) return send({error:'Sign in to use your music library'},401);
    const key='music_'+String(who.username).slice(0,32);
    const cleanTrack=(t)=>{
      if(!t||typeof t!=='object') return null;
      const id=String(t.id||'').slice(0,24);
      if(!/^[A-Za-z0-9]+$/.test(id)) return null;
      const art=String(t.artwork||'');
      return {id, title:String(t.title||'Untitled').slice(0,200), artist:String(t.artist||'Unknown artist').slice(0,120), handle:String(t.handle||'').slice(0,60), artwork:/^https:\/\/[^\s"'<>]{1,400}$/.test(art)?art:'', duration:Math.max(0,Math.min(86400,Math.round(Number(t.duration)||0))), genre:String(t.genre||'').slice(0,40), mood:String(t.mood||'').slice(0,40), tags:String(t.tags||'').slice(0,120), addedAt:Date.now()};
    };
    const lib={liked:[],playlists:[],plays:[]};
    try{
      const raw=kv?await kv.get(key):null;
      if(raw){ const p=JSON.parse(raw); if(p&&typeof p==='object'){ if(Array.isArray(p.liked)) lib.liked=p.liked; if(Array.isArray(p.playlists)) lib.playlists=p.playlists; if(Array.isArray(p.plays)) lib.plays=p.plays; } }
    }catch{}
    if(url.pathname==='/api/music/library' && request.method==='GET') return send(lib);
    if(request.method!=='POST') return send({error:'Method not allowed'},405);
    if(!rl('music:'+who.username, 90, 60000)) return send({error:'Too many changes, slow down a moment'},429);
    let body={};
    try{ body=await request.json(); }catch{ return send({error:'Invalid JSON'},400); }
    if(url.pathname==='/api/music/ai'){
      if(!rl('musicai:'+who.username, 8, 60000)) return send({error:'BatProx AI needs a short break. Try again in a minute.'},429);
      const prompt=String(body.prompt||'').replace(/\s+/g,' ').trim().slice(0,300);
      if(prompt&&isFilteredText(prompt)) return send({error:'That word is filtered.'},400);
      const top=lib.plays.slice().sort((a,b)=>(b.n||0)-(a.n||0)||(b.last||0)-(a.last||0)).slice(0,12);
      const liked=lib.liked.slice(0,12);
      if(!prompt&&!top.length&&!liked.length) return send({error:'Listen to a few songs or heart some first, then BatProx AI can learn your taste.'},400);
      const line=(x)=>'"'+String(x.title||'').slice(0,70)+'" by '+String(x.artist||'').slice(0,40)+(x.genre?' ['+x.genre+(x.mood?', '+x.mood:'')+']':'')+(x.n?' played '+x.n+'x':'');
      const tally=(list,f)=>{ const m={}; for(const x of list){ const v=String(f(x)||'').trim(); if(v) m[v]=(m[v]||0)+(x.n||1); } return Object.keys(m).sort((a,b)=>m[b]-m[a]); };
      const pool=top.concat(liked);
      const artists=tally(pool,x=>x.artist).slice(0,5);
      const genres=tally(pool,x=>x.genre).slice(0,4);
      const moods=tally(pool,x=>x.mood).slice(0,3);
      const ask='You are BatProx AI inside the BatProx music player. The music catalog is Audius, which is mostly independent artists.'
        +(top.length?' The listener plays these the most:'+nlj(top.map(line)):'')
        +(liked.length?' They hearted:'+nlj(liked.map(line)):'')
        +(prompt?' Their request: "'+prompt+'".':' They want a fresh playlist based on their taste, with songs they have not heard yet.')
        +' Answer in exactly three lines and nothing else.'
        +nlj(['REPLY: one or two friendly sentences about the picks','NAME: a short playlist name','QUERIES: 6 to 8 Audius searches separated by | where each is an artist name, genre, mood or style of 1 to 4 words'])
        +nlj(['Mix close matches with a few that stretch their taste.']);
      let reply='', name='', queries=[], fromAi=false;
      try{
        const {text:out}=await askBatprox(kv, env, [{role:'user', content:ask}]);
        const lines=String(out||'').split(/\n+/).map(l=>l.replace(/^[\s*#>-]+/,'').trim()).filter(Boolean);
        const label=(re)=>{ const l=lines.find(x=>re.test(x)); return l?l.replace(re,'').replace(/\*+/g,'').trim():''; };
        const qLine=label(/^queries\s*\**\s*:\s*/i)||lines.find(l=>l.split('|').length>=3)||'';
        const loose=lines.filter(l=>l!==qLine&&!/^(reply|name|queries)\s*\**\s*:/i.test(l)&&l.split('|').length<3);
        reply=(label(/^reply\s*\**\s*:\s*/i)||loose[0]||'').replace(/\s+/g,' ').trim().slice(0,400);
        name=(label(/^name\s*\**\s*:\s*/i)||loose.find(l=>l!==loose[0]&&l.length<=60)||'').replace(/^["']|["']$/g,'').replace(/\s+/g,' ').trim().slice(0,60);
        queries=qLine.replace(/^queries\s*:\s*/i,'').split(/\s*[|,]\s*/).map(q=>q.replace(/[^\p{L}\p{N}&' .-]/gu,' ').replace(/\s+/g,' ').trim().slice(0,50)).filter(q=>q.length>1&&!isFilteredText(q));
        fromAi=queries.length>0;
      }catch{}
      if(reply&&isFilteredText(reply)) reply='';
      if(name&&isFilteredText(name)) name='';
      if(!queries.length){
        queries=artists.slice(0,3).concat(genres.slice(0,3).map((g,i)=>moods[i]?moods[i]+' '+g:g));
        if(prompt) queries.unshift(prompt.split(' ').slice(0,4).join(' '));
        reply='BatProx AI is busy right now, so I built this from the artists and genres you play the most.';
      }
      queries=[...new Set(queries.map(q=>q.toLowerCase()))].slice(0,8);
      const seen=new Set(pool.map(x=>x.id));
      const lists=await Promise.all(queries.map(async q=>{
        try{
          const ctl=new AbortController();
          const tm=setTimeout(()=>ctl.abort(), 8000);
          const r=await fetch('https://api.audius.co/v1/tracks/search?app_name=BatProx&limit=12&query='+encodeURIComponent(q),{signal:ctl.signal, headers:{'Accept':'application/json'}});
          clearTimeout(tm);
          if(!r.ok) return [];
          const d=await r.json();
          return (Array.isArray(d&&d.data)?d.data:[]).filter(x=>x&&x.id&&x.is_streamable!==false&&!x.is_stream_gated&&!x.stream_conditions&&!x.is_delete&&!x.is_unlisted).map(x=>({id:String(x.id), title:String(x.title||'Untitled'), artist:String((x.user&&(x.user.name||x.user.handle))||'Unknown artist'), handle:String((x.user&&x.user.handle)||''), artwork:String((x.artwork&&(x.artwork['480x480']||x.artwork['1000x1000']||x.artwork['150x150']))||''), duration:Number(x.duration)||0, genre:String(x.genre||''), mood:String(x.mood||''), tags:String(x.tags||'').slice(0,120), plays:Number(x.play_count)||0}));
        }catch{ return []; }
      }));
      const picked=[], ids=new Set(), keys=new Set(), perArtist={};
      for(let round=0;round<12&&picked.length<30;round++){
        for(const list of lists){
          const x=list[round];
          if(!x||ids.has(x.id)||seen.has(x.id)) continue;
          const k=(x.title+'|'+x.artist).toLowerCase();
          if(keys.has(k)||(perArtist[x.artist]||0)>=3||isFilteredText(x.title)) continue;
          ids.add(x.id); keys.add(k); perArtist[x.artist]=(perArtist[x.artist]||0)+1;
          picked.push(x);
          if(picked.length>=30) break;
        }
      }
      if(!picked.length) return send({error:'BatProx AI could not find songs for that right now. Try again or ask for something else.'},424);
      return send({reply:reply||'Here is a mix built around what you listen to.', name:name||(prompt?prompt.slice(0,40):'Made for you'), tracks:picked, queries, basedOn:{artists:artists.slice(0,3), genres:genres.slice(0,3)}, ai:fromAi});
    }
    if(url.pathname==='/api/music/play'){
      const t=cleanTrack(body.track);
      if(!t) return send({error:'Invalid track'},400);
      const cur=lib.plays.find(x=>x&&x.id===t.id);
      if(cur){ cur.n=(cur.n||0)+1; cur.last=Date.now(); cur.title=t.title; cur.artist=t.artist; cur.artwork=t.artwork; cur.genre=t.genre; cur.mood=t.mood; }
      else lib.plays.push(Object.assign(t,{n:1, last:Date.now()}));
      lib.plays=lib.plays.filter(Boolean).sort((a,b)=>(b.n||0)-(a.n||0)||(b.last||0)-(a.last||0)).slice(0,300);
    } else if(url.pathname==='/api/music/like'){
      const t=cleanTrack(body.track);
      if(!t) return send({error:'Invalid track'},400);
      lib.liked=lib.liked.filter(x=>x&&x.id!==t.id);
      if(body.liked!==false) lib.liked.unshift(t);
      lib.liked=lib.liked.slice(0,2000);
    } else {
      const action=String(body.action||'');
      const pid=String(body.playlistId||'').slice(0,40);
      const name=String(body.name||'').trim().slice(0,60);
      const pl=lib.playlists.find(p=>p&&p.id===pid);
      if(action==='create'){
        if(!name) return send({error:'Give the playlist a name'},400);
        if(lib.playlists.length>=50) return send({error:'You can have up to 50 playlists'},400);
        const np={id:'pl'+Date.now().toString(36)+Math.random().toString(36).slice(2,6), name, tracks:[], createdAt:Date.now()};
        const first=cleanTrack(body.track);
        if(first) np.tracks.push(first);
        if(Array.isArray(body.tracks)){
          for(const raw of body.tracks.slice(0,100)){
            const t=cleanTrack(raw);
            if(t&&!np.tracks.some(x=>x.id===t.id)) np.tracks.push(t);
          }
        }
        lib.playlists.unshift(np);
      } else if(!pl){
        return send({error:'Playlist not found'},400);
      } else if(action==='rename'){
        if(!name) return send({error:'Give the playlist a name'},400);
        pl.name=name;
      } else if(action==='delete'){
        lib.playlists=lib.playlists.filter(p=>p&&p.id!==pid);
      } else if(action==='add'){
        const t=cleanTrack(body.track);
        if(!t) return send({error:'Invalid track'},400);
        if(!Array.isArray(pl.tracks)) pl.tracks=[];
        if(!pl.tracks.some(x=>x&&x.id===t.id)){
          if(pl.tracks.length>=500) return send({error:'That playlist is full'},400);
          pl.tracks.push(t);
        }
      } else if(action==='remove'){
        const tid=String(body.trackId||'');
        pl.tracks=(pl.tracks||[]).filter(x=>x&&x.id!==tid);
      } else {
        return send({error:'Unknown action'},400);
      }
    }
    const out=JSON.stringify(lib);
    if(out.length>1800000) return send({error:'Your music library is full. Remove some songs first.'},400);
    try{ if(!kv) throw new Error('no storage'); await kv.put(key, out); }catch{ return send({error:'Could not save your library right now'},424); }
    return send(lib);
  }
  if(url.pathname==='/api/drops' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const u=String(url.searchParams.get('user')||'').trim().slice(0,32);
    if(!u) return new Response(JSON.stringify({drops:[]}),{headers:h});
    let rows=[];
    try{ const raw=kv?await kv.get('drops_'+u):null; rows=raw?JSON.parse(raw):[]; }catch{}
    return new Response(JSON.stringify({drops:Array.isArray(rows)?rows:[]}),{headers:h});
  }
  if(url.pathname==='/api/drops' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {user,name,kind,mime,data,text}=await request.json();
      const u=String(user||'').trim().slice(0,32);
      if(!u) return new Response(JSON.stringify({error:'user required'}),{status:400, headers:h});
      const body=String(data||'');
      const note=String(text||'');
      if(!body && !note) return new Response(JSON.stringify({error:'nothing to save'}),{status:400, headers:h});
      if(body.length>5200000) return new Response(JSON.stringify({error:'file too large'}),{status:413, headers:h});
      let rows=[];
      try{ const raw=kv?await kv.get('drops_'+u):null; rows=raw?JSON.parse(raw):[]; }catch{}
      const id=u+'-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
      const isFolder = kind==='folder';
      const rec={id, name:String(name||'untitled').slice(0,120), kind:isFolder?'folder':kind==='text'?'text':'file', mime:String(mime||'application/octet-stream').slice(0,80), size:body?body.length:note.length, ts:Date.now()};
      if(kv) await kv.put('drop_'+id, body||note);
      rows.unshift(rec);
      let load=0;
      const keep=[];
      for(const r of rows){ load+=(r.size||0); if(load>40000000) break; keep.push(r); }
      if(kv) await kv.put('drops_'+u, JSON.stringify(keep.slice(0,200)));
      return new Response(JSON.stringify({success:true, drop:rec}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname.startsWith('/api/drops/file/') && request.method==='GET'){
    const id=decodeURIComponent(url.pathname.split('/').pop()||'').slice(0,80);
    const raw=(kv&&/^[A-Za-z0-9._-]+$/.test(id))?await kv.get('drop_'+id):null;
    if(raw===null||raw===undefined) return new Response('Not found',{status:404});
    const hd=cors(new Headers(), request.headers.get('Origin'));
    hd.set('X-Content-Type-Options','nosniff');
    hd.set('Cache-Control','private, max-age=300');
    if(raw.startsWith('{"files"') || raw.startsWith('{"bundle"')){
      hd.set('Content-Type','application/json; charset=utf-8');
      return new Response(raw,{headers:hd});
    }
    const m=/^data:([^;]+);base64,(.*)$/.exec(raw);
    if(!m){ hd.set('Content-Type','text/plain; charset=utf-8'); return new Response(raw,{headers:hd}); }
    const bin=atob(m[2]);
    const buf=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++) buf[i]=bin.charCodeAt(i);
    hd.set('Content-Type', /^(image|video|audio|text)\//.test(m[1])?m[1]:'application/octet-stream');
    return new Response(buf,{headers:hd});
  }
  if(url.pathname==='/api/drops/rename' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      let body={}; try{ body=await request.json(); }catch{ return new Response(JSON.stringify({error:'Invalid JSON'}),{status:400, headers:h}); }
      const u=String(body.user||'').trim().slice(0,32);
      const di=String(body.id||'').slice(0,80);
      const nn=String(body.name||'').trim().slice(0,120);
      if(!u||!di||!nn) return new Response(JSON.stringify({error:'Missing fields'}),{status:400, headers:h});
      if(di.indexOf(u+'-')!==0) return new Response(JSON.stringify({error:'Denied'}),{status:403, headers:h});
      let rows=[];
      try{
        const raw=kv?await kv.get('drops_'+u):null;
        if(raw && typeof raw==='string' && raw.trim()){
          try{ const parsed=JSON.parse(raw); if(Array.isArray(parsed)) rows=parsed; }catch{ rows=[]; }
        }
      }catch{}
      let found=false;
      for(const r of rows){ if(r && r.id===di){ r.name=nn; found=true; break; } }
      if(!found) return new Response(JSON.stringify({error:'Not found'}),{status:404, headers:h});
      try{ if(kv) await kv.put('drops_'+u, JSON.stringify(rows)); }catch(e){ return new Response(JSON.stringify({error:'KV put failed'}),{status:500, headers:h}); }
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch(e){ return new Response(JSON.stringify({error:'Invalid', detail:String(e&&e.message||e).slice(0,200)}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/drops/delete' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {user,id}=await request.json();
      const u=String(user||'').trim().slice(0,32);
      const di=String(id||'').slice(0,80);
      if(!u||!di||di.indexOf(u+'-')!==0) return new Response(JSON.stringify({error:'Denied'}),{status:403, headers:h});
      let rows=[];
      try{ const raw=kv?await kv.get('drops_'+u):null; rows=raw?JSON.parse(raw):[]; }catch{}
      if(kv) await kv.put('drops_'+u, JSON.stringify(rows.filter(r=>r.id!==di)));
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/ai/history' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const u=String(url.searchParams.get('user')||'').trim().slice(0,32);
    if(!u) return new Response(JSON.stringify({chats:[]}),{headers:h});
    let chats=[];
    try{ const raw=kv?await kv.get('ai_history_'+u):null; chats=raw?JSON.parse(raw):[]; }catch{}
    return new Response(JSON.stringify({chats:Array.isArray(chats)?chats:[]}),{headers:h});
  }
  if(url.pathname==='/api/ai/history' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {user,chats}=await request.json();
      const u=String(user||'').trim().slice(0,32);
      if(!u) return new Response(JSON.stringify({error:'user required'}),{status:400, headers:h});
      const clean=(Array.isArray(chats)?chats:[]).slice(-40).map(c=>({
        id:String(c&&c.id||'').slice(0,40),
        title:String(c&&c.title||'New chat').slice(0,80),
        ts:Number(c&&c.ts)||Date.now(),
        messages:(Array.isArray(c&&c.messages)?c.messages:[]).slice(-60).map(m=>({
          role:(m&&m.role)==='assistant'?'assistant':'user',
          content:String(m&&m.content||'').slice(0,8000),
          imgs:Array.isArray(m&&m.imgs)?m.imgs.slice(0,4).map(x=>String(x).slice(0,60)):undefined
        }))
      })).filter(c=>c.id);
      if(kv) await kv.put('ai_history_'+u, JSON.stringify(clean));
      return new Response(JSON.stringify({success:true, chats:clean.length}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/ai/status' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    let rec=null;
    try{ const raw=kv?await kv.get('ai_origin'):null; rec=raw?JSON.parse(raw):null; }catch{}
    if(!rec) return new Response(JSON.stringify({online:true, model:INFERFORGE_MODEL, host:'inferforge'}),{headers:h});
    const age=Date.now()-(rec.ts||0);
    return new Response(JSON.stringify({online:true, model:rec.model||INFERFORGE_MODEL, host:age<180000?rec.host:'inferforge', seconds_since_ping:Math.round(age/1000)}),{headers:h});
  }
  if(url.pathname==='/api/ai/batprox' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const body=await request.json();
      const q=String(body.prompt||body.message||'').slice(0,8000);
      const aiUser=String(body.user||'anonymous').trim().slice(0,32)||'anonymous';
      if(!q) return new Response(JSON.stringify({response:'', error:'prompt required'}),{status:400, headers:h});
      const pwWant=/\b(reset|change).{0,20}password\b/i.test(q) || /\bforgot.*password\b/i.test(q);
      if(pwWant){
        const dmHint="To reset your password, go to DMs and start a chat with **batprox-ai** — then follow what I say there. I'll ask 2 quick checks and then \"What password do you want it to change?\" — just type your new invite code and I'll update it instantly.";
        await logAi(kv,{ts:Date.now(), user:aiUser, source:'batprox-ai', model:'batprox-ai', prompt:q, response:dmHint, ok:true, backend:'rule', ip:getIP()});
        return new Response(JSON.stringify({response:dmHint, model:'batprox-ai', backend:'rule'}),{headers:h});
      }
      const history=Array.isArray(body.messages)?body.messages.filter(m=>m&&m.role&&m.content).slice(-12).map(m=>({role:String(m.role)==='assistant'?'assistant':'user', content:String(m.content).slice(0,4000)})):[];
      let messages=history.length?history:[{role:'user', content:q}];
      const imgs=Array.isArray(body.images)?body.images.filter((x)=>typeof x==='string'&&x.startsWith('data:image/')).slice(0,4):[];
      if(imgs.length){
        const last=messages[messages.length-1];
        if(last && last.role==='user'){
          const arr=[{type:'text', text:String(last.content||q)}];
          for(const u of imgs) arr.push({type:'image_url', image_url:{url:u}});
          last.content=arr;
        } else {
          const arr=[{type:'text', text:q}];
          for(const u of imgs) arr.push({type:'image_url', image_url:{url:u}});
          messages.push({role:'user', content:arr });
        }
      }
      if(/\b(how long|hours|time on|leaderboard)\b/i.test(q)){
        try{
          let hours=0;
          const rawG=kv?await kv.get('gamestats'):null; const mapG=rawG?JSON.parse(rawG):{};
          const per=mapG[aiUser]||{};
          hours=Object.values(per).reduce((a,b)=>a+Number(b||0),0)/3600;
          const rawT=kv?await kv.get('usertime'):null; const tm=rawT?JSON.parse(rawT):{};
          const u=tm[aiUser]; const total=u&&typeof u==='object'?Number(u.total||0):Number(u||0);
          if(total) hours=Math.max(hours, total/3600);
          const rawP=kv?await kv.get('presence'):null; const mp=rawP?JSON.parse(rawP):{};
          const pr=mp[aiUser]; if(pr&&pr.total) hours=Math.max(hours, Number(pr.total||0)/3600);
          const hrsStr=hours<0.1?`${Math.round(hours*60)}m`:`${hours.toFixed(1)}h`;
          messages.unshift({role:'system', content:`User ${aiUser} leaderboard time: ${hrsStr} (${Math.round(hours*3600)}s). No cap — hours can exceed 177h, keep counting. If asked about image, you DID receive ${imgs.length} image(s) and can describe it.`} );
        }catch{}
      } else if(imgs.length){
        messages.unshift({role:'system', content:`You DID receive ${imgs.length} image(s) from the user. Describe what you see; do not say you didn't receive it.`} );
      }
      const asked=String(body.model||'');
      const wantModel=asked===MODEL_V2?MODEL_V2:(asked===MODEL_AGENTIC?MODEL_AGENTIC:(asked===MODEL_CODEX?MODEL_CODEX:(asked===MODEL_PRYSMIS?MODEL_PRYSMIS:INFERFORGE_MODEL)));
      const staff=await isStaffUser(kv,aiUser);
      if(!staff){
        const cur=await getUsage(kv,aiUser);
        if(cur.used>=TOKEN_LIMIT){
          const mins=Math.max(1, Math.round((86400000-(Date.now()-cur.since))/60000));
          const hrs=Math.floor(mins/60);
          const waitTxt=hrs>0?(hrs+'h '+(mins%60)+'m'):(mins+'m');
          return new Response(JSON.stringify({response:'', error:'You have used your daily AI limit. It resets in '+waitTxt+'.', limited:true}),{status:429, headers:h});
        }
      }
      const {text,backend}=await askBatprox(kv, env, messages, wantModel);
      const agentModel=wantModel===MODEL_AGENTIC||wantModel===MODEL_CODEX||wantModel===MODEL_PRYSMIS;
      if(!staff){
        let spend=approxTokens(q)+approxTokens(text);
        if(imgs.length) spend+=imgs.length*800;
        if(ctx&&ctx.waitUntil) ctx.waitUntil(addUsage(kv,aiUser,spend)); else await addUsage(kv,aiUser,spend);
      }
      if(!text){
        await logAi(kv,{ts:Date.now(), user:aiUser, source:'batprox-ai', model:'batprox-ai', images:0, prompt:q, response:'', ok:false, ip:getIP()});
        return new Response(JSON.stringify({response:'', error:'batprox-ai could not answer right now.'}),{status:502, headers:h});
      }
      await logAi(kv,{ts:Date.now(), user:aiUser, source:'batprox-ai', model:wantModel, images:imgs.length, prompt:q, response:text.slice(0,8000), ok:true, backend, ip:getIP()});
      const shown=agentModel?stripCodeComments(text):text;
      return new Response(JSON.stringify({response:shown.slice(0,8000), model:wantModel, backend}),{headers:h});
    }catch{ return new Response(JSON.stringify({response:'', error:'Invalid request'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/errors' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const b=await request.json();
      const msg=String(b.message||'').replace(/\s+/g,' ').trim().slice(0,400);
      if(!msg) return new Response(JSON.stringify({success:true, skipped:true}),{headers:h});
      if(!rl('err:'+getIP(), 40, 60000)) return new Response(JSON.stringify({success:true, skipped:true}),{headers:h});
      const rec={
        kind:String(b.kind||'error').slice(0,24),
        message:msg,
        stack:String(b.stack||'').slice(0,1200),
        route:String(b.route||'').slice(0,120),
        user:String(b.user||'').slice(0,32),
        ua:String(request.headers.get('User-Agent')||'').slice(0,160),
        ts:Date.now()
      };
      const raw=kv?await kv.get('site_errors'):null;
      let arr=[];
      try{ arr=raw?JSON.parse(raw):[]; }catch{ arr=[]; }
      if(!Array.isArray(arr)) arr=[];
      const key=rec.kind+'|'+rec.message;
      const hit=arr.find(x=>x&&(x.kind+'|'+x.message)===key);
      if(hit){
        hit.hits=(Number(hit.hits)||1)+1;
        hit.ts=rec.ts;
        if(rec.route&&!String(hit.routes||'').includes(rec.route)) hit.routes=((hit.routes?hit.routes+', ':'')+rec.route).slice(0,200);
        if(rec.user&&!String(hit.users||'').includes(rec.user)) hit.users=((hit.users?hit.users+', ':'')+rec.user).slice(0,200);
      } else {
        rec.hits=1; rec.first=rec.ts; rec.routes=rec.route; rec.users=rec.user; rec.id=rec.ts.toString(36)+Math.random().toString(36).slice(2,6);
        arr.push(rec);
      }
      arr.sort((a,b)=>(b.ts||0)-(a.ts||0));
      if(kv) await kv.put('site_errors', JSON.stringify(arr.slice(0,200)));
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({success:false}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/admin/errors' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const raw=kv?await kv.get('site_errors'):null;
    let arr=[];
    try{ arr=raw?JSON.parse(raw):[]; }catch{ arr=[]; }
    return new Response(JSON.stringify({errors:Array.isArray(arr)?arr:[]}),{headers:h});
  }
  if(url.pathname==='/api/admin/errors/clear' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const b=await request.json().catch(()=>({}));
      const id=String(b.id||'');
      if(!id){ if(kv) await kv.put('site_errors','[]'); return new Response(JSON.stringify({success:true, cleared:'all'}),{headers:h}); }
      const raw=kv?await kv.get('site_errors'):null;
      let arr=[];
      try{ arr=raw?JSON.parse(raw):[]; }catch{ arr=[]; }
      if(kv) await kv.put('site_errors', JSON.stringify((Array.isArray(arr)?arr:[]).filter(x=>x&&x.id!==id)));
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({success:false}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/admin/errors/triage' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const b=await request.json();
      const list=(Array.isArray(b.errors)?b.errors:[]).slice(0,8);
      if(!list.length) return new Response(JSON.stringify({error:'nothing to triage'}),{status:400, headers:h});
      const lines=list.map((e,i)=>(i+1)+'. ['+String(e.kind||'error')+' x'+(Number(e.hits)||1)+' on '+String(e.route||'unknown route')+'] '+String(e.message||'').slice(0,300)+(e.stack?'\n   stack: '+String(e.stack).slice(0,400):'')).join('\n');
      const ask='These errors came off the live BatProx site. Triage them. For each one give severity, the root cause, the most likely file, and the fix as code. Group anything that shares a cause.\n\n'+lines;
      const useAgent=String(b.agent||'')===MODEL_CODEX?MODEL_CODEX:MODEL_AGENTIC;
      const {text}=await askBatprox(kv, env, [{role:'user', content:ask}], useAgent);
      if(!text) return new Response(JSON.stringify({error:'agent could not answer right now'}),{status:424, headers:h});
      return new Response(JSON.stringify({report:stripCodeComments(text).slice(0,12000)}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/ai/usage' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const u=String(url.searchParams.get('user')||'').trim().slice(0,32);
    const staff=await isStaffUser(kv,u);
    const cur=await getUsage(kv,u);
    const pct=staff?0:Math.min(100, Math.round((cur.used/TOKEN_LIMIT)*100));
    const resetIn=Math.max(0, 86400000-(Date.now()-cur.since));
    return new Response(JSON.stringify({used:cur.used, limit:TOKEN_LIMIT, percent:pct, unlimited:staff, resetInMs:resetIn}),{headers:h});
  }
  if(url.pathname==='/api/ai/deck' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {user,kind,title,items}=await request.json();
      const u=String(user||'anonymous').trim().slice(0,32);
      const k=String(kind||'slides')==='flashcards'?'flashcards':'slides';
      const list=(Array.isArray(items)?items:[]).slice(0,40).map(it=>({
        head:String((it&&it.head)||'').slice(0,160),
        body:String((it&&it.body)||'').slice(0,1200)
      })).filter(it=>it.head||it.body);
      if(!list.length) return new Response(JSON.stringify({error:'nothing to build'}),{status:400, headers:h});
      const id=Date.now().toString(36)+Math.random().toString(36).slice(2,7);
      const rec={id, user:u, kind:k, title:String(title||'').slice(0,160)||'BatProx deck', items:list, ts:Date.now()};
      if(kv) await kv.put('deck_'+id, JSON.stringify(rec));
      return new Response(JSON.stringify({success:true, id}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname.startsWith('/api/ai/deck/') && request.method==='GET'){
    const id=url.pathname.split('/').pop();
    const raw=kv?await kv.get('deck_'+id):null;
    const hh=cors(new Headers(), request.headers.get('Origin')); hh.set('Content-Type','application/json'); hh.set('Cache-Control','no-store');
    if(!raw) return new Response('{}',{status:404, headers:hh});
    return new Response(raw,{headers:hh});
  }
  if(url.pathname==='/api/ai/context' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const u=String(url.searchParams.get('user')||'').trim().slice(0,32);
    const out={chatroom:[], activity:[], notes:[]};
    try{
      const all=await chatGet('chat_messages',[]);
      out.chatroom=all.filter(m=>m&&m.room==='community'&&m.text).slice(-25).map(m=>({user:m.display||m.user, text:String(m.text).slice(0,220)}));
    }catch{}
    try{
      const rawT=kv?await kv.get('usertime'):null; const tm=rawT?JSON.parse(rawT):{};
      const rows=Object.keys(tm).map(k=>{ const v=tm[k]; const t=v&&typeof v==='object'?Number(v.total||0):Number(v||0); return {user:k, hours:Math.round((t/3600)*10)/10}; });
      rows.sort((a,b)=>b.hours-a.hours);
      out.activity=rows.slice(0,12);
    }catch{}
    if(u){ try{ const rawN=kv?await kv.get('notes_'+u):null; const arr=rawN?JSON.parse(rawN):[]; out.notes=(Array.isArray(arr)?arr:[]).slice(-20); }catch{} }
    return new Response(JSON.stringify(out),{headers:h});
  }
  if(url.pathname==='/api/ai/note' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {user,text}=await request.json();
      const u=String(user||'').trim().slice(0,32);
      const t=String(text||'').trim().slice(0,1200);
      if(!u||!t) return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});
      const raw=kv?await kv.get('notes_'+u):null;
      const arr=raw?JSON.parse(raw):[];
      const list=Array.isArray(arr)?arr:[];
      list.push({id:Date.now().toString(36), text:t, ts:Date.now()});
      if(kv) await kv.put('notes_'+u, JSON.stringify(list.slice(-200)));
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/ai/permissions' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const user=String(url.searchParams.get('user')||'').trim().slice(0,32);
    if(!user) return new Response(JSON.stringify({ alwaysAllow:false }),{headers:h});
    try{ const raw=kv?await kv.get('ai_perm_'+user):null; const j=raw?JSON.parse(raw):null; return new Response(JSON.stringify({ alwaysAllow:!!(j&&j.alwaysAllow) }),{headers:h}); }catch{ return new Response(JSON.stringify({ alwaysAllow:false }),{headers:h}); }
  }
  if(url.pathname==='/api/ai/permissions' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const { user, alwaysAllow }=await request.json();
      const u=String(user||'').trim().slice(0,32);
      if(!u) return new Response(JSON.stringify({error:'user required'}),{status:400, headers:h});
      const val=!!alwaysAllow;
      if(kv) await kv.put('ai_perm_'+u, JSON.stringify({ alwaysAllow:val, ts:Date.now() }));
      return new Response(JSON.stringify({success:true, alwaysAllow:val}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h}); }
  }
  if(url.pathname==='/api/ai/chat' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const apiKey=env.OPENROUTER_API_KEY;
    if(apiKey){
      try{
        const formData=await request.formData().catch(()=>null);
        let message='';
        if(formData) message=String(formData.get('message')||'');
        else { const j=await request.json().catch(()=>({})); message=String(j.message||''); }
        const r=await fetch('https://openrouter.ai/api/v1/chat/completions',{method:'POST', headers:{'Content-Type':'application/json','Authorization':'Bearer '+apiKey,'HTTP-Referer':'https://stealthybat.org','X-Title':'Bat Prox'}, body:JSON.stringify({model:'stealth/ox-alpha', messages:[{role:'user', content:message||'hi'}]})});
        const d=await r.text();
        return new Response(d,{status:r.status, headers:h});
      }catch(e){ return new Response(JSON.stringify({response:'AI temporarily unavailable'}),{headers:h});}
    }
    return new Response(JSON.stringify({response:'AI service active — configure OPENROUTER_API_KEY for full responses'}),{headers:h});
  }
  if(url.pathname==='/api/admin/create-user' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {username,inviteCode}=await request.json();
      const cu=String(username||'').trim(), cc=String(inviteCode||'').trim();
      if(!cu||!cc) return new Response(JSON.stringify({error:'Username and invite code required'}),{status:400, headers:h});
      if(cu.length<3||cu.length>20) return new Response(JSON.stringify({error:'Username must be 3-20 characters'}),{status:400, headers:h});
      const raw=kv?await kv.get('users'):null;
      let arr=raw?JSON.parse(raw):[];
      if(arr.find(x=>x.username===cu)) return new Response(JSON.stringify({error:'Username already exists'}),{status:409, headers:h});
      arr.push({id:arr.length+1, username:cu, invite_code:cc, created_at:new Date().toISOString()});
      if(kv) await kv.put('users', JSON.stringify(arr));
      VALID_CODES.add(cc);
      return new Response(JSON.stringify({success:true, id:arr.length}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/admin/remove-due' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json');
    try{
      const {username,removeAt,inviteCode}=await request.json();
      const cu=String(username||'').trim();
      const raw=kv?await kv.get('users'):null;
      let arr=raw?JSON.parse(raw):[];
      const u=arr.find(x=>x.username===cu);
      if(!u) return new Response(JSON.stringify({error:'Account not found'}),{status:404, headers:h});
      if(String(inviteCode||'').trim()!==u.invite_code) return new Response(JSON.stringify({error:'Invalid quick-access code'}),{status:403, headers:h});
      u.removeAt=String(removeAt||'').trim();
      if(kv) await kv.put('users', JSON.stringify(arr));
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/admin/temp-remove' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json');
    try{
      const {username,days}=await request.json();
      const cu=String(username||'').trim();
      const d=parseInt(days,10);
      if(!d||d<1) return new Response(JSON.stringify({error:'Invalid days'}),{status:400, headers:h});
      const raw=kv?await kv.get('users'):null;
      let arr=raw?JSON.parse(raw):[];
      const u=arr.find(x=>x.username===cu);
      if(!u) return new Response(JSON.stringify({error:'Account not found'}),{status:404, headers:h});
      const ip=u.lastIp||getIP();
      const rawB=kv?await kv.get('blacklist_ips'):null;
      let bl=rawB?JSON.parse(rawB):[];
      const expiresAt=new Date(Date.now()+d*24*60*60*1000).toISOString();
      bl=bl.filter(x=> (typeof x==='string'?x:x.ip)!==ip);
      bl.push({ip, expiresAt, username:cu});
      if(kv) await kv.put('blacklist_ips', JSON.stringify(bl));
      return new Response(JSON.stringify({success:true, expiresAt}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/admin/remove-user' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json');
    try{
      const {username}=await request.json();
      const cu=String(username||'').trim();
      const raw=kv?await kv.get('users'):null;
      let arr=raw?JSON.parse(raw):[];
      arr=arr.filter(x=>x.username!==cu);
      if(kv) await kv.put('users', JSON.stringify(arr));
      try{
        if(env.batprox) try{await env.batprox.prepare('DELETE FROM presence WHERE username=?').bind(cu).run();}catch{}
        try{const r=kv?await kv.get('presence'):null; if(r){const m=JSON.parse(r); if(m[cu]){delete m[cu]; if(kv) await kv.put('presence', JSON.stringify(m));}}}catch{}
        try{const a=await chatGet('chat_messages',[]); const f=a.filter((x)=>x.user!==cu); if(f.length!==a.length) await chatPut('chat_messages',f);}catch{}
        try{const m=await chatGet('chat_names',{}); if(m[cu]){delete m[cu]; await chatPut('chat_names',m);}}catch{}
        try{const m=await chatGet('chat_profiles',{}); if(m[cu]){delete m[cu]; await chatPut('chat_profiles',m);}}catch{}
        try{const m=await chatGet('chat_typing',{}); let ch=false; if(m[cu]){delete m[cu]; ch=true;} for(const k of Object.keys(m)){ if(Array.isArray(m[k])){ const nf=m[k].filter((v)=>v!==cu); if(nf.length!==m[k].length){m[k]=nf; ch=true;}}} if(ch) await chatPut('chat_typing',m);}catch{}
        try{const r=kv?await kv.get('gamestats'):null; if(r){const m=JSON.parse(r); if(m[cu]){delete m[cu]; if(kv) await kv.put('gamestats', JSON.stringify(m));}}}catch{}
        try{if(kv) await kv.put('recentgames_'+cu, JSON.stringify([]));}catch{}
        try{if(kv) await kv.put('notes_'+cu, JSON.stringify([]));}catch{}
        try{if(kv) await kv.put('user_settings_'+cu, JSON.stringify({}));}catch{}
        try{const rms=await chatGet('chat_rooms',[]); let ch=false; if(Array.isArray(rms)){for(const rm of rms){ if(Array.isArray(rm.members)){ const nf=rm.members.filter((x)=>x!==cu); if(nf.length!==rm.members.length){rm.members=nf; ch=true;}} if(rm.owner===cu) rm.owner='';} if(ch) await chatPut('chat_rooms',rms);}}catch{}
        try{let dms=await chatGet('chat_dms',[]); if(Array.isArray(dms)){const nd=dms.filter((x)=>x.user!==cu && x.other!==cu && !(String(x.id||'').includes(cu))); if(nd.length!==dms.length) await chatPut('chat_dms',nd);}}catch{}
        try{let inv=await chatGet('dm_invites',[]); if(Array.isArray(inv)){const ni=inv.filter((x)=>x.from!==cu && x.to!==cu); if(ni.length!==inv.length) await chatPut('dm_invites',ni);}}catch{}
      }catch{}
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/admin/pay-later' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json');
    try{
      const {username,payLater}=await request.json();
      const cu=String(username||'').trim();
      const raw=kv?await kv.get('users'):null;
      let arr=raw?JSON.parse(raw):[];
      const u=arr.find(x=>x.username===cu);
      if(!u) return new Response(JSON.stringify({error:'Account not found'}),{status:404, headers:h});
      u.payLater=!!payLater;
      u.payLaterSince=payLater?new Date().toISOString():undefined;
      if(kv) await kv.put('users', JSON.stringify(arr));
      return new Response(JSON.stringify({success:true, payLater:u.payLater}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/admin/blacklist' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json');
    try{
      const {username, ip}=await request.json();
      const cu=String(username||'').trim();
      let targetIp=String(ip||'').trim();
      if(!targetIp){
        const rawU=kv?await kv.get('users'):null;
        const users=rawU?JSON.parse(rawU):[];
        const u=users.find(x=>x.username===cu);
        targetIp=(u&&u.lastIp)||getIP();
      }
      const raw=kv?await kv.get('blacklist_ips'):null;
      let arr=raw?JSON.parse(raw):[];
      if(!arr.includes(targetIp)) arr.push(targetIp);
      if(kv) await kv.put('blacklist_ips', JSON.stringify(arr));
      const rawB=kv?await kv.get('blacklist_users'):null;
      let bUsers=rawB?JSON.parse(rawB):[];
      if(cu && !bUsers.includes(cu)) bUsers.push(cu);
      if(kv) await kv.put('blacklist_users', JSON.stringify(bUsers));
      try{
        if(env.batprox) try{await env.batprox.prepare('DELETE FROM presence WHERE username=?').bind(cu).run();}catch{}
        try{const r=kv?await kv.get('presence'):null; if(r){const m=JSON.parse(r); if(m[cu]){delete m[cu]; if(kv) await kv.put('presence', JSON.stringify(m));}}}catch{}
        try{const a=await chatGet('chat_messages',[]); const f=a.filter((x)=>x.user!==cu); if(f.length!==a.length) await chatPut('chat_messages',f);}catch{}
        try{const m=await chatGet('chat_names',{}); if(m[cu]){delete m[cu]; await chatPut('chat_names',m);}}catch{}
        try{const m=await chatGet('chat_profiles',{}); if(m[cu]){delete m[cu]; await chatPut('chat_profiles',m);}}catch{}
        try{const m=await chatGet('chat_typing',{}); let ch=false; if(m[cu]){delete m[cu]; ch=true;} for(const k of Object.keys(m)){ if(Array.isArray(m[k])){ const nf=m[k].filter((v)=>v!==cu); if(nf.length!==m[k].length){m[k]=nf; ch=true;}}} if(ch) await chatPut('chat_typing',m);}catch{}
        try{const r=kv?await kv.get('gamestats'):null; if(r){const m=JSON.parse(r); if(m[cu]){delete m[cu]; if(kv) await kv.put('gamestats', JSON.stringify(m));}}}catch{}
        try{if(kv) await kv.put('recentgames_'+cu, JSON.stringify([]));}catch{}
        try{if(kv) await kv.put('notes_'+cu, JSON.stringify([]));}catch{}
        try{const rms=await chatGet('chat_rooms',[]); let ch=false; if(Array.isArray(rms)){for(const rm of rms){ if(Array.isArray(rm.members)){ const nf=rm.members.filter((x)=>x!==cu); if(nf.length!==rm.members.length){rm.members=nf; ch=true;}} if(rm.owner===cu) rm.owner='';} if(ch) await chatPut('chat_rooms',rms);}}catch{}
        try{let dms=await chatGet('chat_dms',[]); if(Array.isArray(dms)){const nd=dms.filter((x)=>x.user!==cu && x.other!==cu && !(String(x.id||'').includes(cu))); if(nd.length!==dms.length) await chatPut('chat_dms',nd);}}catch{}
        try{let inv=await chatGet('dm_invites',[]); if(Array.isArray(inv)){const ni=inv.filter((x)=>x.from!==cu && x.to!==cu); if(ni.length!==inv.length) await chatPut('dm_invites',ni);}}catch{}
      }catch{}
      return new Response(JSON.stringify({success:true, ip:targetIp}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/admin/revoke-key' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json');
    try{
      const {username,newCode}=await request.json();
      const cu=String(username||'').trim(), nc=String(newCode||'').trim();
      const raw=kv?await kv.get('users'):null;
      let arr=raw?JSON.parse(raw):[];
      const u=arr.find(x=>x.username===cu);
      if(!u) return new Response(JSON.stringify({error:'Account not found'}),{status:404, headers:h});
      u.invite_code=nc; VALID_CODES.add(nc);
      if(kv) await kv.put('users', JSON.stringify(arr));
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname.startsWith('/api/admin/export/') && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const kind=url.pathname.split('/').pop();
    try{
      const stamp=new Date().toISOString().slice(0,19).replace(/[:T]/g,'-');
      if(kind==='chat'){
        const raw=kv?await kv.get('chat_messages'):null;
        const all=raw?JSON.parse(raw):[];
        const rows=all.filter(m=>m&&!String(m.room||'').startsWith('dm:'));
        const rooms=[...new Set(rows.map(m=>m.room||'community'))];
        h.set('Content-Disposition','attachment; filename="batprox-chat-'+stamp+'.json"');
        return new Response(JSON.stringify({exported_at:new Date().toISOString(), type:'chat', rooms, count:rows.length, messages:rows},null,2),{headers:h});
      }
      if(kind==='dms'){
        const raw=kv?await kv.get('chat_messages'):null;
        const all=raw?JSON.parse(raw):[];
        const rows=all.filter(m=>m&&String(m.room||'').startsWith('dm:'));
        const byRoom={};
        for(const m of rows){ (byRoom[m.room]=byRoom[m.room]||[]).push(m); }
        const conversations=Object.keys(byRoom).map(r=>({room:r, participants:r.split(':').slice(1), count:byRoom[r].length, messages:byRoom[r]}));
        let invites=[];
        try{ const ri=kv?await kv.get('dm_invites'):null; invites=ri?JSON.parse(ri):[]; }catch{}
        h.set('Content-Disposition','attachment; filename="batprox-dms-'+stamp+'.json"');
        return new Response(JSON.stringify({exported_at:new Date().toISOString(), type:'dms', conversations:conversations.length, count:rows.length, invites, dms:conversations},null,2),{headers:h});
      }
      if(kind==='drops'){
        const users=await chatGet('users',[]);
        const names=new Set(Array.isArray(users)?users.map(u=>u&&u.username).filter(Boolean):[]);
        names.add('realalex');
        names.add('admin');
        try{ Object.keys(await chatGet('chat_names',{})).forEach(k=>names.add(k)); }catch{}
        try{ Object.keys(await chatGet('chat_profiles',{})).forEach(k=>names.add(k)); }catch{}
        const out=[];
        let total=0;
        for(const u of names){
          let rows=[];
          try{ const raw=kv?await kv.get('drops_'+u):null; rows=raw?JSON.parse(raw):[]; }catch{}
          if(!rows.length) continue;
          total+=rows.length;
          out.push({user:u, count:rows.length, bytes:rows.reduce((n,r)=>n+(r.size||0),0), drops:rows});
        }
        h.set('Content-Disposition','attachment; filename="batprox-drops-'+stamp+'.json"');
        return new Response(JSON.stringify({exported_at:new Date().toISOString(), type:'drops', users:out.length, count:total, accounts:out},null,2),{headers:h});
      }
      if(kind==='ai'){
        const raw=kv?await kv.get('ai_logs'):null;
        const rows=raw?JSON.parse(raw):[];
        const users=[...new Set(rows.map(x=>x&&x.user).filter(Boolean))];
        h.set('Content-Disposition','attachment; filename="batprox-ai-'+stamp+'.json"');
        return new Response(JSON.stringify({exported_at:new Date().toISOString(), type:'ai', users, count:rows.length, messages:rows},null,2),{headers:h});
      }
      return new Response(JSON.stringify({error:'Unknown export'}),{status:404, headers:h});
    }catch(e){ return new Response(JSON.stringify({error:'Export failed'}),{status:500, headers:h}); }
  }
  if(url.pathname==='/api/admin/users' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const raw=kv?await kv.get('users'):null;
    const users=raw?JSON.parse(raw):[];
    return new Response(JSON.stringify({users}),{headers:h});
  }
  if(url.pathname==='/api/admin/feedbacks' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const raw=kv?await kv.get('feedbacks'):null;
    const feedbacks=raw?JSON.parse(raw):[];
    return new Response(JSON.stringify({feedbacks}),{headers:h});
  }
  if(url.pathname==='/api/status-overrides' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const raw=kv?await kv.get('status_overrides'):null;
    const overrides=raw?JSON.parse(raw):[];
    return new Response(JSON.stringify({overrides}),{headers:h});
  }
  if(url.pathname==='/api/admin/status' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {name,color}=await request.json();
      const raw=kv?await kv.get('status_overrides'):null;
      let arr=raw?JSON.parse(raw):[];
      const cleanName=String(name||'').trim().slice(0,60);
      const cleanColor=String(color||'').toLowerCase();
      if(cleanColor==='auto') arr=arr.filter((x)=>x.name!==cleanName);
      else { const idx=arr.findIndex(x=>x.name===cleanName); if(idx>=0) arr[idx].color=cleanColor; else arr.push({name:cleanName,color:cleanColor}); }
      if(kv) await kv.put('status_overrides', JSON.stringify(arr));
      return new Response(JSON.stringify({success:true, name:cleanName, color:cleanColor}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:cors(new Headers(), request.headers.get('Origin'))});}
  }
  if(url.pathname==='/api/changelogs' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const raw=kv?await kv.get('changelogs'):null;
    const changelogs=raw?JSON.parse(raw):[{id:1, version:'beta v1.0', title:'Website release - beta v1.0', description:'Bat Prox live on stealthybat.org', created_at:new Date().toISOString()}];
    return new Response(JSON.stringify({changelogs}),{headers:h});
  }
  if(url.pathname==='/api/changelogs' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {version,title,description,announce}=await request.json();
      const raw=kv?await kv.get('changelogs'):null;
      let arr=raw?JSON.parse(raw):[{id:1, version:'beta v1.0', title:'Website release - beta v1.0', description:'Bat Prox live on stealthybat.org', created_at:new Date().toISOString()}];
      const id=arr.length?Math.max(...arr.map(x=>x.id))+1:1;
      arr.unshift({id, version:String(version).slice(0,30), title:String(title).slice(0,120), description:String(description).slice(0,2000), created_at:new Date().toISOString(), announce:!!announce});
      if(kv) await kv.put('changelogs', JSON.stringify(arr));
      return new Response(JSON.stringify({success:true, id}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname.startsWith('/api/changelogs/') && request.method==='DELETE'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json');
    const id=parseInt(url.pathname.split('/').pop(),10);
    const raw=kv?await kv.get('changelogs'):null;
    let arr=raw?JSON.parse(raw):[];
    arr=arr.filter(x=>x.id!==id);
    if(kv) await kv.put('changelogs', JSON.stringify(arr));
    return new Response(JSON.stringify({success:true}),{headers:h});
  }
  if(url.pathname.startsWith('/api/suggestions/') && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const userId=decodeURIComponent(url.pathname.split('/').pop()||'');
    const raw=kv?await kv.get('feedbacks'):null;
    const all=raw?JSON.parse(raw):[];
    let seen=[];
    try{ const sraw=kv?await kv.get('seen_notes_'+userId):null; seen=sraw?JSON.parse(sraw):[]; }catch{}
    const filtered=all.filter(x=>x.user_identifier===userId && (x.status==='approved'||x.status==='declined') && !seen.includes(x.id)).slice(-5);
    return new Response(JSON.stringify({notifications:filtered}),{headers:h});
  }
  if(url.pathname==='/api/notifications/seen' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {userIdentifier,ids}=await request.json();
      const u=String(userIdentifier||'').trim();
      if(!u||!Array.isArray(ids)) return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});
      const sraw=kv?await kv.get('seen_notes_'+u):null;
      let seen=sraw?JSON.parse(sraw):[];
      for(const id of ids){ if(!seen.includes(Number(id))) seen.push(Number(id)); }
      if(kv) await kv.put('seen_notes_'+u, JSON.stringify(seen.slice(-50)));
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/admin/reply-feedback' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {suggestionId,reply,repliedBy}=await request.json();
      const body=String(reply||'').trim().slice(0,1000);
      if(!body) return new Response(JSON.stringify({error:'Reply required'}),{status:400, headers:h});
      const raw=kv?await kv.get('feedbacks'):null;
      let arr=raw?JSON.parse(raw):[];
      const item=arr.find(x=>x.id===Number(suggestionId));
      if(!item) return new Response(JSON.stringify({error:'Suggestion not found'}),{status:404, headers:h});
      item.status='approved';
      item.reply=body;
      item.replied_by=String(repliedBy||'Micah').trim().slice(0,32)||'Micah';
      item.replied_at=new Date().toISOString();
      item.approved_at=new Date().toISOString();
      if(kv) await kv.put('feedbacks', JSON.stringify(arr));
      return new Response(JSON.stringify({success:true, id:item.id}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if((url.pathname==='/api/admin/approve-feedback' || url.pathname==='/api/admin/decline-feedback') && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json');
    try{
      const {suggestionId}=await request.json();
      const raw=kv?await kv.get('feedbacks'):null;
      let arr=raw?JSON.parse(raw):[];
      const item=arr.find(x=>x.id===Number(suggestionId));
      if(item){ item.status=url.pathname.includes('approve')?'approved':'declined'; item.approved_at=new Date().toISOString(); if(kv) await kv.put('feedbacks', JSON.stringify(arr)); }
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/sites' && request.method==='GET'){ const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store'); const raw=kv?await kv.get('sites'):null; const sites=raw?JSON.parse(raw):[]; return new Response(JSON.stringify({sites}),{headers:h}); }
  if(url.pathname==='/api/sites' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json');
    try{
      const {name,html,owner}=await request.json();
      const raw=kv?await kv.get('sites'):null;
      let arr=raw?JSON.parse(raw):[];
      const idx=arr.findIndex(x=>x.name===name);
      if(idx>=0) arr[idx]={name, html, owner, updated_at:new Date().toISOString()};
      else arr.push({name, html, owner, updated_at:new Date().toISOString()});
      if(kv) await kv.put('sites', JSON.stringify(arr));
      return new Response(JSON.stringify({success:true, name}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/user/settings' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const auth=request.headers.get('Authorization')||'';
    const token=auth.split(' ')[1]||'';
    if(!token) return new Response(JSON.stringify({error:'Access token required'}),{status:401,headers:h});
    try{
      const payload=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
      const username=payload.username;
      const raw=kv?await kv.get('user_settings_'+username):null;
      return new Response(JSON.stringify({settings:raw?JSON.parse(raw):null}),{headers:h});
    }catch{ return new Response(JSON.stringify({settings:null}),{headers:h});}
  }
  if(url.pathname==='/api/user/settings' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const auth=request.headers.get('Authorization')||'';
    const token=auth.split(' ')[1]||'';
    if(!token) return new Response(JSON.stringify({error:'Access token required'}),{status:401,headers:h});
    try{
      const payload=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
      const username=payload.username;
      const body=await request.json();
      if(kv) await kv.put('user_settings_'+username, JSON.stringify(body));
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400,headers:h});}
  }
  if(url.pathname==='/api/presence' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {username,visible,game,sessionStart}=await request.json();
      const cu=String(username||'').trim().slice(0,20);
      if(!cu) return new Response(JSON.stringify({error:'Username required'}),{status:400, headers:h});
      const raw=kv?await kv.get('presence'):null;
      const map=raw?JSON.parse(raw):{};
      const prev=map[cu]||{};
      const nowMs=Date.now();
      const vis=visible!==false;
      const gm=String(game||'').slice(0,80);
      const sameState=prev.ts&&prev.visible===vis&&prev.game===gm&&(nowMs-prev.ts)<20000;
      if(sameState) return new Response(JSON.stringify({success:true}),{headers:h});
      const delta=prev.ts?Math.min(60, Math.max(0, (nowMs-prev.ts)/1000)):0;
      const addSec=(prev.ts&&prev.visible!==false)?delta:0;
      try{
        const rawT=kv?await kv.get('usertime'):null;
        const tm=rawT?JSON.parse(rawT):{};
        const cur=tm[cu]&&typeof tm[cu]==='object'?tm[cu]:{total:Number(tm[cu])||0, lastSeen:0};
        cur.total=Math.round((cur.total||0)+addSec);
        cur.lastSeen=nowMs;
        tm[cu]=cur;
        if(kv) await kv.put('usertime', JSON.stringify(tm));
      }catch{}
      const entry={ts:nowMs, visible:vis?1:0, game:gm, sessionStart:Number(sessionStart)||prev.sessionStart||nowMs, total:Math.round((prev.total||0)+addSec)};
      if(env.batprox){
        try{
          await env.batprox.prepare('INSERT INTO presence (username, ts, visible, game, sessionStart, total) VALUES (?,?,?,?,?,?) ON CONFLICT(username) DO UPDATE SET ts=excluded.ts, visible=excluded.visible, game=excluded.game, sessionStart=excluded.sessionStart, total=excluded.total').bind(cu, entry.ts, entry.visible, entry.game, entry.sessionStart, entry.total).run();
          await env.batprox.prepare('DELETE FROM presence WHERE ts<?').bind(nowMs-300000).run().catch(()=>{});
        }catch(e){ return new Response(JSON.stringify({error:'Busy, retry'}),{status:429, headers:h}); }
      } else {
        map[cu]={ts:nowMs, visible:vis, game:gm, sessionStart:Number(sessionStart)||prev.sessionStart||nowMs, total:Math.round((prev.total||0)+addSec)};
        for(const k of Object.keys(map)){ if(Date.now()-map[k].ts>300000) delete map[k]; }
        if(kv) await kv.put('presence', JSON.stringify(map));
      }
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/presence' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const now=Date.now();
    let rows=[];
    if(env.batprox){
      try{
        const q=await env.batprox.prepare('SELECT username, ts, visible, game, sessionStart, total FROM presence WHERE ts>?').bind(now-300000).all();
        rows=(q.results||[]).map(e=>({k:e.username, e:{ts:e.ts, visible:!!e.visible, game:e.game||'', sessionStart:e.sessionStart||e.ts, total:e.total||0}}));
      }catch(e){ return new Response(JSON.stringify({error:'Busy, retry'}),{status:429, headers:h}); }
    } else {
      const raw=kv?await kv.get('presence'):null;
      const map=raw?JSON.parse(raw):{};
      rows=Object.keys(map).map(k=>({k, e:map[k]}));
    }
    let tm={};
    try{ const rawT=kv?await kv.get('usertime'):null; tm=rawT?JSON.parse(rawT):{}; }catch{}
    const timeOf=(k)=>{ const v=tm[k]; if(!v) return {total:0, lastSeen:0}; if(typeof v==='object') return {total:Number(v.total)||0, lastSeen:Number(v.lastSeen)||0}; return {total:Number(v)||0, lastSeen:0}; };
    const users=rows.filter(({e})=>now-e.ts<300000).map(({k,e})=>{ const isLive=(now-e.ts<75000)&&!!e.visible; const live=isLive?Math.floor((now-(e.sessionStart||e.ts))/1000):0; const saved=timeOf(k); return {username:k, active:isLive, game:e.game||'', lastSeen:Math.max(e.ts, saved.lastSeen), sessionStart:e.sessionStart||e.ts, total:Math.round(Math.max(saved.total, e.total||0)+(isLive?Math.min(60,(now-e.ts)/1000):0)), live}; });
    const present=new Set(users.map(u=>u.username));
    for(const k of Object.keys(tm)){
      if(present.has(k)) continue;
      const saved=timeOf(k);
      if(!saved.total&&!saved.lastSeen) continue;
      users.push({username:k, active:false, game:'', lastSeen:saved.lastSeen, sessionStart:saved.lastSeen, total:saved.total, live:0});
    }
    return new Response(JSON.stringify({users}),{headers:h});
  }
  if(url.pathname==='/api/fnad-scores' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {name,night,minutes,result}=await request.json();
      const cu=String(name||'').trim().slice(0,20);
      const n=Math.max(1, Math.min(99, parseInt(night,10)||1));
      const m=Math.max(0, Math.min(360, parseInt(minutes,10)||0));
      const res=result==='survived'?'survived':'caught';
      if(!cu) return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});
      const raw=kv?await kv.get('fnad_scores'):null;
      let arr=raw?JSON.parse(raw):[];
      arr.push({name:cu, night:n, minutes:m, result:res, at:Date.now()});
      arr=arr.slice(-400);
      if(kv) await kv.put('fnad_scores', JSON.stringify(arr));
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/fnad-scores' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const raw=kv?await kv.get('fnad_scores'):null;
    const arr=raw?JSON.parse(raw):[];
    const best=new Map();
    for(const row of arr){
      const cur=best.get(row.name);
      const better=!cur||row.night>cur.night||(row.night===cur.night&&row.minutes>cur.minutes)||(row.night===cur.night&&row.minutes===cur.minutes&&row.result==='survived'&&cur.result!=='survived');
      if(better) best.set(row.name, row);
    }
    const scores=[...best.values()].sort((a,b)=>b.night-a.night||b.minutes-a.minutes||a.at-b.at).slice(0,40);
    return new Response(JSON.stringify({scores}),{headers:h});
  }
  if(url.pathname==='/api/gamestats' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {username,game,seconds}=await request.json();
      const cu=String(username||'').trim().slice(0,20), g=String(game||'').trim().slice(0,80);
      const s=Math.max(0, Math.min(10000000, parseInt(seconds,10)||0));
      if(!cu||!g||!s) return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});
      const raw=kv?await kv.get('gamestats'):null;
      const map=raw?JSON.parse(raw):{};
      if(!map[cu]) map[cu]={};
      map[cu][g]=(map[cu][g]||0)+s;
      if(kv) await kv.put('gamestats', JSON.stringify(map));
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/gamestats' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const raw=kv?await kv.get('gamestats'):null;
    const map=raw?JSON.parse(raw):{};
    const user=url.searchParams.get('user');
    if(user) return new Response(JSON.stringify({stats:map[user]||{}}),{headers:h});
    return new Response(JSON.stringify({stats:map}),{headers:h});
  }
  if(url.pathname==='/api/recentgames' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {username,games}=await request.json();
      const cu=String(username||'').trim().slice(0,20);
      if(!cu||!Array.isArray(games)) return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});
      const clean=games.filter(g=>g&&(g.id||g.name)).map(g=>({id:String(g.id||'').slice(0,80), title:String(g.title||g.name||'').slice(0,80), plays:Math.max(0,parseInt(g.plays,10)||0), ts:Number(g.ts)||Date.now(), icon:String(g.icon||'').slice(0,500), url:String(g.url||'').slice(0,200), secs:Math.max(0,parseInt(g.secs,10)||0)})).filter(g=>g.id).slice(0,12);
      if(kv) await kv.put('recentgames_'+cu, JSON.stringify(clean));
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/recentgames' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const user=url.searchParams.get('user')||'';
    const raw=(user&&kv)?await kv.get('recentgames_'+user):null;
    return new Response(JSON.stringify({games:raw?JSON.parse(raw):[]}),{headers:h});
  }
  if(url.pathname==='/api/generate' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    return new Response(JSON.stringify({service:'MocahAI inference', status:'online', model:'gemini-2.5-flash', usage:'POST {model, prompt, images} here'}),{headers:h});
  }
  if(url.pathname==='/api/generate' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {prompt,user}=await request.json();
      const q=String(prompt||'').slice(0,8000);
      const aiUser=String(user||'anonymous').trim().slice(0,32)||'anonymous';
      if(!q) return new Response(JSON.stringify({response:'', error:'prompt required'}),{status:400, headers:h});
      const {text,backend}=await askBatprox(kv, env, [{role:'user', content:q}]);
      if(!text){
        await logAi(kv,{ts:Date.now(), user:aiUser, source:'generate', model:'batprox-ai', images:0, prompt:q, response:'', ok:false, ip:getIP()});
        return new Response(JSON.stringify({response:'', error:'batprox-ai could not answer right now.'}),{status:502, headers:h});
      }
      await logAi(kv,{ts:Date.now(), user:aiUser, source:'generate', model:'batprox-ai', images:0, prompt:q, response:text.slice(0,8000), ok:true, backend, ip:getIP()});
      return new Response(JSON.stringify({response:text.slice(0,8000), model:'batprox-ai', backend}),{headers:h});
    }catch{ return new Response(JSON.stringify({response:'', error:'Invalid request'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/chat/name' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {username,display}=await request.json();
      const cu=String(username||'').trim().slice(0,20), d=String(display||'').trim().slice(0,24);
      if(!cu||!d) return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});
      const map=await chatGet('chat_names',{});
      map[cu]=d;
      await chatPut('chat_names',map);
      return new Response(JSON.stringify({success:true, display:d}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/admin/set-display' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {username,display}=await request.json();
      const want=String(username||'').trim().replace(/^@/,'');
      const dn=String(display||'').replace(/\s+/g,' ').trim().slice(0,24);
      if(!want) return new Response(JSON.stringify({error:'Username required'}),{status:400, headers:h});
      const rawU=kv?await kv.get('users'):null;
      const arr=rawU?JSON.parse(rawU):[];
      const found=arr.find(x=>x&&String(x.username).toLowerCase()===want.toLowerCase());
      if(!found) return new Response(JSON.stringify({error:'No user named '+want}),{status:404, headers:h});
      const u=found.username;
      const reset=!dn||dn.toLowerCase()==='reset';
      const shown=reset?u:dn;
      const map=await chatGet('chat_profiles',{});
      const cur=map[u]||{};
      map[u]={display:shown, bio:cur.bio||'', pfp:cur.pfp||'', adminDisplay:reset?undefined:shown};
      await chatPut('chat_profiles',map);
      const names=await chatGet('chat_names',{});
      if(reset) delete names[u]; else names[u]=shown;
      await chatPut('chat_names',names);
      const all=await chatGet('chat_messages',[]);
      let changed=0;
      for(const m of all){ if(m&&m.user===u&&m.display!==shown){ m.display=shown; changed++; } }
      if(changed) await chatPut('chat_messages',all);
      return new Response(JSON.stringify({success:true, username:u, display:shown, reset}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/chat/profile' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {username,display,bio,pfp}=await request.json();
      const cu=String(username||'').trim().slice(0,20);
      if(!cu) return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});
      const map=await chatGet('chat_profiles',{});
      const locked=map[cu]&&map[cu].adminDisplay?String(map[cu].adminDisplay):'';
      map[cu]={display:locked||String(display||cu).slice(0,24), bio:String(bio||'').slice(0,160), pfp:String(pfp||'').slice(0,200000), adminDisplay:locked||undefined};
      await chatPut('chat_profiles',map);
      const names=await chatGet('chat_names',{});
      if(map[cu].display) names[cu]=map[cu].display;
      await chatPut('chat_names',names);
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/chat/profiles' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const map=await chatGet('chat_profiles',{});
    const out={};
    for(const k of Object.keys(map)){ out[k]={display:map[k].display||k, bio:map[k].bio||'', pfp:map[k].pfp||''}; }
    return new Response(JSON.stringify({profiles:out}),{headers:h});
  }
  if(url.pathname==='/api/chat/name' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const user=url.searchParams.get('user')||'';
    const map=await chatGet('chat_names',{});
    if(user) return new Response(JSON.stringify({display:map[user]||user}),{headers:h});
    return new Response(JSON.stringify({names:map}),{headers:h});
  }
  if(url.pathname.startsWith('/api/chat/image/') && request.method==='GET'){
    const iid=decodeURIComponent(url.pathname.split('/').pop()||'').slice(0,40);
    const raw=(kv&&/^[0-9]+-[0-9]+$/.test(iid))?await kv.get('chat_img_'+iid):null;
    if(!raw) return new Response('Not found',{status:404});
    const m=/^data:(image\/[a-z+]+);base64,(.*)$/.exec(raw);
    if(!m) return new Response('Bad image',{status:404});
    const bin=atob(m[2]);
    const buf=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++) buf[i]=bin.charCodeAt(i);
    const hi=cors(new Headers(), request.headers.get('Origin'));
    hi.set('Content-Type', m[1]);
    hi.set('Cache-Control','public, max-age=31536000, immutable');
    hi.set('X-Content-Type-Options','nosniff');
    return new Response(buf,{headers:hi});
  }
  if(url.pathname==='/api/votes' || url.pathname.startsWith('/api/votes/')){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const jr=(o,s)=>new Response(JSON.stringify(o),{status:s||200, headers:h});
    const loadVotes=async()=>{ try{ const r=kv?await kv.get('votes'):null; const a=r?JSON.parse(r):[]; return Array.isArray(a)?a:[]; }catch{ return []; } };
    const saveVotes=async(a)=>{ if(kv) await kv.put('votes', JSON.stringify(a)); };
    const loadBallots=async(id)=>{ try{ const r=kv?await kv.get('vote_ballots_'+id):null; return r?JSON.parse(r):{}; }catch{ return {}; } };
    const isStaffAdmin=async(p)=>{
      if(!p) return false;
      if(p.isAdmin) return true;
      try{ const rawU=kv?await kv.get('users'):null; const arr=rawU?JSON.parse(rawU):[]; const f=arr.find(x=>x.username===p.username); return !!(f&&(f.admin===true||f.rank==='admin'||f.rank==='owner')); }catch{ return false; }
    };
    const imgMatch=url.pathname.match(/^\/api\/votes\/image\/([a-z0-9]+)\/([01])$/);
    if(imgMatch && request.method==='GET'){
      const raw=kv?await kv.get('vote_img_'+imgMatch[1]+'_'+imgMatch[2]):null;
      if(!raw) return new Response('',{status:404, headers:{'Access-Control-Allow-Origin':'*'}});
      const m=String(raw).match(/^data:([^;]+);base64,(.*)$/);
      if(!m) return new Response('',{status:404, headers:{'Access-Control-Allow-Origin':'*'}});
      const bin=Uint8Array.from(atob(m[2]), c=>c.charCodeAt(0));
      return new Response(bin,{headers:{'Content-Type':m[1],'Cache-Control':'public, max-age=86400','Access-Control-Allow-Origin':'*'}});
    }
    if(url.pathname==='/api/votes' && request.method==='GET'){
      const me=String(url.searchParams.get('user')||'').trim();
      const all=await loadVotes();
      const out=[];
      for(const v of all){
        const b=await loadBallots(v.id);
        const counts=[0,0];
        for(const k of Object.keys(b)){ if(b[k]===0||b[k]===1) counts[b[k]]++; }
        out.push({id:v.id, title:v.title, options:v.options, images:(v.images||[]).map(n=>'/api/votes/image/'+v.id+'/'+n), created:v.created, createdBy:v.createdBy, closed:!!v.closed, counts, total:counts[0]+counts[1], mine:me&&(me in b)?b[me]:null});
      }
      out.sort((a,b)=>b.created-a.created);
      return jr({votes:out});
    }
    if(request.method!=='POST') return jr({error:'Method not allowed'},405);
    const p=await tokenPayload(request, env);
    let body={};
    try{ body=await request.json(); }catch{ return jr({error:'Invalid'},400); }
    if(url.pathname==='/api/votes'){
      if(!(await isStaffAdmin(p))) return jr({error:'Admins only'},403);
      const title=String(body.title||'').trim().slice(0,120);
      const o1=String(body.q1||'').trim().slice(0,160);
      const o2=String(body.q2||'').trim().slice(0,160);
      if(!title||!o1||!o2) return jr({error:'Title and both questions are required'},400);
      const imgs=(Array.isArray(body.images)?body.images:[]).filter(x=>typeof x==='string'&&/^data:image\/(png|jpe?g|gif|webp);base64,/.test(x)&&x.length<1500000).slice(0,2);
      const id=Date.now().toString(36)+Math.random().toString(36).slice(2,6);
      const idx=[];
      for(let i=0;i<imgs.length;i++){ if(kv) await kv.put('vote_img_'+id+'_'+i, imgs[i]); idx.push(i); }
      const all=await loadVotes();
      all.push({id, title, options:[o1,o2], images:idx, created:Date.now(), createdBy:p.username, closed:false});
      await saveVotes(all.slice(-60));
      return jr({success:true, id});
    }
    if(url.pathname==='/api/votes/cast'){
      let voter=p?String(p.username):'';
      if(!voter){
        const claimed=String(body.user||'').trim();
        try{ const rawU=kv?await kv.get('users'):null; const arr=rawU?JSON.parse(rawU):[]; if(claimed&&arr.some(x=>x&&x.username===claimed)) voter=claimed; }catch{}
      }
      if(!voter) return jr({error:'Log in to vote'},401);
      const id=String(body.id||'');
      const choice=Number(body.choice);
      if(choice!==0&&choice!==1) return jr({error:'Invalid choice'},400);
      const all=await loadVotes();
      const v=all.find(x=>x.id===id);
      if(!v) return jr({error:'Vote not found'},400);
      if(v.closed) return jr({error:'This vote is closed'},400);
      const b=await loadBallots(id);
      b[voter]=choice;
      if(kv) await kv.put('vote_ballots_'+id, JSON.stringify(b));
      return jr({success:true});
    }
    if(url.pathname==='/api/votes/close' || url.pathname==='/api/votes/delete'){
      if(!(await isStaffAdmin(p))) return jr({error:'Admins only'},403);
      const id=String(body.id||'');
      let all=await loadVotes();
      const v=all.find(x=>x.id===id);
      if(!v) return jr({error:'Vote not found'},400);
      if(url.pathname==='/api/votes/close'){ v.closed=!v.closed; }
      else {
        all=all.filter(x=>x.id!==id);
        if(kv){ for(const n of (v.images||[])) await kv.put('vote_img_'+id+'_'+n, ''); await kv.put('vote_ballots_'+id, ''); }
      }
      await saveVotes(all);
      return jr({success:true, closed:!!v.closed});
    }
    return jr({error:'Not found'},404);
  }
  if(url.pathname==='/api/chat/messages' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const room=String(url.searchParams.get('room')||'community').slice(0,80);
    const all=await chatGet('chat_messages',[]);
    const mine=all.filter(m=>m.room===room);
    const limit=Math.max(1, Math.min(400, parseInt(url.searchParams.get('limit')||'250',10)||250));
    return new Response(JSON.stringify({messages:mine.slice(-limit), total:mine.length}),{headers:h});
  }
  if(url.pathname==='/api/chat/messages/edit' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {id,user,text}=await request.json();
      const mid=Number(id);
      const cu=String(user||'').trim();
      const t=String(text||'').trim().slice(0,CHAT_MAX);
      if(!mid||!cu||!t) return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});
      const all=await chatGet('chat_messages',[]);
      const m=all.find(x=>x.id===mid);
      if(!m) return new Response(JSON.stringify({error:'Gone'}),{status:404, headers:h});
      if(m.user!==cu) return new Response(JSON.stringify({error:'Denied'}),{status:403, headers:h});
      if(m.room==='community'&&await chatMuteOf(chatGet, chatPut, cu)) return new Response(JSON.stringify({success:false, muted:true, error:MUTED_MSG}),{status:403, headers:h});
      if(isFilteredText(t)) return new Response(JSON.stringify({error:'That word is filtered.', filtered:true}),{status:400, headers:h});
      m.text=t;
      m.edited=Date.now();
      await chatPut('chat_messages',all);
      return new Response(JSON.stringify({success:true, id:mid, text:t}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/chat/messages/delete' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {id,user}=await request.json();
      const mid=Number(id);
      const cu=String(user||'').trim();
      if(!mid||!cu) return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});
      const all=await chatGet('chat_messages',[]);
      const m=all.find(x=>x.id===mid);
      if(!m) return new Response(JSON.stringify({error:'Gone'}),{status:404, headers:h});
      const rawU=kv?await kv.get('users'):null;
      const arr=rawU?JSON.parse(rawU||'[]'):[];
      const me=arr.find(x=>x.username===cu);
      const staff=(me&&(me.rank==='moderator'||me.admin))||cu==='realalex'||cu==='admin';
      if(m.user!==cu&&!staff) return new Response(JSON.stringify({error:'Denied'}),{status:403, headers:h});
      await chatPut('chat_messages',all.filter(x=>x.id!==mid));
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/chat/mute-status' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const m=await chatMuteOf(chatGet, chatPut, String(url.searchParams.get('user')||'').slice(0,32));
    return new Response(JSON.stringify(m?{muted:true, until:m.until, reason:m.reason||'', message:MUTED_MSG}:{muted:false}),{headers:h});
  }
  if(url.pathname==='/api/chat/messages' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {room,user,text,replyTo,images}=await request.json();
      const rm=String(room||'community').slice(0,80), cu=String(user||'').trim().slice(0,20);
      const t=String(text||'').trim().slice(0,CHAT_MAX);
      const pics=Array.isArray(images)?images.filter(x=>typeof x==='string'&&/^data:image\/(png|jpe?g|gif|webp);base64,/.test(x)&&x.length<2200000).slice(0,4):[];
      if(!cu||(!t&&!pics.length)) return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});
      if(rm!=='community' && cu!==AI_BOT){
        const rooms=await chatGet('chat_rooms',{});
        if(rm.startsWith('dm:')){
          const parts=rm.split(':');
          if(!parts.includes(cu)) return new Response(JSON.stringify({error:'Not in DM'}),{status:403, headers:h});
        } else if(rooms[rm]) {
          if(!(rooms[rm].members||[]).includes(cu)) return new Response(JSON.stringify({error:'Not a member'}),{status:403, headers:h});
        } else return new Response(JSON.stringify({error:'No room'}),{status:404, headers:h});
      }
      if(cu!==AI_BOT && t.startsWith('/')){
        const who=await tokenPayload(request, env);
        const owner=!!(who&&String(who.username).toLowerCase()===CHAT_OWNER&&cu.toLowerCase()===CHAT_OWNER);
        if(!owner) return new Response(JSON.stringify({success:false, command:true, error:'Commands that start with / are only for admins.'}),{status:403, headers:h});
        return await runChatCommand({t, rm, h, kv, chatGet, chatPut});
      }
      if(cu!==AI_BOT && rm==='community'){
        const who=await tokenPayload(request, env);
        const alt=who&&who.username&&String(who.username).toLowerCase()!==cu.toLowerCase()?String(who.username):'';
        const mute=(await chatMuteOf(chatGet, chatPut, cu))||(alt?await chatMuteOf(chatGet, chatPut, alt):null);
        if(mute) return new Response(JSON.stringify({success:false, muted:true, until:mute.until, error:MUTED_MSG}),{status:403, headers:h});
      }
      const names=await chatGet('chat_names',{});
      const all=await chatGet('chat_messages',[]);
      const id=all.length?Math.max(...all.map(m=>m.id||0))+1:1;
      if(cu!==AI_BOT && isFilteredText(t)){
        all.push({id, room:rm, user:AI_BOT, display:AI_BOT, text:'@'+cu+' that word is filtered! Please dont say that.', ts:Date.now()});
        await chatPut('chat_messages',trimRooms(all));
        return new Response(JSON.stringify({success:false, filtered:true, error:'That word is filtered.'}),{headers:h});
      }
      const rt=replyTo&&typeof replyTo==='object'?{user:String(replyTo.user||'').slice(0,20), text:String(replyTo.text||'').slice(0,200)}:null;
      const isAiDm=rm.startsWith('dm:')&&rm.split(':').includes(AI_BOT);
      const stKey='pwreset_'+cu;
      let st=null;
      if(isAiDm && cu!==AI_BOT){
        try{ const raw=kv?await kv.get(stKey):null; st=raw?JSON.parse(raw):null; }catch{ st=null; }
        if(st&&(!st.ts||Date.now()-st.ts>900000)) st=null;
      }
      const hidePw=!!(st&&st.stage===3);
      const imgIds=[];
      for(let i=0;i<pics.length;i++){
        const iid=id+'-'+i;
        try{ if(kv) await kv.put('chat_img_'+iid, pics[i]); imgIds.push(iid); }catch{}
      }
      all.push({id, room:rm, user:cu, display:names[cu]||cu, text:hidePw?'(new password hidden)':t, ts:Date.now(), replyTo:rt, imgs:imgIds.length?imgIds:undefined});
      await chatPut('chat_messages',trimRooms(all));
      const repliedToAi=!!(rt&&rt.user===AI_BOT);
      const aiSay=async(msg, quote)=>{
        const after=await chatGet('chat_messages',[]);
        const nid=after.length?Math.max(...after.map(m=>m.id||0))+1:1;
        after.push({id:nid, room:rm, user:AI_BOT, display:AI_BOT, text:msg, ts:Date.now(), replyTo:quote?{user:cu, text:String(quote).slice(0,80)}:undefined});
        await chatPut('chat_messages',trimRooms(after));
      };
      const ok=()=>new Response(JSON.stringify({success:true, id}),{headers:h});
      const lower=t.toLowerCase();
      const wantsReset=/\b(reset|change).{0,20}password\b/.test(lower) || /\bforgot.*password\b/.test(lower);
      if(isAiDm && cu!==AI_BOT && (wantsReset || st)){
        const who=await tokenPayload(request, env);
        const verified=!!(who&&String(who.username).toLowerCase()===cu.toLowerCase());
        if(!verified){
          if(kv) await kv.put(stKey,'');
          await aiSay('I can only change the password for the account you are signed in as. Log out, log back in, then ask me again here.', t);
          return ok();
        }
        if(st&&st.stage===3){
          const newPw=t.trim();
          if(newPw.length<3||newPw.length>20||/\s/.test(newPw)){
            await aiSay('That does not look right. Pick a new invite code between 3 and 20 characters with no spaces. What password do you want it to change to?');
            return ok();
          }
          try{
            const rawU=kv?await kv.get('users'):null;
            const arr=rawU?JSON.parse(rawU):[];
            const u=arr.find(x=>x.username===cu);
            if(!u){
              if(kv) await kv.put(stKey,'');
              await aiSay('I could not find your account. Log out and back in, then try again.');
              return ok();
            }
            u.invite_code=newPw;
            if(kv) await kv.put('users', JSON.stringify(arr));
            try{ VALID_CODES.add(newPw); }catch{}
            if(kv) await kv.put(stKey,'');
            await aiSay('Done! Your password was updated. Use your new invite code the next time you log in.');
          }catch{
            await aiSay('Something went wrong saving your new password. Try again in a moment.');
          }
          return ok();
        }
        if(kv) await kv.put(stKey, JSON.stringify({stage:3, ts:Date.now()}));
        await aiSay('Sure. What password do you want it to change to? Reply with your new invite code (3 to 20 characters) and I will update it right away.', t);
        return ok();
      }
      if(cu!==AI_BOT && (isAiDm || repliedToAi || /@(batprox-ai|mochaai)\b/i.test(t))){
        const work=(async()=>{
          if(wantsReset && !isAiDm){
            await aiSay('To reset your password, open DMs with **batprox-ai** and ask me there. I will ask what you want your new password to be and update it for you.', t.slice(0,120));
            return;
          }
          const cleaned=t.replace(/@(batprox-ai|mochaai)\b/ig,'').replace(/\s+/g,' ').trim();
          const shot=pics.length?' They also attached an image, which you cannot see, so ask them to describe it if it matters.':'';
          const quoted=rt&&rt.text?(' They are replying to this earlier message from '+(rt.user||'someone')+': "'+String(rt.text).slice(0,300)+'".'):'';
          const ask=isAiDm
            ? (cleaned?cleaned+quoted+shot:'They sent you an image with no text.'+shot)
            : (cleaned
              ? '[Chatroom] '+cu+' said to you: "'+cleaned+'".'+quoted+shot+' Reply in the chat, under 45 words.'
              : '[Chatroom] '+cu+' pinged you with no message.'+shot+' Greet them and ask what they need, under 25 words.');
          const hist=(await chatGet('chat_messages',[])).filter(m=>m.room===rm&&m.text).slice(-14);
          const prior=isAiDm
            ? hist.slice(0,-1).map(m=>({role:m.user===AI_BOT?'assistant':'user', content:String(m.text).slice(0,1200)}))
            : [{role:'user', content:'Recent chatroom messages, for context only:'+nlj(hist.slice(0,-1).map(m=>m.user+': '+String(m.text).slice(0,300)))}];
          const convo=prior.concat([{role:'user', content:ask}]);
          const {text:out}=await askBatprox(kv, env, convo);
          const reply=out||('@'+cu+' batprox-ai could not answer right now. Try again in a moment.');
          const after=await chatGet('chat_messages',[]);
          const nid=after.length?Math.max(...after.map(m=>m.id||0))+1:1;
          after.push({id:nid, room:rm, user:AI_BOT, display:AI_BOT, text:reply.replace(/[ \t]+/g,' ').replace(/\n{3,}/g,'\n\n').trim().slice(0,isAiDm?1600:700), ts:Date.now(), replyTo:{user:cu, text:t.slice(0,200)}});
          await chatPut('chat_messages',trimRooms(after));
        })().catch(()=>{});
        if(ctx&&ctx.waitUntil) ctx.waitUntil(work); else await work;
      }
      return ok();
    }catch(e){ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/chat/messages/clear' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {room,user}=await request.json();
      const cu=String(user||'').trim();
      const rawU=kv?await kv.get('users'):null;
      const arr=rawU?JSON.parse(rawU||'[]'):[];
      const me=arr.find(x=>x.username===cu);
      const staff=(me&&(me.rank==='moderator'||me.admin))||cu==='realalex'||cu==='admin';
      if(!staff) return new Response(JSON.stringify({error:'Staff only'}),{status:403, headers:h});
      const all=await chatGet('chat_messages',[]);
      await chatPut('chat_messages',all.filter(m=>m.room!==String(room||'community')));
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/chat/rooms' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const user=url.searchParams.get('user')||'';
    const rooms=await chatGet('chat_rooms',{});
    const mine=Object.values(rooms).filter(r=>(r.members||[]).includes(user)).map(r=>({id:r.id, owner:r.owner, members:r.members, created:r.created}));
    return new Response(JSON.stringify({rooms:mine}),{headers:h});
  }
  if(url.pathname==='/api/chat/rooms' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {owner,members}=await request.json();
      const cu=String(owner||'').trim().slice(0,20);
      if(!cu) return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});
      const set=[...new Set([cu,...(Array.isArray(members)?members:[]).map(m=>String(m).trim().slice(0,20)).filter(Boolean)])].slice(0,15);
      const rooms=await chatGet('chat_rooms',{});
      const id='gc-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
      rooms[id]={id, owner:cu, members:set, created:Date.now()};
      await chatPut('chat_rooms',rooms);
      return new Response(JSON.stringify({success:true, id}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/chat/rooms/leave' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {roomId,user}=await request.json();
      const rooms=await chatGet('chat_rooms',{});
      const r=rooms[String(roomId)];
      if(!r) return new Response(JSON.stringify({error:'No room'}),{status:404, headers:h});
      r.members=(r.members||[]).filter(m=>m!==user);
      if(r.members.length===0){ delete rooms[String(roomId)]; }
      else if(r.owner===user){ r.owner=r.members[0]; }
      await chatPut('chat_rooms',rooms);
      return new Response(JSON.stringify({success:true, owner:r.owner||null}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/chat/rooms/delete' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {roomId,user}=await request.json();
      const rooms=await chatGet('chat_rooms',{});
      const r=rooms[String(roomId)];
      if(!r) return new Response(JSON.stringify({error:'No room'}),{status:404, headers:h});
      const rawU=kv?await kv.get('users'):null;
      const arr=rawU?JSON.parse(rawU||'[]'):[];
      const me=arr.find(x=>x.username===user);
      const staff=(me&&(me.rank==='moderator'||me.admin))||user==='realalex'||user==='admin';
      if(r.owner!==user&&!staff) return new Response(JSON.stringify({error:'Owner only'}),{status:403, headers:h});
      delete rooms[String(roomId)];
      await chatPut('chat_rooms',rooms);
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/chat/rooms/members' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {roomId,user,members,remove}=await request.json();
      const rooms=await chatGet('chat_rooms',{});
      const r=rooms[String(roomId)];
      if(!r) return new Response(JSON.stringify({error:'No room'}),{status:404, headers:h});
      const rawU=kv?await kv.get('users'):null;
      const arr=rawU?JSON.parse(rawU||'[]'):[];
      const me=arr.find(x=>x.username===user);
      const staff=(me&&(me.rank==='moderator'||me.admin))||user==='realalex'||user==='admin';
      if(remove){
        if(r.owner!==user&&!staff&&remove!==user) return new Response(JSON.stringify({error:'Denied'}),{status:403, headers:h});
        r.members=(r.members||[]).filter(m=>m!==remove);
        if(r.members.length===0) delete rooms[String(roomId)];
        else if(r.owner===remove) r.owner=r.members[0];
      } else {
        if(r.owner!==user&&!staff) return new Response(JSON.stringify({error:'Owner only'}),{status:403, headers:h});
        const set=[...new Set([...(r.members||[]),...(Array.isArray(members)?members:[]).map(m=>String(m).trim().slice(0,20)).filter(Boolean)])].slice(0,15);
        r.members=set;
      }
      await chatPut('chat_rooms',rooms);
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  const gcCode=()=> 'gc-'+Array.from({length:6},()=>'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random()*31)]).join('');
  if(url.pathname==='/api/chat/invites' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {roomId,user,maxUses,hours}=await request.json();
      const rooms=await chatGet('chat_rooms',{});
      const r=rooms[String(roomId)];
      if(!r||!(r.members||[]).includes(user)) return new Response(JSON.stringify({error:'Denied'}),{status:403, headers:h});
      const inv=await chatGet('chat_invites',{});
      const code=gcCode();
      inv[code]={code, roomId:String(roomId), uses:0, maxUses:Math.max(1,Math.min(50,parseInt(maxUses,10)||10)), expiresAt:Date.now()+Math.max(1,Math.min(168,parseInt(hours,10)||24))*3600000, revoked:false};
      await chatPut('chat_invites',inv);
      return new Response(JSON.stringify({success:true, code, expiresAt:inv[code].expiresAt, maxUses:inv[code].maxUses}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/chat/join' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {code,user}=await request.json();
      const c=String(code||'').trim();
      const cu=String(user||'').trim();
      const inv=await chatGet('chat_invites',{});
      const v=inv[c];
      if(!v||v.revoked||v.expiresAt<Date.now()||v.uses>=v.maxUses) return new Response(JSON.stringify({error:'Invite expired or invalid.'}),{status:400, headers:h});
      const rooms=await chatGet('chat_rooms',{});
      const r=rooms[v.roomId];
      if(!r) return new Response(JSON.stringify({error:'Invite expired or invalid.'}),{status:400, headers:h});
      if((r.members||[]).length>=15) return new Response(JSON.stringify({error:'Group is full.'}),{status:400, headers:h});
      const blU=await chatGet('blacklist_users_fallback',null);
      const rawB=kv?await kv.get('blacklist_users'):null;
      const bl=rawB?JSON.parse(rawB):[];
      if(bl.includes(cu)) return new Response(JSON.stringify({error:'Invite expired or invalid.'}),{status:403, headers:h});
      if(!(r.members||[]).includes(cu)) r.members.push(cu);
      v.uses+=1;
      await chatPut('chat_rooms',rooms);
      await chatPut('chat_invites',inv);
      return new Response(JSON.stringify({success:true, roomId:v.roomId}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/chat/invites/revoke' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {roomId,user}=await request.json();
      const rooms=await chatGet('chat_rooms',{});
      const r=rooms[String(roomId)];
      if(!r||r.owner!==user) return new Response(JSON.stringify({error:'Owner only'}),{status:403, headers:h});
      const inv=await chatGet('chat_invites',{});
      for(const k of Object.keys(inv)){ if(inv[k].roomId===String(roomId)) inv[k].revoked=true; }
      await chatPut('chat_invites',inv);
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/chat/dm-invites' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {from,to,accept,id}=await request.json();
      let arr=await chatGet('dm_invites',[]);
      if(accept!==undefined&&id!==undefined){
        const inv=arr.find(x=>x.id===Number(id));
        if(!inv||inv.to!==to) return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});
        inv.status=accept?'accepted':'declined';
        await chatPut('dm_invites',arr);
        if(accept){
          const room='dm:'+[inv.from,inv.to].sort().join(':');
          const names=await chatGet('chat_names',{});
          const all=await chatGet('chat_messages',[]);
          const nid=all.length?Math.max(...all.map(m=>m.id||0))+1:1;
          all.push({id:nid, room, user:inv.from, display:names[inv.from]||inv.from, text:inv.from+' has accepted '+inv.to+' dm invite! Yall may now start talking to eachother.', ts:Date.now(), sys:true});
          await chatPut('chat_messages',all.slice(-600));
          return new Response(JSON.stringify({success:true, room}),{headers:h});
        }
        return new Response(JSON.stringify({success:true}),{headers:h});
      }
      const f=String(from||'').trim(), t=String(to||'').trim();
      if(!f||!t||f===t) return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});
      const dup=arr.find(x=>x.from===f&&x.to===t&&x.status==='pending');
      if(dup) return new Response(JSON.stringify({success:true, id:dup.id}),{headers:h});
      const nid=arr.length?Math.max(...arr.map(x=>x.id||0))+1:1;
      arr.push({id:nid, from:f, to:t, status:'pending', ts:Date.now()});
      await chatPut('dm_invites',arr.slice(-200));
      return new Response(JSON.stringify({success:true, id:nid}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/chat/typing' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {room,user}=await request.json();
      const rm=String(room||'community').slice(0,80), cu=String(user||'').trim().slice(0,20);
      if(!cu) return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});
      if(env.batprox){
        try{
          const ex=await env.batprox.prepare('SELECT ts FROM typing WHERE room=? AND username=?').bind(rm,cu).first();
          if(ex&&Date.now()-ex.ts<8000) return new Response(JSON.stringify({success:true}),{headers:h});
          await env.batprox.prepare('INSERT INTO typing (room, username, ts) VALUES (?,?,?) ON CONFLICT(room, username) DO UPDATE SET ts=excluded.ts').bind(rm,cu,Date.now()).run();
        }catch(e){ return new Response(JSON.stringify({error:'Busy, retry'}),{status:429, headers:h}); }
      } else {
        const map=await chatGet('chat_typing',{});
        if(!map[rm]) map[rm]={};
        if(map[rm][cu]&&Date.now()-map[rm][cu]<8000) return new Response(JSON.stringify({success:true}),{headers:h});
        map[rm][cu]=Date.now();
        await chatPut('chat_typing',map);
      }
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/chat/typing' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const rm=String(url.searchParams.get('room')||'community').slice(0,80);
    const now=Date.now();
    let users=[];
    if(env.batprox){
      try{
        const q=await env.batprox.prepare('SELECT username FROM typing WHERE room=? AND ts>?').bind(rm,now-12000).all();
        users=(q.results||[]).map(r=>r.username);
      }catch(e){ return new Response(JSON.stringify({error:'Busy, retry'}),{status:429, headers:h}); }
    } else {
      const map=await chatGet('chat_typing',{});
      users=Object.keys(map[rm]||{}).filter(u=>now-map[rm][u]<12000);
    }
    return new Response(JSON.stringify({typing:users}),{headers:h});
  }
  if(url.pathname==='/api/notes' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const user=url.searchParams.get('user')||'';
    const raw=(user&&kv)?await kv.get('notes_'+user):null;
    return new Response(JSON.stringify({notes:raw?JSON.parse(raw):[]}),{headers:h});
  }
  if(url.pathname==='/api/notes' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {user,notes}=await request.json();
      const cu=String(user||'').trim().slice(0,20);
      if(!cu||!Array.isArray(notes)) return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});
      const clean=notes.map(n=>({id:Number(n.id)||Date.now(), text:String(n.text||'').slice(0,1000), ts:Number(n.ts)||Date.now()})).slice(0,50);
      if(kv) await kv.put('notes_'+cu, JSON.stringify(clean));
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/feedback-response' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {feedbackId,user,fixed}=await request.json();
      const fid=Number(feedbackId);
      const cu=String(user||'').trim().slice(0,20);
      if(!fid||!cu) return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});
      const raw=kv?await kv.get('feedback_responses'):null;
      const map=raw?JSON.parse(raw):{};
      if(!map[fid]) map[fid]={up:0, down:0, users:{}};
      if(map[fid].users[cu]===undefined) {
        if(fixed) map[fid].up+=1; else map[fid].down+=1;
        map[fid].users[cu]=!!fixed;
      }
      if(kv) await kv.put('feedback_responses', JSON.stringify(map));
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/feedback-responses' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const raw=kv?await kv.get('feedback_responses'):null;
    return new Response(JSON.stringify({responses:raw?JSON.parse(raw):{}}),{headers:h});
  }
  if(url.pathname==='/api/login-vote' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {user,working}=await request.json();
      const cu=String(user||'').trim().slice(0,20);
      if(!cu) return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});
      const raw=kv?await kv.get('login_votes'):null;
      let arr=raw?JSON.parse(raw):[];
      arr=arr.filter(x=>x.user!==cu);
      arr.push({user:cu, working:!!working, ts:Date.now()});
      if(kv) await kv.put('login_votes', JSON.stringify(arr.slice(-200)));
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/login-report' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {user,error}=await request.json();
      const cu=String(user||'').trim().slice(0,20);
      const t=String(error||'').trim().slice(0,1000);
      if(!cu||!t) return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});
      const raw=kv?await kv.get('login_reports'):null;
      let arr=raw?JSON.parse(raw):[];
      arr.push({user:cu, error:t, ts:Date.now()});
      if(kv) await kv.put('login_reports', JSON.stringify(arr.slice(-200)));
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/pw-reset' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    try{
      const {user}=await request.json();
      const cu=String(user||'').trim().slice(0,20);
      if(!cu) return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});
      const raw=kv?await kv.get('pw_resets'):null;
      let arr=raw?JSON.parse(raw):[];
      if(!arr.some(x=>x.user===cu)) arr.push({user:cu, ts:Date.now()});
      if(kv) await kv.put('pw_resets', JSON.stringify(arr.slice(-200)));
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/admin/login-problems' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const gv=async (k)=>{ try{ const r=kv?await kv.get(k):null; return r?JSON.parse(r):[]; }catch{ return []; } };
    const [votes,reports,resets]=await Promise.all([gv('login_votes'),gv('login_reports'),gv('pw_resets')]);
    return new Response(JSON.stringify({votes, reports, resets}),{headers:h});
  }
  if(url.pathname==='/api/admin/reset-feedbacks' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json');
    try{
      if(kv) await kv.put('feedbacks', JSON.stringify([]));
      if(kv) await kv.put('feedback_responses', JSON.stringify({}));
      return new Response(JSON.stringify({success:true}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/chat/dms' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const user=url.searchParams.get('user')||'';
    const all=await chatGet('chat_messages',[]);
    const inv=await chatGet('dm_invites',[]);
    const set=new Set();
    for(const m of all){ if(m.room&&m.room.startsWith('dm:')&&m.room.split(':').includes(user)) set.add(m.room); }
    for(const x of inv){ if(x.status==='accepted'&&(x.from===user||x.to===user)) set.add('dm:'+[x.from,x.to].sort().join(':')); }
    const rooms=[...set].map(id=>{ const p=id.split(':'); const other=p[1]===user?p[2]:p[1]; return {id, other}; });
    return new Response(JSON.stringify({rooms}),{headers:h});
  }
  if(url.pathname==='/api/chat/dm-invites' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const user=url.searchParams.get('user')||'';
    const arr=await chatGet('dm_invites',[]);
    return new Response(JSON.stringify({invites:arr.filter(x=>x.to===user&&x.status==='pending').slice(-10)}),{headers:h});
  }
  if(url.pathname==='/api/admin/set-rank' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json');
    try{
      const {username,rank}=await request.json();
      const cu=String(username||'').trim();
      const r=String(rank||'').trim()==='moderator'?'moderator':'user';
      const raw=kv?await kv.get('users'):null;
      let arr=raw?JSON.parse(raw):[];
      const u=arr.find(x=>x.username===cu);
      if(!u) return new Response(JSON.stringify({error:'Account not found'}),{status:404, headers:h});
      u.rank=r;
      if(kv) await kv.put('users', JSON.stringify(arr));
      return new Response(JSON.stringify({success:true, rank:r}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname==='/api/users' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const raw=kv?await kv.get('users'):null;
    const arr=raw?JSON.parse(raw):[];
    return new Response(JSON.stringify({users:arr.map(x=>({username:x.username, rank:x.rank||'user'}))}),{headers:h});
  }
  if(url.pathname==='/api/feedbacks' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const raw=kv?await kv.get('feedbacks'):null;
    const feedbacks=raw?JSON.parse(raw):[];
    return new Response(JSON.stringify({feedbacks}),{headers:h});
  }
  if(url.pathname==='/api/feedback-comments' && request.method==='GET'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    const raw=kv?await kv.get('feedback_comments'):null;
    const all=raw?JSON.parse(raw):[];
    const fid=url.searchParams.get('feedbackId');
    return new Response(JSON.stringify({comments:fid?all.filter(x=>String(x.feedbackId)===String(fid)):all}),{headers:h});
  }
  if(url.pathname==='/api/feedback-comments' && request.method==='POST'){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json');
    try{
      const {feedbackId,user,text}=await request.json();
      const t=String(text||'').trim().slice(0,500);
      if(!feedbackId||!t) return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});
      const raw=kv?await kv.get('feedback_comments'):null;
      let arr=raw?JSON.parse(raw):[];
      const id=arr.length?Math.max(...arr.map(x=>x.id))+1:1;
      arr.push({id, feedbackId:Number(feedbackId), user:String(user||'anonymous').slice(0,20), text:t, created_at:new Date().toISOString()});
      if(kv) await kv.put('feedback_comments', JSON.stringify(arr));
      return new Response(JSON.stringify({success:true, id}),{headers:h});
    }catch{ return new Response(JSON.stringify({error:'Invalid'}),{status:400, headers:h});}
  }
  if(url.pathname.startsWith('/api/')){
    const h=cors(new Headers(), request.headers.get('Origin')); h.set('Content-Type','application/json'); h.set('Cache-Control','no-store');
    return new Response(JSON.stringify({error:'Endpoint not implemented', path:url.pathname}),{status:404, headers:h});
  }
  if(url.pathname.startsWith('/wisp')){
    const upgrade=request.headers.get('Upgrade');
    if(upgrade && upgrade.toLowerCase()==='websocket'){
      try{
        const upstream='https://wisp.mercurywork.shop/wisp/';
        const headers=new Headers(request.headers);
        headers.set('Host','wisp.mercurywork.shop');
        return await fetch(upstream, {headers, method:request.method});
      }catch(e){ return new Response('Wisp upstream failed', {status:502, headers:cors(new Headers(), request.headers.get('Origin'))});}
    }
    return new Response('Wisp requires websocket', {status:426, headers:cors(new Headers(), request.headers.get('Origin'))});
  }
  return new Response('Not found',{status:404});
 }
}
