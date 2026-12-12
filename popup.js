/* 工具栏弹窗：看队列、选标注、导出 */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const QKEY = 'cxzQueue';
  let tabId = null;
  let isChaoxing = false;

  function toTab(msg) {
    return new Promise((res, rej) => {
      if (tabId == null) return rej(new Error('没有 tab'));
      chrome.tabs.sendMessage(tabId, msg, (r) => {
        if (chrome.runtime.lastError) return rej(new Error(chrome.runtime.lastError.message));
        res(r);
      });
    });
  }

  function pill(kind, text) {
    const p = $('pill');
    p.className = 'pill ' + (kind || '');
    p.textContent = text;
  }

  const esc = (s) => String(s == null ? '' : s)
    .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function getQueue() {
    return new Promise((res) => {
      chrome.storage.local.get({ [QKEY]: [] }, (c) => res(Array.isArray(c[QKEY]) ? c[QKEY] : []));
    });
  }
  function setQueue(q) {
    return new Promise((res) => chrome.storage.local.set({ [QKEY]: q }, res));
  }

  /* ---------------- 队列渲染 ---------------- */

  async function renderQueue() {
    const q = await getQueue();
    $('qCnt').textContent = q.length;

    const box = $('qList');
    if (!q.length) {
      box.innerHTML = '<div class="empty">还没加入任何材料<br>在页面上点「加入队列」</div>';
      $('title').textContent = '';
      return;
    }

    box.innerHTML = q.map((it, i) => {
      const n = (it.sections || []).reduce((a, s) => a + (s.questions || []).length, 0);
      return '<div class="qi" data-i="' + i + '">' +
        '<span class="t" title="' + esc(it.href || '') + '">' + esc(it.title || '未命名') + '</span>' +
        '<span class="n">' + n + ' 题</span>' +
        '<button data-del="' + i + '" title="移除">×</button></div>';
    }).join('');

    box.querySelectorAll('button[data-del]').forEach((b) => {
      b.onclick = async () => {
        const cur = await getQueue();
        cur.splice(Number(b.dataset.del), 1);
        await setQueue(cur);
        renderQueue();
    chrome.storage.local.get({ cxzBatch: null }, (c) => renderBatch(c.cxzBatch));
      };
    });

    const merged = window.CXZ_MODEL.mergeDocs(q);
    $('title').textContent = '导出标题：' + merged.title + '（' + merged.total + ' 题）';
  }

  $('qClear').onclick = async () => {
    await setQueue([]);
    renderQueue();
  };

  /* ---------------- 导出 ---------------- */

  const OPT_KEYS = ['correct', 'mine', 'mark', 'analysis', 'latex'];

  function readOpts() {
    return {
      correct: $('oCorrect').checked,
      mine: $('oMine').checked,
      mark: $('oMark').checked,
      analysis: $('oAnalysis').checked,
      latex: $('oLatex') ? $('oLatex').checked : true,
      score: false
    };
  }

  /* 设置跟队列一起记住：换页面、关弹窗都还在 */
  function saveOpts() {
    try { chrome.storage.local.set({ cxzOpts: readOpts() }); } catch (e) { /* 隐私模式 */ }
  }
  async function loadOpts() {
    try {
      const r = await chrome.storage.local.get('cxzOpts');
      const o = (r && r.cxzOpts) || null;
      if (!o) return;
      OPT_KEYS.forEach((k) => {
        const el = $('o' + k.charAt(0).toUpperCase() + k.slice(1));
        if (el && typeof o[k] === 'boolean') el.checked = o[k];
      });
    } catch (e) { /* 忽略 */ }
  }

  function safeName(s) {
    return String(s || '题目导出').replace(/[\\/:*?"<>|\r\n]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 60) || '题目导出';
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
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 4000);
  }

  async function buildModel() {
    const q = await getQueue();
    if (!q.length) throw new Error('队列是空的：先在页面上点「加入队列」');
    const merged = window.CXZ_MODEL.mergeDocs(q);
    const model = window.CXZ_MODEL.buildBlocks({
      title: merged.title, meta: merged.meta, sections: merged.sections, opts: readOpts()
    });
    return { model, merged };
  }

  async function withBusy(fn) {
    document.querySelectorAll('.main button').forEach((b) => (b.disabled = true));
    try { await fn(); }
    catch (e) { $('title').textContent = '导出失败：' + e.message; }
    finally { document.querySelectorAll('.main button').forEach((b) => (b.disabled = false)); }
  }

  $('expDocx').onclick = () => withBusy(async () => {
    const { model, merged } = await buildModel();
    download(window.CXZ_DOCX.build(model), safeName(merged.title) + '.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    $('title').textContent = '已下载 ' + safeName(merged.title) + '.docx（' + merged.total + ' 题）';
  });

  $('expJson').onclick = () => withBusy(async () => {
    const { merged } = await buildModel();
    const bank = window.CXZ_MODEL.toBankJson({
      title: merged.title, sections: merged.sections, opts: readOpts()
    });
    if (!bank.questions.length) throw new Error('没认出可入库的题目（需要正确答案或我的答案）');
    download(new TextEncoder().encode(JSON.stringify(bank, null, 2)),
      safeName(merged.title) + '.json', 'application/json;charset=utf-8');
    $('title').textContent = '已下载题库 JSON（' + bank.questions.length + ' 题），拖进刷题宝典即可';
  });

  $('expIndex').onclick = () => withBusy(async () => {
    const { model, merged } = await buildModel();
    const html = window.CXZ_INDEX.build([{ name: merged.title, model }]);
    download(new TextEncoder().encode(html), safeName(merged.title) + '-索引.html', 'text/html;charset=utf-8');
    $('title').textContent = '已下载索引页（' + merged.total + ' 题，点行展开原题）';
  });

  $('expMd').onclick = () => withBusy(async () => {
    const { model, merged } = await buildModel();
    download(new TextEncoder().encode(window.CXZ_MODEL.toMarkdown(model)),
      safeName(merged.title) + '.md', 'text/markdown;charset=utf-8');
    $('title').textContent = '已下载 ' + safeName(merged.title) + '.md';
  });

  $('expPdf').onclick = () => withBusy(async () => {
    const { model } = await buildModel();
    const html = window.CXZ_MODEL.toHtml(model);
    chrome.runtime.sendMessage({ type: 'CXZ_PRINT', html }, () => {
      $('title').textContent = '已打开打印页：目标选「另存为 PDF」';
      window.close();
    });
  });

  /* ---------------- 批量导入 ---------------- */

  const urlsFromBox = () => $('batchUrls').value
    .split(/[\r\n]+/).map((x) => x.trim()).filter(Boolean);

  function renderBatch(b) {
    const cnt = $('bCnt');
    if (!b) { cnt.textContent = '0'; return; }
    const left = (b.total || 0) - (b.done || 0);
    cnt.textContent = String(b.total || 0);
    if (b.running) {
      $('batchMsg').textContent = `进行中：${b.done}/${b.total}，成功 ${b.ok}，失败 ${b.failed ? b.failed.length : 0}` +
        (b.current ? '（正在打开 ' + b.current.slice(0, 40) + '…）' : '');
    } else if (b.total) {
      $('batchMsg').textContent = `已结束：成功 ${b.ok}，失败 ${(b.failed || []).length}` +
        ((b.failed || []).length ? '；' + b.failed.map((f) => f.error).slice(0, 2).join('；') : '');
      if (!left) renderQueue();
    }
  }

  chrome.storage.onChanged.addListener((ch, area) => {
    if (area === 'local' && ch.cxzBatch) renderBatch(ch.cxzBatch.newValue);
    if (area === 'local' && ch[QKEY]) renderQueue();
  });

  $('batchGrab').onclick = async () => {
    try {
      const r = await toTab({ type: 'CXZ_COLLECT_LINKS' });
      const list = (r && r.urls) || [];
      if (!list.length) {
        $('batchMsg').textContent = '这一页没找到作业/测验链接：请到「课程目录」页再抓，或直接把链接粘进框里。';
        return;
      }
      $('batchUrls').value = list.map((x) => x.url).join('\n');
      $('batchMsg').textContent = `抓到 ${list.length} 条链接（已填进框里，可删掉不要的再导入）`;
    } catch (e) {
      $('batchMsg').textContent = '抓不到：' + e.message;
    }
  };

  $('batchGo').onclick = async () => {
    const urls = urlsFromBox();
    if (!urls.length) { $('batchMsg').textContent = '框里还没有链接。'; return; }
    if (!/^https?:\/\//i.test(urls[0])) {
      $('batchMsg').textContent = '第一条不是 http(s) 链接，请检查。';
      return;
    }
    $('batchGo').disabled = true;
    $('batchMsg').textContent = '开始导入 ' + urls.length + ' 条…（标签会在后台逐个打开再关掉，别的最小化窗口）';
    chrome.runtime.sendMessage({ type: 'CXZ_BATCH', urls }, (r) => {
      $('batchGo').disabled = false;
      if (chrome.runtime.lastError) { $('batchMsg').textContent = '失败：' + chrome.runtime.lastError.message; return; }
      if (r && r.ok) {
        $('batchMsg').textContent = `完成：成功 ${r.okCount}/${r.total}` +
          (r.failed && r.failed.length ? '，失败 ' + r.failed.length + ' 条（见下方）' : '');
        renderQueue();
      } else {
        $('batchMsg').textContent = '失败：' + ((r && r.error) || '未知');
      }
    });
  };

  /* ---------------- 当前页 ---------------- */

  async function init() {
    try {
      const mf = chrome.runtime.getManifest();
      if (mf && mf.version) $('ver').textContent = 'v' + mf.version;
    } catch (e) {}

    chrome.storage.local.get({ autoShow: true }, (c) => { $('autoShow').checked = !!c.autoShow; });

    renderQueue();

    let tab = null;
    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      tab = tabs && tabs[0];
    } catch (e) {}

    if (!tab) {
      pill('bad', '未就绪');
      $('info').textContent = '读不到当前标签页，关掉弹窗再开一次。';
      return;
    }

    tabId = tab.id;
    isChaoxing = /^https?:\/\/[^/]*chaoxing\.com\//i.test(tab.url || '');

    if (!isChaoxing) {
      pill('warn', '未连接');
      $('info').innerHTML = '当前不是超星页面。<br>打开考试、作业或章节自测页再用。';
      return;
    }

    pill('ok', '已连接');

    try {
      const r = await toTab({ type: 'CXZ_STAT' });
      if (r && r.total) {
        $('info').innerHTML = '识别到 <b>' + r.total + '</b> 题' +
          (r.title ? '<br>' + esc(r.title) : '');
        pill('ok', r.total + ' 题');
      } else {
        $('info').textContent = '这个页面没识别到题目 —— 可能在答题前的说明页。';
        pill('warn', '无题目');
      }
    } catch (e) {
      $('info').textContent = '页面脚本没响应，刷新一下这个页面。';
      pill('warn', '需刷新');
    }
  }

  $('open').onclick = async () => {
    try { await toTab({ type: 'CXZ_TOGGLE' }); window.close(); }
    catch (e) { $('info').textContent = '面板唤不出，刷新页面再试。'; }
  };

  $('autoShow').onchange = function () {
    chrome.storage.local.set({ autoShow: !!this.checked });
  };

  /* 导出设置的勾选一律记下来，下次打开还是这套 */
  OPT_KEYS.forEach((k) => {
    const el = $('o' + k.charAt(0).toUpperCase() + k.slice(1));
    if (el) el.addEventListener('change', saveOpts);
  });
  loadOpts();

  chrome.storage.onChanged.addListener((ch, area) => {
    if (area === 'local' && ch[QKEY]) renderQueue();
  });

  init();
})();
