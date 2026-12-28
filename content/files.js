/* 课程文件下载 —— 收集 + 解析 + 下载
 * 逻辑移植自「学习通课程文件下载助手」油猴脚本（MIT），改成扩展形态：
 *   - 页面主世界的 XHR/fetch 钩子（content/files_inject.js）把响应转成 postMessage 进来
 *   - 状态接口 / 文件字节走 background（跨域 + 带 Cookie）
 *   - 下载用 <a download> + Blob；失败退回页面内直链（走浏览器自身 Cookie / Referer）
 */
window.__CXZ_FILES = (function () {
  'use strict';

  const CX_REFERER = 'https://mooc1.chaoxing.com/ananas/modules/pdf/index.html?v=2026-0312-1153';
  const CHUNK = 512 * 1024;

  const state = {
    items: new Map(),
    selected: new Set(),
    running: false
  };

  let ui = null;

  /* ---------------- 工具 ---------------- */

  function str(v) { return (typeof v === 'string') ? v.trim() : ''; }

  function num(v) {
    if (typeof v === 'number' && isFinite(v)) return v;
    if (typeof v === 'string' && /^\d+(\.\d+)?$/.test(v.trim())) return Number(v);
    return 0;
  }

  function pick() {
    for (let i = 0; i < arguments.length; i++) {
      if (arguments[i]) return arguments[i];
    }
    return '';
  }

  const DOC_EXT = [
    'pdf', 'ppt', 'pptx', 'doc', 'docx', 'xls', 'xlsx', 'txt', 'rtf', 'csv',
    'wps', 'dps', 'et', 'key', 'ofd', 'md', 'caj', 'epub', 'mobi', 'azw3',
    'zip', 'rar', '7z', 'tar', 'gz', 'mp4', 'flv', 'avi', 'mkv', 'mov', 'wmv',
    'mp3', 'wav', 'm4a', 'flac'
  ];
  const EXT_RE = new RegExp('\\.(' + DOC_EXT.join('|') + ')(?:$|[?#])', 'i');

  function extOf(name) {
    const m = /\.([A-Za-z0-9]{1,10})(?:$|[?#])/.exec(String(name || '').trim());
    return m ? m[1].toLowerCase() : '';
  }

  function looksLikeFileUrl(u) {
    if (!u || typeof u !== 'string') return false;
    if (/^(javascript|mailto|blob|data):/i.test(u)) return false;
    if (EXT_RE.test(u)) return true;
    if (/\/ananas\/status\//i.test(u)) return true;
    if (/\/attachment\/download/i.test(u)) return true;
    if (/\/coursedata\/downloadData\b/i.test(u)) return true;
    if (/\/(download|file)\b/i.test(u) && /[?&](id|fileId|objectId|attachmentId|dataId)=/i.test(u)) return true;
    return false;
  }

  function strongFileUrl(u) {
    if (!u || typeof u !== 'string') return false;
    if (/^(javascript|mailto|blob|data):/i.test(u)) return false;
    return EXT_RE.test(u) || /\/ananas\/status\//i.test(u) || /\/attachment\/download/i.test(u) || /\/coursedata\/downloadData\b/i.test(u);
  }

  function fileNameFromUrl(u) {
    try {
      const clean = String(u || '').split('#')[0].split('?')[0];
      const base = clean.slice(clean.lastIndexOf('/') + 1);
      let n = '';
      try { n = decodeURIComponent(base); } catch (e) { n = base; }
      n = n.replace(/[\\/:*?"<>|]/g, '_').trim();
      if (n && extOf(n)) return n;
    } catch (e) {}
    return '';
  }

  function absUrl(href, doc) {
    try {
      return new URL(href, (doc && doc.baseURI) || location.href).href;
    } catch (e) {
      return '';
    }
  }

  function fmtSize(n) {
    if (!n || n <= 0) return '';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1).replace(/\.0$/, '') + ' KB';
    if (n < 1024 * 1024 * 1024) return (n / 1024 / 1024).toFixed(1).replace(/\.0$/, '') + ' MB';
    return (n / 1024 / 1024 / 1024).toFixed(2) + ' GB';
  }

  function sanitizeName(name) {
    let n = String(name || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/\s+/g, ' ').trim();
    if (!n) n = '课程文件';
    const ext = extOf(n);
    if (ext) {
      const base = n.slice(0, n.length - ext.length - 1);
      if (base.length > 110) n = base.slice(0, 110) + '.' + ext;
    } else if (n.length > 110) {
      n = n.slice(0, 110);
    }
    return n;
  }

  function betterName(cur, incoming) {
    const c = String(cur || '').trim();
    const i = String(incoming || '').trim();
    if (!i) return c;
    if (!c) return i;
    const ce = !!extOf(c);
    const ie = !!extOf(i);
    if (ie && !ce) return i;
    if (ce && !ie) return c;
    if (ce && ie) return (i.length >= 5 && i.length < c.length) ? i : c;
    return i.length > c.length ? i : c;
  }

  function decodeLooseName(n) {
    let s = String(n || '').trim();
    if (/%[0-9a-fA-F]{2}/.test(s)) {
      try { s = decodeURIComponent(s); } catch (e) {}
    }
    return s;
  }

  function filenameFromHeaders(headers) {
    const h = typeof headers === 'string' ? headers : '';
    if (!h) return '';
    let m = /filename\*\s*=\s*(?:UTF-8'')?([^;\r\n]+)/i.exec(h);
    if (m) {
      let v = m[1].trim().replace(/^"|"$/g, '');
      try { v = decodeURIComponent(v); } catch (e) {}
      return v;
    }
    m = /filename\s*=\s*"?([^";\r\n]+)"?/i.exec(h);
    if (m) return decodeLooseName(m[1]);
    return '';
  }

  function b64ToU8(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  /* ---------------- 上下文（courseId / clazzId / cpi） ---------------- */

  const CTX = { courseId: '', clazzId: '', cpi: '' };

  function harvestCtx(search) {
    if (!search) return;
    let sp;
    try { sp = new URLSearchParams(search); } catch (e) { return; }
    const map = {};
    sp.forEach(function (v, k) { map[String(k).toLowerCase()] = v; });
    const course = map.courseid || map.course_id || '';
    const clazz = map.clazzid || map.classid || map.class_id || '';
    if (course && clazz) {
      if (!CTX.courseId) CTX.courseId = course;
      if (!CTX.clazzId) CTX.clazzId = clazz;
    }
    if (map.cpi && !CTX.cpi) CTX.cpi = map.cpi;
  }

  function harvestCtxFromUrl(u) {
    if (!u || typeof u !== 'string') return;
    const i = u.indexOf('?');
    if (i < 0) return;
    if (!/courseid|clazzid|classid|cpi/i.test(u)) return;
    harvestCtx(u.slice(i));
  }

  /* ---------------- JSON 深度遍历 ---------------- */

  function walk(node, visit, stack, depth, budget) {
    if (!node || typeof node !== 'object' || depth > 10 || budget.n <= 0) return;
    budget.n--;
    if (Array.isArray(node)) {
      stack.push(node);
      for (let i = 0; i < node.length; i++) walk(node[i], visit, stack, depth + 1, budget);
      stack.pop();
      return;
    }
    visit(node, stack);
    stack.push(node);
    for (const k in node) {
      if (!Object.prototype.hasOwnProperty.call(node, k)) continue;
      const v = node[k];
      if (v && typeof v === 'object') walk(v, visit, stack, depth + 1, budget);
    }
    stack.pop();
  }

  function flagFromAncestors(stack) {
    for (let i = stack.length - 1; i >= 0; i--) {
      const anc = stack[i];
      if (!anc || Array.isArray(anc)) continue;
      const f = pick(str(anc.flag), str(anc.k), str(anc.downloadFlag));
      if (f && /^[A-Za-z0-9+/=_-]{6,300}$/.test(f)) return f;
    }
    return '';
  }

  function extractFromJson(root) {
    if (!root || typeof root !== 'object') return;
    walk(root, function (obj, stack) {
      const oid = pick(str(obj.objectId), str(obj.objectid), str(obj.object_id), str(obj.objectID));

      const dlRaw = pick(
        str(obj.download), str(obj.downloadUrl), str(obj.download_url),
        str(obj.fileUrl), str(obj.file_url), str(obj.filePath),
        str(obj.url), str(obj.src)
      );
      const dl = (dlRaw && looksLikeFileUrl(dlRaw)) ? dlRaw : '';
      const size = pick(num(obj.size), num(obj.fileSize), num(obj.fileLength), num(obj.length));

      let flag = pick(str(obj.flag), str(obj.k), str(obj.downloadFlag));
      if (!flag || !/^[A-Za-z0-9+/=_-]{6,300}$/.test(flag)) flag = flagFromAncestors(stack);

      let dataId = pick(str(obj.dataId), str(obj.data_id), str(obj.dataID), str(obj.dataid));
      if (!dataId && oid && obj.id !== undefined && obj.id !== null) {
        const cand = String(obj.id).trim();
        if (/^[A-Za-z0-9_-]{1,40}$/.test(cand)) dataId = cand;
      }

      const nameFields = [
        str(obj.name), str(obj.fileName), str(obj.filename), str(obj.attName),
        str(obj.dataname), str(obj.dataName)
      ];
      const name = pick.apply(null, nameFields);

      if (oid && /^[A-Za-z0-9_-]{8,}$/.test(oid)) {
        const weakName = pick(str(obj.objectName), str(obj.title));
        const finalName = name || (extOf(weakName) ? weakName : '');
        addItem({
          objectId: oid,
          dataId: dataId,
          name: finalName,
          url: (dl && !/\/ananas\/status\//i.test(dl)) ? dl : '',
          flag: flag,
          size: size,
          source: 'network'
        });
      } else if (dataId && name && (size || str(obj.fileType) || str(obj.type))) {
        addItem({ dataId: dataId, name: name, size: size, source: 'network' });
      } else if (dl) {
        const fallbackName = name || pick(str(obj.title));
        const finalName = extOf(fallbackName) ? fallbackName : fileNameFromUrl(dl);
        if (finalName || size || str(obj.fileType) || str(obj.mime)) {
          addItem({ name: finalName, url: dl, size: size, source: 'network' });
        }
      }
    }, [], 0, { n: 4000 });
  }

  function findFileNameInJson(root) {
    let found = '';
    walk(root, function (obj) {
      if (found) return;
      const n = pick(str(obj.filename), str(obj.fileName), str(obj.name), str(obj.dataname));
      if (n && extOf(n)) found = n;
    }, [], 0, { n: 300 });
    return found;
  }

  /* ---------------- 收集 ---------------- */

  function addItem(raw) {
    if (!raw) return;

    const objectId = str(raw.objectId);
    const dataId = str(raw.dataId);
    let url = str(raw.url);

    if (url) {
      if (url.indexOf('//') === 0) {
        url = (location.protocol || 'https:') + url;
      } else if (!/^https?:\/\//i.test(url) && url.charAt(0) === '/') {
        url = absUrl(url, document);
      }
      if (url && !/^https?:\/\//i.test(url)) url = '';
    }

    if (!objectId && !dataId && (!url || !looksLikeFileUrl(url))) return;
    if (url && /\/ananas\/status\//i.test(url)) url = '';

    const key = objectId ? ('obj:' + objectId) : (dataId ? ('data:' + dataId) : ('url:' + url.split('#')[0]));
    let item = state.items.get(key);
    let isNew = false;
    let changed = false;

    const incCtx = {
      courseId: str(raw.courseId) || str(raw.ctx && raw.ctx.courseId) || '',
      clazzId: str(raw.clazzId) || str(raw.ctx && raw.ctx.clazzId) || '',
      cpi: str(raw.cpi) || str(raw.ctx && raw.ctx.cpi) || ''
    };

    if (!item) {
      item = {
        key: key,
        objectId: objectId,
        dataId: dataId,
        url: url,
        flag: str(raw.flag),
        name: '',
        size: 0,
        source: raw.source || 'network',
        status: 'idle',
        error: '',
        resolvedUrls: [],
        resolveNote: '',
        ctx: {
          courseId: incCtx.courseId || CTX.courseId,
          clazzId: incCtx.clazzId || CTX.clazzId,
          cpi: incCtx.cpi || CTX.cpi
        }
      };
      state.items.set(key, item);
      state.selected.add(key);
      isNew = true;
      changed = true;
    } else {
      const f = str(raw.flag);
      if (f && !item.flag) { item.flag = f; changed = true; }
      if (url && !item.url) { item.url = url; changed = true; }
      if (dataId && !item.dataId) { item.dataId = dataId; changed = true; }
      if (!item.ctx) item.ctx = { courseId: '', clazzId: '', cpi: '' };
      if (incCtx.courseId && !item.ctx.courseId) { item.ctx.courseId = incCtx.courseId; changed = true; }
      if (incCtx.clazzId && !item.ctx.clazzId) { item.ctx.clazzId = incCtx.clazzId; changed = true; }
      if (incCtx.cpi && !item.ctx.cpi) { item.ctx.cpi = incCtx.cpi; changed = true; }
    }

    const sz = num(raw.size);
    if (sz && !item.size) { item.size = sz; changed = true; }

    const nm = decodeLooseName(raw.name).replace(/\s+/g, ' ').trim().slice(0, 180);
    if (nm) {
      const merged = betterName(item.name, nm);
      if (merged && merged !== item.name) {
        item.name = merged;
        changed = true;
      }
    }

    if (isNew || changed) scheduleEmit();
  }

  const INGEST_KEYWORD_RE = /objectid|objectId|fileId|fileUrl|downloadUrl|coursedata|downloadData|\/ananas\/|\/attachment\/|\.pdf|\.pptx?|\.docx?|\.xlsx?/i;

  function ingestText(text) {
    if (typeof text !== 'string' || !text) return;
    if (text.length > 6e6) text = text.slice(0, 6e6);
    if (!INGEST_KEYWORD_RE.test(text)) return;

    const t = text.trim();
    if (t[0] === '{' || t[0] === '[') {
      try {
        const parsed = JSON.parse(t);
        extractFromJson(parsed);
        return;
      } catch (e) { /* 非纯 JSON，走正则提取 */ }
    }
    regexScan(t);
  }

  function regexScan(text) {
    const t = text.replace(/\\\//g, '/');
    const seen = new Set();
    let m;

    const oidRe = /["']?(?:objectId|objectid|object_id|objectID)["']?\s*[:=]\s*["']([A-Za-z0-9_-]{8,80})["']/g;
    while ((m = oidRe.exec(t))) {
      const oid = m[1];
      if (seen.has(oid)) continue;
      seen.add(oid);
      const after = t.slice(m.index, Math.min(t.length, m.index + 400));
      const before = t.slice(Math.max(0, m.index - 200), m.index);
      const nm = /["']?(?:name|fileName|filename|attName|dataname|dataName)["']?\s*[:=]\s*["']([^"']{1,180})["']/.exec(after);
      const nameVal = nm ? nm[1] : '';
      const fl = /["']?(?:flag|downloadFlag)["']?\s*[:=]\s*["']([A-Za-z0-9+/=_-]{6,300})["']/.exec(after)
        || /["']?(?:flag|downloadFlag)["']?\s*[:=]\s*["']([A-Za-z0-9+/=_-]{6,300})["']/.exec(before);
      const didm = /["']?(?:dataId|data_id|dataid)["']?\s*[:=]\s*["']([A-Za-z0-9_-]{1,40})["']/.exec(after);
      addItem({
        objectId: oid,
        dataId: didm ? didm[1] : '',
        name: extOf(nameVal) ? nameVal : '',
        flag: fl ? fl[1] : '',
        source: 'network'
      });
    }

    const tagRe = /<[^>]{0,400}?\bobjectid\s*=\s*["']([A-Za-z0-9_-]{8,80})["'][^>]{0,600}>/gi;
    const tagSeen = new Set();
    while ((m = tagRe.exec(t))) {
      const oid = m[1];
      if (tagSeen.has(oid)) continue;
      tagSeen.add(oid);
      const tag = m[0];
      const nm = /\b(?:dataname|data-name|name|title)\s*=\s*["']([^"']{1,200})["']/i.exec(tag);
      const did = /\b(?:dataid|data-id|data_id|id)\s*=\s*["']([A-Za-z0-9_-]{1,40})["']/i.exec(tag);
      addItem({
        objectId: oid,
        dataId: did ? did[1] : '',
        name: (nm && extOf(nm[1])) ? nm[1] : '',
        source: 'dom'
      });
    }

    const urlRe = /["'](https?:\/\/[^"'\s<>]+?(?:\.(?:pdf|pptx?|docx?|xlsx?|zip|rar|7z|mp4|mp3|epub|caj)(?:\?[^"'\s<>]*)?|\/coursedata\/downloadData\?[^"'\s<>]+))["']/gi;
    while ((m = urlRe.exec(t))) {
      const u = m[1];
      const dm = /[?&](?:dataId|dataid)=([^&#]+)/i.exec(u);
      let did = '';
      if (dm) {
        try { did = decodeURIComponent(dm[1]); } catch (e) { did = dm[1]; }
      }
      addItem({
        url: u,
        dataId: did,
        name: fileNameFromUrl(u),
        source: 'network'
      });
    }
  }

  /* ---------------- DOM 扫描 ---------------- */

  function scanDoc(doc) {
    if (!doc) return;

    try {
      doc.querySelectorAll('.dataBody_td, [dataname][objectid], li[objectid], div[objectid]').forEach(function (el) {
        const oid = el.getAttribute('objectid') || '';
        const did = el.getAttribute('dataid') || el.getAttribute('data-id') || el.getAttribute('id') || '';
        const nm = el.getAttribute('dataname') || el.getAttribute('data-name') || '';
        const typ = String(el.getAttribute('type') || '').toLowerCase();
        const isdown = el.getAttribute('isdown');
        if (typ === 'afolder' || typ === 'tch-courseware') return;
        if (isdown === '0') return;
        const validOid = /^[A-Za-z0-9_-]{8,}$/.test(oid) ? oid : '';
        const validDid = /^[A-Za-z0-9_-]{1,40}$/.test(did) ? did : '';
        if (!validOid && !validDid) return;
        // 没有 objectId 又没有带扩展名的文件名 —— 是列表容器/图标之类的空壳，不要当成文件
        if (!validOid && !extOf(nm)) return;
        addItem({
          objectId: validOid,
          dataId: validDid,
          name: extOf(nm) ? nm : '',
          source: 'dom'
        });
      });
    } catch (e) {}

    try {
      doc.querySelectorAll('a[href]').forEach(function (a) {
        const rawHref = a.getAttribute('href') || '';
        if (!rawHref || rawHref.charAt(0) === '#') return;
        const href = absUrl(rawHref, doc);
        if (!strongFileUrl(href)) return;
        let name = (a.getAttribute('download') || a.getAttribute('title') || a.textContent || '')
          .replace(/\s+/g, ' ').trim().slice(0, 120);
        if (!extOf(name)) {
          const holder = a.closest ? a.closest('[dataname], [data-name]') : null;
          if (holder) name = holder.getAttribute('dataname') || holder.getAttribute('data-name') || name;
        }
        const dm = /[?&](?:dataId|dataid)=([^&#]+)/i.exec(href);
        let did = '';
        if (dm) {
          try { did = decodeURIComponent(dm[1]); } catch (e) { did = dm[1]; }
        }
        addItem({
          url: href,
          dataId: did,
          name: extOf(name) ? name : '',
          source: 'dom'
        });
      });
    } catch (e) {}

    try {
      doc.querySelectorAll('iframe[src], embed[src], object[data], source[src], video[src], audio[src]').forEach(function (el) {
        const raw = el.getAttribute('src') || el.getAttribute('data') || '';
        const full = absUrl(raw, doc);
        if (!full) return;
        if (!/\.(pdf|pptx?|docx?|xlsx?|zip|rar|7z|mp4|mp3|epub|caj|wav|flac)(?:$|[?#])/i.test(full)) return;
        addItem({ url: full, name: fileNameFromUrl(full), source: 'dom' });
      });
    } catch (e) {}

    try {
      doc.querySelectorAll('[data-objectid]').forEach(function (el) {
        const oid = el.getAttribute('data-objectid') || '';
        if (!/^[A-Za-z0-9_-]{8,}$/.test(oid)) return;
        const nm = (el.getAttribute('data-name') || el.getAttribute('title') || '').trim();
        addItem({
          objectId: oid,
          name: extOf(nm) ? nm : '',
          source: 'dom'
        });
      });
    } catch (e) {}
  }

  function scan() {
    try { harvestCtx(location.search); } catch (e) {}
    try { scanDoc(document); } catch (e) {}
    try {
      document.querySelectorAll('iframe').forEach(function (f) {
        const rawSrc = f.getAttribute('src') || '';
        if (rawSrc) {
          harvestCtxFromUrl(rawSrc);
          harvestCtxFromUrl(absUrl(rawSrc, document));
        }
        let d = null;
        try { d = f.contentDocument; } catch (e) {}
        if (d) {
          try { harvestCtx(d.location.search); } catch (e) {}
          scanDoc(d);
        }
      });
    } catch (e) {}
    scheduleEmit();
  }

  /* ---------------- 渲染通知 ---------------- */

  let emitTimer = 0;

  function displayName(item) {
    if (item.name) return item.name;
    const u = fileNameFromUrl(item.url || '');
    if (u) return u;
    if (item.objectId) return '附件 ' + item.objectId.slice(0, 10);
    return '未命名文件';
  }

  function view() {
    const out = [];
    state.items.forEach(function (it) {
      if (!it.name && !it.objectId && !it.url && it.status === 'idle') return;
      out.push({
        key: it.key,
        name: displayName(it),
        ext: (extOf(it.name) || extOf(fileNameFromUrl(it.url || '')) || '').toUpperCase(),
        sizeText: fmtSize(it.size),
        sourceText: it.source === 'dom' ? '页面' : '接口',
        status: it.status,
        error: it.error || '',
        selected: state.selected.has(it.key)
      });
    });
    out.sort(function (a, b) {
      return a.name.localeCompare(b.name, 'zh-Hans-CN');
    });
    let sel = 0;
    state.items.forEach(function (it, k) { if (state.selected.has(k)) sel++; });
    return { items: out, total: state.items.size, selected: sel, running: state.running, msg: lastMsg };
  }

  function emit() {
    ui = window.__CXZ_UI;
    if (ui && ui.renderFiles) ui.renderFiles(view());
  }

  function scheduleEmit() {
    if (emitTimer) return;
    emitTimer = setTimeout(function () {
      emitTimer = 0;
      emit();
    }, 120);
  }

  /* ---------------- 后台请求 ---------------- */

  function bg(msg) {
    return new Promise(function (resolve) {
      chrome.runtime.sendMessage(msg, function (r) {
        if (chrome.runtime.lastError) return resolve(null);
        resolve(r);
      });
    });
  }

  async function resolveCandidates(item) {
    if (item.resolvedUrls && item.resolvedUrls.length) {
      return { urls: item.resolvedUrls, note: item.resolveNote || '' };
    }
    const urls = [];
    const push = function (u) {
      const s = str(u);
      if (s && /^https?:\/\//i.test(s) && urls.indexOf(s) < 0) urls.push(s);
    };

    if (item.url && /^https?:\/\//i.test(item.url) && !/\/ananas\/status\//i.test(item.url)) push(item.url);

    if (item.dataId) {
      const ctx = item.ctx || {};
      const courseId = ctx.courseId || CTX.courseId;
      const clazzId = ctx.clazzId || CTX.clazzId;
      const cpi = ctx.cpi || CTX.cpi;
      const qs = 'dataId=' + encodeURIComponent(item.dataId)
        + (clazzId ? '&classId=' + encodeURIComponent(clazzId) : '')
        + (cpi ? '&cpi=' + encodeURIComponent(cpi) : '')
        + (courseId ? '&courseId=' + encodeURIComponent(courseId) : '')
        + '&ut=s';
      push('https://mooc1.chaoxing.com/mooc-ans/coursedata/downloadData?' + qs);
      push('https://mooc1.chaoxing.com/coursedata/downloadData?' + qs);
    }

    let note = '';
    if (item.objectId) {
      const st = await bg({ type: 'CXZ_FILE_STATUS', objectId: item.objectId, flag: item.flag || '' });
      if (st && st.ok) {
        (st.urls || []).forEach(push);
        if (st.name && (!item.name || !extOf(item.name))) item.name = decodeLooseName(st.name);
        if (!item.flag && st.flag) item.flag = st.flag;
      } else {
        note = (st && st.error) || '状态接口不可用';
      }
    } else if (!urls.length) {
      note = '缺少 objectId / dataId';
    }

    if (!urls.length && item.url && /^https?:\/\//i.test(item.url)) push(item.url);

    item.resolvedUrls = urls;
    item.resolveNote = note;
    return { urls: urls, note: note };
  }

  function fileNameFor(item, dlUrl, open, headerName) {
    const header = decodeLooseName(headerName || '');
    const itemName = decodeLooseName(item.name || '');
    const urlName = fileNameFromUrl(dlUrl) || fileNameFromUrl(item.url || '');

    let name = '';
    if (header && extOf(header)) name = header;
    else if (itemName) name = itemName;
    else if (header) name = header;
    else name = urlName || ('课程文件_' + String(item.objectId || item.dataId || Date.now()).slice(0, 10));

    if (!extOf(name)) {
      const e = extOf(urlName);
      if (e) {
        name += '.' + e;
      } else {
        const mt = String((open && open.contentType) || '').toLowerCase();
        const map = {
          'application/pdf': '.pdf',
          'application/msword': '.doc',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
          'application/vnd.ms-powerpoint': '.ppt',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx',
          'application/vnd.ms-excel': '.xls',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
          'application/zip': '.zip',
          'application/x-rar-compressed': '.rar',
          'video/mp4': '.mp4',
          'audio/mpeg': '.mp3'
        };
        if (map[mt]) name += map[mt];
      }
    }
    return sanitizeName(name);
  }

  const usedNames = new Set();

  function uniqueName(name) {
    let out = name;
    let i = 2;
    while (usedNames.has(out.toLowerCase())) {
      const ext = extOf(name);
      const base = ext ? name.slice(0, name.length - ext.length - 1) : name;
      out = base + ' (' + i + ')' + (ext ? '.' + ext : '');
      i++;
    }
    usedNames.add(out.toLowerCase());
    return out;
  }

  function saveBlob(blob, name) {
    const finalName = uniqueName(name);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = finalName;
    a.style.display = 'none';
    (document.body || document.documentElement).appendChild(a);
    a.click();
    setTimeout(function () {
      try { a.remove(); URL.revokeObjectURL(url); } catch (e) {}
    }, 60000);
  }

  function saveByDirectLink(item, url) {
    const a = document.createElement('a');
    a.href = url;
    a.download = sanitizeName(displayName(item));
    a.target = '_blank';
    a.rel = 'noopener';
    a.style.display = 'none';
    (document.body || document.documentElement).appendChild(a);
    a.click();
    setTimeout(function () { try { a.remove(); } catch (e) {} }, 1500);
  }

  async function downloadViaFetch(item, url) {
    const open = await bg({ type: 'CXZ_FILE_FETCH', action: 'open', url: url });
    if (!open || !open.ok) throw new Error((open && open.error) || '请求失败');
    const id = open.id;
    try {
      const ct = String(open.contentType || '').toLowerCase();
      if (ct.indexOf('text/html') >= 0) throw new Error('返回的是网页，可能登录状态已过期');

      const parts = [];
      let offset = 0;
      while (offset < open.size) {
        const ch = await bg({ type: 'CXZ_FILE_FETCH', action: 'chunk', id: id, offset: offset, length: CHUNK });
        if (!ch || !ch.ok) throw new Error((ch && ch.error) || '读取文件失败');
        if (!ch.b64) break;
        parts.push(b64ToU8(ch.b64));
        offset += CHUNK;
      }

      const blob = new Blob(parts, { type: open.contentType || 'application/octet-stream' });
      if (!blob.size) throw new Error('下载内容为空');
      const headerName = filenameFromHeaders(open.contentDisposition || '');
      const name = fileNameFor(item, url, open, headerName);
      if (ct.indexOf('html') >= 0 && !/\.html?$/i.test(name)) {
        throw new Error('返回的是网页，可能登录状态已过期');
      }
      saveBlob(blob, name);
      if (headerName && (!item.name || !extOf(item.name))) item.name = sanitizeName(decodeLooseName(headerName));
    } finally {
      bg({ type: 'CXZ_FILE_FETCH', action: 'close', id: id });
    }
  }

  async function downloadOne(item) {
    const resolved = await resolveCandidates(item);
    const urls = resolved.urls || [];
    if (!urls.length) {
      throw new Error(resolved.note ? ('未找到下载地址（' + resolved.note + '）') : '未找到下载地址');
    }

    let lastErr = '';
    let loginExpired = false;
    for (let i = 0; i < urls.length; i++) {
      try {
        await downloadViaFetch(item, urls[i]);
        return;
      } catch (e) {
        lastErr = (e && e.message) || '下载失败';
        if (/登录/.test(lastErr)) { loginExpired = true; break; }
      }
    }

    if (!loginExpired) {
      try {
        saveByDirectLink(item, urls[0]);
        item.status = 'direct';
        return;
      } catch (e) {}
    }
    throw new Error(lastErr || '下载失败');
  }

  async function downloadItemWithRetry(item) {
    try {
      await downloadOne(item);
    } catch (e) {
      if (/登录|网页/.test((e && e.message) || '')) throw e;
      item.resolvedUrls = [];
      item.resolveNote = '';
      await sleep(1500);
      await downloadOne(item);
    }
  }

  function shortName(item) {
    const n = displayName(item);
    return n.length > 22 ? n.slice(0, 20) + '…' : n;
  }

  let lastMsg = '';

  function flash(m) {
    lastMsg = m;
    const uiNow = window.__CXZ_UI;
    if (uiNow && uiNow.toast) uiNow.toast(m);
    emit();
  }

  async function runBatch(list) {
    state.running = true;
    scheduleEmit();

    let ok = 0;
    let fail = 0;

    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      item.status = 'downloading';
      item.error = '';
      item.resolvedUrls = [];
      item.resolveNote = '';
      emit();

      try {
        await downloadItemWithRetry(item);
        if (item.status !== 'direct') item.status = 'done';
        ok++;
      } catch (e) {
        item.status = 'error';
        item.error = (e && e.message) || String(e);
        fail++;
      }
      emit();

      if (i < list.length - 1) {
        await sleep(700 + Math.floor(Math.random() * 500));
      }
    }

    state.running = false;
    emit();

    if (fail) flash('下载结束：成功 ' + ok + ' 个，失败 ' + fail + ' 个（点红色的「重试」可再试）');
    else flash('全部完成：共下载 ' + ok + ' 个文件');
  }

  async function downloadSelected() {
    if (state.running) return;
    const chosen = [];
    state.items.forEach(function (it) {
      if (state.selected.has(it.key)) chosen.push(it);
    });
    if (!chosen.length) { flash('请先勾选要下载的文件'); return; }
    const todo = chosen.filter(function (it) { return it.status !== 'done' && it.status !== 'direct'; });
    if (!todo.length) { flash('选中的文件都已经下载过了'); return; }
    await runBatch(todo);
  }

  async function retrySingle(key) {
    if (state.running) return;
    const item = state.items.get(key);
    if (!item) return;
    state.running = true;
    scheduleEmit();
    item.status = 'downloading';
    item.error = '';
    item.resolvedUrls = [];
    item.resolveNote = '';
    emit();

    try {
      await downloadItemWithRetry(item);
      if (item.status !== 'direct') item.status = 'done';
    } catch (e) {
      item.status = 'error';
      item.error = (e && e.message) || String(e);
    }

    state.running = false;
    emit();
    if (item.status === 'done' || item.status === 'direct') flash('已下载：' + shortName(item));
    else flash('下载失败：' + (item.error || '未知错误'));
  }

  function toggleKey(key) {
    if (!state.items.has(key)) return;
    if (state.selected.has(key)) state.selected.delete(key);
    else state.selected.add(key);
    scheduleEmit();
  }

  function toggleAll() {
    if (state.running || !state.items.size) return;
    const allSel = state.selected.size === state.items.size;
    if (allSel) state.selected.clear();
    else state.items.forEach(function (it, k) { state.selected.add(k); });
    scheduleEmit();
  }

  function clearAll() {
    if (state.running) return;
    state.items.clear();
    state.selected.clear();
    usedNames.clear();
    lastMsg = '已清空列表';
    scheduleEmit();
  }

  /* ---------------- 网络 / 消息 / 启动 ---------------- */

  window.addEventListener('message', function (e) {
    const d = e.data;
    if (!d || d.__cxzNet !== 1) return;
    try {
      if (d.url) harvestCtxFromUrl(d.url);
      if (d.kind === 'json') extractFromJson(d.data);
      else if (d.kind === 'text') ingestText(d.text);
    } catch (err) {}
  });

  function boot() {
    scan();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
  setInterval(function () { scan(); }, 4000);

  return {
    view: view,
    scan: scan,
    count: function () { return state.items.size; },
    toggle: toggleKey,
    toggleAll: toggleAll,
    downloadSelected: downloadSelected,
    retry: retrySingle,
    clear: clearAll,
    lastMessage: function () { return lastMsg; }
  };
})();
