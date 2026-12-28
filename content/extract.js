/* 题目解析 —— 三类页面通用
 * 策略：不赌 class 名，按「行」解析容器文本。
 *   作业页 / 考试详情 / 章节自测 三种 DOM 结构差别很大，但 innerText 的形态高度一致：
 *   题干若干行 → A. B. C. D. → 我的答案 / 正确答案 / 答案解析。
 * 所以只认行形态，class 只用来定位容器。
 */
(function (g) {
  'use strict';

  const Q_SEL = [
    '.questionLi', '.TiMu', '.mark_item', '.questionWrap',
    '.questionItem', '.queDiv', '.TiKuTiMu',
    // 随堂练习 / 答题结果（mobilelearn.chaoxing.com/page/quiz/...）
    //   #main.submission-container > .question-box > .left-question-list > .question-item
    '.question-item',
    // 考试详情 / 已批改答卷（exam-ans/exam/test/reVersionPaperMarkContentNew）
    //   div.marBom60.questionLi > div.aiArea > div.aiAreaContent
    '.marBom60'
  ];

  const SKIP_LINE = /^(AI讲解|Ai讲解|错题统计|纠错|收藏|添加笔记|已答|未答|重做|查看详情)$/;

  const OPT_LINE = /^([A-Z])\s*[.、．:：)）]\s*(.+)$/;
  const OPT_LINE2 = /^([A-Z])\s{2,}(.+)$/;
  // 「A」单独一行、正文在下一行 —— 超星的选项是 <span>A</span><div>正文</div>，innerText 就会这样断
  const BARE_KEY = /^([A-H])\s*[.、．:：)）]?$/;

  const MINE_RE = /我的答案\s*[:：]\s*([^\s\n]+)/;
  const CORRECT_RE = /正确答案\s*[:：]\s*([^\s\n]+)/;
  const MARK_RE = /(?:答案|正确答案)\s*[:：]\s*([^\n]+)/;
  const SCORE_RE = /得分\s*[:：]\s*([\d.]+)\s*分?/;
  const ANALYSIS_RE = /(?:答案解析|解析)\s*[:：]\s*([\s\S]*)$/;
  const TYPE_RE = /[（(【\[]\s*([^（()）【】\[\]\n]{0,12}题[^（()）【】\[\]\n]{0,8})\s*[)）】\]]/;

  const MEDIA_EXT = /\.(mp3|m4a|wav|aac|ogg|oga|opus|flac|amr|mp4|m4v|webm|mov|avi|mkv)(\?|#|$)/i;

  function norm(s) {
    return String(s == null ? '' : s).replace(/\u00a0/g, ' ').trim();
  }

  /* ---- 选项 / 题图收集 ----
   * 图片选项的 innerText 只剩「A.」，图片本身必须从 DOM 里单独读出来，
   * 否则要么被当成题干，要么只剩「（图）」两个字。 */
  const OPT_OWNER_SEL = 'li,.answerBg,.answer_p,.answerLi,.option,.optionLi,.option-item,.optionItem,.check_answer,label,dd';

  function imageOf(im) {
    const cls = String(im.className || '');
    if (/marking_|answerIcon|icon_/i.test(cls)) return null;
    if (/ans-latex-moudle|ans-edrawmath-moudle/.test(cls)) return null;
    const src = im.currentSrc || im.src || im.getAttribute('data-src') || '';
    if (!src || !/^https?:/i.test(src)) return null;
    const w = im.naturalWidth || Number(im.getAttribute('width')) || 0;
    const h = im.naturalHeight || Number(im.getAttribute('height')) || 0;
    if (w && w <= 2) return null;
    return { url: src, w: w, h: h, alt: norm(im.alt || '') };
  }

  function imagesIn(node) {
    const out = [];
    if (!node) return out;
    node.querySelectorAll('img').forEach((im) => {
      const it = imageOf(im);
      if (it) out.push(it);
    });
    return out;
  }

  /** 「A. 正文」/「A 正文」/「A」 → {key, text}；不吃掉以字母开头的正文（Apple） */
  function optionKeyOf(node, index) {
    const t = norm(richText(node)).replace(/\s+/g, ' ');
    const m = t.match(/^([A-H])(?:\s*[.、．:：)）]\s*|\s+|$)([\s\S]*)$/);
    if (m) return { key: m[1], text: m[2].trim() };
    return { key: '', text: t };
  }

  /** DOM 结构化读选项：纯图 / 纯公式选项的正文不在 innerText 里，只能按 li 读 */
  function readOptionList(el, pushTex) {
    const ul = el.querySelector('ul.mark_letter, ul.qtDetail, ul.Zy_ulTop, ul.mark_item');
    if (!ul) return null;
    const lis = Array.from(ul.querySelectorAll('li')).filter((n) => norm(n.innerText).length || n.querySelector('img'));
    if (lis.length < 2) return null;
    const out = lis.map((n, i) => {
      const o = optionKeyOf(n, i);
      const imgs = imagesIn(n);
      let tex = '';
      const im = n.querySelector('img.ans-latex-moudle');
      if (im) {
        tex = decodeTex(im);
        if (tex && pushTex) pushTex(tex);
      }
      let text = o.text;
      if (!text && tex) text = tex;
      return { key: o.key || String.fromCharCode(65 + i), text: text, tex: tex, images: imgs };
    });
    if (out.filter((x) => x.text || x.tex || (x.images && x.images.length)).length < 2) return null;
    return out;
  }

  /* ---- 富文本：把公式图片还原成 $tex$ ----
   * 数学作业的公式是 <img class="ans-latex-moudle" data="%22%5Cfrac...%22">，
   * innerText 里什么都没有，题干 / 解析会变成「由曲线与围成的图形…」这种缺字的句子。
   * 这里走 DOM 把公式原文变回 $...$，其它图片在需要时变成 ![图](url)。 */
  function decodeTex(im) {
    let v = im.getAttribute('data') || '';
    if (!v) return '';
    try { v = decodeURIComponent(v); } catch (e) { return ''; }
    try { const j = JSON.parse(v); if (typeof j === 'string') v = j; } catch (e) { /* 不是 JSON 串 */ }
    return String(v || '').replace(/\\\\/g, '\\').trim();
  }

  function richText(el, opt) {
    if (!el) return '';
    const o = opt || {};
    let out = '';
    const walk = function (n) {
      if (n.nodeType === 3) { out += n.nodeValue; return; }
      if (n.nodeType !== 1) return;
      const tag = n.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return;
      if (tag === 'BR') { out += '\n'; return; }
      if (tag === 'IMG') {
        const cls = String(n.className || '');
        if (/ans-latex-moudle|ans-edrawmath-moudle/.test(cls)) {
          const tex = decodeTex(n);
          if (tex) out += '$' + tex + '$';
          return;
        }
        if (/marking_|answerIcon|icon_/i.test(cls)) return;
        const alt = norm(n.getAttribute('alt') || '');
        if (alt && (alt.indexOf('\\') >= 0 || /[\^_]\{?\d/.test(alt))) { out += '$' + alt + '$'; return; }
        const src = n.currentSrc || n.src || n.getAttribute('data-src') || '';
        if (o.images && src && /^https?:/i.test(src)) out += '![图](' + src + ')';
        return;
      }
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        const t = n.value || '';
        if (t) out += t;
        return;
      }
      const block = /^(DIV|P|LI|UL|OL|TR|TABLE|TBODY|THEAD|H[1-6]|SECTION|ARTICLE|BLOCKQUOTE|PRE)$/.test(tag);
      if (block) out += '\n';
      for (let i = 0; i < n.childNodes.length; i++) walk(n.childNodes[i]);
      if (block) out += '\n';
    };
    walk(el);
    return out.replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function kindOf(name, url) {
    const s = (name || '') + ' ' + (url || '');
    return /\.(mp4|m4v|webm|mov|avi|mkv)(\?|#|$)/i.test(s) ? 'video' : 'audio';
  }

  /* ---------------- 容器收集 ---------------- */

  function containers() {
    for (const sel of Q_SEL) {
      const list = Array.from(document.querySelectorAll(sel));
      // 去掉嵌套的：如果祖先也是同类容器，只留最外层
      const outer = list.filter((el) => !list.some((o) => o !== el && o.contains(el)));
      if (outer.length >= 1) return outer;
    }
    return guessContainers();
  }

  /* 兜底：所有已知选择器都没命中时，按「重复的兄弟块」猜。
   * 超星改版很勤，class 名字会变，但「一题一块、兄弟排列」这个形态很少变。
   * 判据（全部满足才认）：
   *   1. 同一父节点下，同 tag+class 的兄弟 ≥ 2 个
   *   2. 每块至少有两个 li，或者文本里至少出现两行 A./B. 选项
   *   3. 取满足条件里块数最多的那一组（并列取文本更长的）
   */
  function guessContainers() {
    const groups = new Map();
    document.querySelectorAll('[class*="question"], [class*="Question"], [class*="timu"], [class*="TiMu"]')
      .forEach((el) => {
        const p = el.parentElement;
        if (!p) return;
        const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).sort().join('.') : '';
        const sig = el.tagName + '|' + cls + '|' + (p.id || p.tagName);
        if (!groups.has(sig)) groups.set(sig, []);
        groups.get(sig).push(el);
      });

    let best = [];
    let bestLen = 0;
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const ok = list.every((el) => {
        if (el.querySelectorAll('li').length >= 2) return true;
        const t = el.innerText || '';
        return (t.match(/^[A-H]\s*[.、．]/gm) || []).length >= 2;
      });
      if (!ok) continue;
      const len = list.reduce((a, el) => a + (el.innerText || '').length, 0);
      if (list.length > best.length || (list.length === best.length && len > bestLen)) {
        best = list;
        bestLen = len;
      }
    }
    // 去掉互相嵌套的
    return best.filter((el) => !best.some((o) => o !== el && o.contains(el)));
  }

  /* ---------------- 单个题目 ---------------- */

  function parseQuestion(el, no) {
    const raw = richText(el).replace(/\r/g, '');
    const lines = raw.split('\n').map(norm).filter(Boolean);

    let type = '';
    const options = [];
    const stemLines = [];
    let mine = '';
    let correct = '';
    let score = '';
    let analysis = '';
    let inOptions = false;

    for (let i = 0; i < lines.length; i++) {
      const L = lines[i];

      if (!type) {
        const tm = L.match(TYPE_RE);
        if (tm) type = tm[1].split(/[,，]/)[0].replace(/^[（(【\[]\s*|\s*[)）】\]]$/g, '').trim();
      }

      if (SKIP_LINE.test(L)) continue;

      if (MINE_RE.test(L)) { mine = L.match(MINE_RE)[1].trim(); continue; }
      if (CORRECT_RE.test(L)) { correct = L.match(CORRECT_RE)[1].trim(); continue; }
      if (/^我?的?答案\s*[:：]/.test(L) || /^正确答案\s*[:：]/.test(L)) {
        const mm = L.match(MARK_RE);
        if (mm && !correct) correct = mm[1].trim();
        continue;
      }
      if (SCORE_RE.test(L)) { if (!score) score = L.match(SCORE_RE)[1]; continue; }
      // 考试详情页的分值只有「2.0分」这一行
      const psc = L.match(/^(\d+(?:\.\d+)?)\s*分$/);
      if (psc) { if (!score) score = psc[1]; continue; }
      // 「2积分」（随堂练习的 score-txt）
      const jf = L.match(/^(\d+(?:\.\d+)?)\s*积分$/);
      if (jf) { if (!score) score = jf[1]; continue; }
      if (/^得分\s*[:：]/.test(L) || /^本题得分/.test(L)) { continue; }

      if (/^(答案解析|解析)\s*[:：]/.test(L)) {
        const inline = L.replace(/^(答案解析|解析)\s*[:：]\s*/, '');
        const rest = lines.slice(i + 1).join('\n');
        // 解析之后还有「2积分」这类尾巴，先把积分捞出来再截断
        if (!score) {
          const jm = rest.match(/(?:^|\n)\s*(\d+(?:\.\d+)?)\s*积分\s*$/);
          if (jm) score = jm[1];
        }
        // 解析尾巴上常挂着「2积分」「AI讲解」这类噪声，去掉
        analysis = norm(inline + (rest ? '\n' + rest : ''))
          .replace(/\n?\s*\d+(?:\.\d+)?\s*积分\s*$/g, '')
          .replace(/\n?\s*AI讲解\s*$/g, '')
          .trim();
        // 知识点另起一行（超星页面里是「知识点：」+ 下一行的标签）
        analysis = analysis.replace(/\s*知识点\s*[:：]\s*/g, '\n知识点：')
          .replace(/\n{2,}/g, '\n').replace(/^\n+|\n+$/g, '').trim();
        break; // 解析之后的内容归解析
      }

      const om = L.match(OPT_LINE) || L.match(OPT_LINE2);
      if (om && om[2] && om[2].length > 0) {
        const txt = norm(om[2]);
        inOptions = true;
        options.push({ key: om[1], text: txt || '' });
        continue;
      }

      // 键名独占一行：吃下一行当正文；下一行还是键名 / 答案 → 纯图选项，正文留给 DOM 结构化读
      const bk = L.match(BARE_KEY);
      if (bk) {
        inOptions = true;
        const next = lines[i + 1];
        const isCtl = next && (BARE_KEY.test(next) || MINE_RE.test(next) || CORRECT_RE.test(next) ||
          /^(答案解析|解析)\s*[:：]/.test(next) || SKIP_LINE.test(next));
        if (next && !isCtl) {
          options.push({ key: bk[1], text: norm(next) });
          i++;
          continue;
        }
        options.push({ key: bk[1], text: '' });
        continue;
      }

      // 题号行：`1.` / `1、` / `(2)` 单独一行，丢掉
      if (/^[(（]?\d{1,3}[)）.．、]?$/.test(L)) continue;

      // 题干开头的 `1.(单选题)` 去掉标记后留文字；进入选项区后不再往题干里塞
      if (!inOptions && !options.length) {
        const cleaned = L.replace(/^[(（]?\d{1,3}[)）.．、]?\s*/, '')
          .replace(/[（(【\[]\s*[^（()）【】\[\]\n]{0,12}题[^（()）【】\[\]\n]{0,8}\s*[)）】\]]/g, '')
          .trim();
        if (cleaned) stemLines.push(cleaned);
      }
    }

    let stem = norm(stemLines.join(' '));
    // 超星把题干单独放在 <h3 class="mark_name"><span class="qtContent"> 里，
    // 那里没有选项和「:;」这类批阅标记 —— 有就直接用它，别拿整块的文本
    const qt = el.querySelector('.qtContent');
    if (qt) {
      const s2 = norm(richText(qt)).replace(/\s+/g, ' ').trim();
      if (s2 && s2.length >= 2) stem = s2;
    }
    // 去掉题干尾部的「(20.0分)」这种分值
    stem = stem.replace(/[（(]\s*[\d.]+\s*分\s*[)）]\s*$/g, '').trim();

    // LaTeX 源：超星的公式有时同时留了公式源码（MathML annotation / .tex / data-latex）
    const latex = [];
    const pushTex = (s) => {
      const v = String(s || '').replace(/^\s*\$+|\$+\s*$/g, '').trim();
      if (v && v.length < 400 && !latex.includes(v)) latex.push(v);
    };

    // 结构化读选项：<ul class="mark_letter"><li>A. <img ...></li>
    // 纯图 / 纯公式选项在 innerText 里只剩「A.」，靠行扫描读不到正文，必须走 DOM
    const structured = readOptionList(el, pushTex);
    if (structured) {
      options.length = 0;
      structured.forEach((x) => options.push(x));
    }
    const optImgUrls = new Set();
    options.forEach((o) => {
      (o.images || []).forEach((im) => optImgUrls.add(im.url));
    });

    // 媒体
    const media = [];
    el.querySelectorAll('iframe[filename], iframe[data]').forEach((f) => {
      const name = f.getAttribute('filename') || '';
      const objectid = f.getAttribute('data') || f.getAttribute('objectid') || '';
      if (name || objectid) media.push({ kind: kindOf(name), name, objectid, url: '' });
    });
    el.querySelectorAll('audio, video').forEach((m) => {
      const src = m.currentSrc || m.src || '';
      if (src && /^https?:/i.test(src)) {
        media.push({ kind: m.tagName === 'VIDEO' ? 'video' : 'audio', name: '', objectid: '', url: src });
      }
    });
    el.querySelectorAll('annotation[encoding*="tex"], annotation[encoding*="TeX"]').forEach((a) => pushTex(a.textContent));
    el.querySelectorAll('.tex, [data-latex]').forEach((a) => pushTex(a.getAttribute('data-latex') || a.textContent));
    el.querySelectorAll('img[alt]').forEach((im) => {
      const alt = im.getAttribute('alt') || '';
      const looksTex = alt.indexOf('\\(') >= 0 || alt.indexOf('\\[') >= 0 || alt.indexOf('\\begin{') >= 0 || /[\^_]\{?\d/.test(alt);
      if (looksTex) pushTex(alt);
    });
    // 数学作业的公式直接写在 <img class="ans-latex-moudle" data="%22%5Cint...%22">
    // data 是 URL 编码、外面还包一层引号，解出来才是 LaTeX 源码
    el.querySelectorAll('img.ans-latex-moudle').forEach((im) => {
      let v = im.getAttribute('data') || '';
      try { v = decodeURIComponent(v); } catch (e) { v = ''; }
      v = v.replace(/^"+|"+$/g, '').replace(/\\\\/g, '\\').trim();
      if (v) pushTex(v);
    });

    // 题内图片（题图 / 表格截图）；跳过对错图标与 1px 占位
    const images = [];
    el.querySelectorAll('img').forEach((im) => {
      const it = imageOf(im);
      if (!it) return;
      // 结构化选项里的图已经挂到选项上，不再重复当题图
      if (optImgUrls.has(it.url)) return;
      // 行扫描出的选项（没有 ul）：按最近的选项节点认领图片
      if (!structured && im.closest) {
        const owner = im.closest(OPT_OWNER_SEL);
        if (owner && owner !== el && el.contains(owner)) {
          const o = optionKeyOf(owner, 0);
          const hit = o.key ? options.find((x) => x.key === o.key) : null;
          if (hit) {
            if (!hit.images) hit.images = [];
            hit.images.push(it);
            return;
          }
        }
      }
      images.push(it);
    });

    if (!media.length) {
      // 兜底：文本里出现媒体文件名
      const mm = raw.match(/([\w\-.\u4e00-\u9fa5]+\.(?:mp3|m4a|wav|mp4|webm|mov))/gi);
      if (mm) Array.from(new Set(mm)).forEach((n) => media.push({ kind: kindOf(n), name: n, objectid: '', url: '' }));
    }

    // 考试详情页用图标表达对错，没有「正确答案」这几个字
    // 注意顺序：半对可能同时带「对」的图标，所以先判半对
    let judge = '';
    if (el.querySelector('.marking_ban, .marking_half, .marking_bandui')) judge = 'half';
    else if (el.querySelector('.marking_dui')) judge = 'right';
    else if (el.querySelector('.marking_cuo')) judge = 'wrong';

    // 「(单选题, 2.0 分)」里还有分值
    let points = '';
    const sh = el.querySelector('.colorShallow');
    if (sh) {
      const tm = norm(sh.innerText).match(/(\d+(?:\.\d+)?)\s*分/);
      if (tm) points = tm[1];
    }
    if (!score && points) score = points;

    // 打了满分对勾（不是半对、不是错）却没给「正确答案」时，我的答案就是正确答案
    let correctAssumed = false;
    if (!correct && judge === 'right' && mine) {
      correct = mine;
      correctAssumed = true;
    }

    /* 填空 / 简答的答案只可能活在输入框里：input.value、textarea.value 不进 innerText，
       已批阅的页面常常是「只读的输入框」或 contenteditable 富文本框。 */
    const blanks = [];
    el.querySelectorAll('input, textarea, [contenteditable="true"], [contenteditable=""]').forEach((n) => {
      const tag = n.tagName;
      if (tag === 'INPUT') {
        const t = String(n.type || 'text').toLowerCase();
        if (['checkbox', 'radio', 'hidden', 'button', 'submit', 'reset', 'file', 'range', 'color', 'image'].indexOf(t) >= 0) return;
      }
      let v = '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') v = n.value;
      else v = n.innerText || n.textContent || '';
      v = norm(String(v == null ? '' : v)).replace(/\s+/g, ' ').trim();
      if (!v) return;
      // 空框的占位提示不算答案
      if (/^(请输入|请填写|填写答案|请作答|在此输入|点击输入|输入答案)/.test(v)) return;
      if (v.length > 4000) v = v.slice(0, 4000);
      if (blanks.indexOf(v) < 0) blanks.push(v);
    });
    if (blanks.length) {
      // 页面文字里已经读到的答案不要重复记一遍
      const extra = blanks.filter((v) => String(mine || '').indexOf(v) < 0 && String(correct || '').indexOf(v) < 0);
      if (extra.length) mine = mine ? mine + '；' + extra.join('；') : extra.join('；');
    }

    /* 文字兜底：批阅页有时不给 class，只在正文里写「正确答案：B」「我的答案：B」；
       填空还常写成「我的答案：甲；乙」或每空一段。这一层只在前面的结构化读法失手时才动手。 */
    const whole = norm(richText(el)).replace(/\s+/g, ' ');
    if (!correct) {
      const mc = whole.match(/(?:正确答案|参考答案)\s*[:：]\s*([^\n]{1,400}?)(?=\s*(?:我的答案|本题得分|答案解析|解析|$))/);
      if (mc && mc[1].trim()) correct = mc[1].replace(/[；;]\s*$/, '').trim();
    }
    if (!mine) {
      const mm = whole.match(/我的答案\s*[:：]\s*([^\n]{1,400}?)(?=\s*(?:正确答案|本题得分|答案解析|解析|评分|$))/);
      if (mm && mm[1].trim()) mine = mm[1].replace(/[；;]\s*$/, '').trim();
    }

    /* 填空：把「甲；乙；丙」或「甲、乙、丙」拆成逐空，docx 那边按空渲染 */
    if (/填空/.test(type || '') && !blanks.length) {
      const src = String(correct || mine || '').trim();
      if (src) {
        const parts = src.split(/[；;]|\s*[、]\s*(?=[^、]{1,40}$)|\s{2,}/).map((s) => s.trim()).filter(Boolean);
        if (parts.length > 1) parts.forEach((v) => blanks.push(v));
      }
    }
    /* 只有一个空时也记下来，方便 docx 写「第1空 …」 */
    if (/填空/.test(type || '') && !blanks.length) {
      const one = String(correct || mine || '').trim();
      if (one) blanks.push(one);
    }

    // 同一个选项里重复出现同一张图时只留一张
    options.forEach((o) => { if (o.images && o.images.length) o.images = dedupeImages(o.images); });

    return {
      no, type, stem, options, mine, correct, score, analysis, judge, correctAssumed, blanks,
      media: dedupeMedia(media),
      images: dedupeImages(images),
      latex: latex.slice(0, 12)
    };
  }

  function dedupeImages(list) {
    const seen = new Set();
    return list.filter((im) => {
      const k = im.url;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  function dedupeMedia(list) {
    const seen = new Set();
    return list.filter((m) => {
      const k = (m.objectid || '') + '|' + (m.url || '') + '|' + (m.name || '');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  /* ---------------- 页面标题 / 元信息 ---------------- */

  function pageTitle() {
    const cands = ['.mark_title', '.examTitle', '.subjectTitle', 'h1', '.workTitle', '.title'];
    for (const sel of cands) {
      const el = document.querySelector(sel);
      const t = el && norm(el.innerText);
      if (t && t.length <= 60) return t;
    }
    // 退到 document.title，去掉站点后缀
    return norm(document.title).split(/[-—|]/)[0].trim() || '题目导出';
  }

  function pageMeta() {
    const text = norm(document.body.innerText);
    const out = [];
    const grab = (re, label) => {
      const m = text.match(re);
      if (m) out.push(label + '：' + m[1].trim());
    };
    grab(/题\s*量\s*[:：]\s*(\d+)/, '题量');
    grab(/满\s*分\s*[:：]\s*([\d.]+)/, '满分');
    grab(/得分\s*[:：]\s*([\d.]+)/, '得分');
    grab(/作答时间\s*[:：]\s*([^\n]{6,40})/, '作答时间');
    grab(/考试时间\s*[:：]\s*([^\n]{6,40})/, '考试时间');
    out.push('导出时间：' + new Date().toLocaleString('zh-CN'));
    out.push('来源：' + location.href.split('?')[0]);
    return out;
  }

  /* ---------------- 分节 ---------------- */

  const TYPE_ORDER = ['单选题', '多选题', '判断题', '填空题', '简答题', '名词解释', '论述题', '计算题', '听力题', '阅读理解'];

  function sectionize(questions) {
    const groups = new Map();
    questions.forEach((q) => {
      let t = q.type || '其他';
      // 「听力题, 16.0 分」这种带分数的，只留题型
      t = t.split(/[,，]/)[0].trim() || '其他';
      if (!groups.has(t)) groups.set(t, []);
      groups.get(t).push(q);
    });

    const CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
    const keys = Array.from(groups.keys()).sort((a, b) => {
      const ia = TYPE_ORDER.indexOf(a);
      const ib = TYPE_ORDER.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });

    return keys.map((k, i) => ({
      title: (CN[i] || i + 1) + '、' + k + '（共 ' + groups.get(k).length + ' 题）',
      questions: groups.get(k)
    }));
  }

  /** 考试详情页有自己的分节标题（h2.type_tit），用它比按题型重排更贴原卷 */
  function sectionizeByHeads(pairs) {
    const heads = Array.from(document.querySelectorAll('h2.type_tit'));
    if (!heads.length) return null;
    const CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
    const groups = [];
    pairs.forEach(({ q, el }) => {
      let hit = null;
      heads.forEach((h) => {
        if (h === el || h.contains(el)) return;
        if (h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) hit = h;
      });
      let g = groups[groups.length - 1];
      if (!g || g._h !== hit) { g = { title: '', questions: [], _h: hit }; groups.push(g); }
      g.questions.push(q);
    });
    groups.forEach((g, i) => {
      const raw = g._h ? norm(g._h.innerText).replace(/\s+/g, ' ').trim() : '';
      const bare = raw.replace(/^[一二三四五六七八九十]+\s*[.、．]\s*/, '');
      delete g._h;
      g.title = bare
        ? (CN[i] || String(i + 1)) + '、' + bare
        : (CN[i] || String(i + 1)) + '、' + ((g.questions[0] && g.questions[0].type) || '题目') +
          '（共 ' + g.questions.length + ' 题）';
    });
    return groups.length ? groups : null;
  }

  /* ---------------- 对外 ---------------- */

  function parse() {
    const els = containers();
    const raw = els.map((el, i) => ({ q: parseQuestion(el, i + 1), el }));

    // 过滤误抓：既没题干也没选项的（多半是说明块）
    const kept = raw.filter((x) => x.q.stem || x.q.options.length);
    // 题型有时只出现在分节标题上（「一.简答题（共1题,100.0分）」），题干里没有
    inheritSectionTypes(kept);
    const valid = kept.map((x) => x.q);
    valid.forEach((q, i) => { q.no = i + 1; });

    return {
      title: pageTitle(),
      meta: pageMeta(),
      sections: sectionizeByHeads(kept) || sectionize(valid),
      questions: valid,
      total: valid.length
    };
  }

  /** 题型补全：找「一.简答题（共N题…）」这类分节标题，按文档顺序补给后面的题 */
  function inheritSectionTypes(pairs) {
    const HEAD = /^[一二三四五六七八九十]+\s*[.、．]\s*([^\s（(]{1,10}?题)\s*[（(]\s*共/;
    const heads = [];
    document.querySelectorAll('h1,h2,h3,h4,h5,div,span,p,strong,b').forEach((el) => {
      const t = (el.innerText || '').trim();
      if (!t || t.length > 40) return;
      const m = t.match(HEAD);
      if (!m) return;
      // 只留最内层那个（外层 div 的 innerText 也包含整段）
      if (el.querySelector('h1,h2,h3,h4,h5')) return;
      heads.push({ el, type: m[1].trim() });
    });
    if (!heads.length) return;

    pairs.forEach(({ q, el }) => {
      if (q.type) return;
      let best = null;
      heads.forEach((h) => {
        if (h.el === el || h.el.contains(el)) return;
        const pos = h.el.compareDocumentPosition(el);
        if (pos & Node.DOCUMENT_POSITION_FOLLOWING) best = h;
      });
      if (best) q.type = best.type;
    });
  }

  /** 供后台取字节用：把 objectid 收成一张表 */
  function mediaIndex(data) {
    const map = new Map();
    data.questions.forEach((q) => {
      q.media.forEach((m) => {
        if (!m.objectid) return;
        if (!map.has(m.objectid)) {
          map.set(m.objectid, { objectid: m.objectid, name: m.name || (m.objectid + '.mp3'), kind: m.kind });
        }
      });
    });
    return Array.from(map.values());
  }

  g.CXZ_EXTRACT = { parse, mediaIndex, containers, pageTitle, pageMeta };
})(window);
