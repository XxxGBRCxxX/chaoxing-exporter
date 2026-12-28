/* 后台：解析媒体直链 + 取字节
 * 放后台的原因：CDN 是跨域的，页面里 fetch 会被 CORS 拦；service worker 有 host_permissions。
 */

'use strict';

const CONCURRENCY = 3;

/* ================= 课程文件：状态接口 + 分片取字节 ================= */

const CX_REFERER = 'https://mooc1.chaoxing.com/ananas/modules/pdf/index.html?v=2026-0312-1153';
const FILE_MAX_BYTES = 300 * 1024 * 1024;
const filePending = new Map();
let fileSeq = 0;

function s(v) { return (typeof v === 'string') ? v.trim() : ''; }

function walkJson(node, visit, depth, budget) {
  if (!node || typeof node !== 'object' || depth > 10 || budget.n <= 0) return;
  budget.n--;
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) walkJson(node[i], visit, depth + 1, budget);
    return;
  }
  visit(node);
  for (const k in node) {
    if (!Object.prototype.hasOwnProperty.call(node, k)) continue;
    const v = node[k];
    if (v && typeof v === 'object') walkJson(v, visit, depth + 1, budget);
  }
}

function collectStatusUrls(data) {
  const primary = [];
  const secondary = [];
  const push = function (arr, v) {
    let x = s(v);
    if (!x) return;
    if (x.indexOf('//') === 0) x = 'https:' + x;
    else if (x.charAt(0) === '/' && x.charAt(1) !== '/') x = 'https://mooc1.chaoxing.com' + x;
    if (!/^https?:\/\//i.test(x) || arr.indexOf(x) >= 0) return;
    arr.push(x);
  };
  walkJson(data, function (obj) {
    push(primary, obj.download);
    push(primary, obj.downloadUrl);
    push(primary, obj.download_url);
    push(primary, obj.http);
    push(primary, obj.fileUrl);
    push(primary, obj.url);
    push(secondary, obj.pdf);
    push(secondary, obj.pdfUrl);
  }, 0, { n: 300 });
  return primary.concat(secondary);
}

function statusName(data) {
  let found = '';
  walkJson(data, function (obj) {
    if (found) return;
    const n = s(obj.filename) || s(obj.fileName) || s(obj.name) || s(obj.dataname);
    if (n && /\.[A-Za-z0-9]{1,10}$/.test(n)) found = n;
  }, 0, { n: 300 });
  return found;
}

async function queryStatus(objectId, flag) {
  const base = 'https://mooc1.chaoxing.com/ananas/status/' + encodeURIComponent(objectId);
  const ts = Date.now();
  const flagPart = flag ? ('k=' + encodeURIComponent(flag) + '&') : '';
  const variants = [];
  const add = function (u) { if (variants.indexOf(u) < 0) variants.push(u); };
  add(base + '?' + flagPart + 'flag=normal&ro=0&_dc=' + ts);
  add(base + '?flag=normal&_dc=' + ts);
  if (flag) add(base + '?k=' + encodeURIComponent(flag) + '&_dc=' + ts);
  add(base + '?_dc=' + ts);
  add('https://mooc1-1.chaoxing.com/ananas/status/' + encodeURIComponent(objectId) + '?' + flagPart + 'flag=normal&ro=0&_dc=' + ts);

  let lastErr = '';
  for (const u of variants) {
    try {
      const r = await fetch(u, { credentials: 'include', headers: { Referer: CX_REFERER } });
      if (!r.ok) { lastErr = '状态接口 HTTP ' + r.status; continue; }
      const data = await r.json();
      const urls = collectStatusUrls(data);
      if (!urls.length) { lastErr = '状态接口未返回下载字段'; continue; }
      const f = s(data.k) || s(data.flag);
      return { ok: true, urls, name: statusName(data), flag: /^[A-Za-z0-9+/=_-]{6,300}$/.test(f) ? f : '' };
    } catch (e) {
      lastErr = e.message || '请求失败';
    }
  }
  return { ok: false, urls: [], error: lastErr || '状态接口不可用' };
}

async function fileFetchOpen(url) {
  const r = await fetch(url, { credentials: 'include', headers: { Referer: CX_REFERER } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const buf = new Uint8Array(await r.arrayBuffer());
  if (!buf.length) throw new Error('下载内容为空');
  if (buf.length > FILE_MAX_BYTES) throw new Error('文件太大（' + Math.round(buf.length / 1048576) + 'MB），请用页面内直链下载');
  const id = 'cf' + (++fileSeq);
  filePending.set(id, buf);
  return {
    ok: true,
    id,
    size: buf.length,
    contentType: (r.headers.get('content-type') || '').toLowerCase(),
    contentDisposition: r.headers.get('content-disposition') || ''
  };
}

function b64FromU8(u8) {
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < u8.length; i += CHUNK) {
    bin += String.fromCharCode.apply(null, u8.subarray(i, i + CHUNK));
  }
  return btoa(bin);
}

/** objectid → 直链（/ananas/status 会回 http 字段） */
async function resolveUrl(item, origin) {
  if (item.url && /^https?:/i.test(item.url)) return item.url;
  if (!item.objectid) throw new Error('没有 objectid 也没有直链');

  const hosts = [];
  if (origin && /^https?:\/\//.test(origin)) hosts.push(origin);
  hosts.push('https://mooc1.chaoxing.com');

  let last = '';
  for (const h of hosts) {
    try {
      const r = await fetch(h + '/ananas/status/' + encodeURIComponent(item.objectid) + '?k=&flag=normal', {
        credentials: 'include'
      });
      if (!r.ok) { last = 'HTTP ' + r.status; continue; }
      const j = await r.json();
      const u = j && (j.http || j.https || j.url);
      if (u) return u;
      last = 'status 里没有 http 字段';
    } catch (e) {
      last = e.message;
    }
  }
  throw new Error('取不到直链（' + (last || '未知') + '）');
}

async function fetchOne(item, origin) {
  try {
    const url = await resolveUrl(item, origin);
    const r = await fetch(url, { credentials: 'include' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const buf = new Uint8Array(await r.arrayBuffer());
    if (!buf.length) throw new Error('文件是空的');
    return {
      ok: true, name: item.name || '', kind: item.kind || 'audio',
      url, size: buf.length, b64: b64FromU8(buf)
    };
  } catch (e) {
    return {
      ok: false, name: item.name || item.objectid || '', kind: item.kind || 'audio',
      error: e.message
    };
  }
}

function toB64(bytes) {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  }
  return btoa(s);
}

async function pool(items, origin, onTick) {
  const out = new Array(items.length);
  let next = 0;
  let done = 0;

  async function worker() {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      out[i] = await fetchOne(items[i], origin);
      done++;
      if (onTick) onTick(done, items.length);
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, worker));
  return out;
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg) return;

  if (msg.type === 'CXZ_FILE_STATUS') {
    queryStatus(msg.objectId || '', msg.flag || '')
      .then((r) => reply(r))
      .catch((e) => reply({ ok: false, urls: [], error: e.message }));
    return true;
  }

  if (msg.type === 'CXZ_FILE_FETCH') {
    const action = msg.action;
    if (action === 'open') {
      fileFetchOpen(msg.url)
        .then((r) => reply(r))
        .catch((e) => reply({ ok: false, error: e.message }));
      return true;
    }
    if (action === 'chunk') {
      const buf = filePending.get(msg.id);
      if (!buf) { reply({ ok: false, error: '文件句柄已失效' }); return; }
      const off = Math.max(0, Number(msg.offset) || 0);
      const len = Math.max(0, Number(msg.length) || 0);
      const part = buf.subarray(off, Math.min(buf.length, off + len));
      reply({ ok: true, b64: toB64(part), done: off + part.length >= buf.length });
      return;
    }
    if (action === 'close') {
      filePending.delete(msg.id);
      reply({ ok: true });
      return;
    }
    reply({ ok: false, error: '未知 action' });
    return;
  }

  // 打印 / 另存为 PDF：存好 HTML，再开扩展自己的打印页
  if (msg.type === 'CXZ_PRINT') {
    chrome.storage.local.set({ cxzPrintHtml: msg.html || '' }, () => {
      chrome.tabs.create({ url: chrome.runtime.getURL('print.html') });
      reply({ ok: true });
    });
    return true;
  }

  // 题目里的图片：抓成 base64 交给内容脚本内嵌进 docx
  if (msg.type === 'CXZ_ASSET') {
    const list = msg.items || [];
    Promise.all(list.map(async (it) => {
      try {
        const r = await fetch(it.url, { credentials: 'include' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const buf = new Uint8Array(await r.arrayBuffer());
        const ct = (r.headers.get('content-type') || '').toLowerCase();
        let ext = 'png';
        if (ct.indexOf('jpeg') >= 0) ext = 'jpg';
        else if (ct.indexOf('gif') >= 0) ext = 'gif';
        else if (ct.indexOf('webp') >= 0) ext = 'webp';
        else {
          const m = String(it.url).match(/\.(png|jpe?g|gif|webp)(\?|$)/i);
          if (m) ext = m[1].toLowerCase().replace('jpeg', 'jpg');
        }
        return { ok: true, url: it.url, w: it.w || 0, h: it.h || 0, ext, b64: toB64(buf) };
      } catch (e) {
        return { ok: false, url: it.url, error: e.message };
      }
    })).then((files) => reply({ ok: true, files }))
      .catch((e) => reply({ ok: false, error: e.message, files: [] }));
    return true;
  }

  if (msg.type !== 'CXZ_MEDIA') return;

  const origin = (sender.tab && sender.tab.url) ? new URL(sender.tab.url).origin : '';
  pool(msg.items || [], origin)
    .then((files) => reply({ ok: true, files }))
    .catch((e) => reply({ ok: false, error: e.message, files: [] }));

  return true; // 异步回复
});
