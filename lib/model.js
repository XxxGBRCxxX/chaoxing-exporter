/* 把解析结果整理成「文档块」，Word / HTML / Markdown 三种输出共用同一份。
 * 这样三种格式不会各写一套排版逻辑、也就不会出现「Word 里有答案、PDF 里没有」。
 */
(function (g) {
  'use strict';

  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  /**
   * data: { title, meta:[string], sections:[{title, questions:[q]}], opts }
   * q: { no, type, stem, options:[{key,text}], mine, correct, analysis, score, media:[] }
   * opts: { mine, correct, analysis, score }
   */
  function buildBlocks(data) {
    const o = data.opts || {};
    const blocks = [];

    (data.sections || []).forEach((sec) => {
      if (sec.title) blocks.push({ kind: 'section', text: sec.title });

      (sec.questions || []).forEach((q) => {
        const head = (q.no != null ? q.no + '. ' : '') +
          (q.type ? '（' + q.type + '）' : '');

        const opts = (q.options || []).map((x) => (x.key ? x.key + '. ' : '') + x.text);

        const answers = [];
        if (o.mine && q.mine) {
          answers.push({ text: '我的答案：' + q.mine, bold: true, color: q.correct ? (q.mine === q.correct ? '137333' : 'C5221F') : '1A73E8' });
        }
        if (o.correct && q.correct) {
          answers.push({ text: '正确答案：' + q.correct, bold: true, color: '137333' });
        }
        if (o.score && q.score) {
          answers.push({ text: '得分：' + q.score, color: '666666' });
        }
        if (o.analysis && q.analysis) {
          answers.push({ text: '解析：' + q.analysis, color: '444444' });
        }
        if (q.media && q.media.length) {
          answers.push({
            text: '媒体：' + q.media.map((m) => m.name || m.url || '(未解析)').join('、'),
            color: '888888'
          });
        }

        blocks.push({ kind: 'question', head, stem: q.stem || '', options: opts, answers });
      });
    });

    if (!blocks.length) blocks.push({ kind: 'note', text: '（这个页面没解析出题目）' });
    return { title: data.title || '题目导出', meta: data.meta || [], blocks };
  }

  /* ---------------- Markdown ---------------- */

  function toMarkdown(model) {
    const out = [];
    out.push('# ' + (model.title || '题目导出'));
    if (model.meta.length) out.push('> ' + model.meta.join('  \n> '));
    out.push('');

    model.blocks.forEach((b) => {
      if (b.kind === 'section') { out.push('## ' + b.text, ''); return; }
      if (b.kind === 'note') { out.push('*' + b.text + '*', ''); return; }

      out.push('**' + b.head + '**  ' + (b.stem || ''));
      (b.options || []).forEach((o) => out.push('- ' + o));
      (b.answers || []).forEach((a) => out.push('- **' + a.text + '**'));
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

      const opts = (b.options || []).map((o) => '<li>' + esc(o) + '</li>').join('');
      const ans = (b.answers || []).map((a) => {
        const color = a.color ? ' style="color:#' + a.color + '"' : '';
        const strong = a.bold ? '<b>' : '';
        const un = a.bold ? '</b>' : '';
        return '<p class="a"' + color + '>' + strong + esc(a.text) + un + '</p>';
      }).join('');

      body.push(
        '<div class="q"><p class="h">' + esc(b.head) + ' ' + esc(b.stem) + '</p>' +
        (opts ? '<ol class="opt">' + opts + '</ol>' : '') + ans + '</div>'
      );
    });

    const meta = model.meta && model.meta.length
      ? '<p class="meta">' + model.meta.map(esc).join(' · ') + '</p>' : '';

    return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
      '<title>' + esc(model.title) + '</title><style>' +
      'body{font:14px/1.75 "Microsoft YaHei","PingFang SC",serif;max-width:820px;margin:28px auto;padding:0 20px;color:#1f2328}' +
      'h1{font-size:22px;margin:0 0 6px}.meta{color:#6b7280;font-size:12px;margin:0 0 18px}' +
      'h2{font-size:16px;margin:26px 0 10px;padding-bottom:4px;border-bottom:1px solid #e5e7eb}' +
      '.q{margin:0 0 18px;page-break-inside:avoid}.h{font-weight:700;margin:0 0 6px}' +
      '.opt{margin:4px 0 4px 22px;padding:0}.opt li{margin:2px 0}' +
      '.a{margin:2px 0 2px 6px;font-size:13px}.note{color:#888}' +
      '@media print{body{margin:0}}' +
      '</style></head><body><h1>' + esc(model.title) + '</h1>' + meta +
      body.join('') + '</body></html>';
  }

  g.CXZ_MODEL = { buildBlocks, toMarkdown, toHtml };
})(typeof self !== 'undefined' ? self : window);
