const WEB_APP_URL = "https://script.google.com/macros/s/AKfycbxrSTML23iSRyd2fP2iFq8fPXZ6KStSkB8VeXXrjnNLCl_ragGgNJgoRWuGX19gPxhcIA/exec";

let currentDate = '8.27';
let serverBookedData = {};
let confirmedBookedData = {};
let reservationRecords = [];
let confirmedReservationRecords = [];
let departmentNames = [];
let isBookedDataLoaded = false;
let lastUpdatedAt = null;
let previousFocus = null;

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

        const startStr = `${String(startHour).padStart(2, '0')}:${String(startMin).padStart(2, '0')}`;
        const endStr = `${String(endHour).padStart(2, '0')}:${String(endMin).padStart(2, '0')}`;

        slots.push(`${startStr} ~ ${endStr}`);

        startHour = endHour;
        startMin = endMin;
    }

    return slots;
}

const timeTable = generateTimeSlots();

function getBookedDataUrl() {
    const url = new URL(WEB_APP_URL);
    url.searchParams.set('_', String(Date.now()));
    return url.toString();
}

function getRequiredElement(id) {
    const element = document.getElementById(id);

    if (!element) {
        throw new Error(`Missing required element: #${id}`);
    }

    return element;
}

function openModal(id) {
    const modal = getRequiredElement(id);

    previousFocus = document.activeElement;
    modal.classList.add('active');
    document.body.classList.add('modal-open');
    setPageInert(modal);
    focusFirstModalControl(modal);
}

function closeModal(id) {
    const modal = getRequiredElement(id);

    modal.classList.remove('active');

    if (!document.querySelector('.modal.active')) {
        document.body.classList.remove('modal-open');
        clearPageInert();
        restoreFocusAfterModalClose();
        previousFocus = null;
    }

    if (id === 'bookingModal') {
        const form = getRequiredElement('bookingForm');
        const submitBtn = getRequiredElement('submitBtn');
        const bookingComplete = getRequiredElement('bookingComplete');

        form.reset();
        form.hidden = false;
        bookingComplete.hidden = true;
        hideDepartmentSuggestions();
        getRequiredElement('bookingModal').setAttribute('aria-labelledby', 'bookingModalTitle');
        submitBtn.disabled = false;
        submitBtn.innerText = '예약 확정';
    }
}

function restoreFocusAfterModalClose() {
    if (previousFocus && document.contains(previousFocus) && previousFocus.offsetParent !== null) {
        previousFocus.focus();
        return;
    }

    getRequiredElement('refreshButton').focus();
}

function getFocusableElements(container) {
    return Array.from(container.querySelectorAll('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])'))
        .filter((element) => !element.disabled && !element.hidden && element.offsetParent !== null);
}

function focusFirstModalControl(modal) {
    const focusableElements = getFocusableElements(modal);
    const firstFocusableElement = focusableElements[0];

    if (firstFocusableElement) {
        firstFocusableElement.focus();
    }
}

function setPageInert(activeModal) {
    Array.from(document.body.children).forEach((child) => {
        if (child === activeModal || child.classList.contains('modal')) {
            return;
        }

        child.inert = true;
        child.setAttribute('aria-hidden', 'true');
    });
}

function clearPageInert() {
    Array.from(document.body.children).forEach((child) => {
        child.inert = false;
        child.removeAttribute('aria-hidden');
    });
}

function formatUpdatedTime(date) {
    return date.toLocaleTimeString('ko-KR', {
        hour: '2-digit',
        minute: '2-digit'
    });
}

function updateRefreshStatus(message) {
    getRequiredElement('lastUpdatedText').textContent = message;
}

function setRefreshButtonLoading(isLoading) {
    const refreshButton = getRequiredElement('refreshButton');

    refreshButton.disabled = isLoading;
    refreshButton.textContent = isLoading ? '불러오는 중' : '새로고침';
}

function showLoadingSlots() {
    const container = getRequiredElement('timeSlotContainer');
    const loadingText = document.createElement('div');
    const loadingHeading = document.createElement('span');
    const loadingBars = document.createElement('div');

    loadingText.className = 'loading-text';
    loadingHeading.className = 'loading-heading';
    loadingHeading.textContent = '실시간 예약 현황을 불러오는 중입니다...';
    loadingBars.className = 'loading-bars';

    Array.from({ length: 4 }).forEach(() => {
        const loadingBar = document.createElement('div');

        loadingBar.className = 'loading-bar';
        loadingBars.append(loadingBar);
    });

    loadingText.append(loadingHeading, loadingBars);
    container.replaceChildren(loadingText);
}

function showLoadError() {
    const container = getRequiredElement('timeSlotContainer');
    const loadingText = document.createElement('div');
    const retryButton = document.createElement('button');

    loadingText.className = 'loading-text';
    loadingText.textContent = '예약 현황을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';

    retryButton.type = 'button';
    retryButton.className = 'btn btn-secondary retry-button';
    retryButton.textContent = '다시 불러오기';
    retryButton.addEventListener('click', fetchBookedData);

    loadingText.append(retryButton);
    container.replaceChildren(loadingText);
}

function formatPhoneNumber(value) {
    const digits = value.replace(/\D/g, '');
    const extension = digits.startsWith('022660')
        ? digits.slice(6, 10)
        : digits.slice(-4);

    if (!extension) {
        return '';
    }

    if (extension.length < 4) {
        return `02-2660-${extension}`;
    }

    return `02-2660-${extension.slice(0, 4)}`;
}

function handlePhoneInput(event) {
    event.target.value = formatPhoneNumber(event.target.value);
}

function normalizeSearchText(value) {
    return String(value || '').trim().replace(/\s+/g, '').toLowerCase();
}

function getDateLabel(date) {
    if (date === '8.27') {
        return '8월 27일';
    }

    if (date === '8.28') {
        return '8월 28일';
    }

    return date;
}

function fuzzyMatch(value, query) {
    const normalizedValue = normalizeSearchText(value);
    const normalizedQuery = normalizeSearchText(query);
    let searchIndex = 0;

    if (!normalizedQuery) {
        return true;
    }

    if (normalizedValue.includes(normalizedQuery)) {
        return true;
    }

    for (const character of normalizedQuery) {
        searchIndex = normalizedValue.indexOf(character, searchIndex);

        if (searchIndex === -1) {
            return false;
        }

        searchIndex += 1;
    }

    return true;
}

function uniqueStrings(values) {
    return Array.from(new Set(values.map((value) => String(value || '').trim()).filter(Boolean)))
        .sort((a, b) => a.localeCompare(b, 'ko-KR'));
}

function normalizeReservationRecord(record) {
    if (!record || typeof record !== 'object') {
        return null;
    }

    const date = String(record.date || record.day || '').trim();
    const time = String(record.time || record.slot || '').trim();
    const dept = String(record.dept || record.department || record.departmentName || '').trim();
    const name = String(record.name || record.userName || record.reserver || record.reserverName || '').trim();

    if (!date || !time || (!dept && !name)) {
        return null;
    }

    return { date, time, dept, name };
}

function normalizeBookedResponse(data) {
    const booked = data && typeof data === 'object'
        ? data.booked || data.bookedData || data.slots || data
        : {};
    const rawRecords = Array.isArray(data && data.reservations)
        ? data.reservations
        : Array.isArray(data && data.records)
            ? data.records
            : [];
    const rawDepartments = Array.isArray(data && data.departments)
        ? data.departments
        : Array.isArray(data && data.departmentNames)
            ? data.departmentNames
            : [];
    const records = rawRecords.map(normalizeReservationRecord).filter(Boolean);
    const departments = uniqueStrings([
        ...rawDepartments,
        ...records.map((record) => record.dept)
    ]);

    return { booked, records, departments };
}

function mergeReservationRecords(records) {
    const seen = new Set();

    return [...records, ...confirmedReservationRecords].filter((record) => {
        const key = `${record.date}\n${record.time}\n${record.dept}\n${record.name}`;

        if (seen.has(key)) {
            return false;
        }

        seen.add(key);
        return true;
    });
}

function rememberReservationRecord(date, time, dept, name) {
    const record = normalizeReservationRecord({ date, time, dept, name });

    if (!record) {
        return;
    }

    confirmedReservationRecords = mergeReservationRecords([record]);
    reservationRecords = mergeReservationRecords(reservationRecords);
    departmentNames = uniqueStrings([...departmentNames, record.dept]);
    renderDepartmentSuggestions(getRequiredElement('deptName').value);
    renderReservationSearch();
}

function getDepartmentMatches(query) {
    return departmentNames
        .filter((department) => fuzzyMatch(department, query))
        .slice(0, 8);
}

function hideDepartmentSuggestions() {
    const input = getRequiredElement('deptName');
    const suggestions = getRequiredElement('deptSuggestions');
    const toggle = getRequiredElement('deptSuggestionToggle');

    suggestions.hidden = true;
    suggestions.replaceChildren();
    input.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', '부서명 추천 펼치기');
    toggle.textContent = '▾';
}

function renderDepartmentSuggestions(query) {
    const input = getRequiredElement('deptName');
    const suggestions = getRequiredElement('deptSuggestions');
    const toggle = getRequiredElement('deptSuggestionToggle');
    const rankedDepartments = getDepartmentMatches(query);

    suggestions.replaceChildren();

    if (rankedDepartments.length === 0 || !document.querySelector('#bookingModal.active')) {
        hideDepartmentSuggestions();
        return;
    }

    rankedDepartments.forEach((department) => {
        const option = document.createElement('button');
        const name = document.createElement('span');
        const hint = document.createElement('span');

        option.type = 'button';
        option.className = 'dept-suggestion';
        option.setAttribute('role', 'option');

        name.className = 'dept-suggestion-name';
        name.textContent = department;
        hint.className = 'dept-suggestion-hint';
        hint.textContent = '선택';

        option.append(name, hint);
        option.addEventListener('mousedown', (event) => {
            event.preventDefault();
        });
        option.addEventListener('click', () => {
            input.value = department;
            hideDepartmentSuggestions();
            input.focus();
        });

        suggestions.append(option);
    });

    suggestions.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-label', '부서명 추천 접기');
    toggle.textContent = '▴';
}

function renderReservationSearch() {
    const input = getRequiredElement('reservationSearchInput');
    const clearButton = getRequiredElement('reservationSearchClear');
    const results = getRequiredElement('reservationSearchResults');
    const query = input.value.trim();

    clearButton.hidden = !query;
    results.replaceChildren();

    if (!query) {
        return;
    }

    if (normalizeSearchText(query).length < 2) {
        const message = document.createElement('div');

        message.className = 'search-message';
        message.textContent = '검색어를 2글자 이상 입력해 주세요.';
        results.append(message);
        return;
    }

    if (reservationRecords.length === 0) {
        const message = document.createElement('div');

        message.className = 'search-message';
        message.textContent = '검색 가능한 예약 내역이 없습니다.';
        results.append(message);
        return;
    }

    const matches = reservationRecords
        .filter((record) => fuzzyMatch(record.dept, query) || fuzzyMatch(record.name, query))
        .slice(0, 8);

    if (matches.length === 0) {
        const message = document.createElement('div');

        message.className = 'search-message';
        message.textContent = '일치하는 예약이 없습니다.';
        results.append(message);
        return;
    }

    matches.forEach((record) => {
        const item = document.createElement('div');
        const main = document.createElement('div');
        const date = document.createElement('div');
        const meta = document.createElement('div');

        item.className = 'search-result';
        main.className = 'search-result-main';
        date.className = 'search-result-date';
        meta.className = 'search-result-meta';

        main.textContent = record.dept || '부서명 미기재';
        date.textContent = `${getDateLabel(record.date)} ${record.time}`;
        meta.textContent = `예약자: ${record.name || '미기재'}`;

        item.append(main, date, meta);
        results.append(item);
    });
}

function renderSlots() {
    const container = getRequiredElement('timeSlotContainer');
    const bookedList = serverBookedData[currentDate] || {};

    if (!isBookedDataLoaded) {
        showLoadingSlots();
        return;
    }

    container.replaceChildren();

    timeTable.forEach((time, index) => {
        const isBooked = Boolean(bookedList[time]);
        const slotDiv = document.createElement('button');
        const status = document.createElement('span');
        const slotInfo = document.createElement('span');
        const slotTime = document.createElement('span');

        slotDiv.type = 'button';
        slotDiv.className = `time-slot ${isBooked ? 'booked' : 'available'}`;
        slotDiv.disabled = isBooked;
        slotDiv.style.setProperty('--slot-index', String(index));

        slotInfo.className = 'slot-info';
        slotTime.className = 'slot-time';
        slotTime.textContent = time;
        slotInfo.append(slotTime);

        status.className = `slot-status ${isBooked ? 'status-booked' : 'status-available'}`;
        status.textContent = isBooked ? '마감' : '신청하기';

        if (!isBooked) {
            slotDiv.addEventListener('click', () => openBookingForm(time));
        }

        slotDiv.append(slotInfo, status);
        container.appendChild(slotDiv);
    });
}

function markSlotBooked(date, time, record) {
    confirmedBookedData = {
        ...confirmedBookedData,
        [date]: {
            ...(confirmedBookedData[date] || {}),
            [time]: true
        }
    };

    serverBookedData = {
        ...serverBookedData,
        [date]: {
            ...(serverBookedData[date] || {}),
            [time]: true
        }
    };

    if (currentDate === date) {
        renderSlots();
    }

    if (record) {
        rememberReservationRecord(date, time, record.dept, record.name);
    }
}

function mergeConfirmedBookedData(data) {
    const mergedData = { ...(data || {}) };

    Object.entries(confirmedBookedData).forEach(([date, bookedList]) => {
        mergedData[date] = {
            ...(mergedData[date] || {}),
            ...bookedList
        };
    });

    return mergedData;
}

function fetchBookedData() {
    if (!isBookedDataLoaded) {
        showLoadingSlots();
    }

    setRefreshButtonLoading(true);
    updateRefreshStatus('예약 현황 확인 중');

    fetch(getBookedDataUrl(), { cache: 'no-store' })
        .then((res) => res.json())
        .then((data) => {
            const normalizedData = normalizeBookedResponse(data);

            serverBookedData = mergeConfirmedBookedData(normalizedData.booked);
            reservationRecords = mergeReservationRecords(normalizedData.records);
            departmentNames = uniqueStrings([
                ...normalizedData.departments,
                ...departmentNames,
                ...reservationRecords.map((record) => record.dept)
            ]);
            isBookedDataLoaded = true;
            lastUpdatedAt = new Date();
            updateRefreshStatus(`마지막 갱신 ${formatUpdatedTime(lastUpdatedAt)}`);
            renderDepartmentSuggestions(getRequiredElement('deptName').value);
            renderReservationSearch();
            renderSlots();
        })
        .catch((err) => {
            console.error("데이터 로드 오류:", err);
            updateRefreshStatus(lastUpdatedAt ? `최근 갱신 ${formatUpdatedTime(lastUpdatedAt)}` : '예약 현황 확인 실패');
            if (isBookedDataLoaded) {
                renderSlots();
                return;
            }

            showLoadError();
        })
        .finally(() => {
            setRefreshButtonLoading(false);
        });
}

function changeDate(date) {
    currentDate = date;
    getRequiredElement('tab1').classList.toggle('active', date === '8.27');
    getRequiredElement('tab2').classList.toggle('active', date === '8.28');
    renderSlots();
}

function openBookingForm(time) {
    getRequiredElement('selectedDate').value = currentDate;
    getRequiredElement('selectedTime').value = time;
    getRequiredElement('displaySchedule').value = `${currentDate === '8.27' ? '8월 27일(목)' : '8월 28일(금)'} ${time}`;
    renderDepartmentSuggestions(getRequiredElement('deptName').value);
    openModal('bookingModal');
}

function scrollToBooking() {
    getRequiredElement('bookingSection').scrollIntoView({ behavior: 'smooth' });
}

function openReservationSearch() {
    const searchInput = getRequiredElement('reservationSearchInput');

    openModal('reservationSearchModal');
    window.setTimeout(() => {
        searchInput.focus();
        searchInput.select();
    }, 80);
}

function submitBooking(e) {
    e.preventDefault();

    const submitBtn = getRequiredElement('submitBtn');
    submitBtn.disabled = true;
    submitBtn.innerText = '전송 중...';

    const date = getRequiredElement('selectedDate').value;
    const time = getRequiredElement('selectedTime').value;
    const dept = getRequiredElement('deptName').value;
    const name = getRequiredElement('userName').value;
    const phone = formatPhoneNumber(getRequiredElement('userPhone').value);

    if (!/^02-2660-\d{4}$/.test(phone)) {
        alert('사내번호 끝 4자리를 입력해 주세요.');
        getRequiredElement('userPhone').focus();
        submitBtn.disabled = false;
        submitBtn.innerText = '예약 확정';
        return;
    }

    const formData = new URLSearchParams();
    formData.append('date', date);
    formData.append('time', time);
    formData.append('dept', dept);
    formData.append('name', name);
    formData.append('phone', phone);

    fetch(WEB_APP_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData
    })
        .then((res) => res.json())
        .then((data) => {
            if (data.result === 'success') {
                markSlotBooked(date, time, { dept, name });
                showBookingComplete(date, time, dept);
                fetchBookedData();
                return;
            }

            if (data.result === 'already_booked') {
                markSlotBooked(date, time);
                alert('이미 먼저 마감된 슬롯입니다. 다른 시간을 선택해 주세요.');
                closeModal('bookingModal');
                fetchBookedData();
                return;
            }

            alert('예약 등록 중 오류가 발생했습니다. 다시 시도해 주세요.');
            submitBtn.disabled = false;
            submitBtn.innerText = '예약 확정';
        })
        .catch((err) => {
            console.error('전송 오류:', err);
            alert('통신 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
            submitBtn.disabled = false;
            submitBtn.innerText = '예약 확정';
        });
}

function showBookingComplete(date, time, dept) {
    const form = getRequiredElement('bookingForm');
    const bookingComplete = getRequiredElement('bookingComplete');
    const dateText = date === '8.27' ? '8월 27일' : '8월 28일';

    getRequiredElement('completeSchedule').textContent = `일시: ${dateText} ${time}`;
    getRequiredElement('completeDept').textContent = `신청부서: ${dept}`;
    getRequiredElement('bookingModal').setAttribute('aria-labelledby', 'completeTitle');

    form.hidden = true;
    bookingComplete.hidden = false;
    getRequiredElement('completeTitle').focus();
}

function bindEvents() {
    getRequiredElement('bookingShortcut').addEventListener('click', scrollToBooking);
    getRequiredElement('reservationSearchShortcut').addEventListener('click', openReservationSearch);
    getRequiredElement('reservationSearchCloseButton').addEventListener('click', () => closeModal('reservationSearchModal'));
    getRequiredElement('noticeOpenButton').addEventListener('click', () => openModal('noticeModal'));
    getRequiredElement('noticeCloseButton').addEventListener('click', () => closeModal('noticeModal'));
    getRequiredElement('noticeConfirmButton').addEventListener('click', () => closeModal('noticeModal'));
    getRequiredElement('bookingCloseButton').addEventListener('click', () => closeModal('bookingModal'));
    getRequiredElement('bookingCancelButton').addEventListener('click', () => closeModal('bookingModal'));
    getRequiredElement('completeConfirmButton').addEventListener('click', () => closeModal('bookingModal'));
    getRequiredElement('bookingForm').addEventListener('submit', submitBooking);
    getRequiredElement('reservationSearchInput').addEventListener('input', renderReservationSearch);
    getRequiredElement('reservationSearchClear').addEventListener('click', () => {
        getRequiredElement('reservationSearchInput').value = '';
        renderReservationSearch();
        getRequiredElement('reservationSearchInput').focus();
    });
    getRequiredElement('deptName').addEventListener('input', (event) => {
        renderDepartmentSuggestions(event.target.value);
    });
    getRequiredElement('deptName').addEventListener('focus', (event) => {
        renderDepartmentSuggestions(event.target.value);
    });
    getRequiredElement('deptName').addEventListener('blur', () => {
        window.setTimeout(hideDepartmentSuggestions, 120);
    });
    getRequiredElement('deptSuggestionToggle').addEventListener('mousedown', (event) => {
        event.preventDefault();
    });
    getRequiredElement('deptSuggestionToggle').addEventListener('click', () => {
        const input = getRequiredElement('deptName');
        const suggestions = getRequiredElement('deptSuggestions');

        if (suggestions.hidden) {
            renderDepartmentSuggestions(input.value);
            input.focus();
            return;
        }

        hideDepartmentSuggestions();
        input.focus();
    });
    getRequiredElement('userPhone').addEventListener('input', handlePhoneInput);
    getRequiredElement('refreshButton').addEventListener('click', fetchBookedData);
    getRequiredElement('tab1').addEventListener('click', () => changeDate('8.27'));
    getRequiredElement('tab2').addEventListener('click', () => changeDate('8.28'));

    document.querySelectorAll('.modal').forEach((modal) => {
        modal.addEventListener('click', (event) => {
            if (event.target === modal) {
                closeModal(modal.id);
            }
        });
    });

    document.addEventListener('keydown', (event) => {
        const activeModal = document.querySelector('.modal.active');

        if (!activeModal) {
            return;
        }

        if (event.key === 'Escape') {
            closeModal(activeModal.id);
            return;
        }

        if (event.key !== 'Tab') {
            return;
        }

        const focusableElements = getFocusableElements(activeModal);
        const firstFocusableElement = focusableElements[0];
        const lastFocusableElement = focusableElements[focusableElements.length - 1];

        if (!firstFocusableElement || !lastFocusableElement) {
            event.preventDefault();
            return;
        }

        if (event.shiftKey && document.activeElement === firstFocusableElement) {
            event.preventDefault();
            lastFocusableElement.focus();
            return;
        }

        if (!event.shiftKey && document.activeElement === lastFocusableElement) {
            event.preventDefault();
            firstFocusableElement.focus();
        }
    });
}

window.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    fetchBookedData();
});
