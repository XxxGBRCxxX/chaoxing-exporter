/* 生成最小可用的 .docx（OOXML）
 * 只用到段落 + 文字 + 加粗 + 字号，够题目导出用；图片不进 Word，媒体单独放压缩包。
 */
(function (g) {
  'use strict';

  const NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* 一个 run；opts: {bold,size,color,italic} */
  function run(text, opts) {
    opts = opts || {};
    const rPr = [];
    if (opts.bold) rPr.push('<w:b/>');
    if (opts.italic) rPr.push('<w:i/>');
    if (opts.size) rPr.push('<w:sz w:val="' + opts.size + '"/><w:szCs w:val="' + opts.size + '"/>');
    if (opts.color) rPr.push('<w:color w:val="' + opts.color + '"/>');
    const pr = rPr.length ? '<w:rPr>' + rPr.join('') + '</w:rPr>' : '';
    // 保留换行：把一个 \n 拆成 <w:br/>
    const parts = String(text == null ? '' : text).split('\n');
    const body = parts.map((p, i) => (i ? '<w:br/><w:t xml:space="preserve">' + esc(p) + '</w:t>'
      : '<w:t xml:space="preserve">' + esc(p) + '</w:t>')).join('');
    return '<w:r>' + pr + body + '</w:r>';
  }

  /* p: {runs:[...]} 或 {text, ...opts} */
  function para(p) {
    if (typeof p === 'string') p = { text: p };
    const pPr = [];
    if (p.spaceBefore) pPr.push('<w:spacing w:before="' + p.spaceBefore + '"/>');
    if (p.indent) pPr.push('<w:ind w:left="' + p.indent + '"/>');
    const pr = pPr.length ? '<w:pPr>' + pPr.join('') + '</w:pPr>' : '';
    const runs = p.runs && p.runs.length ? p.runs.join('') : run(p.text, p);
    return '<w:p>' + pr + runs + '</w:p>';
  }

  function documentXml(paras) {
    const body = paras.join('');
    const sect = '<w:sectPr>' +
      '<w:pgSz w:w="11906" w:h="16838"/>' +
      '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="851" w:footer="992" w:gutter="0"/>' +
      '</w:sectPr>';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="' + NS + '"><w:body>' + body + sect + '</w:body></w:document>';
  }

  const CONTENT_TYPES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '</Types>';

  const RELS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '</Relationships>';

  /**
   * model: 见 lib/model.js 的 buildDoc()
   * 返回 Uint8Array（.docx 字节）
   */
  function build(model) {
    const paras = [];

    paras.push(para({ text: model.title || '题目导出', bold: true, size: 36 }));
    if (model.meta && model.meta.length) {
      model.meta.forEach((m) => paras.push(para({ text: m, size: 18, color: '666666' })));
    }

    model.blocks.forEach((b) => {
      if (b.kind === 'section') {
        paras.push(para({ text: b.text, bold: true, size: 28, spaceBefore: 240 }));
        return;
      }
      if (b.kind === 'note') {
        paras.push(para({ text: b.text, size: 18, color: '888888', spaceBefore: 120 }));
        return;
      }
      // question
      paras.push(para({ text: b.head, bold: true, size: 22, spaceBefore: 200 }));
      if (b.stem) paras.push(para({ text: b.stem, indent: 240 }));
      (b.options || []).forEach((o) => paras.push(para({ text: o, indent: 480 })));
      (b.answers || []).forEach((a) => paras.push(
        para({ text: a.text, bold: !!a.strong, size: 20, color: a.color || '000000', indent: 240, spaceBefore: 60 })
      ));
    });

    const enc = new TextEncoder();
    return g.CXZ_ZIP.make([
      { name: '[Content_Types].xml', data: enc.encode(CONTENT_TYPES) },
      { name: '_rels/.rels', data: enc.encode(RELS) },
      { name: 'word/document.xml', data: enc.encode(documentXml(paras)) }
    ]);
  }

  g.CXZ_DOCX = { build };
})(typeof self !== 'undefined' ? self : window);
