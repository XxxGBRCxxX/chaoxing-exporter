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

  /* ---------------- 导出 ---------------- */

  async function doExport(opts) {
    if (busy) return;
    busy = true;
    UI().busy(true);

    try {
      const d = scan(true);
      if (!d || !d.total) throw new Error('这个页面没识别到题目');

      const model = window.CXZ_MODEL.buildBlocks({
        title: d.title, meta: d.meta, sections: d.sections,
        opts: { mine: opts.mine, correct: opts.correct, analysis: opts.analysis, score: opts.score }
      });

      const base = safeName(d.title);
      const files = [];
      const enc = new TextEncoder();

      UI().status('生成文档…', '', 10);

      if (opts.fmt === 'docx') {
        files.push({ name: base + '.docx', data: window.CXZ_DOCX.build(model) });
      } else if (opts.fmt === 'md') {
        files.push({ name: base + '.md', data: enc.encode(window.CXZ_MODEL.toMarkdown(model)) });
      } else {
        // pdf：给出打印页，用户 Ctrl+P 选「另存为 PDF」
        const html = window.CXZ_MODEL.toHtml(model);
        files.push({ name: base + '.html', data: enc.encode(html) });
        openPrint(html);
      }

      // 纯文本也带一份，方便检索
      files.push({ name: '原文.md', data: enc.encode(window.CXZ_MODEL.toMarkdown(model)) });
      files.push({ name: 'data.json', data: enc.encode(JSON.stringify({
        title: d.title, meta: d.meta, href: location.href, exportedAt: new Date().toISOString(),
        questions: d.questions
      }, null, 2)) });

      /* 媒体 */
      const mediaOpts = { audio: opts.audio, video: opts.video };
      const items = [];
      d.questions.forEach((q) => (q.media || []).forEach((m) => {
        if (m.kind === 'video' ? !mediaOpts.video : !mediaOpts.audio) return;
        items.push(m);
      }));

      if (items.length) {
        UI().status('抓取媒体 0/' + items.length + '…', '', 25);
        const res = await askBackground({ type: 'CXZ_MEDIA', items: items });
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
      const zipName = base + '-题目导出-' + stamp() + '.zip';
      download(zipBytes, zipName, 'application/zip');

      UI().status('完成：' + files.length + ' 个文件，' + (zipBytes.length / 1024).toFixed(0) + ' KB', 'ok', 100);
      UI().toast('已开始下载 ' + zipName);
    } catch (e) {
      UI().status('导出失败：' + e.message, 'err', 0);
    } finally {
      busy = false;
      UI().busy(false);
    }
  }

  function openPrint(html) {
    try {
      const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
      window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {}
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

  window.__CXZ_DEBUG = { scan, parse: () => window.CXZ_EXTRACT.parse(), export: doExport };
})();
