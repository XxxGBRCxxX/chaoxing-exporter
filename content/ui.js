/* 导出面板 —— Shadow DOM 隔离 */
window.__CXZ_UI = (function () {
  'use strict';

  let host = null, root = null;
  const el = {};
  let data = null;

  const CSS = [
    ':host{all:initial}',
    '*{box-sizing:border-box;margin:0;padding:0}',
    '.wrap{position:absolute;right:16px;top:64px;width:340px;max-height:calc(100vh - 80px);',
    'display:flex;flex-direction:column;pointer-events:auto;',
    'font:13px/1.6 -apple-system,"Segoe UI","Microsoft YaHei",system-ui,sans-serif;color:#1f2328;',
    'background:#fff;border:1px solid #d8dee4;border-radius:12px;overflow:hidden;',
    'box-shadow:0 12px 40px rgba(27,31,36,.2),0 2px 6px rgba(27,31,36,.08)}',
    '.hd{display:flex;align-items:center;gap:8px;padding:9px 10px 9px 12px;',
    'background:linear-gradient(180deg,#0f766e,#0d6259);color:#fff;cursor:move;user-select:none}',
    '.hd .ti{flex:1;font-size:13px;font-weight:650}',
    '.hd button{width:24px;height:24px;border:0;border-radius:6px;background:rgba(255,255,255,.16);',
    'color:#fff;cursor:pointer;font-size:13px;line-height:1}',
    '.hd button:hover{background:rgba(255,255,255,.3)}',
    '.sum{padding:9px 12px;background:#f0fdfa;border-bottom:1px solid #ccfbf1;font-size:11.5px;color:#0f766e}',
    '.sum b{color:#134e4a}',
    '.body{padding:10px 12px;overflow:auto;display:flex;flex-direction:column;gap:10px}',
    '.grp{border:1px solid #e6eaee;border-radius:9px;padding:8px 10px}',
    '.grp>h4{font-size:11px;color:#8c959f;font-weight:600;letter-spacing:.4px;margin-bottom:6px}',
    'label.r{display:flex;align-items:center;gap:7px;padding:3px 0;font-size:12px;cursor:pointer}',
    'label.r input{width:auto;margin:0}',
    'label.r.off{opacity:.45;cursor:not-allowed}',
    'label.r .n{margin-left:auto;font-size:10.5px;color:#8c959f}',
    '.fmt{display:flex;gap:6px}',
    '.fmt button{flex:1;padding:7px 4px;border:1px solid #d8dee4;border-radius:7px;background:#fff;',
    'font:inherit;font-size:11.5px;cursor:pointer;color:#41506b}',
    '.fmt button.on{border-color:#0f766e;background:#f0fdfa;color:#0f766e;font-weight:650}',
    '.tl{font-size:10.5px;color:#8c959f;margin-top:5px;line-height:1.6}',
    '.ft{padding:9px 12px 11px;border-top:1px solid #eef1f4;background:#fbfcfd;display:flex;gap:6px}',
    '.ft button{flex:1;padding:9px;border:1px solid #d8dee4;border-radius:8px;background:#fff;',
    'font:inherit;font-size:12.5px;font-weight:600;cursor:pointer}',
    '.ft button.pri{background:#0f766e;border-color:#0f766e;color:#fff}',
    '.ft button.pri:hover{background:#0d6259}',
    '.ft button:disabled{opacity:.5;cursor:not-allowed}',
    '.st{display:none;padding:8px 12px;font-size:11.5px;background:#fbfcfd;border-top:1px solid #eef1f4;color:#57606a}',
    '.st.on{display:block}.st.err{color:#cf222e}.st.ok{color:#137333}',
    '.bar{height:3px;background:#eef1f4;margin-top:5px;border-radius:9px;overflow:hidden}',
    '.bar>i{display:block;height:100%;width:0;background:#0f766e;transition:width .3s}',
    '.toast{position:absolute;left:50%;bottom:64px;transform:translate(-50%,8px);background:#24292f;color:#fff;',
    'font-size:11.5px;padding:7px 13px;border-radius:8px;opacity:0;pointer-events:none;transition:.2s;white-space:nowrap}',
    '.toast.on{opacity:1;transform:translate(-50%,0)}'
  ].join('');

  const HTML = [
    '<div class="wrap">',
    '  <div class="hd" data-ref="hd"><span class="ti">题目导出器</span>',
    '    <button data-act="min">–</button><button data-act="close">×</button></div>',
    '  <div class="sum" data-ref="sum">还没扫描</div>',
    '  <div class="body" data-ref="body">',
    '    <div class="grp"><h4>导出内容</h4>',
    '      <label class="r"><input type="checkbox" data-opt="mine" disabled>我的答案<span class="n" data-ref="cMine"></span></label>',
    '      <label class="r"><input type="checkbox" data-opt="correct" disabled>正确答案<span class="n" data-ref="cCorrect"></span></label>',
    '      <label class="r"><input type="checkbox" data-opt="analysis" disabled>答案解析<span class="n" data-ref="cAnalysis"></span></label>',
    '      <label class="r"><input type="checkbox" data-opt="score" disabled>得分<span class="n" data-ref="cScore"></span></label>',
    '      <label class="r"><input type="checkbox" data-opt="mark" disabled>错题打 ※<span class="n" data-ref="cMark"></span></label>',
    '    </div>',
    '    <div class="grp"><h4>格式</h4>',
    '      <div class="fmt">',
    '        <button data-fmt="docx" class="on">Word</button>',
    '        <button data-fmt="pdf">PDF</button>',
    '        <button data-fmt="md">Markdown</button>',
    '      </div>',
    '      <div class="tl" data-ref="fmtTip">生成 .docx，Word / WPS 直接打开</div>',
    '    </div>',
    '    <div class="grp"><h4>媒体（单独放 media/ 目录）</h4>',
    '      <label class="r"><input type="checkbox" data-opt="audio" checked>音频<span class="n" data-ref="cAudio"></span></label>',
    '      <label class="r"><input type="checkbox" data-opt="video" checked>视频<span class="n" data-ref="cVideo"></span></label>',
    '    </div>',
    '  </div>',
    '  <div class="st" data-ref="st">就绪<div class="bar" data-ref="bar"><i></i></div></div>',
    '  <div class="ft"><button class="pri" data-act="go">导出压缩包</button>',
    '    <button data-act="queue" style="flex:0 0 84px">加入队列</button>',
    '    <button data-act="rescan" style="flex:0 0 62px">重扫</button></div>',
    '  <div class="toast" data-ref="toast"></div>',
    '</div>'
  ].join('');

  function mount() {
    if (root) return;
    host = document.createElement('div');
    host.id = '__cxz_host';
    host.style.cssText = 'all:initial;position:fixed;top:0;left:0;width:100%;height:100%;' +
      'z-index:2147483647;pointer-events:none';
    root = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = CSS;
    root.appendChild(style);

    const box = document.createElement('div');
    box.innerHTML = HTML;
    root.appendChild(box.firstElementChild);

    ['hd', 'sum', 'body', 'st', 'bar', 'toast', 'fmtTip',
      'cMine', 'cCorrect', 'cAnalysis', 'cScore', 'cMark', 'cAudio', 'cVideo'].forEach((k) => {
      el[k] = root.querySelector('[data-ref="' + k + '"]');
    });

    const wrap = root.querySelector('.wrap');
    const hd = el.hd;
    let drag = null;
    hd.addEventListener('mousedown', (e) => {
      if (e.target.tagName === 'BUTTON') return;
      const r = wrap.getBoundingClientRect();
      drag = { x: e.clientX - r.left, y: e.clientY - r.top };
      wrap.style.left = r.left + 'px';
      wrap.style.top = r.top + 'px';
      wrap.style.right = 'auto';
      e.preventDefault();
    });
    window.addEventListener('mousemove', (e) => {
      if (!drag) return;
      wrap.style.left = Math.max(0, Math.min(window.innerWidth - 80, e.clientX - drag.x)) + 'px';
      wrap.style.top = Math.max(0, Math.min(window.innerHeight - 40, e.clientY - drag.y)) + 'px';
    });
    window.addEventListener('mouseup', () => { drag = null; });

    root.querySelector('[data-act="close"]').onclick = hide;
    root.querySelector('[data-act="min"]').onclick = function () {
      wrap.style.maxHeight = 'none';
      el.body.style.display = el.body.style.display === 'none' ? 'flex' : 'none';
      this.textContent = el.body.style.display === 'none' ? '+' : '–';
    };
    root.querySelector('[data-act="go"]').onclick = () => {
      window.dispatchEvent(new CustomEvent('__cxz_export', { detail: readOpts() }));
    };
    root.querySelector('[data-act="rescan"]').onclick = () => {
      window.dispatchEvent(new CustomEvent('__cxz_rescan'));
    };
    root.querySelector('[data-act="queue"]').onclick = () => {
      window.dispatchEvent(new CustomEvent('__cxz_queue_add'));
    };

    root.querySelectorAll('[data-fmt]').forEach((b) => {
      b.onclick = () => {
        root.querySelectorAll('[data-fmt]').forEach((x) => x.classList.remove('on'));
        b.classList.add('on');
        el.fmtTip.textContent = {
          docx: '生成 .docx，Word / WPS 直接打开',
          pdf: '生成打印页并弹出打印框，选「另存为 PDF」',
          md: '生成 .md，方便丢进笔记软件'
        }[b.dataset.fmt];
      };
    });

    document.documentElement.appendChild(host);
  }

  function readOpts() {
    const on = (k) => {
      const i = root.querySelector('[data-opt="' + k + '"]');
      return !!(i && i.checked && !i.disabled);
    };
    const fmt = (root.querySelector('[data-fmt].on') || {}).dataset;
    return {
      mine: on('mine'), correct: on('correct'), analysis: on('analysis'),
      score: on('score'), mark: on('mark'), audio: on('audio'), video: on('video'),
      fmt: (fmt && fmt.fmt) || 'docx'
    };
  }

  const esc = (s) => String(s == null ? '' : s)
    .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* 把「有多少题带这个字段」写到右侧，没数据的直接禁用 —— 不让人勾一个空选项 */
  function fill(d) {
    data = d;
    mount();
    const qs = d.questions || [];
    const n = (f) => qs.filter(f).length;

    const set = (key, countEl, label) => {
      const input = root.querySelector('[data-opt="' + key + '"]');
      const row = input.closest('label');
      const c = n(label);
      countEl.textContent = c ? c + ' 题' : '';
      if (!c) {
        input.disabled = true;
        input.checked = false;
        row.classList.add('off');
      } else {
        input.disabled = false;
        row.classList.remove('off');
        if (key !== 'audio' && key !== 'video') input.checked = true;
      }
    };

    set('mine', el.cMine, (q) => q.mine);
    set('correct', el.cCorrect, (q) => q.correct);
    set('analysis', el.cAnalysis, (q) => q.analysis);
    set('score', el.cScore, (q) => q.score);
    set('mark', el.cMark, (q) => q.judge === 'wrong');

    const audios = [], videos = [];
    qs.forEach((q) => (q.media || []).forEach((m) => (m.kind === 'video' ? videos : audios).push(m)));
    set('audio', el.cAudio, () => audios.length);
    set('video', el.cVideo, () => videos.length);
    if (!audios.length) { const i = root.querySelector('[data-opt="audio"]'); i.checked = false; }
    if (!videos.length) { const i = root.querySelector('[data-opt="video"]'); i.checked = false; }

    const mediaCount = audios.length + videos.length;
    el.sum.innerHTML = '<b>' + esc(d.title || '未命名') + '</b> · ' + qs.length + ' 题' +
      (mediaCount ? ' · ' + mediaCount + ' 个媒体' : '') +
      (queueN ? ' · 队列 <b>' + queueN + '</b> 项' : '');

    const go = root.querySelector('[data-act="go"]');
    go.disabled = !qs.length;
  }

  let queueN = 0;
  let tt = null;
  function toast(m) {
    if (!el.toast) return;
    el.toast.textContent = m;
    el.toast.classList.add('on');
    clearTimeout(tt);
    tt = setTimeout(() => el.toast.classList.remove('on'), 1900);
  }

  function status(text, kind, pct) {
    mount();
    el.st.classList.add('on');
    el.st.className = 'st on' + (kind ? ' ' + kind : '');
    el.st.childNodes[0].nodeValue = text;
    el.bar.firstElementChild.style.width = Math.max(0, Math.min(100, pct || 0)) + '%';
  }

  function busy(on) {
    mount();
    root.querySelector('[data-act="go"]').disabled = !!on;
    root.querySelector('[data-act="rescan"]').disabled = !!on;
  }

  function show() { mount(); root.querySelector('.wrap').style.display = 'flex'; }
  function hide() { if (root) root.querySelector('.wrap').style.display = 'none'; }
  function toggle() {
    mount();
    const w = root.querySelector('.wrap');
    w.style.display = (w.style.display === 'none') ? 'flex' : 'none';
  }

  function setQueue(n) {
    queueN = n || 0;
    if (data) fill(data);
  }

  return { mount, show, hide, toggle, fill, toast, status, busy, readOpts, setQueue, getData: () => data };
})();
