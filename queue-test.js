
(function () {
  var oldScript = /[?&]old=1/.test(location.search);
  var rows = [
    { id: 'tt_t1', name: '김민수', reason: '갑상선 결절 통원', insurers: 'KB, 현대', memo: '초음파 재검 후 진단서 첨부', due: '2026-12-12', state: 'ready', created: '2026-12-10', source: '틱틱 #보험금 (생성 12/10)', filedAt: '', paidAt: '' }
  ];
  var origGet = Storage.prototype.getItem;
  Storage.prototype.getItem = function (k) {
    if (k === 'cm.settings.v1') return JSON.stringify({ sheetUrl: 'https://script.google.com/mock', sheetAuto: false });
    return null;
  };
  Storage.prototype.setItem = function () {};
  function mockAction(action, body) {
    if (oldScript) return { ok: false, error: '알 수 없는 요청: ' + action };
    if (action === 'ping') return { ok: true, version: '1.11.0' };
    if (action === 'customers') return { ok: true, customers: [] };
    if (action === 'history') return { ok: true, history: [] };
    if (action === 'pending') return { ok: true, version: '1.11.0', count: rows.length, pending: rows };
    return { ok: true };
  }
  var origCreate = document.createElement.bind(document);
  document.createElement = function (tag) {
    var el = origCreate(tag);
    if (String(tag).toLowerCase() === 'script') {
      var real = '';
      Object.defineProperty(el, 'src', {
        configurable: true,
        set: function (v) {
          real = v;
          var q = v.split('?')[1] || '';
          var params = {};
          q.split('&').forEach(function (kv) { var i = kv.indexOf('='); if (i < 0) return; params[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1)); });
          var cb = params.callback;
          var data = mockAction(params.action || 'ping', params);
          setTimeout(function () { if (cb && window[cb]) window[cb](data); }, 10);
        },
        get: function () { return real; }
      });
    }
    return el;
  };
  var origFetch = window.fetch.bind(window);
  window.fetch = function (url, opts) {
    if (String(url).indexOf('script.google.com') < 0) return origFetch(url, opts);
    var body = {}; try { body = JSON.parse((opts && opts.body) || '{}'); } catch (e) {}
    return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve(mockAction(body.action, body)); } });
  };
})();
