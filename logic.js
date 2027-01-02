/* 쉼표지도(FreeSpot) 공통 로직 — 앱과 시뮬레이션이 같은 파일을 씁니다.
 * 화면·네트워크와 떨어진 순수 함수만 둡니다(시험하기 쉽게).
 * 버전: logic v0.2 (설계값 PARAMS_V01 + 시뮬레이션 보정값 PARAMS)
 */
(function (root) {
  'use strict';

  // ───────────────────────── 분류 ─────────────────────────
  var CATS = {
    parking:     { ko: '주차장',   icon: 'P',  color: '#2563eb' },
    toilet:      { ko: '화장실',   icon: 'WC', color: '#059669' },
    lodging:     { ko: '숙박·쉼터', icon: '숙', color: '#7c3aed' },
    water:       { ko: '식수',     icon: '水', color: '#0ea5e9' },
    convenience: { ko: '편의점',   icon: '편', color: '#0891b2' },
    mart:        { ko: '대형마트', icon: '마', color: '#be123c' },
    food:        { ko: '음식',     icon: '식', color: '#ea580c' },
    spot:        { ko: '풍경·쉴 곳', icon: '쉼', color: '#4d7c0f' },
    wash:        { ko: '씻을 곳',  icon: '浴', color: '#0369a1' },
    cctv:        { ko: 'CCTV',     icon: '◉',  color: '#475569' }
  };

  var FEE_KO = { free: '무료', paid: '유료', mixed: '일부 유료', unknown: '요금 모름', na: '' };
  var OWNER_KO = { gov: '관공서', public: '공용', building: '건물', private: '개인·민간', unknown: '' };
  var ACCESS_KO = { public: '누구나', customers: '이용객만', private: '출입 제한', unknown: '' };

  // 처음 설계값(v0.1). 시뮬레이션 보정 결과는 아래 PARAMS 에 덮어씀(docs/04_테스트_보고서.md).
  var PARAMS_V01 = {
    dedupRadius: { parking: 60, toilet: 25, lodging: 60, water: 15, convenience: 30, mart: 80, food: 25, cctv: 8, spot: 50, wash: 20 },
    nameSimThreshold: 0.6,
    nearRatio: 0.35,
    radiusSteps: [800, 2000, 5000, 15000],
    minResults: 5,
    requeryDistance: 300,
    requeryMinSec: 60,
    cctvSafetyRadius: 120,
    comboToiletRadius: 300,
    comboStoreRadius: 1000,
    weights: { dist: 1.0, free: 0.35, open: 0.3, conf: 0.2, pub: 0.15, safety: 0.1 },
    unknownFeePenalty: 0.15,
    closedPenalty: 0.9,
    // v0.2 에서 새로 생긴 값(v0.1 에선 없던 것과 같은 효과가 나게 둠)
    urgentDist: 1, safeDist: 1, doubtShare: 0, doubtMinKnown: 8,
    driveSpeedKmh: 999, driveRadiusStep: 1
  };
  function cloneParams(p) { return JSON.parse(JSON.stringify(p)); }
  // v0.2 보정값: 2026-12-17 시뮬레이션 격자 탐색 122조합(tests/sim_results.json), 처음 보는 세계에서 재검증
  var PARAMS = cloneParams(PARAMS_V01);
  PARAMS.dedupRadius = { parking: 120, toilet: 50, lodging: 120, water: 30, convenience: 60, mart: 160, food: 50, cctv: 16, spot: 100, wash: 40 };
  PARAMS.nameSimThreshold = 0.45; PARAMS.nearRatio = 0.25;
  PARAMS.weights.open = 0.5; PARAMS.comboToiletRadius = 450;
  PARAMS.urgentDist = 2; PARAMS.safeDist = 1.5; PARAMS.doubtShare = 0.35;
  PARAMS.requeryDistance = 400; PARAMS.requeryMinSec = 90; PARAMS.driveSpeedKmh = 30; PARAMS.driveRadiusStep = 1;

  // ───────────────────────── 기본 계산 ─────────────────────────
  function toRad(d) { return d * Math.PI / 180; }
  function haversine(a, b) { // m
    var R = 6371000;
    var dLat = toRad(b.lat - a.lat), dLon = toRad(b.lon - a.lon);
    var s = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
  }
  function fmtDist(m) { return m < 1000 ? Math.round(m) + 'm' : (m / 1000).toFixed(m < 10000 ? 1 : 0) + 'km'; }
  /** 원에 걸치는 칸 이름들(1도를 per 칸으로 나눔). 「위도칸_경도칸」 */
  function cellsIn(p, R, per) {
    var dy = R / 111000, dx = R / (111000 * Math.cos(p.lat * Math.PI / 180)), f = function (v) { return Math.floor(v * per + 1e-9); }, out = [];
    for (var a = f(p.lat - dy); a <= f(p.lat + dy); a++) for (var b = f(p.lon - dx); b <= f(p.lon + dx); b++) out.push(a + '_' + b);
    return out;
  }
  /** 지도에서 바로 열리는 주소: 한국은 카카오맵, 해외는 구글 지도 — v0.8.5 */
  function mapLink(p) { var c = p.lat.toFixed(5) + ',' + p.lon.toFixed(5); return inKorea(p) ? 'https://map.kakao.com/link/map/' + c : 'https://www.google.com/maps?q=' + c; }
  /** 위치 보내는 글. o: { say, p, addr, acc, clock }. p 가 없으면 한마디만 */
  function meText(o) {
    var a = [String(o.say || '').trim() || (o.p ? '저 지금 여기 있어요' : '')];
    if (o.p) { if (o.addr) a.push('📍 ' + o.addr + ' 근처'); a.push((o.acc > 100 ? '대략적인 위치 · ' : '') + '오차 약 ' + fmtDist(o.acc || 0) + ' · ' + o.clock + ' 기준'); a.push(mapLink(o.p)); }
    return a.filter(Boolean).join('\n');
  }
  /** 문자 앱에 글을 채워 여는 주소. 아이폰만 형식이 다름. 보내기는 사람이 누름 */
  function smsHref(text, ios) { return 'sms:' + (ios ? '&' : '?') + 'body=' + encodeURIComponent(text); }
  /** 받아 둔 해외 도시 이름이면 그 중심(지명 서버를 안 거침). 「도쿄」처럼 앞부분만 적어 여럿이면 null */
  var CITY_ALIAS = { '제주': '제주시', '제주도': '제주시', '해운대': '부산해운대', '경포대': '강릉경포', '성산일출봉': '제주성산', '만리포': '태안만리포', '전주': '전주한옥마을', '증도': '신안증도', '대천': '보령대천', '대천해수욕장': '보령대천', '홍대입구': '홍대', '차이나타운': '인천차이나타운', '울릉': '울릉도',
    '괌': '괌투몬', '사이판': '사이판가라판', '하와이': '호놀룰루', '와이키키': '호놀룰루', '카파도키아': '괴레메', 'LA': '로스앤젤레스', '엘에이': '로스앤젤레스', '베니스': '베네치아', '비엔나': '빈', '푸켓': '푸껫파통', '푸껫': '푸껫파통',
    '호치민': '호찌민', '나짱': '나트랑', '싱가폴': '싱가포르', '발리': '발리쿠타', '코사무이': '꼬사무이', '연길': '옌지', '장가계': '장자제', '서안': '시안', '후지산': '가와구치코', '터키이스탄불': '이스탄불', '융프라우': '인터라켄',
    '라스베가스': '라스베이거스', '라스베거스': '라스베이거스', '씨애틀': '시애틀', '벤쿠버': '밴쿠버', '멜번': '멜버른', '퀸즈타운': '퀸스타운', '플로렌스': '피렌체', '밀란': '밀라노', '바로셀로나': '바르셀로나', '세비아': '세비야', '짤츠부르크': '잘츠부르크', '쮜리히': '취리히', '두브로브닉': '두브로브니크', '암스텔담': '암스테르담', '레이카비크': '레이캬비크', '에딘버러': '에든버러', '프라그': '프라하', '상해': '상하이', '북경': '베이징', '대련': '다롄', '울란바타르': '울란바토르', '울란바트르': '울란바토르', '싸이판': '사이판가라판', '사마르칸드': '사마르칸트', '타쉬켄트': '타슈켄트', '쿠알라룸프르': '쿠알라룸푸르', '랑카위섬': '랑카위' };
  function cityOf(text, list) {
    var q = String(text || '').replace(/\s+/g, ''); q = CITY_ALIAS[q.toUpperCase()] || q; var over = (list || []).filter(function (b) { return b.cc && b.cc !== 'KR'; });
    var hit = (list || []).filter(function (b) { return b.name === q; }); /* 국내 묶음은 이름이 똑같을 때만(v0.8.3) */ if (!hit.length && q.length > 1) hit = over.filter(function (b) { return b.name.indexOf(q) === 0; });
    return hit.length === 1 ? { lat: hit[0].lat, lon: hit[0].lon } : null;
  }
  /** 그 자리가 지금 밤인가(해가 지평선 아래 6도보다 낮음). 지도 「자동」에 씀 — v0.7 */
  function isNight(p, when) {
    var d = when || new Date(), rad = Math.PI / 180, day = (d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5;
    var dec = -23.44 * Math.cos(2 * Math.PI * (day + 10) / 365.25) * rad, B = 2 * Math.PI * (day - 81) / 364, eq = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
    var h = ((d.getUTCHours() * 60 + d.getUTCMinutes() + eq + p.lon * 4) / 4 - 180) * rad;
    return Math.asin(Math.sin(p.lat * rad) * Math.sin(dec) + Math.cos(p.lat * rad) * Math.cos(dec) * Math.cos(h)) / rad < -6;
  }
  /** 해 뜨고 지는 시각과 방향(현지 날짜 y·m·d 기준, 인터넷 없이 계산). 해가 안 뜨거나 안 지는 날은 null — v0.7.7 */
  function sunTimes(p, y, m, d) {
    var R = Math.PI / 180, h0 = -0.833 * R, la = p.lat * R;
    function at(t) { // 그 순간 해의 적위와 균시차(분)
      var n = (t - Date.UTC(2000, 0, 1, 12)) / 864e5, L = 280.46 + 0.9856474 * n, g = (357.528 + 0.9856003 * n) * R, lam = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R, ep = 23.439 * R;
      var ra = Math.atan2(Math.cos(ep) * Math.sin(lam), Math.cos(lam)) / R, e = ((L - ra) % 360 + 540) % 360 - 180;
      return { dec: Math.asin(Math.sin(ep) * Math.sin(lam)), eq: e * 4 };
    }
    function edge(dir) {
      var t = Date.UTC(y, m - 1, d, 12) - p.lon * 240000, s, c;
      for (var i = 0; i < 4; i++) {
        s = at(t); c = (Math.sin(h0) - Math.sin(la) * Math.sin(s.dec)) / (Math.cos(la) * Math.cos(s.dec)); if (Math.abs(c) > 1) return null;
        t = Date.UTC(y, m - 1, d, 12) - (p.lon * 4 + s.eq) * 60000 + dir * Math.acos(c) / R * 240000;
      }
      var az = Math.acos(Math.max(-1, Math.min(1, (Math.sin(s.dec) - Math.sin(la) * Math.sin(h0)) / (Math.cos(la) * Math.cos(h0))))) / R;
      return { t: new Date(Math.round(t / 60000) * 60000), az: dir < 0 ? az : 360 - az };
    }
    var a = edge(-1), b = edge(1); return a && b ? { rise: a, set: b } : null;
  }
  function inKorea(p) {
    if (!(p.lat > 33 && p.lat < 38.9 && p.lon > 124.5 && p.lon < 131.95)) return false;
    // v0.5: 네모 안에 들어오던 일본 땅(대마도·이키·규슈·야마구치)은 뺌
    return !((p.lat < 34.95 && p.lon > 128.95) || (p.lat < 36 && p.lon > 129.75));
  }

  // ───────────────────────── 영업시간 ─────────────────────────
  var DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  function hm(s) { var p = s.split(':'); return (+p[0]) * 60 + (+p[1] || 0); }
  function dayInRange(spec, d) { // spec "Mo-Fr" / "Sa" / "Mo,We"
    return spec.split(',').some(function (part) {
      var r = part.trim().split('-');
      var a = DAYS.indexOf(r[0]), b = DAYS.indexOf(r[1] || r[0]);
      if (a < 0 || b < 0) return false;
      return a <= b ? (d >= a && d <= b) : (d >= a || d <= b);
    });
  }
  /** 열림 여부: true/false, 해석 못 하면 null */
  function isOpenAt(hours, date) {
    if (!hours) return null;
    var h = String(hours).trim();
    if (/^24\/7$|^24시간$|^상시$|^연중무휴\s*24/.test(h)) return true;
    var day = date.getDay(), min = date.getHours() * 60 + date.getMinutes();
    var prevDay = (day + 6) % 7;
    var rules = h.split(';').map(function (x) { return x.trim(); }).filter(Boolean);
    // 뒤 규칙이 같은 날을 다시 적으면 뒤 규칙이 이김(「Mo-Su 09:00-22:00; Su 10:00-18:00」). 날이 똑같이 적혔으면 이어 적은 것으로 보고 합침
    var today = null, tSpec = null, spill = null, sSpec = null, any = false, ask = false;
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if (/^PH\b/.test(r)) continue; // 공휴일 규칙은 무시
      var m = r.match(/^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?,?)+)?\s*(.*)$/);
      if (!m) continue;
      var daySpec = m[1] ? m[1].replace(/,$/, '') : 'Mo-Su', onDay = dayInRange(daySpec, day), onPrev = dayInRange(daySpec, prevDay);
      var times = m[2].trim();
      if (times === '확인 필요') { if (onDay) ask = true; continue; }
      if (times === 'off' || times === 'closed') {
        if (onPrev) { spill = false; sSpec = null; }
        if (onDay) { today = false; tSpec = null; any = true; }
        continue;
      }
      var ranges = times.split(',');
      var okRange = ranges.every(function (t) { return /^\d{1,2}:\d{2}-\d{1,2}:\d{2}\+?$/.test(t.trim()); });
      if (!okRange) continue;
      any = true;
      var tHit = false, sHit = false;
      ranges.forEach(function (t) {
        var p = t.trim().replace('+', '').split('-');
        var s = hm(p[0]), e = hm(p[1]);
        if (e === s) tHit = true;
        else if (e < s) { if (min >= s) tHit = true; if (min < e) sHit = true; } // 자정 넘김(예: 22:00-06:00)
        else if (min >= s && min < e) tHit = true;
      });
      if (onDay) { today = tSpec === daySpec ? today || tHit : tHit; tSpec = daySpec; }
      if (onPrev) { spill = sSpec === daySpec ? spill || sHit : sHit; sSpec = daySpec; }
    }
    if (today || spill) return true;
    return !any || (ask && today === null) ? null : false;
  }
  /** 화면에 보여 줄 영업시간: 요일을 한글로 */
  function hoursKo(h) {
    var K = { Mo: '월', Tu: '화', We: '수', Th: '목', Fr: '금', Sa: '토', Su: '일', PH: '공휴일' };
    return String(h || '').replace(/24\/7/g, '24시간').replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, function (x) { return K[x]; }).replace(/\b(off|closed)\b/g, '쉼').replace(/;\s*/g, ' · ');
  }
  function is24h(hours) {
    return !!hours && /^(24\/7|24시간|상시|Mo-Su 00:00-24:00|00:00-24:00)$/.test(String(hours).trim());
  }

  // ───────────────────────── 이름 비교 ─────────────────────────
  function normName(s) {
    return String(s || '').toLowerCase()
      .replace(/\(.*?\)|\[.*?\]/g, '')
      .replace(/공영|노외|노상|부설|주차장|공중|개방|화장실|toilets?|parking|무료|유료|제\d+|\d+호?/g, '')
      .replace(/[\s·\-_.,]/g, '');
  }
  function bigrams(s) { var o = []; for (var i = 0; i < s.length - 1; i++) o.push(s.substr(i, 2)); return o; }
  function nameSim(a, b) {
    var x = normName(a), y = normName(b);
    if (!x || !y) return 0.5; // 이름 없는 쪽이 있으면 중립
    if (x === y) return 1;
    if (x.indexOf(y) >= 0 || y.indexOf(x) >= 0) return 0.85;
    var A = bigrams(x), B = bigrams(y);
    if (!A.length || !B.length) return 0;
    var hit = 0, used = {};
    A.forEach(function (g) { for (var j = 0; j < B.length; j++) if (!used[j] && B[j] === g) { used[j] = 1; hit++; break; } });
    return 2 * hit / (A.length + B.length);
  }

  // ───────────────────────── 공통 항목 만들기 ─────────────────────────
  var GOV_RE = /시청|구청|군청|도청|청사|주민센터|행정복지센터|읍사무소|면사무소|동사무소|보건소|경찰서|소방서|우체국|도서관|체육관|문화회관|city ?hall|town ?hall/i;
  var PUBLIC_RE = /공영|공원|휴게소|해수욕장|체육공원|생태공원|둔치|광장|관광지|등산로|공용|public/i;

  function makeItem(o) {
    return {
      id: o.id, src: o.src || 'osm', srcs: [o.src || 'osm'], cat: o.cat, sub: o.sub || '',
      name: o.name || '', lat: +o.lat, lon: +o.lon,
      fee: o.fee || 'unknown', feeInferred: !!o.feeInferred, feeText: o.feeText || '',
      access: o.access || 'unknown', owner: o.owner || 'unknown',
      hours: o.hours || '', wheelchair: o.wheelchair || '', capacity: o.capacity || null,
      extra: o.extra || {}, updated: o.updated || null, conflict: false, reports: []
    };
  }

  function ownerFromName(name, fallback) {
    if (GOV_RE.test(name || '')) return 'gov';
    if (PUBLIC_RE.test(name || '')) return 'public';
    return fallback || 'unknown';
  }

  /** OpenStreetMap(Overpass) 요소 → 공통 항목 */
  function classifyOsm(el) {
    var t = el.tags || {};
    var lat = el.lat != null ? el.lat : (el.center && el.center.lat);
    var lon = el.lon != null ? el.lon : (el.center && el.center.lon);
    if (lat == null || lon == null) return null;
    var cat = null, sub = '';
    if (t.amenity === 'parking') { cat = 'parking'; sub = t.parking || ''; }
    else if (t.amenity === 'toilets') cat = 'toilet';
    else if (t.man_made === 'surveillance' || t.highway === 'speed_camera') { cat = 'cctv'; sub = t['surveillance:type'] || t.surveillance || ''; }
    else if (/^(camp_site|caravan_site|hostel|hotel|motel|guest_house|alpine_hut|wilderness_hut|apartment)$/.test(t.tourism || '')) { cat = 'lodging'; sub = t.tourism; }
    else if (t.amenity === 'shelter' && t.shelter_type !== 'public_transport') { cat = 'lodging'; sub = 'shelter'; }
    else if (t.amenity === 'drinking_water' || t.amenity === 'water_point') cat = 'water';
    else if (t.shop === 'convenience') cat = 'convenience';
    else if (/^(supermarket|department_store|wholesale|mall)$/.test(t.shop || '')) { cat = 'mart'; sub = t.shop; }
    else if (/^(restaurant|fast_food|cafe|food_court)$/.test(t.amenity || '')) { cat = 'food'; sub = t.amenity; }
    // v0.4 풍경·쉴 곳 / 씻을 곳 (국립공원처럼 넓은 면은 가운데 점이 산속이라 뺌)
    else if (t.tourism === 'viewpoint') { cat = 'spot'; sub = 'viewpoint'; }
    else if (t.natural === 'beach') { cat = 'spot'; sub = 'beach'; }
    else if (t.amenity === 'library') { cat = 'spot'; sub = 'library'; }
    else if (/^(museum|gallery)$/.test(t.tourism || '')) { cat = 'spot'; sub = 'museum'; }
    else if (/^(park|garden)$/.test(t.leisure || '')) { cat = 'spot'; sub = t.leisure; }
    else if (t.amenity === 'place_of_worship' && t.religion === 'buddhist') { cat = 'spot'; sub = 'temple'; }
    else if (/^(public_bath|shower)$/.test(t.amenity || '')) { cat = 'wash'; sub = t.amenity; }
    else if (t.shop === 'laundry') { cat = 'wash'; sub = 'laundry'; }
    if (!cat) return null;
    if (cat === 'parking' && (t.parking === 'garage_boxes' || t.access === 'no')) { /* 개인 차고는 비공개로 */ }

    var name = t['name:ko'] || t.name || t['name:en'] || '';
    // 요금
    var fee = 'unknown', inferred = false, feeTxt = t.fee || t.charge || '';
    var f = String(t.fee || '').toLowerCase();
    if (f === 'no' || f === 'free') fee = 'free';
    else if (f === 'yes') fee = 'paid';
    else if (f && f !== 'unknown') fee = 'mixed';
    else if (t.charge) fee = 'paid';
    if (/^(food|convenience|mart|cctv)$/.test(cat)) fee = 'na';
    if (fee === 'unknown' && cat === 'lodging' && /^(shelter|wilderness_hut)$/.test(sub)) { fee = 'free'; inferred = true; }
    if (fee === 'unknown' && cat === 'water') { fee = 'free'; inferred = true; }
    if (fee === 'unknown' && cat === 'spot' && /^(viewpoint|beach|park|library)$/.test(sub)) { fee = 'free'; inferred = true; }
    if (fee === 'unknown' && cat === 'wash' && /^(public_bath|laundry)$/.test(sub)) { fee = 'paid'; inferred = true; }
    // 출입
    var a = String(t.access || '').toLowerCase(), access = 'unknown';
    if (a === 'yes' || a === 'permissive' || a === 'public') access = 'public';
    else if (a === 'customers' || a === 'destination' || a === 'delivery') access = 'customers';
    else if (a === 'private' || a === 'no' || a === 'residents' || a === 'permit') access = 'private';
    // 운영 주체
    var ot = String(t['operator:type'] || '').toLowerCase(), owner = 'unknown';
    if (/government|public|municipal|community/.test(ot)) owner = ot === 'government' ? 'gov' : 'public';
    else if (/private|business/.test(ot)) owner = 'private';
    if (owner === 'unknown' && cat === 'parking' && /multi-storey|underground|rooftop/.test(t.parking || '')) owner = 'building';
    if (owner === 'unknown' && cat === 'toilet' && /indoor|building/.test(t.location || '')) owner = 'building';
    owner = owner === 'unknown' ? ownerFromName(name + ' ' + (t.operator || ''), 'unknown') : owner;

    var extra = {};
    if (t.changing_table === 'yes' || t.diaper === 'yes') extra.diaper = true;
    if (t.unisex === 'yes') extra.unisex = true;
    if (t['toilets:disposal']) extra.disposal = t['toilets:disposal'];
    if (t.supervised === 'yes') extra.supervised = true;
    if (t.toilets === 'yes') extra.toilets = true;
    if (t.drinking_water === 'yes') extra.water = true;
    if (t.shower === 'yes' || t.showers === 'yes') extra.shower = true;
    if (t.power_supply === 'yes') extra.power = true;
    if (t['name:en'] && t['name:en'] !== name) extra.en = t['name:en'];
    if (t.name && t.name !== name) extra.org = t.name; // 한국어 이름이 따로 있는 외국 장소의 현지 이름
    if (t.operator) extra.operator = t.operator;
    if (t.phone || t['contact:phone']) extra.phone = t.phone || t['contact:phone'];
    if (t.website || t['contact:website']) extra.web = t.website || t['contact:website'];
    if (t.maxstay) extra.maxstay = t.maxstay;
    if (cat === 'cctv') extra.cams = +(t['camera:count'] || 1) || 1;

    return makeItem({
      id: 'osm:' + el.type + '/' + el.id, src: 'osm', cat: cat, sub: sub, name: name, lat: lat, lon: lon,
      fee: fee, feeInferred: inferred, feeText: feeTxt, access: access, owner: owner,
      hours: t.opening_hours || '', wheelchair: t.wheelchair || '', capacity: t.capacity ? +t.capacity : null,
      extra: extra, updated: el.timestamp || null
    });
  }

  // ───────────────────────── 한국 공공데이터(CSV) ─────────────────────────
  function pick(row, keys) { // 머리글 이름이 조금 달라도 찾기
    var ks = Object.keys(row);
    for (var i = 0; i < keys.length; i++) {
      for (var j = 0; j < ks.length; j++) if (ks[j].replace(/\s/g, '').indexOf(keys[i]) >= 0) {
        var v = row[ks[j]]; if (v != null && String(v).trim() !== '') return String(v).trim();
      }
    }
    return '';
  }
  function timeHHMM(s) {
    s = String(s || '').replace(/[^0-9:]/g, '');
    if (!s) return '';
    if (s.indexOf(':') < 0) s = s.padStart(4, '0').replace(/(\d\d)(\d\d)$/, '$1:$2');
    var p = s.split(':'); return String(+p[0]).padStart(2, '0') + ':' + (p[1] || '00').padStart(2, '0');
  }
  function krHours(start, end, daySpec) {
    var s = timeHHMM(start), e = timeHHMM(end);
    if (!s || !e) return '';
    if ((s === '00:00' && (e === '00:00' || e === '23:59' || e === '24:00'))) return daySpec === 'Mo-Su' ? '24/7' : daySpec + ' 00:00-24:00';
    if (e === '24:00') e = '24:00';
    return daySpec + ' ' + s + '-' + e;
  }
  /** 그날 문을 여는 쉼터 이름. season: cold(한파) · hot(무더위) · both. 운영 기간(한파 11/15~3/15, 무더위 5/15~9/30)이 아니면 빈칸 — v0.9 */
  function shelterNow(season, when) {
    var md = (when.getMonth() + 1) * 100 + when.getDate();
    if ((md >= 1115 || md <= 315) && season !== 'hot') return '한파쉼터';
    if (md >= 515 && md <= 930 && season !== 'cold') return '무더위쉼터';
    return '';
  }
  /** 우리나라 공휴일(양력 고정 + 2026~2027 음력·대체공휴일). 해가 바뀌면 KR_HOLI 에 음력·대체공휴일을 더할 것 — v0.9.7 */
  var KR_FIX = [101, 301, 501, 505, 606, 717, 815, 1003, 1009, 1225], KR_HOLI = { 2027: [206, 207, 208, 209, 503, 513, 719, 816, 914, 915, 916, 1004, 1011, 1227] };
  function krHoliday(d) { var md = (d.getMonth() + 1) * 100 + d.getDate(); return KR_FIX.indexOf(md) >= 0 || (KR_HOLI[d.getFullYear()] || []).indexOf(md) >= 0; }
  /** 평일 시간만 적힌 국내 장소는 공휴일에 열었다고 말할 수 없음 */
  function holidayShut(it, when) { return /^Mo-Fr [^;]*$/.test(it.hours || '') && krHoliday(when) && inKorea(it) && isOpenAt(it.hours, when) === true; }
  /** 여는 시간이 안 적힌 은행·주민센터 쉼터는 밤과 주말에 닫혀 있기 쉬움 */
  function shelterMaybeShut(it, when) {
    if (!it.extra.season || it.hours || /스마트|정류|공원|정자|편의점|GS25|세븐일레븐|이마트24|CU/.test(it.name)) return false;
    var h = when.getHours(), d = when.getDay(); return d === 0 || d === 6 || krHoliday(when) || h < 9 || h >= 18;
  }
  function isCamp(it) { return it.cat === 'lodging' && (!!it.extra.camp || /^(camp_site|caravan_site)$|야영|캠핑|카라반|글램핑|휴양림/.test(it.sub)); }
  /** 데이터 종류를 머리글로 알아냄 */
  function detectKrKind(headers) {
    var h = headers.join('|');
    if (/화장실명/.test(h)) return 'toilet';
    if (/주차장명/.test(h)) return 'parking';
    if (/카메라대수|설치목적/.test(h)) return 'cctv';
    if (/야영장|캠핑장|휴양림/.test(h)) return 'lodging';
    if (/(쉼터명|무더위쉼터|대피소명)/.test(h)) return 'lodging';
    return null;
  }
  function fromKrRow(kind, row, idx) {
    var lat = parseFloat(pick(row, ['WGS84위도', '위도', 'lat', 'LAT', 'y좌표']));
    var lon = parseFloat(pick(row, ['WGS84경도', '경도', 'lon', 'LON', 'lng', 'x좌표']));
    if (!(lat > -90 && lat < 90 && lon > -180 && lon < 180) || (!lat && !lon)) return null;
    if (lat > 100 && lon < 90) { var t = lat; lat = lon; lon = t; } // 위·경도 뒤바뀐 행
    var agency = pick(row, ['관리기관명', '관리기관', '운영기관']);
    var addr = pick(row, ['소재지도로명주소', '도로명주소', '소재지지번주소', '지번주소', '주소']);
    var upd = pick(row, ['데이터기준일자', '기준일자']);
    if (kind === 'toilet') {
      var gubun = pick(row, ['구분']);
      var name = pick(row, ['화장실명']);
      var hours = pick(row, ['개방시간상세', '개방시간']);
      if (/24|상시/.test(hours) && !/~|-\s*\d/.test(hours.replace(/24시간/, ''))) hours = '24/7';
      var dis = (+pick(row, ['남성용-장애인용대변기수', '장애인용대변기수']) || 0) + (+pick(row, ['여성용-장애인용대변기수']) || 0);
      var owner = /개방/.test(gubun) ? 'building' : ownerFromName(name + agency, 'public');
      if (/시청|구청|군청|주민센터|행정복지/.test(name)) owner = 'gov';
      var stn = pick(row, ['역안내']); // v0.9.6 역 화장실: 「개찰구 밖: 어디」 또는 「개찰구 안: 어디」
      return makeItem({ id: 'kr:toilet/' + idx + ':' + lat.toFixed(5) + lon.toFixed(5), src: 'kr_public', cat: 'toilet', sub: gubun, name: name,
        lat: lat, lon: lon, fee: 'free', feeInferred: true, access: /^개찰구 안/.test(stn) ? 'customers' : 'public', owner: owner, hours: hours,
        wheelchair: dis > 0 ? 'yes' : '', extra: { addr: addr, operator: agency, station: stn, diaper: /있음|Y/.test(pick(row, ['기저귀교환대유무'])), cctv: /있음|Y/.test(pick(row, ['화장실입구CCTV설치유무', 'CCTV'])) }, updated: upd });
    }
    if (kind === 'parking') {
      var nm = pick(row, ['주차장명']);
      var g = pick(row, ['주차장구분']), ty = pick(row, ['주차장유형']);
      var feeInfo = pick(row, ['요금정보']);
      var fee = /유료.*무료|무료.*유료/.test(feeInfo) ? 'mixed' : /무료/.test(feeInfo) ? 'free' : /혼합/.test(feeInfo) ? 'mixed' : /유료/.test(feeInfo) ? 'paid' : 'unknown';
      var own = /공영/.test(g) ? 'public' : /부설/.test(ty) ? 'building' : /민영/.test(g) ? 'private' : 'unknown';
      if (own === 'public' && GOV_RE.test(nm + agency)) own = 'gov';
      var wd = krHours(pick(row, ['평일운영시작시각']), pick(row, ['평일운영종료시각']), 'Mo-Fr');
      var sa = krHours(pick(row, ['토요일운영시작시각']), pick(row, ['토요일운영종료시각']), 'Sa');
      var su = krHours(pick(row, ['공휴일운영시작시각']), pick(row, ['공휴일운영종료시각']), 'Su');
      // 평일은 시간이 있는데 토·휴일만 00:00-00:00 이면 24시간이 아니라 「운영 안 함」이거나 안 적은 것(전국 자료 약 2천 칸). 열림으로 보여 주지 않음
      var zero = function (a, b) { return timeHHMM(pick(row, [a])) === '00:00' && timeHHMM(pick(row, [b])) === '00:00'; };
      if (wd && !/00:00-24:00/.test(wd)) {
        if (sa && zero('토요일운영시작시각', '토요일운영종료시각')) sa = 'Sa 확인 필요';
        if (su && zero('공휴일운영시작시각', '공휴일운영종료시각')) su = 'Su 확인 필요';
      }
      var hours = [wd, sa, su].filter(Boolean).join('; ');
      if (wd && sa && su && /00:00-24:00/.test(wd + sa + su) && (wd + sa + su).match(/00:00-24:00/g).length === 3) hours = '24/7';
      return makeItem({ id: 'kr:parking/' + idx + ':' + lat.toFixed(5) + lon.toFixed(5), src: 'kr_public', cat: 'parking', sub: ty, name: nm,
        lat: lat, lon: lon, fee: fee, feeText: [feeInfo, pick(row, ['주차기본요금']) ? '기본 ' + pick(row, ['주차기본요금']) + '원' : ''].filter(Boolean).join(' · '),
        access: /부설/.test(ty) ? 'customers' : 'public', owner: own, hours: hours, capacity: +pick(row, ['주차구획수']) || null,
        extra: { addr: addr, operator: agency, phone: pick(row, ['전화번호']) }, updated: upd });
    }
    if (kind === 'cctv') {
      return makeItem({ id: 'kr:cctv/' + idx + ':' + lat.toFixed(5) + lon.toFixed(5), src: 'kr_public', cat: 'cctv', sub: pick(row, ['설치목적구분']),
        name: pick(row, ['설치목적구분']) + ' CCTV', lat: lat, lon: lon, fee: 'na', access: 'public', owner: 'gov',
        extra: { cams: +pick(row, ['카메라대수']) || 1, addr: addr, operator: agency }, updated: upd });
    }
    if (kind === 'camp') { // 전국 야영장·휴양림(tools/make_data.py camp)
      var own3 = pick(row, ['사업주체']), nat = own3 === '국립자연휴양림';
      return makeItem({ id: 'kr:camp/' + idx + ':' + lat.toFixed(5) + lon.toFixed(5), src: 'kr_public', cat: 'lodging', sub: pick(row, ['구분']) || '야영장', name: pick(row, ['야영장명']),
        lat: lat, lon: lon, fee: nat ? 'paid' : 'unknown', feeText: nat ? '숲나들e 에서 예약' : '', access: 'public', owner: own3 === '민간' ? 'private' : 'public',
        extra: { addr: addr, phone: pick(row, ['전화번호']), camp: true, winter: pick(row, ['겨울운영']), amen: pick(row, ['시설']), book: /^https?:\/\//.test(row['예약주소'] || '') ? row['예약주소'] : '' }, updated: upd });
    }
    if (kind === 'shelter') { // 누구나 쓰는 한파·무더위 쉼터(tools/make_data.py shelter)
      return makeItem({ id: 'kr:shelter/' + idx + ':' + lat.toFixed(5) + lon.toFixed(5), src: 'kr_public', cat: 'lodging', sub: '쉼터', name: pick(row, ['쉼터명']),
        lat: lat, lon: lon, fee: 'free', access: 'public', owner: ownerFromName(pick(row, ['쉼터명']), 'building'), hours: pick(row, ['개방시간']),
        extra: { addr: addr, operator: agency, season: pick(row, ['쉼터종류']), weekday: pick(row, ['평일시간']) }, updated: upd });
    }
    if (kind === 'tour') { // 한국관광공사 관광지·문화시설(tools/make_data.py tour). 요금·시간은 자료에 없음
      var ts = pick(row, ['종류']), tf = /^(viewpoint|beach|park|library)$/.test(ts), tn = pick(row, ['이름']); // OSM 과 같은 기준으로 무료 추정
      return makeItem({ id: 'kr:tour/' + idx + ':' + lat.toFixed(5) + lon.toFixed(5), src: 'kr_public', cat: ts === 'bath' ? 'wash' : 'spot', sub: ts === 'bath' ? 'public_bath' : ts, name: tn,
        lat: lat, lon: lon, fee: tf && !/타워|케이블카|스카이|스카이워크/.test(tn) ? 'free' : 'unknown', feeInferred: tf, access: 'public', owner: ownerFromName(tn), extra: { addr: addr, tour: true }, updated: upd });
    }
    if (kind === 'lodging') {
      var n2 = pick(row, ['야영장명', '캠핑장명', '휴양림명', '쉼터명', '시설명', '명칭']);
      var feeT = pick(row, ['이용요금', '요금', '입장료']);
      var fee2 = /무료/.test(feeT) ? 'free' : feeT ? 'paid' : 'unknown';
      return makeItem({ id: 'kr:lodging/' + idx + ':' + lat.toFixed(5) + lon.toFixed(5), src: 'kr_public', cat: 'lodging', sub: pick(row, ['구분', '유형']) || 'camp_site', name: n2,
        lat: lat, lon: lon, fee: fee2, feeText: feeT, access: 'public', owner: ownerFromName(n2 + agency, 'public'), extra: { addr: addr, operator: agency, phone: pick(row, ['전화번호']) }, updated: upd });
    }
    return null;
  }

  /** 아주 단순한 CSV 해석(따옴표·쉼표·줄바꿈 처리) */
  function parseCsv(text) {
    var rows = [], row = [], cur = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cur); cur = ''; if (row.some(function (x) { return x !== ''; })) rows.push(row); row = [];
      } else cur += c;
    }
    row.push(cur); if (row.some(function (x) { return x !== ''; })) rows.push(row);
    if (!rows.length) return [];
    var head = rows[0].map(function (h) { return h.replace(/^﻿/, '').trim(); });
    return rows.slice(1).map(function (r) { var o = {}; head.forEach(function (h, k) { o[h] = r[k]; }); return o; });
  }
  function importKrCsv(text) {
    var rows = parseCsv(text);
    if (!rows.length) return { kind: null, items: [], skipped: 0 };
    var kind = detectKrKind(Object.keys(rows[0]));
    if (!kind) return { kind: null, items: [], skipped: rows.length };
    var items = [], skipped = 0;
    rows.forEach(function (r, i) { var it = fromKrRow(kind, r, i); if (it) items.push(it); else skipped++; });
    return { kind: kind, items: items, skipped: skipped };
  }

  // ───────────────────────── 중복 합치기 ─────────────────────────
  var FEE_RANK = { unknown: 0, na: 0, mixed: 1, paid: 2, free: 2 };
  function mergeInto(a, b) {
    b.srcs.forEach(function (s) { if (a.srcs.indexOf(s) < 0) a.srcs.push(s); });
    if (!a.name && b.name) a.name = b.name;
    if (a.fee !== b.fee && FEE_RANK[a.fee] > 0 && FEE_RANK[b.fee] > 0 && !(a.feeInferred || b.feeInferred)) a.conflict = true;
    // 추정이 아닌 값 우선, 그다음 공공데이터 우선
    if ((a.fee === 'unknown' && b.fee !== 'unknown') || (a.feeInferred && !b.feeInferred && b.fee !== 'unknown')) { a.fee = b.fee; a.feeInferred = b.feeInferred; a.feeText = b.feeText || a.feeText; }
    if (a.access === 'unknown') a.access = b.access;
    if (a.owner === 'unknown') a.owner = b.owner;
    if (!a.hours) a.hours = b.hours;
    if (!a.wheelchair) a.wheelchair = b.wheelchair;
    if (!a.capacity) a.capacity = b.capacity;
    var sa = a.extra.station, sb = b.extra.station; // 한 역에 노선이 둘: 두 안내를 모두 남기고, 개찰구 밖에 있는 쪽을 앞에
    if (sb && sa !== sb) { var bIn = inGate(b); if (sa && inGate(a) && !bIn) a.access = b.access; a.extra.station = !sa ? sb : inGate(a) && !bIn ? sb + ' | ' + sa : sa + ' | ' + sb; }
    for (var k in b.extra) if (a.extra[k] == null || a.extra[k] === '') a.extra[k] = b.extra[k];
    a.mergedIds = (a.mergedIds || [a.id]).concat(b.mergedIds || [b.id]);
  }
  /** 띄어쓰기와 괄호만 빼고 같은 이름인지. normName 과 달리 숫자를 남겨 「제1야영장」과 「제2야영장」을 구별 */
  function sameName(a, b) { var f = function (s) { return String(s || '').toLowerCase().replace(/\(.*?\)|\[.*?\]|[\s·\-_.,]/g, ''); }; a = f(a); return a.length >= 3 && a === f(b); }
  function dedupe(items, params) {
    params = params || PARAMS;
    var cell = 0.002, grid = {}, out = [];
    // 공공데이터를 먼저 넣어 대표로 삼음
    var sorted = items.slice().sort(function (x, y) { return (y.src === 'kr_public') - (x.src === 'kr_public'); });
    sorted.forEach(function (it) {
      var gx = Math.floor(it.lat / cell), gy = Math.floor(it.lon / cell);
      var R = params.dedupRadius[it.cat] || 30, hit = null, best = 1e9;
      for (var dx = -1; dx <= 1 && R > 0; dx++) for (var dy = -1; dy <= 1; dy++) {
        var arr = grid[(gx + dx) + ',' + (gy + dy)]; if (!arr) continue;
        arr.forEach(function (o) {
          if (o.cat !== it.cat) return;
          var d = haversine(o, it); var same = it.cat === 'lodging' && d <= 200 && o.src !== it.src && sameName(o.name, it.name); if (d > R && !same) return; // v0.9.5 야영장은 넓어서 출처마다 찍은 자리가 다름
          var sim = nameSim(o.name, it.name), ok;
          if (o.srcs.indexOf(it.src) >= 0) {
            // 같은 출처 안: 이름이 거의 같고 아주 가까울 때만(점·면 이중 등록 등)
            var bothBlank = !normName(o.name) && !normName(it.name);
            ok = (sim >= 0.85 && !bothBlank && d < R * 0.5) || (bothBlank && d < R * 0.2);
          } else {
            ok = sim >= params.nameSimThreshold || d < R * params.nearRatio;
          }
          if ((ok || same) && d < best) { best = d; hit = o; }
        });
      }
      if (hit) mergeInto(hit, it);
      else {
        var c = Object.assign({}, it, { srcs: it.srcs.slice(), extra: Object.assign({}, it.extra) });
        var key = gx + ',' + gy; (grid[key] = grid[key] || []).push(c); out.push(c);
      }
    });
    return out;
  }

  // ───────────────────────── 신뢰도·안심도 ─────────────────────────
  function confidence(it, now) {
    var c = it.src === 'kr_public' ? 0.75 : it.src === 'user' ? 0.5 : 0.6;
    c += Math.min(0.2, 0.1 * (it.srcs.length - 1));
    if (it.fee !== 'unknown' && !it.feeInferred) c += 0.1;
    if (it.hours) c += 0.05;
    if (it.conflict) c -= 0.25;
    if (it.updated && now) {
      var y = (now - new Date(String(it.updated).replace(/\./g, '-')).getTime()) / 3.15e10;
      if (y > 3) c -= 0.1; else if (y > 1.5) c -= 0.05;
    }
    (it.reports || []).forEach(function (r) { c += r.type === 'ok' ? 0.05 : -0.15; });
    return Math.max(0.05, Math.min(0.99, c));
  }
  function buildIndex(items, cat) {
    var g = {}, cell = 0.002;
    items.forEach(function (it) { if (cat && it.cat !== cat) return; var k = Math.floor(it.lat / cell) + ',' + Math.floor(it.lon / cell); (g[k] = g[k] || []).push(it); });
    return { g: g, cell: cell };
  }
  function nearby(index, p, R) {
    var out = [], c = index.cell, gx = Math.floor(p.lat / c), gy = Math.floor(p.lon / c);
    var span = Math.ceil(R / 200) + 1, wide = Math.ceil(R / (222 * Math.max(0.1, Math.cos(toRad(p.lat))))) + 1; // 북쪽일수록 경도 한 칸이 좁음
    for (var dx = -span; dx <= span; dx++) for (var dy = -wide; dy <= wide; dy++) {
      var a = index.g[(gx + dx) + ',' + (gy + dy)]; if (!a) continue;
      a.forEach(function (o) { var d = haversine(p, o); if (d <= R) out.push({ it: o, d: d }); });
    }
    return out.sort(function (a, b) { return a.d - b.d; });
  }
  function safety(it, cctvIndex, params) {
    if (!cctvIndex) return { cams: 0, score: 0 };
    var cams = 0;
    nearby(cctvIndex, it, (params || PARAMS).cctvSafetyRadius).forEach(function (n) { cams += n.it.extra.cams || 1; });
    if (it.extra && it.extra.cctv) cams += 1;
    return { cams: cams, score: Math.min(1, cams / 4) };
  }

  // ───────────────────────── 모드와 순위 ─────────────────────────
  var MODES = {
    basic:  { ko: '기본',       scale: 1500, freeOnly: false, mustOpen: false },
    free:   { ko: '무료만',     scale: 2500, freeOnly: true,  mustOpen: false },
    // v0.2: 급해요는 거리 비중을 키움(시뮬레이션: 먼 24시간 화장실이 가까운 곳을 이겨 헛걸음이 큼)
    urgent: { ko: '급해요',     scale: 400,  freeOnly: false, mustOpen: true, cats: ['toilet'], distKey: 'urgentDist' },
    rest:   { ko: '차박·쉼 세트', scale: 8000, freeOnly: true, mustOpen: false, cats: ['parking'] },
    safe:   { ko: '안심(밤)',   scale: 1500, freeOnly: false, mustOpen: true, safetyBoost: 0.5, distKey: 'safeDist' }
  };

  function evaluate(it, origin, modeKey, ctx) {
    var mode = MODES[modeKey] || MODES.basic, P = ctx.params || PARAMS, W = P.weights;
    var d = haversine(origin, it), why = [], drop = null;
    if (it.access === 'private') drop = '출입 제한';
    if (mode.cats && mode.cats.indexOf(it.cat) < 0) drop = '모드 밖';
    var holi = holidayShut(it, ctx.now || new Date()), open = holi ? null : isOpenAt(it.hours, ctx.now || new Date());
    if (mode.freeOnly && (it.fee === 'paid' || it.fee === 'mixed')) drop = '유료';
    if (mode.freeOnly && it.fee === 'unknown' && ctx.strictFree) drop = '요금 모름';
    if (mode.mustOpen && open === false) drop = '지금 닫힘';
    var s = W.dist * (mode.distKey && P[mode.distKey] || 1) / (1 + d / mode.scale);
    if (it.fee === 'free' && it._doubt) { s += W.free * 0.3; why.push('무료?(이 지역엔 드묾·확인 필요)'); }
    else if (it.fee === 'free') { s += W.free * (it.feeInferred ? 0.7 : 1); why.push(it.feeInferred ? '무료(추정)' : '무료'); }
    else if (it.fee === 'unknown' && it.cat !== 'cctv') s -= P.unknownFeePenalty * (mode.freeOnly ? 2 : 1);
    if (open === true) { s += W.open; why.push(is24h(it.hours) ? '24시간' : '지금 열림'); }
    else if (open === false) { s -= P.closedPenalty; why.push('지금 닫힘'); }
    if (it.extra.season) {
      why.push(shelterNow(it.extra.season, ctx.now || new Date()) || '쉼터'); if (!ctx.cats || ctx.cats.length > 1) s -= 0.35; // 여러 가지를 함께 볼 때 은행·주민센터가 앞을 다 채우지 않게
    }
    if (holi || shelterMaybeShut(it, ctx.now || new Date()) || stationMaybeShut(it, ctx.now || new Date())) { s -= P.closedPenalty; why.push('지금 닫혔을 수 있음'); if (mode.mustOpen) drop = '지금 닫힘'; }
    if (it.extra.winter === 'N' && [11, 0, 1].indexOf((ctx.now || new Date()).getMonth()) >= 0) { s -= P.closedPenalty; why.push('겨울에는 쉬는 곳'); if (mode.mustOpen) drop = '지금 닫힘'; }
    var conf = confidence(it, (ctx.now || new Date()).getTime());
    s += W.conf * conf;
    if (it.owner === 'gov' || it.owner === 'public') { s += W.pub; why.push(OWNER_KO[it.owner]); }
    else if (it.owner === 'building') why.push('건물');
    if (it.extra.station && !it.hours) { var sh = (ctx.now || new Date()).getHours(); if (sh >= 6 && sh < 23) s += W.open * 0.8; } // 열차가 다니는 시간에는 여는 시간을 몰라도 뒤로 밀지 않음
    if (it.access === 'customers') { s -= 0.1; why.push(inGate(it) ? '개찰구 안' : '이용객만'); }
    var sf = safety(it, ctx.cctvIndex, P);
    if (sf.cams) { s += (W.safety + (mode.safetyBoost || 0)) * sf.score; why.push('CCTV ' + sf.cams + '대 근처'); }
    if (it.wheelchair === 'yes') why.push('휠체어 가능');
    if (it.conflict) why.push('정보 엇갈림');
    var last = (it.reports || [])[(it.reports || []).length - 1];
    if (last && last.type === 'gone') { s -= 1.5; why.push('없어졌다고 적은 곳'); }
    return { it: it, d: d, score: s, why: why, drop: drop, open: open, conf: conf, safety: sf };
  }

  /** v0.2: 무료가 드문 지역에서 출처 하나뿐인 「무료」는 틀릴 확률이 큼(기저율 문제) → 확인 필요 표시.
   *  시뮬레이션: 도쿄(실제 무료 5%)에서 OSM 오표기 4%만으로 「무료」 표시의 절반이 틀림. */
  function markFeeDoubt(items, P) {
    var known = {}, free = {};
    items.forEach(function (it) { if (it.fee === 'free' || it.fee === 'paid' || it.fee === 'mixed') { known[it.cat] = (known[it.cat] || 0) + 1; if (it.fee === 'free') free[it.cat] = (free[it.cat] || 0) + 1; } });
    items.forEach(function (it) {
      var k = known[it.cat] || 0, share = k ? (free[it.cat] || 0) / k : 1;
      it._doubt = it.fee === 'free' && !it.feeInferred && it.srcs.length < 2 && k >= (P.doubtMinKnown || 8) && share < (P.doubtShare || 0.2);
    });
  }

  function rank(items, origin, modeKey, ctx) {
    ctx = ctx || {};
    markFeeDoubt(items, ctx.params || PARAMS);
    var cats = ctx.cats; // 사용자가 고른 분류
    var ev = items.filter(function (it) { return it.cat !== 'cctv' && (!cats || cats.indexOf(it.cat) >= 0); })
      .map(function (it) { return evaluate(it, origin, modeKey, ctx); });
    var kept = ev.filter(function (e) { return !e.drop; }).sort(function (a, b) { return b.score - a.score; });
    return { list: kept, dropped: ev.length - kept.length };
  }

  /** 표를 찍고 들어가야 하는 역 화장실 */
  function inGate(it) { return /^개찰구 안/.test((it.extra && it.extra.station) || ''); }
  /** 역은 막차 뒤부터 첫차 전까지(0시 30분~5시) 문을 닫는 곳이 많음. 여는 시간을 모를 때만 */
  function stationMaybeShut(it, now) { var m = now.getHours() * 60 + now.getMinutes(); return !!(it.extra && it.extra.station) && !it.hours && m >= 30 && m < 300; }
  /** 차박·쉼 세트: 무료(또는 요금 모름) 주차 + 가까운 화장실 + 편의점 */
  function restCombos(items, origin, ctx) {
    ctx = ctx || {}; var P = ctx.params || PARAMS, now = ctx.now || new Date();
    markFeeDoubt(items, P);
    var tIdx = buildIndex(items, 'toilet'), sIdx = buildIndex(items.filter(function (i) { return i.cat === 'convenience' || i.cat === 'mart'; }));
    var wIdx = buildIndex(items, 'water');
    var out = [];
    // 휴대폰 계산량을 줄이려고 가까운 주차장 150곳만 따져 봄(시뮬레이션에서 도심 계산이 느렸음)
    var cands = items.filter(function (p) { return p.cat === 'parking' && p.access !== 'private' && p.fee !== 'paid'; })
      .map(function (p) { return { p: p, d: haversine(origin, p) }; }).sort(function (a, b) { return a.d - b.d; }).slice(0, P.comboMaxParking || 150)
      .map(function (x) { return x.p; });
    cands.forEach(function (p) {
      var toilets = nearby(tIdx, p, P.comboToiletRadius).filter(function (n) { return n.it.access !== 'private' && n.it.fee !== 'paid' && !inGate(n.it) && !stationMaybeShut(n.it, now); });
      if (!toilets.length) return;
      var t = toilets[0], tOpen = isOpenAt(t.it.hours, now);
      var store = nearby(sIdx, p, P.comboStoreRadius)[0];
      var water = nearby(wIdx, p, P.comboToiletRadius)[0];
      var sf = safety(p, ctx.cctvIndex, P);
      var d = haversine(origin, p);
      var s = 1 / (1 + d / 8000) + (p.fee === 'free' ? (p._doubt ? 0.15 : 0.5) : 0) + (1 - t.d / P.comboToiletRadius) * 0.4 +
        (tOpen === true ? 0.3 : tOpen === false ? -0.4 : 0) + (store ? 0.25 * (1 - store.d / P.comboStoreRadius) : 0) +
        (water ? 0.1 : 0) + 0.2 * sf.score + (p.owner === 'gov' || p.owner === 'public' ? 0.15 : 0);
      var why = [p.fee === 'free' ? (p._doubt ? '무료?(확인 필요)' : '무료 주차') : '주차 요금 모름', '화장실 ' + fmtDist(t.d) + (tOpen === true ? '(열림)' : tOpen === false ? '(닫힘)' : '')];
      if (store) why.push((store.it.cat === 'mart' ? '마트 ' : '편의점 ') + fmtDist(store.d));
      if (water) why.push('식수 ' + fmtDist(water.d));
      if (sf.cams) why.push('CCTV ' + sf.cams + '대');
      out.push({ it: p, d: d, score: s, why: why, toilet: t, store: store, water: water, safety: sf });
    });
    if (ctx.camps) out = out.concat(campSets(items, origin, ctx, tIdx, sIdx, P, now));
    return out.sort(function (a, b) { return b.score - a.score; });
  }
  /** 쉼 세트에 넣을 야영장(v0.9.2): 유료로 알려진 곳·겨울에 쉬는 곳·화장실을 모르는 곳은 뺌. 가까운 10곳 */
  function campSets(items, origin, ctx, tIdx, sIdx, P, now) {
    var m = now.getMonth(), cold = m === 11 || m < 2;
    return items.filter(function (it) { return isCamp(it) && it.access !== 'private' && it.fee !== 'paid' && !(cold && it.extra.winter === 'N'); })
      .map(function (it) { return { it: it, d: haversine(origin, it) }; }).sort(function (a, b) { return a.d - b.d; }).slice(0, 10).map(function (x) {
        var it = x.it, am = it.extra.amen || '', own = /화장실 [1-9]/.test(am) || !!it.extra.toilets, t = own ? null : nearby(tIdx, it, P.comboToiletRadius).filter(function (n) { return n.it.access !== 'private' && n.it.fee !== 'paid'; })[0];
        if (!own && !t) return null;
        var store = nearby(sIdx, it, P.comboStoreRadius)[0], sf = safety(it, ctx.cctvIndex, P), why = ['텐트 칠 수 있는 야영장', own ? '안에 화장실' : '화장실 ' + fmtDist(t.d)];
        if (/전기/.test(am) || it.extra.power) why.push('전기'); if (/온수/.test(am)) why.push('온수');
        if (store) why.push((store.it.cat === 'mart' ? '마트 ' : '편의점 ') + fmtDist(store.d));
        if (cold && it.extra.winter !== 'Y') why.push('겨울 운영 확인'); if (it.fee !== 'free') why.push('요금·빈자리 전화 확인');
        return { it: it, d: x.d, score: 1 / (1 + x.d / 8000) + (it.fee === 'free' ? (it._doubt ? 0.15 : 0.5) : 0) + 0.4 + (store ? 0.25 * (1 - store.d / P.comboStoreRadius) : 0) + 0.2 * sf.score, why: why, toilet: t, store: store, water: null, safety: sf };
      }).filter(Boolean);
  }
  /** 현장 기록 집계(v0.9.2): 앱이 「무료」라고 한 곳 가운데 실제로 맞은 곳. 한 곳을 여러 번 적었으면 마지막 것만. said 가 없는 예전 기록은 정확도에서 뺌 */
  function fieldStats(reports) {
    var o = { places: 0, ok: 0, bad: 0, freeN: 0, freeOk: 0, rate: null, last: [] };
    Object.keys(reports || {}).forEach(function (id) {
      var a = (Array.isArray(reports[id]) ? reports[id] : []).filter(function (r) { return r && r.type; }), r = a[a.length - 1]; if (!r) return;
      o.places++; if (r.type === 'ok') o.ok++; else o.bad++;
      if (r.said === 'free' && (r.type === 'ok' || r.type === 'paid')) { o.freeN++; if (r.type === 'ok') o.freeOk++; } // 닫힘·없어짐은 요금이 맞았는지 알 수 없음
      o.last.push({ id: id, type: r.type, said: r.said, n: r.n || '', t: r.t || 0 });
    });
    if (o.freeN) o.rate = o.freeOk / o.freeN; o.last.sort(function (a, b) { return b.t - a.t; }); return o;
  }

  /** 백업 파일의 현장 기록을 지금 기록에 합침. 모양이 다른 것은 버리고 같은 시각의 기록은 한 번만 */
  function mergeReports(mine, add) {
    if (!add || typeof add !== 'object' || Array.isArray(add)) return mine;
    Object.keys(add).slice(0, 5000).forEach(function (id) {
      if (!/^[\w:.\/-]{1,80}$/.test(id) || id === '__proto__' || !Array.isArray(add[id])) return; var a = Array.isArray(mine[id]) ? mine[id] : [];
      add[id].slice(0, 50).forEach(function (r) {
        if (!r || ['ok', 'paid', 'closed', 'gone', 'dirty'].indexOf(r.type) < 0 || !isFinite(r.t) || a.some(function (x) { return x.t === +r.t; })) return;
        var x = { type: r.type, t: +r.t }; if (typeof r.said === 'string') x.said = r.said.slice(0, 10); if (typeof r.n === 'string') x.n = r.n.slice(0, 40); a.push(x);
      });
      if (a.length) mine[id] = a.sort(function (x, y) { return x.t - y.t; });
    });
    return mine;
  }

  // ───────────────────────── 조회 계획 ─────────────────────────
  function shouldRequery(last, cur, params) {
    params = params || PARAMS;
    if (!last) return true;
    var moved = haversine(last.pos, cur.pos), sec = (cur.t - last.t) / 1000;
    if (moved > last.radius * 0.5) return true;          // 범위 절반 이상 벗어남
    return moved >= params.requeryDistance && sec >= params.requeryMinSec;
  }
  /** v0.2: 차로 달릴 땐 넓게 한 번에 받아 조회 횟수를 줄임(주행 시뮬레이션: 100km당 95회 → 목표 70회 이하) */
  function radiusForSpeed(kmh, params) {
    params = params || PARAMS;
    var steps = params.radiusSteps;
    return kmh != null && kmh >= params.driveSpeedKmh ? steps[Math.min(steps.length - 1, 1 + params.driveRadiusStep)] : steps[1];
  }
  function nextRadius(currentRadius, foundUseful, params) {
    params = params || PARAMS;
    if (foundUseful >= params.minResults) return null;
    for (var i = 0; i < params.radiusSteps.length; i++) if (params.radiusSteps[i] > currentRadius) return params.radiusSteps[i];
    return null;
  }

  // 어떤 프로젝트든 써도 된다고 밝힌 곳만(OSM 위키 2026-12-23). overpass-api.de 는 자료를 쓰기만 하는 앱은 쓰지 말아 달라고 해서 뺌
  var OVERPASS_ENDPOINTS = ['https://overpass.private.coffee/api/interpreter', 'https://maps.vk.com/osm/tools/overpass/api/interpreter'];
  var OSM_FILTERS = {
    parking: ['nwr["amenity"="parking"]'],
    toilet: ['nwr["amenity"="toilets"]'],
    lodging: ['nwr["tourism"~"^(camp_site|caravan_site|hostel|hotel|motel|guest_house|alpine_hut|wilderness_hut)$"]', 'nwr["amenity"="shelter"]["shelter_type"!="public_transport"]'],
    water: ['nwr["amenity"~"^(drinking_water|water_point)$"]'],
    convenience: ['nwr["shop"="convenience"]'],
    mart: ['nwr["shop"~"^(supermarket|department_store|wholesale|mall)$"]'],
    food: ['nwr["amenity"~"^(restaurant|fast_food|cafe|food_court)$"]'],
    spot: ['nwr["tourism"="viewpoint"]', 'nwr["tourism"~"^(museum|gallery)$"]["name"]', 'nwr["leisure"~"^(park|garden)$"]["name"]', 'nwr["natural"="beach"]', 'nwr["amenity"="library"]', 'nwr["amenity"="place_of_worship"]["religion"="buddhist"]["name"]'],
    wash: ['nwr["amenity"~"^(public_bath|shower)$"]', 'nwr["shop"="laundry"]'],
    cctv: ['node["man_made"="surveillance"]']
  };
  function buildOverpassQuery(p, radius, cats) {
    var around = '(around:' + Math.round(radius) + ',' + p.lat.toFixed(6) + ',' + p.lon.toFixed(6) + ')';
    var parts = [];
    cats.forEach(function (c) { (OSM_FILTERS[c] || []).forEach(function (f) {
      // 음식은 범위가 넓으면 너무 많아서 반경을 줄임
      var a = (c === 'food' && radius > 1500) ? '(around:1500,' + p.lat.toFixed(6) + ',' + p.lon.toFixed(6) + ')' : around;
      parts.push(f + a + ';');
    }); });
    // 필드 테스트(2026-12-17): 서울 1.5km 전 분류 응답 41.5초 → 서버 시간 한도 40초
    return '[out:json][timeout:40];(' + parts.join('') + ');out center tags 4000;';
  }

  /** 여러 서버를 차례로 시도(시간 초과·429·5xx면 다음 서버). fetcher(url, body, timeoutMs) → Promise<{status, json}> */
  function fetchWithFallback(endpoints, body, fetcher, opts) {
    opts = opts || {}; var timeout = opts.timeout || 20000, tries = [];
    var start = opts.startIndex || 0;
    function attempt(k) {
      if (k >= endpoints.length) return Promise.reject({ error: 'all_failed', tries: tries });
      var url = endpoints[(start + k) % endpoints.length];
      return fetcher(url, body, timeout).then(function (r) {
        tries.push({ url: url, status: r.status });
        if (r.status === 200 && r.json && r.json.elements) return { json: r.json, url: url, tries: tries };
        return attempt(k + 1);
      }, function (e) { tries.push({ url: url, status: 'error:' + (e && e.message || e) }); return attempt(k + 1); });
    }
    return attempt(0);
  }

  /** v0.2: 겹쳐 묻기 — 첫 서버가 hedgeMs 안에 답이 없으면 다음 서버에도 묻고, 먼저 온 올바른 답을 씀.
   *  (실제 확인: 서버를 하나씩 45초씩 기다리면 1분 넘게 「찾는 중」) */
  function fetchHedged(endpoints, body, fetcher, opts) {
    opts = opts || {};
    var hedge = opts.hedgeMs || 12000, timeout = opts.timeout || 45000, start = opts.startIndex || 0, tries = [];
    return new Promise(function (resolve, reject) {
      var next = 0, pending = 0, done = false, timer = null;
      function launch() {
        if (done || next >= endpoints.length) return;
        var url = endpoints[(start + next) % endpoints.length]; next++; pending++;
        clearTimeout(timer); timer = setTimeout(launch, hedge);
        fetcher(url, body, timeout).then(function (r) {
          tries.push({ url: url, status: r.status });
          if (!done && r.status === 200 && r.json && r.json.elements) { done = true; clearTimeout(timer); resolve({ json: r.json, url: url, tries: tries }); }
          else fail();
        }, function (e) { tries.push({ url: url, status: 'error:' + (e && e.message || e) }); fail(); });
      }
      function fail() {
        pending--; if (done) return;
        if (next < endpoints.length) launch();
        else if (pending === 0) { done = true; clearTimeout(timer); reject({ error: 'all_failed', tries: tries }); }
      }
      launch();
    });
  }

  // ───────────────────────── v0.3 검색 편의 ─────────────────────────
  /** 말로 찾기: 「정선 무료 화장실」 → 장소 「정선」 + 무료만 + 화장실.
   *  장소가 없으면(「근처 화장실」) 지금 위치에서 찾음. */
  var Q_RULES = [
    { re: /급해|급함|급한|당장|빨리/g, mode: 'urgent' },
    { re: /차박|캠핑카|노지|스텔스/g, mode: 'rest' },
    { re: /안심|밤길/g, mode: 'safe' },
    { re: /cctv|씨씨티비/gi, mode: 'cctv' },
    { re: /무료|공짜|공영|free/gi, mode: 'free' },
    { re: /화장실|변소|toilets?|restroom|wc/gi, cat: 'toilet' },
    { re: /주차장?|파킹|parking/gi, cat: 'parking' },
    { re: /오토캠핑장?|글램핑장?|캠핑장?|야영장?|(자연)?휴양림/g, cat: 'lodging', flag: 'camp' },
    { re: /(한파|무더위|폭염|추위|더위) ?쉼터|몸 ?녹일 ?곳|더위 ?피할 ?곳|추위 ?피할 ?곳/g, cat: 'lodging', flag: 'shelter' },
    { re: /숙소|숙박|게스트하우스|호텔|모텔|민박|펜션|대피소|쉼터|산장|hostel|hotel/gi, cat: 'lodging' },
    { re: /편의점|cu|gs25|세븐일레븐|이마트24/gi, cat: 'convenience' },
    { re: /대형마트|마트|슈퍼|하나로|supermarket/gi, cat: 'mart' },
    { re: /식당|밥집?|맛집|음식|카페|커피|국밥|restaurant|cafe/gi, cat: 'food' },
    { re: /식수|약수터?|물 ?마실|음수대|drinking water/gi, cat: 'water' },
    { re: /물멍|별멍|산책|노을|야경|풍경|볼거리|구경|쉴 ?곳|전망대|관광지?|명소|유적지?|가볼 ?만한 ?곳/g, cat: 'spot' },
    { re: /목욕탕|사우나|찜질방|샤워장?|빨래방|씻을 ?곳/g, cat: 'wash' },
    { re: /24시간?|밤새|24h/gi, flag: 'open24' },
    { re: /휠체어|장애인|wheelchair/gi, flag: 'wheelchair' },
    { re: /지금 ?열린|열려 ?있는|영업 ?중/g, flag: 'openNow' },
    { re: /내 ?주변|근처|주변|가까운|여기|nearby|near me/gi, here: true }
  ];
  function parseQuery(text) {
    var s = ' ' + String(text || '') + ' ', out = { place: '', mode: null, cats: [], flags: {}, here: false };
    Q_RULES.forEach(function (r) {
      if (!r.re.test(s)) return; r.re.lastIndex = 0;
      s = s.replace(r.re, ' ');
      if (r.mode && !out.mode) out.mode = r.mode;
      if (r.cat && out.cats.indexOf(r.cat) < 0) out.cats.push(r.cat);
      if (r.flag) out.flags[r.flag] = true;
      if (r.here) out.here = true;
    });
    out.place = s.replace(/에서|에 있는|있는|찾아 ?줘|알려 ?줘|어디|좀|할 ?곳|하기 ?좋은|갈 ?만한|장소|곳|\s요\s|\?|!|,/g, ' ').replace(/\s+/g, ' ').trim();
    if (out.mode === 'cctv' && out.cats.length) out.mode = 'safe'; // 「CCTV 있는 주차장」은 주차장을 찾는 말
    // 「칭다오 잔교 근처 화장실」: 근처 앞에 지명이 있으면 그 지명에서 찾음. 못 찾을 때만 내 근처(near)
    var m = /^(.*?[^\s].*?)\s*(?:근처|주변|가까운)/.exec(String(text || '')), pre = m && !/근처|주변|가까운/.test(m[1]) ? parseQuery(m[1]).place.replace(/(^|\s)(내|제|우리|나|저|지금|현재|여기|이|그|집|위치|데|급한데|급해|빨리|제일|가장)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim() : '';
    if (out.here && pre) { out.place = pre; out.here = false; out.near = true; }
    if (!out.place) out.here = true;
    if (out.mode === 'urgent' && !out.cats.length) out.cats = ['toilet'];
    if (out.flags.openNow && !out.mode) out.mode = 'safe';
    return out;
  }

  /** 목소리로 들은 말을 찾는 말로 다듬음: 「정선에 있는 무료 화장실 찾아 주세요」 → 「정선 무료 화장실」 */
  function spoken(text) {
    return (' ' + String(text || '') + ' ').replace(/[.?!,]/g, ' ').replace(/\s(쉼표\s?지도야?|저기요?|음+|어+|그+)(?=\s)/g, ' ')
      .replace(/(찾아|알려|보여|검색해|안내해|말해)\s?(줘요?|주세요|줄래요?|줄\s?수\s?있(어요?|나요))|찾아봐|검색해|어디\s?(있어요?|있나요|있지|에요|예요|야|인가요)|가고\s?싶어요?|(이|가)?\s?필요해요?|부탁해요?/g, ' ')
      .replace(/([가-힣]{2,})(에서|에는|에)\s(?=\S)/g, '$1 ').replace(/(화장실|주차장|편의점|마트|식당|숙소|쉼터|캠핑장|카페|맛집)(을|를|은|는|이|가|으로|로|좀)(?=\s)/g, '$1').replace(/\s+/g, ' ').trim();
  }
  /** 「내 차」「차 세운 곳」을 묻는 말인가. 「내 차박 자리」 같은 말은 아님 */
  function asksMyCar(text) { return /(^|\s)내\s?차(?!박)|차\s?세운|세워\s?둔\s?(차|곳)|(^|\s)내\s?주차\s?(자리|위치)/.test(text); }
  /** 나침반 방향: { deg, ko } */
  function dirTo(a, b) {
    var r = Math.PI / 180, y = Math.sin((b.lon - a.lon) * r) * Math.cos(b.lat * r), x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lon - a.lon) * r);
    var d = (Math.atan2(y, x) / r + 360) % 360; return { deg: Math.round(d), ko: ['북', '북동', '동', '남동', '남', '남서', '서', '북서'][Math.round(d / 45) % 8] + '쪽' };
  }
  function agoText(ms) { var m = Math.max(0, Math.floor(ms / 60000)), h = Math.floor(m / 60); return m < 1 ? '방금' : m < 60 ? m + '분 전' : h < 24 ? h + '시간 ' + (m % 60 ? m % 60 + '분 ' : '') + '전' : Math.floor(h / 24) + '일 전'; }

  /** 걸어서·차로 걸리는 시간(직선거리 × 굽은 길 1.3) */
  function travelText(m) {
    var road = m * 1.3, walk = Math.max(1, Math.round(road / 75)), car = Math.max(1, Math.round(road / 500));
    return walk <= 25 ? '걸어서 ' + walk + '분' : '차로 ' + car + '분';
  }

  /** 겹침 캐시: 예전에 받은 원(위치·반경·분류)이 지금 찾는 원을 다 덮으면 그 자료를 바로 씀 */
  function cacheFind(entries, p, R, cats, now, maxAgeMs) {
    var best = null;
    (entries || []).forEach(function (e) {
      if (now - e.t > maxAgeMs) return;
      if (haversine(p, e) + R > e.R) return;
      if (!cats.every(function (c) { return e.cats.indexOf(c) >= 0; })) return;
      if (!best || e.t > best.t) best = e;
    });
    return best;
  }

  var api = {
    parseQuery: parseQuery, spoken: spoken, asksMyCar: asksMyCar, agoText: agoText, dirTo: dirTo, travelText: travelText, cacheFind: cacheFind,
    fetchHedged: fetchHedged,
    CATS: CATS, FEE_KO: FEE_KO, OWNER_KO: OWNER_KO, ACCESS_KO: ACCESS_KO, PARAMS: PARAMS, PARAMS_V01: PARAMS_V01, cloneParams: cloneParams, MODES: MODES,
    haversine: haversine, fmtDist: fmtDist, inKorea: inKorea, isOpenAt: isOpenAt, hoursKo: hoursKo, is24h: is24h,
    nameSim: nameSim, normName: normName, makeItem: makeItem, classifyOsm: classifyOsm,
    parseCsv: parseCsv, detectKrKind: detectKrKind, fromKrRow: fromKrRow, importKrCsv: importKrCsv,
    dedupe: dedupe, confidence: confidence, buildIndex: buildIndex, nearby: nearby, safety: safety,
    evaluate: evaluate, rank: rank, restCombos: restCombos, shouldRequery: shouldRequery, nextRadius: nextRadius, radiusForSpeed: radiusForSpeed, markFeeDoubt: markFeeDoubt,
    OVERPASS_ENDPOINTS: OVERPASS_ENDPOINTS, buildOverpassQuery: buildOverpassQuery, fetchWithFallback: fetchWithFallback,
    version: '0.15.1', cityOf: cityOf, isNight: isNight, sunTimes: sunTimes, shelterNow: shelterNow, shelterMaybeShut: shelterMaybeShut, krHoliday: krHoliday, holidayShut: holidayShut, isCamp: isCamp, cellsIn: cellsIn, fieldStats: fieldStats, inGate: inGate, stationMaybeShut: stationMaybeShut, mergeReports: mergeReports, mapLink: mapLink, meText: meText, smsHref: smsHref
  };
  root.FS = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : this);
