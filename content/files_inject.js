/* 页面主世界（MAIN world）脚本 —— 课程文件嗅探
 * 目的：在页面自己的上下文里挂 XHR / fetch 钩子，把接口返回的 JSON / 文本
 *       转给隔离世界的 content/files.js 去解析（真正的解析逻辑只在那边写一份）。
 *       本文件不能用任何 chrome.* API，只能 postMessage。
 */
(function () {
  'use strict';
  if (window.__CXZ_FILE_INJECTED__) return;
  window.__CXZ_FILE_INJECTED__ = true;

  var MAX_TEXT = 5000000;

  function post(msg) {
    try {
      if (window.top && window.top !== window) {
        window.top.postMessage(msg, '*');
      } else {
        window.postMessage(msg, '*');
      }
    } catch (e) {
      try { window.postMessage(msg, '*'); } catch (e2) {}
    }
  }

  function sendText(url, text) {
    if (typeof text !== 'string' || !text) return;
    if (text.length > MAX_TEXT) text = text.slice(0, MAX_TEXT);
    post({ __cxzNet: 1, kind: 'text', url: String(url || ''), text: text });
  }

  function sendJson(url, data) {
    try {
      post({ __cxzNet: 1, kind: 'json', url: String(url || ''), data: data });
    } catch (e) {}
  }

  /* ---- XMLHttpRequest ---- */
  try {
    var XHR = window.XMLHttpRequest;
    if (XHR && XHR.prototype && !XHR.prototype.__cxzFilePatched) {
      var origOpen = XHR.prototype.open;
      var origSend = XHR.prototype.send;
      XHR.prototype.open = function (method, url) {
        try { this.__cxzUrl = String(url || ''); } catch (e) {}
        return origOpen.apply(this, arguments);
      };
      XHR.prototype.send = function () {
        try {
          var self = this;
          this.addEventListener('load', function () {
            try {
              var rt = self.responseType;
              if (rt === 'json') {
                if (self.response) sendJson(self.__cxzUrl || self.responseURL || '', self.response);
              } else if (rt === '' || rt === 'text') {
                sendText(self.responseURL || self.__cxzUrl || '', self.responseText);
              }
            } catch (e) {}
          });
        } catch (e) {}
        return origSend.apply(this, arguments);
      };
      XHR.prototype.__cxzFilePatched = true;
    }
  } catch (e) {}

  /* ---- fetch ---- */
  try {
    var origFetch = window.fetch;
    if (typeof origFetch === 'function' && !origFetch.__cxzFilePatched) {
      var wrapped = function () {
        var p = origFetch.apply(this, arguments);
        try {
          p.then(function (res) {
            try {
              if (!res || !res.ok) return;
              var ct = (res.headers && res.headers.get('content-type')) || '';
              if (!/json|text|html|javascript/i.test(ct)) return;
              var cl = Number((res.headers && res.headers.get('content-length')) || 0);
              if (cl > MAX_TEXT) return;
              res.clone().text().then(function (txt) {
                if (/json/i.test(ct)) {
                  try {
                    sendJson(res.url || '', JSON.parse(txt));
                    return;
                  } catch (e) {}
                }
                sendText(res.url || '', txt);
              }).catch(function () {});
            } catch (e) {}
          }).catch(function () {});
        } catch (e) {}
        return p;
      };
      wrapped.__cxzFilePatched = true;
      try { window.fetch = wrapped; } catch (e) {}
    }
  } catch (e) {}
})();
