
(function () {
  var rows = [
    { id: 'tt_t1', name: '김민수', reason: '갑상선 결절 통원', insurers: 'KB, 현대', memo: '초음파 재검 후 진단서 첨부', due: '2026-12-12', state: 'ready', created: '2026-12-10', source: '틱틱 #보험금 (생성 12/10)', filedAt: '', paidAt: '' },
    { id: 'tt_t2', name: '이서연', reason: '허리 디스크 입원', insurers: 'DB', memo: '', due: '', state: 'filed', created: '2026-11-28', source: '틱틱 #보험금 (생성 11/28)', filedAt: '2026-12-02', paidAt: '' },
    { id: 'tt_t3', name: '홍길동', reason: '무릎 관절 수술', insurers: '삼성, 메리츠', memo: '', due: '', state: 'reviewing', created: '2026-11-20', source: '틱틱 #보험금 (생성 11/20)', filedAt: '2026-11-24', paidAt: '' },
    { id: 'tt_t4', name: '박민수', reason: '폐렴 통원', insurers: 'KB', memo: '', due: '', state: 'paid', created: '2026-11-01', source: '틱틱 #보험금 (생성 11/01)', filedAt: '2026-11-03', paidAt: '2026-11-15' }
  ];
  window.__calls = [];

  // 저장소를 건드리지 않는다 (같은 주소의 실제 앱 설정을 덮어쓰지 않게 setItem 은 비운다)
  var origGet = Storage.prototype.getItem;
  Storage.prototype.getItem = function (k) {
    if (k === 'cm.settings.v1') return JSON.stringify({ sheetUrl: 'https://mock.local/exec', sheetAuto: false });
    return null;
  };
  Storage.prototype.setItem = function () {};

  function mockAction(action, body) {
    if (action === 'ping') return { ok: true, version: '1.11.0' };
    if (action === 'customers') return { ok: true, customers: [] };
    if (action === 'history') return { ok: true, history: [] };
    if (action === 'pending') return { ok: true, version: '1.11.0', count: rows.length, pending: rows };
    if (action === 'updatePending') {
      window.__calls.push({ action: action, id: body.id, state: body.state });
      rows.forEach(function (r) {
        if (r.id === body.id) {
          r.state = body.state;
          if (body.state === 'filed' && !r.filedAt) r.filedAt = '2026-12-10';
          if (body.state === 'paid') r.paidAt = '2026-12-10';
        }
      });
      return { ok: true, id: body.id, state: body.state, filedAt: '2026-12-10' };
    }
    if (action === 'saveClaim') return { ok: true, customer: { row: 2, status: 'updated' }, history: { row: 4 } };
    return { ok: false, error: '알 수 없는 요청: ' + action };
  }

  // JSONP(<script src>) 가로채기 — 실제 앱 코드의 jsonp() 를 그대로 태운다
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
          q.split('&').forEach(function (kv) {
            var i = kv.indexOf('=');
            if (i < 0) return;
            params[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1));
          });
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
    if (String(url).indexOf('/mock') !== 0 && String(url).indexOf('mock.local') < 0) return origFetch(url, opts);
    var body = {};
    try { body = JSON.parse((opts && opts.body) || '{}'); } catch (e) {}
    var data = mockAction(body.action || 'ping', body);
    return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve(data); } });
  };
})();
