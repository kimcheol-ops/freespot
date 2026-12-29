/* 쉼표지도 「요즘」 로직(v0.6.9) — 나이대 · 행사 고르기 · 놀이 추천 · 나만의 템플릿 검사
 * 화면·네트워크와 떨어진 순수 함수와 글만 둡니다. 순위·행사 자료는 data/trend.json (tools/get_trend.py) */
(function (root) {
  'use strict';
  var FS = root.FS;
  var AGES = { all: '모두', kid: '아이와', teen: '청소년', young: '20·30대', mid: '40·50대', old: '60대부터' };

  // 돈 안 드는 놀이: 쉼표지도가 고른 추천(유행 순위가 아님). [그림, 이름, 방법, 지도에서 찾을 말]
  var PLAY = {
    all: [['🚶', '새 길 한 바퀴', '안 가 본 골목이나 공원을 20분만 걸어요', '근처 산책'], ['📚', '도서관 한 시간', '잡지 한 권, 냉난방 무료', '근처 풍경'], ['🌇', '노을 보기', '해 지기 30분 전에 자리 잡기', '근처 전망대']],
    kid: [['🔎', '색깔 보물찾기', '공원에서 빨강·노랑·초록을 하나씩 찾아요', '근처 산책'], ['📖', '그림책 골라 읽기', '도서관 어린이실에서 서로 한 권씩 골라 줘요', '근처 풍경'], ['🐚', '모래 그림', '바닷가에서 막대기로 그리고 사진 남기기', '근처 풍경'], ['🚻', '나가기 전 확인', '가까운 화장실을 먼저 봐 두면 편해요', '근처 무료 화장실']],
    teen: [['📸', '한 가지 색 사진전', '친구와 같은 색만 찍어 9장으로 모으기', '근처 산책'], ['🕺', '춤 연습', '좋아하는 노래 한 소절만. 공원 넓은 곳에서, 소리는 작게', '근처 산책'], ['🎧', '노래 바꿔 듣기', '서로 요즘 듣는 노래 3곡 골라 주기', '근처 풍경'], ['🏪', '한 끼 만 원 도전', '편의점 재료로 나만의 조합', '근처 편의점']],
    young: [['🏃', '가볍게 달리기', '3km, 옆 사람과 말할 수 있는 빠르기로', '근처 산책'], ['📵', '휴대폰 끄고 한 시간', '도서관이나 공원 의자에서', '근처 풍경'], ['🚐', '무료 자리에서 하루', '화장실 가까운 무료 주차장부터', '근처 차박'], ['🖼️', '무료 전시 보기', '위 행사에서 「무료」를 골라 보세요', '근처 풍경']],
    mid: [['🥾', '낮은 둘레길', '물과 간식만 챙겨 한 시간', '근처 산책'], ['☕', '전망 좋은 곳에서 보온병', '집에서 내린 커피로', '근처 전망대'], ['♨️', '목욕탕', '걷고 난 뒤 몸 풀기', '근처 목욕탕'], ['🎤', '그때 그 노래', '스무 살에 듣던 노래 3곡 다시 듣기', '근처 풍경']],
    old: [['🌳', '공원 두 바퀴', '의자와 화장실이 가까운 공원으로', '근처 산책'], ['🚻', '화장실 가까운 길', '나가기 전에 자리를 봐 두세요', '근처 지금 열린 화장실'], ['📷', '손주에게 꽃 사진', '오늘 본 것 하나 보내기', '근처 풍경'], ['♿', '계단 적은 곳', '휠체어로 갈 수 있다고 표시된 화장실', '근처 휠체어 화장실']]
  };
  // 더 보기: 기관·서비스가 직접 여는 공개 화면
  var Y = ['유튜브 한국 주간 인기곡', 'YouTube Charts', 'https://charts.youtube.com/charts/TopSongs/kr/weekly'], M = ['멜론 차트', '멜론', 'https://www.melon.com/chart/index.htm'],
    F = ['전국 축제 달력', '한국관광공사', 'https://korean.visitkorea.or.kr/kfes/list/wntyFstvlList.do'], C = ['전시·공연 찾기', '문화포털', 'https://www.culture.go.kr/'], B = ['어제 많이 본 영화', '영화진흥위원회', 'https://www.kobis.or.kr/kobis/business/stat/boxs/findDailyBoxOfficeList.do'],
    G = ['지금 많이 찾는 말', 'Google 트렌드', 'https://trends.google.co.kr/trending?geo=KR'], S = ['스포티파이 한국 주간 순위', 'Spotify Charts · 로그인이 필요할 수 있음', 'https://charts.spotify.com/charts/view/regional-kr-weekly/latest'];
  var LINKS = {
    all: [Y, G, B, F], kid: [['어린이용 유튜브', 'YouTube Kids', 'https://www.youtubekids.com/'], ['어린이청소년도서관', '국립어린이청소년도서관', 'https://www.nlcy.go.kr/'], F],
    teen: [Y, ['청소년 활동 찾기', '청소년활동정보서비스', 'https://www.youth.go.kr/'], B], young: [Y, S, C, G], mid: [M, C, B, F], old: [M, F, C]
  };

  function days(a, b) { return Math.round((new Date(b + 'T00:00') - new Date(a + 'T00:00')) / 864e5); }
  function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  /** 행사 고르기: 끝난 것은 빼고, 나이대에 맞는 것, 가까운 것과 곧 하는 것 먼저.
   *  opt: { age, p(지금 보는 곳 · 한국일 때만 거리를 씀), now, freeOnly } */
  function eventsFor(list, opt) {
    var t = ymd(opt.now || new Date()), near = opt.p && FS.inKorea(opt.p) ? opt.p : null;
    return (list || []).filter(function (e) { return e.e >= t && (!opt.age || opt.age === 'all' || e.age.indexOf(opt.age) >= 0) && (!opt.freeOnly || e.fee === '무료'); })
      .map(function (e) {
        var d = near ? FS.haversine(near, { lat: e.la, lon: e.lo }) : null, wait = Math.max(0, days(t, e.s)), long = days(e.s, e.e) > 120;
        return { e: e, d: d, wait: wait, long: long, when: wait === 0 ? (e.e === t ? '오늘까지' : '지금 하는 중') : wait === 1 ? '내일부터' : wait + '일 뒤', s: (d == null ? 0 : d / 50000) + wait / 10 + (long ? 1.5 : 0) };
      }).sort(function (a, b) { return a.s - b.s; });
  }
  /** 나이대 행사가 3건보다 적으면 누구나 갈 수 있는 행사를 뒤에 붙임. 18세 이상 행사는 아이·청소년에게 붙이지 않음 */
  function fillEvents(list, opt) {
    var a = eventsFor(list, opt); if (a.length >= 3 || !opt.age || opt.age === 'all') return { list: a, own: a.length };
    var more = eventsFor(list, Object.assign({}, opt, { age: 'all' })).filter(function (x) {
      var m = /(\d+)\s*(세|살)/.exec(x.e.lim || ''), low = m ? +m[1] : 0;
      return !a.some(function (y) { return y.e === x.e; }) && !(opt.age === 'kid' && low >= 8) && !(opt.age === 'teen' && low >= 18); }).slice(0, 5);
    return { list: a.concat(more), own: a.length };
  }
  /** 노래·영상: 아이와 볼 때는 「자극적인 가사」 표시가 붙은 것을 뺌 */
  function songsFor(rows, age) { return (rows || []).filter(function (r) { return age !== 'kid' || !r[4]; }); }

  // 해돋이·해넘이로 알려진 바닷가(입장료 없는 곳을 직접 고름. 좌표는 오픈스트리트맵 2026-12-29) — v0.7.7
  var SUNS = [
    ['정동진해변', '강원 강릉', 37.69765, 129.02536, 'rise'],
    ['경포해변', '강원 강릉', 37.80447, 128.90529, 'rise'],
    ['속초해수욕장', '강원 속초', 38.18813, 128.60566, 'rise'],
    ['추암해변', '강원 동해', 37.47854, 129.15689, 'rise'],
    ['호미곶 해맞이광장', '경북 포항', 36.07602, 129.56602, 'rise'],
    ['문무대왕릉 앞 바다', '경북 경주', 35.73812, 129.48687, 'rise'],
    ['간절곶', '울산 울주', 35.35921, 129.36178, 'rise'],
    ['해운대해수욕장', '부산', 35.15928, 129.1586, 'rise'],
    ['광안리해수욕장', '부산', 35.15088, 129.11678, 'rise'],
    ['다대포해수욕장', '부산', 35.04819, 128.96601, 'set'],
    ['을왕리해수욕장', '인천', 37.44692, 126.37236, 'set'],
    ['꽃지해수욕장', '충남 태안', 36.4871, 126.33554, 'set'],
    ['대천해수욕장', '충남 보령', 36.31133, 126.51272, 'set'],
    ['변산해수욕장', '전북 부안', 35.68031, 126.53112, 'set'],
    ['땅끝마을', '전남 해남', 34.29843, 126.52938, 'both']];
  /** 볼 만한 곳을 가까운 순서로. kind: 'rise' | 'set' */
  function sunSpots(p, kind) {
    return SUNS.filter(function (x) { return x[4] === kind || x[4] === 'both'; }).map(function (x) { var q = { lat: x[2], lon: x[3] }; return { n: x[0], at: x[1], lat: x[2], lon: x[3], d: FS.haversine(p, q) }; }).sort(function (a, b) { return a.d - b.d; });
  }
  /** 방위각 → 여덟 방향 */
  function dirKo(az) { return ['북', '북동', '동', '남동', '남', '남서', '서', '북서'][Math.round(az / 45) % 8]; }

  /** 나만의 템플릿 검사(백업 파일에서 온 것도 같은 검사를 거침). 쓸 수 없으면 null */
  function cleanSet(x, modes) {
    if (!x || typeof x !== 'object' || typeof x.n !== 'string' || !x.n.trim()) return null;
    var f = {}; ['openNow', 'open24', 'wheelchair', 'freeOnly'].forEach(function (k) { if (x.f && x.f[k]) f[k] = true; });
    return { n: x.n.trim().slice(0, 16), p: typeof x.p === 'string' ? x.p.trim().slice(0, 40) : '', m: modes.indexOf(x.m) >= 0 ? x.m : 'basic',
      c: (Array.isArray(x.c) ? x.c : []).filter(function (c, i, a) { return FS.CATS[c] && c !== 'cctv' && a.indexOf(c) === i; }), f: f };
  }
  /** 같은 이름이면 바꿔 넣음. 20개까지 */
  function putSet(list, x) {
    var i = list.map(function (y) { return y.n; }).indexOf(x.n), out = list.slice();
    if (i >= 0) out[i] = x; else if (out.length >= 20) return null; else out.push(x);
    return out;
  }
  root.FSTrend = { AGES: AGES, PLAY: PLAY, LINKS: LINKS, eventsFor: eventsFor, fillEvents: fillEvents, songsFor: songsFor, cleanSet: cleanSet, putSet: putSet, SUNS: SUNS, sunSpots: sunSpots, dirKo: dirKo };
})(typeof window !== 'undefined' ? window : this);
