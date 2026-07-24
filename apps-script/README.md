# Apps Script 배포 메모

이 폴더의 `Code.gs`는 GitHub Pages가 호출하는 Google Apps Script Web App 서버 코드입니다.

## 적용 방법

1. Google Apps Script 편집기에서 현재 Web App 프로젝트를 엽니다.
2. 기존 `Code.gs` 내용을 백업한 뒤, 이 폴더의 `Code.gs` 내용으로 교체합니다.
3. 시트가 컨테이너 바운드 스크립트가 아니면 Script properties에 `SPREADSHEET_ID`를 추가합니다.
4. 첫 번째 시트가 예약 시트가 아니면 Script properties에 `SHEET_NAME`을 추가합니다.
5. `Deploy > Manage deployments > 현재 배포 Edit`로 들어갑니다.
6. `Version`을 `New version`으로 바꾸고 `Deploy`합니다.

저장만 하면 현재 Web App URL 응답이 바뀌지 않을 수 있습니다. 반드시 새 버전 배포까지 해야 합니다.

## 시트 헤더

`Code.gs`는 1행 헤더를 보고 컬럼을 찾습니다. 아래 이름 중 하나가 있으면 됩니다.

- 날짜: `date`, `day`, `날짜`, `일자`, `예약일`, `예약날짜`
- 시간: `time`, `slot`, `timeSlot`, `시간`, `예약시간`, `일정`
- 부서명: `dept`, `department`, `departmentName`, `부서`, `부서명`, `신청부서`, `신청부서명`
- 예약자명: `name`, `userName`, `reserver`, `reserverName`, `예약자`, `예약자명`, `이름`, `성명`
- 연락처: `phone`, `tel`, `mobile`, `연락처`, `휴대폰`, `휴대폰번호`, `전화번호`

검색 응답에는 연락처를 내려주지 않습니다.

## GET 응답

배포 후 Web App URL을 열면 아래 형태로 응답해야 검색이 동작합니다.

```json
{
  "booked": {
    "8.27": {
      "09:00 ~ 09:30": true
    }
  },
  "departments": ["청렴감찰부"],
  "reservations": [
    {
      "date": "8.27",
      "time": "09:00 ~ 09:30",
      "dept": "청렴감찰부",
      "name": "홍길동"
    }
  ]
}
```
