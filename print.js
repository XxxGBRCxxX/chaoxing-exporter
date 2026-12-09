/* 打印页：把面板生成好的 HTML 塞进 iframe，然后调 print()
 * 用 iframe 而不是 document.write 覆盖本页：这样工具栏还在，样式也不会被冲掉。
 */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);

  function doPrint(frame) {
    try {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } catch (e) {}
  }

  chrome.storage.local.get({ cxzPrintHtml: '' }, (c) => {
    const html = c.cxzPrintHtml || '';
    if (!html) {
      $('bar') && ($('bar').textContent = '没有可打印的内容，回导出面板重新点一次 PDF。');
      document.body.insertAdjacentHTML('beforeend',
        '<p style="padding:20px">没有可打印的内容。回导出面板，格式选 PDF 再导出一次。</p>');
      return;
    }

    const f = document.createElement('iframe');
    document.body.appendChild(f);

    const d = f.contentDocument || f.contentWindow.document;
    d.open();
    d.write(html);
    d.close();

    // 等排版稳定再弹打印框（图片 / 字体加载）
    setTimeout(() => doPrint(f), 400);
    $('again').onclick = () => doPrint(f);
  });

  $('close').onclick = () => window.close();
})();
