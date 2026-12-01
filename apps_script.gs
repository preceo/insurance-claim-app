/*************************************************************
 * 클레임메이트 · 보험금 청구 웹앱 백엔드 (Google Apps Script)
 * -----------------------------------------------------------
 *  · 고객DB / 청구내역 / 설정 시트 자동 생성
 *  · 주민번호는 앱에서 AES-256(CryptoJS)로 암호화된 문자열을
 *    "그대로" 저장합니다. 서버는 복호화하지 않습니다.
 *  · 완성된 청구서 PDF(Base64)를 드라이브 '보험금청구_PDF'
 *    폴더에 저장하고 청구내역 시트에 기록합니다.
 *
 *  배포 방법
 *   1) sheet.new 로 새 스프레드시트를 만들고 [확장 프로그램]
 *      → [Apps Script] 에 이 파일 전체를 붙여넣습니다.
 *   2) [배포] → [새 배포] → 유형 '웹 앱'
 *      - 설명: claim-app
 *      - 다음 사용자로 실행: "나"
 *      - 액세스 권한: "모든 사용자"
 *   3) 배포 후 나오는 웹앱 URL(.../exec)을 앱 설정에 붙여넣습니다.
 *************************************************************/

var SHEET_CUSTOMERS = '고객DB';
var SHEET_CLAIMS = '청구내역';
var SHEET_SETTINGS = '설정';
var PDF_FOLDER = '보험금청구_PDF';
var VERSION = '1.0.0';

var HEADERS = {
  고객DB: ['id', '이름', '연락처', '주민번호(암호화)', '주소', '이메일',
          '직장', '부서', '직무', '은행', '계좌번호', '예금주', '갱신일시'],
  청구내역: ['청구일시', '보험사', '고객명', '고객ID', '사고일', '진단명', '병원',
           '청구담보', '주민번호(암호화)', '파일명', '페이지수', '파일URL', '상태'],
  설정: ['키', '값']
};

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

function ensure_() {
  getSheet_(SHEET_CUSTOMERS);
  getSheet_(SHEET_CLAIMS);
  getSheet_(SHEET_SETTINGS);
}

function getPdfFolder_() {
  var it = DriveApp.getFoldersByName(PDF_FOLDER);
  if (it.hasNext()) return it.next();
  return DriveApp.createFolder(PDF_FOLDER);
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
      return json_({ ok: true, claims: readClaims_(Number(p.limit) || 30) }, callback);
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
    if (action === 'saveClaim') return json_(saveClaim_(body));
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

/* ---------------- 청구(PDF) ---------------- */
function saveClaim_(b) {
  if (!b.pdfBase64) return { ok: false, error: 'pdfBase64 없음' };
  var folder = getPdfFolder_();
  var name = b.fileName || ('보험금청구서_' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd_HHmm') + '.pdf');
  var blob = Utilities.newBlob(Utilities.base64Decode(b.pdfBase64), 'application/pdf', name);
  var file = folder.createFile(blob);
  try { file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.VIEW); } catch (e) {}

  var sh = getSheet_(SHEET_CLAIMS);
  sh.appendRow([
    new Date(),
    b.insurer || '',
    b.customerName || '',
    b.customerId || '',
    (b.claim && b.claim.accidentDate) || '',
    (b.claim && b.claim.diagnosis) || '',
    (b.claim && b.claim.hospital) || '',
    Array.isArray(b.claim && b.claim.coverage) ? b.claim.coverage.join(', ') : '',
    b.rrnEnc || '',
    name,
    b.pageCount || '',
    file.getUrl(),
    '저장완료'
  ]);
  return { ok: true, fileId: file.getId(), url: file.getUrl(), folder: PDF_FOLDER };
}

function readClaims_(limit) {
  var sh = getSheet_(SHEET_CLAIMS);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var start = Math.max(2, last - limit + 1);
  var rows = sh.getRange(start, 1, last - start + 1, HEADERS.청구내역.length).getValues();
  return rows.map(function (r) {
    return {
      at: r[0], insurer: r[1], customerName: r[2], customerId: r[3],
      accidentDate: r[4], diagnosis: r[5], hospital: r[6], coverage: r[7],
      fileName: r[9], pageCount: r[10], url: r[11], status: r[12]
    };
  }).reverse();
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
