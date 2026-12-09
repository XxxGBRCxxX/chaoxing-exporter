/* 编排：解析 → 组装 → 打包 → 下载 */
(function () {
  'use strict';

  let data = null;
  let busy = false;

  const UI = () => window.__CXZ_UI;

  function b64ToU8(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function safeName(s) {
    return String(s || '题目导出')
      .replace(/[\\/:*?"<>|\r\n]+/g, '_')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60) || '题目导出';
  }

  function stamp() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
  }

  function extOf(name, kind) {
    const m = String(name || '').match(/\.([a-z0-9]{2,5})$/i);
    if (m) return m[1].toLowerCase();
    return kind === 'video' ? 'mp4' : 'mp3';
  }

  function download(bytes, filename, mime) {
    const blob = new Blob([bytes], { type: mime || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 4000);
  }

  /* ---------------- 扫描 ---------------- */

  function scan(silent) {
    try {
      data = window.CXZ_EXTRACT.parse();
    } catch (e) {
      UI().mount();
      UI().show();
      UI().status('解析失败：' + e.message, 'err', 0);
      return null;
    }
    UI().fill(data);
    if (!silent) {
      UI().show();
      UI().status(data.total ? '已识别 ' + data.total + ' 题，选好要导出的内容' : '这个页面没识别到题目', data.total ? 'ok' : 'err', 0);
    }
    return data;
  }

  /* ---------------- 队列（多份材料拼接） ---------------- */

  const QKEY = 'cxzQueue';

  function getQueue() {
    return new Promise((res) => {
      chrome.storage.local.get({ [QKEY]: [] }, (c) => res(Array.isArray(c[QKEY]) ? c[QKEY] : []));
    });
  }

  function setQueue(q) {
    return new Promise((res) => {
      chrome.storage.local.set({ [QKEY]: q }, () => {
        if (UI().setQueue) UI().setQueue(q.length);
        res(q);
      });
    });
  }

  /** 当前页解析结果的快照：只留导出要用的字段 */
  function snapshot(d) {
    return {
      title: d.title || '未命名',
      href: location.href,
      meta: d.meta || [],
      at: Date.now(),
      sections: (d.sections || []).map((s) => ({
        title: s.title || '',
        questions: (s.questions || []).map((q) => ({
          no: q.no, type: q.type, stem: q.stem, options: q.options,
          mine: q.mine, correct: q.correct, analysis: q.analysis,
          score: q.score, judge: q.judge, media: q.media || []
        }))
      }))
    };
  }

  async function queueAdd() {
    const d = data || scan(true);
    if (!d || !d.total) { UI().toast('这个页面没识别到题目'); return; }
    const cur = snapshot(d);
    const q = await getQueue();
    const i = q.findIndex((x) => x.href === cur.href);
    if (i >= 0) q[i] = cur; else q.push(cur);
    await setQueue(q);
    UI().toast(i >= 0 ? '已更新队列中的这一页（共 ' + q.length + ' 项）'
      : '已加入队列（共 ' + q.length + ' 项）');
    UI().status('队列现有 ' + q.length + ' 项，可以换页继续加，或直接导出拼接结果', 'ok', 0);
  }

  /* ---------------- 导出 ---------------- */

  async function doExport(opts) {
    if (busy) return;
    busy = true;
    UI().busy(true);

    try {
      const cur = scan(true);
      const queue = await getQueue();

      // 队列 + 当前页（当前页还没进队列就一起带上）——「打开 A 加队列、打开 B 直接导」也能拼接
      const items = queue.slice();
      if (cur && cur.total && !items.some((x) => x.href === location.href)) {
        items.push(snapshot(cur));
      }
      if (!items.length) throw new Error('这个页面没识别到题目');

      const merged = window.CXZ_MODEL.mergeDocs(items);
      const model = window.CXZ_MODEL.buildBlocks({
        title: merged.title, meta: merged.meta, sections: merged.sections,
        opts: { mine: opts.mine, correct: opts.correct, analysis: opts.analysis, score: opts.score, mark: opts.mark }
      });

      const base = safeName(merged.title);
      const files = [];
      const enc = new TextEncoder();

      UI().status('生成文档（' + merged.total + ' 题 / ' + items.length + ' 份）…', '', 10);

      if (opts.fmt === 'docx') {
        files.push({ name: base + '.docx', data: window.CXZ_DOCX.build(model) });
      } else if (opts.fmt === 'md') {
        files.push({ name: base + '.md', data: enc.encode(window.CXZ_MODEL.toMarkdown(model)) });
      } else {
        const html = window.CXZ_MODEL.toHtml(model);
        files.push({ name: base + '.html', data: enc.encode(html) });
        openPrint(html);
      }

      files.push({ name: '原文.md', data: enc.encode(window.CXZ_MODEL.toMarkdown(model)) });
      files.push({ name: 'data.json', data: enc.encode(JSON.stringify({
        title: merged.title, total: merged.total, exportedAt: new Date().toISOString(),
        items: items.map((x) => ({ title: x.title, href: x.href }))
      }, null, 2)) });

      /* 媒体：跨队列里所有题目一起抓 */
      const mediaOpts = { audio: opts.audio, video: opts.video };
      const items2 = [];
      items.forEach((it) => (it.sections || []).forEach((s) => (s.questions || []).forEach((q) => {
        (q.media || []).forEach((m) => {
          if (m.kind === 'video' ? !mediaOpts.video : !mediaOpts.audio) return;
          items2.push(m);
        });
      })));

      if (items2.length) {
        UI().status('抓取媒体 0/' + items2.length + '…', '', 25);
        const res = await askBackground({ type: 'CXZ_MEDIA', items: items2 });
        const got = (res && res.files) || [];
        let i = 0;
        const seen = new Set();
        for (const f of got) {
          i++;
          UI().status('抓取媒体 ' + i + '/' + got.length + '：' + (f.name || ''), '', 25 + (i / got.length) * 60);
          if (!f.ok || !f.b64) continue;
          let name = 'media/' + safeName((f.name || ('media-' + i)).replace(/\.[a-z0-9]+$/i, '')) +
            '.' + extOf(f.name, f.kind);
          while (seen.has(name)) name = name.replace(/(\.[a-z0-9]+)$/i, '-1$1');
          seen.add(name);
          files.push({ name, data: b64ToU8(f.b64) });
        }
        const failed = got.filter((f) => !f.ok);
        if (failed.length) {
          files.push({
            name: 'media/抓取失败.txt',
            data: enc.encode(failed.map((f) => (f.name || '?') + '  ' + (f.error || '未知原因')).join('\n'))
          });
        }
      }

      UI().status('打包…', '', 92);
      const zipBytes = window.CXZ_ZIP.make(files);
      const zipName = base + '-' + stamp() + '.zip';
      download(zipBytes, zipName, 'application/zip');

      UI().status('完成：' + merged.total + ' 题 / ' + files.length + ' 个文件，' +
        (zipBytes.length / 1024).toFixed(0) + ' KB', 'ok', 100);
      UI().toast('已开始下载 ' + zipName);
    } catch (e) {
      UI().status('导出失败：' + e.message, 'err', 0);
    } finally {
      busy = false;
      UI().busy(false);
    }
  }

  function openPrint(html) {
    // 交给后台开扩展自己的打印页：那边有固定的工具栏，且不吃页面 CSP
    askBackground({ type: 'CXZ_PRINT', html });
  }

  function askBackground(msg) {
    return new Promise((res) => {
      chrome.runtime.sendMessage(msg, (r) => {
        if (chrome.runtime.lastError) return res(null);
        res(r);
      });
    });
  }

  /* ---------------- 事件 ---------------- */

  window.addEventListener('__cxz_export', (e) => doExport(e.detail || {}));
  window.addEventListener('__cxz_rescan', () => scan(false));
  window.addEventListener('__cxz_queue_add', queueAdd);

  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (!msg || !msg.type) return;
    if (msg.type === 'CXZ_TOGGLE') {
      const w = UI().getData();
      UI().toggle();
      if (!w) scan(false);
      reply({ ok: true });
      return;
    }
    if (msg.type === 'CXZ_RESCAN') {
      const d = scan(false);
      reply({ ok: true, total: d ? d.total : 0, title: d ? d.title : '' });
      return;
    }
    if (msg.type === 'CXZ_STAT') {
      const d = data || scan(true);
      reply({ ok: true, total: d ? d.total : 0, title: d ? d.title : '' });
      return;
    }
  });

  /* 启动 */
  chrome.storage.local.get({ autoShow: true }, (c) => {
    const d = scan(true);
    getQueue().then((q) => { if (UI().setQueue) UI().setQueue(q.length); });
    if (c.autoShow && d && d.total) {
      UI().show();
      UI().status('已识别 ' + d.total + ' 题，选好要导出的内容', 'ok', 0);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.altKey && (e.key === 'e' || e.key === 'E')) {
      e.preventDefault();
      if (!data) scan(false);
      UI().toggle();
    }
  }, true);

  window.__CXZ_DEBUG = { scan, parse: () => window.CXZ_EXTRACT.parse(), export: doExport, queueAdd, getQueue };
})();
