// 입찰 마감 일정을 캘린더에 넣어요: 구글 캘린더 링크 한 건, 또는 .ics 파일(아이폰·삼성·아웃룩, 여러 건 한 번에)
// 일정은 마감 1시간 전부터 마감 시각까지로 잡고, .ics에는 하루 전·2시간 전 알림을 넣어요. 서버로 보내는 정보는 없어요.
(function () {
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function utc(d) { return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + '00Z'; }
  function evOf(it, origin) {
    var end = new Date(it.en); if (isNaN(end)) return null;
    var start = new Date(end.getTime() - 3600e3);
    var url = (origin || location.origin) + '/item/' + encodeURIComponent(it.id);
    return {
      id: it.id, title: '[공매 마감] ' + it.t, start: start, end: end, url: url,
      desc: '입찰 마감: ' + end.toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) +
        (it.minTxt ? '\n최저 입찰가: ' + it.minTxt : '') + '\n입찰은 온비드(onbid.co.kr)에서 해요. 마감 직전엔 접속이 몰리니 미리 입찰하세요.\n공매24: ' + url
    };
  }
  function gcalUrl(ev) {
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(ev.title) +
      '&dates=' + utc(ev.start) + '/' + utc(ev.end) + '&details=' + encodeURIComponent(ev.desc) + '&ctz=Asia/Seoul';
  }
  function icsEsc(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); }
  function ics(evs) {
    var now = utc(new Date()), L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//gongmae24//ko', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    evs.forEach(function (e) {
      L.push('BEGIN:VEVENT', 'UID:' + e.id + '@gongmae24.com', 'DTSTAMP:' + now, 'DTSTART:' + utc(e.start), 'DTEND:' + utc(e.end),
        'SUMMARY:' + icsEsc(e.title), 'DESCRIPTION:' + icsEsc(e.desc), 'URL:' + e.url,
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc('내일 입찰 마감: ' + e.title.replace('[공매 마감] ', '')), 'TRIGGER:-P1D', 'END:VALARM',
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc('2시간 뒤 입찰 마감'), 'TRIGGER:-PT2H', 'END:VALARM', 'END:VEVENT');
    });
    L.push('END:VCALENDAR');
    return L.map(function (l) { // 한 줄 75바이트 넘으면 접어요 (캘린더 표준)
      var out = '', cur = ''; for (var i = 0; i < l.length; i++) { var ch = l[i]; if (unescape(encodeURIComponent(cur + ch)).length > 73) { out += cur + '\r\n '; cur = ''; } cur += ch; } return out + cur;
    }).join('\r\n') + '\r\n';
  }
  function download(evs, name) {
    var blob = new Blob([ics(evs)], { type: 'text/calendar;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name || 'gongmae24.ics';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  window.GCAL = { evOf: evOf, gcalUrl: gcalUrl, ics: ics, download: download };
})();
