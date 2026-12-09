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

  function readOpts() {
    return {
      correct: $('oCorrect').checked,
      mine: $('oMine').checked,
      mark: $('oMark').checked,
      analysis: $('oAnalysis').checked,
      score: false
    };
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

  chrome.storage.onChanged.addListener((ch, area) => {
    if (area === 'local' && ch[QKEY]) renderQueue();
  });

  init();
})();
