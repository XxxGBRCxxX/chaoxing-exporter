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
        if (UI().renderQueue) UI().renderQueue(q);
        else if (UI().setQueue) UI().setQueue(q.length);
        res(q);
      });
    });
  }

  /** 队列增删改序：op = up / down / del / clear */
  async function queueOp(detail) {
    const q = await getQueue();
    const op = detail && detail.op;
    const i = detail && detail.index;

    if (op === 'clear') {
      await setQueue([]);
      UI().toast('队列已清空');
      return;
    }
    if (typeof i !== 'number' || i < 0 || i >= q.length) return;

    if (op === 'del') {
      const [gone] = q.splice(i, 1);
      await setQueue(q);
      UI().toast('已移除「' + ((gone && gone.title) || '未命名') + '」');
    } else if (op === 'up' && i > 0) {
      [q[i - 1], q[i]] = [q[i], q[i - 1]];
      await setQueue(q);
    } else if (op === 'down' && i < q.length - 1) {
      [q[i + 1], q[i]] = [q[i], q[i + 1]];
      await setQueue(q);
    }
  }

  /** 当前页解析结果的快照：只留导出要用的字段 */
  /** 底部那颗「加入/移除队列」：在就移除，不在就加入 */
  async function queueToggle() {
    const q = await getQueue();
    const at = q.findIndex((x) => x.href === location.href);
    if (at >= 0) {
      q.splice(at, 1);
      await setQueue(q);
      UI().toast('已从队列移除（剩 ' + q.length + ' 项）');
    } else {
      const cur = scan(true);
      if (!cur || !cur.total) { UI().toast('这个页面没识别到题目'); return; }
      q.push(snapshot(cur));
      await setQueue(q);
      UI().toast('已加入队列（共 ' + q.length + ' 项）');
    }
    refreshQueueBtn();
  }

  /** 让按钮文案跟队列同步 */
  async function refreshQueueBtn() {
    const q = await getQueue();
    if (UI().setQueueBtn) UI().setQueueBtn(q.some((x) => x.href === location.href));
  }

  /** 只导当前这一页：docx 直接下，pdf 走打印页 */
  async function exportOne(fmt) {
    if (busy) return;
    busy = true;
    UI().busy(true);
    try {
      const cur = scan(true);
      if (!cur || !cur.total) throw new Error('这个页面没识别到题目');

      const opts = UI().readOpts();
      const baseOpts = {
        mine: opts.mine, correct: opts.correct, analysis: opts.analysis,
        score: opts.score, mark: opts.mark, latex: opts.latex
      };

      const one = window.CXZ_MODEL.mergeDocs([snapshot(cur)]);
      if (!one.total) throw new Error('没有可导出的题目');
      const model = window.CXZ_MODEL.buildBlocks({
        title: one.title, meta: one.meta, sections: one.sections, opts: baseOpts
      });

      /* 题图 */
      const imgList = [];
      const seen = new Set();
      (model.blocks || []).forEach((b) => (b.images || []).forEach((im) => {
        if (!im.url || seen.has(im.url)) return;
        seen.add(im.url);
        imgList.push({ url: im.url, w: im.w, h: im.h });
      }));

      let assets = [];
      if (imgList.length) {
        UI().status('抓取题图 0/' + imgList.length + '…', '', 20);
        const ar = await askBackground({ type: 'CXZ_ASSET', items: imgList });
        assets = ((ar && ar.files) || []).filter((f) => f.ok && f.b64).map((f) => ({
          url: f.url, data: b64ToU8(f.b64), w: f.w, h: f.h, ext: f.ext
        }));
      }

      const name0 = safeName(one.title) || '题目';
      const enc = new TextEncoder();

      if (fmt === 'pdf') {
        const html = window.CXZ_MODEL.toHtml(model);
        openPrint(html);
        UI().status('已打开打印页：在打印对话框里选「另存为 PDF」', 'ok', 100);
        UI().toast('记得勾选「背景图形」，否则答案颜色和分隔线会丢');
      } else if (fmt === 'md') {
        download(new TextEncoder().encode(window.CXZ_MODEL.toMarkdown(model)),
          name0 + '-' + stamp() + '.md', 'text/markdown');
        UI().status('完成：' + one.total + ' 题 → .md', 'ok', 100);
      } else if (fmt === 'tiku') {
        const bank = window.CXZ_MODEL.toBankJson({
          title: one.title, meta: one.meta, sections: one.sections, opts: baseOpts
        });
        if (!bank.questions.length) throw new Error('没认出可入库的题目（需要正确答案或我的答案）');
        download(enc.encode(JSON.stringify(bank, null, 2)),
          name0 + '-' + stamp() + '.json', 'application/json');
        UI().status('完成：' + bank.questions.length + ' 题 → 题库 JSON', 'ok', 100);
      } else {
        const bytes = window.CXZ_DOCX.build(model, assets);
        download(bytes, name0 + '-' + stamp() + '.docx',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
        UI().status('完成：' + one.total + ' 题 → ' + name0 + '.docx', 'ok', 100);
      }
    } catch (e) {
      UI().status('导出失败：' + e.message, 'err', 0);
    } finally {
      busy = false;
      UI().busy(false);
    }
  }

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


  /* 从「课程目录」这类页面上一把抓出所有作业/测验/章节自测的链接
   * 只认真实存在的 href 形态，不猜；抓不到就回空数组，让用户自己贴链接 */
  function collectQuestionLinks() {
    const PAT = [
      /\/work\/doHomeWorkNew/i,
      /\/work\/selectWorkQuestionYiPiYue/i,
      /\/exam\/test\//i,
      /\/mooc-ans\/work\//i
    ];
    const seen = new Map();
    document.querySelectorAll('a[href]').forEach((a) => {
      let u;
      try { u = new URL(a.getAttribute('href'), location.href); } catch (e) { return; }
      if (!PAT.some((re) => re.test(u.pathname))) return;
      u.hash = '';
      const key = u.href;
      if (!seen.has(key)) {
        seen.set(key, { url: key, title: (a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60) });
      }
    });
    return Array.from(seen.values());
  }

  async function queueAdd() {
    const d = data || scan(true);
    if (!d || !d.total) { UI().toast('这个页面没识别到题目'); return; }
    const cur = snapshot(d);
    // 每份材料把自己那套导出设置一起存进队列：逐项分开导出时各用各的
    cur.settings = UI().readOpts ? UI().readOpts() : null;
    const q = await getQueue();
    const i = q.findIndex((x) => x.href === cur.href);
    if (i >= 0) q[i] = cur; else q.push(cur);
    await setQueue(q);
    if (UI().switchPane) UI().switchPane('queue');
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

      const baseOpts = {
        mine: opts.mine, correct: opts.correct, analysis: opts.analysis,
        score: opts.score, mark: opts.mark, latex: opts.latex
      };

      const merged = window.CXZ_MODEL.mergeDocs(items);
      const split = opts.mode === 'split' && items.length > 1;

      const base = safeName(merged.title);
      const files = [];
      const enc = new TextEncoder();

      UI().status('生成文档（' + merged.total + ' 题 / ' + items.length + ' 份）…', '', 10);

      /* 一组 = 一份文档。合并模式只有一组；分开模式每个材料一组 */
      const jobs = [];
      if (split) {
        const used = new Set();
        items.forEach((it, i) => {
          const one = window.CXZ_MODEL.mergeDocs([it]);
          if (!one.total) return;
          let nm = safeName(it.title || one.title) || ('材料' + (i + 1));
          let k = 1;
          while (used.has(nm)) nm = nm + '-' + (++k);
          used.add(nm);
          jobs.push({
            name: nm,
            sections: one.sections,
            meta: one.meta,
            total: one.total,
            model: window.CXZ_MODEL.buildBlocks({
              title: one.title, meta: one.meta, sections: one.sections,
              opts: Object.assign({}, baseOpts, it.settings || {})
            })
          });
        });
      } else {
        jobs.push({
          name: base,
          sections: merged.sections,
          meta: merged.meta,
          total: merged.total,
          model: window.CXZ_MODEL.buildBlocks({
            title: merged.title, meta: merged.meta, sections: merged.sections, opts: baseOpts
          })
        });
      }
      if (!jobs.length) throw new Error('没有可导出的题目');

      const model = jobs[0].model;   // 原文.md / data.json 用第一份；合并模式下它就是全部

      /* 题图：抓成字节才能嵌进 docx；抓不到的也会列在 zip 里当链接 */
      const imgList = [];
      const imgSeen = new Set();
      jobs.forEach((j) => (j.model.blocks || []).forEach((b) => {
        (b.images || []).forEach((im) => {
          if (!im.url || imgSeen.has(im.url)) return;
          imgSeen.add(im.url);
          imgList.push({ url: im.url, w: im.w, h: im.h });
        });
      }));

      let assets = [];
      // 题库 JSON 不嵌图，省掉一轮抓图
      if (imgList.length && opts.fmt !== 'tiku') {
        UI().status('抓取题图 0/' + imgList.length + '…', '', 5);
        const ar = await askBackground({ type: 'CXZ_ASSET', items: imgList });
        const got = (ar && ar.files) || [];
        assets = got.filter((f) => f.ok && f.b64).map((f) => ({
          url: f.url, data: b64ToU8(f.b64), w: f.w, h: f.h, ext: f.ext
        }));
        const bad = got.filter((f) => !f.ok);
        if (bad.length) UI().toast(bad.length + ' 张题图没抓到（' + (bad[0].error || '') + '）');
        // 原图也放进 zip，md/html 用户能用
        assets.forEach((a, i) => {
          let ext = String(a.ext || 'png').toLowerCase().replace('jpeg', 'jpg');
          if (!/^(png|jpg|gif|webp)$/.test(ext)) ext = 'png';
          files.push({ name: 'media/fig-' + (i + 1) + '.' + ext, data: a.data });
        });
      }

      for (const job of jobs) {
        if (opts.fmt === 'docx') {
          files.push({ name: job.name + '.docx', data: window.CXZ_DOCX.build(job.model, assets) });
        } else if (opts.fmt === 'tiku') {
          const bank = window.CXZ_MODEL.toBankJson({
            title: job.name, sections: job.sections, opts: baseOpts
          });
          if (bank.questions.length) {
            files.push({ name: job.name + '.json', data: enc.encode(JSON.stringify(bank, null, 2)) });
          }
        } else if (opts.fmt === 'md') {
          files.push({ name: job.name + '.md', data: enc.encode(window.CXZ_MODEL.toMarkdown(job.model)) });
        } else {
          const html = window.CXZ_MODEL.toHtml(job.model);
          files.push({ name: job.name + '.html', data: enc.encode(html) });
          if (jobs.length === 1) openPrint(html);
        }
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

      /* 索引页：压缩包里多一个「先扫一眼」的入口，内容与正文同源（都来自 jobs 的 model） */
      try {
        files.push({
          name: 'index.html',
          data: enc.encode(window.CXZ_INDEX.build(jobs.map((j) => ({ name: j.name, model: j.model }))))
        });
      } catch (e) { /* 索引页失败不影响主文档 */ }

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
  window.addEventListener('__cxz_queue_op', (e) => queueOp(e.detail || {}));
  window.addEventListener('__cxz_queue_toggle', queueToggle);
  window.addEventListener('__cxz_export_one', (e) => exportOne((e.detail || {}).fmt));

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
    if (msg.type === 'CXZ_COLLECT_LINKS') {
      reply({ ok: true, urls: collectQuestionLinks() });
      return;
    }
    if (msg.type === 'CXZ_SNAPSHOT') {
      const d2 = data || scan(true);
      if (!d2 || !d2.total) { reply({ ok: false, error: '这一页没识别到题目' }); return; }
      reply({ ok: true, doc: snapshot(d2) });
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
    const hasPage = !!(d && d.total);
    if (hasPage) {
      UI().status('已识别 ' + d.total + ' 题，选好要导出的内容', 'ok', 0);
    }
    getQueue().then((q) => {
      if (UI().renderQueue) UI().renderQueue(q);
      refreshQueueBtn();
      // 不在作业/考试页面、但队列里攒着东西 —— 球照样挂着，点开就能导出压缩包
      if (!hasPage && q.length) {
        UI().status('本页没有题目，队列里攒了 ' + q.length + ' 项，可直接点「导出压缩包」', 'ok', 0);
      }
      if (c.autoShow !== false && (hasPage || q.length)) UI().toBall();
    });
    // 默认悬浮球：这页有题目也先收成球，点一下才展开面板
    if (c.autoShow !== false && hasPage) UI().toBall();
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
