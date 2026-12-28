/* 把解析结果整理成「文档块」，Word / HTML / Markdown 三种输出共用同一份。
 * 这样三种格式不会各写一套排版逻辑、也就不会出现「Word 里有答案、PDF 里没有」。
 */
(function (g) {
  'use strict';

  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  /* 颜色：正确答案绿、我的答案蓝 —— 与导出图片的约定一致 */
  const C_CORRECT = '137333';   // 绿
  const C_MINE = '1A73E8';      // 蓝
  const C_DIM = '666666';
  const C_TEXT = '444444';

  /** 判断题：选项正好是「对 / 错」时把 A/B 换成汉字 */
  function readable(q, ans) {
    const opts = q.options || [];
    if (opts.length === 2 && /^对$/.test(opts[0].text) && /^错$/.test(opts[1].text)) {
      return String(ans).replace(/[AB]/g, (c) => (c === 'A' ? '对' : '错'));
    }
    return String(ans);
  }

  /** 题型大类：单选题 / 多选题 / 不定项 → 选择题；其余按关键字归类 */
  function typeFamily(type) {
    const s = String(type || '');
    if (/^(单项|多项|不定项|单|多)?选/.test(s) || s.indexOf('单选题') >= 0 || s.indexOf('多选题') >= 0) return '选择题';
    if (s.indexOf('判断') >= 0) return '判断题';
    if (s.indexOf('填空') >= 0) return '填空题';
    if (s.indexOf('简答') >= 0) return '简答题';
    if (s.indexOf('论述') >= 0) return '论述题';
    if (s.indexOf('计算') >= 0) return '计算题';
    return s;
  }

  /** 选项短就并成两列，贴近纸质卷子的样子 */
  const TWO_COL_MAX = 14;
  /* 错题标记：用 CJK 通行的 ※，避免 ✗ 在部分字体里退化成 X */
  const MARK_WRONG = '※ ';
  function optionRows(options) {
    const anyImg = (options || []).some((x) => x.images && x.images.length);
    const list = (options || []).map((x) => {
      const hasImg = x.images && x.images.length;
      const text = String(x.text == null ? '' : x.text);
      // 纯图选项的正文是图，行文本只留「A.」占位；图由 optionList 交给各渲染器
      const tail = hasImg ? (text ? text + ' ' : '') + '[图]' : text;
      return (x.key ? x.key + '. ' : '') + tail;
    });
    if (!list.length) return { rows: [], twoCol: false };
    // 有图选项一律单列，免得把图挤进两列里
    if (anyImg) return { rows: list.map((s) => [s]), twoCol: false };
    const short = list.every((s) => s.length <= TWO_COL_MAX);
    if (!short || list.length < 2) return { rows: list.map((s) => [s]), twoCol: false };
    const rows = [];
    for (let i = 0; i < list.length; i += 2) {
      rows.push(i + 1 < list.length ? [list[i], list[i + 1]] : [list[i]]);
    }
    return { rows, twoCol: true };
  }

  /**
   * data: { title, meta:[string], sections:[{title, questions:[q]}], opts }
   * q: { no, type, stem, options:[{key,text}], mine, correct, analysis, score, judge, media:[] }
   * opts: { mine, correct, analysis, score, mark }
   */
  function buildBlocks(data) {
    const o = data.opts || {};
    const blocks = [];

    (data.sections || []).forEach((sec) => {
      const secTitle = sec.title || '';
      if (secTitle) blocks.push({ kind: 'section', text: secTitle });

      (sec.questions || []).forEach((q) => {
        // 分节标题里已经写了题型就不再重复：单选题/多选题/不定项都归到「选择题」这一大类
        const fam = typeFamily(q.type);
        const showType = q.type && secTitle.indexOf(q.type) < 0 &&
          !(fam && secTitle.indexOf(fam) >= 0);
        const mark = o.mark && q.judge === 'wrong' ? MARK_WRONG : '';
        const head = mark + (q.no != null ? q.no + '. ' : '') +
          (showType ? '（' + q.type + '）' : '');

        const { rows, twoCol } = optionRows(q.options);

        const answers = [];
        // 对勾推定出来的正确答案，如果「我的答案」也开着，就不重复印第二行
        const showCorrect = o.correct && q.correct && !(q.correctAssumed && o.mine);
        if (showCorrect) {
          answers.push({ text: '答案：' + readable(q, q.correct), bold: true, color: C_CORRECT });
        }
        if (o.mine && q.mine) {
          // 我的答案固定用蓝色；对错靠题号前的标记表达，不再用红字
          answers.push({ text: '我的答案：' + readable(q, q.mine), bold: true, color: C_MINE });
        }
        if (o.score && q.score) {
          answers.push({ text: '本题得分：' + q.score + ' 分', color: C_DIM });
        }
        if (fam === '填空题' && !q.mine && q.blanks && q.blanks.length) {
          answers.push({
            text: '填空：' + q.blanks.map((v, i) => '第' + (i + 1) + '空 ' + v).join('；'),
            color: C_MINE
          });
        }
        if (o.analysis && q.analysis) {
          // 解析可能是多行（第二行起常是「知识点：…」），每行一条，避免 Markdown 里挤成一行
          const lines = String(q.analysis).split('\n').map((s) => s.trim()).filter(Boolean);
          lines.forEach((ln, i) => {
            answers.push({
              text: (i === 0 ? '解析：' : '') + ln,
              color: C_TEXT
            });
          });
        }
        if (q.media && q.media.length) {
          answers.push({
            text: '媒体：' + q.media.map((m) => m.name || m.url || '(未解析)').join('、'),
            color: '888888'
          });
        }

        blocks.push({
          kind: 'question', head, stem: q.stem || '',
          latex: (o.latex === false) ? [] : (q.latex || []),
          rows, twoCol, answers,
          optionList: (q.options || []).map((x) => ({
            key: x.key || '', text: String(x.text == null ? '' : x.text),
            images: x.images || []
          })),
          images: q.images || []
        });
      });
    });

    if (!blocks.length) blocks.push({ kind: 'note', text: '（这个页面没解析出题目）' });
    return { title: data.title || '题目导出', meta: data.meta || [], blocks };
  }

  /* ---------------- 题库 JSON（给「刷题宝典」用） ----------------
   * 字段与 app/assets/bank-core.js 的 normalizeBank 完全对齐：
   *   { schema, name, subject, questions:[{type, stem, options, answer, blanks, analysis, score, latex}] }
   * type：single / multiple / judge / blank / short
   */

  function bankTypeOf(q) {
    const s = String((q && q.type) || '');
    if (/多选|不定项/.test(s)) return 'multiple';
    if (/判断/.test(s)) return 'judge';
    if (/填空/.test(s)) return 'blank';
    if (/简答|论述|名词解释|计算|问答/.test(s)) return 'short';
    if (/选/.test(s)) return 'single';
    if (q && q.options && q.options.length >= 2) return 'single';
    return 'blank';
  }

  const JUDGE_T = /^(对|正确|是|√|✓|T|TRUE|Y|YES|A|1)$/i;
  const JUDGE_F = /^(错|错误|否|×|✗|X|F|FALSE|N|NO|B|0)$/i;

  function judgeKey(s) {
    const t = String(s == null ? '' : s).trim();
    if (JUDGE_T.test(t)) return 'T';
    if (JUDGE_F.test(t)) return 'F';
    if (/^(对|正确)/.test(t)) return 'T';
    if (/^(错|错误)/.test(t)) return 'F';
    return '';
  }

  function lettersOf(s) {
    const hit = String(s == null ? '' : s).toUpperCase().match(/[A-H]/g);
    return hit ? Array.from(new Set(hit)) : [];
  }

  function splitCells(s) {
    return String(s == null ? '' : s)
      .split(/\s*[;；]\s*|\n+/).map((x) => x.trim()).filter(Boolean);
  }

  /** data: { title, subject, sections:[{title, questions}], opts } → 题库对象 */
  function toBankJson(data) {
    const opts = data.opts || {};
    const questions = [];
    (data.sections || []).forEach((sec) => {
      (sec.questions || []).forEach((q) => {
        const type = bankTypeOf(q);
        const qImgs = q.images || [];
        const stemText = String(q.stem || '').trim() || (qImgs.length ? '（图）' : '');
        const item = {
          type,
          stem: stemText,
          analysis: opts.analysis === false ? '' : String(q.analysis || '').trim()
        };
        if (opts.latex !== false && q.latex && q.latex.length) item.latex = q.latex.slice(0, 12);
        if (q.score && Number(q.score) > 0) item.score = Number(q.score);
        if (!item.stem) return;
        if (qImgs.length && typeof item.stem === 'string' && item.stem === '（图）') {
          item.images = qImgs.map((x) => x.url).filter(Boolean);
        }

        if (type === 'single' || type === 'multiple') {
          item.options = (q.options || []).map((o) => {
            const t = String(o.text || '').trim();
            const item2 = { key: o.key, text: t || ((o.images && o.images.length) ? '（图）' : '') };
            if (o.images && o.images.length) item2.images = o.images.map((x) => x.url).filter(Boolean);
            return item2;
          });
          const ans = lettersOf(q.correct || (q.correctAssumed ? q.mine : ''));
          item.answer = ans.join('');
          if (type === 'multiple') item.partial = '1/4';
          if (!item.options.length) return;
        } else if (type === 'judge') {
          item.answer = judgeKey(q.correct || (q.correctAssumed ? q.mine : ''));
        } else if (type === 'blank') {
          const cells = splitCells(q.correct || q.mine || (q.blanks || []).join('；'));
          const groups = cells.length ? cells : (q.blanks || []);
          item.blanks = groups.map((v) => [String(v).trim()]).filter((g) => g[0]);
          item.answer = item.blanks.map((g) => g[0]);
          if (!item.blanks.length) return;
        } else {
          item.answer = splitCells(q.correct || q.mine || '');
        }
        if (sec && sec.title) item.tags = [String(sec.title).split(' · ').pop()];
        questions.push(item);
      });
    });

    return {
      schema: 'tiku.bank/1',
      name: String(data.title || '超星导出题库').trim() || '超星导出题库',
      subject: String(data.subject || '').trim(),
      questions
    };
  }

  /* ---------------- 多份材料拼接 ---------------- */

  /**
   * items: [{ title, href, sections:[{title, questions}] }, ...]
   * 规则：题号全局连续；多份材料时分节标题带上来源；总标题取第一份 + 「等N项」
   */
  function mergeDocs(items) {
    const list = (items || []).filter((x) => x && x.sections && x.sections.length);
    if (!list.length) return { title: '题目导出', meta: [], sections: [], total: 0 };

    const sections = [];
    let n = 0;
    const multi = list.length > 1;

    list.forEach((it) => {
      (it.sections || []).forEach((sec) => {
        const qs = (sec.questions || []).map((q) => Object.assign({}, q, { no: ++n }));
        if (!qs.length) return;
        const title = multi
          ? String(it.title || '未命名').trim() + ' · ' + String(sec.title || '题目').trim()
          : (sec.title || '');
        sections.push({ title, questions: qs });
      });
    });

    const first = String(list[0].title || '题目导出').trim();
    const title = multi ? first + '等' + list.length + '项' : first;

    return {
      title,
      meta: multi ? ['共 ' + list.length + ' 份材料 / ' + n + ' 题'] : (list[0].meta || []),
      sections,
      total: n
    };
  }

  /* ---------------- Markdown ---------------- */

  function toMarkdown(model) {
    const out = [];
    out.push('# ' + (model.title || '题目导出'));
    if (model.meta && model.meta.length) out.push('> ' + model.meta.join('  \n> '));
    out.push('');

    model.blocks.forEach((b) => {
      if (b.kind === 'section') { out.push('## ' + b.text, ''); return; }
      if (b.kind === 'note') { out.push('*' + b.text + '*', ''); return; }

      out.push('**' + b.head + '**  ' + (b.stem || ''));
      // 题图（含「题干就是一张图」）：Markdown 里也把图放出来
      const stemImgs = (b.images || []).map((im) => '![](' + im.url + ')');
      if (stemImgs.length) out.push(stemImgs.join(' '));
      if (b.latex && b.latex.length) out.push('LaTeX：' + b.latex.map((x) => '$' + x + '$').join('  '));
      const optList = b.optionList || [];
      if (optList.some((o) => o.images && o.images.length)) {
        optList.forEach((o) => {
          const imgs = (o.images || []).map((im) => '![](' + im.url + ')').join(' ');
          const head = ((o.key ? o.key + '. ' : '') + (o.text || '')).trim();
          out.push('- ' + (head + (imgs ? (head ? ' ' : '') + imgs : '')).trim());
        });
      } else {
        (b.rows || []).forEach((r) => out.push('- ' + r.join('    ')));
      }
      (b.answers || []).forEach((a) => {
        const lines = String(a.text == null ? '' : a.text).split('\n').map((s) => s.trim()).filter(Boolean);
        if (!lines.length) return;
        out.push('- **' + lines[0] + '**');
        for (let i = 1; i < lines.length; i++) out.push('  ' + lines[i]);
      });
      out.push('');
    });

    return out.join('\n');
  }

  /* ---------------- 可打印 HTML（另存为 PDF 用） ---------------- */

  function toHtml(model) {
    const body = [];

    model.blocks.forEach((b) => {
      if (b.kind === 'section') { body.push('<h2>' + esc(b.text) + '</h2>'); return; }
      if (b.kind === 'note') { body.push('<p class="note">' + esc(b.text) + '</p>'); return; }

      const cls = b.twoCol ? 'opt two' : 'opt';
      const opts = (b.rows || []).map((r) => {
        const cells = r.map((c) => '<span>' + esc(c) + '</span>').join('');
        return '<div class="row">' + cells + '</div>';
      }).join('');
      // 选项里的图片原样显示（图在选项行内，不写成「（图）」占位）
      const optFigs = (b.optionList || []).some((o) => o.images && o.images.length)
        ? '<div class="' + cls + '">' + (b.optionList || []).map((o) => {
          const im = (o.images || []).map((x) => '<img class="optfig" src="' + esc(x.url) + '" alt="">').join('');
          const head = esc((o.key ? o.key + '. ' : '') + (o.text || ''));
          return '<div class="row"><span>' + head + '</span>' + im + '</div>';
        }).join('') + '</div>'
        : '';

      const ans = (b.answers || []).map((a) => {
        const color = a.color ? ' style="color:#' + a.color + '"' : '';
        const w = a.bold ? '600' : '400';
        return '<p class="a" style="font-weight:' + w + ';' + (a.color ? 'color:#' + a.color : '') + '">' +
          esc(a.text) + '</p>';
      }).join('');

      const figs = (b.images || []).map((im) =>
        '<img class="fig" src="' + esc(im.url) + '" alt="">').join('');

      body.push(
        '<div class="q"><p class="h">' + esc(b.head) + ' ' + esc(b.stem) + '</p>' +
        ((b.latex && b.latex.length)
          ? '<p class="tex">LaTeX：' + b.latex.map((x) => '$' + esc(x) + '$').join('　') + '</p>'
          : '') + figs +
        (optFigs || (opts ? '<div class="' + cls + '">' + opts + '</div>' : '')) + ans + '</div>'
      );
    });

    const meta = model.meta && model.meta.length
      ? '<p class="meta">' + model.meta.map(esc).join(' · ') + '</p>' : '';

    return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
      '<title>' + esc(model.title) + '</title><style>' +
      'body{font:14px/1.75 "Microsoft YaHei","PingFang SC",serif;max-width:820px;margin:28px auto;padding:0 20px;color:#1f2328}' +
      'h1{font-size:22px;margin:0 0 6px;text-align:center}.meta{color:#6b7280;font-size:12px;margin:0 0 18px;text-align:center}' +
      'h2{font-size:16px;margin:26px 0 10px;padding-bottom:4px;border-bottom:1px solid #e5e7eb}' +
      '.q{margin:0 0 18px;page-break-inside:avoid}.h{font-weight:700;margin:0 0 6px}' +
      '.opt{margin:4px 0 4px 22px}.opt .row{display:flex;gap:18px}' +
      '.opt .row>span{flex:1;min-width:0}' +
      '.opt:not(.two) .row>span{flex:0 0 100%}' +
      '.optfig{max-width:100%;vertical-align:middle;margin-left:8px}' +
      '.a{margin:2px 0 2px 6px;font-size:13px}.note{color:#888}' +
      '@media print{body{margin:0}}' +
      '</style></head><body><h1>' + esc(model.title) + '</h1>' + meta +
      body.join('') + '</body></html>';
  }

  g.CXZ_MODEL = { buildBlocks, mergeDocs, toMarkdown, toHtml, toBankJson, optionRows };
})(typeof self !== 'undefined' ? self : window);
