// LG 4K Zone - generic TVBox QuickJS adapter
// Migrated first stage: 4K CMS home/category/search/detail/play.
// Pan aggregation is intentionally kept in the original Python Spider until ported.
// Uses the generic TVBox QuickJS globals: req() and aesX().

const CMS_HOSTS = ["http://fkcms.lyyytv.cn", "http://cms.lyyytv.cn"];
const PARSE_HOSTS = ["4kzj.lyyytv.cn", "yjy.lyyytv.cn", "fys.lyyytv.cn"];
const PARSE_COMBOS = [[0,10],[1,12],[0,9],[1,9],[2,16],[0,8]];
const K4_HOST = /(?:^|\.)(?:ym4kjx|hd4kjx|sd4kjx|mm4kjx|mv4kjx|vk4kjx)\.lyyyt(?:v|w)\.cn$/i;
const CLOUD_HOST = /(?:cmecloud\.cn|pan\.wo\.cn|telecomjs\.com|189\.cn|yuntong\.pan|wo\.cn)$/i;
const DROP_WORDS = ["无损音乐","音乐","专辑","MV"];
const PREFIX = "lg4k:";
const API_HEADERS = {"User-Agent":"okhttp/4.12.0","Accept-Encoding":"identity"};
const PLAY_HEADERS = {"User-Agent":"Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36","Accept":"*/*"};

function text(v) { return String(v == null ? "" : v).trim(); }
function hostOf(url) { try { return new URL(url).hostname.toLowerCase(); } catch (_) { return ""; } }
function is4k(url) { const h = hostOf(url); return !!h && (K4_HOST.test(h) || CLOUD_HOST.test(h)); }
function b64decode(s) { return atob(s); }
function encodeQuery(obj) {
  return Object.keys(obj).map(k => encodeURIComponent(k)+"="+encodeURIComponent(text(obj[k]))).join("&");
}
function decode4k(body) {
  let value = text(body);
  if (value.startsWith("{")) {
    try { const o = JSON.parse(value); value = text(o.url || o.playUrl); } catch (_) { return ""; }
  }
  if (!value.startsWith("http")) return "";
  const marker = "https://baidu.con/";
  if (!value.startsWith(marker)) return value;
  const rest = value.slice(marker.length);
  if (rest.length <= 16) return "";
  const key = rest.slice(0,16);
  try {
    const plain = aesX("CBC", false, rest.slice(16), true, key, key, false);
    const out = text(plain);
    return out.startsWith("http") ? out : "";
  } catch (_) { return ""; }
}

class LG4KZone {
  constructor() {
    this.classesCache = {time:0, list:[]};
    this.detailCache = new Map();
    this.playCache = new Map();
  }

  async init(ext = "") {
    this.ext = typeof ext === "string" ? (JSON.parse(ext || "{}")) : (ext || {});
  }

  async api(path, params = {}) {
    const query = encodeQuery(params);
    for (const host of CMS_HOSTS) {
      try {
        const response = await req(host + "/api.php/app/" + path + "?" + query, {
          headers: API_HEADERS, timeout: 12000, callTimeout: 15000
        });
        if (response.error || Number(response.code) !== 200) continue;
        const data = JSON.parse(text(response.content));
        if (!data || typeof data !== "object") continue;
        if (data.code != null && !["1","200"].includes(String(data.code))) continue;
        return data;
      } catch (_) {}
    }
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
    const data = await this.api("video", {tid:typeId, pg:String(page), limit:"18"});
    return {
      list:(data.list || []).filter(x => x && typeof x === "object").map(x => this.card(x)),
      page, pagecount:Number(data.pagecount || 9999), limit:Number(data.limit || 18), total:Number(data.total || 0)
    };
  }

  async searchContent(key, quick, pg = "1") {
    const page = String(pg || "1");
    const data = await this.api("search", {text:text(key), pg:page});
    return {
      list:(data.list || []).filter(x => x && typeof x === "object").map(x => this.card(x)),
      page:Number(page) || 1, pagecount:Number(data.pagecount || 9999),
      limit:Number(data.limit || 18), total:Number(data.total || 0)
    };
  }

  async meta(id) {
    const data = await this.api("video_detail", {id:text(id)});
    const item = data.data;
    if (!item || typeof item !== "object") return null;
    const vod = {...item};
    delete vod.vod_url_with_player;
    const sources = [];
    if (Array.isArray(item.vod_url_with_player)) {
      for (const p of item.vod_url_with_player) {
        if (p && p.url) sources.push([text(p.name || p.code || "4K线路"), text(p.url)]);
      }
    }
    if (!sources.length) {
      const froms = text(vod.vod_play_from).split("$$$");
      const groups = text(vod.vod_play_url).split("$$$");
      groups.forEach((g,i) => sources.push([froms[i] || "线路"+(i+1),g]));
    }
    const groups = [];
    for (const [label, raw] of sources) {
      const pairs = raw.split("#").filter(x => x.includes("$"));
      const eps = [];
      for (const pair of pairs) {
        const pos = pair.indexOf("$");
        const name = pair.slice(0,pos).trim(), url = pair.slice(pos+1).trim();
        if (url && is4k(url)) eps.push(name + "$" + PREFIX + url);
      }
      if (!eps.length || (pairs.length > 1 && eps.length === 1)) continue;
      let line = label.replace(/[$#]/g," ").trim() || "高码云";
      if (!line.toUpperCase().includes("4K")) line = "4K·" + line;
      groups.push([line,eps]);
      if (groups.length >= 2) break;
    }
    return {vod, groups};
  }

  async detailContent(ids) {
    const id = Array.isArray(ids) ? ids[0] : ids;
    const rawId = text(id).startsWith(PREFIX) ? text(id).slice(PREFIX.length) : text(id);
    const cacheKey = "detail:" + rawId;
    const cached = this.detailCache.get(cacheKey);
    if (cached && Date.now() - cached.time < 300000) return {list:[cached.vod]};
    const result = await this.meta(rawId);
    if (!result) return {list:[]};
    const vod = result.vod;
    const groups = result.groups;
    if (groups.length) {
      vod.vod_play_from = groups.map(x=>x[0]).join("$$$");
      vod.vod_play_url = groups.map(x=>x[1].join("#")).join("$$$");
    } else {
      vod.vod_play_from = "";
      vod.vod_play_url = "";
      vod.vod_content = text(vod.vod_content) + " 暂无可用的4K直连线路。";
    }
    this.detailCache.set(cacheKey,{time:Date.now(),vod});
    return {list:[vod]};
  }

  async playerContent(flag, id, vipFlags) {
    const playId = text(id);
    if (!playId.startsWith(PREFIX)) return {parse:0,url:playId};
    const raw = playId.slice(PREFIX.length);
    const cached = this.playCache.get(raw);
    if (cached && Date.now() - cached.time < 300000)
      return {parse:0,url:cached.url,header:PLAY_HEADERS};
    let url = raw;
    const h = hostOf(raw);
    if (!CLOUD_HOST.test(h)) {
      const encoded = encodeURIComponent(raw);
      for (const [hostIndex, parseId] of PARSE_COMBOS) {
        const host = PARSE_HOSTS[hostIndex];
        const target = "http://" + host + "/api/index?appid=10001&videoUrl=" + encoded + "&parsesId=" + parseId;
        try {
          const response = await this.net.req(target,{headers:API_HEADERS,timeout:25000,callTimeout:28000});
          if (response.error || Number(response.code) < 200 || Number(response.code) >= 300) continue;
          const decoded = decode4k(response.content);
          if (decoded) { url = decoded; break; }
        } catch (_) {}
      }
    }
    if (!url || url === raw && !CLOUD_HOST.test(h))
      return {parse:0,url:"",msg:"4K线路暂时无法换链，请切换线路或稍后重试"};
    this.playCache.set(raw,{time:Date.now(),url});
    return {parse:0,url,header:PLAY_HEADERS};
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
