// LG 4K Zone - generic TVBox QuickJS adapter
// Migrated first stage: 4K CMS home/category/search/detail/play.
// Pan aggregation and first-stage UC/Quark anonymous link resolution.
// Uses the generic TVBox QuickJS globals: req() and aesX().

const CMS_HOSTS = ["http://cmsyt.lyyytv.cn", "http://fkcms.lyyytv.cn", "http://cms.lyyytv.cn"];
const PARSE_HOSTS = ["4kzj.lyyytv.cn", "yjy.lyyytv.cn", "fys.lyyytv.cn"];
const PARSE_COMBOS = [[0,10],[1,12],[0,9],[1,9],[2,16],[0,8]];
const K4_HOST = /(?:^|\.)(?:ym4kjx|hd4kjx|sd4kjx|mm4kjx|mv4kjx|vk4kjx)\.lyyyt(?:v|w)\.cn$/i;
const CLOUD_HOST = /(?:cmecloud\.cn|pan\.wo\.cn|telecomjs\.com|189\.cn|yuntong\.pan|wo\.cn)$/i;
const DROP_WORDS = ["无损音乐","音乐","专辑","MV"];
const PREFIX = "lg4k:";
const PAN_SEARCH_SITES = [
  {id:"盘搜", type:"pansou", url:"https://pansou.noisework.cn"},
  {id:"即刻", type:"jike", url:"https://api.uuuka.com"},
  {id:"趣盘", type:"qupan", url:"https://b.funletu.com"}
];
const PAN_PREFIX = "lgpan:";
const PAN_TYPES = [
  ["UC", /https?:\/\/drive\.uc\.cn\/s\//i],
  ["夸克", /https?:\/\/pan\.quark\.cn\/s\//i],
  ["小飞机", /https?:\/\/share\.feijipan\.com\/s\//i],
  ["蓝奏", /https?:\/\/[a-z0-9.-]*lanzou[a-z]*\.(?:com|net|org|cn)\//i],
  ["移动云盘", /https?:\/\/yun\.139\.com\/shareweb\//i]
];
function panType(url) {
  for (const [name, rx] of PAN_TYPES) if (rx.test(String(url || ""))) return name;
  return "";
}
function isPanVideoName(name) {
  return /\.(?:mp4|mkv|avi|mov|m4v|ts|wmv|flv|webm|m3u8|mpg|mpeg|3gp|3g2|m2ts|mts|vob|ogv|asf|iso|rmvb|strm|tp|f4v)$/i.test(text(name));
}
function panWithPwd(url, pwd) {
  let u = String(url || "").trim(), p = String(pwd || "").trim();
  if (!u || !p || /[?&#](?:pwd|password|passcode)=/i.test(u)) return u;
  return u + (u.includes("?") ? "&" : "?") + "pwd=" + encodeURIComponent(p);
}
function panCard(url, title, source, pwd, seen) {
  const u = panWithPwd(url, pwd), kind = panType(u);
  if (!isHttpUrl(u) || !kind || seen.has(u)) return null;
  seen.add(u);
  return {vod_id:PAN_PREFIX + encodeURIComponent(u) + "?title=" + encodeURIComponent(String(title || "")),
    vod_name:String(title || "").replace(/<\/?em>/g,"").trim() || kind + "分享",
    vod_pic:"", vod_remarks:kind + " · " + source};
}

const API_HEADERS = {"User-Agent":"okhttp/4.12.0","Accept-Encoding":"identity"};
const PLAY_HEADERS = {"User-Agent":"Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36","Accept":"*/*"};

function text(v) { return String(v == null ? "" : v).trim(); }
function hostOf(url) { try { return new URL(url).hostname.toLowerCase(); } catch (_) { return ""; } }
function isHttpUrl(url) { return /^https?:\/\//i.test(text(url)); }
function getPanPasscode(url) {
  const match = text(url).match(/[?&#](?:pwd|password|passcode)=([^&#]+)/i);
  if (!match) return "";
  let value = match[1].replace(/\+/g, " ");
  try { value = decodeURIComponent(value); } catch (_) {}
  return value.trim();
}
function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function validM3u8Body(value) {
  return /^\s*#EXTM3U(?:\r?\n|$)/i.test(text(value));
}
function withInheritedQuery(child, parent) {
  try {
    const resolved = new URL(text(child), text(parent));
    const source = new URL(text(parent));
    if (!resolved.search && source.search) resolved.search = source.search;
    return resolved.toString();
  } catch (_) { return ""; }
}
function pruneCache(cache, maxSize = 200) {
  if (!(cache instanceof Map) || cache.size <= maxSize) return;
  const entries = Array.from(cache.entries()).sort((a,b) => (a[1].time || 0) - (b[1].time || 0));
  for (let i=0;i<entries.length-maxSize;i++) cache.delete(entries[i][0]);
}
function is4k(url) { const h = hostOf(url); return !!h && (K4_HOST.test(h) || CLOUD_HOST.test(h)); }
function b64decode(s) { return atob(s); }
function encodeQuery(obj) {
  return Object.keys(obj).map(k => encodeURIComponent(k)+"="+encodeURIComponent(text(obj[k]))).join("&");
}
function decode4k(body) {
  let value = text(body).replace(/\\\//g, "/");
  if (value.startsWith("{")) {
    try {
      const o = JSON.parse(value);
      let d = o && o.data;
      if (typeof d === "string" && d.trim().startsWith("{")) d = JSON.parse(d);
      if (!isPlainObject(d)) d = {};
      const code = o && o.code;
      if (code != null && !["0","1","200","success","SUCCESS"].includes(String(code))) return "";
      value = text(o.url || o.playUrl || o.play_url || o.link || o.src ||
        (typeof o.data === "string" && /^https?:\/\//i.test(o.data) ? o.data : "") ||
        d.url || d.playUrl || d.play_url || d.link || d.src);
    } catch (_) { return ""; }
  }
  value = value.replace(/&amp;/gi, "&").replace(/&#38;/g, "&");
  if (!/^https?:\/\//i.test(value)) {
    const match = value.match(/https?:\/\/[^\s"'<>]+(?:m3u8|mp4|mkv)(?:\?[^\s"'<>]*)?/i) ||
      value.match(/<source[^>]+src=['"]([^'"]+)/i) || value.match(/<video[^>]+src=['"]([^'"]+)/i);
    value = match ? text(match[1] || match[0]) : "";
  }
  const marker = "https://baidu.con/";
  if (value.startsWith(marker)) {
    const rest = value.slice(marker.length);
    if (rest.length <= 16) return "";
    const key = rest.slice(0,16);
    try {
      const plain = aesX("AES/CBC", false, rest.slice(16), true, key, key, false);
      const out = text(plain);
      return out.startsWith("http://") || out.startsWith("https://") ? out : "";
    } catch (_) { return ""; }
  }
  return value.startsWith("http://") || value.startsWith("https://") ? value : "";
}

class LG4KZone {
  constructor() {
    this.classesCache = {time:0, list:[]};
    this.detailCache = new Map();
    this.playCache = new Map();
  }

  async init(ext = "") {
    if (typeof ext === "string") {
      try {
        const parsed = JSON.parse(ext || "{}");
        this.ext = parsed && typeof parsed === "object" ? parsed : {};
      } catch (_) {
        this.ext = {};
      }
    } else {
      this.ext = ext && typeof ext === "object" ? ext : {};
    }
  }

  async api(path, params = {}) {
    const query = encodeQuery(params);
    const attempts = [];
    for (const host of CMS_HOSTS) {
      try {
        const response = await req(host + "/api.php/app/" + path + "?" + query, {
          headers: API_HEADERS, timeout: 7000, callTimeout: 9000
        });
        const status = Number(response && response.code);
        if (!response || response.error || status !== 200) {
          attempts.push(host + ":HTTP " + (Number.isFinite(status) ? status : "失败"));
          continue;
        }
        const body = text(response.content);
        let data;
        try { data = JSON.parse(body); }
        catch (_) { attempts.push(host + ":响应不是JSON"); continue; }
        if (!data || typeof data !== "object") { attempts.push(host + ":响应结构无效"); continue; }
        if (data.code != null && !["0","1","200","success","SUCCESS"].includes(String(data.code))) {
          attempts.push(host + ":业务码 " + text(data.code));
          continue;
        }
        this.lastApiDebug = path + " 成功；顶层字段：" + Object.keys(data).slice(0,16).join(",");
        return data;
      } catch (error) {
        attempts.push(host + ":请求异常");
      }
    }
    this.lastApiDebug = path + " 请求失败；" + attempts.join("；");
    return {};
  }

  async classes() {
    if (this.classesCache.list.length && Date.now() - this.classesCache.time < 21600000)
      return this.classesCache.list;
    const data = await this.api("nav", {token:""});
    const seen = new Set(), list = [];
    for (const item of (data.list || [])) {
      if (!item || typeof item !== "object") continue;
      const id = text(item.type_id), name = text(item.type_name);
      if (!id || !name || seen.has(id) || DROP_WORDS.some(w => name.includes(w))) continue;
      seen.add(id);
      list.push({type_id:id, type_name:name});
    }
    const result = list.slice(0,30);
    this.classesCache = {time:Date.now(), list:result.length ? result : [{type_id:"1",type_name:"最新电影"}]};
    return this.classesCache.list;
  }

  homeContent(filter) {
    return this.classes().then(list => ({class:list, filters:{}}));
  }

  async homeVideoContent() {
    const data = await this.api("video", {tid:"1", pg:"1", limit:"30"});
    return {list:(data.list || []).filter(x => x && typeof x === "object").map(x => this.card(x))};
  }

  card(item) {
    return {
      vod_id:PREFIX + text(item.vod_id),
      vod_name:text(item.vod_name),
      vod_pic:text(item.vod_pic),
      vod_remarks:text(item.vod_remarks)
    };
  }

  async categoryContent(tid, pg, filter, extend) {
    const page = Math.max(1, parseInt(pg || "1",10) || 1);
    const typeId = text(tid).replace(/^k4_/, "") || "1";
    const data = await this.api("video", {tid:typeId, pg:String(page), limit:"18", token:""});
    return {
      list:(data.list || []).filter(x => x && typeof x === "object").map(x => this.card(x)),
      page, pagecount:Number(data.pagecount || 9999), limit:Number(data.limit || 18), total:Number(data.total || 0)
    };
  }


  async panSearch(key, pg) {
    const query = text(key);
    if (!query) return [];
    const page = Math.max(1, parseInt(pg || "1",10) || 1);
    const output = [], seen = new Set();
    for (const site of PAN_SEARCH_SITES) {
      try {
        let data = {};
        if (site.type === "pansou") {
          const response = await req(site.url + "/api/search?kw=" + encodeURIComponent(query), {
            headers:API_HEADERS, timeout:10000, callTimeout:12000
          });
          if (response.error) continue;
          data = JSON.parse(text(response.content));
          const groups = isPlainObject(data.data) && isPlainObject(data.data.merged_by_type) ? data.data.merged_by_type : {};
          for (const group of Object.values(groups)) {
            for (const item of (Array.isArray(group) ? group : [])) {
              if (!isPlainObject(item)) continue;
              const card = panCard(item.url, item.note || query, site.id, item.password, seen);
              if (card) output.push(card);
              if (output.length >= 40) break;
            }
            if (output.length >= 40) break;
          }
        } else if (site.type === "jike") {
          const response = await req(site.url + "/api/search?keyword=" + encodeURIComponent(query) + "&limit=50", {
            headers:API_HEADERS, timeout:10000, callTimeout:12000
          });
          if (response.error) continue;
          data = JSON.parse(text(response.content));
          const items = isPlainObject(data.data) && Array.isArray(data.data.items) ? data.data.items : [];
          for (const item of items) {
            if (!isPlainObject(item)) continue;
            const card = panCard(item.source_link, item.title || query, site.id, "", seen);
            if (card) output.push(card);
            if (output.length >= 40) break;
          }
        } else if (site.type === "qupan") {
          // Qupan uses a JSON POST endpoint. Keep it separate from GET adapters;
          // only accept a response when the runtime returns a valid JSON body.
          const response = await req(site.url + "/search", {
            method:"POST",
            headers:{...API_HEADERS,"Content-Type":"application/json","Origin":site.url,"Referer":site.url+"/search"},
            body:JSON.stringify({keyword:query,categoryid:0,filetypeid:1,courseid:1,page,pageSize:15,sortBy:"sort",order:"desc",offset:(page-1)*15}),
            timeout:10000, callTimeout:12000
          });
          if (response.error) continue;
          data = JSON.parse(text(response.content));
          if (Number(data.code) !== 200) continue;
          for (const item of (isPlainObject(data.data) && Array.isArray(data.data.list) ? data.data.list : [])) {
            if (!isPlainObject(item)) continue;
            const card = panCard(item.url, item.title || query, site.id, "", seen);
            if (card) output.push(card);
            if (output.length >= 40) break;
          }
        }
      } catch (_) {}
      if (output.length >= 40) break;
    }
    return output;
  }

  async panRequest(url, options = {}) {
    const attempts = Math.max(1, Math.min(2, Number(options.retries) || 2));
    for (let attempt=0;attempt<attempts;attempt++) {
      try {
        const response = await req(url, {
          headers:{...API_HEADERS,...(options.headers || {})},
          method:options.method || "GET", body:options.body,
          timeout:options.timeout || 12000, callTimeout:options.callTimeout || 15000
        });
        const code = Number(response && response.code) || 0;
        if (!response || response.error || code < 200 || code >= 300) {
          if (attempt+1<attempts && (!code || code>=500)) continue;
          return {};
        }
        const data = JSON.parse(text(response.content));
        return isPlainObject(data) ? data : {};
      } catch (_) { if (attempt+1>=attempts) return {}; }
    }
    return {};
  }

  safeJson(value) { try { return JSON.parse(text(value)); } catch (_) { return null; } }

  async lanzouGet(url, referer = "", cookie = "", noRedirect = false) {
    const headers = {
      "User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.39 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.39",
      "Accept":"text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
      "Accept-Language":"zh-CN,zh;q=0.9,en;q=0.8",
      "Sec-Fetch-Dest":"document", "Sec-Fetch-Mode":"navigate", "Sec-Fetch-Site":"same-origin",
      "Sec-Fetch-User":"?1", "Upgrade-Insecure-Requests":"1"
    };
    if (referer) headers.Referer = referer;
    if (cookie) headers.Cookie = cookie;
    let response = {};
    try { response = await req(url,{headers,redirect:noRedirect?0:1,timeout:18000,callTimeout:20000}); } catch (_) { return {body:"",headers:{},code:0,cookie}; }
    let body = text(response.content), nextCookie = cookie;
    for (let attempt=0;attempt<8;attempt++) {
      const m = body.match(/arg1=['\"]([0-9A-Z]+)['\"]/i);
      if (!m) break;
      const box = new Array(m[1].length).fill(0), order = [6,28,34,31,33,18,30,23,9,8,19,38,17,24,0,5,32,21,10,22,25,14,15,3,16,27,13,35,2,29,11,26,4,36,1,39,37,7,20,12];
      for (let i=0;i<order.length && i<m[1].length;i++) if (order[i]<box.length) box[order[i]]=m[1].charCodeAt(i);
      const mask = "3000176000856006061501533003690027800375";
      let value = "";
      for(let i=0;i<Math.min(box.length,mask.length)-1;i+=2){
        const pair = String.fromCharCode(box[i],box[i+1]);
        const n = parseInt(pair,16), x = parseInt(mask.slice(i,i+2),16);
        if(!Number.isFinite(n)||!Number.isFinite(x)) break;
        value += (n^x).toString(16).padStart(2,"0");
      }
      if(!value) break;
      nextCookie = "acw_sc__v2="+value;
      const retryHeaders = {...headers,Cookie:nextCookie};
      try { response = await req(url,{headers:retryHeaders,redirect:noRedirect?0:1,timeout:18000,callTimeout:20000}); } catch (_) { break; }
      body = text(response.content);
    }
    return {body,headers:response.headers||{},code:Number(response.code)||0,cookie:nextCookie};
  }

  async lanzouForm(url, data, referer, cookie = "") {
    const headers = {
      "User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.39 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.39",
      "Accept":"application/json, text/javascript, */*; q=0.01",
      "Content-Type":"application/x-www-form-urlencoded; charset=UTF-8",
      "X-Requested-With":"XMLHttpRequest", "Origin":new URL(referer).origin, "Referer":referer
    };
    if(cookie) headers.Cookie=cookie;
    const body=Object.keys(data).map(k=>encodeURIComponent(k)+"="+encodeURIComponent(text(data[k]))).join("&");
    try {
      const r=await req(url,{method:"POST",headers,body,timeout:18000,callTimeout:20000});
      if(!r||r.error||Number(r.code)<200||Number(r.code)>=300) return null;
      return JSON.parse(text(r.content));
    } catch (_) { return null; }
  }

  async resolveLanzouShare(shareUrl, selectedFid = "", listOnly = false, savedHost = "", savedCookie = "") {
    const url=text(shareUrl);
    const match=url.match(/^(https?:\/\/[a-z0-9.-]*lanzou[a-z]*\.(?:com|net|org|cn))\/([^/?#]+)/i);
    if(!match) return null;
    const host= savedHost || match[1], shareId=match[2], sharePage=host+"/"+shareId;
    const page=await this.lanzouGet(sharePage,host+"/",savedCookie);
    let html=page.body, cookie=page.cookie;
    if(!html || /取消分享|来晚啦/.test(html)) return null;
    let files=[];
    if(/filemoreajax\.php|pwdload|passwddiv/.test(html)){
      const vars={};
      for(const m of html.matchAll(/var\s+(\w+)\s*=\s*['\"]([^'\"]*)['\"]/g)) vars[m[1]]=m[2];
      const fid=(html.match(/file=(\d+)/)||[])[1]||"";
      const uid=(html.match(/['\"]uid['\"]\s*:\s*['\"]([^'\"]*)['\"]/i)||[])[1]||"";
      const puid=(html.match(/['\"]puid['\"]\s*:\s*['\"]([^'\"]*)['\"]/i)||[])[1]||"";
      const tv=(html.match(/['\"]t['\"]\s*:\s*(\w+)/)||[])[1]||"";
      const kv=(html.match(/['\"]k['\"]\s*:\s*(\w+)/)||[])[1]||"";
      const pwd=getPanPasscode(url);

      if(!fid||!pwd) return null;
      const data=await this.lanzouForm(host+"/filemoreajax.php?file="+fid,{lx:2,fid,uid,puid,pg:1,rep:0,t:vars[tv]||"",k:vars[kv]||"",up:1,ls:1,pwd},sharePage,cookie);
      if(!data||!["1","6"].includes(String(data.zt))) return null;
      files=(data.text||[]).map(x=>({fid:text(x.id),name:text(x.name_all||x.id),size:text(x.size),host,shareId,cookie})).filter(x=>x.fid&&isPanVideoName(x.name));
    } else if(/<iframe/i.test(html)){
      const title=(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||[])[1]||shareId;
      files=[{fid:shareId,name:title.replace(/<[^>]+>/g,"").replace(/\s*-\s*蓝奏云.*/,"").trim()||shareId,host,shareId,cookie}];
    } else {
      const sub=(html.match(/(?:folderlink|mbxfolder)[^>]+href=['\"]\/([^'\"]+)/i)||[])[1];
      if(sub) return null;
    }
    if(!files.length) return null;
    if(listOnly) return {files,kind:"蓝奏",host,cookie};
    const item=selectedFid?files.find(x=>x.fid===text(selectedFid)):files[0];
    if(!item)return null;
    const first=await this.lanzouGet(host+"/"+item.fid,host+"/",item.cookie);
    const iframe=(first.body.match(/<iframe[^>]+src=['\"]([^'\"]+)/i)||[])[1];
    if(!iframe) return null;
    const iframeUrl=new URL(iframe,host).toString();
    const frame=await this.lanzouGet(iframeUrl,host+"/"+item.fid,first.cookie);
    const t=frame.body;
    const ajax=(t.match(/var\s+ajaxdata\s*=\s*['\"]([^'\"]*)/i)||[])[1]||"";
    const sign=(t.match(/var\s+wp_sign\s*=\s*['\"]([^'\"]*)/i)||[])[1]||"";
    const kd=(t.match(/var\s+kdns\s*=\s*(\d+)/i)||[])[1]||"0";
    let endpoints=[];
    for(const m of t.matchAll(/var\s+domain[12]\s*=\s*['\"]([^'\"]+)/gi)) endpoints.push(m[1]);
    if(!endpoints.length){const p=(t.match(/url\s*:\s*['\"](\/ajaxfiles\.php\?file=\d+)/i)||[])[1];if(p)endpoints.push(host+p);}
    if(!ajax||!sign||!endpoints.length) return null;
    let direct="";
    for(const endpoint of endpoints){
      const result=await this.lanzouForm(endpoint,{action:"downprocess",websignkey:ajax,signs:ajax,sign,websign:"",kd,ves:1},host+"/"+item.fid,frame.cookie);
      if(!result||String(result.zt)!=="1"||!result.dom||!result.url) continue;
      const download=text(result.dom).replace(/\/$/,"")+"/file/"+text(result.url).replace(/^\//,"");
      let dl=await this.lanzouGet(download,host+"/"+item.fid,frame.cookie,true);
      if(dl.headers){for(const k of Object.keys(dl.headers))if(k.toLowerCase()==="location")direct=text(dl.headers[k]);}
      if(direct) break;
      if(/down_r/.test(dl.body)&&/ajax\.php/.test(dl.body)){
        const file=(dl.body.match(/['\"]file['\"]\s*:\s*['\"]([^'\"]+)/)||[])[1]||"";
        const sig=(dl.body.match(/['\"]sign['\"]\s*:\s*['\"]([^'\"]+)/)||[])[1]||"";
        const el=(dl.body.match(/down_r\((\d+)\)/)||[])[1]||"2";
        if(file&&sig){const ajaxUrl=download.split("?")[0].replace(/\/$/,"")+"/ajax.php";
          const check=await this.lanzouForm(ajaxUrl,{file,el,sign:sig},download,dl.cookie);
          if(check&&String(check.zt)==="1"&&check.url){direct=text(check.url);break;}}
      }
      const j=this.safeJson(dl.body); if(j&&j.url){direct=text(j.url);break;}
    }
    if(!direct) return null;
    if (!isHttpUrl(direct)) return null;
    return {url:direct,header:{"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.39 Chrome/131.0.0.0 Safari/537.39","Referer":host+"/"+item.fid},name:item.name,fid:item.fid,kind:"蓝奏"};
  }
  yidongB64Encode(value) {
    const key = "PVGDwmcvfs1uV3d1";
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    let iv = "";
    for (let i=0;i<16;i++) iv += chars.charAt(Math.floor(Math.random()*chars.length));
    const encrypted = aesX("AES/CBC",true,String(value),false,key,iv,true);
    const raw = iv + atob(encrypted);
    return btoa(raw);
  }

  yidongB64Decode(value) {
    const key = "PVGDwmcvfs1uV3d1";
    const raw = atob(text(value));
    if (raw.length < 32) throw new Error("移动云盘密文长度无效");
    const iv = raw.slice(0,16), cipher = btoa(raw.slice(16));
    return aesX("AES/CBC",false,cipher,true,key,iv,false);
  }

  async yidongPost(path, payload) {
    const headers = {
      "User-Agent":"Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0",
      "Accept":"application/json, text/plain, */*",
      "Content-Type":"application/json;charset=UTF-8",
      "X-Deviceinfo":"||9|12.27.0|firefox|140.0|12b780037221ab547c682223327dc9cd||linux unknow|1920X526|zh-CN|||",
      "hcy-cool-flag":"1", "CMS-DEVICE":"default", "x-m4c-caller":"PC",
      "X-Yun-Api-Version":"v1", "Origin":"https://yun.139.com", "Referer":"https://yun.139.com/"
    };
    for (let attempt=0;attempt<3;attempt++) {
      try {
        const body = this.yidongB64Encode(JSON.stringify(payload));
        const response = await req("https://share-kd-njs.yun.139.com/yun-share"+path,{
          method:"POST",headers,body,timeout:20000,callTimeout:22000
        });
        if (!response || response.error || Number(response.code)<200 || Number(response.code)>=300) continue;
        const decoded = this.yidongB64Decode(text(response.content));
        const data = JSON.parse(text(decoded));
        if (data && String(data.resultCode)==="0") return data;
      } catch (_) {}
    }
    return null;
  }

  async resolveYidongShare(shareUrl, selectedFid = "", listOnly = false) {
    const url = text(shareUrl);
    const match = url.match(/yun\.139\.com\/shareweb\/#?\/?w?\/i\/([A-Za-z0-9]+)/i);
    if (!match) return null;
    const linkId = match[1];
    const passwd = getPanPasscode(url);

    const files = [], seenFiles = new Set(), seenFolders = new Set(["root"]);
    let current = [""];
    for (let depth=0;depth<4 && current.length;depth++) {
      const next = [];
      for (const parent of current.slice(0,8)) {
        const reqData = {account:"",linkID:linkId,pCaID:parent || "root"};
        if (passwd) reqData.passwd = passwd;
        const data = await this.yidongPost("/richlifeApp/devapp/IOutLink/getOutLinkInfoV6",{getOutLinkInfoReq:reqData});
        if (!data) continue;
        const rows = data.data || {};
        for (const item of (rows.coLst || [])) {
          const fid = text(item.coID), suffix = text(item.coSuffix).replace(/^\./,"").toLowerCase();
          const name = text(item.coName || fid);
          if (fid && !seenFiles.has(fid) && (/^(mp4|mkv|mov|m4v|avi|ts|m3u8|flv|webm|mpg|mpeg|3gp)$/i.test(suffix) || isPanVideoName(name))) {
            seenFiles.add(fid);
            files.push({fid,name,size:text(item.coSize),linkId});
          }
        }
        for (const folder of (rows.caLst || []).slice(0,3)) {
          const folderId = text(folder.caID);
          if (folderId && !seenFolders.has(folderId)) { seenFolders.add(folderId); next.push(folderId); }
        }
        if (files.length>=60) break;
      }
      current = next.slice(0,8);
      if (files.length>=60) break;
    }
    if (!files.length) return null;
    if (listOnly) return {files,kind:"移动云盘"};
    const item = selectedFid ? files.find(x=>x.fid===text(selectedFid)) : files[0];
    if (!item) return null;
    const data = await this.yidongPost("/richlifeApp/devapp/IOutLink/getContentInfoFromOutLink",{
      getContentInfoFromOutLinkReq:{account:"",linkID:linkId,contentId:item.fid}
    });
    const info = data && data.data && data.data.contentInfo;
    const candidates = [info && info.presentHURL, info && info.presentURL, info && info.presentLURL].map(text).filter(isHttpUrl);
    if (!candidates.length) return null;
    let direct = candidates[0];
    if (/\.m3u8(?:$|[?#])/i.test(direct)) {
      try {
        const master = await req(direct,{headers:{"User-Agent":"Mozilla/5.0 Firefox/140.0","Referer":"https://yun.139.com/"},timeout:12000,callTimeout:15000});
        const playlist = text(master && master.content);
        if (master && Number(master.code)>=200 && Number(master.code)<300 && validM3u8Body(playlist)) {
          const lines = playlist.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
          let best="",area=-1;
          for(let i=0;i<lines.length;i++) if(lines[i].startsWith("#EXT-X-STREAM-INF")){
            const m=lines[i].match(/RESOLUTION=(\d+)x(\d+)/i);
            const bandwidth=Number((lines[i].match(/BANDWIDTH=(\d+)/i)||[])[1])||0;
            const size=m?Number(m[1])*Number(m[2]):bandwidth;
            const child=lines.slice(i+1).find(x=>x && !x.startsWith("#"));
            if(child && size>area){area=size;best=child;}
          }
          if(best) {
            const childUrl=withInheritedQuery(best,direct);
            if(isHttpUrl(childUrl)) direct=childUrl;
          }
        }
      } catch (_) {}
    }
    if (!isHttpUrl(direct)) return null;
    return {url:direct,header:{"User-Agent":"Mozilla/5.0 Firefox/140.0","Referer":"https://yun.139.com/"},name:item.name,fid:item.fid,kind:"移动云盘"};
  }
  feijiEncryptHex(value) {
    const key = "dingHao-disk-app";
    const b64 = aesX("AES/ECB", true, String(value), false, key, "", true);
    const raw = atob(b64);
    let hex = "";
    for (let i = 0; i < raw.length; i++) hex += raw.charCodeAt(i).toString(16).padStart(2,"0");
    return hex.toUpperCase();
  }

  feijiUuid() {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let out = "";
    for (let i = 0; i < 20; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
    return out;
  }

  async resolveFeijiShare(shareUrl, selectedFid = "", listOnly = false, savedUuid = "") {
    const url = text(shareUrl);
    const match = url.match(/share\.feijipan\.com\/s\/([A-Za-z0-9]+)/i);
    if (!match) return null;
    const shareId = match[1], uuid = savedUuid || this.feijiUuid();
    const code = getPanPasscode(url);
    // Keep the raw code if a provider returns malformed percent-encoding.

    const common = {devType:6,devModel:"Chrome",uuid,extra:2,timestamp:this.feijiEncryptHex(String(Date.now())),shareId,type:0,offset:1,limit:110,referer:""};
    if (code) common.code = code;
    const browserHeaders = {
      "User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
      "Accept":"text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
      "Accept-Language":"zh-CN,zh;q=0.9",
      "sec-ch-ua":'"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
      "sec-ch-ua-mobile":"?0", "sec-ch-ua-platform":'"Windows"',
      "Sec-Fetch-Dest":"document", "Sec-Fetch-Mode":"navigate", "Sec-Fetch-Site":"same-site",
      "Sec-Fetch-User":"?1", "Upgrade-Insecure-Requests":"1"
    };
    const headers = {...browserHeaders,"Origin":"https://share.feijipan.com","Referer":"https://share.feijipan.com/s/"+shareId,"appToken":""};
    let data = {};
    try {
      const response = await req("https://api.feijipan.com/ws/recommend/list?"+encodeQuery(common),{method:"POST",headers,timeout:18000,callTimeout:20000});
      if (!response || response.error || Number(response.code) < 200 || Number(response.code) >= 300) return null;
      data = JSON.parse(text(response.content));
    } catch (_) { return null; }
    if (!data || !["0","None","null","","undefined"].includes(String(data.status))) return null;
    const files = [], seenFiles = new Set();
    for (const group of (data.list || [])) for (const item of (group.fileList || [])) {
      const fid = text(item.fileId), name = text(item.fileName || fid);
      if (fid && !seenFiles.has(fid) && isPanVideoName(name)) {
        seenFiles.add(fid);
        files.push({fid,name,size:text(item.fileSize),uuid});
      }
    }
    if (!files.length) return null;
    if (listOnly) return {files,kind:"小飞机",uuid,shareId};
    const item = selectedFid ? files.find(x => x.fid === text(selectedFid)) : files[0];
    if (!item) return null;
    const now = String(Date.now());
    const params = {downloadId:this.feijiEncryptHex(item.fid+"|"),enable:1,devType:6,uuid:item.uuid,timestamp:this.feijiEncryptHex(now),auth:this.feijiEncryptHex(item.fid+"|"+now),shareId};
    let redirect = {};
    try { redirect = await req("https://api.feijipan.com/ws/file/redirect?"+encodeQuery(params),{headers:{...browserHeaders,"Referer":"https://share.feijipan.com/s/"+shareId,"appToken":""},redirect:0,timeout:18000,callTimeout:20000}); } catch (_) { return null; }
    const responseHeaders = redirect && redirect.headers ? redirect.headers : {};
    let direct = "";
    for (const key of Object.keys(responseHeaders)) if (key.toLowerCase() === "location") direct = text(responseHeaders[key]);
    if (!direct && redirect && /^https?:\/\//i.test(text(redirect.content))) direct = text(redirect.content);
    if (!direct) return null;
    if (!isHttpUrl(direct)) return null;
    return {url:direct,header:{"User-Agent":headers["User-Agent"]},name:item.name,fid:item.fid,kind:"小飞机"};
  }
  async resolvePanShare(shareUrl, selectedFid = "", listOnly = false) {
    const url = text(shareUrl);
    let m = url.match(/drive\.uc\.cn\/s\/([0-9a-z_-]+)/i);
    const isUC = !!m;
    if (!m) m = url.match(/pan\.quark\.cn\/s\/([0-9a-z_-]+)/i);
    if (!m) return null;
    const pwdId = m[1];
    const passcode = getPanPasscode(url);

    const uc = isUC;
    const api = uc ? "https://pc-api.uc.cn/1/clouddrive" : "https://drive-pc.quark.cn/1/clouddrive";
    const referer = uc ? "https://drive.uc.cn" : "https://pan.quark.cn";
    const common = {"Referer":referer,"Content-Type":"application/json; charset=utf-8"};
    const tokenData = await this.panRequest(api + "/share/sharepage/token?__t=" + Date.now(), {
      method:"POST",headers:common,body:JSON.stringify({pwd_id:pwdId,passcode})
    });
    const stoken = text(isPlainObject(tokenData.data) ? tokenData.data.stoken : "");
    if (!stoken) return null;
    const files = [], seenFiles = new Set(), seenDirs = new Set();
    const walk = async (dir, depth) => {
      const dirKey = text(dir || "0");
      if (depth > 5 || files.length >= 80 || seenDirs.has(dirKey)) return;
      seenDirs.add(dirKey);
      const pr = uc ? "UCBrowser" : "ucpro";
      for (let page = 1; page <= 5 && files.length < 80; page++) {
        const endpoint = api + "/share/sharepage/detail?pr=" + pr + "&fr=pc" +
          "&pwd_id=" + encodeURIComponent(pwdId) + "&stoken=" + encodeURIComponent(stoken) +
          "&pdir_fid=" + encodeURIComponent(dir) + "&force=0&_page=" + page +
          "&_size=50&_sort=file_type%3Aasc%2Cfile_name%3Aasc";
        const listing = await this.panRequest(endpoint,{headers:common});
        const items = ((listing.data || {}).list || []);
        if (!items.length) break;
        for (const item of items) {
          if (item.dir) await walk(text(item.fid || "0"),depth+1);
          else if (item.file && isPanVideoName(item.file_name) && !seenFiles.has(text(item.fid))) {
            seenFiles.add(text(item.fid));
            files.push(item);
            if (files.length >= 80) break;
          }
        }
        if (items.length < 50) break;
      }
    };
    await walk("0",0);
    if (!files.length) return null;
    if (listOnly) return {files:files.filter(x => x.fid && x.share_fid_token).map(x => ({fid:text(x.fid),name:text(x.file_name)})),kind:uc ? "UC" : "夸克"};
    const item = selectedFid ? files.find(x => text(x.fid) === text(selectedFid)) : (files.find(x => isPanVideoName(x.file_name)) || files[0]);
    if (!item) return null;
    const fid = text(item.fid), fidToken = text(item.share_fid_token);
    if (!fid || !fidToken) return null;
    const body = JSON.stringify({fids:[fid],fids_token:[fidToken],pwd_id:pwdId,stoken,speedup_session:""});
    const download = await this.panRequest(api + "/file/download?pr=" + (uc ? "UCBrowser" : "pc") + "&fr=wechat",{
      method:"POST",headers:common,body,timeout:20000,callTimeout:22000
    });
    const row = Array.isArray(download.data) ? download.data[0] : null;
    const direct = text(row && row.download_url);
    if (!isHttpUrl(direct)) return null;
    const headers = {"User-Agent":API_HEADERS["User-Agent"],"Accept-Encoding":"identity",
      "Referer":uc ? direct + "\\" : referer};
    return {url:direct,header:headers,name:text(item.file_name),fid,kind:uc ? "UC" : "夸克"};
  }

  async panDetail(id) {
    const raw = text(id).slice(PAN_PREFIX.length);
    const split = raw.indexOf("?title=");
    const encodedUrl = split >= 0 ? raw.slice(0,split) : raw;
    const encodedTitle = split >= 0 ? raw.slice(split + 7) : "";
    let url = "", title = "";
    try { url = decodeURIComponent(encodedUrl); } catch (_) { url = encodedUrl; }
    try { title = decodeURIComponent(encodedTitle); } catch (_) { title = encodedTitle; }
    const kind = panType(url);
    if (!url || !kind) return {list:[]};
    const name = title || kind + "分享资源";
    if (kind === "小飞机") {
      const listing = await this.resolveFeijiShare(url, "", true);
      if (listing && listing.files.length) {
        const episodes = listing.files.map((item,index) => {
          const playId = "lgpanfile:" + encodeURIComponent(JSON.stringify({kind:"小飞机",url,fid:item.fid,uuid:item.uuid}));
          return (item.name || ("视频"+(index+1))) + "$" + playId;
        });
        return {list:[{vod_id:id,vod_name:name,vod_pic:"",vod_remarks:"小飞机 · "+episodes.length+"个视频",vod_content:"已读取小飞机分享目录，选择对应视频文件播放。",vod_play_from:"小飞机网盘文件",vod_play_url:episodes.join("#")}]};
      }
    }
    if (kind === "移动云盘") {
      const listing = await this.resolveYidongShare(url,"",true);
      if (listing && listing.files.length) {
        const episodes = listing.files.map((item,index)=>{
          const playId = "lgpanfile:"+encodeURIComponent(JSON.stringify({kind:"移动云盘",url,fid:item.fid}));
          return (item.name || ("视频"+(index+1)))+"$"+playId;
        });
        return {list:[{vod_id:id,vod_name:name,vod_pic:"",vod_remarks:"移动云盘 · "+episodes.length+"个视频",vod_content:"已读取移动云盘分享目录，选择视频文件播放。",vod_play_from:"移动云盘文件",vod_play_url:episodes.join("#")}]};
      }
    }
    if (kind === "蓝奏") {
      const listing = await this.resolveLanzouShare(url,"",true);
      if(listing && listing.files.length){
        const episodes=listing.files.map((item,index)=>{
          const playId="lgpanfile:"+encodeURIComponent(JSON.stringify({kind:"蓝奏",url,fid:item.fid,host:item.host,cookie:item.cookie}));
          return (item.name||("视频"+(index+1)))+"$"+playId;
        });
        return {list:[{vod_id:id,vod_name:name,vod_pic:"",vod_remarks:"蓝奏 · "+episodes.length+"个文件",vod_content:"已读取蓝奏云分享目录，选择文件播放。",vod_play_from:"蓝奏云文件",vod_play_url:episodes.join("#")}]};
      }
    }
    if (kind === "UC" || kind === "夸克") {
      const listing = await this.resolvePanShare(url, "", true);
      if (listing && listing.files.length) {
        const episodes = listing.files.map((item,index) => {
          const playId = "lgpanfile:" + encodeURIComponent(JSON.stringify({url,fid:item.fid}));
          return (item.name || ("视频"+(index+1))) + "$" + playId;
        });
        return {list:[{vod_id:id,vod_name:name,vod_pic:"",
          vod_remarks:kind+" · "+episodes.length+"个视频",
          vod_content:"已读取分享目录，选择对应视频文件播放。",
          vod_play_from:kind+"网盘文件",vod_play_url:episodes.join("#")}]};
      }
    }
    return {list:[{vod_id:id,vod_name:name,vod_pic:"",vod_remarks:kind+"分享链接",
      vod_content:"当前客户端未能自动读取分享目录，可尝试打开原分享链接。",
      vod_play_from:kind+"分享链接",vod_play_url:"打开分享链接$"+url}]};
  }
  async searchContent(key, quick, pg = "1") {
    const page = String(pg || "1");
    const data = await this.api("search", {text:text(key), pg:page, token:""});
    const cms = (data.list || []).filter(x => x && typeof x === "object").map(x => this.card(x));
    const pans = await this.panSearch(key, page);
    return {
      list:cms.concat(pans),
      page:Number(page) || 1, pagecount:Number(data.pagecount || 9999),
      limit:Number(data.limit || 18), total:Number(data.total || 0)
    };
  }

  async meta(id) {
    const data = await this.api("video_detail", {id:text(id), token:""});
    const object = value => value && typeof value === "object" && !Array.isArray(value);
    const playKeys = ["vod_url_with_player","vodUrlWithPlayer","player_list","playerList","players",
      "vod_play_from","vod_play_url","play_from","play_url","playUrl","urls","url","sources","play"];
    // Prefer the deepest object carrying actual playback data. Some CMS
    // responses wrap play fields under data/result while the outer object
    // only contains vod_id and vod_name; returning that wrapper loses all lines.
    const findItem = (root) => {
      // Match the CMS response contract used by the Python adapter first:
      // video_detail.data (object/list), then video_detail.list[0].
      // Only fall back to a recursive scan when those documented containers
      // are absent, so a nested player-map object cannot replace the VOD item.
      const parseContainer = value => {
        if (typeof value === "string") {
          try { return JSON.parse(value); } catch (_) { return value; }
        }
        return value;
      };
      let preferred = parseContainer(root && root.data);
      if (Array.isArray(preferred)) preferred = preferred.find(object) || null;
      if (object(preferred)) return preferred;
      const rows = parseContainer(root && root.list);
      if (Array.isArray(rows)) {
        const row = rows.find(object);
        if (row) return row;
      }

      let best = null, bestScore = -1;
      const seen = new Set();
      const walk = (value, depth = 0) => {
        if (depth > 10 || value == null) return;
        if (typeof value === "string") {
          const raw = value.trim();
          if (/^[\\[{]/.test(raw)) {
            try { walk(JSON.parse(raw), depth + 1); } catch (_) {}
          }
          return;
        }
        if (typeof value !== "object" || seen.has(value)) return;
        seen.add(value);
        if (Array.isArray(value)) {
          for (const child of value) walk(child, depth + 1);
          return;
        }
        let score = 0;
        for (const key of Object.keys(value)) {
          if (playKeys.includes(key)) {
            score += 8;
            const candidate = value[key];
            if (candidate != null && text(candidate) !== "" &&
                !(Array.isArray(candidate) && !candidate.length) &&
                !(object(candidate) && !Object.keys(candidate).length)) score += 16;
          } else if (/play|player|source|url|线路|播放/i.test(key)) score += 2;
        }
        if (value.vod_id != null || value.id != null) score += 2;
        if (value.vod_name != null || value.title != null || value.name != null) score += 2;
        if (score > bestScore) { best = value; bestScore = score; }
        for (const child of Object.values(value)) walk(child, depth + 1);
      };
      walk(root);
      return bestScore > 0 ? best : null;
    };
    const item = findItem(data);
    if (!item) return null;
    const vod = {...item};
    const sources = [];
    const addSource = (label, value, depth = 0) => {
      if (depth > 8 || value == null) return;
      if (typeof value === "string" || typeof value === "number") {
        const raw = String(value).trim();
        if (!raw) return;
        if (/^[\[{]/.test(raw)) {
          try { const parsed = JSON.parse(raw); if (parsed && typeof parsed === "object") { addSource(label, parsed, depth + 1); return; } } catch (_) {}
        }
        if (/^https?:\/\//i.test(raw)) { sources.push([text(label || "4K线路"), raw]); return; }
        if (raw.includes("://") && (raw.includes("$") || raw.includes("#"))) { sources.push([text(label || "4K线路"), raw]); return; }
        return;
      }
      if (Array.isArray(value)) {
        value.forEach((child,index) => addSource(label || ("线路"+(index+1)), child, depth + 1));
        return;
      }
      if (object(value)) {
        const name = value.name || value.player || value.code || value.from || value.flag || label || "4K线路";
        const url = value.url || value.play_url || value.playUrl || value.vod_url || value.vod_play_url || value.link || value.src || value.m3u8;
        if (url != null) { addSource(name, url, depth + 1); return; }
        // CMS player maps often use arbitrary line names as object keys
        // (for example "高清", "线路1", or provider names). Traverse every
        // child like the Python adapter instead of filtering keys by spelling.
        for (const [key,child] of Object.entries(value)) {
          if (child != null) addSource(label || key, child, depth + 1);
        }
      }
    };
    const candidateKeys = ["vod_url_with_player","vodUrlWithPlayer","player_list","playerList","players",
      "vod_play_url","play_url","playUrl","urls","sources","play","vod_play","play_data"];
    const seenNodes = new Set();
    const collectCandidates = (node, depth = 0) => {
      if (depth > 9 || node == null) return;
      if (typeof node === "string") {
        const raw = node.trim();
        if (/^[\\[{]/.test(raw)) {
          try { collectCandidates(JSON.parse(raw), depth + 1); } catch (_) {}
        }
        return;
      }
      if (typeof node !== "object" || seenNodes.has(node)) return;
      seenNodes.add(node);
      if (Array.isArray(node)) {
        for (const child of node) collectCandidates(child, depth + 1);
        return;
      }
      for (const key of candidateKeys) {
        if (node[key] != null) addSource(key, node[key]);
      }
      // Some CMS versions wrap the VOD record in info/result/vod objects;
      // inspect nested records for known playback fields, but never treat
      // arbitrary cover/poster URLs as playback sources.
      for (const child of Object.values(node)) collectCandidates(child, depth + 1);
    };
    collectCandidates(item);
    if (!sources.length) collectCandidates(data);
    if (!sources.length) {
      const fromValue = text(item.vod_play_from || item.play_from || item.from || item.source);
      const urlValue = text(item.vod_play_url || item.play_url || item.playUrl || item.urls);
      const splitGroups = value => value.includes("$$$") ? value.split("$$$") : (value ? [value] : []);
      const froms = splitGroups(fromValue), groups = splitGroups(urlValue);
      groups.forEach((group,index) => sources.push([text(froms[index] || ("线路"+(index+1))).replace(/^[$ ]+|[$ ]+$/g,""),group.replace(/^[$ ]+|[$ ]+$/g,"")]));
    }
    const groups = [];
    for (const [label, rawValue] of sources) {
      const raw = text(rawValue);
      const pairs = raw.includes("$") ? raw.split("#").filter(x => x.includes("$")) :
        (/^https?:\/\//i.test(raw) ? [text(label)+"$"+raw] : []);
      const eps = [];
      for (const pair of pairs) {
        const pos = pair.indexOf("$");
        const name = pair.slice(0,pos).trim() || "播放";
        const url = pair.slice(pos+1).trim();
        if (/^https?:\/\//i.test(url)) eps.push(name+"$"+PREFIX+url);
      }
      if (!eps.length) continue;
      let line = text(label).replace(/[$#]/g," ").trim() || "高码云";
      if (!line.toUpperCase().includes("4K")) line = "4K·"+line;
      if (!groups.some(g => g[0] === line)) groups.push([line,eps]);
      if (groups.length >= 8) break;
    }
    this.lastMetaDebug = "影片字段：" + Object.keys(item).slice(0,24).join(",") +
      "；识别播放字段：" + candidateKeys.filter(key => item[key] != null).join(",") +
      "；候选线路数：" + sources.length + "；有效线路数：" + groups.length;
    return {vod,groups};
  }

  async detailContent(ids) {
    const id = Array.isArray(ids) ? ids[0] : ids;
    if (text(id).startsWith(PAN_PREFIX)) return await this.panDetail(text(id));
    const rawId = text(id).startsWith(PREFIX) ? text(id).slice(PREFIX.length) : text(id);
    const cacheKey = "detail:" + rawId;
    const cached = this.detailCache.get(cacheKey);
    if (cached && Date.now() - cached.time < 300000) return {list:[cached.vod]};
    if (cached) this.detailCache.delete(cacheKey);
    this.lastApiDebug = "尚未请求";
    this.lastMetaDebug = "";
    const result = await this.meta(rawId);
    if (!result) return {list:[{
      vod_id:PREFIX+rawId, vod_name:"4K详情诊断", vod_pic:"",
      vod_remarks:"详情数据未识别",
      vod_content:"请求影片ID：" + rawId + "\n" + (this.lastApiDebug || "接口没有返回有效数据")
    }]};
    const vod = result.vod;
    const groups = result.groups;
    if (groups.length) {
      vod.vod_play_from = groups.map(x=>x[0]).join("$$$");
      vod.vod_play_url = groups.map(x=>x[1].join("#")).join("$$$");
    } else {
      vod.vod_play_from = "";
      vod.vod_play_url = "";
      vod.vod_content = text(vod.vod_content) + "\n【4K诊断】" +
        (this.lastApiDebug || "") + "\n" + (this.lastMetaDebug || "未识别影片对象或播放字段");
    }
    this.detailCache.set(cacheKey,{time:Date.now(),vod});
    pruneCache(this.detailCache,200);
    return {list:[vod]};
  }

  async playerContent(flag, id, vipFlags) {
    const playId = text(id);
    if (playId.startsWith("lgpanfile:")) {
      let selected = null;
      try { selected = JSON.parse(decodeURIComponent(playId.slice("lgpanfile:".length))); } catch (_) {}
      if (!selected || !selected.url || !selected.fid) return {parse:0,url:"",msg:"网盘文件参数无效"};
      try {
        const resolved = selected.kind === "小飞机" ? await this.resolveFeijiShare(selected.url, selected.fid, false, selected.uuid) : selected.kind === "移动云盘" ? await this.resolveYidongShare(selected.url, selected.fid, false) : selected.kind === "蓝奏" ? await this.resolveLanzouShare(selected.url, selected.fid, false, selected.host, selected.cookie) : await this.resolvePanShare(selected.url, selected.fid);
        if (resolved && isHttpUrl(resolved.url)) return {parse:0,url:resolved.url,header:resolved.header || {}};
      } catch (_) {}
      return {parse:0,url:"",msg:"该视频暂时无法获取直链，请稍后重试"};
    }
    if (playId.startsWith(PAN_PREFIX)) {
      let detail = {list:[]};
      try { detail = await this.panDetail(playId); } catch (_) {}
      const vod = (detail.list || [])[0];
      const share = vod && vod.vod_play_url ? vod.vod_play_url.split("$").slice(1).join("$") : "";
      if (!share) return {parse:0,url:"",msg:"网盘分享链接无效"};
      return {parse:1,url:share,msg:"交由客户端打开网盘分享链接"};
    }
    if (!playId.startsWith(PREFIX)) return {parse:0,url:playId};
    const raw = playId.slice(PREFIX.length);
    const cached = this.playCache.get(raw);
    if (cached && Date.now() - cached.time < 300000) {
      const cachedHeaders = {...PLAY_HEADERS};
      try { cachedHeaders.Referer = new URL(raw).origin + "/"; } catch (_) {}
      return {parse:0,url:cached.url,header:cachedHeaders};
    }
    if (cached) this.playCache.delete(raw);
    let url = raw;
    const h = hostOf(raw);
    if (!CLOUD_HOST.test(h)) {
      const encoded = encodeURIComponent(raw);
      const sourceReferer = (() => { try { return new URL(raw).origin + "/"; } catch (_) { return ""; } })();
      let resolved = "";
      for (const [hostIndex, parseId] of PARSE_COMBOS) {
        const host = PARSE_HOSTS[hostIndex];
        for (const scheme of ["https://","http://"]) {
          const target = scheme + host + "/api/index?appid=10001&videoUrl=" + encoded + "&parsesId=" + parseId;
          try {
            const response = await req(target,{headers:{...API_HEADERS,Referer:sourceReferer},timeout:8000,callTimeout:10000});
            if (response.error || Number(response.code) < 200 || Number(response.code) >= 300) continue;
            resolved = decode4k(response.content);
            if (resolved && isHttpUrl(resolved) && hostOf(resolved) !== host) break;
            resolved = "";
          } catch (_) {}
        }
        if (resolved) break;
      }
      if (resolved) url = resolved;
    }
    if (!url || url === raw && !CLOUD_HOST.test(h))
      return {parse:0,url:"",msg:"4K线路暂时无法换链，请切换线路或稍后重试"};
    this.playCache.set(raw,{time:Date.now(),url});
    pruneCache(this.playCache,200);
    let playHeaders = {...PLAY_HEADERS};
    try { playHeaders.Referer = new URL(raw).origin + "/"; } catch (_) {}
    return {parse:0,url,header:playHeaders};
  }

  async destroy() {
    this.detailCache.clear();
    this.playCache.clear();
  }
}

const spider = new LG4KZone();
export default {
  init: (ext) => spider.init(ext),
  home: (filter) => spider.homeContent(filter),
  homeVod: () => spider.homeVideoContent(),
  category: (tid, pg, filter, extend) => spider.categoryContent(tid, pg, filter, extend),
  search: (wd, quick, pg) => spider.searchContent(wd, quick, pg),
  detail: (id) => spider.detailContent(id),
  play: (flag, id, flags) => spider.playerContent(flag, id, flags),
  destroy: () => spider.destroy()
};
