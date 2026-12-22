// LG TV Player - cloud share link utilities
// Stage 1 of the PanSpider JavaScript port.
// Keep this module dependency-free so its logic can be inlined into clients
// that do not support relative JS imports.

const PAN_PATTERNS = [
  ["UC", /https?:\/\/drive\.uc\.cn\/s\/[A-Za-z0-9]+(?:\?[^\s"'<>]*)?/ig],
  ["夸克", /https?:\/\/pan\.quark\.cn\/s\/[A-Za-z0-9]+(?:\?[^\s"'<>]*)?/ig],
  ["小飞机", /https?:\/\/share\.feijipan\.com\/s\/[A-Za-z0-9]+(?:\?[^\s"'<>]*)?/ig],
  ["蓝奏", /https?:\/\/[A-Za-z0-9.-]*lanzou[A-Za-z]*\.(?:com|net|org|cn)\/[^\s"'<>]+/ig],
  ["移动云盘", /https?:\/\/yun\.139\.com\/shareweb\/(?:#?\/?w?\/)?i\/[A-Za-z0-9]+[^\s"'<>]*/ig]
];

function panText(value) {
  return String(value == null ? "" : value).replace(/&amp;/g, "&").trim();
}

function panKind(url) {
  const value = panText(url);
  for (const [kind, pattern] of PAN_PATTERNS) {
    pattern.lastIndex = 0;
    if (pattern.test(value)) return kind;
  }
  return "";
}

function panAddPassword(url, password) {
  const value = panText(url);
  const pwd = panText(password);
  if (!value || !pwd || /(?:[?&])(?:pwd|password|passcode)=/i.test(value)) return value;
  return value + (value.includes("?") ? "&" : "?") + "pwd=" + encodeURIComponent(pwd);
}

function panExtractLinks(source, title, maxPerKind = 30) {
  const raw = panText(source);
  const name = panText(title);
  const seen = new Set();
  const counts = Object.create(null);
  const output = [];
  // Accept raw share URLs and common JSON-ish records containing url/link + password.
  const records = [];
  try {
    const parsed = JSON.parse(raw);
    const walk = value => {
      if (Array.isArray(value)) return value.forEach(walk);
      if (!value || typeof value !== "object") return;
      const url = value.url || value.link || value.source_link || "";
      const password = value.password || value.pwd || value.code || "";
      if (url) records.push({url, password, title:value.note || value.title || value.name || name});
      Object.keys(value).forEach(k => {
        if (value[k] && typeof value[k] === "object") walk(value[k]);
      });
    };
    walk(parsed);
  } catch (_) {}
  if (!records.length) {
    for (const [kind, pattern] of PAN_PATTERNS) {
      pattern.lastIndex = 0;
      let match;
      while ((match = pattern.exec(raw))) records.push({url:match[0], password:"", title:name, kind});
    }
  }
  for (const record of records) {
    let url = panAddPassword(record.url, record.password);
    const kind = panKind(url) || record.kind || "";
    if (!kind || !url || seen.has(url)) continue;
    counts[kind] = counts[kind] || 0;
    if (counts[kind] >= maxPerKind) continue;
    seen.add(url);
    counts[kind]++;
    output.push({
      vod_id:url,
      vod_name:panText(record.title) || name || url,
      vod_pic:"",
      vod_remarks:kind + "分享链接",
      pan_kind:kind
    });
  }
  return output;
}

function panTagTitle(url, title) {
  const value = panText(url);
  const name = panText(title);
  if (!value || !name || /(?:^|[?&])_t=/.test(value)) return value;
  return value + (value.includes("?") ? "&" : "?") + "_t=" + encodeURIComponent(name);
}

export { panKind, panAddPassword, panExtractLinks, panTagTitle };
