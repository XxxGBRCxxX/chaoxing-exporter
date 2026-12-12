/* 题目索引页：把导出的题按「材料 → 分节 → 题号」排成一页，点一下展开原题与答案
 *
 * 为什么单独一页：
 *   Word 里翻 80 页找第 37 题很累；索引页是给人「先扫一眼、再决定看哪题」的。
 *   它不替代 docx，只是压缩包里多一个入口。
 *
 * 只吃已生成的 model（buildBlocks 的产物），不重新解析页面 —— 索引与正文永远同一份数据。
 */
(function (g) {
  'use strict';

  const esc = (s) => String(s == null ? '' : s)
    .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* 题干压成一行摘要：去换行、去多余空格，超长截断 */
  function clip(s, n) {
    const t = String(s || '').replace(/\s+/g, ' ').trim();
    return t.length > n ? t.slice(0, n) + '…' : t;
  }

  /* 从 block 里拼出「题型 / 题号 / 题干 / 选项 / 答案」 */
  function rowOf(b) {
    const head = Array.isArray(b.head) ? b.head : [];
    const text = head.map((h) => (typeof h === 'string' ? h : h && h.text ? h.text : '')).join(' ');
    const m = text.match(/^\s*(\d+)\s*[.．、]/);
    const no = m ? m[1] : '';
    /* 题型只认这几种词：head 里的括号多数是【2 分】这种分数，不是题型 —— 拿它当题型会印出
     * 「题型：2 分」。认不出就留空，页面显示「题目」，不猜。 */
    const TYPE_WORDS = ['单选题', '多选题', '判断题', '填空题', '简答题', '名词解释', '论述题', '计算题', '匹配题', '听力题', '完形填空'];
    const type = TYPE_WORDS.find((w) => text.indexOf(w) >= 0) || '';
    return {
      no,
      type,
      stem: b.stem || '',
      rows: (b.rows || []).map((r) => (Array.isArray(r) ? r.map((c) => (c && (c.text || c)) || '').join(' ') : String(r))),
      answers: (b.answers || []).map((a) => a && a.text ? a.text : String(a || '')).filter(Boolean)
    };
  }

  /**
   * groups: [{ name, model }]
   * 回完整 HTML 字符串（UTF-8）
   */
  function build(groupOrList) {
    const groups = Array.isArray(groupOrList) ? groupOrList : [groupOrList];
    const title = (groups[0] && groups[0].model && groups[0].model.title) || '题目索引';
    let total = 0;
    const body = [];

    groups.forEach((grp, gi) => {
      const model = grp.model || {};
      const blocks = model.blocks || [];
      const qs = blocks.filter((b) => b.kind === 'question');
      total += qs.length;
      body.push('<section class="grp">');
      body.push('<h2>' + esc(grp.name || model.title || ('材料 ' + (gi + 1))) + '<span class="n">' + qs.length + ' 题</span></h2>');

      let secTitle = '';
      let qi = 0;
      blocks.forEach((b) => {
        if (b.kind === 'section') {
          secTitle = b.text || '';
          body.push('<h3>' + esc(secTitle) + '</h3>');
          return;
        }
        if (b.kind !== 'question') return;
        qi++;
        const r = rowOf(b);
        const id = 'g' + gi + '-q' + qi;
        body.push('<details id="' + id + '">');
        body.push('<summary><span class="no">' + esc(r.no || qi) + '</span>' +
          '<span class="ty">' + esc(r.type || '题目') + '</span>' +
          '<span class="st">' + esc(clip(r.stem, 60)) + '</span></summary>');
        body.push('<div class="qbody">');
        body.push('<p class="stem">' + esc(r.stem) + '</p>');
        if (r.rows.length) {
          body.push('<ol class="opts">' + r.rows.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ol>');
        }
        if (r.answers.length) {
          body.push('<div class="ans">' + r.answers.map((a) => '<p>' + esc(a) + '</p>').join('') + '</div>');
        }
        body.push('</div></details>');
      });

      body.push('</section>');
    });

    return '<!doctype html>\n<html lang="zh-CN"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<title>' + esc(title) + ' · 题目索引</title>\n<style>' +
      ':root{color-scheme:light dark}' +
      'body{font:15px/1.65 -apple-system,"Segoe UI","Microsoft YaHei",system-ui,sans-serif;' +
      'max-width:900px;margin:0 auto;padding:24px 18px 60px;background:#f6f8fa;color:#1f2328}' +
      'h1{font-size:20px;margin:0 0 4px}.sub{color:#6e7781;font-size:13px;margin-bottom:18px}' +
      '.grp{background:#fff;border:1px solid #e6eaee;border-radius:12px;padding:14px 16px;margin:0 0 14px}' +
      'h2{font-size:15px;margin:2px 0 10px;display:flex;gap:8px;align-items:baseline}' +
      'h2 .n{font-size:11.5px;font-weight:500;color:#0f766e;background:#e0f2f1;border-radius:99px;padding:1px 8px}' +
      'h3{font-size:12px;color:#8c959f;font-weight:600;margin:12px 0 6px}' +
      'details{border-top:1px solid #f0f3f6;padding:2px 0}' +
      'summary{cursor:pointer;display:flex;gap:9px;align-items:baseline;padding:7px 2px;list-style:none}' +
      'summary::-webkit-details-marker{display:none}' +
      'summary::before{content:"▸";color:#b0b8c1;font-size:11px;width:10px}' +
      'details[open] summary::before{content:"▾"}' +
      '.no{font-weight:700;color:#0f766e;min-width:24px}' +
      '.ty{font-size:11px;color:#57606a;background:#f0f3f6;border-radius:5px;padding:0 6px;white-space:nowrap}' +
      '.st{color:#24292f;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.qbody{padding:6px 0 12px 20px}' +
      '.stem{white-space:pre-wrap;margin:0 0 8px}' +
      '.opts{margin:0 0 8px;padding-left:20px}.opts li{margin:2px 0}' +
      '.ans p{margin:2px 0;font-size:13.5px;color:#0b6b3a}' +
      '@media (prefers-color-scheme:dark){body{background:#0d1117;color:#e6edf3}' +
      '.grp{background:#161b22;border-color:#30363d}h1,h2,h3{color:#e6edf3}.st{color:#e6edf3}' +
      '.ty{background:#21262d;color:#8b949e}.ans p{color:#3fb950}summary{border-color:#21262d}}' +
      '</style></head><body>' +
      '<h1>' + esc(title) + '</h1>' +
      '<div class="sub">共 ' + groups.length + ' 份材料 / ' + total + ' 题 · 点任意一行展开原题与答案</div>' +
      body.join('\n') +
      '</body></html>\n';
  }

  g.CXZ_INDEX = { build, rowOf, clip };
})(typeof window !== 'undefined' ? window : globalThis);
