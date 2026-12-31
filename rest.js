/* 쉼표지도 「오늘 쉼」 로직(v0.4) — 쉼 코스 · 쉼 날씨 · 아낀 돈 · 오늘의 질문
 * logic.js 처럼 화면·네트워크와 떨어진 순수 함수만 둡니다. */
(function (root) {
  'use strict';
  var FS = root.FS;

  // ───────────────────────── 쉼 코스 ─────────────────────────
  // 마음에 따라 어울리는 곳(0~1). 0이면 고르지 않음
  var MOODS = {
    quiet:  { ko: '조용히',     fit: { garden: 1, temple: 1, library: 0.9, park: 0.6, beach: 0.6, viewpoint: 0.6, museum: 0.5, nature: 0.8, heritage: 0.6 } },
    water:  { ko: '물멍',       fit: { beach: 1, viewpoint: 0.5, park: 0.3, port: 0.7 } },
    walk:   { ko: '가볍게 걷기', fit: { park: 1, garden: 0.8, beach: 0.8, temple: 0.6, viewpoint: 0.6, trail: 0.9, village: 0.7, heritage: 0.6, nature: 0.6 } },
    view:   { ko: '노을·전망',  fit: { viewpoint: 1, beach: 0.8, park: 0.3, port: 0.5 } },
    indoor: { ko: '비 올 때 실내', fit: { library: 1, museum: 0.9 } }
  };
  var WATER_RE = /해변|해수욕장|호수|강변|저수지|계곡|수변|포구/;
  var NOT_WATER = /^(mountain|island|cave|theme|culture|experience|heritage|museum|library)$/; // 이름에 「호수」가 있어도 물가에서 쉬는 곳이 아님
  var INDOOR = { library: 1, museum: 1 };
  var COURSE = { // 걷기/차: 첫 장소까지, 다음 장소까지, 주차·화장실을 찾는 범위(m)
    walk: { reach: 2000, next: 1200, scale: 800, side: 500 },
    car:  { reach: 8000, next: 5000, scale: 3000, side: 600 }
  };
  var STAY = { spot: 50, meal: 30 }; // 머무는 시간(분)
  var COURSE_CATS = ['spot', 'parking', 'toilet', 'food', 'convenience', 'mart'];

  function moodFit(it, mood) {
    var f = MOODS[mood].fit[it.sub] || 0;
    if (mood === 'water' && WATER_RE.test(it.name) && !NOT_WATER.test(it.sub)) f = Math.max(f, 0.9);
    return f;
  }
  function moveMin(m, way) { var r = m * 1.3; return Math.max(1, Math.round(way === 'car' ? r / 500 + 3 : r / 75)); } // 차는 주차 시간 3분 더함
  function addMin(d, m) { return new Date(d.getTime() + m * 60000); }

  /** v0.6.2 공중화장실 정보가 없을 때 대신 들러 볼 곳. 확인된 화장실이 아니므로 'toilet'과 섞지 않음.
   *  2 = 화장실이 있다고 표시됨, 1 = 보통 있는 건물, 0.5 = 손님이면 쓸 수 있는 곳, 0 = 아님 */
  function backupRank(it) {
    if (it.access === 'private' || it.cat === 'toilet' || it.cat === 'cctv' || it.cat === 'lodging') return 0;
    if (it.extra && it.extra.toilets) return 2;
    if (/^(mall|department_store|museum|library)$/.test(it.sub)) return 1;
    return /^(fast_food|cafe|food_court)$/.test(it.sub) ? 0.5 : 0;
  }

  /** 지금 위치 → 어울리는 곳 2곳 + 무료 주차 + 화장실 + 한 끼.
   *  ctx: { now, way:'walk'|'car', skip(다른 코스 번호), sunset(Date) } · 못 만들면 null */
  function planCourse(items, origin, mood, ctx) {
    ctx = ctx || {};
    var way = ctx.way === 'car' ? 'car' : 'walk', C = COURSE[way], now = ctx.now || new Date();
    if (!MOODS[mood]) return null;
    var usable = function (it) { return it.access !== 'private'; };
    var pIdx = FS.buildIndex(items.filter(function (i) { return i.cat === 'parking' && usable(i) && i.access !== 'customers' && i.fee !== 'paid' && i.fee !== 'mixed'; }));
    var tIdx = FS.buildIndex(items.filter(function (i) { return i.cat === 'toilet' && usable(i) && i.fee !== 'paid' && !FS.inGate(i) && !FS.stationMaybeShut(i, now); }));
    var mIdx = FS.buildIndex(items.filter(function (i) { return (i.cat === 'food' || i.cat === 'convenience') && usable(i); }));

    function parkingNear(p) { // 무료 확인된 곳 먼저, 없으면 요금 모름
      var a = FS.nearby(pIdx, p, C.side);
      return a.filter(function (n) { return n.it.fee === 'free'; })[0] || a[0] || null;
    }
    function toiletNear(p, at) {
      return FS.nearby(tIdx, p, C.side).filter(function (n) { return FS.isOpenAt(n.it.hours, at) !== false; })[0] || null;
    }
    var bIdx = FS.buildIndex(items.filter(function (i) { return backupRank(i) > 0; }));
    function backupNear(p, at) {
      return FS.nearby(bIdx, p, C.side).filter(function (n) { return FS.isOpenAt(n.it.hours, at) !== false; })
        .sort(function (a, b) { return backupRank(b.it) - backupRank(a.it) || a.d - b.d; })[0] || null;
    }
    function candidate(it, from, limit) {
      var fit = moodFit(it, mood); if (!fit || it.fee === 'paid' || it.fee === 'mixed' || !usable(it)) return null;
      var d = FS.haversine(from.p, it); if (d > limit) return null;
      var at = addMin(from.t, moveMin(d, way));
      if (FS.isOpenAt(it.hours, at) === false) return null; // 도착할 때 닫힌 곳은 뺌
      var pk = way === 'car' ? parkingNear(it) : null, wc = toiletNear(it, at);
      var s = fit + 0.6 / (1 + d / C.scale) + (it.name ? 0.15 : 0) + (it.fee === 'free' ? 0.15 : 0) + (wc ? 0.3 : 0) +
        (way === 'car' ? (pk ? (pk.it.fee === 'free' ? 0.35 : 0.15) : -0.2) : 0);
      return { it: it, d: d, at: at, s: s, parking: pk, toilet: wc };
    }
    function best(from, limit, not) {
      return spots.map(function (it) { return not && (it === not || FS.haversine(it, not) < 80) ? null : candidate(it, from, limit); })
        .filter(Boolean).sort(function (a, b) { return b.s - a.s; });
    }
    var spots = items.filter(function (i) { return i.cat === 'spot'; });
    var firsts = best({ p: origin, t: now }, C.reach);
    if (!firsts.length) return null;
    var a = firsts[(ctx.skip || 0) % Math.min(firsts.length, 6)];
    var stops = [step('spot', a)], t = addMin(a.at, STAY.spot), here = a.it;

    var meal = FS.nearby(mIdx, a.it, way === 'car' ? 1500 : 800).filter(function (n) { return FS.isOpenAt(n.it.hours, addMin(t, moveMin(n.d, 'walk'))) !== false; })[0];
    if (meal) { var mt = addMin(t, moveMin(meal.d, 'walk')); stops.push({ kind: 'meal', it: meal.it, d: meal.d, at: mt }); t = addMin(mt, STAY.meal); here = meal.it; }

    var b = best({ p: here, t: t }, C.next, a.it)[0];
    if (b) { stops.push(step('spot', b)); t = addMin(b.at, STAY.spot); here = b.it; }
    var backD = FS.haversine(here, origin), end = addMin(t, moveMin(backD, way));

    // 돈: 확인된 무료만 0원이라고 말하고, 나머지는 모른다고 밝힘
    var unknown = stops.some(function (x) { return x.kind === 'spot' && (x.it.fee !== 'free' || (way === 'car' && (!x.parking || x.parking.it.fee !== 'free'))); });
    return { mood: mood, way: way, stops: stops, start: now, end: end, backD: backD, minutes: Math.round((end - now) / 60000),
      costKnown: !unknown, warns: courseWarns(stops, ctx.sunset), choices: Math.min(firsts.length, 6) };
    function step(kind, c) { return { kind: kind, it: c.it, d: c.d, at: c.at, parking: c.parking, toilet: c.toilet, backup: kind === 'spot' && !c.toilet ? backupNear(c.it, c.at) : null }; }
  }

  function backupText(x) {
    var b = x.backup, r = backupRank(b.it), n = b.it === x.it ? '이 건물 안' : (b.it.name || FS.CATS[b.it.cat].ko) + '(' + FS.fmtDist(b.d) + ')';
    return n + (r === 2 ? '에 화장실이 있다고 표시돼 있어요. 쓸 수 있는지 물어보세요.' : r === 1 ? '에 물어보세요. 확인된 화장실은 아니에요.' : '은(는) 손님이면 쓸 수 있을지도 몰라요. 확인된 화장실은 아니에요.');
  }

  function courseWarns(stops, sunset) {
    var warns = [], dark = function (x) { var h = x.at.getHours(); return x.kind === 'spot' && !INDOOR[x.it.sub] && (h < 6 || h >= 22); };
    if (stops.some(dark)) warns.push('지금은 깊은 밤이나 새벽입니다. 혼자라면 밝아진 뒤에 가고, 지금은 밝고 사람 있는 곳에서 쉬세요.');
    stops.forEach(function (x) {
      var n = x.it.name || '이곳';
      if (FS.isOpenAt(x.it.hours, x.at) === false) warns.push(n + '은(는) 도착할 때 닫혀 있을 수 있습니다.');
      if (x.kind !== 'spot') return;
      if (sunset && !dark(x) && !INDOOR[x.it.sub] && addMin(x.at, STAY.spot) > sunset) warns.push(n + '에 있는 동안 해가 집니다. 밝을 때 나오세요.');
      if (!x.toilet) warns.push(n + ' 가까이 공중화장실 정보가 없습니다. ' + (x.backup ? backupText(x) : '미리 들르세요.'));
    });
    return warns;
  }

  // ───────────────────────── 쉼 날씨 ─────────────────────────
  /** w: { temp, tmin, tmax, rain(%), wind(m/s 최대) } → 차 안·야외에서 쉬어도 될지 */
  function weatherAdvice(w) {
    var lines = [], level = 'good';
    function add(lv, text) { lines.push(text); if (lv === 'bad' || (lv === 'care' && level === 'good')) level = lv; }
    if (w.tmin != null && w.tmin <= 0) add('bad', '밤 최저 ' + Math.round(w.tmin) + '도. 차에서 자기엔 위험합니다. 실내 숙소를 권해요.');
    else if (w.tmin != null && w.tmin <= 7) add('care', '밤 최저 ' + Math.round(w.tmin) + '도. 차에서 쉬려면 겨울 침낭이 필요해요.');
    if (w.tmax != null && w.tmax >= 33) add('bad', '낮 최고 ' + Math.round(w.tmax) + '도. 세워 둔 차 안에서 쉬지 마세요.');
    else if (w.tmax != null && w.tmax >= 29) add('care', '낮 최고 ' + Math.round(w.tmax) + '도. 그늘과 물을 챙기세요.');
    if (w.wind != null && w.wind >= 14) add('bad', '바람이 초속 ' + Math.round(w.wind) + 'm까지 붑니다. 바닷가와 전망대는 피하세요.');
    else if (w.wind != null && w.wind >= 9) add('care', '바람이 초속 ' + Math.round(w.wind) + 'm까지 불어 쌀쌀해요.');
    var indoor = w.rain != null && w.rain >= 60;
    if (indoor) add('care', '비나 눈 올 확률 ' + Math.round(w.rain) + '%. 도서관·박물관 코스가 좋아요.');
    if (!lines.length) lines.push('밖에서 쉬기 좋은 날씨예요.');
    return { level: level, lines: lines, indoor: indoor, cold: w.tmin != null && w.tmin <= 7 };
  }

  // ───────────────────────── 아낀 돈 ─────────────────────────
  function cleanWon(v) { var n = Math.round(Number(String(v).replace(/[^\d.-]/g, ''))); return n > 0 ? Math.min(n, 1000000) : 0; }
  /** entries: [{t, won, kind}] → 이번 달·전체. 금액은 쓰는 사람이 직접 적은 값만 더함 */
  function savings(entries, now) {
    var r = { total: 0, month: 0, count: 0, monthCount: 0 };
    (entries || []).forEach(function (e) {
      var w = cleanWon(e.won), d = new Date(e.t); r.total += w; r.count++;
      if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) { r.month += w; r.monthCount++; }
    });
    return r;
  }

  // ───────────────────────── 오늘의 질문 ─────────────────────────
  var QUESTIONS = [
    '오늘 나에게 고마운 일 한 가지는?', '지금 어깨에 힘이 들어가 있나요? 내려놓으면 어떤 기분인가요?', '요즘 가장 듣고 싶었던 말은?',
    '오늘 본 것 중 가장 예뻤던 색은?', '아무도 안 본다면 지금 뭘 하고 싶나요?', '최근에 내가 잘 버텨 낸 일은?',
    '지금 들리는 소리 세 가지는?', '내가 좋아하는 나의 버릇은?', '오늘 하지 않아도 괜찮은 일은?', '다음에 다시 오고 싶은 곳은 어디인가요?',
    '어릴 때 좋아하던 놀이는?', '나를 편하게 해 주는 냄새는?', '이번 주에 스스로 정한 일 한 가지는?', '지금 이 자리에서 마음에 드는 것은?'
  ];
  function questionOf(date) { return QUESTIONS[Math.floor((date.getTime() - date.getTimezoneOffset() * 60000) / 864e5) % QUESTIONS.length]; }

  root.FSRest = { backupRank: backupRank, STAY: STAY, courseWarns: courseWarns, MOODS: MOODS, COURSE: COURSE, COURSE_CATS: COURSE_CATS, moodFit: moodFit, planCourse: planCourse, weatherAdvice: weatherAdvice,
    cleanWon: cleanWon, savings: savings, questionOf: questionOf, QUESTIONS: QUESTIONS };
})(typeof window !== 'undefined' ? window : this);
