
(function () {
  var rows = [
    { id: 'tt_t1', name: '김민수', reason: '갑상선 결절 통원', insurers: 'KB', memo: '', due: '2026-12-12', state: 'ready', created: '2026-12-10', source: '틱틱 #보험금 (생성 12/10)', filedAt: '', paidAt: '' }
  ];
  window.__calls = [];
  var origGet = Storage.prototype.getItem;
  Storage.prototype.getItem = function (k) {
    if (k === 'cm.settings.v1') return JSON.stringify({ sheetUrl: 'https://script.google.com/mock', sheetAuto: true, driveAuto: false });
    return null;
  };
  Storage.prototype.setItem = function () {};
  function mockAction(action, body) {
    if (action === 'ping') return { ok: true, version: '1.11.0' };
    if (action === 'customers') return { ok: true, customers: [] };
    if (action === 'history') return { ok: true, history: [] };
    if (action === 'pending') return { ok: true, version: '1.11.0', count: rows.length, pending: rows };
    if (action === 'saveClaim') { window.__calls.push('saveClaim'); return { ok: true, customer: { row: 2, status: 'updated' }, history: { row: 4 } }; }
    if (action === 'updatePending') {
      window.__calls.push('updatePending:' + body.id + ':' + body.state);
      rows.forEach(function (r) { if (r.id === body.id) { r.state = body.state; r.filedAt = '2026-12-10'; } });
      return { ok: true, id: body.id, state: body.state, filedAt: '2026-12-10' };
    }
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
