/* 工具栏弹窗 */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  let tabId = null;
  let isChaoxing = false;

  function send(msg) {
    return new Promise((res) => {
      chrome.runtime.sendMessage(msg, () => res());
    });
  }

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

  async function init() {
    try {
      const mf = chrome.runtime.getManifest();
      if (mf && mf.version) $('ver').textContent = 'v' + mf.version;
    } catch (e) {}

    chrome.storage.local.get({ autoShow: true }, (c) => { $('autoShow').checked = !!c.autoShow; });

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

  $('rescan').onclick = async () => {
    try {
      const r = await toTab({ type: 'CXZ_RESCAN' });
      if (r && r.total) { $('info').innerHTML = '重新识别到 <b>' + r.total + '</b> 题'; pill('ok', r.total + ' 题'); }
    } catch (e) { $('info').textContent = '重新扫描失败。'; }
  };

  $('autoShow').onchange = function () {
    chrome.storage.local.set({ autoShow: !!this.checked });
  };

  init();
})();
