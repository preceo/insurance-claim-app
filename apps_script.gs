/*************************************************************
 * 클레임메이트 · 구글 시트 중계 스크립트 (v1.7.0)  — 저장소 공용판
 * 시트: 「클레임메이트 고객·청구 관리」
 *   탭1 고객정보 / 탭2 청구이력
 * -----------------------------------------------------------
 *  · GET  ?action=ping       → 연결 확인
 *  · GET  ?action=customers  → 고객정보 목록
 *  · GET  ?action=history    → 청구이력 최근 목록 (limit)
 *  · POST {action:'saveClaim'} → 고객정보 추가/갱신 + 청구이력 1행 추가
 *  · GET/POST {action:'updateClaimStatus'} → 청구이력 1행의 진행상태·진행메모 수정 (v1.6.0)
 *
 *  설치 (팀원 공통 · 약 2분)
 *   1) 구글 드라이브에서 새 스프레드시트를 만들고 이름을
 *      '클레임메이트 고객·청구 관리'로 저장합니다.
 *   2) 시트 메뉴 [확장 프로그램] → [Apps Script] 를 엽니다.
 *   3) 이 파일 전체를 붙여넣고 저장합니다.
 *      * SHEET_ID 는 비워 두면 '이 시트'(스프레드시트에 붙은 스크립트)를 씁니다.
 *      * 독립 스크립트(script.google.com)에서 쓰려면 SHEET_ID 에 시트 ID를 넣습니다.
 *   4) [배포] → [새 배포] → 유형 '웹 앱'
 *      - 다음 사용자로 실행: "나"
 *      - 액세스 권한: "모든 사용자"
 *   5) 나온 웹앱 URL(.../exec)을 앱 상단 ☁️ '구글 시트 연동'에 붙여넣고 저장 → 연결 테스트
 *   * 처음 배포할 때 Google 권한 승인 창이 뜨면 [고급] → [안전하지 않은 앱으로 이동] → [허용]
 *   * 코드를 고치면 [배포 관리] → 연필 → 버전 '새 버전' → 배포
 *   * 이 URL을 아는 사람은 시트에 쓸 수 있으니 남에게 공유하지 마세요.
 *************************************************************/

var SHEET_ID = '';   // 비워 두면 이 스프레드시트에 붙은 스크립트로 동작
var T_CUSTOMERS = '고객정보';
var T_HISTORY = '청구이력';
var VERSION = '1.7.0';

var HEADERS = {
  '고객정보': ['이름', '주민등록번호', '전화번호', '주소', '직업', '은행명', '계좌번호', '메모', '등록일', '수정일', '가족대표'],
  '청구이력': ['접수일자', '이름', '주민등록번호', '보험사', '치료구분', '사고일', '병원명', '진단명', '메모', '등록시각',
               '진행상태', '진행메모']
};
// 글자로 보관해야 하는 열 (앞자리 0 보존)
var TEXT_COLS = {
  '고객정보': [2, 3, 7],   // 주민등록번호, 전화번호, 계좌번호
  '청구이력': [3]          // 주민등록번호
};

/* ---------------- 공통 ---------------- */
function ss_() {
  var ss = SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : null;
  if (!ss) ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('시트를 찾을 수 없습니다. SHEET_ID를 확인하세요.');
  return ss;
}

function json_(obj, callback) {
  var body = JSON.stringify(obj);
  if (callback) {
    return ContentService.createTextOutput(callback + '(' + body + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(body)
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
}

function getSheet_(name) {
  var ss = ss_();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(HEADERS[name]);
    styleHeader_(sh, HEADERS[name].length);
    applyTextCols_(sh, name);
    return sh;
  }
  // 헤더가 비어 있으면 채운다 (기존 데이터는 건드리지 않음)
  var first = sh.getRange(1, 1, 1, HEADERS[name].length).getValues()[0];
  var empty = first.every(function (v) { return String(v).trim() === ''; });
  if (empty) {
    sh.getRange(1, 1, 1, HEADERS[name].length).setValues([HEADERS[name]]);
    styleHeader_(sh, HEADERS[name].length);
  }
  ensureHeaderCols_(sh, name); // 뒤에 늘어난 열(진행상태·진행메모)은 기존 시트에도 붙인다
  applyTextCols_(sh, name);   // 주민번호·전화·계좌 열은 항상 '텍스트' 서식
  return sh;
}

/* 이미 만들어 둔 시트에 새 열 머리글만 덧붙인다 (기존 데이터는 그대로) */
function ensureHeaderCols_(sh, name) {
  var headers = HEADERS[name] || [];
  if (!headers.length) return;
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var row = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (v) { return String(v).trim(); });
  var added = false;
  headers.forEach(function (h) {
    if (row.indexOf(h) < 0) {
      row.push(h);
      sh.getRange(1, row.length, 1, 1).setValue(h);
      added = true;
    }
  });
  if (added) styleHeader_(sh, row.length);
}

function styleHeader_(sh, cols) {
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, cols)
    .setFontWeight('bold').setBackground('#0f2540').setFontColor('#ffffff')
    .setVerticalAlignment('middle');
}

function applyTextCols_(sh, name) {
  (TEXT_COLS[name] || []).forEach(function (col) {
    sh.getRange(2, col, Math.max(sh.getMaxRows() - 1, 1), 1).setNumberFormat('@');
  });
}

function headerMap_(sh, headers) {
  var lastCol = Math.max(sh.getLastColumn(), headers.length);
  var row = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (v) { return String(v).trim(); });
  var map = {};
  headers.forEach(function (h) { map[h] = row.indexOf(h); });
  return map;
}

function readRows_(sh, headers) {
  var last = sh.getLastRow();
  if (last < 2) return [];
  var width = Math.max(sh.getLastColumn(), headers.length);
  var values = sh.getRange(2, 1, last - 1, width).getValues();
  var map = headerMap_(sh, headers);
  return values.map(function (r, i) {
    var o = { _row: i + 2 };
    headers.forEach(function (h) {
      var j = map[h];
      o[h] = j >= 0 ? r[j] : '';
    });
    return o;
  }).filter(function (o) {
    return headers.some(function (h) { return String(o[h]).trim() !== ''; });
  });
}

/* ---------------- 값 정리 ---------------- */
function digits_(v) { return String(v == null ? '' : v).replace(/\D/g, ''); }
function str_(v) { return String(v == null ? '' : v).trim(); }

function fmtRrn_(v) {
  var d = digits_(v);
  if (d.length === 13) return d.slice(0, 6) + '-' + d.slice(6);
  return str_(v);
}

function fmtPhone_(v) {
  var d = digits_(v);
  if (d.length === 11) return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
  if (d.length === 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
  return str_(v);
}

function fmtDate_(v) {
  if (v instanceof Date && !isNaN(v.getTime())) {
    return Utilities.formatDate(v, 'Asia/Seoul', 'yyyy-MM-dd');
  }
  var s = str_(v);
  var d = digits_(s);
  if (d.length === 8) return d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6);
  return s.replace(/[./]/g, '-');
}

function nowDates_() {
  var now = new Date();
  return {
    day: Utilities.formatDate(now, 'Asia/Seoul', 'yyyy-MM-dd'),
    stamp: Utilities.formatDate(now, 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss')
  };
}

function joinList_(v) {
  if (Array.isArray(v)) return v.filter(function (x) { return str_(x); }).join(', ');
  return str_(v);
}

/* ---------------- 고객정보 ---------------- */
function listCustomers_() {
  var sh = getSheet_(T_CUSTOMERS);
  return readRows_(sh, HEADERS[T_CUSTOMERS]).map(function (o) {
    return {
      name: str_(o['이름']),
      rrn: digits_(o['주민등록번호']),
      rrnText: str_(o['주민등록번호']),
      phone: str_(o['전화번호']),
      address: str_(o['주소']),
      job: str_(o['직업']),
      bank: str_(o['은행명']),
      account: str_(o['계좌번호']),
      familyHead: str_(o['가족대표']),
      memo: str_(o['메모']),
      createdAt: str_(o['등록일']),
      updatedAt: str_(o['수정일'])
    };
  }).filter(function (c) { return c.name; });
}

/**
 * 이름 + 주민등록번호 로 기존 고객을 찾고, 없으면 이름 + 전화번호 로 한 번 더 찾는다.
 * 없으면 새 행을 추가하고, 있으면 비어 있지 않은 값만 갱신한다.
 */
function upsertCustomer_(c, dates) {
  var sh = getSheet_(T_CUSTOMERS);
  var H = HEADERS[T_CUSTOMERS];
  var rows = readRows_(sh, H);
  var rrn = digits_(c.rrn);
  var name = str_(c.name);
  var phone = digits_(c.phone);

  var found = null;
  for (var i = 0; i < rows.length; i++) {
    if (str_(rows[i]['이름']) !== name) continue;
    if (rrn && digits_(rows[i]['주민등록번호']) === rrn) { found = rows[i]; break; }
  }
  if (!found && phone) {
    for (var j = 0; j < rows.length; j++) {
      if (str_(rows[j]['이름']) !== name) continue;
      if (digits_(rows[j]['전화번호']) === phone) { found = rows[j]; break; }
    }
  }

  if (found) {
    var map = headerMap_(sh, H);
    var updates = {
      '전화번호': fmtPhone_(c.phone),
      '주소': str_(c.address),
      '직업': str_(c.job),
      '은행명': str_(c.bank),
      '계좌번호': str_(c.account),
      '메모': str_(c.memo),
      '수정일': dates.stamp
    };
    // 주민등록번호가 비어 있던 기존 행이면 채워 넣는다
    if (rrn && !digits_(found['주민등록번호'])) updates['주민등록번호'] = fmtRrn_(rrn);

    Object.keys(updates).forEach(function (k) {
      var val = updates[k];
      if (val === '' || val == null) return;              // 빈 값은 기존 유지
      var col = map[k];
      if (col < 0) return;
      var cell = sh.getRange(found._row, col + 1).setValue(val);
      if ((TEXT_COLS[T_CUSTOMERS] || []).indexOf(col + 1) >= 0) cell.setNumberFormat('@');
    });
    // 가족 대표(v1.7.0) — 지웠을 때도 반영해야 하므로 별도로 쓴다 (값이 아예 없으면 건드리지 않음)
    if (c.familyHead !== undefined && c.familyHead !== null) {
      var famCol = map['가족대표'];
      if (famCol >= 0) sh.getRange(found._row, famCol + 1).setValue(str_(c.familyHead));
    }
    return { status: 'updated', row: found._row, name: name,
             rrn: rrn ? fmtRrn_(rrn) : str_(found['주민등록번호']) };
  }

  var row = [name, rrn ? fmtRrn_(rrn) : '', fmtPhone_(c.phone), str_(c.address),
             str_(c.job), str_(c.bank), str_(c.account), str_(c.memo),
             dates.day, dates.stamp, str_(c.familyHead)];
  sh.appendRow(row);
  var newRow = sh.getLastRow();
  // 가족대표 열이 기본 위치(11번째)와 다르면 그 열에 다시 써 준다 (기존 시트에 다른 열이 더 있어도 어긋나지 않게)
  var famIdx = headerMap_(sh, H)['가족대표'];
  if (famIdx >= 0 && famIdx !== H.length - 1) {
    sh.getRange(newRow, famIdx + 1).setValue(str_(c.familyHead));
  }
  (TEXT_COLS[T_CUSTOMERS] || []).forEach(function (col) {
    sh.getRange(newRow, col, 1, 1).setNumberFormat('@');
  });
  return { status: 'created', row: newRow, name: name, rrn: rrn ? fmtRrn_(rrn) : '' };
}

/* ---------------- 청구이력 ---------------- */
function addHistory_(c, b, dates, customerRrn) {
  var sh = getSheet_(T_HISTORY);
  var rrnText = digits_(c.rrn) ? fmtRrn_(c.rrn) : str_(customerRrn || '');
  var row = [
    dates.day,
    str_(c.name),
    rrnText,
    joinList_(b.insurers != null ? b.insurers : b.insurer),
    str_(b.treatType),
    fmtDate_(b.accidentDate),
    str_(b.hospital),
    str_(b.diagnosis),
    str_(b.memo),
    dates.stamp,
    str_(b.status) || '접수완료',
    str_(b.statusMemo)
  ];
  sh.appendRow(row);
  var newRow = sh.getLastRow();
  (TEXT_COLS[T_HISTORY] || []).forEach(function (col) {
    sh.getRange(newRow, col, 1, 1).setNumberFormat('@');
  });
  return { row: newRow };
}

function listHistory_(limit) {
  var sh = getSheet_(T_HISTORY);
  var rows = readRows_(sh, HEADERS[T_HISTORY]).map(function (o) {
    return {
      date: str_(o['접수일자']),
      name: str_(o['이름']),
      rrn: str_(o['주민등록번호']),
      insurer: str_(o['보험사']),
      treatType: str_(o['치료구분']),
      accidentDate: str_(o['사고일']),
      hospital: str_(o['병원명']),
      diagnosis: str_(o['진단명']),
      memo: str_(o['메모']),
      savedAt: str_(o['등록시각']),
      status: str_(o['진행상태']),
      statusMemo: str_(o['진행메모'])
    };
  });
  rows.reverse();                       // 최신이 위로
  var n = Number(limit) || 100;
  return rows.slice(0, n);
}

/* ---------------- 웹앱 ---------------- */
function doGet(e) {
  var p = (e && e.parameter) || {};
  var action = p.action || 'ping';
  var callback = p.callback || null;
  try {
    if (action === 'ping') {
      return json_({ ok: true, app: 'claimmate-sheet', version: VERSION,
                     time: nowDates_().stamp, sheet: ss_().getName() }, callback);
    }
    if (action === 'customers') {
      var customers = listCustomers_();
      return json_({ ok: true, app: 'claimmate-sheet', version: VERSION,
                     count: customers.length, customers: customers }, callback);
    }
    if (action === 'history') {
      var history = listHistory_(p.limit);
      return json_({ ok: true, app: 'claimmate-sheet', version: VERSION,
                     count: history.length, history: history }, callback);
    }
    if (action === 'saveClaim') {
      // POST가 막히는 환경(사내망·구형 브라우저)을 위한 GET 저장 경로 (JSONP)
      var lockG = LockService.getScriptLock();
      try {
        lockG.waitLock(20000);
        var bodyG = {
          action: 'saveClaim', name: p.name, rrn: p.rrn, phone: p.phone,
          address: p.address, job: p.job, bank: p.bank, account: p.account,
          familyHead: p.familyHead,
          memo: p.memo, insurers: p.insurers, treatType: p.treatType,
          accidentDate: p.accidentDate, hospital: p.hospital, diagnosis: p.diagnosis,
          status: p.status, statusMemo: p.statusMemo
        };
        return json_(saveClaim_(bodyG), callback);
      } finally {
        try { lockG.releaseLock(); } catch (x) {}
      }
    }
    if (action === 'updateClaimStatus') {
      // 진행상태·진행메모 변경 (v1.6.0) — 웹·미니앱 모두 GET(JSONP) 경로로 부른다
      var lockS = LockService.getScriptLock();
      try {
        lockS.waitLock(20000);
        return json_(updateClaimStatus_(p), callback);
      } finally {
        try { lockS.releaseLock(); } catch (x) {}
      }
    }
    return json_({ ok: false, error: '알 수 없는 요청: ' + action }, callback);
  } catch (err) {
    return json_({ ok: false, error: String(err) }, callback);
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var body = {};
    try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (x) { body = {}; }
    var action = body.action || '';

    if (action === 'saveClaim') return json_(saveClaim_(body));
    if (action === 'updateClaimStatus') return json_(updateClaimStatus_(body));
    if (action === 'saveCustomer') {
      var dates0 = nowDates_();
      var c0 = { name: body.name, rrn: body.rrn, phone: body.phone, address: body.address,
                 job: body.job, bank: body.bank, account: body.account, memo: body.memo,
                 familyHead: body.familyHead };
      if (!str_(c0.name)) return json_({ ok: false, error: '이름이 없습니다.' });
      var r0 = upsertCustomer_(c0, dates0);
      return json_({ ok: true, customer: r0, version: VERSION });
    }
    return json_({ ok: false, error: '알 수 없는 요청: ' + action });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

function saveClaim_(b) {
  var name = str_(b.name);
  if (!name) return { ok: false, error: '고객 이름이 없습니다.' };

  var dates = nowDates_();
  var c = {
    name: name,
    rrn: b.rrn || '',
    phone: b.phone || '',
    address: b.address || '',
    job: b.job || '',
    bank: b.bank || '',
    account: b.account || '',
    memo: b.memo || '',
    familyHead: b.familyHead
  };
  var customer = upsertCustomer_(c, dates);
  var history = addHistory_(c, b, dates, customer.rrn);
  return {
    ok: true, app: 'claimmate-sheet', version: VERSION,
    customer: customer, history: history, at: dates.stamp
  };
}

/* ---------------- 진행상태 · 진행메모 (v1.6.0) ---------------- */
var CLAIM_STATUSES = ['접수완료', '심사중', '서류보완', '지급완료'];

/* 청구이력 1행의 진행상태·진행메모를 바꾼다.
   행 번호를 알면 그 행, 모르면 등록시각 → 이름·보험사·접수일자 순으로 찾는다. */
function updateClaimStatus_(b) {
  var status = str_(b.status);
  if (CLAIM_STATUSES.indexOf(status) < 0) {
    return { ok: false, error: '진행상태 값이 올바르지 않습니다: ' + status };
  }
  var memo = str_(b.memo);
  var sh = getSheet_(T_HISTORY);
  var H = HEADERS[T_HISTORY];
  var map = headerMap_(sh, H);
  if (map['진행상태'] < 0 || map['진행메모'] < 0) {
    return { ok: false, error: '청구이력 탭에 진행상태·진행메모 열이 없습니다.' };
  }
  var last = sh.getLastRow();
  if (last < 2) return { ok: true, updated: false, row: 0 };

  var width = Math.max(sh.getLastColumn(), H.length);
  var rows = sh.getRange(2, 1, last - 1, width).getValues();
  var ix = {
    name: map['이름'], ins: map['보험사'], day: map['접수일자'],
    stamp: map['등록시각'], st: map['진행상태']
  };
  function cell(r, i) { return (i >= 0 && i < r.length) ? str_(r[i]) : ''; }

  var wantRow = Number(b.row) || 0;
  var wantStamp = str_(b.stamp || '');
  var name = str_(b.name);
  var insurer = str_(b.insurer);
  var day = str_(b.day).replace(/[.\/]/g, '-');
  var target = 0;

  if (wantRow >= 2 && wantRow <= last) target = wantRow;
  if (!target && wantStamp) {
    for (var i = rows.length - 1; i >= 0; i--) {
      if (cell(rows[i], ix.stamp) !== wantStamp) continue;
      if (name && cell(rows[i], ix.name) !== name) continue;
      target = i + 2; break;
    }
  }
  if (!target && name) {
    // 예전 기록(행 번호·등록시각 모름): 같은 날 같은 보험사 행 중 상태가 비어 있는 마지막 행
    for (var j = rows.length - 1; j >= 0; j--) {
      var r = rows[j];
      if (cell(r, ix.name) !== name) continue;
      if (insurer && cell(r, ix.ins).indexOf(insurer) < 0) continue;
      var d = cell(r, ix.day).replace(/[.\/]/g, '-');
      if (day && d && d !== day) continue;
      if (cell(r, ix.st)) continue;
      target = j + 2; break;
    }
  }
  if (!target) return { ok: true, updated: false, row: 0, error: '해당 청구이력 행을 찾지 못했습니다.' };

  sh.getRange(target, map['진행상태'] + 1, 1, 1).setValue(status);
  sh.getRange(target, map['진행메모'] + 1, 1, 1).setValue(memo);
  return { ok: true, updated: true, row: target, status: status, memo: memo };
}

/* ---------------- 시트 꾸미기 (한 번만 실행) ---------------- */
function setup() {
  var c = getSheet_(T_CUSTOMERS);
  var h = getSheet_(T_HISTORY);
  styleHeader_(c, HEADERS[T_CUSTOMERS].length);
  styleHeader_(h, HEADERS[T_HISTORY].length);
  c.setColumnWidths(1, 10, 120);
  c.setColumnWidth(2, 140);
  c.setColumnWidth(4, 300);
  h.setColumnWidths(1, 10, 120);
  h.setColumnWidth(4, 160);
  h.setColumnWidth(7, 200);
  h.setColumnWidth(11, 110);
  h.setColumnWidth(12, 240);
  ss_().toast('클레임메이트 시트 준비 완료');
}
