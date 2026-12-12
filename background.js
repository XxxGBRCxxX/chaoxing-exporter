/* 后台：解析媒体直链 + 取字节
 * 放后台的原因：CDN 是跨域的，页面里 fetch 会被 CORS 拦；service worker 有 host_permissions。
 */
'use strict';

const CONCURRENCY = 3;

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


/* ---------------- 批量导入：一串链接 → 逐个开后台标签、抓快照、入队 ---------------- */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function waitComplete(tabId, timeout) {
  return new Promise((resolve, reject) => {
    let done = false;
    const t = setTimeout(() => {
      if (done) return;
      done = true;
      chrome.tabs.onUpdated.removeListener(onUpd);
      reject(new Error('页面加载超时'));
    }, timeout || 25000);
    const onUpd = (id, info) => {
      if (id !== tabId || info.status !== 'complete' || done) return;
      done = true;
      clearTimeout(t);
      chrome.tabs.onUpdated.removeListener(onUpd);
      resolve();
    };
    chrome.tabs.onUpdated.addListener(onUpd);
    chrome.tabs.get(tabId, (tab) => {
      if (!chrome.runtime.lastError && tab && tab.status === 'complete' && !done) {
        done = true;
        clearTimeout(t);
        chrome.tabs.onUpdated.removeListener(onUpd);
        resolve();
      }
    });
  });
}

function sendTo(tabId, msg) {
  return new Promise((resolve) => {
    chrome.tabs.sendMessage(tabId, msg, (r) => {
      resolve(chrome.runtime.lastError ? null : r);
    });
  });
}

function getQueue() {
  return new Promise((res) => {
    chrome.storage.local.get({ cxzQueue: [] }, (c) => res(Array.isArray(c.cxzQueue) ? c.cxzQueue : []));
  });
}
function setQueue(q) {
  return new Promise((res) => chrome.storage.local.set({ cxzQueue: q }, res));
}
function setBatch(p) {
  return new Promise((res) => chrome.storage.local.set({ cxzBatch: p }, res));
}

/* 一次只开一个标签：多个 chaoxing 页面同时加载会互相抢带宽，也更容易触发风控 */
async function startBatch(urls) {
  const list = (urls || []).map((u) => String(u).trim()).filter((u) => /^https?:\/\//i.test(u));
  const uniq = Array.from(new Set(list));
  const state = { running: true, total: uniq.length, done: 0, ok: 0, failed: [], startedAt: Date.now() };
  await setBatch(state);
  if (!uniq.length) {
    await setBatch({ running: false, total: 0, done: 0, ok: 0, failed: [], error: '没有可用的链接' });
    return { ok: false, error: '没有可用的链接' };
  }

  const queue = await getQueue();
  for (let i = 0; i < uniq.length; i++) {
    const url = uniq[i];
    state.current = url;
    await setBatch(state);
    let tabId = null;
    try {
      const tab = await chrome.tabs.create({ url, active: false });
      tabId = tab.id;
      await waitComplete(tabId, 25000);
      let doc = null;
      for (let k = 0; k < 15 && !doc; k++) {
        const r = await sendTo(tabId, { type: 'CXZ_SNAPSHOT' });
        if (r && r.ok && r.doc) doc = r.doc;
        else await sleep(700);
      }
      if (!doc) throw new Error('页面没就绪（多半要登录，或这页没有题目）');
      const at = queue.findIndex((x) => x.href === doc.href);
      if (at >= 0) queue[at] = doc; else queue.push(doc);
      await setQueue(queue);
      state.ok++;
    } catch (e) {
      state.failed.push({ url, error: e.message });
    } finally {
      if (tabId != null) { try { await chrome.tabs.remove(tabId); } catch (e) {} }
    }
    state.done++;
    await setBatch(state);
  }

  state.running = false;
  state.current = '';
  state.finishedAt = Date.now();
  await setBatch(state);
  try { chrome.action.setBadgeText({ text: '' }); } catch (e) {}
  return { ok: true, total: uniq.length, okCount: state.ok, failed: state.failed };
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg) return;

  // 批量导入：popup 把一串链接丢过来，后台逐个开标签抓快照
  if (msg.type === 'CXZ_BATCH') {
    startBatch(msg.urls || []).then((r) => reply(r)).catch((e) => reply({ ok: false, error: e.message }));
    return true;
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
