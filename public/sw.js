// Turgunboev site: works on slow internet and offline.
// Pages: always the newest from the network; the saved copy is used only when there is no connection.
// If the network is very slow (over 3.5 s) and a saved copy of that home page (any language) exists, that copy is shown and refreshed in the background.
// Photos, fonts, scripts: every file name carries its own version (?v=hash), so they live in a media cache that
// survives deploys; only changed files are downloaded again. The media cache is trimmed to the newest entries.
const V='tb-__BUILD__',M='tb-media',MAX=160,CORE=['/','/offline','/js/lenis.min.js','/img/hero.webp',
'/fonts/anton-latin-400-normal.woff2','/fonts/inter-latin-300-normal.woff2','/fonts/inter-latin-400-normal.woff2',
'/fonts/inter-latin-500-normal.woff2','/fonts/inter-latin-600-normal.woff2','/apple-touch-icon.png','/icon-192.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V&&k!==M).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
const timeout=(p,ms)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('slow')),ms);p.then(v=>{clearTimeout(t);res(v)},e=>{clearTimeout(t);rej(e)});});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);if(u.origin!==location.origin)return;
  if(r.mode==='navigate'){
    // the home page in every language (/, /ja/, /uz/ ...) is kept the same way
    const lm=u.pathname.match(/^\/(?:(ja|uz|ru|fr|de|es|ar|zh|ko|it|pt)(?:\/(?:index\.html)?)?|index\.html)?$/);
    const key=lm?(lm[1]?'/'+lm[1]+'/':'/'):null,home=!!key;
    const net=fetch(r).then(res=>{if(res.ok&&home){const cp=res.clone();caches.open(V).then(c=>c.put(key,cp));}return res;});
    const saved=()=>(home?caches.match(key):Promise.resolve()).then(m=>m||caches.match('/offline'));
    e.respondWith(home?timeout(net,3500).catch(()=>caches.match(key).then(m=>m||net.catch(()=>caches.match('/offline')))):net.catch(saved));
    e.waitUntil(net.catch(()=>{}));return;
  }
  if(/^\/(img|fonts|js)\//.test(u.pathname)||/\.(png|webp|jpg|woff2)$/.test(u.pathname)){
    e.respondWith(caches.open(M).then(c=>c.match(r).then(hit=>hit||caches.match(r)).then(hit=>{
      if(hit)return hit;
      return fetch(r).then(res=>{if(res.ok){c.put(r,res.clone()).then(()=>trim(c));}return res;});
    })));
  }
});
let trimming=false;
function trim(c){if(trimming)return;trimming=true;c.keys().then(ks=>Promise.all(ks.slice(0,Math.max(0,ks.length-MAX)).map(k=>c.delete(k)))).finally(()=>{trimming=false;});}
