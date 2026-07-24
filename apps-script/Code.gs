const CACHE_KEY = 'clean-scene-bookings-v1';
const CACHE_SECONDS = 30;
const DATE_LABELS = {
  '8.27': '8.27',
  '8.28': '8.28'
};

function doGet() {
  try {
    return jsonResponse(getBookingPayload());
  } catch (error) {
    console.error(error);
    return jsonResponse({ error: 'load_failed' });
  }
}

function doPost(event) {
  const lock = LockService.getScriptLock();
  let lockAcquired = false;

  try {
    lock.waitLock(10000);
    lockAcquired = true;

    const params = event && event.parameter ? event.parameter : {};
    const date = cleanText(params.date);
    const time = cleanText(params.time);
    const dept = cleanText(params.dept);
    const name = cleanText(params.name);
    const phone = cleanText(params.phone);

    if (!isAllowedDate(date) || !isAllowedTime(time) || !dept || !name || !phone) {
      return jsonResponse({ result: 'error' });
    }

    const sheet = getBookingSheet();
    const columnMap = getColumnMap(sheet);

    if (isSlotBooked(sheet, columnMap, date, time)) {
      return jsonResponse({ result: 'already_booked' });
    }

    appendBooking(sheet, columnMap, {
      date: date,
      time: time,
      dept: dept,
      name: name,
      phone: phone
    });

    CacheService.getScriptCache().remove(CACHE_KEY);
    return jsonResponse({ result: 'success' });
  } catch (error) {
    console.error(error);
    return jsonResponse({ result: 'error' });
  } finally {
    if (lockAcquired) {
      lock.releaseLock();
    }
  }
}

function getBookingPayload() {
  const cache = CacheService.getScriptCache();
  const cached = cache.get(CACHE_KEY);

  if (cached) {
    return JSON.parse(cached);
  }

  const sheet = getBookingSheet();
  const columnMap = getColumnMap(sheet);
  const rows = getDataRows(sheet);
  const booked = {};
  const departmentSet = {};
  const reservations = [];

  rows.forEach(function(row) {
    const date = cleanText(row[columnMap.date]);
    const time = cleanText(row[columnMap.time]);
    const dept = cleanText(row[columnMap.dept]);
    const name = cleanText(row[columnMap.name]);

    if (!isAllowedDate(date) || !isAllowedTime(time)) {
      return;
    }

    if (!booked[date]) {
      booked[date] = {};
    }

    booked[date][time] = true;

    if (dept) {
      departmentSet[dept] = true;
    }

    reservations.push({
      date: date,
      time: time,
      dept: dept,
      name: name
    });
  });

  const payload = {
    booked: booked,
    departments: Object.keys(departmentSet).sort(),
    reservations: reservations
  };

  cache.put(CACHE_KEY, JSON.stringify(payload), CACHE_SECONDS);
  return payload;
}

function getBookingSheet() {
  const properties = PropertiesService.getScriptProperties();
  const spreadsheetId = properties.getProperty('SPREADSHEET_ID');
  const sheetName = properties.getProperty('SHEET_NAME');
  const spreadsheet = spreadsheetId
    ? SpreadsheetApp.openById(spreadsheetId)
    : SpreadsheetApp.getActiveSpreadsheet();

  if (!spreadsheet) {
    throw new Error('Missing spreadsheet. Set SPREADSHEET_ID in Script properties.');
  }

  if (sheetName) {
    const namedSheet = spreadsheet.getSheetByName(sheetName);

    if (!namedSheet) {
      throw new Error('Missing sheet: ' + sheetName);
    }

    return namedSheet;
  }

  return spreadsheet.getSheets()[0];
}

function getColumnMap(sheet) {
  const lastColumn = sheet.getLastColumn();

  if (lastColumn === 0) {
    throw new Error('Sheet has no columns.');
  }

  const headers = sheet.getRange(1, 1, 1, lastColumn).getValues()[0].map(normalizeHeader);

  return {
    date: findColumn(headers, ['date', 'day', '날짜', '일자', '예약일', '예약날짜'], 0),
    time: findColumn(headers, ['time', 'slot', 'timeslot', '시간', '예약시간', '일정'], 1),
    dept: findColumn(headers, ['dept', 'department', 'departmentname', '부서', '부서명', '신청부서', '신청부서명'], 2),
    name: findColumn(headers, ['name', 'username', 'reserver', 'reservername', '예약자', '예약자명', '이름', '성명'], 3),
    phone: findColumn(headers, ['phone', 'tel', 'mobile', '연락처', '휴대폰', '휴대폰번호', '전화번호'], 4)
  };
}

function findColumn(headers, aliases, fallbackIndex) {
  for (var index = 0; index < headers.length; index += 1) {
    if (aliases.indexOf(headers[index]) !== -1) {
      return index;
    }
  }

  if (fallbackIndex < headers.length) {
    return fallbackIndex;
  }

  throw new Error('Missing required column: ' + aliases.join('/'));
}

function getDataRows(sheet) {
  const lastRow = sheet.getLastRow();
  const lastColumn = sheet.getLastColumn();

  if (lastRow < 2 || lastColumn === 0) {
    return [];
  }

  return sheet.getRange(2, 1, lastRow - 1, lastColumn).getValues();
}

function isSlotBooked(sheet, columnMap, date, time) {
  return getDataRows(sheet).some(function(row) {
    return cleanText(row[columnMap.date]) === date && cleanText(row[columnMap.time]) === time;
  });
}

function appendBooking(sheet, columnMap, booking) {
  const width = Math.max(sheet.getLastColumn(), 5);
  const row = new Array(width).fill('');

  row[columnMap.date] = booking.date;
  row[columnMap.time] = booking.time;
  row[columnMap.dept] = booking.dept;
  row[columnMap.name] = booking.name;
  row[columnMap.phone] = booking.phone;

  sheet.appendRow(row);
}

function cleanText(value) {
  return String(value || '').trim();
}

function normalizeHeader(value) {
  return cleanText(value).replace(/\s+/g, '').toLowerCase();
}

function isAllowedDate(date) {
  return Object.prototype.hasOwnProperty.call(DATE_LABELS, date);
}

function isAllowedTime(time) {
  return generateTimeSlots().indexOf(time) !== -1;
}

function generateTimeSlots() {
  const slots = [];
  let startHour = 9;
  let startMin = 0;

  while (true) {
    let endMin = startMin + 30;
    let endHour = startHour;

    if (endMin >= 60) {
      endHour += 1;
      endMin -= 60;
    }

    if (startHour >= 18) {
      break;
    }

    const startVal = startHour * 60 + startMin;
    const lunchStart = 11 * 60 + 30;
    const lunchEnd = 13 * 60;

    if (startVal >= lunchStart && startVal < lunchEnd) {
      startHour = endHour;
      startMin = endMin;
      continue;
    }

    const startStr = padTime(startHour) + ':' + padTime(startMin);
    const endStr = padTime(endHour) + ':' + padTime(endMin);

    slots.push(startStr + ' ~ ' + endStr);
    startHour = endHour;
    startMin = endMin;
  }

  return slots;
}

function padTime(value) {
  return String(value).padStart(2, '0');
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
