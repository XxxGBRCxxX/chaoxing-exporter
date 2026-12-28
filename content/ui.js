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
    '.ft2{padding-top:0;border-top:0;padding-bottom:11px}',
    '.ft button.off{background:#fff5f5;border-color:#ffc9c9;color:#cf222e}',
    '.om{padding:8px 12px 0;display:flex;flex-direction:column;gap:6px;background:#fbfcfd}',
    '.om button{padding:8px;border:1px solid #d8dee4;border-radius:8px;background:#fff;',
    'font:inherit;font-size:12px;color:#24292f;cursor:pointer}',
    '.om button:hover{background:#f0f5ff;border-color:#c7d7fe}',
    '.st{display:none;padding:8px 12px;font-size:11.5px;background:#fbfcfd;border-top:1px solid #eef1f4;color:#57606a}',
    '.st.on{display:block}.st.err{color:#cf222e}.st.ok{color:#137333}',
    '.bar{height:3px;background:#eef1f4;margin-top:5px;border-radius:9px;overflow:hidden}',
    '.bar>i{display:block;height:100%;width:0;background:#0f766e;transition:width .3s}',
    '.ball{position:absolute;width:52px;height:52px;border-radius:50%;display:none;place-items:center;',
    'background:linear-gradient(135deg,#0f766e,#14b8a6);color:#fff;font-size:19px;cursor:grab;',
    'user-select:none;pointer-events:auto;border:2px solid rgba(255,255,255,.9);',
    'box-shadow:0 6px 22px rgba(15,118,110,.45),0 2px 6px rgba(0,0,0,.18);transition:transform .15s}',
    '.ball.on{display:grid}',
    '.ball:hover{transform:scale(1.06)}',
    '.ball .bg{position:absolute;right:-3px;top:-3px;min-width:19px;height:19px;border-radius:10px;',
    'background:#111827;color:#fff;font-size:10.5px;font-weight:700;display:none;place-items:center;',
    'padding:0 5px;border:2px solid #fff}',
    '.ball .bg.on{display:grid}',
    '.nav{display:flex;gap:2px;padding:6px 8px 0;background:#fbfcfd;border-bottom:1px solid #eef1f4}',
    '.nav button{flex:1;padding:6px 2px;border:0;background:transparent;font:inherit;font-size:10.5px;',
    'color:#6e7781;cursor:pointer;border-radius:6px 6px 0 0}',
    '.nav button.on{color:#0f766e;font-weight:650;background:#f0fdfa}',
    '.nav button .n{display:inline-block;min-width:15px;margin-left:4px;padding:0 4px;border-radius:99px;',
    'background:#e6eaee;color:#57606a;font-size:10px;font-weight:700}',
    '.nav button.on .n{background:#0f766e;color:#fff}',
    '.qrow{display:flex;align-items:center;gap:5px;padding:5px 6px;border:1px solid #e6eaee;',
    'border-radius:7px;margin-bottom:5px;font-size:11.5px;background:#fff}',
    '.qrow .qi{width:17px;height:17px;border-radius:5px;background:#eef2f7;color:#41506b;font-size:10px;',
    'font-weight:700;display:grid;place-items:center;flex:0 0 auto}',
    '.qrow .qt{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#24292f}',
    '.qrow button{width:20px;height:20px;border:1px solid #e6eaee;border-radius:5px;background:#fff;',
    'font-size:11px;cursor:pointer;color:#57606a;line-height:1;padding:0}',
    '.qrow button:hover{background:#f0fdfa;border-color:#0f766e;color:#0f766e}',
    '.qact button{width:100%;padding:7px;border:1px solid #e6eaee;border-radius:7px;background:#fff;',
    'font:inherit;font-size:11.5px;cursor:pointer;color:#cf222e}',
    '.seg{display:flex;gap:6px}',
    '.seg button{flex:1;padding:7px 4px;border:1px solid #d8dee4;border-radius:7px;background:#fff;',
    'font:inherit;font-size:11.5px;cursor:pointer;color:#41506b}',
    '.seg button.on{border-color:#0f766e;background:#f0fdfa;color:#0f766e;font-weight:650}',
    '.toast{position:absolute;left:50%;bottom:64px;transform:translate(-50%,8px);background:#24292f;color:#fff;',
    'font-size:11.5px;padding:7px 13px;border-radius:8px;opacity:0;pointer-events:none;transition:.2s;white-space:nowrap}',
    '.toast.on{opacity:1;transform:translate(-50%,0)}',
    '.frow{display:flex;align-items:center;gap:6px;padding:5px 6px;border:1px solid #e6eaee;',
    'border-radius:7px;margin-bottom:5px;font-size:11.5px;background:#fff}',
    '.frow input{width:auto;margin:0;flex:0 0 auto}',
    '.frow .fn{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#24292f}',
    '.frow .ftg{font-size:10px;color:#8c959f;white-space:nowrap}',
    '.frow .fs{font-size:10.5px;color:#8c959f;white-space:nowrap}',
    '.frow .fs.run{color:#0f766e}',
    '.frow .fs.ok{color:#137333}',
    '.frow .fs.direct{color:#0d9488}',
    '.frow .fs.err{color:#cf222e;cursor:pointer;text-decoration:underline}',
    '.fsearch{display:flex;gap:6px}',
    '.fsearch input{flex:1;min-width:0;height:28px;padding:0 8px;border:1px solid #d8dee4;border-radius:7px;',
    'font:inherit;font-size:11.5px;outline:none;color:#24292f;background:#fff}',
    '.fsearch button{height:28px;padding:0 8px;border:1px solid #d8dee4;border-radius:7px;background:#fff;',
    'font:inherit;font-size:11.5px;cursor:pointer;color:#41506b;white-space:nowrap}',
    '.fact{display:flex;gap:6px}',
    '.fact button{flex:1;padding:7px 4px;border:1px solid #d8dee4;border-radius:7px;background:#fff;',
    'font:inherit;font-size:11.5px;cursor:pointer;color:#41506b}',
    '.fact button.pri{background:#0f766e;border-color:#0f766e;color:#fff}',
    '.fact button:disabled{opacity:.5;cursor:not-allowed}',
    '.fmsg{font-size:10.5px;color:#8c959f;line-height:1.6}',
    '.fs{font-size:10px;color:#8c959f;white-space:nowrap}',
    '.fs.ok{color:#137333}',
    '.fs.err{color:#cf222e}',
    '.fempty{padding:20px 8px;text-align:center;font-size:11.5px;color:#8c959f;line-height:1.7}'
  ].join('');

  const HTML = [
    '<div class="wrap">',
    '  <div class="hd" data-ref="hd"><span class="ti">题目导出器</span>',
    '    <button data-act="min">–</button><button data-act="close">×</button></div>',
    '  <div class="sum" data-ref="sum">还没扫描</div>',
    '  <div class="nav" data-ref="nav">',
    '    <button data-nav="one" class="on">材料</button>',
    '    <button data-nav="queue">队列与设置<span class="n" data-ref="qN">0</span></button>',
    '    <button data-nav="files">课程文件<span class="n" data-ref="fN">0</span></button>',
    '  </div>',
    '  <div class="body" data-ref="body" data-pane="one">',
    '    <div class="grp"><h4>本次材料</h4>',
    '      <div class="tl">导出设置（勾选哪些内容、导出成什么格式）都在「队列与设置」页里，一份设置管整批材料。</div>',
    '      <div class="tl">这页只做「看看识别出什么」和「导出当页」。</div>',
    '    </div>',
    '    <div class="grp"><h4>媒体（单独放 media/ 目录）</h4>',
    '      <label class="r"><input type="checkbox" data-opt="audio" checked>音频<span class="n" data-ref="cAudio"></span></label>',
    '      <label class="r"><input type="checkbox" data-opt="video" checked>视频<span class="n" data-ref="cVideo"></span></label>',
    '    </div>',
    '    <div class="grp"><h4>导出方式</h4>',
    '      <div class="seg">',
    '        <button data-mode="merge" class="on">合并成一份</button>',
    '        <button data-mode="split">逐项分开</button>',
    '      </div>',
    '      <div class="tl" data-ref="modeTip">队列里的材料拼成一份文档</div>',
    '    </div>',
    '  </div>',
    '  <div class="body" data-pane="queue" style="display:none">',
    '    <div data-ref="qList"><div class="tl">队列是空的。点下面「加入队列」把当前材料存进来。</div></div>',
    '    <div class="qact"><button data-act="qclear">清空队列</button></div>',
    '    <div class="grp"><h4>导出设置<span class="n" data-ref="qSetN"></span></h4>',
    '      <label class="r"><input type="checkbox" data-opt="mine" disabled>我的答案<span class="n" data-ref="cMine"></span></label>',
    '      <label class="r"><input type="checkbox" data-opt="correct" disabled>正确答案<span class="n" data-ref="cCorrect"></span></label>',
    '      <label class="r"><input type="checkbox" data-opt="analysis" disabled>答案解析<span class="n" data-ref="cAnalysis"></span></label>',
    '      <label class="r"><input type="checkbox" data-opt="score" disabled>得分<span class="n" data-ref="cScore"></span></label>',
    '      <label class="r"><input type="checkbox" data-opt="mark" disabled>错题打 ※<span class="n" data-ref="cMark"></span></label>',
    '      <label class="r"><input type="checkbox" data-opt="latex" checked>LaTeX 公式源码<span class="n" data-ref="cLatex"></span></label>',
    '      <div class="tl">这些勾选只影响导出（Word / PDF / Markdown / 题库 JSON），不会改动页面。</div>',
    '    </div>',
    '    <div class="grp"><h4>格式</h4>',
    '      <div class="fmt">',
    '        <button data-fmt="docx" class="on">Word</button>',
    '        <button data-fmt="pdf">PDF</button>',
    '        <button data-fmt="md">Markdown</button>',
    '        <button data-fmt="tiku">题库 JSON</button>',
    '      </div>',
    '      <div class="tl" data-ref="fmtTip">生成 .docx，Word / WPS 直接打开</div>',
    '    </div>',

    '  </div>',
    '  <div class="body" data-pane="files" style="display:none">',
    '    <div class="fsearch">',
    '      <input type="text" data-ref="fSearch" placeholder="筛选文件名或 ID" autocomplete="off" spellcheck="false">',
    '      <button data-act="fscan" data-ref="fScan">扫描</button>',
    '    </div>',
    '    <div class="fact">',
    '      <button data-act="fall" data-ref="fAll">全选</button>',
    '      <button class="pri" data-act="fdl" data-ref="fDl">下载选中</button>',
    '      <button data-act="fclear" data-ref="fClear">清空</button>',
    '    </div>',
    '    <div class="fmsg" data-ref="fMsg">仅下载你有权限访问的课程资料，请勿传播。</div>',
    '    <div data-ref="fList"></div>',
    '  </div>',
    '  <div class="st" data-ref="st">就绪<div class="bar" data-ref="bar"><i></i></div></div>',
    '  <div class="om" data-ref="oneMenu" style="display:none">',
    '    <button data-one="docx">导出当页 Word</button>',
    '    <button data-one="pdf">导出当页 PDF</button>',
    '    <button data-one="md">导出当页 Markdown</button>',
    '    <button data-one="tiku">导出当页题库 JSON</button>',
    '  </div>',
    '  <div class="ft"><button class="pri" data-act="go">导出压缩包</button>',
    '    <button data-act="one">导出当页 ▾</button></div>',
    '  <div class="ft ft2"><button data-act="queue" data-ref="qBtn">加入队列</button>',
    '    <button data-act="rescan">重扫</button></div>',
    '  <div class="toast" data-ref="toast"></div>',
    '</div>',

    '<div class="ball" data-ref="ball" title="展开面板（可拖动）">',
    '  <span data-ref="ballIcon">\uD83D\uDCE6</span>',
    '  <span class="bg" data-ref="ballN"></span>',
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
    while (box.firstElementChild) root.appendChild(box.firstElementChild);

    ['hd', 'sum', 'body', 'st', 'bar', 'toast', 'fmtTip', 'modeTip',
      'cMine', 'cCorrect', 'cAnalysis', 'cScore', 'cMark', 'cAudio', 'cVideo',
      'nav', 'qN', 'qList', 'ball', 'ballN',
      'fN', 'fSearch', 'fScan', 'fAll', 'fDl', 'fClear', 'fMsg', 'fList'].forEach((k) => {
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
    root.querySelector('[data-act="min"]').onclick = function () { toBall(); };
    root.querySelector('[data-act="go"]').onclick = () => {
      window.dispatchEvent(new CustomEvent('__cxz_export', { detail: readOpts() }));
    };
    root.querySelector('[data-act="rescan"]').onclick = () => {
      window.dispatchEvent(new CustomEvent('__cxz_rescan'));
    };
    root.querySelector('[data-act="queue"]').onclick = () => {
      window.dispatchEvent(new CustomEvent('__cxz_queue_toggle'));
    };

    /* 导出当页：先弹菜单选格式 */
    const oneMenu = root.querySelector('[data-ref="oneMenu"]');
    root.querySelector('[data-act="one"]').onclick = () => {
      oneMenu.style.display = oneMenu.style.display === 'none' ? 'flex' : 'none';
    };
    root.querySelectorAll('[data-one]').forEach((b) => {
      b.onclick = () => {
        oneMenu.style.display = 'none';
        window.dispatchEvent(new CustomEvent('__cxz_export_one', { detail: { fmt: b.dataset.one } }));
      };
    });

    root.querySelectorAll('[data-fmt]').forEach((b) => {
      b.onclick = () => {
        root.querySelectorAll('[data-fmt]').forEach((x) => x.classList.remove('on'));
        b.classList.add('on');
        el.fmtTip.textContent = {
          docx: '生成 .docx，Word / WPS 直接打开',
          pdf: '生成打印页并弹出打印框，选「另存为 PDF」',
          md: '生成 .md，方便丢进笔记软件',
          tiku: '生成题库 JSON：拖进「刷题宝典」就能刷，或再导入编辑器改'
        }[b.dataset.fmt];
      };
    });

    /* 导航栏：在「本次材料」和「队列」之间切 */
    root.querySelectorAll('[data-nav]').forEach((b) => {
      b.onclick = () => {
        root.querySelectorAll('[data-nav]').forEach((x) => x.classList.toggle('on', x === b));
        root.querySelectorAll('.body[data-pane]').forEach((pane) => {
          pane.style.display = pane.dataset.pane === b.dataset.nav ? 'flex' : 'none';
        });
      };
    });
    switchPane('one');

    /* 导出方式 */
    root.querySelectorAll('[data-mode]').forEach((b) => {
      b.onclick = () => {
        root.querySelectorAll('[data-mode]').forEach((x) => x.classList.toggle('on', x === b));
        if (el.modeTip) {
          el.modeTip.textContent = b.dataset.mode === 'split'
            ? '每个材料各出一份文档，打包在一起'
            : '队列里的材料拼成一份文档';
        }
      };
    });

    root.querySelector('[data-act="qclear"]').onclick = () => {
      window.dispatchEvent(new CustomEvent('__cxz_queue_op', { detail: { op: 'clear' } }));
    };

    /* 课程文件：按钮发事件给 content/main.js，由 window.__CXZ_FILES 处理 */
    const fFire = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail: detail || {} }));
    root.querySelector('[data-act="fscan"]').onclick = () => fFire('__cxz_files_scan');
    root.querySelector('[data-act="fall"]').onclick = () => fFire('__cxz_files_toggle_all');
    root.querySelector('[data-act="fdl"]').onclick = () => fFire('__cxz_files_dl');
    root.querySelector('[data-act="fclear"]').onclick = () => fFire('__cxz_files_clear');
    el.fSearch.addEventListener('input', () => renderFiles());
    el.fSearch.addEventListener('keydown', (e) => e.stopPropagation());
    el.fList.addEventListener('change', (e) => {
      const cb = e.target;
      if (cb && cb.matches && cb.matches('input[data-fk]')) fFire('__cxz_files_toggle', { key: cb.dataset.fk });
    });
    el.fList.addEventListener('click', (e) => {
      const st = (e.target && e.target.closest) ? e.target.closest('.fs.err[data-fk]') : null;
      if (st) fFire('__cxz_files_retry', { key: st.dataset.fk });
      e.stopPropagation();
    });

    /* 悬浮球 */
    let ballDrag = null, ballMoved = false;
    el.ball.addEventListener('mousedown', (e) => {
      const r = el.ball.getBoundingClientRect();
      ballDrag = { x: e.clientX - r.left, y: e.clientY - r.top };
      ballMoved = false;
      e.preventDefault();
    });
    window.addEventListener('mousemove', (e) => {
      if (!ballDrag) return;
      const x = Math.max(0, Math.min(window.innerWidth - 54, e.clientX - ballDrag.x));
      const y = Math.max(0, Math.min(window.innerHeight - 54, e.clientY - ballDrag.y));
      if (Math.abs(x - parseFloat(el.ball.style.left || 0)) > 2 ||
          Math.abs(y - parseFloat(el.ball.style.top || 0)) > 2) ballMoved = true;
      el.ball.style.left = x + 'px';
      el.ball.style.top = y + 'px';
    });
    window.addEventListener('mouseup', () => {
      if (ballDrag && !ballMoved) fromBall();
      ballDrag = null;
    });

    document.documentElement.appendChild(host);
  }

  function switchPane(name) {
    root.querySelectorAll('[data-nav]').forEach((x) => x.classList.toggle('on', x.dataset.nav === name));
    root.querySelectorAll('.body[data-pane]').forEach((pane) => {
      pane.style.display = pane.dataset.pane === name ? 'flex' : 'none';
    });
  }

  function toBall() {
    mount();
    const wrap = root.querySelector('.wrap');
    const r = wrap ? wrap.getBoundingClientRect() : { width: 0, height: 0, right: 0, top: 0 };
    // 面板还没量到尺寸（刚挂载 / 已隐藏）时落到右下角默认位，别飞到 (0,0)
    const left = r.width
      ? Math.max(4, Math.min(window.innerWidth - 58, r.right - 54))
      : window.innerWidth - 74;
    const top = r.height
      ? Math.max(4, Math.min(window.innerHeight - 58, r.top))
      : Math.max(120, window.innerHeight - 150);
    el.ball.style.left = Math.max(4, left) + 'px';
    el.ball.style.top = Math.max(4, top) + 'px';
    if (wrap) wrap.style.display = 'none';
    el.ball.classList.add('on');
  }
  function fromBall() {
    el.ball.classList.remove('on');
    root.querySelector('.wrap').style.display = 'flex';
  }

  function readOpts() {
    const on = (k) => {
      const i = root.querySelector('[data-opt="' + k + '"]');
      return !!(i && i.checked && !i.disabled);
    };
    const fmt = (root.querySelector('[data-fmt].on') || {}).dataset;
    const mode = (root.querySelector('[data-mode].on') || {}).dataset;
    return {
      mine: on('mine'), correct: on('correct'), analysis: on('analysis'),
      score: on('score'), mark: on('mark'), audio: on('audio'), video: on('video'),
      latex: on('latex'),
      fmt: (fmt && fmt.fmt) || 'docx',
      mode: (mode && mode.mode) || 'merge'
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

  /* 课程文件列表（content/files.js 调 renderFiles 推过来） */
  let filesView = { items: [], total: 0, selected: 0, running: false, msg: '' };
  function renderFiles(v) {
    if (v) filesView = v;
    mount();
    if (el.fN) el.fN.textContent = String(filesView.total || 0);
    const q = String(el.fSearch.value || '').trim().toLowerCase();
    const list = (filesView.items || []).filter((it) => !q ||
      String(it.name || '').toLowerCase().includes(q) ||
      String(it.key || '').toLowerCase().includes(q));
    const box = el.fList;
    if (box) {
      if (!list.length) {
        box.innerHTML = '<div class="fempty">' + (filesView.total
          ? '没有匹配的文件'
          : '尚未捕获到文件。打开课程章节或资料页面并滚动浏览，文件会自动出现在这里。') + '</div>';
      } else {
        box.innerHTML = list.map((it) => {
          const st = it.status;
          const cls = st === 'downloading' ? 'run' : (st === 'done' ? 'ok' :
            (st === 'direct' ? 'direct' : (st === 'error' ? 'err' : '')));
          const txt = st === 'downloading' ? '下载中…' : (st === 'done' ? '已完成' :
            (st === 'direct' ? '浏览器下载' : (st === 'error' ? '重试' : '')));
          const title = st === 'error' && it.error ? ' title="' + esc(it.error) + '"' : '';
          const tags = [it.ext, it.sizeText, it.sourceText].filter(Boolean).map(esc).join(' · ');
          return '<div class="frow">' +
            '<input type="checkbox" data-fk="' + esc(it.key) + '"' + (it.selected ? ' checked' : '') + '>' +
            '<span class="fn" title="' + esc(it.name) + '">' + esc(it.name) + '</span>' +
            '<span class="ftg">' + tags + '</span>' +
            '<span class="fs ' + cls + '" data-fk="' + esc(it.key) + '"' + title + '>' + txt + '</span>' +
            '</div>';
        }).join('');
      }
    }
    if (el.fDl) {
      el.fDl.disabled = !!filesView.running;
      el.fDl.textContent = filesView.running ? '正在下载…' : (filesView.selected ? '下载选中 (' + filesView.selected + ')' : '下载选中');
    }
    if (el.fAll) el.fAll.textContent = (filesView.total > 0 && filesView.selected === filesView.total) ? '取消全选' : '全选';
    if (el.fScan) el.fScan.disabled = !!filesView.running;
    if (el.fClear) el.fClear.disabled = !!filesView.running;
    if (el.fMsg) el.fMsg.textContent = filesView.msg || '仅下载你有权限访问的课程资料，请勿传播。';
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

  function show() {
    mount();
    root.querySelector('.wrap').style.display = 'flex';
    if (el.ball) el.ball.classList.remove('on');
  }
  function hide() {
    if (!root) return;
    root.querySelector('.wrap').style.display = 'none';
    if (el.ball) el.ball.classList.remove('on');
  }
  function toggle() {
    mount();
    const w = root.querySelector('.wrap');
    w.style.display = (w.style.display === 'none') ? 'flex' : 'none';
  }

  /** 当前页在不在队列里 —— 决定底部那颗按钮写「加入」还是「移除」 */
  function setQueueBtn(inQueue) {
    mount();
    const b = root.querySelector('[data-ref="qBtn"]');
    if (!b) return;
    b.textContent = inQueue ? '移除队列' : '加入队列';
    b.classList.toggle('off', !!inQueue);
  }

  function setQueue(n) {
    queueN = n || 0;
    if (el.qN) el.qN.textContent = String(queueN);
    if (el.ballN) {
      el.ballN.textContent = queueN > 99 ? '99+' : String(queueN);
      el.ballN.classList.toggle('on', queueN > 0);
    }
    if (data) fill(data);
  }

  /* 队列列表：上移 / 下移 / 移除，直接发事件给 content/main.js 处理 */
  function renderQueue(list) {
    mount();
    const arr = list || [];
    setQueue(arr.length);
    const box = el.qList;
    if (!box) return;
    if (!arr.length) {
      box.innerHTML = '<div class="tl">队列是空的。点下面「加入队列」把当前材料存进来。</div>';
      return;
    }
    box.innerHTML = arr.map((it, i) =>
      '<div class="qrow">' +
      '<span class="qi">' + (i + 1) + '</span>' +
      '<span class="qt" title="' + esc(it.href || '') + '">' + esc(it.title || it.href || '未命名') + '</span>' +
      '<button data-qm="up" data-i="' + i + '" title="上移">\u2191</button>' +
      '<button data-qm="down" data-i="' + i + '" title="下移">\u2193</button>' +
      '<button data-qm="del" data-i="' + i + '" title="移除">\u00d7</button>' +
      '</div>').join('');
    box.querySelectorAll('[data-qm]').forEach((b) => {
      b.onclick = () => {
        window.dispatchEvent(new CustomEvent('__cxz_queue_op', {
          detail: { op: b.dataset.qm, index: Number(b.dataset.i) }
        }));
      };
    });
  }

  return { mount, show, hide, toggle, fill, toast, status, busy, readOpts, setQueue, renderQueue, setQueueBtn,
    toBall, fromBall, switchPane, renderFiles, getData: () => data };
})();
