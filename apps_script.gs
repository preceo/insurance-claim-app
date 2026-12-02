/*************************************************************
 * 클레임메이트 · 보험금 청구 웹앱 백엔드 (Google Apps Script) v1.2.0
 * -----------------------------------------------------------
 *  · 고객DB / 청구내역 / 설정 시트 자동 생성
 *  · 주민번호는 앱에서 AES-256(CryptoJS)로 암호화된 문자열을
 *    "그대로" 저장합니다. 서버는 복호화하지 않습니다.
 *  · 완성된 청구서 PDF(Base64)를 드라이브 '보험금청구_PDF'
 *    폴더에 저장하고 청구내역 시트에 기록합니다.
 *  · v1.2: 청구 이력(logClaim) 기록·갱신, 청구내역 시트 열 자동 확장
 *
 *  배포 방법
 *   1) sheet.new 로 새 스프레드시트를 만들고 [확장 프로그램]
 *      → [Apps Script] 에 이 파일 전체를 붙여넣습니다.
 *   2) [배포] → [새 배포] → 유형 '웹 앱'
 *      - 설명: claim-app
 *      - 다음 사용자로 실행: "나"
 *      - 액세스 권한: "모든 사용자"
 *   3) 배포 후 나오는 웹앱 URL(.../exec)을 앱 설정에 붙여넣습니다.
 *   * 이미 배포한 팀은 이 파일을 다시 붙여넣고
 *     [배포 관리] → 연필 → 버전 '새 버전' → 배포 해야 반영됩니다.
 *************************************************************/

var SHEET_CUSTOMERS = '고객DB';
var SHEET_CLAIMS = '청구내역';
var SHEET_SETTINGS = '설정';
var PDF_FOLDER = '보험금청구_PDF';
var VERSION = '1.2.0';

var HEADERS = {
  고객DB: ['id', '이름', '연락처', '주민번호(암호화)', '주소', '이메일',
          '직장', '부서', '직무', '은행', '계좌번호', '예금주', '갱신일시'],
  설정: ['키', '값']
};

/* 청구내역 열 — 앞 13개는 v1.1 이하와 같은 순서(기존 시트 호환),
   뒤에 v1.2 열이 추가됩니다. 기존 시트는 ensureClaims_()가 빈 열을 덧붙입니다. */
var CLAIM_HEADERS = [
  '청구일시', '보험사', '고객명', '고객ID', '사고일', '진단명', '병원',
  '청구담보', '주민번호(암호화)', '파일명', '페이지수', '파일URL', '상태',
  '청구ID', '보험사ID', '청구유형', '사고유형', '치료형태', '사고경위', '사고장소',
  '은행', '예금주', '계좌번호', '계좌방식', '보상안내', '선택기재',
  '수익자동일', '수익자명', '갱신일시'
];

var RECIPIENT_LABEL = { contractor: '보험계약자', insured: '피보험자', other: '기타' };
var INCLUDE_LABEL = { company: '회사명', dept: '부서명', job: '하시는 일', address: '주소' };

/* ---------------- 시트 준비 ---------------- */
function getSheet_(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(HEADERS[name]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS[name].length)
      .setFontWeight('bold').setBackground('#0f2540').setFontColor('#ffffff');
    sh.autoResizeColumns(1, HEADERS[name].length);
  }
  return sh;
}

function getClaimSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_CLAIMS);
  if (!sh) {
    sh = ss.insertSheet(SHEET_CLAIMS);
    sh.appendRow(CLAIM_HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, CLAIM_HEADERS.length)
      .setFontWeight('bold').setBackground('#0f2540').setFontColor('#ffffff');
    sh.autoResizeColumns(1, CLAIM_HEADERS.length);
    return sh;
  }
  // 기존 시트: 빠진 열을 뒤에 덧붙인다 (기존 행은 그대로)
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var header = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (v) { return String(v); });
  var missing = CLAIM_HEADERS.filter(function (h) { return header.indexOf(h) < 0; });
  if (missing.length) {
    sh.getRange(1, header.length + 1, 1, missing.length).setValues([missing])
      .setFontWeight('bold').setBackground('#0f2540').setFontColor('#ffffff');
  }
  return sh;
}

function ensure_() {
  getSheet_(SHEET_CUSTOMERS);
  getClaimSheet_();
  getSheet_(SHEET_SETTINGS);
}

function getPdfFolder_() {
  var it = DriveApp.getFoldersByName(PDF_FOLDER);
  if (it.hasNext()) return it.next();
  return DriveApp.createFolder(PDF_FOLDER);
}

function headerRow_(sh) {
  var lastCol = Math.max(sh.getLastColumn(), 1);
  return sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (v) { return String(v); });
}

/* ---------------- 응답 ---------------- */
function json_(obj, callback) {
  var body = JSON.stringify(obj);
  if (callback) {
    return ContentService.createTextOutput(callback + '(' + body + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(body)
    .setMimeType(ContentService.MimeType.JSON);
}

/* ---------------- GET ---------------- */
function doGet(e) {
  ensure_();
  var p = (e && e.parameter) || {};
  var action = p.action || 'ping';
  var callback = p.callback || null;
  try {
    if (action === 'ping') {
      return json_({ ok: true, version: VERSION, time: new Date().toISOString() }, callback);
    }
    if (action === 'customers') {
      return json_({ ok: true, customers: readCustomers_(), canary: getSetting_('canary') }, callback);
    }
    if (action === 'claims') {
      return json_({
        ok: true,
        version: VERSION,
        claims: readClaims_(Number(p.limit) || 200, p.customerId || '', p.q || '')
      }, callback);
    }
    if (action === 'settings') {
      return json_({ ok: true, canary: getSetting_('canary') }, callback);
    }
    return json_({ ok: false, error: 'unknown action: ' + action }, callback);
  } catch (err) {
    return json_({ ok: false, error: String(err) }, callback);
  }
}

/* ---------------- POST ---------------- */
function doPost(e) {
  ensure_();
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var body = {};
    try { body = JSON.parse(e.postData.contents || '{}'); } catch (x) { body = {}; }
    var action = body.action || '';

    if (action === 'saveCustomer') return json_(saveCustomer_(body.customer || {}));
    if (action === 'deleteCustomer') return json_(deleteCustomer_(body.id));
    if (action === 'logClaim') return json_(logClaim_(body.claim || {}));
    if (action === 'saveClaim') return json_(saveClaim_(body));
    if (action === 'deleteClaim') return json_(deleteClaim_(body.id));
    if (action === 'setCanary') {
      setSetting_('canary', body.canary || '');
      return json_({ ok: true });
    }
    return json_({ ok: false, error: 'unknown action: ' + action });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

/* ---------------- 고객 ---------------- */
function readCustomers_() {
  var sh = getSheet_(SHEET_CUSTOMERS);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var rows = sh.getRange(2, 1, last - 1, HEADERS.고객DB.length).getValues();
  return rows.filter(function (r) { return r[0]; }).map(function (r) {
    return {
      id: String(r[0]), name: String(r[1]), phone: String(r[2]),
      rrnEnc: String(r[3]), address: String(r[4]), email: String(r[5]),
      company: String(r[6]), dept: String(r[7]), job: String(r[8]),
      bank: String(r[9]), account: String(r[10]), holder: String(r[11]),
      updatedAt: String(r[12])
    };
  });
}

function saveCustomer_(c) {
  if (!c.id) c.id = 'c' + new Date().getTime();
  var sh = getSheet_(SHEET_CUSTOMERS);
  var last = sh.getLastRow();
  var row = [c.id, c.name || '', c.phone || '', c.rrnEnc || '', c.address || '',
             c.email || '', c.company || '', c.dept || '', c.job || '',
             c.bank || '', c.account || '', c.holder || '',
             new Date().toISOString()];
  var target = -1;
  if (last >= 2) {
    var ids = sh.getRange(2, 1, last - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === String(c.id)) { target = i + 2; break; }
    }
  }
  if (target > 0) sh.getRange(target, 1, 1, row.length).setValues([row]);
  else sh.appendRow(row);
  return { ok: true, id: c.id };
}

function deleteCustomer_(id) {
  var sh = getSheet_(SHEET_CUSTOMERS);
  var last = sh.getLastRow();
  if (last < 2) return { ok: false, error: '고객 없음' };
  var ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) {
      sh.deleteRow(i + 2);
      return { ok: true };
    }
  }
  return { ok: false, error: 'not found' };
}

/* ---------------- 청구 이력 ---------------- */
function claimText_(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return Utilities.formatDate(v, 'Asia/Seoul', "yyyy-MM-dd'T'HH:mm:ssXXX");
  return String(v);
}

function claimCells_(c) {
  return {
    '청구일시': c.at ? new Date(c.at) : new Date(),
    '보험사': c.insurer || '',
    '보험사ID': c.insurerId || '',
    '고객명': c.customerName || '',
    '고객ID': c.customerId || '',
    '사고일': c.accidentDate || '',
    '진단명': c.diagnosis || '',
    '병원': c.hospital || '',
    '청구담보': Array.isArray(c.coverage) ? c.coverage.join(', ') : (c.coverage || ''),
    '청구유형': c.claimKind || '',
    '사고유형': c.accidentType || '',
    '치료형태': c.treatType || '',
    '사고경위': c.detail || '',
    '사고장소': c.place || '',
    '은행': c.bank || '',
    '예금주': c.holder || '',
    '계좌번호': c.account || '',
    '계좌방식': c.accountMode || '',
    '보상안내': recipientText_(c.recipient),
    '선택기재': includeText_(c.include),
    '수익자동일': c.beneficiarySame === false ? 'N' : 'Y',
    '수익자명': c.beneficiaryName || ''
  };
}

function recipientText_(arr) {
  if (!Array.isArray(arr)) return arr ? String(arr) : '';
  return arr.map(function (k) { return RECIPIENT_LABEL[k] || k; }).join(', ');
}

function includeText_(obj) {
  if (!obj || typeof obj !== 'object') return '';
  return Object.keys(obj).filter(function (k) { return obj[k]; })
    .map(function (k) { return INCLUDE_LABEL[k] || k; }).join(', ');
}

/**
 * 청구 1건을 청구내역 시트에 기록하거나(새 청구ID) 갱신한다.
 * extra 로 파일명·페이지수·파일URL·상태·주민번호(암호화) 등을 넘길 수 있다.
 */
function upsertClaim_(c, extra) {
  var sh = getClaimSheet_();
  var header = headerRow_(sh);
  var cells = claimCells_(c);
  if (extra) {
    Object.keys(extra).forEach(function (k) { cells[k] = extra[k]; });
  }
  var id = String(c.id || c.claimId || '') || ('cl' + new Date().getTime());
  cells['청구ID'] = id;
  cells['갱신일시'] = new Date();

  var last = sh.getLastRow();
  var idCol = header.indexOf('청구ID') + 1;
  var target = -1;
  if (last >= 2 && idCol > 0) {
    var ids = sh.getRange(2, idCol, last - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === id) { target = i + 2; break; }
    }
  }

  if (target > 0) {
    var row = sh.getRange(target, 1, 1, header.length).getValues()[0];
    header.forEach(function (h, j) {
      if (!cells.hasOwnProperty(h)) return;
      var v = cells[h];
      if (v === '' || v === null || v === undefined) return;  // 빈 값은 기존 유지
      row[j] = v;
    });
    sh.getRange(target, 1, 1, header.length).setValues([row]);
    return { ok: true, id: id, updated: true };
  }

  var newRow = header.map(function (h) {
    return cells.hasOwnProperty(h) && cells[h] !== undefined ? cells[h] : '';
  });
  sh.appendRow(newRow);
  return { ok: true, id: id, created: true };
}

function logClaim_(c) {
  if (!c || (!c.customerName && !c.insurer)) return { ok: false, error: '청구 내용 없음' };
  return upsertClaim_(c, { '상태': c.status || '발행완료' });
}

function saveClaim_(b) {
  if (!b.pdfBase64) return { ok: false, error: 'pdfBase64 없음' };
  var folder = getPdfFolder_();
  var name = b.fileName || ('보험금청구서_' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd_HHmm') + '.pdf');
  var blob = Utilities.newBlob(Utilities.base64Decode(b.pdfBase64), 'application/pdf', name);
  var file = folder.createFile(blob);
  try { file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.VIEW); } catch (e) {}

  var claim = b.claim || {};
  var c = {};
  Object.keys(claim).forEach(function (k) { c[k] = claim[k]; });
  c.id = String(b.claimId || claim.id || '') || ('cl' + new Date().getTime());
  c.insurer = b.insurer || claim.insurer || '';
  c.customerName = b.customerName || claim.customerName || '';
  c.customerId = b.customerId || claim.customerId || '';

  var res = upsertClaim_(c, {
    '파일명': name,
    '페이지수': b.pageCount || '',
    '파일URL': file.getUrl(),
    '상태': '드라이브 저장',
    '주민번호(암호화)': b.rrnEnc || claim.rrnEnc || ''
  });
  return { ok: true, id: res.id, fileId: file.getId(), url: file.getUrl(), folder: PDF_FOLDER };
}

function deleteClaim_(id) {
  var sh = getClaimSheet_();
  var last = sh.getLastRow();
  if (last < 2) return { ok: false, error: '청구 없음' };
  var header = headerRow_(sh);
  var idCol = header.indexOf('청구ID') + 1;
  if (idCol < 1) return { ok: false, error: '청구ID 열 없음' };
  var ids = sh.getRange(2, idCol, last - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) {
      sh.deleteRow(i + 2);
      return { ok: true };
    }
  }
  return { ok: false, error: 'not found' };
}

function readClaims_(limit, customerId, q) {
  var sh = getClaimSheet_();
  var last = sh.getLastRow();
  if (last < 2) return [];
  var header = headerRow_(sh);
  var rows = sh.getRange(2, 1, last - 1, header.length).getValues();
  var ql = q ? String(q).toLowerCase() : '';
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var o = {};
    for (var j = 0; j < header.length; j++) o[header[j]] = rows[i][j];
    var cid = String(o['고객ID'] || '');
    if (customerId && cid !== String(customerId)) continue;
    if (ql) {
      var hay = (String(o['고객명'] || '') + ' ' + String(o['진단명'] || '') + ' ' + String(o['보험사'] || '')).toLowerCase();
      if (hay.indexOf(ql) < 0) continue;
    }
    var accDate = o['사고일'];
    if (accDate instanceof Date) accDate = Utilities.formatDate(accDate, 'Asia/Seoul', 'yyyy-MM-dd');
    out.push({
      id: String(o['청구ID'] || ''),
      at: claimText_(o['청구일시']),
      insurer: String(o['보험사'] || ''),
      insurerId: String(o['보험사ID'] || ''),
      customerName: String(o['고객명'] || ''),
      customerId: cid,
      accidentDate: String(accDate || ''),
      diagnosis: String(o['진단명'] || ''),
      hospital: String(o['병원'] || ''),
      coverage: String(o['청구담보'] || ''),
      claimKind: String(o['청구유형'] || ''),
      accidentType: String(o['사고유형'] || ''),
      treatType: String(o['치료형태'] || ''),
      detail: String(o['사고경위'] || ''),
      place: String(o['사고장소'] || ''),
      bank: String(o['은행'] || ''),
      holder: String(o['예금주'] || ''),
      account: String(o['계좌번호'] || ''),
      accountMode: String(o['계좌방식'] || ''),
      recipientText: String(o['보상안내'] || ''),
      includeText: String(o['선택기재'] || ''),
      beneficiarySame: String(o['수익자동일'] || '') !== 'N',
      beneficiaryName: String(o['수익자명'] || ''),
      fileName: String(o['파일명'] || ''),
      pageCount: o['페이지수'] || '',
      url: String(o['파일URL'] || ''),
      status: String(o['상태'] || '')
    });
  }
  out.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
  return limit > 0 ? out.slice(0, limit) : out;
}

/* ---------------- 설정 ---------------- */
function getSetting_(key) {
  var sh = getSheet_(SHEET_SETTINGS);
  var last = sh.getLastRow();
  if (last < 2) return '';
  var rows = sh.getRange(2, 1, last - 1, 2).getValues();
  for (var i = 0; i < rows.length; i++) if (String(rows[i][0]) === key) return String(rows[i][1]);
  return '';
}

function setSetting_(key, val) {
  var sh = getSheet_(SHEET_SETTINGS);
  var last = sh.getLastRow();
  if (last >= 2) {
    var rows = sh.getRange(2, 1, last - 1, 1).getValues();
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) === key) { sh.getRange(i + 2, 2).setValue(val); return; }
    }
  }
  sh.appendRow([key, val]);
}

/* ---------------- 설치/테스트 ---------------- */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('클레임메이트')
    .addItem('시트 초기화', 'setup')
    .addItem('PDF 폴더 만들기', function () { getPdfFolder_(); SpreadsheetApp.getActive().toast('보험금청구_PDF 폴더 준비'); })
    .addToUi();
}

function setup() {
  ensure_();
  getPdfFolder_();
  SpreadsheetApp.getActive().toast('고객DB · 청구내역 · 설정 시트와 PDF 폴더를 준비했습니다.');
}

/** 웹앱 배포 후 브라우저에서 열어 상태 확인용 */
function doGetStatus() {
  return json_({ ok: true, version: VERSION, folder: PDF_FOLDER });
}
