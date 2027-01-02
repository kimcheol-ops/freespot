/* 쉼표지도 화면 — 지도·목록·검색·제보·공공데이터 넣기 */
(function () {
  'use strict';
  var FS = window.FS, $ = function (s) { return document.querySelector(s); };
  var DEFAULT_POS = { lat: 37.5665, lon: 126.9780 }; // 서울시청(위치 허용 전)
  var MODE_CATS = {
    basic: ['parking', 'toilet', 'lodging', 'convenience'],
    free: ['parking', 'toilet', 'lodging', 'water'],
    urgent: ['toilet'],
    rest: ['parking', 'toilet', 'convenience', 'mart', 'water', 'lodging'],
    safe: ['parking', 'toilet', 'convenience', 'lodging'],
    cctv: []
  };
  function nowAt(p) { return p ? W5.localNow(p, airports) : new Date(); } // 보고 있는 곳의 현지 시각
  function modeKo(m) { return m === 'cctv' ? 'CCTV' : FS.MODES[m].ko; }
  var T6 = window.FSTrend, set = { cc: '', city: '', start: false, age: 'all' }; // v0.6.9 정한 나라·도시·나이대(이 휴대폰에만 저장)
  try { var s0 = JSON.parse(localStorage.getItem('fs_set') || '{}'); if (typeof s0.cc === 'string' && Object.keys(window.FSWorld.COUNTRIES).indexOf(s0.cc) >= 0) set.cc = s0.cc; if (typeof s0.city === 'string') set.city = s0.city.slice(0, 40); set.start = !!s0.start; if (Object.keys(T6.AGES).indexOf(s0.age) >= 0) set.age = s0.age; } catch (e) { }
  var W5 = window.FSWorld, airports = null, apJob = null;
  function getAirports() { return apJob = apJob || fetch('data/airports.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (a) { return airports = a; }).catch(function () { apJob = null; return null; }); }
  var cfgJob = fetch('config.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; });
  var st = {
    pos: null, mode: 'basic', cats: MODE_CATS.basic.slice(), items: [], cctvIdx: null,
    lastQuery: null, follow: false, busy: false, endpointStart: 0, reports: {}
  };

  // ── 저장소(IndexedDB: 공공데이터 · 캐시) ──
  var dbp = new Promise(function (res) {
    if (!window.indexedDB) return res(null);
    var r = indexedDB.open('freespot', 2);
    r.onupgradeneeded = function (ev) {
      var d = r.result, tx = r.transaction, kr;
      if (ev.oldVersion < 1) { kr = d.createObjectStore('kr', { keyPath: 'id' }); d.createObjectStore('cache'); }
      else kr = tx.objectStore('kr');
      // v0.3: 전국 공공데이터(수만 건)도 빠르게 — 0.1도(약 11km) 칸 번호로 색인
      if (!kr.indexNames.contains('g')) {
        kr.createIndex('g', 'g');
        kr.openCursor().onsuccess = function (e) { var c = e.target.result; if (!c) return; var v = c.value; v.g = cellOf(v); c.update(v); c.continue(); };
      }
    };
    r.onsuccess = function () { res(r.result); }; r.onerror = function () { res(null); };
  });
  /** 휴대폰에 적어 둠. 저장 공간이 꽉 차면 멈추지 않고 알려 줌 */
  function keep(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { setTimeout(function () { toast('휴대폰 저장 공간이 부족해 기록을 저장하지 못했어요', 4500); }, 50); return false; } }
  function cellOf(p) { return Math.floor(p.lat * 10) + '_' + Math.floor(p.lon * 10); }
  function idb(store, mode, fn) { return dbp.then(function (d) { if (!d) return null; return new Promise(function (res, rej) {
    var tx = d.transaction(store, mode), os = tx.objectStore(store), out = fn(os); tx.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); }; tx.onerror = function () { rej(tx.error); }; }); }); }
  // v0.5 전국주차장정보표준데이터(앱에 들어 있음, 0.25도 칸). 칸 순서는 tools/make_data.py COLS 와 같아야 함
  var PK_COLS = ['주차장명', '주차장구분', '주차장유형', '소재지도로명주소', '주차구획수', '평일운영시작시각', '평일운영종료시각', '토요일운영시작시각', '토요일운영종료시각',
    '공휴일운영시작시각', '공휴일운영종료시각', '요금정보', '주차기본요금', '관리기관명', '전화번호', '위도', '경도', '데이터기준일자'];
  // v0.6.2 시·도, 시·군, 국립공원이 공개한 화장실(앱에 들어 있음). 칸 순서는 tools/make_data.py WC 와 같아야 함
  var WC_COLS = ['화장실명', '구분', '소재지도로명주소', '관리기관명', '개방시간', '장애인용대변기수', '기저귀교환대유무', '화장실입구CCTV설치유무', '위도', '경도', '데이터기준일자', '역안내'];
  // tools/make_data.py 의 camp·shelter 와 같은 순서(v0.9)
  var CAMP_COLS = ['야영장명', '구분', '소재지도로명주소', '전화번호', '겨울운영', '시설', '사업주체', '위도', '경도', '데이터기준일자', '예약주소'];
  var SH_COLS = ['쉼터명', '쉼터종류', '소재지도로명주소', '개방시간', '관리기관명', '위도', '경도', '데이터기준일자', '평일시간'];
  var krTour = krCells('tour', ['이름', '종류', '주소', '위도', '경도', '데이터기준일자']); // v0.9.4 tools/make_data.py tour
  var krCamp = krCells('camp', CAMP_COLS), krShelter = krCells('shelter', SH_COLS);
  var krParking = krCells('parking', PK_COLS), krToilet = krCells('toilet', WC_COLS), krCctv = krCells('cctv', ['위도', '경도', '카메라대수'], 10);
  /** 앱에 든 자료 받기. 처음 연 날은 sw.js 가 아직 저장하지 못하므로 여기서 같은 저장소('kr')에 넣음 */
  function getData(url, opt) {
    return fetch(url, opt).then(function (r) {
      if (!r.ok) throw 0;
      var sw = navigator.serviceWorker;
      if (window.caches && sw && !sw.controller) { var cp = r.clone(); sw.ready.then(function () { return caches.open('kr'); }).then(function (c) { return c.put(url, cp); }).catch(function () { }); }
      return r.json();
    });
  }
  function krCells(kind, cols, per) { per = per || 4; // 1도를 나눈 칸 수
    var pkIdx = null, pkCells = {}; return function get(p, R) {
    get.failed = false; // 자료가 없는 것과 못 받은 것을 구별
    if (!FS.inKorea(p)) return Promise.resolve([]);
    pkIdx = pkIdx || getData('data/kr/' + kind + '/index.json', { cache: 'no-cache' }).catch(function () { pkIdx = null; get.failed = true; return { cells: [] }; });
    return pkIdx.then(function (ix) {
      var dLat = R / 111000, dLon = R / (111000 * Math.cos(p.lat * Math.PI / 180)), jobs = [];
      for (var a = Math.floor((p.lat - dLat) * per); a <= Math.floor((p.lat + dLat) * per); a++)
        for (var b = Math.floor((p.lon - dLon) * per); b <= Math.floor((p.lon + dLon) * per); b++) (function (k) {
          if (ix.cells.indexOf(k) < 0) return;
          jobs.push(pkCells[k] || (pkCells[k] = getData('data/kr/' + kind + '/' + k + '.json?v=' + ix.date).then(function (rows) {
            return rows.map(function (row, i) { var o = {}; cols.forEach(function (c, j) { o[c] = String(row[j]); }); return FS.fromKrRow(kind, o, k + ':' + i); }).filter(Boolean);
          }).catch(function () { delete pkCells[k]; get.failed = true; return []; })));
        })(a + '_' + b);
      return Promise.all(jobs).then(function (xs) { return [].concat.apply([], xs).filter(function (it) { return FS.haversine(p, it) <= R; }); });
    });
  }; }
  function krInBox(p, R, tour) { return Promise.all([krStored(p, R), krParking(p, R), krToilet(p, R), krCctv(p, Math.min(R, 5000)),
    krCamp(p, st.flags && st.flags.camp ? Math.max(R, 20000) : st.mode === 'rest' ? Math.max(R, 15000) : R), krShelter(p, st.flags && st.flags.shelter ? Math.max(R, 5000) : R),
    tour || st.cats.indexOf('spot') >= 0 || st.cats.indexOf('wash') >= 0 ? krTour(p, R) : []]).then(function (r) { // 야영장·쉼터만 볼 때는 더 멀리까지
    return r[0].concat(r[1], r[2], r[3], r[4], r[5].filter(function (it) { return FS.shelterNow(it.extra.season, nowAt(p)); }), r[6]); }); } // 철이 아닌 쉼터는 뺌
  function krStored(p, R) {
    var dLat = R / 111000, dLon = R / (111000 * Math.cos(p.lat * Math.PI / 180));
    return dbp.then(function (d) { if (!d) return []; return new Promise(function (res) {
      var out = [], idx = d.transaction('kr').objectStore('kr').index('g'), cells = [], left;
      for (var a = Math.floor((p.lat - dLat) * 10); a <= Math.floor((p.lat + dLat) * 10); a++)
        for (var b = Math.floor((p.lon - dLon) * 10); b <= Math.floor((p.lon + dLon) * 10); b++) cells.push(a + '_' + b);
      left = cells.length;
      cells.forEach(function (g) {
        var q = idx.getAll(g);
        q.onsuccess = function () { q.result.forEach(function (v) { if (Math.abs(v.lat - p.lat) < dLat && Math.abs(v.lon - p.lon) < dLon) out.push(v); }); if (--left === 0) res(out); };
        q.onerror = function () { if (--left === 0) res(out); };
      });
    }); });
  }
  try { st.reports = JSON.parse(localStorage.getItem('fs_reports') || '{}'); } catch (e) { st.reports = {}; }

  // ── 지도 ──
  var map = L.map('map', { zoomControl: false, attributionControl: true }).setView([DEFAULT_POS.lat, DEFAULT_POS.lon], 15);
  // v0.7 지도 스타일: 기본 지도에 색만 입힌 것(look)과 다른 무료 지도(url). 모두 열쇠·요금 없음
  var OSM_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', OSM_BY = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
  var STYLES = {
    basic: { ko: '기본', i: '🗺️', d: '밝고 또렷한 지도' },
    auto: { ko: '자동', i: '🌗', d: '해가 지면 어둡게' },
    dark: { ko: '밤', i: '🌙', d: '눈부심 없이 어둡게', look: 'dark' },
    gray: { ko: '흑백', i: '⚪', d: '장소 표시만 또렷하게', look: 'gray' },
    warm: { ko: '따뜻하게', i: '📜', d: '종이 지도 느낌', look: 'warm' },
    topo: { ko: '등산·지형', i: '⛰️', d: '높낮이와 산길', url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', o: { maxNativeZoom: 17, attribution: OSM_BY + ', SRTM | <a href="https://opentopomap.org" target="_blank" rel="noopener">OpenTopoMap</a> (CC-BY-SA)' } },
    sat: { ko: '위성', i: '🛰️', d: '넓게 볼 때 좋아요', url: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg', o: { maxNativeZoom: 14, attribution: '<a href="https://cloudless.eox.at" target="_blank" rel="noopener">EOxCloudless</a> by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 &amp; 2017)' } },
    off: { ko: '인터넷 없이', i: '📴', d: '칭다오만 · 휴대폰이 직접 그림' }
  };
  var base = null, baseUrl = '', style = localStorage.getItem('fs_style'); if (!STYLES[style]) style = 'basic';
  // v0.11 인터넷 없는 지도(칭다오): 지도 그림이 안 오거나 늦으면 그림 밑에 깔아 빈 곳을 채움. 잘 오는 동안에는 자료를 받지 않음
  var under = null, tileGood = 0;
  function needUnder() {
    var on = style === 'off' || under && FSOff.covers(centerPos()); if (on === !!under) return;
    if (under) { map.removeLayer(under); under = null; }
  }
  function putUnder() { if (under || !FSOff.covers(centerPos())) return; under = FSOff.layer({ zIndex: 0 }).addTo(map); }
  function watchTiles() { // 몇 초 안에 그림이 하나도 안 오면
    if (under || style === 'off' || !FSOff.covers(centerPos())) return; if (!navigator.onLine) return putUnder();
    var was = tileGood; clearTimeout(watchTiles.t); watchTiles.t = setTimeout(function () { if (tileGood === was && base && base.isLoading && base.isLoading()) putUnder(); }, 4000);
  }
  addEventListener('offline', putUnder);
  function applyStyle() {
    var away = style === 'off' && navigator.onLine && !FSOff.covers(centerPos()); // 칭다오 밖이고 인터넷이 되면 빈 화면 대신 기본 지도
    if (style === 'off' && !away) {
      if (base) { map.removeLayer(base); base = null; baseUrl = ''; } if (!under) under = FSOff.layer({ zIndex: 0 }).addTo(map);
      map.getPane('tilePane').dataset.look = FSUI.dark() ? 'dark' : ''; $('#btnStyle').textContent = STYLES.off.i; return;
    }
    if (away && under) { map.removeLayer(under); under = null; }
    var s = STYLES[style], url = s.url || OSM_URL, look = style === 'auto' ? (FS.isNight(centerPos()) ? 'dark' : '') : s.look || (style === 'basic' && FSUI.dark() ? 'dark' : '');
    if (url !== baseUrl) {
      if (base) map.removeLayer(base);
      var ok = 0, bad = 0, mine = base = L.tileLayer(url, Object.assign({ maxZoom: 19, crossOrigin: true, attribution: OSM_BY }, s.o || {})).addTo(map); baseUrl = url;
      mine.on('tileload', function () { ok++; tileGood++; }).on('tileerror', function () {
        if (bad > 2) putUnder();
        if (++bad >= 4 && !ok && mine === base && url !== OSM_URL && navigator.onLine) { style = 'basic'; applyStyle(); toast('그 지도 서버가 응답하지 않아 기본 지도로 바꿨어요', 4000); } });
    }
    map.getPane('tilePane').dataset.look = look; $('#btnStyle').textContent = s.i;
  }
  // v0.15 화면 꾸미기: 배치 5가지 × 밝기 3가지
  function drawUi() {
    $('#uiBody').innerHTML = '<div class="uis">' + Object.keys(FSUI.UIS).map(function (k) { var u = FSUI.UIS[k]; return '<button type="button" data-ui-set="' + k + '" aria-pressed="' + (k === FSUI.ui) + '"><span class="mini ' + k + '" aria-hidden="true"><u class="a"></u><u class="b"></u><u class="c"></u></span><b>' + u.ko + '</b><small>' + u.d + '</small></button>'; }).join('') + '</div>' +
      '<h4>밝기</h4><div class="seg">' + Object.keys(FSUI.LIGHTS).map(function (k) { return '<button type="button" data-light-set="' + k + '" aria-pressed="' + (k === FSUI.light) + '">' + FSUI.LIGHTS[k] + '</button>'; }).join('') + '</div><p class="small">누르면 바로 바뀌어요. 언제든 「기본」으로 돌아올 수 있어요.</p>';
  }
  function openUi() { drawUi(); if (!$('#uiDlg').open) $('#uiDlg').showModal(); }
  function setUi(o) { if (FSUI.light === 'auto' || o.light === 'auto') o.night = FS.isNight(centerPos()); if (!FSUI.set(o)) return; applyStyle(); if (st.pos && st.items) render(); }
  $('#btnUi').onclick = function () { $('#menu').close(); openUi(); };
  $('#uiBody').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return; if (b.dataset.uiSet) { setUi({ ui: b.dataset.uiSet }); $('#sheet').classList.remove('low', 'tall'); $('#list').scrollTop = 0; } else setUi({ light: b.dataset.lightSet }); drawUi();
  });
  setInterval(function () { setUi({}); }, 300000); map.on('moveend', function () { if (FSUI.light === 'auto') setUi({}); });
  function openStyle() {
    $('#styleBody').innerHTML = '<button type="button" class="wide" id="goUi" style="margin:0 0 10px">🎨 화면 모양·밝기 꾸미기</button><div class="tiles">' + Object.keys(STYLES).map(function (k) { var s = STYLES[k]; return '<div class="tile"><button type="button" data-style="' + k + '" aria-pressed="' + (k === style) + '"><i>' + s.i + '</i>' + s.ko + '<small>' + s.d + '</small></button></div>'; }).join('') + '</div>';
    if (!$('#styleDlg').open) $('#styleDlg').showModal();
  }
  $('#btnStyle').onclick = openStyle;
  $('#btnStyle2').onclick = function () { $('#menu').close(); openStyle(); };
  $('#styleBody').addEventListener('click', function (ev) {
    if (ev.target.closest('#goUi')) { $('#styleDlg').close(); return openUi(); }
    var b = ev.target.closest('[data-style]'); if (!b) return; style = b.dataset.style; keep('fs_style', style); if (style !== 'off' && under) { map.removeLayer(under); under = null; } applyStyle(); watchTiles(); $('#styleDlg').close();
    if (style === 'off' && !FSOff.covers(centerPos())) return toast('인터넷 없는 지도는 칭다오만 있어요. 여기서는 기본 지도를 보여 드려요', 4000);
    toast(style === 'sat' && map.getZoom() > 14 ? '위성 사진은 가까이 보면 흐려요. 지도를 넓게 보세요' : '지도를 「' + STYLES[style].ko + '」(으)로 바꿨어요');
  });
  applyStyle(); map.on('moveend', function () { if (style === 'off') return applyStyle(); needUnder(); watchTiles(); });
  ['online', 'offline'].forEach(function (x) { addEventListener(x, function () { if (style === 'off') applyStyle(); }); });
  setInterval(function () { if (style === 'auto') applyStyle(); }, 300000); map.on('moveend', function () { if (style === 'auto') applyStyle(); });
  var layer = L.layerGroup().addTo(map), cctvLayer = L.layerGroup().addTo(map), cctvCanvas = L.canvas({ padding: .3 }), meMarker = null;
  map.on('moveend', function () {
    if (!st.lastQuery || $('#sheet').classList.contains('loading')) return;
    var d = FS.haversine(st.lastQuery.pos, centerPos());
    $('#btnHere').hidden = d < st.lastQuery.radius * 0.4;
  });

  function toast(msg, ms) { var t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('on'); }, ms || 2600); }

  // ── 모드·분류 단추 ──
  function renderChips() {
    $('#modes').innerHTML = '<button class="chip today" data-today="1">오늘 쉼</button>' + Object.keys(FS.MODES).map(function (k) {
      return '<button class="chip" data-mode="' + k + '" aria-pressed="' + (st.mode === k) + '">' + FS.MODES[k].ko + '</button>'; }).join('');
    $('#cats').innerHTML = Object.keys(FS.CATS).filter(function (c) { return c !== 'cctv'; }).map(function (c) {
      return '<button class="chip cat" style="--c:' + FS.CATS[c].color + '" data-cat="' + c + '" aria-pressed="' + (st.cats.indexOf(c) >= 0) + '">' + FS.CATS[c].ko + '</button>'; }).join('') +
      FLAGS.map(function (f) { return '<button class="chip flag" data-flag="' + f[0] + '" aria-pressed="' + !!st.flags[f[0]] + '">' + f[1] + '</button>'; }).join('') +
      Object.keys(KINDS).map(function (k) { var t = KINDS[k](); return t ? '<button class="chip flag" data-kind="' + k + '" aria-pressed="' + !!st.flags[k] + '">' + t + '</button>' : ''; }).join('');
    $('#cats').hidden = $('#btnSort').hidden = st.mode === 'cctv';
    var tab = st.mode === 'cctv' ? 'cctv' : st.mode === 'basic' && st.cats.length === 1 ? st.cats[0] : '';
    document.querySelectorAll('#tabbar [data-tab]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.tab === tab); });
  }
  // v0.3 빠른 거르기
  var FLAGS = [['openNow', '지금 열림'], ['open24', '24시간'], ['wheelchair', '휠체어'], ['freeOnly', '무료 확실']];
  var KINDS = { camp: function () { return '⛺ 야영장·휴양림'; }, shelter: function () { var s = FS.shelterNow('both', new Date()); return s && (s === '한파쉼터' ? '🧣 ' : '🧊 ') + s; } };
  st.flags = {}; st.sort = 'score';
  $('#cats').addEventListener('click', function (e) { // 야영장·쉼터만 보기: 찾는 범위가 달라 다시 찾음
    var b = e.target.closest('[data-kind]'); if (!b) return;
    var k = b.dataset.kind, on = !st.flags[k]; st.flags.camp = st.flags.shelter = false; st.flags[k] = on;
    if (on) { st.mode = 'basic'; st.cats = ['lodging']; }
    renderChips(); if (st.pos) search(st.pos);
  });
  $('#cats').addEventListener('click', function (e) {
    var b = e.target.closest('[data-flag]'); if (!b) return;
    st.flags[b.dataset.flag] = !st.flags[b.dataset.flag]; renderChips(); render();
  });
  function passFlags(e) {
    var it = e.it, f = st.flags;
    if (f.camp && !FS.isCamp(it) || f.shelter && !it.extra.season) return false;
    if (f.openNow && (FS.isOpenAt(it.hours, nowAt(st.pos)) === false || FS.holidayShut(it, nowAt(st.pos)))) return false;
    if (f.open24 && !FS.is24h(it.hours)) return false;
    if (f.wheelchair && it.wheelchair !== 'yes') return false;
    if (f.freeOnly && !(it.fee === 'free' && !it._doubt)) return false;
    return true;
  }
  $('#modes').addEventListener('click', function (e) {
    if (e.target.closest('[data-today]')) return openToday();
    var b = e.target.closest('[data-mode]'); if (!b) return;
    var kindOn = st.flags.camp || st.flags.shelter; st.flags.camp = st.flags.shelter = false;
    st.mode = b.dataset.mode; st.cats = MODE_CATS[st.mode].slice(); renderChips();
    var missing = kindOn || st.cats.some(function (c) { return !st.lastQuery || st.lastQuery.cats.indexOf(c) < 0; });
    if (missing && st.pos) search(st.pos); else render();
  });
  $('#cats').addEventListener('click', function (e) {
    var b = e.target.closest('[data-cat]'); if (!b) return;
    var c = b.dataset.cat, i = st.cats.indexOf(c), kindOn = st.flags.camp || st.flags.shelter; st.flags.camp = st.flags.shelter = false; // 분류를 바꾸면 「야영장만·쉼터만」은 풀림
    if (i >= 0) st.cats.splice(i, 1); else st.cats.push(c);
    renderChips();
    if (st.pos && (kindOn && st.cats.length || i < 0 && (!st.lastQuery || st.lastQuery.cats.indexOf(c) < 0))) search(st.pos); else render();
  });

  // ── 자료 가져오기 ──
  function fetcher(url, body, timeout) {
    var ac = new AbortController(), h = setTimeout(function () { ac.abort(); }, timeout);
    return fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(body), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ac.signal })
      .then(function (r) { clearTimeout(h); if (r.status !== 200) return { status: r.status }; return r.json().then(function (j) { return { status: 200, json: j }; }); })
      .catch(function (e) { clearTimeout(h); throw e; });
  }
  // ── 겹침 캐시(v0.3): 예전에 받은 넓은 원 안이면 서버를 안 거치고 바로 보여 줌 ──
  var CACHE_MAX = 25, FRESH_MS = 10 * 60000, KEEP_MS = 7 * 864e5;
  function cacheAll() { return idb('cache', 'readonly', function (os) { return os.getAll(); }).then(function (a) { return (a || []).filter(function (e) { return e && e.els && e.R; }); }).catch(function () { return []; }); }
  function cachePut(e) {
    return idb('cache', 'readwrite', function (os) { os.put(e, 'c:' + e.t); }).then(function () {
      return idb('cache', 'readwrite', function (os) {
        var req = os.getAllKeys();
        req.onsuccess = function () { var ks = req.result.filter(function (k) { return /^c:/.test(k); }).sort(); ks.slice(0, Math.max(0, ks.length - CACHE_MAX)).forEach(function (k) { os.delete(k); }); };
      });
    }).catch(function () { });
  }
  function within(els, p, R) { return els.filter(function (e) { var c = e.lat != null ? e : e.center; return c && FS.haversine(p, c) <= R; }); }

  // 지역 묶음(미리 받아 둔 자료): 공용 서버가 모두 멈춰도 동작(2026-12-17 실제로 3곳 동시 장애 확인)
  var bundleIdx = fetch('bundles/index.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; });
  bundleIdx.then(function (l) { W5.setCities(l); });
  var bundleCache = {};
  var OLD_BUNDLE_CATS = ['parking', 'toilet', 'lodging', 'water', 'convenience', 'mart', 'food', 'cctv'];
  // v0.4: 찾는 원을 다 못 덮어도 지금 위치가 묶음 안이면 먼저 보여 줌(partial) → 나머지는 뒤에서 받아 채움
  function bundleFor(p, R, cats) {
    return bundleIdx.then(function (list) {
      var ok = list.filter(function (x) { var have = x.cats || OLD_BUNDLE_CATS; return cats.every(function (c) { return have.indexOf(c) >= 0; }); });
      var b = ok.filter(function (x) { return FS.haversine(p, x) + R <= x.radius * 1.05; })[0], partial = false;
      if (!b) { b = ok.filter(function (x) { return FS.haversine(p, x) <= x.radius * 0.9; })[0]; partial = true; }
      if (!b) return null;
      var job = bundleCache[b.name] || (bundleCache[b.name] = fetch('bundles/' + encodeURIComponent(b.name) + '.json?v=' + b.date + '-' + b.count).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }));
      return job.then(function (j) { j.cc = b.cc || 'KR'; return { j: j, partial: partial }; }, function () { delete bundleCache[b.name]; return null; });
    });
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // 전국 지도 자료(오픈스트리트맵 한국 전체, 0.1도 칸): 국내는 지도 서버를 기다리지 않음. 칸을 못 받으면 null → 예전처럼 서버에서 찾음
  var osmIdx = null, osmCells = {};
  function osmKr(p, R, cats) {
    if (!FS.inKorea(p)) return Promise.resolve(null);
    osmIdx = osmIdx || getData('data/kr/osm/index.json', { cache: 'no-cache' }).catch(function () { osmIdx = null; return null; });
    return osmIdx.then(function (ix) {
      if (!ix || !cats.every(function (c) { return ix.cats.indexOf(c) >= 0; })) return null;
      var lost = 0, got = 0; // 한 칸을 못 받아도 나머지는 씀. 한 번 더 받아 보고, 그래도 빠지면 알림
      return Promise.all(FS.cellsIn(p, R, 10).filter(function (k) { return ix.cells.indexOf(k) >= 0; }).map(function (k) {
        var u = 'data/kr/osm/' + k + '.json?v=' + ix.date;
        osmCells[k] = osmCells[k] || getData(u).catch(function () { return wait(600).then(function () { return getData(u); }); }).catch(function (e) { delete osmCells[k]; throw e; });
        return osmCells[k].then(function (x) { got++; return x; }, function () { lost++; return []; });
      })).then(function (a) { return lost && !got ? null : { els: within([].concat.apply([], a), p, R), stored: true, lost: lost }; });
    }).catch(function () { return null; });
  }

  function loadArea(p, R, cats) {
    return bundleFor(p, R, cats).then(function (b) {
      if (b && !b.partial) return { els: within(b.j.elements, p, R), bundle: b.j.name + ' (' + b.j.date + ')' };
      return osmKr(p, R, cats).then(function (o) {
        if (o && o.lost) {
          if (b) { var have = {}; o.els.forEach(function (e) { have[e.type + e.id] = 1; }); o.els = o.els.concat(within(b.j.elements, p, R).filter(function (e) { return !have[e.type + e.id]; })); } // 빠진 칸은 지역 묶음으로 채움
          setTimeout(function () { toast('둘레 자료를 일부 못 받았어요. 잠시 뒤 다시 찾으면 더 나와요', 4000); }, 800);
        }
        return o || loadOld(p, R, cats, b);
      });
    });
  }
  function loadOld(p, R, cats, b) {
      return cacheAll().then(function (all) {
        var hit = FS.cacheFind(all, p, R, cats, Date.now(), KEEP_MS);
        if (hit) { var age = Date.now() - hit.t; return { els: within(hit.els, p, R), cached: true, age: age, refresh: age > FRESH_MS }; }
        if (b) return { els: within(b.j.elements, p, R), bundle: b.j.name + ' (' + b.j.date + ')', refresh: true };
        return loadLive(p, R, cats);
      });
  }
  function loadLive(p, R, cats, quiet) {
    var my = st.seq; // 새 검색이 시작됐으면 안내 문구를 덮어쓰지도, 다시 시도하지도 않음
    var q = FS.buildOverpassQuery(p, R, cats.concat(['cctv']));
    var opts = { timeout: 45000, hedgeMs: 12000, startIndex: st.endpointStart };
    return (navigator.onLine ? FS.fetchHedged(FS.OVERPASS_ENDPOINTS, q, fetcher, opts) : Promise.reject(new Error('offline'))) // 인터넷이 없으면 기다리지 않고 저장본으로
      .catch(function (e) { if (my !== st.seq || !navigator.onLine) throw e; if (!quiet) $('#summary').textContent = '지도 서버가 바빠 8초 뒤 한 번 더 시도합니다…'; return wait(8000).then(function () { return FS.fetchHedged(FS.OVERPASS_ENDPOINTS, q, fetcher, opts); }); })
      .then(function (r) {
        st.endpointStart = Math.max(0, FS.OVERPASS_ENDPOINTS.indexOf(r.url)); // 잘 되던 서버부터
        cachePut({ lat: p.lat, lon: p.lon, R: R, cats: cats.slice(), t: Date.now(), els: r.json.elements });
        return { els: r.json.elements };
      }, function () {
        // 서버 전부 실패: 조금이라도 겹치는 저장 자료라도 보여 줌
        return cacheAll().then(function (all) {
          var c = FS.cacheFind(all, p, 0, [], Date.now(), Infinity);
          if (c) return { els: within(c.els, p, R), offline: true, age: Date.now() - c.t };
          throw new Error('offline');
        });
      });
  }

  function build(els, kr) {
    var osm = els.map(FS.classifyOsm).filter(Boolean);
    var all = FS.dedupe(osm.concat(kr || []));
    all.forEach(function (it) { it.reports = (it.mergedIds || [it.id]).reduce(function (a, id) { return a.concat(st.reports[id] || []); }, []).sort(function (a, b) { return a.t - b.t; });
      if (it.fee !== 'na' && it.reports.some(function (r) { return r.type === 'paid'; })) { it.fee = 'paid'; it.feeInferred = false; } }); // 유료였다고 적은 곳은 다음에도 유료로
    return all;
  }
  function useful(items, p) {
    if (st.mode === 'cctv') return items.filter(function (it) { return it.cat === 'cctv'; }).length;
    return FS.rank(items, p, st.mode, { now: nowAt(p), cats: st.cats, strictFree: $('#optStrict').checked }).list.filter(function (e) { return st.flags.camp || st.flags.shelter ? passFlags(e) : !e.it.extra.season; }).length; // 은행·주민센터 쉼터만 많다고 넓혀 찾기를 멈추지 않게
  }

  // 새 검색이 오면 앞 검색 결과는 버림(v0.3: 예전엔 「찾는 중」이면 다른 단추가 안 먹었음)
  st.seq = 0;
  function search(p, opts) {
    opts = opts || {};
    var my = ++st.seq; st.pos = p; var tzJob = FS.inKorea(p) || airports ? null : Promise.race([getAirports(), wait(2500)]);
    var R = opts.radius || FS.PARAMS.radiusSteps[st.mode === 'rest' ? 2 : st.mode === 'urgent' ? 0 : 1];
    var cats = st.cats.slice(); if (st.mode === 'rest') MODE_CATS.rest.forEach(function (c) { if (cats.indexOf(c) < 0) cats.push(c); });
    $('#summary').textContent = '찾는 중… (반경 ' + FS.fmtDist(R) + ')'; $('#sheet').classList.add('loading'); $('#btnHere').hidden = true; $('#speed').textContent = '';
    if (st.lastQuery && FS.haversine(st.lastQuery.pos, p) > st.lastQuery.radius) { layer.clearLayers(); cctvLayer.clearLayers(); st.items = []; $('#list').innerHTML = '<li><div class="li-main"><div class="li-name">새 지역을 찾고 있어요…</div><div class="li-why">처음 찾는 곳은 1분까지 걸릴 수 있어요</div></div></li>'; }
    var t0 = performance.now(), expansions = 0, shown = false;
    // v0.6.8 지도 서버가 느려도 앱에 든 전국 공공데이터(주차장·화장실)는 먼저 보여 줌
    function early(k, radius) {
      if (my !== st.seq || st.mode === 'cctv') return;
      var all = build([], k); if (!useful(all, p)) return;
      shown = true; st.items = all; st.cctvIdx = FS.buildIndex(all, 'cctv'); st.more = true;
      st.lastQuery = { pos: p, radius: radius, t: Date.now(), cats: [], ms: Math.round(performance.now() - t0), from: 'kr' };
      render(!opts.quiet); $('#sheet').classList.remove('loading'); $('#summary').textContent = '더 찾는 중… 먼저 ' + $('#summary').textContent;
    }
    function step(radius) {
      var krJob = krInBox(p, radius);
      // CCTV 만 볼 때 앱 안에 자료가 있으면 지도 서버를 기다리지 않음
      var areaJob = st.mode === 'cctv' ? krJob.then(function (k) { return k.some(function (it) { return it.cat === 'cctv'; }) ? { els: [], stored: true } : FS.inKorea(p) ? { els: [], stored: true, refresh: true } : loadArea(p, radius, cats); }) : st.flags.shelter ? krJob.then(function () { return { els: [], stored: true }; }) : loadArea(p, radius, cats); // 쉼터는 앱에 든 공공자료에만 있음
      var areaDone = false;
      areaJob = areaJob.then(function (a) { areaDone = true; return a; }, function (e) { areaDone = true; return krJob.then(function (k) { if (my === st.seq && useful(build([], k), p)) return { els: [], stored: true, failed: true }; throw e; }); });
      krJob.then(function (k) { return wait(shown ? 0 : 1200).then(function () { if (!areaDone) early(k, radius); }); }).catch(function (e) { console.error(e); });
      return Promise.all([areaJob, krJob, tzJob]).then(function (res) {
        if (my !== st.seq) throw 'stale';
        var all = build(res[0].els, res[1]);
        var nextR = FS.nextRadius(radius, useful(all, p), FS.PARAMS);
        if (nextR && expansions < 2 && !res[0].offline && !res[0].failed && !st.flags.shelter && !(st.mode === 'cctv' && nextR > 5000)) { expansions++; $('#summary').textContent = '조금 더 넓게 찾는 중… (' + FS.fmtDist(nextR) + ')'; return step(nextR); }
        return { all: all, radius: radius, src: res[0], kr: res[1] };
      });
    }
    step(R).then(function (r) {
      st.items = r.all; st.cctvIdx = FS.buildIndex(r.all, 'cctv');
      st.lastQuery = { pos: p, radius: r.radius, t: Date.now(), cats: r.src.failed ? [] : cats, ms: Math.round(performance.now() - t0), from: r.src.failed ? 'kr' : r.src.bundle || r.src.stored ? 'bundle' : r.src.cached ? 'cache' : r.src.offline ? 'offline' : 'live' };
      $('#btnHere').hidden = true;
      if (r.src.bundle) toast('미리 받아 둔 지역 자료 사용: ' + r.src.bundle, 2500);
      if (r.src.offline) toast('인터넷이 안 돼서 ' + Math.round(r.src.age / 60000) + '분 전 저장 자료를 보여 줍니다', 4000);
      if (r.src.failed) toast('지도 서버가 바빠 앱에 든 공공데이터만 보여 드려요. 잠시 뒤 다시 찾아 보세요', 4500);
      st.more = !!r.src.refresh; render(!opts.quiet && !shown); // 움직이며 다시 찾을 때는 보던 지도를 건드리지 않음
      // 저장본이 10분 넘었으면 화면은 그대로 두고 뒤에서 최신 자료로 바꿈
      if (r.src.refresh) loadLive(p, r.radius, cats, true).then(function (fresh) {
        if (my !== st.seq) return;
        st.items = build(fresh.els, r.kr); st.cctvIdx = FS.buildIndex(st.items, 'cctv');
        st.more = false; st.lastQuery.from = 'live'; render(false); if (st.mode !== 'cctv' || st.items.length) toast('최신 자료로 바꿨어요', 1800);
      }).catch(function () { if (my === st.seq) { st.more = false; render(false); } });
    }).catch(function (e) {
      if (e === 'stale' || my !== st.seq) return;
      if (!(e instanceof Error && e.message === 'offline')) console.error(e); // 프로그램 오류가 「서버가 바빠요」로 숨지 않게
      var off = !navigator.onLine, far = st.lastQuery && FS.haversine(st.lastQuery.pos, p) > 1000; // 멀리 옮겼으면 앞 동네 목록을 남기지 않음
      if (far) { st.items = []; st.lastQuery = null; render(); }
      $('#summary').textContent = off ? '인터넷이 없어요 · 이곳 자료는 아직 휴대폰에 없어요' : '자료를 못 받았습니다. 잠시 뒤 다시 해 주세요.';
      if (!st.items.length) $('#list').innerHTML = '<li><div class="li-main"><div class="li-name">' + (off ? '이곳 자료가 휴대폰에 없어요' : '지도 자료 서버가 바빠요') + '</div><div class="li-why">' + (off ? '인터넷이 될 때 한 번 찾아 두면 다음에는 그냥 볼 수 있어요' : '잠시 뒤 같은 단추를 다시 눌러 주세요') + '</div></div></li>';
      toast(off ? '인터넷이 없어 새 자료를 받지 못해요' : '지도 자료 서버가 응답하지 않습니다 (모든 예비 서버 실패)', 4000);
    }).then(function () { if (my === st.seq) $('#sheet').classList.remove('loading'); });
  }

  // ── 목록·지도 그리기 ──
  function pinIcon(it, small) {
    var c = FS.CATS[it.cat]; var sz = small ? 22 : 28;
    return L.divIcon({ className: '', iconSize: [sz, sz], html: '<div class="pin' + (it.fee === 'free' ? ' free' : '') + '" style="width:' + sz + 'px;height:' + sz + 'px;background:' + c.color + '">' + c.icon + '</div>' });
  }
  function feeTag(it) {
    if (it.fee === 'na') return '';
    var cls = it.fee === 'free' ? 'free' : (it.fee === 'paid' || it.fee === 'mixed') ? 'paid' : '';
    return '<span class="tag ' + cls + '">' + FS.FEE_KO[it.fee] + (it.feeInferred && it.fee === 'free' ? '?' : '') + '</span>';
  }
  var SUB_KO = { viewpoint: '전망 좋은 곳', beach: '바닷가', library: '도서관', museum: '박물관·미술관', park: '공원', garden: '정원', temple: '절', nature: '자연 명소', mountain: '산·봉우리', island: '섬', port: '항구·포구', cave: '동굴', heritage: '역사·유적', village: '마을·거리',
    trail: '둘레길', theme: '테마파크·동물원', landmark: '명소', culture: '문화시설', experience: '체험',
    public_bath: '목욕탕', shower: '샤워장', laundry: '빨래방·세탁소', underground: '지하', 'multi-storey': '주차빌딩', surface: '평면', street_side: '길가', lane: '노상', rooftop: '옥상',
    camp_site: '야영장', caravan_site: '오토캠핑장', hostel: '호스텔', hotel: '호텔', motel: '모텔', guest_house: '게스트하우스',
    alpine_hut: '산장', wilderness_hut: '무인 대피소', shelter: '쉼터·정자', apartment: '숙소', supermarket: '슈퍼마켓', department_store: '백화점',
    wholesale: '창고형 마트', mall: '쇼핑몰', restaurant: '식당', fast_food: '패스트푸드', cafe: '카페', food_court: '푸드코트' };
  function subKo(s) { return SUB_KO[s] || s; }
  function title(it) { return it.name ? it.name + (it.extra && it.extra.en && !/[가-힣]/.test(it.name) ? ' (' + it.extra.en + ')' : '') : (FS.CATS[it.cat].ko + (it.sub ? ' · ' + subKo(it.sub) : '')); }

  // ── 외국 이름을 한글로(v0.12). 링크·택시·즐겨찾기·공유에는 현지 이름(title)을 그대로 씀 ──
  var hgOn = localStorage.getItem('fs_hangul') !== '0', hgCc = '';
  function hangul(it, cc) { return hgOn && it.name && !FS.inKorea(it) ? FSHangul.read(it.name, cc === undefined ? hgCc : cc, it.extra && it.extra.en) : null; }
  function koName(it, cc) { var h = hangul(it, cc); return h ? h.ko : title(it); }
  /** 목록·상세에 쓸 이름: 한글을 앞에, 현지 글자를 작게 */
  function nameHtml(it, cc) {
    var h = hangul(it, cc), org = h ? it.name : it.extra && it.extra.org && hgOn ? it.extra.org : '';
    return org ? esc(h ? h.ko : it.name) + ' <small class="org" translate="no">' + esc(org) + '</small>' : esc(title(it));
  }
  // 가까이 보면 표시 옆에 한글 이름표. 지도 그림 속 글자는 바꿀 수 없어 위에 얹음
  var tagLayer = L.layerGroup().addTo(map), tagRows = [];
  function drawTags() {
    tagLayer.clearLayers(); if (!hgOn || map.getZoom() < 14 || !tagRows.length) return;
    var size = map.getSize(), put = [], n = 0, same = {};
    tagRows.forEach(function (e) {
      if (n >= (map.getZoom() < 16 ? 8 : 14)) return; var h = hangul(e.it), text = h ? h.ko : e.it.extra && e.it.extra.org ? e.it.name : ''; if (!text) return; text = text.length > 14 ? text.slice(0, 13) + '…' : text;
      var p = map.latLngToContainerPoint([e.it.lat, e.it.lon]), w = text.length * 12 + 10; if (p.x < 0 || p.y < 0 || p.x > size.x || p.y > size.y) return;
      if (put.some(function (q) { return Math.abs(q[0] - p.x) < (q[2] + w) / 2 && Math.abs(q[1] - p.y) < 22; })) return;
      if ((same[text] = (same[text] || 0) + 1) > 2) return; // 같은 가게 이름만 가득하지 않게
      put.push([p.x, p.y, w]); n++;
      L.marker([e.it.lat, e.it.lon], { interactive: false, keyboard: false, zIndexOffset: 500, icon: L.divIcon({ className: 'kotag', iconSize: [w, 18], iconAnchor: [w / 2, -13], html: '<span>' + esc(text) + '</span>' }) }).addTo(tagLayer);
    });
  }
  map.on('moveend', drawTags);

  // 새 여행경보를 받아 두고(인터넷이 없으면 지난번 것) 보이던 목록도 고침
  try { FSAlert.use(JSON.parse(localStorage.getItem('fs_alert') || 'null')); } catch (e) { }
  function newAlert() {
    if (!navigator.onLine) return; fetch('data/alert.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
      var was = FSAlert.DATE; if (!FSAlert.use(j)) return; try { localStorage.setItem('fs_alert', JSON.stringify(j)); } catch (e) { } if (j.date !== was && st.items && st.items.length) render();
    }).catch(function () { });
  }
  newAlert(); window.addEventListener('online', newAlert); document.addEventListener('visibilitychange', function () { if (!document.hidden) newAlert(); });

  /** 외교부 여행경보 한 줄. all: 1단계와 경보 없음도 보임 */
  function alertBox(cc, p, all) {
    var a = FSAlert.at(cc, p); if (!a || a.rank < 2 && !all) return '';
    if (a.unknown) return '⚠️ 이 나라의 여행경보는 앱에 없어요. <a target="_blank" rel="noopener" href="' + a.url + '">외교부에서 확인하세요</a>';
    var ko = a.ko || (W5.COUNTRIES[cc] || {}).ko || '';
    return (a.rank >= 3 ? '⛔ ' : a.rank >= 2 ? '⚠️ ' : 'ℹ️ ') + '<b>' + (a.lv ? '외교부 여행경보 ' + a.name : '외교부 여행경보 없음') + '</b> · ' + ko + (a.where ? ' ' + a.where : '') + (a.act ? '<br>' + a.act + '.' : '') + (a.more && (all || a.rank >= 2) ? ' ' + a.more : '') +
      '<br><small>' + a.date + ' 기준' + (a.old ? '(오래됐어요)' : '') + ' · <a target="_blank" rel="noopener" href="' + a.url + '">지금 경보 확인</a></small>';
  }
  function alertCls(cc, p) { var a = FSAlert.at(cc, p); return 'alert' + (a && a.rank >= 3 ? ' red' : a && a.rank >= 2 ? ' amber' : ''); }

  function render(fit) {
    layer.clearLayers(); cctvLayer.clearLayers(); tagLayer.clearLayers(); tagRows = [];
    var p = st.pos; if (!p) return; hgCc = W5.countryAt(p, airports) || '';
    if (st.mode === 'cctv') return renderCctv(p, fit);
    var ctx = { now: nowAt(p), cats: st.cats, strictFree: $('#optStrict').checked, cctvIndex: st.cctvIdx, camps: true };
    var rows, dropped = 0;
    if (st.mode === 'rest') {
      rows = FS.restCombos(st.items, p, ctx).slice(0, 40);
    } else {
      var r = FS.rank(st.items, p, st.mode, ctx); rows = r.list; dropped = r.dropped;
      if ($('#optWalk').checked) rows.sort(function (a, b) { return (a.d - b.d) - (b.score - a.score) * 300; });
    }
    var before = rows.length; rows = rows.filter(passFlags); dropped += before - rows.length;
    if (st.sort === 'dist') rows = rows.slice().sort(function (a, b) { return a.d - b.d; });
    rows = rows.slice(0, st.mode === 'rest' ? 40 : 60);
    $('#btnSort').textContent = st.sort === 'dist' ? '가까운 순 ▾' : '추천순 ▾';
    if ($('#optCctv').checked) st.items.forEach(function (it) {
      if (it.cat === 'cctv') L.circleMarker([it.lat, it.lon], { renderer: cctvCanvas, radius: 3.5, stroke: false, fillColor: '#475569', fillOpacity: .55, interactive: false }).addTo(cctvLayer);
    });
    var html = rows.map(function (e, i) {
      var it = e.it, c = FS.CATS[it.cat];
      L.marker([it.lat, it.lon], { icon: pinIcon(it, i > 15), title: koName(it) }).on('click', function () { showDetail(e); }).addTo(layer);
      return '<li data-i="' + i + '" style="--c:' + c.color + '"><div class="badge" style="background:' + c.color + '">' + c.icon + '</div><div class="li-main"><div class="li-name">' + (isFav(it) ? '★ ' : '') + nameHtml(it) + '</div>' +
        '<div class="li-why">' + feeTag(it) + e.why.filter(function (w) { return !/^무료|요금 모름/.test(w); }).map(function (w) { return '<span class="tag' + (/닫힘|엇갈림/.test(w) ? ' warn' : '') + '">' + esc(w) + '</span>'; }).join('') + '</div></div>' +
        '<div class="li-dist">' + FS.fmtDist(e.d) + '<small>' + FS.travelText(e.d) + '</small></div></li>';
    }).join('');
    tagRows = rows; drawTags();
    var rule = st.mode === 'rest' ? '<li class="rule">차 안에서 쉬기만 하세요. 공영주차장에서 텐트·취사·불 피우기는 과태료 30만~50만 원입니다. 텐트는 목록의 야영장에서 치세요. <button type="button" data-rule="1">차박 안전 보기</button></li>' : '';
    var al = alertBox(hgCc, p); if (al) rule = '<li class="rule ' + alertCls(hgCc, p) + '">' + al + '</li>' + rule;
    var one = FSUI.ui === 'ai' && rows.length ? '<li class="pickone"></li><li class="ideas"></li>' : '';
    $('#list').innerHTML = rule + one + (html || '<li><div class="li-main"><div class="li-name">' + (st.more ? '가까운 자료에는 없어서 더 받는 중입니다' : '조건에 맞는 곳이 없습니다') + '</div><div class="li-why">' + (st.cats.indexOf('toilet') >= 0 && W5.countryAt(p, airports) === 'CN' ? '중국은 공항·역·백화점 <b>건물 안 화장실</b>이 공개 지도에 거의 없어요. 건물에서 <b lang="zh-CN">卫生间</b> 또는 <b lang="zh-CN">洗手间</b> 표지를 찾으세요.<br>' : '') +
      (st.flags.shelter ? '누구나 쓸 수 있는 쉼터만 나옵니다. 경로당처럼 회원이 쓰는 곳은 뺐어요. ' : '') +
      (Object.keys(st.flags).some(function (k) { return st.flags[k]; }) ? '위쪽 거르기(지금 열림·24시간 등)를 끄거나 ' : '') + '분류를 더 고르거나 지도를 옮겨 다시 찾아 보세요.</div></div></li>');
    if (st.lastQuery) $('#speed').textContent = { kr: '공공데이터', bundle: '지역 묶음', cache: '저장본', offline: '오프라인', live: '실시간' }[st.lastQuery.from] + ' · ' + (st.lastQuery.ms < 1000 ? st.lastQuery.ms + 'ms' : (st.lastQuery.ms / 1000).toFixed(1) + '초');
    document.body.classList.toggle('roomy', !!(one && rule)); // 안내가 위에 있으면 목록을 넓혀 「여기로 가기」가 보이게
    if (one) drawOne(rows, 0);
    $('#list').onclick = function (ev) { if (ev.target.closest('[data-rule]')) return openToday('safe');
      var o = ev.target.closest('[data-one]'), idea = ev.target.closest('[data-idea]'); if (idea) { $('#q').value = idea.dataset.idea; return runQuery(idea.dataset.idea); }
      if (o) { var n = +o.dataset.one; return o.dataset.next ? drawOne(rows, (n + 1) % rows.length) : showDetail(rows[n]); }
      var li = ev.target.closest('li[data-i]'); if (li) showDetail(rows[+li.dataset.i]); };
    var nFree = rows.filter(function (e) { return e.it.fee === 'free'; }).length;
    $('#summary').textContent = (st.mode === 'rest' ? '쉼 세트 ' : st.mode !== 'basic' ? modeKo(st.mode) + ' · ' : '') + rows.length + '곳 · 무료 ' + nFree + (dropped ? ' · 조건 밖 ' + dropped : '') + ' · 반경 ' + FS.fmtDist(st.lastQuery ? st.lastQuery.radius : 0);
    if (fit) fitRows(rows, p);
  }
  var oneRing = null;
  /** 「AI 한 곳」 카드: 추천 순서를 그대로 쓰고 까닭과 모르는 점을 함께 보임. 휴대폰 안에서 계산 */
  function drawOne(rows, n) {
    var e = rows[n], it = e.it, why = e.why.filter(function (w) { return w && !/^무료|요금 모름/.test(w); }), dist = st.sort === 'dist', bad = why.filter(function (w) { return /닫힘|엇갈림|모름|확인/.test(w); }), good = why.filter(function (w) { return bad.indexOf(w) < 0; });
    $('#list .pickone').innerHTML = '<p class="hi">' + (n ? (n + 1) + '번째로 ' + (dist ? '가까운 곳이에요' : '좋은 곳이에요') : dist ? '여기가 제일 가까워요' : rows.length > 1 ? rows.length + '곳을 견줘 보니 여기가 제일 좋아요' : '조건에 맞는 곳은 여기예요') + '</p><h2>' + nameHtml(it) + '</h2><p class="far">' + FS.CATS[it.cat].ko + ' · ' + FS.fmtDist(e.d) + ' · ' + FS.travelText(e.d) + '</p>' +
      '<p class="why">' + feeTag(it) + (good.length ? ' ' + esc(good.join(' · ')) : '') + (bad.length ? '<br>⚠️ 가기 전에 보세요: ' + esc(bad.join(' · ')) : '') + '</p><div class="acts"><button type="button" data-one="' + n + '">여기로 가기</button>' + (rows.length > 1 ? '<button type="button" data-next="1" data-one="' + n + '">다른 곳</button>' : '') + '</div>';
    $('#list .ideas').innerHTML = '<p>지금 시간에 많이 필요한 것</p><div>' + FSUI.ideas(nowAt(st.pos).getHours()).map(function (x) { return '<button type="button" data-idea="' + x[2] + '">' + x[0] + ' ' + x[1] + '</button>'; }).join('') + '</div>';
    document.querySelectorAll('#list li[data-i]').forEach(function (li) { li.hidden = +li.dataset.i === n; });
    if (oneRing) layer.removeLayer(oneRing); // 지도에서도 어느 곳인지 보이게
    oneRing = L.marker([it.lat, it.lon], { icon: L.divIcon({ className: 'onering', iconSize: [58, 58] }), interactive: false, zIndexOffset: -500 }).addTo(layer);
    if (n) { var v = viewBox(), q = map.latLngToContainerPoint([it.lat, it.lon]), low = Math.min(v.b, $('#sheet').getBoundingClientRect().top); if (q.x < v.l + 30 || q.x > v.r - 70 || q.y < v.t + 30 || q.y > low - 30) goTo(it); }
  }
  function fitRows(rows, p) {
    if (rows.length) {
      var b = L.latLngBounds(rows.slice(0, 12).map(function (e) { return [e.it.lat, e.it.lon]; }).concat([[p.lat, p.lon]]));
      var v = viewBox();
      if (track) rows.slice(0, 12).forEach(function (e) { b.extend([2 * p.lat - e.it.lat, 2 * p.lon - e.it.lon]); }); // 내 위치를 한가운데로
      map.fitBounds(b, { paddingTopLeft: [v.l + 20, v.t + 16], paddingBottomRight: [20, window.innerHeight - v.b + 16], maxZoom: 17, animate: false });
    }
  }
  // ── v0.6.6 CCTV 화면 ── 위치만 보여 줌. 방범 영상은 공개되지 않으므로 공식 공개 영상으로 이어 줌
  function renderCctv(p, fit) {
    document.body.classList.remove('roomy');
    var rows = st.items.filter(function (it) { return it.cat === 'cctv'; }).map(function (it) { return { it: it, d: FS.haversine(p, it), n: it.extra.cams || 1 }; }).sort(function (a, b) { return a.d - b.d; });
    var sum = function (m) { return rows.reduce(function (n, e) { return n + (e.d <= m ? e.n : 0); }, 0); };
    rows.slice(60).forEach(function (e) { L.circleMarker([e.it.lat, e.it.lon], { renderer: cctvCanvas, radius: 6, color: '#fff', weight: 1.5, fillColor: '#0f172a', fillOpacity: .8, interactive: false }).addTo(cctvLayer); });
    var near = rows.slice(0, 60), marks = near.map(function (e, i) {
      return L.marker([e.it.lat, e.it.lon], { title: 'CCTV ' + e.n + '대', icon: L.divIcon({ className: '', iconSize: [34, 34], html: '<div class="cam">📷<b>' + e.n + '</b></div>' }) }).on('click', function () { pick(i, true); }).addTo(layer);
    });
    function pick(i, fromMap) {
      marks.forEach(function (m, k) { var el = m.getElement(); if (el) el.firstChild.classList.toggle('on', k === i); m.setZIndexOffset(k === i ? 9000 : 0); });
      document.querySelectorAll('#list li[data-i]').forEach(function (li) { var on = +li.dataset.i === i; li.classList.toggle('sel', on); if (on && fromMap) li.scrollIntoView({ block: 'nearest' }); });
      if (!fromMap) { track = false; goTo(near[i].it, 18); }
    }
    $('#list').innerHTML = '<li class="camtop"><div class="camsum"><span><b>' + sum(100) + '</b>대<small>100m 안</small></span><span><b>' + sum(300) + '</b>대<small>300m 안</small></span><span><b>' + sum(1000) + '</b>대<small>1km 안</small></span></div>' +
      '<button type="button" data-live="1" class="bigbtn">📺 실시간 영상 보는 곳</button></li>' +
      (near.map(function (e, i) { var w = FS.dirTo(p, e.it); return '<li data-i="' + i + '"><div class="badge" style="background:#0f172a"><i style="transform:rotate(' + w.deg + 'deg)">↑</i></div><div class="li-main"><div class="li-name">' + w.ko + ' · 카메라 ' + e.n + '대</div><div class="li-why">누르면 지도에서 보여 드려요</div></div><div class="li-dist">' + FS.fmtDist(e.d) + '<small>' + FS.travelText(e.d) + '</small></div></li>'; }).join('') || (
        krCctv.failed ? '<li><div class="li-main"><div class="li-name">CCTV 자료를 받지 못했어요</div><div class="li-why">인터넷 연결을 확인하고 CCTV 단추를 다시 눌러 주세요</div></div></li>' :
        '<li><div class="li-main"><div class="li-name">이 근처는 앱에 CCTV 자료가 없어요</div><div class="li-why">CCTV가 없다는 뜻은 아닙니다. ' + (FS.inKorea(p) ? '이 시·군이 공공자료에 아직 올리지 않았을 수 있어요.' : '해외는 지도 사용자가 올린 것만 나와요.') + (st.more ? ' 다른 자료도 찾는 중…' : '') + '</div></div></li>'));
    $('#list').onclick = function (ev) { if (ev.target.closest('[data-live]')) return $('#live').showModal(); var li = ev.target.closest('li[data-i]'); if (li) pick(+li.dataset.i); };
    $('#summary').textContent = !rows.length && krCctv.failed ? 'CCTV 자료를 받지 못했어요' : 'CCTV ' + rows.length + '곳 · 가까운 순';
    if (fit) fitRows(near, p);
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function showDetail(e) {
    var it = e.it, c = FS.CATS[it.cat], kr = FS.inKorea(it), cc = W5.countryAt(it, airports) || '', hg = hangul(it, cc), local = it.extra.org || it.name;
    var nm = encodeURIComponent(title(it));
    var links = kr
      ? '<a target="_blank" rel="noopener" href="https://map.kakao.com/link/to/' + nm + ',' + it.lat + ',' + it.lon + '">카카오맵 길찾기</a>' +
        '<a target="_blank" rel="noopener" href="https://map.naver.com/p/directions/-/' + it.lon + ',' + it.lat + ',' + nm + ',,/-/car">네이버 길찾기</a>'
      : W5.countryAt(it, airports) === 'CN' ? '<a target="_blank" rel="noopener" href="https://uri.amap.com/marker?position=' + it.lon + ',' + it.lat + '&name=' + nm + '&coordinate=wgs84&callnative=1">가오더 지도(Amap)</a>' : '';
    links += '<a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + it.lat + ',' + it.lon + '">구글 길찾기</a>';
    if (it.extra.book) links += '<a target="_blank" rel="noopener noreferrer" href="' + esc(it.extra.book) + '">⛺ 예약·누리집</a>';
    var kv = [['분류', c.ko + (it.sub ? ' (' + subKo(it.sub) + ')' : '')], ['요금', FS.FEE_KO[it.fee] + (it.feeInferred ? ' (추정)' : '') + (it.feeText ? ' · ' + it.feeText : '')],
      ['운영', FS.OWNER_KO[it.owner] || '모름'], ['출입', FS.ACCESS_KO[it.access] || '모름'], ['시간', FS.hoursKo(it.hours) || '모름'],
      ['휠체어', it.wheelchair === 'yes' ? '가능' : it.wheelchair === 'no' ? '불가' : it.wheelchair || '모름'],
      ['안심', e.safety && e.safety.cams ? '반경 ' + FS.PARAMS.cctvSafetyRadius + 'm 안 CCTV ' + e.safety.cams + '대' : '근처 CCTV 정보 없음'],
      ['신뢰도', Math.round(FS.confidence(it, Date.now()) * 100) + '% · 출처 ' + it.srcs.map(function (s) { return { osm: 'OSM', kr_public: '공공데이터', user: '제보' }[s] || s; }).join('+')]];
    if (hg) kv.unshift(['현지 이름', it.name], ['읽는 소리', hg.say + (hg.rough ? ' (어림 · 실제와 다를 수 있어요)' : '')]);
    if (it.capacity) kv.splice(5 + (hg ? 2 : 0), 0, ['규모', it.capacity + '면']);
    if (it.extra.addr) kv.push(['주소', it.extra.addr]);
    if (it.extra.operator) kv.push(['관리', it.extra.operator]);
    if (it.extra.season) kv.push(['쉼터', { cold: '한파쉼터', hot: '무더위쉼터', both: '한파·무더위 쉼터' }[it.extra.season] + ' · ' + (it.extra.weekday ? '평일 ' + it.extra.weekday + '. ' : '') + '업무 시간에만 여는 곳이 많으니 밤과 주말·공휴일에는 확인하고 가세요']);
    if (it.extra.amen) kv.push(['시설', it.extra.amen]);
    if (it.extra.station) kv.push(['역 안', it.extra.station + (FS.inGate(it) ? ' (표를 찍고 들어가야 합니다)' : '') + ' · 지도에는 역 가운데로 표시됩니다']);
    if (it.extra.tour) kv.push(['확인', '여는 시간과 요금은 자료에 없으니 가기 전에 확인하세요 (한국관광공사 자료)']);
    if (it.extra.camp) kv.push(['겨울', { Y: '운영', N: '쉬는 곳' }[it.extra.winter] || '모름'], ['확인', '빈자리·요금·겨울 운영은 바뀔 수 있으니 가기 전에 확인하세요' + (it.updated ? '(고캠핑 자료 ' + it.updated.slice(0, 7) + ')' : '')]);
    if (it.extra.phone) kv.push(['전화', '<a href="tel:' + esc(it.extra.phone) + '">' + esc(it.extra.phone) + '</a>']);
    var flags = []; ['diaper:기저귀 교환대', 'shower:샤워', 'water:식수', 'power:전기', 'toilets:화장실', 'unisex:남녀공용'].forEach(function (x) { var p = x.split(':'); if (it.extra[p[0]]) flags.push(p[1]); });
    if (flags.length) kv.push(['편의', flags.join(', ')]);
    var combo = e.toilet ? '<p class="combo">🚻 화장실 ' + FS.fmtDist(e.toilet.d) + ' · ' + esc(koName(e.toilet.it, cc)) + (e.store ? '<br>🏪 ' + FS.CATS[e.store.it.cat].ko + ' ' + FS.fmtDist(e.store.d) + ' · ' + esc(koName(e.store.it, cc)) : '') + '</p>' : '';
    $('#detailBody').innerHTML = '<h3>' + nameHtml(it, cc) + '</h3><div>' + feeTag(it) + e.why.filter(function (w) { return !/요금 모름/.test(w); }).map(function (w) { return '<span class="tag">' + esc(w) + '</span>'; }).join('') + '</div>' + combo +
      '<div class="go">' + links + '</div><div class="go2"><button id="btnFav">' + (isFav(it) ? '★ 즐겨찾기 빼기' : '☆ 즐겨찾기') + '</button><button id="btnShare">🔗 위치 공유</button>' + (it.fee === 'free' ? '<button id="btnSaved">아낀 돈 적기</button>' : '') + (W5.countryAt(it, airports) === 'CN' && /[\u4e00-\u9fff]/.test(local) && ['convenience', 'parking', 'toilet', 'cctv'].indexOf(it.cat) < 0 ? '<button id="btnTaxi">🚕 기사에게 보여 주기</button>' : '') + '</div><dl class="kv">' + kv.map(function (r) { return '<dt>' + r[0] + '</dt><dd style="margin:0">' + (r[0] === '전화' ? r[1] : esc(r[1])) + '</dd>'; }).join('') + '</dl>' +
      '<h4>직접 가 보니 어땠나요?</h4><div class="rep">' +
      [['ok', '맞아요 👍'], ['paid', '유료였어요'], ['closed', '닫혀 있어요'], ['gone', '없어졌어요'], ['dirty', '이용 불편']].map(function (b) { return '<button data-r="' + b[0] + '">' + b[1] + '</button>'; }).join('') + ((it.reports || []).length ? '<button data-r="undo">내 제보 지우기</button>' : '') +
      '</div><p class="small">제보는 이 휴대폰에 저장되어 신뢰도에 바로 반영됩니다. (공유 서버는 다음 단계)</p>';
    if ($('#btnTaxi')) $('#btnTaxi').onclick = function () { var n = W5.nearPlace(it); bigSay({ big: '请带我去' + local + (n ? '，在' + n.zh + '附近' : '') + '。', ko: '이곳으로 가 주세요' + (n ? ' (' + n.ko + ' 근처)' : ''), lang: 'zh-CN' }); }; // 같은 이름의 가게가 많아 가까운 명소를 함께 알림
    $('#detailBody').querySelector('.rep').onclick = function (ev) {
      var b = ev.target.closest('[data-r]'); if (!b) return;
      if (b.dataset.r === 'undo') { (it.mergedIds || [it.id]).forEach(function (id) { delete st.reports[id]; }); keep('fs_reports', JSON.stringify(st.reports)); $('#detail').close(); toast('제보를 지웠어요. 다시 찾을게요'); return search(st.pos, { quiet: true }); }
      (st.reports[it.id] = st.reports[it.id] || []).push({ type: b.dataset.r, t: Date.now(), said: it._doubt || it.feeInferred ? it.fee + '?' : it.fee, n: title(it).slice(0, 40) }); // said: 그때 앱이 보여 준 요금
      keep('fs_reports', JSON.stringify(st.reports));
      it.reports = (it.reports || []).concat([{ type: b.dataset.r, t: Date.now() }]);
      if (b.dataset.r === 'paid') { it.fee = 'paid'; it.feeInferred = false; }
      toast('고맙습니다! 반영했어요'); $('#detail').close(); render();
    };
    $('#btnFav').onclick = function () { toggleFav(it); this.textContent = isFav(it) ? '★ 즐겨찾기 빼기' : '☆ 즐겨찾기'; render(); };
    if ($('#btnSaved')) $('#btnSaved').onclick = function () { $('#detail').close(); openToday('save', title(it)); };
    $('#btnShare').onclick = function () {
      var url = location.origin + location.pathname + '?lat=' + it.lat.toFixed(6) + '&lon=' + it.lon.toFixed(6) + '&mode=' + st.mode;
      var text = title(it) + ' (' + FS.FEE_KO[it.fee] + ')';
      if (navigator.share) navigator.share({ title: '쉼표지도', text: text, url: url }).catch(function () { });
      else if (navigator.clipboard) navigator.clipboard.writeText(text + ' ' + url).then(function () { toast('링크를 복사했어요'); }, function () { prompt('복사해 쓰세요', url); });
      else prompt('복사해 쓰세요', url);
    };
    $('#detail').showModal();
  }

  // ── 즐겨찾기(v0.3, 이 휴대폰에만 저장) ──
  var favs = []; try { favs = JSON.parse(localStorage.getItem('fs_favs') || '[]'); } catch (e) { favs = []; }
  function favKey(it) { return it.cat + ':' + it.lat.toFixed(4) + ',' + it.lon.toFixed(4); }
  function isFav(it) { var k = favKey(it); return favs.some(function (f) { return f.k === k; }); }
  function toggleFav(it) {
    var k = favKey(it);
    if (isFav(it)) favs = favs.filter(function (f) { return f.k !== k; });
    else favs.unshift({ k: k, name: title(it), cat: it.cat, lat: it.lat, lon: it.lon, t: Date.now() });
    favs = favs.slice(0, 200); keep('fs_favs', JSON.stringify(favs));
    toast(isFav(it) ? '즐겨찾기에 넣었어요' : '즐겨찾기에서 뺐어요');
  }
  function renderFavs() {
    $('#favList').innerHTML = favs.length ? favs.map(function (f, i) { return '<li data-f="' + i + '"><b style="color:' + FS.CATS[f.cat].color + '">' + FS.CATS[f.cat].icon + '</b> ' + esc(f.name) + '</li>'; }).join('')
      : '<li class="small">상세 화면에서 ☆ 를 누르면 여기에 모입니다</li>';
  }
  $('#favList').onclick = function (ev) {
    var li = ev.target.closest('[data-f]'); if (!li) return; var f = favs[+li.dataset.f];
    $('#menu').close(); st.follow = false; track = false; goTo(f, 16); search({ lat: f.lat, lon: f.lon });
  };

  // ── 내 위치 ──
  // v0.6.5 내 위치는 다른 표시 위에 그리고, 위 단추줄과 아래 목록에 가리지 않는 곳에 놓음
  map.createPane('me').style.zIndex = 640; map.getPane('me').style.pointerEvents = 'none';
  var me = null, meInfo = null, meCircle = null, track = false, watchId = null, watchOn = false;
  function viewBox() { // 지도에서 실제로 보이는 네모(px)
    var h = $('#top').getBoundingClientRect().bottom, w = window.innerWidth, H = window.innerHeight;
    if (w >= 900) return { l: 412, t: h, r: w, b: H };
    return { l: 0, t: h, r: w, b: H - $('#tabbar').offsetHeight - (document.body.classList.contains('roomy') && !$('#sheet').classList.contains('low') ? H * 0.54 : Math.min($('#sheet').offsetHeight, H * 0.36)) };
  }
  function goTo(p, z) {
    var v = viewBox(), s = map.getSize(); z = z || map.getZoom();
    map.setView(map.unproject(map.project([p.lat, p.lon], z).subtract([(v.l + v.r - s.x) / 2, (v.t + v.b - s.y) / 2]), z), z, { animate: false }); // 움직이는 중에 온 다음 이동을 지도가 버리지 않게
  }
  function setMe(c) {
    var p = { lat: c.latitude, lon: c.longitude }, acc = c.accuracy || 0, ll = [p.lat, p.lon], rough = acc > 100;
    if (!meMarker) {
      meMarker = L.marker(ll, { pane: 'me', title: '내 위치', icon: L.divIcon({ className: 'me', iconSize: [0, 0], html: '<i class="me-pulse"></i><i class="me-dir"></i><i class="me-dot"></i><b class="me-name"></b>' }) }).addTo(map).on('click', openMe);
      meCircle = L.circle(ll, { radius: 0, color: '#e11d48', weight: 1, opacity: .5, fillColor: '#e11d48', fillOpacity: .1, interactive: false }).addTo(map);
    }
    me = p; meInfo = { acc: acc, t: Date.now() }; meMarker.setLatLng(ll); meCircle.setLatLng(ll).setRadius(acc > 15 ? Math.min(acc, 3000) : 0);
    var el = meMarker.getElement(), moving = c.heading != null && !isNaN(c.heading) && c.speed > 0.8;
    el.querySelector('.me-name').textContent = rough ? '내 위치(대략)' : '내 위치';
    el.querySelector('.me-dir').style.display = moving ? 'block' : 'none';
    if (moving) el.querySelector('.me-dir').style.transform = 'rotate(' + Math.round(c.heading) + 'deg)';
    if (track && !meSeen(36)) goTo(p); else updateMe();
    return p;
  }
  function meSeen(pad) { var v = viewBox(), q = map.latLngToContainerPoint([me.lat, me.lon]); return q.x >= v.l + pad && q.x <= v.r - pad && q.y >= v.t + pad && q.y <= v.b - pad; }
  function updateMe() { // 화면 밖이면 방향과 거리를 단추로 알려 줌
    var b = $('#btnMe'); if (!me) return;
    $('#btnLocate').classList.toggle('on', track); b.hidden = meSeen(0); if (b.hidden) return;
    var v = viewBox(), q = map.latLngToContainerPoint([me.lat, me.lon]), a = Math.atan2(q.y - (v.t + v.b) / 2, q.x - (v.l + v.r) / 2) * 180 / Math.PI;
    b.style.bottom = window.innerHeight - v.b + 12 + 'px'; b.style.left = v.l + 12 + 'px';
    b.innerHTML = '<i style="transform:rotate(' + Math.round(a) + 'deg)">➤</i> 내 위치 ' + FS.fmtDist(FS.haversine(centerPos(), me));
  }
  map.on('moveend', updateMe); window.addEventListener('resize', updateMe);
  map.on('dragstart', function () { track = false; updateMe(); });
  $('#btnMe').onclick = function () { track = true; goTo(me, Math.max(map.getZoom(), 15)); updateMe(); };
  function startWatch() {
    if (watchId != null || !watchOn || document.hidden) return;
    watchId = navigator.geolocation.watchPosition(function (w) {
      var cur = { pos: setMe(w.coords), t: Date.now() };
      var kmh = w.coords.speed != null ? w.coords.speed * 3.6 : null;
      if (st.follow && FS.shouldRequery(st.lastQuery, cur, FS.PARAMS)) search(cur.pos, { radius: FS.radiusForSpeed(kmh, FS.PARAMS), quiet: true });
    }, function () { }, { enableHighAccuracy: true, maximumAge: 10000 });
  }
  document.addEventListener('visibilitychange', function () { // 화면을 껐을 때는 위치 찾기를 쉬어 배터리를 아낌
    if (document.hidden) { if (watchId != null) navigator.geolocation.clearWatch(watchId); watchId = null; } else startWatch();
  });
  function locate() {
    if (!navigator.geolocation) { toast('이 기기는 위치를 알 수 없어요. 검색을 써 주세요'); search(centerPos()); return; }
    if (me) { track = true; goTo(me, 16); } // 아는 위치를 먼저 보여 주고 다시 잼
    toast('내 위치를 찾는 중…');
    navigator.geolocation.getCurrentPosition(function (g) {
      track = false; var p = setMe(g.coords), acc = g.coords.accuracy || 0; track = true;
      goTo(p, acc > 1000 ? 13 : acc > 300 ? 15 : 16); updateMe(); search(p); st.follow = true; watchOn = true; startWatch();
      if (acc > 100) toast('위치가 대략적이에요(약 ' + FS.fmtDist(acc) + ' 안). 휴대폰 위치 설정에서 "정확한 위치"를 켜 보세요', 4500);
    }, function (e) {
      if (me) { toast('새 위치를 못 받아 마지막 위치를 보여 드려요'); return; }
      toast(e && e.code === 1 ? '위치 권한이 없어 지도 가운데로 찾습니다' : '위치를 찾지 못해 지도 가운데로 찾습니다'); search(centerPos());
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 });
  }
  function centerPos() { var v = viewBox(), c = map.containerPointToLatLng([(v.l + v.r) / 2, (v.t + v.b) / 2]); return { lat: c.lat, lon: c.lng }; }
  $('#btnLocate').onclick = locate;

  // ── v0.6.5 내 위치 카드 · 차 세운 자리 ── 차 자리는 이 휴대폰에만 저장
  var car = null, carMarker = null, addr = null;
  try { car = JSON.parse(localStorage.getItem('fs_car') || 'null'); if (car && !(isFinite(car.lat) && isFinite(car.lon))) car = null; } catch (e) { car = null; }
  function drawCar() {
    if (carMarker) carMarker.remove(); carMarker = null;
    if (car) carMarker = L.marker([car.lat, car.lon], { title: '내 차', zIndexOffset: 5000, icon: L.divIcon({ className: '', iconSize: [36, 36], html: '<div class="car">🚗</div>' }) }).addTo(map).on('click', openMe);
  }
  function saveCar(c) { car = c; if (c) keep('fs_car', JSON.stringify(c)); else localStorage.removeItem('fs_car'); drawCar(); }
  function walkTo(p, name) {
    return (FS.inKorea(p) ? '<a target="_blank" rel="noopener" href="https://map.kakao.com/link/to/' + encodeURIComponent(name) + ',' + p.lat + ',' + p.lon + '">카카오맵으로 가기</a>' : '') +
      '<a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=' + p.lat + ',' + p.lon + '">구글로 가기</a>';
  }
  function fetchAddr(p) { // 카드를 열 때만, 30m 넘게 움직였을 때만 물어봄
    if (addr && FS.haversine(addr.p, p) < 30) return Promise.resolve(addr.text);
    return geoTurn().then(function () {
      return fetch('https://nominatim.openstreetmap.org/reverse?format=json&zoom=18&accept-language=ko&lat=' + p.lat.toFixed(5) + '&lon=' + p.lon.toFixed(5));
    }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
      if (!j.display_name) throw 0; var a = j.display_name.split(', ');
      var t = FS.inKorea(p) ? a.filter(function (x) { return x !== '대한민국' && !/^\d{5}$/.test(x); }).reverse().join(' ') : j.display_name; addr = { p: p, text: t }; return t;
    });
  }
  function openMe() {
    var h = '<h3>내 위치</h3>', at = me;
    if (me) {
      var pos = me.lat.toFixed(5) + ', ' + me.lon.toFixed(5);
      h += '<p id="meAddr" class="meaddr">주소를 찾는 중…</p><p class="small">좌표 ' + pos + ' · 오차 약 ' + FS.fmtDist(meInfo.acc) + ' · ' + FS.agoText(Date.now() - meInfo.t) + ' 잼</p>' +
        '<div class="go2 mebtn"><button data-m="share">📤 카톡·문자로 보내기</button><button data-m="park">🚗 여기에 차 세웠어요</button></div>' +
        (FS.inKorea(me) ? '<p class="small">급할 때 <a href="tel:119">119</a>에 전화해 위 주소나 좌표를 읽어 주세요. 주소는 가까운 곳으로 어림한 것이라 조금 다를 수 있어요.</p>' : '');
    } else h += '<p>아직 내 위치를 몰라요. 위쪽 ◎ 단추를 눌러 주세요.</p>';
    if (car) h += '<h4>🚗 내 차</h4><p>' + (me ? '여기서 <b>' + FS.fmtDist(FS.haversine(me, car)) + '</b> · ' + FS.travelText(FS.haversine(me, car)) + ' · ' : '') + FS.agoText(Date.now() - car.t) + ' 세움</p>' +
      (car.acc > 50 ? '<p class="small">세울 때 위치 오차가 약 ' + FS.fmtDist(car.acc) + '였어요. 아래 메모를 함께 보세요.</p>' : '') +
      '<input id="carMemo" maxlength="60" aria-label="차 자리 메모" placeholder="층·기둥 번호 (예: 지하 2층 B14)" value="' + esc(car.memo || '') + '"><div class="go">' + walkTo(car, '내 차') + '</div>' +
      '<div class="go2 mebtn"><button data-m="see">지도에서 보기</button><button data-m="gone">차 뺐어요</button></div>';
    $('#meBody').innerHTML = h; if (!$('#meCard').open) $('#meCard').showModal();
    if ($('#carMemo')) $('#carMemo').oninput = function () { car.memo = this.value; keep('fs_car', JSON.stringify(car)); };
    if (me) fetchAddr(at).then(function (t) { return t; }, function () { return '주소를 못 받았어요. 아래 좌표를 써 주세요'; }).then(function (t) { if ($('#meAddr') && me === at || $('#meAddr') && FS.haversine(at, me) < 30) $('#meAddr').textContent = t; });
  }
  $('#meBody').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-m]'); if (!b) return; var m = b.dataset.m;
    if (m === 'park') {
      if (car && !confirm('앞서 기억한 차 자리를 지금 자리로 바꿀까요?')) return;
      saveCar({ lat: me.lat, lon: me.lon, acc: meInfo.acc, t: Date.now(), memo: '' }); openMe(); toast('차 자리를 기억했어요');
    } else if (m === 'gone') { saveCar(null); openMe(); toast('차 자리를 지웠어요'); }
    else if (m === 'see') { $('#meCard').close(); seeCar(); }
    else if (m === 'share') { $('#meCard').close(); openSend(); }
  });
  function seeCar() { track = false; goTo(car, 17); updateMe(); }
  $('#btnMeCard').onclick = function () { $('#menu').close(); openMe(); };
  drawCar();

  // ── v0.8.5 내 위치·사진 보내기 ── 보내는 것은 언제나 사람이 카톡·문자 앱에서 누름. 이 앱은 글과 사진을 채워 주기만 하고 어디에도 올리지 않음
  var SAYS = ['저 지금 여기 있어요', '여기로 와 주세요', '잘 도착했어요', '도와주세요'], IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1);
  var snd = { say: SAYS[0], loc: true, img: null, url: '', file: null, n: 0, busy: false };
  function sendAddr() { return me && addr && FS.haversine(addr.p, me) < 30 ? addr.text : ''; }
  function sendText() { var on = snd.loc && me; return FS.meText({ say: snd.say, p: on ? me : null, addr: sendAddr(), acc: on ? meInfo.acc : 0, clock: on ? clock(W5.localNow(me, airports, new Date(meInfo.t))) : '' }); }
  function openSend() { drawSend(); if (!$('#sendDlg').open) $('#sendDlg').showModal(); if (!me || Date.now() - meInfo.t > 60000) sendLocate(); else sendRefresh(); }
  function sendLocate() { // 보내기 직전 위치를 다시 잼. 보고 있던 지도는 움직이지 않음
    if (!navigator.geolocation) return sendState('이 휴대폰에서는 위치를 알 수 없어요. 한마디와 사진만 보낼 수 있어요.');
    if (snd.busy) return; snd.busy = true; sendState('지금 위치를 재는 중…');
    navigator.geolocation.getCurrentPosition(function (g) { snd.busy = false; var t = track; track = false; setMe(g.coords); track = t; updateMe(); sendRefresh(); },
      function (e) { snd.busy = false; sendRefresh(); if (e && e.code === 1) sendState('위치 권한이 꺼져 있어요. 휴대폰 설정에서 위치를 허용하면 위치도 보낼 수 있어요.'); else if (!me) sendState('위치를 못 찾았어요. 하늘이 보이는 곳에서 다시 재 보세요.'); else sendState('새로 재지 못해 ' + FS.agoText(Date.now() - meInfo.t) + ' 위치를 씁니다.'); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
  }
  function sendState(t) { if ($('#sendState')) $('#sendState').textContent = t; }
  function sendRefresh() { // 글과 사진 속 글씨를 지금 위치로 맞춤
    if (!$('#sendPrev')) return; $('#sendPrev').textContent = sendText() || '(보낼 글이 없어요)';
    if (me && snd.loc) sendState((meInfo.acc > 100 ? '위치가 대략적이에요. ' : '위치를 쟀어요. ') + '오차 약 ' + FS.fmtDist(meInfo.acc) + ' · ' + FS.agoText(Date.now() - meInfo.t));
    else if (!snd.loc) sendState('위치는 빼고 보냅니다.');
    if (me && snd.loc && !sendAddr()) { var at = me; fetchAddr(at).then(function () { if (me && FS.haversine(at, me) < 30 && sendAddr() && $('#sendPrev')) { $('#sendPrev').textContent = sendText(); drawPhoto(); } }, function () { }); }
    drawPhoto();
  }
  function drawSend() {
    $('#sendBody').innerHTML = '<div class="pick">' + SAYS.map(function (x) { return '<button type="button" class="chip" data-say="' + x + '" aria-pressed="' + (x === snd.say) + '">' + x + '</button>'; }).join('') + '</div>' +
      '<input type="text" id="sendSay" maxlength="80" aria-label="함께 보낼 한마디" value="' + esc(snd.say) + '">' +
      '<label class="chk"><input type="checkbox" id="sendLoc"' + (snd.loc ? ' checked' : '') + '> 내 위치도 함께 보내기</label>' +
      '<p class="small"><span id="sendState"></span> <button type="button" class="chip" data-s="again">위치 다시 재기</button></p>' +
      '<div class="sendbtns"><label>📷 사진 찍기<input type="file" id="sendCam" accept="image/*" capture="environment" hidden></label><label>🖼️ 앨범에서 고르기<input type="file" id="sendPick" accept="image/*" hidden></label></div><div id="sendPhoto"></div>' +
      '<b class="small">이렇게 보냅니다</b><div id="sendPrev" class="sendprev"></div>' +
      '<div class="sendbtns"><button type="button" class="kakao" data-s="kakao">💬 카톡으로</button><button type="button" class="sms" data-s="sms">✉️ 문자로</button><button type="button" class="all" data-s="copy">글만 복사하기</button></div>' +
      '<p class="small">받을 사람은 다음 화면에서 고릅니다. 직접 누르기 전에는 아무것도 보내지 않아요.' + (window.FSApp && window.FSApp.sendOut ? '' : ' 「카톡으로」를 누르고 앱 목록이 뜨면 카카오톡을 고르세요.') + ' 문자, 특히 사진 문자는 통신 요금제에 따라 요금이 나올 수 있어요.</p>' +
      '<p class="small">위치를 받은 사람은 내가 있는 곳을 알게 됩니다. 믿을 수 있는 사람에게만 보내세요. 위급할 때는 먼저 <a href="tel:' + (!me || FS.inKorea(me) ? '119">119' : '112">112(현지 긴급번호는 「안심」에서 확인)') + '</a>에 전화하세요.</p>';
  }
  // 사진: 긴 쪽 1600px 로 줄여 새로 그림(사진 파일 속 숨은 위치 정보도 지워짐). 위치를 켰으면 아래에 주소·시각을 적음
  function wrapText(g, t, w) { var out = [], line = ''; t.split(' ').forEach(function (x) { if (line && g.measureText(line + ' ' + x).width > w) { out.push(line); line = x; } else line = line ? line + ' ' + x : x; }); if (line) out.push(line); return out; }
  function drawPhoto() {
    var n = ++snd.n, box = $('#sendPhoto'), im = snd.img; snd.file = null; if (!box) return; if (!im) { box.innerHTML = ''; return; }
    var k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k)); g.drawImage(im, 0, 0, c.width, c.height);
    if (snd.loc && me) {
      var f = Math.max(14, Math.round(Math.min(c.width, c.height) * .032)), d = W5.localNow(me, airports, new Date(meInfo.t)); g.font = '600 ' + f + 'px sans-serif';
      var ls = wrapText(g, '📍 ' + (sendAddr() ? sendAddr() + ' 근처' : '내 위치'), c.width - f * 2).concat(wrapText(g, me.lat.toFixed(5) + ', ' + me.lon.toFixed(5) + ' · ' + d.getFullYear() + '.' + (d.getMonth() + 1) + '.' + d.getDate() + ' ' + clock(d), c.width - f * 2)), h = f * (1.4 * ls.length + 1);
      g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, c.height - h, c.width, h); g.fillStyle = '#fff'; g.textBaseline = 'top';
      ls.forEach(function (x, i) { g.fillText(x, f, c.height - h + f * (.6 + 1.4 * i)); });
    }
    c.toBlob(function (b) {
      if (n !== snd.n || !b || !$('#sendPhoto')) return; if (snd.url) URL.revokeObjectURL(snd.url);
      snd.file = new File([b], '쉼표지도_사진.jpg', { type: 'image/jpeg' }); snd.url = URL.createObjectURL(b);
      $('#sendPhoto').innerHTML = '<img alt="보낼 사진" src="' + snd.url + '"><button type="button" class="chip" data-s="drop">사진 빼기</button> <span class="small">' + Math.round(b.size / 1024) + 'KB</span>';
    }, 'image/jpeg', .85);
  }
  function takePhoto(f) {
    if (!f) return; var u = URL.createObjectURL(f), im = new Image(); $('#sendPhoto').innerHTML = '<p class="small">사진을 준비하는 중…</p>';
    im.onload = function () { URL.revokeObjectURL(u); snd.img = im; drawPhoto(); };
    im.onerror = function () { URL.revokeObjectURL(u); drawPhoto(); toast('이 사진은 열 수 없어요. 다른 사진을 골라 주세요'); }; im.src = u;
  }
  function copyText(t, msg) { return navigator.clipboard ? navigator.clipboard.writeText(t).then(function () { if (msg) toast(msg, 4500); }, function () { if (msg) prompt('복사해 쓰세요', t); }) : (msg && prompt('복사해 쓰세요', t), Promise.resolve()); }
  function sendOut(kind) {
    var t = sendText(), f = snd.file, A = window.FSApp;
    if (snd.img && !f) return toast('사진을 준비하는 중이에요. 잠시 뒤 다시 눌러 주세요');
    if (!t && !f) return toast('보낼 글이나 사진을 넣어 주세요');
    if (A && A.sendOut) {
      if (!f) return A.sendOut(kind, t, ''); var rd = new FileReader(); rd.onload = function () { A.sendOut(kind, t, String(rd.result).split(',')[1]); }; return rd.readAsDataURL(f);
    }
    if (A) { if (f) return toast('사진을 보내려면 새 설치 파일이 필요해요. 설정 화면(⋯)에서 받아 주세요', 5000); return A.share(t); }
    if (f) {
      if (navigator.canShare && navigator.canShare({ files: [f] })) { copyText(t); toast('글도 복사해 두었어요. 사진만 가면 대화창에 붙여 넣으세요', 5000); return navigator.share({ files: [f], text: t }).catch(function (e) { if (e.name !== 'AbortError') toast('사진을 보내지 못했어요. 다시 눌러 주세요'); }); }
      var a = document.createElement('a'); a.href = snd.url; a.download = f.name; a.click(); return copyText(t, '여기서는 바로 보낼 수 없어 사진을 저장하고 글을 복사했어요');
    }
    if (kind === 'sms' && (IOS || /Android/.test(navigator.userAgent))) { location.href = FS.smsHref(t, IOS); return; }
    if (navigator.share) return navigator.share({ text: t }).catch(function () { });
    copyText(t, '글을 복사했어요. 카톡이나 문자에 붙여 보내세요');
  }
  $('#sendBody').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return; var d = b.dataset;
    if (d.say) { snd.say = d.say; $('#sendSay').value = d.say; document.querySelectorAll('#sendBody [data-say]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); $('#sendPrev').textContent = sendText(); }
    else if (d.s === 'again') sendLocate();
    else if (d.s === 'drop') { snd.img = null; drawPhoto(); }
    else if (d.s === 'copy') copyText(sendText(), '글을 복사했어요. 붙여 넣어 보내세요');
    else if (d.s) sendOut(d.s);
  });
  $('#sendBody').addEventListener('input', function (ev) { if (ev.target.id === 'sendSay') { snd.say = ev.target.value; document.querySelectorAll('#sendBody [data-say]').forEach(function (x) { x.setAttribute('aria-pressed', x.dataset.say === snd.say); }); $('#sendPrev').textContent = sendText() || '(보낼 글이 없어요)'; } });
  $('#sendBody').addEventListener('change', function (ev) {
    var t = ev.target; if (t.id === 'sendLoc') { snd.loc = t.checked; if (snd.loc && !me) sendLocate(); sendRefresh(); }
    else if (t.type === 'file') { takePhoto(t.files[0]); t.value = ''; }
  });
  $('#sendDlg').addEventListener('close', function () { snd.img = snd.file = null; snd.say = SAYS[0]; snd.loc = true; if (snd.url) URL.revokeObjectURL(snd.url); snd.url = ''; }); // 사진은 남기지 않음
  $('#btnSend').onclick = openSend; $('#btnSend2').onclick = function () { $('#menu').close(); openSend(); };

  $('#btnHere').onclick = function () { st.follow = track = false; updateMe(); search(centerPos()); };

  // ── 장소 검색(Nominatim, 무료·초당 1회) ──
  // v0.3 말로 찾기: 「정선 무료 화장실」「근처 24시간 편의점」「급해요」
  var lastGeo = 0, geoCache = {};
  try { geoCache = JSON.parse(localStorage.getItem('fs_geo') || '{}'); } catch (e) { geoCache = {}; }
  var recent = []; try { recent = JSON.parse(localStorage.getItem('fs_recent') || '[]'); } catch (e) { recent = []; }
  var PRESETS = ['근처 무료 화장실', '급해요', '근처 무료 주차', '차박 할 곳', '24시간 편의점', '근처 식수', '밤길 안심 화장실', '근처 캠핑장'];
  function geocode(place) {
    var key = place.toLowerCase();
    var two = W5.twoPlaces(place), known = W5.placeOf(place);
    if (two) return Promise.resolve({ ask: two }); if (known) return Promise.resolve({ lat: known.lat, lon: known.lon });
    return bundleIdx.then(function (list) { var c = FS.cityOf(place, list), cc = c ? '' : W5.countryOf(place); if (c || cc) return c || { cc: cc };
      var qd = FSOff.covers(centerPos()) || /^\s*(중국\s*)?(칭다오|칭따오|청도)(시)?\s+\S/.test(place); // 칭다오에서는 넣어 둔 이름부터(한글로 적어도 됨)
      return (qd ? FSOff.find(place, centerPos()).catch(function () { return []; }) : Promise.resolve([])).then(function (a) { return a[0] && a[0].s > 1 ? a[0] : geocodeNet(place, key); }); });
  }
  function geoTurn() { var w = Math.max(0, lastGeo + 1100 - Date.now()); lastGeo = Date.now() + w; return wait(w); } // 무료 주소 서버 예의: 한꺼번에 불려도 1초에 한 번씩 차례로
  /** 인터넷이 없거나 지명 서버가 모를 때: 이번에 연 지역 묶음 안의 장소 이름에서 찾음 */
  function inBundles(place) {
    var q = place.toLowerCase().replace(/\s+/g, ''); if (q.length < 2) return Promise.resolve(null);
    return Promise.all(Object.keys(bundleCache).map(function (k) { return bundleCache[k].catch(function () { return null; }); })).then(function (a) {
      var hit = null, here = centerPos(), lq = FSHangul.loose(place); // 가장 잘 맞고 가까운 곳. 외국 이름은 한글로 읽은 것과도 견줌
      a.forEach(function (j) { if (j) j.elements.forEach(function (e) {
        var g = e.tags || {}, c = e.lat != null ? e : e.center; if (!c || !g.name && !g['name:ko'] && !g['name:en']) return;
        var s = [g.name, g['name:ko'], g['name:en']].some(function (n) { return n && n.toLowerCase().replace(/\s+/g, '').indexOf(q) >= 0; }) ? 2.5 : 0;
        if (g.name && j.cc && j.cc !== 'KR') s = Math.max(s, FSHangul.match(lq, g.name, j.cc, g['name:en']));
        if (!s) return; var d = FS.haversine(here, c); if (!hit || s > hit.s || s === hit.s && d < hit.d) hit = { lat: c.lat, lon: c.lon, s: s, d: d, org: g.name };
      }); });
      return hit || (FSOff.covers(here) ? FSOff.find(place, here).then(function (x) { return x[0] || null; }, function () { return null; }) : null);
    });
  }
  function geocodeNet(place, key) {
    if (geoCache[key]) return Promise.resolve(geoCache[key]); // 한 번 찾은 지명은 바로
    return geoTurn().then(function () {
      return fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=ko&q=' + encodeURIComponent(place));
    }).then(function (r) { return r.json(); }).then(function (a) {
      if (!a.length) return null;
      if (a[0].addresstype === 'country') return { far: true }; // 나라 한가운데로 가지 않게
      var p = { lat: +a[0].lat, lon: +a[0].lon }; geoCache[key] = p;
      var ks = Object.keys(geoCache); if (ks.length > 200) delete geoCache[ks[0]];
      keep('fs_geo', JSON.stringify(geoCache)); return p;
    });
  }
  function runQuery(text, at) {
    hideSuggest(); $('#q').blur();
    if (FS.asksMyCar(text)) { if (car) seeCar(); else toast('기억한 차 자리가 없어요. 차를 세우고 지도의 내 위치를 눌러 저장하세요', 4000); if (car) openMe(); return; }
    var q = FS.parseQuery(text);
    recent = [text].concat(recent.filter(function (x) { return x !== text; })).slice(0, 6); keep('fs_recent', JSON.stringify(recent)); countUse(text);
    if (q.mode || q.cats.length) st.mode = q.mode || 'basic'; // 앞서 고른 「차박」 등이 남아 엉뚱한 결과가 나오지 않게
    st.cats = q.cats.length ? (st.mode === 'rest' ? MODE_CATS.rest.slice() : q.cats.slice()) : MODE_CATS[st.mode].slice();
    st.flags = { openNow: !!q.flags.openNow, open24: !!q.flags.open24, wheelchair: !!q.flags.wheelchair, camp: !!q.flags.camp, shelter: !!q.flags.shelter };
    renderChips();
    goFind(q.here ? '' : q.place, q.cats, at, q.near);
  }
  /** 고른 조건으로 그곳에 가서 찾음. place 가 비면 at('me' 내 주변 · 'map' 지도 가운데 · 'set' 정한 곳) */
  function goFind(place, cats, at, near) {
    var what = [modeKo(st.mode)].concat(cats.map(function (c) { return FS.CATS[c].ko; })).join(' · ');
    if (!place && at === 'set' && set.city) place = set.city;
    if (!place) {
      $('#sheet').classList.remove('low');
      if (at === 'map') { st.follow = track = false; updateMe(); }
      if (at === 'me') { if (!me) return locate(); st.follow = track = true; updateMe(); }
      var p = st.follow ? me || st.pos || centerPos() : centerPos(); toast((st.follow ? '내 위치' : '지도 가운데') + ' 주변 ' + what); return search(p);
    }
    $('#summary').textContent = '“' + place + '” 위치를 찾는 중…'; $('#sheet').classList.add('loading');
    var my = ++st.seq; // 앞서 하던 검색은 멈춤
    var seek = function (n) { return geocode(n).then(function (p) { return p || inBundles(n); }, function (e) { return inBundles(n).then(function (p) { if (p) return p; throw e; }); }); };
    var bare = /[가-힣]{2,}(이|가|은|는)$/.test(place) ? place.slice(0, -1).trim() : ''; // 「칭다오 공항이」처럼 토씨가 남았으면 떼고 한 번 더
    seek(place).then(function (p) { return p || !bare ? p : new Promise(function (r) { setTimeout(r, 1100); }).then(function () { return my === st.seq ? seek(bare) : null; }).then(function (q) { if (q) place = bare; return q; }); }, function (e) { if (!bare) throw e; return seek(bare).then(function (q) { if (q) place = bare; return q; }); }).then(function (p) {
      if (my !== st.seq) return;
      if (!p && near) { $('#sheet').classList.remove('loading'); return goFind('', cats, at); }
      if (!p) return lost('못 찾았어요', '지명을 바꾸거나 현지 글자로 적어 보세요');
      if (p.ask) { $('#sheet').classList.remove('loading'); render(); return askPlace(place, p.ask, cats); }
      if (p.far) { $('#sheet').classList.remove('loading'); render(); return toast('「' + place + '」은(는) 넓어서 못 찾아요. 도시 이름을 적어 주세요', 4000); }
      if (p.cc) { $('#sheet').classList.remove('loading'); render(); plFind = { cats: cats, what: what }; return openPlace(p.cc); } // 나라 이름: 도시를 고르게 함
      st.follow = false; track = false; goTo(p, 15); toast(place + (p.org && p.org !== place ? ' ' + p.org : '') + ' · ' + what); search(p);
    }).catch(function () { if (my === st.seq) lost(navigator.onLine ? '지금은 못 찾아요' : '인터넷이 없어 못 찾아요', navigator.onLine ? '지명 서버가 답하지 않아요. 잠시 뒤 다시 해 보세요' : '도시 이름이나 「칭다오 잔교」 같은 이름은 인터넷 없이도 찾을 수 있어요'); });
    // 못 찾았는데 앞의 목록만 남아 새 결과처럼 보이던 것을 막음
    function lost(a, b) { $('#sheet').classList.remove('loading'); render(); $('#summary').textContent = '“' + place + '” ' + a + (st.pos ? ' · 아래는 앞서 찾은 곳이에요' : ''); toast(b, 4000); }
  }
  /** 같은 이름이 두 나라에 있을 때 고르게 함 */
  function askPlace(name, two, cats) {
    plFind = { cats: cats, two: two, what: '' };
    $('#placeBody').innerHTML = '<p><b>어느 “' + esc(name) + '”인가요?</b></p><div class="go2">' + two.map(function (x, i) { return '<button type="button" data-two="' + i + '">' + esc(x.ko) + '</button>'; }).join('') + '</div>';
    if (!$('#placeDlg').open) $('#placeDlg').showModal();
  }
  // v0.11 목소리로 찾기: 누를 때만 듣고, 휴대폰의 음성 인식이 글자로 바꿔 줌. 소리는 앱이 저장하지 않음
  var rec = null, micT = 0;
  function micOff() { clearTimeout(micT); rec = null; $('#btnMic').classList.remove('on'); }
  window.fsHeard = function (text, why) {
    micOff(); var t = FS.spoken(text);
    if (!t) return toast(why === 'none' ? '이 휴대폰에 음성 인식이 없어요. 「Google」 앱을 설치하거나 켠 뒤 다시 눌러 주세요' : why === 'deny' ? '마이크가 막혀 있어요. 휴대폰 설정 → 앱 → 마이크를 허용해 주세요' : why === 'net' ? '인터넷이 없어 못 들었어요. 글자로 적어 주세요' : '잘 못 들었어요. 🎤을 누르고 다시 말해 주세요', 5000);
    $('#q').value = t; toast('「' + t + '」(으)로 찾을게요'); runQuery(t);
  };
  $('#btnMic').onclick = function () {
    hideSuggest(); $('#q').blur();
    if (rec) { rec.abort(); return micOff(); }
    if (window.FSApp) return window.FSApp.listen ? window.FSApp.listen(navigator.onLine) : toast('목소리로 찾으려면 새 설치 파일이 필요해요. ⋯ 메뉴에서 앱을 새로 받아 주세요', 5000);
    var R = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!R) return toast('이 브라우저는 목소리로 찾기가 안 돼요. 글자판의 마이크를 눌러 말해 주세요', 5000);
    var mine = rec = new R(), got = false; rec.lang = 'ko-KR'; rec.maxAlternatives = 1;
    rec.onresult = function (e) { if (got) return; got = true; window.fsHeard(e.results[0][0].transcript); };
    rec.onerror = function (e) { if (got || e.error === 'aborted') return; got = true; window.fsHeard('', e.error === 'network' ? 'net' : /not-allowed|service/.test(e.error) ? 'deny' : ''); };
    rec.onend = function () { if (!got && rec === mine) window.fsHeard(''); };
    try { rec.start(); } catch (e) { got = true; return window.fsHeard(''); }
    $('#btnMic').classList.add('on'); toast('듣고 있어요. 「근처 무료 화장실」처럼 말해 주세요', 5000); micT = setTimeout(function () { if (rec === mine) mine.stop(); }, 12000);
  };
  $('#searchForm').onsubmit = function (ev) { ev.preventDefault(); var t = $('#q').value.trim(); if (t) runQuery(t); };
  function showSuggest() {
    var list = recent.map(function (x) { return ['🕘', x]; }).concat(PRESETS.filter(function (x) { return recent.indexOf(x) < 0; }).map(function (x) { return ['🔎', x]; }));
    $('#suggest').innerHTML = list.map(function (x) { return '<button type="button" data-q="' + esc(x[1]) + '">' + x[0] + ' ' + esc(x[1]) + '</button>'; }).join('') +
      '<p class="small">예) 정선 무료 화장실 · 강릉 차박 · Kyoto toilet · 근처 휠체어 화장실</p>';
    $('#suggest').hidden = false;
  }
  function hideSuggest() { $('#suggest').hidden = true; }
  $('#q').addEventListener('focus', showSuggest);
  var sugN = 0;
  $('#q').addEventListener('input', function () {
    var v = $('#q').value.trim(), my = ++sugN; if (!v) return showSuggest(); hideSuggest();
    if (v.length < 2 || !FSOff.covers(centerPos())) return; // 칭다오를 보는 동안 적는 대로 비슷한 이름을 보여 줌
    setTimeout(function () { if (my !== sugN) return; FSOff.find(FS.parseQuery(v).place || '', centerPos(), 5).then(function (a) {
      if (my !== sugN || !a.length || document.activeElement !== $('#q')) return;
      $('#suggest').innerHTML = a.map(function (x) { return '<button type="button" data-at="' + x.lat.toFixed(6) + ',' + x.lon.toFixed(6) + '" data-n="' + esc(x.ko) + '">📍 ' + esc(x.ko) + (x.org !== x.ko ? ' <small class="org">' + esc(x.org) + '</small>' : '') + '</button>'; }).join(''); $('#suggest').hidden = false;
    }, function () { }); }, 250);
  });
  $('#suggest').addEventListener('mousedown', function (ev) { ev.preventDefault(); }); // 누르는 동안 입력칸 포커스 유지
  $('#suggest').addEventListener('click', function (ev) { var g = ev.target.closest('[data-at]'); if (g) { var xy = g.dataset.at.split(','), pt = { lat: +xy[0], lon: +xy[1] }; sugN++; hideSuggest(); $('#q').value = g.dataset.n; $('#q').blur(); st.follow = track = false; goTo(pt, 16); return search(pt); }
    var b = ev.target.closest('[data-q]'); if (b) { $('#q').value = b.dataset.q; runQuery(b.dataset.q); } });
  $('#q').addEventListener('blur', function () { setTimeout(hideSuggest, 150); });

  // ── v0.6.6 아래쪽 큰 단추 ──
  $('#tabbar').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return; var t = b.dataset.tab;
    if (b.dataset.do === 'today') return openToday();
    if (b.dataset.do === 'quick') return openQuick();
    $('#sheet').classList.remove('low', 'tall');
    st.mode = t === 'cctv' ? 'cctv' : 'basic'; st.cats = t === 'cctv' ? [] : [t]; st.flags = {}; renderChips(); $('#list').scrollTop = 0;
    if (!st.pos || !st.lastQuery || st.cats.some(function (c) { return st.lastQuery.cats.indexOf(c) < 0; })) { if (st.lastQuery) { st.more = true; render(true); } search(st.pos || centerPos()); } else { // 있는 자료를 먼저 보여 주고 더 찾음
      ++st.seq; $('#sheet').classList.remove('loading'); render(true); }
  });

  // ── v0.6.6 자주 찾기 모음 ── 쓴 횟수와 내가 만든 것은 이 휴대폰에만 저장
  var TPL = [['🚨', '급한 화장실', '근처 급해요 화장실'], ['🅿️', '무료 주차', '근처 무료 주차장'], ['🚻', '열린 화장실', '근처 지금 열린 화장실'], ['📷', 'CCTV', '근처 CCTV'], ['🌙', '밤길 안심', '밤길 안심 화장실 주차장'], ['🚐', '차박·쉼', '근처 차박'],
    ['🏪', '24시간 편의점', '근처 24시간 편의점'], ['🍚', '밥·카페', '근처 음식'], ['🛒', '대형마트', '근처 대형마트'], ['💧', '식수', '근처 식수'], ['🚿', '씻을 곳', '근처 샤워장'], ['⛺', '야영장·휴양림', '근처 캠핑장'], ['🏠', '한파·무더위쉼터', '근처 한파쉼터'],
    ['🌄', '풍경·쉴 곳', '근처 풍경'], ['♿', '휠체어 화장실', '근처 휠체어 화장실'], ['🚗', '내 차', '내 차']];
  var tpl = { n: {}, mine: [], sets: [] }, quickAt = 'me', draft = null;
  var SET_MODES = Object.keys(MODE_CATS);
  try { var tp = JSON.parse(localStorage.getItem('fs_tpl') || '{}'); if (tp.n && typeof tp.n === 'object') tpl.n = tp.n; if (Array.isArray(tp.mine)) tpl.mine = tp.mine.filter(function (x) { return typeof x === 'string'; }).slice(0, 12); if (Array.isArray(tp.sets)) tpl.sets = tp.sets.map(function (x) { return T6.cleanSet(x, SET_MODES); }).filter(Boolean).slice(0, 20); } catch (e) { }
  function saveTpl() { keep('fs_tpl', JSON.stringify(tpl)); }
  function countUse(q) {
    tpl.n[q] = (tpl.n[q] || 0) + 1; var ks = Object.keys(tpl.n);
    if (ks.length > 60) { ks.sort(function (a, b) { return tpl.n[a] - tpl.n[b]; }).slice(0, 20).forEach(function (k) { if (k !== q) delete tpl.n[k]; }); }
    saveTpl();
  }
  function tile(q, del) {
    var k = TPL.filter(function (x) { return x[2] === q; })[0];
    return '<div class="tile"><button type="button" data-q="' + esc(q) + '"><i>' + (k ? k[0] : '⭐') + '</i>' + esc(k ? k[1] : q) + '</button>' + (del ? '<button type="button" class="tdel" data-del="' + esc(q) + '" aria-label="' + esc(q) + ' 지우기">✕</button>' : '') + '</div>';
  }
  function openQuick() {
    var often = Object.keys(tpl.n).filter(function (q) { return tpl.n[q] >= 2 && tpl.mine.indexOf(q) < 0; }).sort(function (a, b) { return tpl.n[b] - tpl.n[a]; }).slice(0, 3);
    $('#quickBody').innerHTML = '<div class="seg"><button type="button" data-at="me" aria-pressed="' + (quickAt === 'me') + '">📍 내 주변</button><button type="button" data-at="map" aria-pressed="' + (quickAt === 'map') + '">🗺️ 지도 보는 곳</button><button type="button" data-at="set" aria-pressed="' + (quickAt === 'set') + '">🌏 ' + esc(set.city || '나라 고르기') + '</button></div>' +
      '<h4>나만의 템플릿</h4>' + (tpl.sets.length ? '<div class="tiles">' + tpl.sets.map(function (x, i) { return '<div class="tile"><button type="button" data-set="' + i + '"><i>' + setIcon(x) + '</i>' + esc(x.n) + '<small>' + esc(setText(x)) + '</small></button><button type="button" class="tdel" data-dset="' + i + '" aria-label="' + esc(x.n) + ' 지우기">✕</button></div>'; }).join('') + '</div>' : '<p class="small">곳·찾을 것·조건을 한 번에 저장해 두면 다음부터는 한 번만 누르면 됩니다.</p>') +
      (draft ? setForm() : '<button type="button" class="wide" data-new="1">＋ 새 템플릿 만들기</button>') +
      (often.length ? '<h4>자주 찾은 것</h4><div class="tiles">' + often.map(function (q) { return tile(q); }).join('') + '</div>' : '') +
      (tpl.mine.length ? '<h4>내가 만든 것</h4><div class="tiles">' + tpl.mine.map(function (q) { return tile(q, true); }).join('') + '</div>' : '') +
      '<h4>빠른 찾기</h4><div class="tiles">' + TPL.map(function (x) { return tile(x[2]); }).join('') + '</div>';
    if (draft) bundleIdx.then(function (list) { if ($('#cityList')) $('#cityList').innerHTML = list.map(function (b) { return '<option value="' + esc(b.name) + '">'; }).join(''); });
    if (!$('#quick').open) { $('#quick').showModal(); $('#quick').scrollTop = 0; }
  }
  $('#quickBody').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return; var d = b.dataset;
    if (d.at === 'set' && (!set.city || quickAt === 'set')) { $('#quick').close(); openPlace(); }
    else if (d.at) { readDraft(); quickAt = d.at; openQuick(); }
    else if (d.new) { draft = { n: '', p: '', m: SET_MODES.indexOf(st.mode) >= 0 ? st.mode : 'basic', c: st.mode === 'basic' ? st.cats.slice() : [], f: Object.assign({}, st.flags) }; openQuick(); $('#setForm').scrollIntoView({ block: 'nearest' }); }
    else if (d.tc) { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); }
    else if (d.cancel) { draft = null; openQuick(); }
    else if (d.dset) { if (confirm('「' + tpl.sets[d.dset].n + '」 템플릿을 지울까요?')) { tpl.sets.splice(+d.dset, 1); saveTpl(); openQuick(); } }
    else if (d.set) { $('#quick').close(); runSet(tpl.sets[d.set]); }
    else if (d.del) { tpl.mine = tpl.mine.filter(function (q) { return q !== d.del; }); saveTpl(); openQuick(); }
    else if (d.q) { $('#quick').close(); $('#q').value = d.q === '내 차' ? '' : d.q; runQuery(d.q, quickAt); }
  });
  $('#quickBody').addEventListener('submit', function (ev) {
    ev.preventDefault(); readDraft(); var x = T6.cleanSet(draft, SET_MODES); if (!x) return toast('템플릿 이름을 적어 주세요');
    if (x.m !== 'basic') x.c = [];
    if (x.m === 'basic' && !x.c.length) return toast('찾을 것을 하나 이상 골라 주세요');
    var next = T6.putSet(tpl.sets, x); if (!next) return toast('20개까지 만들 수 있어요. 안 쓰는 것을 지워 주세요');
    var had = next.length === tpl.sets.length; tpl.sets = next; draft = null; saveTpl(); openQuick(); toast('「' + x.n + '」 ' + (had ? '템플릿을 고쳤어요' : '템플릿을 저장했어요'));
  });
  // ── v0.6.9 나만의 템플릿: 곳 + 찾을 것 + 조건을 이름 하나로 ──
  function setIcon(x) { return { free: '🆓', urgent: '🚨', rest: '🚐', safe: '🌙', cctv: '📷' }[x.m] || { parking: '🅿️', toilet: '🚻', lodging: '⛺', water: '💧', convenience: '🏪', mart: '🛒', food: '🍚', spot: '🌄', wash: '🚿' }[x.c[0]] || '⭐'; }
  function setText(x) { return [x.p || '고른 기준 주변'].concat(x.m === 'basic' ? x.c.map(function (c) { return FS.CATS[c].ko; }) : [modeKo(x.m)], FLAGS.filter(function (f) { return x.f[f[0]]; }).map(function (f) { return f[1]; })).join(' · '); }
  function setForm() {
    function chip(k, v, ko, on) { return '<button type="button" class="chip" data-tc="' + k + ':' + v + '" aria-pressed="' + !!on + '">' + ko + '</button>'; }
    return '<form id="setForm" class="card"><label>이름<input id="sfName" maxlength="16" value="' + esc(draft.n) + '" placeholder="예: 주말 강릉 차박"></label>' +
      '<label>어디서<input id="sfPlace" maxlength="40" list="cityList" value="' + esc(draft.p) + '" placeholder="비우면 위에서 고른 기준 (예: 오사카)"></label><datalist id="cityList"></datalist>' +
      '<label>찾는 방식<select id="sfMode">' + SET_MODES.map(function (m) { return '<option value="' + m + '"' + (m === draft.m ? ' selected' : '') + '>' + (m === 'basic' ? '직접 고르기' : modeKo(m)) + '</option>'; }).join('') + '</select></label>' +
      '<div id="sfCats"' + (draft.m === 'basic' ? '' : ' hidden') + '><span class="small">찾을 것</span><div class="pick">' + Object.keys(FS.CATS).filter(function (c) { return c !== 'cctv'; }).map(function (c) { return chip('c', c, FS.CATS[c].ko, draft.c.indexOf(c) >= 0); }).join('') + '</div></div>' +
      '<span class="small">조건</span><div class="pick">' + FLAGS.map(function (f) { return chip('f', f[0], f[1], draft.f[f[0]]); }).join('') + '</div>' +
      '<div class="row"><button type="submit">저장</button><button type="button" class="sub" data-cancel="1">그만두기</button></div><p class="small">같은 이름으로 저장하면 앞의 것을 바꿉니다.</p></form>';
  }
  function readDraft() { // 화면에 적던 것을 잃지 않게
    if (!draft || !$('#setForm')) return; draft = { n: $('#sfName').value, p: $('#sfPlace').value, m: $('#sfMode').value, c: [], f: {} };
    document.querySelectorAll('#setForm [data-tc][aria-pressed=true]').forEach(function (b) { var k = b.dataset.tc.split(':'); if (k[0] === 'c') draft.c.push(k[1]); else draft.f[k[1]] = true; });
  }
  $('#quickBody').addEventListener('change', function (ev) { if (ev.target.id === 'sfMode') $('#sfCats').hidden = ev.target.value !== 'basic'; });
  function runSet(x) {
    hideSuggest(); $('#q').value = ''; st.mode = x.m; st.cats = x.m === 'basic' ? x.c.slice() : MODE_CATS[x.m].slice(); st.flags = Object.assign({}, x.f); renderChips();
    goFind(x.p, x.m === 'basic' ? x.c : [], quickAt);
  }

  // ── v0.6.9 나라·도시 고르기 ──
  function saveSet() { keep('fs_set', JSON.stringify(set)); }
  // 인터넷 없이 쓸 도시(v0.7.7): 도시 자료를 「trip」 저장 칸에 둠. 앱 버전이 바뀌어도 남음(sw.js)
  function tripList() { return store('fs_trip').filter(function (n) { return typeof n === 'string'; }); }
  function keepCity(b) {
    return bundleIdx.then(function (l) { return keepAll(b, l.filter(function (x) { return x.name.indexOf(b.name) === 0 && x.cc === b.cc; })); }); // 「칭다오」를 저장하면 「칭다오공항」 등도 함께
  }
  function keepAll(b, parts) {
    var u = ['bundles/index.json', 'data/airports.json'].concat(parts.map(function (x) { return 'bundles/' + encodeURIComponent(x.name) + '.json?v=' + x.date + '-' + x.count; }));
    var more = FSOff.covers(b) ? FSOff.files() : Promise.resolve([]); // 칭다오는 지도 그림 자료도 함께
    return Promise.all([caches.open('trip'), more]).then(function (x) { var c = x[0]; u = u.concat(x[1]); return c.addAll(u.map(function (x) { return new Request(x, { cache: 'reload' }); })); }).then(function () { store('fs_trip', tripList().filter(function (n) { return n !== b.name; }).concat(b.name)); });
  }
  function dropCity(name) {
    return caches.open('trip').then(function (c) { return c.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return decodeURIComponent(new URL(k.url).pathname).indexOf('/bundles/' + name) >= 0; }).map(function (k) { return c.delete(k); })); }); })
      .then(function () { store('fs_trip', tripList().filter(function (n) { return n !== name; })); });
  }
  function tripBox(list, cc) {
    if (!window.caches || !('serviceWorker' in navigator)) return '';
    var saved = tripList(), b = set.cc === cc && list.filter(function (x) { return x.name === set.city; })[0];
    return '<div class="card"><b>✈️ 인터넷 없이 쓸 도시</b><p class="small">떠나기 전 와이파이에서 저장해 두면 인터넷이 없어도 그 도시의 주차장·화장실 목록이 나옵니다. 지도 그림은 한 번 본 곳만 보이니 가 볼 동네를 미리 한 번 열어 두세요(칭다오는 지도까지 함께 저장돼요, 약 4MB). 앱 파일로 설치했다면 앱을 만들 때까지의 도시는 이미 들어 있어요.</p>' +
      (b ? saved.indexOf(b.name) < 0 ? '<button type="button" data-keep="' + esc(b.name) + '">「' + esc(b.name) + '」 저장하기</button>' : '<p>「' + esc(b.name) + '」 저장돼 있어요 ✅</p>' : '<p class="small">위에서 도시를 고른 뒤 이 화면을 다시 열면 저장 단추가 나옵니다.</p>') +
      (saved.length ? '<div class="pick">' + saved.map(function (n) { return '<button type="button" class="chip" data-drop="' + esc(n) + '" aria-label="' + esc(n) + ' 저장 지우기">' + esc(n) + ' ✕</button>'; }).join('') + '</div>' : '') + '</div>';
  }
  var plFind = null; // 나라 이름으로 찾다가 도시를 고르는 중이면 { cats, what }. 이때는 정해 둔 나라·도시를 바꾸지 않음
  function openPlace(cc) {
    cc = cc || set.cc || 'KR';
    bundleIdx.then(function (list) {
      var cities = list.filter(function (b) { return (b.cc || 'KR') === cc; }).map(function (b) { return b.name; }).sort(), own = !plFind && set.city && set.cc === cc && cities.indexOf(set.city) < 0 ? set.city : '';
      var names = Object.keys(W5.COUNTRIES).filter(function (k) { return k !== 'KR'; }).sort(function (a, b) { return W5.COUNTRIES[a].ko.localeCompare(W5.COUNTRIES[b].ko, 'ko'); });
      $('#placeBody').innerHTML = (plFind ? '<p><b>어느 도시에서 찾을까요?</b></p><p class="small">' + esc(plFind.what) + ' · 정해 둔 나라와 도시는 바뀌지 않아요.</p>' : '<p class="small">한 번 정해 두면 「자주 찾기」와 「요즘」에서 이 나라와 도시를 씁니다.</p>') + '<form id="placeForm" class="card"><label>나라<select id="plCc">' + ['KR'].concat(names).map(function (k) { return '<option value="' + k + '"' + (k === cc ? ' selected' : '') + '>' + W5.COUNTRIES[k].ko + '</option>'; }).join('') + '</select></label>' + (cc === 'KR' ? '' : '<p class="' + alertCls(cc) + '">' + alertBox(cc, null, true) + '</p>') +
        (cities.length ? '<span class="small">바로 열리는 도시</span><div class="pick">' + cities.map(function (n) { return '<button type="button" class="chip" data-city="' + esc(n) + '" aria-pressed="' + (!plFind && set.cc === cc && set.city === n) + '">' + esc(n) + '</button>'; }).join('') + '</div>' : '<p class="small">이 나라는 미리 받아 둔 도시가 아직 없어요. 아래에 도시를 적으면 인터넷에서 찾습니다(첫 검색은 1분까지 걸릴 수 있어요).</p>') +
        '<label>다른 도시 적기<input id="plCity" maxlength="40" value="' + esc(own) + '" placeholder="예: ' + (cc === 'KR' ? '정선' : '도시 이름') + '"></label>' +
        (plFind ? '<div class="row"><button type="submit">찾기</button></div></form>' : '<label class="chk"><input type="checkbox" id="plStart"' + (set.start ? ' checked' : '') + '> 앱을 열 때 이곳부터 보기</label>' +
        '<div class="row"><button type="submit">저장하고 보기</button>' + (set.city ? '<button type="button" class="sub" data-clear="1">정한 곳 지우기</button>' : '') + '</div></form>' + tripBox(list, cc));
      if (!$('#placeDlg').open) $('#placeDlg').showModal();
    });
  }
  $('#btnPlace').onclick = function () { openPlace(); };
  $('#btnPlace2').onclick = function () { $('#menu').close(); openPlace(); };
  $('#placeBody').addEventListener('change', function (ev) { if (ev.target.id === 'plCc') openPlace(ev.target.value); });
  $('#placeDlg').addEventListener('close', function () { plFind = null; });
  function setPlace(city) {
    if (plFind) { var f = plFind; plFind = null; $('#placeDlg').close(); return goFind(city, f.cats); }
    set.cc = $('#plCc').value; set.city = city; set.start = $('#plStart').checked; saveSet(); quickAt = 'set'; $('#placeDlg').close();
    goFind(city, st.mode === 'basic' ? st.cats : [], 'set');
  }
  $('#placeBody').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.two) { var f2 = plFind, x2 = f2.two[+b.dataset.two]; $('#placeDlg').close(); ++st.seq; st.follow = false; track = false; goTo(x2, 15); toast(x2.ko); return search({ lat: x2.lat, lon: x2.lon }); }
    if (b.dataset.keep) {
      b.disabled = true; b.textContent = '저장하는 중…';
      bundleIdx.then(function (l) { return keepCity(l.filter(function (x) { return x.name === b.dataset.keep; })[0]); }).then(function () { toast('저장했어요. 인터넷이 없어도 볼 수 있어요'); openPlace($('#plCc').value); }, function () { b.disabled = false; b.textContent = '「' + b.dataset.keep + '」 저장하기'; toast('저장하지 못했어요. 인터넷과 남은 공간을 확인해 주세요', 4000); });
    } else if (b.dataset.drop) dropCity(b.dataset.drop).then(function () { toast('저장한 도시를 지웠어요'); openPlace($('#plCc').value); });
    else if (b.dataset.city) setPlace(b.dataset.city);
    else if (b.dataset.clear) { set.city = ''; set.start = false; saveSet(); if (quickAt === 'set') quickAt = 'me'; $('#placeDlg').close(); toast('정한 곳을 지웠어요'); }
  });
  $('#placeBody').addEventListener('submit', function (ev) {
    ev.preventDefault(); var t = $('#plCity').value.trim(), on = document.querySelector('#placeBody [data-city][aria-pressed=true]'); t = t || (on && on.dataset.city);
    if (!t) return toast('도시를 고르거나 적어 주세요'); setPlace(t);
  });

  // ── 목록 시트 ──
  $('#grip').onclick = $('#summary').onclick = function () { var c = $('#sheet').classList; if (c.contains('tall')) { c.remove('tall'); c.add('low'); } else if (c.contains('low')) c.remove('low'); else c.add('tall'); };
  $('#btnMore').onclick = function () { updateReportCount(); renderFavs(); $('#menu').showModal(); };
  $('#btnSort').onclick = function (ev) { ev.stopPropagation(); st.sort = st.sort === 'dist' ? 'score' : 'dist'; render(); };
  $('#optHangul').checked = hgOn; FSOff.hangul(hgOn);
  $('#optHangul').onchange = function () { hgOn = this.checked; keep('fs_hangul', hgOn ? '1' : '0'); FSOff.hangul(hgOn); render(); };
  // ── 외국 글자 읽기: 간판·메뉴 글자를 적거나 붙여 넣으면 한글로 ──
  var RD_SAY = { zh: 'zh-CN', ja: 'ja-JP', ru: 'ru-RU', el: 'el-GR', ka: 'ka-GE', hy: 'hy-AM', ar: 'ar-SA', th: 'th-TH', es: 'es-ES', fr: 'fr-FR', it: 'it-IT', de: 'de-DE', pt: 'pt-PT', vi: 'vi-VN', id: 'id-ID', tr: 'tr-TR', uz: 'uz-UZ' };
  function readNow() {
    var cc = $('#readCc').value || W5.countryAt(st.pos || centerPos(), airports) || '', L = $('#readText').value.split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 30); if (cc === 'KR') cc = 'US';
    $('#readOut').innerHTML = L.map(function (x) {
      var h = FSHangul.read(x, cc); if (!h) return '<li><span class="small" translate="no">' + esc(x) + '</span><b>' + (/[가-힣]/.test(x) ? '이미 한글이에요' : '읽는 법을 몰라요') + '</b></li>';
      var mean = FSHangul.sign(x); // 금지·위험 표지는 뜻을 크게
      return '<li><span class="small" translate="no">' + esc(x) + '</span><b>' + esc(mean || h.ko) + '</b>' + (mean ? '<span class="small">표지 뜻이에요</span>' : '') + (h.say !== (mean || h.ko) ? '<span class="small">소리: ' + esc(h.say) + '</span>' : '') + (h.rough ? '<span class="small">어림 · 실제와 다를 수 있어요</span>' : '') + '<button type="button" data-say="' + esc(x) + '" data-lang="' + (RD_SAY[h.how] || 'en-US') + '">🔊</button></li>';
    }).join('');
  }
  $('#btnRead').onclick = function () { $('#menu').close(); $('#readDlg').showModal(); readNow(); };
  $('#readText').oninput = $('#readCc').onchange = readNow;
  $('#readOut').onclick = function (ev) { var b = ev.target.closest('[data-say]'); if (b) speak(b.dataset.say, b.dataset.lang); };
  ['#optStrict', '#optCctv', '#optWalk'].forEach(function (s) { $(s).onchange = function () { render(); }; });
  function updateReportCount() { var n = 0; for (var k in st.reports) n += st.reports[k].length; 
    var s = FS.fieldStats(st.reports), KO = { ok: '맞음', paid: '유료였음', closed: '닫힘', gone: '없어짐', dirty: '이용 불편' };
    $('#reportCount').innerHTML = !n ? '가 본 곳을 눌러 「맞아요」「유료였어요」를 적으면, 앱의 「무료」 표시가 실제로 얼마나 맞는지 여기서 보여 드려요.' :
      '가 본 곳 <b>' + s.places + '</b>곳 · 맞음 ' + s.ok + ' · 다름 ' + s.bad + (s.freeN ? '<br>앱이 「무료」라고 한 ' + s.freeN + '곳 가운데 <b>' + s.freeOk + '곳(' + Math.round(s.rate * 100) + '%)</b>이 정말 무료였어요' + (s.freeN < 20 ? ' (20곳은 넘어야 믿을 만해요)' : '') : '') +
      s.last.slice(0, 5).map(function (x) { return '<br>· ' + esc(x.n || '이름 없음') + ' — ' + (KO[x.type] || esc(x.type)); }).join('');
    $('#btnReports').hidden = !n; }
  $('#btnReports').onclick = function () { // 장소 이름과 결과만. 내 위치는 넣지 않음
    var s = FS.fieldStats(st.reports), KO = { ok: '맞음', paid: '유료였음', closed: '닫힘', gone: '없어짐', dirty: '이용 불편' };
    var t = '[쉼표지도 현장 기록] ' + s.places + '곳' + (s.freeN ? ' · 무료 표시 ' + s.freeOk + '/' + s.freeN + ' 맞음' : '') + '\n' + s.last.slice(0, 100).map(function (x) { var d = new Date(x.t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + (x.n || x.id) + ' · 앱: ' + ({ free: '무료', 'free?': '무료?', paid: '유료', mixed: '일부 유료' }[x.said] || '모름') + ' → ' + (KO[x.type] || x.type); }).join('\n');
    if (navigator.share) navigator.share({ text: t }).catch(function () { }); else copyText(t, '현장 기록을 복사했어요');
  };
  // v0.10 현장 시험표: 인터넷이 있을 때와 비행기 모드를 따로 적고 글로 보냄. 이 휴대폰에만 저장
  var CHECKS = ['앱이 10초 안에 열림', '내 위치가 맞게 나옴', '화장실 목록이 나옴', '칭다오 잔교 검색', '칭다오 공항 검색', '장소를 눌러 자세히 보기', '지도 그림이 보임', '길찾기(가오더 지도) 열림', '중국어 크게 보기', '중국어 소리', '즐겨찾기 저장', '위치·사진 보내기'], CK = ['', '⭕', '❌'];
  function drawChecks() {
    var v = store('fs_check'); if (!Array.isArray(v) || v.length !== CHECKS.length * 2) v = CHECKS.concat(CHECKS).map(function () { return 0; });
    $('#checkBody').innerHTML = '<p class="small">칸을 누를 때마다 ⭕ → ❌ → 빈칸으로 바뀝니다. 「없이」는 비행기 모드를 켜고 시험하세요.</p><table class="chk2"><tr><th>해 볼 것</th><th>인터넷<br>있을 때</th><th>인터넷<br>없이</th></tr>' + CHECKS.map(function (c, i) {
      return '<tr><td>' + c + '</td>' + [i, i + CHECKS.length].map(function (k) { return '<td><button type="button" data-ck="' + k + '" aria-label="' + c + (k === i ? ' 인터넷 있을 때' : ' 인터넷 없이') + '">' + (CK[v[k]] || '　') + '</button></td>'; }).join('') + '</tr>'; }).join('') + '</table><div class="go2"><button type="button" data-cksend="1">결과 보내기</button><button type="button" data-ckclear="1">모두 지우기</button></div>';
    return v;
  }
  $('#btnCheck').onclick = function () { $('#menu').close(); drawChecks(); $('#checkDlg').showModal(); };
  $('#checkBody').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return; var v = drawChecks();
    if (b.dataset.ck) { v[+b.dataset.ck] = (v[+b.dataset.ck] + 1) % 3; store('fs_check', v); drawChecks(); }
    else if (b.dataset.ckclear) { if (confirm('시험표를 모두 지울까요?')) { store('fs_check', []); drawChecks(); } }
    else { var t = '[쉼표지도 현장 시험] v' + FS.version + '\n' + CHECKS.map(function (c, i) { return c + ' · 있을 때 ' + (CK[v[i]] || '-') + ' · 없이 ' + (CK[v[i + CHECKS.length]] || '-'); }).join('\n');
      if (navigator.share) navigator.share({ text: t }).catch(function () { }); else copyText(t, '시험 결과를 복사했어요'); }
  });
  $('#btnClearCache').onclick = function () {
    if (!confirm('저장된 지도 자료와 인터넷 없이 쓸 도시, 직접 넣은 공공데이터를 지울까요? 즐겨찾기와 일기는 남습니다.')) return;
    if (window.caches) { caches.delete('tiles'); caches.delete('trip'); caches.delete('kr'); } store('fs_trip', []);
    idb('cache', 'readwrite', function (os) { os.clear(); }); idb('kr', 'readwrite', function (os) { os.clear(); });
    toast('저장된 지도 자료와 공공데이터를 지웠어요');
  };

  // ── 공공데이터 CSV 넣기 ──
  function decode(buf) {
    var u = new TextDecoder('utf-8').decode(buf);
    if ((u.match(/�/g) || []).length > 5) { try { return new TextDecoder('euc-kr').decode(buf); } catch (e) { } }
    return u;
  }
  $('#csvFile').onchange = function (ev) {
    var files = Array.prototype.slice.call(ev.target.files), log = $('#importLog'); log.textContent = '읽는 중…';
    Promise.all(files.map(function (f) { return f.arrayBuffer().then(function (b) { var r = FS.importKrCsv(decode(b)); r.file = f.name; return r; }); }))
      .then(function (rs) {
        return Promise.all(rs.map(function (r) { return idb('kr', 'readwrite', function (os) { r.items.forEach(function (it) { it.g = cellOf(it); os.put(it); }); }); })).then(function () { return rs; });
      }).then(function (rs) {
        log.innerHTML = rs.map(function (r) { return esc(r.file) + ': ' + (r.kind ? FS.CATS[r.kind].ko + ' ' + r.items.length + '건 저장' + (r.skipped ? ', 좌표 없는 ' + r.skipped + '건 건너뜀' : '') : '종류를 모르는 파일(머리글 확인)'); }).join('<br>');
        if (st.pos) search(st.pos);
      });
  };

  // ── 오늘 쉼(v0.4): 쉼 코스 · 아낀 돈 · 한 줄 일기 · 안심 ──
  var R4 = window.FSRest, courseLayer = L.layerGroup().addTo(map);
  function store(k, v) { if (v === undefined) { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { return []; } } keep(k, JSON.stringify(v)); }
  var td = { tab: 'course', mood: 'quiet', way: 'walk', skip: 0, items: null, at: null, key: '', course: null, weather: null, savePlace: '', feel: 0, seq: 0 };
  function won(n) { return n.toLocaleString('ko-KR') + '원'; }
  function clock(d) { return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function dayText(t) { var d = new Date(t); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일'; }

  function openToday(tab, place) {
    td.tab = tab || td.tab; td.savePlace = place || '';
    if (!$('#today').open) $('#today').showModal();
    drawToday();
  }
  var TABS = [['course', '쉼 코스'], ['trend', '요즘 유행'], ['sun', '해돋이'], ['trip', '떠나기'], ['save', '아낀 돈'], ['diary', '한 줄 일기'], ['safe', '안심']];
  function drawToday() {
    $('#todayTabs').innerHTML = TABS.map(function (t) { return '<button type="button" class="chip" data-tab="' + t[0] + '" aria-pressed="' + (td.tab === t[0]) + '">' + t[1] + '</button>'; }).join('');
    ({ course: drawCourse, trend: drawTrend, sun: drawSun, trip: drawTrip, save: drawSave, diary: drawDiary, safe: drawSafe })[td.tab]();
    $('#today').scrollTop = 0;
  }
  $('#todayTabs').onclick = function (ev) { var b = ev.target.closest('[data-tab]'); if (b) { td.tab = b.dataset.tab; drawToday(); } };

  // ── v0.6.9 요즘: 노래·영상·행사·놀이 ── 순위 자료는 앱에 든 파일(받은 날짜를 보여 줌)
  var trendJob = null, tv = { free: false, more: {} };
  function getTrend() { return trendJob || (trendJob = fetch('data/trend.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).catch(function (e) { trendJob = null; throw e; })); }
  function out(url, label, cls) { return '<a target="_blank" rel="noopener"' + (cls ? ' class="' + cls + '"' : '') + ' href="' + esc(url) + '">' + label + '</a>'; }
  function songRows(rows, key) {
    var n = tv.more[key] ? 10 : 5;
    return '<ol class="chart">' + rows.slice(0, n).map(function (r) {
      return '<li><b>' + esc(r[0]) + '</b><span class="small">' + esc(r[1]) + (r[3] ? ' · ' + esc(r[3]) : '') + '</span><span class="src">' + (/^https:\/\/music\.apple\.com\//.test(r[2]) ? out(r[2], '출처 Apple Music') : '') + out('https://www.youtube.com/results?search_query=' + encodeURIComponent(r[1] + ' ' + r[0]), '▶ 유튜브에서 찾기') + '</span></li>'; }).join('') + '</ol>' +
      (rows.length > n ? '<button type="button" class="wide" data-more="' + key + '">10위까지 보기</button>' : '');
  }
  function drawTrend() {
    var age = T6.AGES[set.age] ? set.age : 'all', cc = W5.COUNTRIES[set.cc] ? set.cc : 'KR';
    $('#todayBody').innerHTML = '<div class="pick">' + Object.keys(T6.AGES).map(function (k) { return '<button type="button" class="chip" data-age="' + k + '" aria-pressed="' + (k === age) + '">' + T6.AGES[k] + '</button>'; }).join('') + '</div><div id="trendBox"><p class="small">불러오는 중…</p></div>';
    var play = '<h4>🎈 돈 안 드는 놀이</h4><p class="small">쉼표지도가 고른 추천이에요(유행 순위 아님). 누르면 갈 곳을 찾습니다.</p><div class="plays">' + T6.PLAY[age].map(function (x) { return '<button type="button" data-play="' + esc(x[3]) + '"><i>' + x[0] + '</i><span><b>' + esc(x[1]) + '</b><small>' + esc(x[2]) + '</small></span></button>'; }).join('') + '</div>' +
      '<h4>🔗 더 보기</h4>' + T6.LINKS[age].map(function (x) { return out(x[2], '<span><b>' + esc(x[0]) + '</b><small>출처 ' + esc(x[1]) + '</small></span>', 'livelink'); }).join('');
    getTrend().then(function (t) {
      if (!$('#trendBox') || td.tab !== 'trend') return;
      var p = st.pos || centerPos(), has = t.songs[cc] ? cc : 'KR', fe = T6.fillEvents(t.events, { age: age, p: p, now: new Date(), freeOnly: tv.free }), ev = fe.list, ne = tv.more.ev ? 30 : 5;
      var songs = T6.songsFor(t.songs[has], age), vids = T6.songsFor((t.videos || {})[has], age);
      $('#trendBox').innerHTML = '<p class="small">받은 날 ' + esc(t.date) + '</p>' +
        '<h4>🎪 가 볼 만한 행사 <small>한국</small></h4><div class="pick"><button type="button" class="chip" data-free="1" aria-pressed="' + tv.free + '">무료만</button></div>' +
        (ev.length > fe.own ? '<p class="small">이 나이대로 나온 행사가 ' + (fe.own ? fe.own + '건뿐이라' : '없어서') + ' 누구나 가는 행사를 함께 보여 드려요.</p>' : '') +
        (ev.length ? '<ul class="evs">' + ev.slice(0, ne).map(function (x) { var e = x.e;
          return '<li><b>' + esc(e.n) + '</b><span class="small">' + x.when + ' · ' + esc(e.s.slice(5).replace('-', '/')) + '~' + esc((e.e.slice(0, 4) !== e.s.slice(0, 4) ? e.e.slice(2) : e.e.slice(5)).replace(/-/g, '/')) + (x.d != null ? ' · ' + FS.fmtDist(x.d) : '') + '<br>' + esc(e.at) + '</span><span>' + (e.fee ? '<span class="tag ' + (e.fee === '무료' ? 'free' : 'paid') + '">' + e.fee + '</span>' : '<span class="tag">요금 모름</span>') + (e.lim ? '<span class="tag">' + esc(e.lim) + '</span>' : '') + '</span>' +
            '<span class="src"><button type="button" data-ev="' + e.la + ',' + e.lo + '">주변 주차·화장실</button>' + (e.tel ? '<a href="tel:' + esc(e.tel.replace(/[^\d+-]/g, '')) + '">전화</a>' : '') + (/^https?:\/\//.test(e.web) ? out(e.web, '홈페이지') : '') + '</span></li>'; }).join('') + '</ul>' + (ev.length > ne ? '<button type="button" class="wide" data-more="ev">행사 더 보기 (' + ev.length + ')</button>' : '')
          : '<p>조건에 맞는 행사가 없어요. 「모두」를 누르거나 아래 축제 달력을 보세요.</p>') +
        '<p class="small">출처: 공공데이터포털 전국문화축제·전국공연행사 표준데이터. 기관이 올린 예정이라 바뀔 수 있으니 가기 전에 전화로 확인하세요. 나이대는 입장 연령과 행사 이름으로 나눈 어림입니다.</p>' +
        '<h4>🎵 많이 듣는 노래 · ' + W5.COUNTRIES[has].ko + ' <button type="button" class="chip" data-country="1">나라 바꾸기</button></h4>' + (has !== cc ? '<p class="small">' + W5.COUNTRIES[cc].ko + ' 순위는 공개된 것이 없어 한국 순위를 보여 드려요.</p>' : '') + songRows(songs, 'song') +
        (vids.length ? '<h4>🎬 많이 보는 뮤직비디오</h4>' + songRows(vids, 'vid') : '') +
        '<p class="small">순위 출처: Apple Music 공개 인기 순위. 나이별 무료 공식 순위는 없어서 모든 나이를 합친 순위입니다.' + (age === 'kid' ? ' 자극적인 가사로 표시된 노래는 뺐지만, 아이에게 들려주기 전에 먼저 들어 보세요.' : '') + '</p>' +
        (t.words && age !== 'kid' ? '<h4>🔥 많이 찾아본 말</h4><div class="pick">' + t.words.list.slice(0, 10).map(function (w) { return out('https://ko.wikipedia.org/wiki/' + encodeURIComponent(w[0].replace(/ /g, '_')), esc(w[0]), 'chip'); }).join('') + '</div><p class="small">출처: 한국어 위키백과 ' + esc(t.words.date) + ' 조회 순위</p>' : '') + play;
    }).catch(function () { if ($('#trendBox')) $('#trendBox').innerHTML = '<p>순위와 행사 자료를 받지 못했어요. 인터넷을 확인해 주세요.</p>' + play; });
  }
  $('#todayBody').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b || td.tab !== 'trend') return; var d = b.dataset, y = $('#today').scrollTop;
    if (d.age) { set.age = d.age; tv.more = {}; saveSet(); drawTrend(); }
    else if (d.free) { tv.free = !tv.free; drawTrend(); }
    else if (d.more) { tv.more[d.more] = true; drawTrend(); setTimeout(function () { $('#today').scrollTop = y; }, 60); }
    else if (d.country) { $('#today').close(); openPlace(); }
    else if (d.play) { $('#today').close(); runQuery(d.play, 'map'); }
    else if (d.ev) { var q = d.ev.split(','), p = { lat: +q[0], lon: +q[1] }; $('#today').close(); st.follow = track = false; st.mode = 'basic'; st.cats = ['parking', 'toilet']; st.flags = {}; renderChips(); goTo(p, 15); search(p); }
  });

  // ── 해돋이·해넘이(v0.7.7): 시각은 휴대폰이 직접 계산(인터넷·서버 필요 없음) ──
  var sunKind = 'rise';
  function drawSun() {
    var p = centerPos(), kr = FS.inKorea(p), n = nowAt(p), rows = [], seen = {};
    if (!kr && !airports) getAirports().then(function (a) { if (a && td.tab === 'sun' && $('#today').open) drawSun(); }); // 현지 시각을 알려고
    function add(name, y, m, d) { var k = y + '-' + m + '-' + d; if (seen[k]) return; seen[k] = 1; rows.push([name, m + '월 ' + d + '일', FS.sunTimes(p, y, m, d)]); }
    function day(name, plus) { var x = new Date(n.getFullYear(), n.getMonth(), n.getDate() + plus); add(name, x.getFullYear(), x.getMonth() + 1, x.getDate()); }
    var ny = n.getMonth() === 0 && n.getDate() === 1 ? n.getFullYear() : n.getFullYear() + 1, left = Math.round((new Date(ny, 0, 1) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5);
    if (left <= 31) add(left ? '🎍 새해 첫날' : '🎍 오늘, 새해 첫날', ny, 1, 1);
    day('오늘', 0); day('내일', 1);
    function cell(e) { return clock(W5.localNow(p, airports, e.t)) + ' <small>' + T6.dirKo(e.az) + '쪽</small>'; }
    var ready = kr || airports;
    $('#todayBody').innerHTML = '<p class="small">지금 보고 있는 곳 기준이에요. 지도를 옮기거나 다른 도시를 찾으면 그곳 시각이 나옵니다.</p>' +
      (!ready ? '<p>현지 시각을 알아보는 중…</p>' : '<table class="sun"><tr><th></th><th>🌅 해 뜸</th><th>🌇 해 짐</th></tr>' + rows.map(function (r) {
        return '<tr><th>' + r[0] + '<small>' + r[1] + '</small></th>' + (r[2] ? '<td>' + cell(r[2].rise) + '</td><td>' + cell(r[2].set) + '</td>' : '<td colspan="2">해가 하루 종일 뜨지 않거나 지지 않는 날</td>') + '</tr>'; }).join('') + '</table>') +
      '<p class="small">바다처럼 앞이 트인 곳에서 해 윗부분이 보이기 시작하는 시각을 계산했어요. 산이나 건물이 있으면 더 늦게 보입니다. 30분 먼저 도착하면 여유로워요.</p>' +
      '<button type="button" class="wide" data-near="1">🔎 이 근처 전망대·바닷가·공원 찾기</button>' +
      (kr ? '<h4>돈 안 드는 이름난 바닷가</h4><div class="pick">' + [['rise', '해돋이'], ['set', '해넘이']].map(function (k) { return '<button type="button" class="chip" data-kind="' + k[0] + '" aria-pressed="' + (sunKind === k[0]) + '">' + k[1] + '</button>'; }).join('') + '</div><ul class="evs">' +
        T6.sunSpots(p, sunKind).slice(0, 6).map(function (s) { var y = left <= 31 ? [ny, 1, 1] : [n.getFullYear(), n.getMonth() + 1, n.getDate()], t = FS.sunTimes(s, y[0], y[1], y[2]);
          return '<li><b>' + esc(s.n) + '</b><span class="small">' + esc(s.at) + ' · ' + FS.fmtDist(s.d) + ' · ' + y[1] + '월 ' + y[2] + '일 ' + clock(W5.localNow(s, airports, t[sunKind].t)) + (sunKind === 'rise' ? ' 해 뜸' : ' 해 짐') + '</span><span class="src"><button type="button" data-go="' + s.lat + ',' + s.lon + '">주변 주차·화장실</button></span></li>'; }).join('') +
        '</ul><p class="small">쉼표지도가 고른 곳이에요(순위 아님). 바닷가는 돈이 안 들지만 주차는 유료일 수 있어요. 새해 첫날은 길과 주차장을 막거나 행사가 바뀔 수 있으니 그 시·군 누리집을 먼저 확인하세요.</p>' : '') +
      '<p class="card">⚠️ 해 뜨기 전은 가장 춥고 어둡습니다. 두꺼운 옷과 손전등을 챙기고, 방파제·갯바위·얼음 위에는 올라가지 마세요. 차 안에서 난로를 켜고 자면 위험합니다.</p>';
  }
  $('#todayBody').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b || td.tab !== 'sun') return; var d = b.dataset, y = $('#today').scrollTop;
    if (d.kind) { sunKind = d.kind; drawSun(); $('#today').scrollTop = y; return; }
    if (!d.near && !d.go) return;
    var q = d.go && d.go.split(','), p = q ? { lat: +q[0], lon: +q[1] } : centerPos();
    $('#today').close(); st.mode = 'basic'; st.cats = q ? ['parking', 'toilet'] : ['spot']; st.flags = {}; renderChips(); if (q) { st.follow = track = false; goTo(p, 15); } search(p);
  });

  // 날씨: 열쇠 없는 무료 Open-Meteo. 정확한 위치 대신 약 10km 단위로 뭉갠 좌표만 보냄
  function loadWeather(p) {
    var la = p.lat.toFixed(1), lo = p.lon.toFixed(1), key = la + ',' + lo;
    if (td.weather && td.weather.key === key && Date.now() - td.weather.t < 30 * 60000) return Promise.resolve(td.weather);
    return fetch('https://api.open-meteo.com/v1/forecast?latitude=' + la + '&longitude=' + lo + '&current=temperature_2m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,sunset&wind_speed_unit=ms&timezone=auto&forecast_days=2')
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) {
        if (Math.abs(Date.now() / 1000 + j.utc_offset_seconds - Date.parse(j.current.time + 'Z') / 1000) > 3 * 3600) return null; // 오래된 저장본은 안 씀
        var d = j.daily;
        return (td.weather = { key: key, t: Date.now(), temp: j.current.temperature_2m, tmin: d.temperature_2m_min[1], tmax: d.temperature_2m_max[0], rain: d.precipitation_probability_max[0], wind: d.wind_speed_10m_max[0],
          sunset: new Date(d.sunset[0]), /* 현지 벽시계 시각(nowAt 과 같은 기준) */ sunsetText: d.sunset[0].slice(11, 16) });
      }).catch(function () { return null; });
  }

  function drawCourse() {
    var p = st.pos || centerPos();
    $('#todayBody').innerHTML = '<div id="wx" class="wx small">날씨를 확인하는 중…</div><h4>오늘은 어떻게 쉬고 싶나요?</h4><div class="pick">' +
      Object.keys(R4.MOODS).map(function (k) { return '<button type="button" class="chip" data-mood="' + k + '" aria-pressed="' + (td.mood === k) + '">' + R4.MOODS[k].ko + '</button>'; }).join('') + '</div><div class="pick">' +
      [['walk', '걸어서'], ['car', '차로']].map(function (w) { return '<button type="button" class="chip" data-way="' + w[0] + '" aria-pressed="' + (td.way === w[0]) + '">' + w[1] + '</button>'; }).join('') + '</div><div id="course"></div>';
    var my = ++td.seq;
    var wx = loadWeather(p).then(function (w) {
      if (my !== td.seq || !$('#wx')) return w;
      if (!w) { $('#wx').textContent = '날씨를 받지 못했습니다. 떠나기 전에 예보를 확인하세요.'; return w; }
      var a = R4.weatherAdvice(w); $('#wx').className = 'wx ' + a.level;
      $('#wx').innerHTML = '<b>지금 ' + Math.round(w.temp) + '도 · 해 지는 시각 ' + w.sunsetText + '</b><br>' + a.lines.map(esc).join('<br>') + (a.cold ? '<br>차 안에서 시동이나 난로를 켠 채 잠들지 마세요. 일산화탄소는 냄새가 없습니다.' : '');
      return w;
    });
    $('#course').innerHTML = '<p class="small">주변에서 어울리는 곳을 찾는 중…</p>';
    var key = p.lat.toFixed(3) + ',' + p.lon.toFixed(3) + td.way;
    var data = td.key === key && td.items ? Promise.resolve(td.items) : Promise.all([loadArea(p, R4.COURSE[td.way].reach, R4.COURSE_CATS), krInBox(p, R4.COURSE[td.way].reach, true)]).then(function (r) {
      var items = build(r[0].els, r[1]);
      if (!r[0].offline) { td.key = key; td.items = items; } return items;
    });
    Promise.all([data, Promise.race([wx, wait(2500).then(function () { return null; })])]).then(function (r) {
      if (my !== td.seq || !$('#course')) return;
      td.at = p; td.course = R4.planCourse(r[0], p, td.mood, { way: td.way, now: nowAt(p), skip: td.skip, sunset: r[1] && r[1].sunset });
      showCourse();
      if (td.course) routeCourse(p, td.course).then(function (ok) { if (!ok || my !== td.seq || !$('#course')) return; td.course.warns = R4.courseWarns(td.course.stops, r[1] && r[1].sunset); showCourse(); });
    }).catch(function () { if (my === td.seq && $('#course')) $('#course').innerHTML = '<p>자료를 받지 못했습니다. 잠시 뒤 다시 눌러 주세요.</p>'; });
  }
  // 실제 길(OSRM 공개 서버, 초당 1회 약속). 안 되면 직선거리 어림값을 그대로 씀
  var lastRoute = 0;
  function osrm(way, pts) {
    return cfgJob.then(function (c) {
      var base = way === 'car' ? c.routeCar : c.routeFoot; if (!base) return null;
      var w = Math.max(0, 1100 - (Date.now() - lastRoute)); lastRoute = Date.now() + w;
      return wait(w).then(function () { var ac = new AbortController(); setTimeout(function () { ac.abort(); }, 12000);
        return fetch(base + pts.map(function (q) { return q.lon.toFixed(5) + ',' + q.lat.toFixed(5); }).join(';') + '?overview=simplified&geometries=geojson', { signal: ac.signal }); })
        .then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { return j && j.code === 'Ok' && j.routes[0] || null; });
    }).catch(function () { return null; });
  }
  function routeCourse(p, c) {
    return osrm(c.way, [p].concat(c.stops.map(function (x) { return x.it; }), [p])).then(function (r) {
      if (!r || !W5.applyLegs(c, r.legs.map(function (l) { return l.duration; }), R4.STAY)) return false;
      c.line = r.geometry.coordinates.map(function (q) { return [q[1], q[0]]; }); return true;
    });
  }
  function showCourse() {
    var c = td.course;
    if (!c) { $('#course').innerHTML = '<p>이 근처에서는 지금 열려 있고 어울리는 곳을 찾지 못했습니다. 다른 마음을 고르거나 ' + (td.way === 'walk' ? '「차로」를 눌러' : '지도를 옮겨') + ' 보세요.</p>'; return; }
    $('#course').innerHTML = '<p class="cost">' + (c.costKnown ? (c.way === 'car' ? '입장·주차 무료(추정 포함)' : '입장 무료(추정 포함)') : '요금을 모르는 곳이 있어요. 가기 전에 확인하세요') + ' · 약 ' + Math.floor(c.minutes / 60) + '시간 ' + (c.minutes % 60) + '분</p><ol class="steps">' +
      c.stops.map(function (x, i) {
        var sub = [x.kind === 'meal' ? (x.it.cat === 'convenience' ? '간단한 한 끼' : '한 끼') : subKo(x.it.sub), x.min ? (c.way === 'car' ? '차로 ' : '걸어서 ') + x.min + '분' : FS.travelText(x.d)];
        if (x.kind === 'spot' && !x.it.hours && /^(library|museum|heritage|garden)$/.test(x.it.sub)) sub.push('여는 시간 확인 필요');
        if (x.parking) sub.push((x.parking.it.fee === 'free' ? '무료 주차 ' : '주차(요금 모름) ') + FS.fmtDist(x.parking.d));
        if (x.toilet) sub.push('화장실 ' + FS.fmtDist(x.toilet.d));
        return '<li data-s="' + i + '"><time>' + clock(x.at) + '</time><div><b>' + nameHtml(x.it, W5.countryAt(x.it, airports) || '') + '</b><div class="small">' + esc(sub.join(' · ')) + '</div></div></li>';
      }).join('') + '</ol><p class="small">' + (FS.inKorea(td.at) ? '' : '시각은 모두 현지 시각이에요. ') + '돌아오면 ' + clock(c.end) + '쯤. 한 곳에 50분, 한 끼에 30분으로 잡은 어림값입니다. ' + (c.real ? '이동 시간은 실제 길로 계산했습니다(막힘은 빼고).' : '이동 시간은 직선거리로 계산해서 물이나 산을 돌아가면 더 걸립니다.') + '</p>' +
      c.warns.map(function (w) { return '<p class="warnline">' + esc(w) + '</p>'; }).join('') +
      '<div class="go2"><button type="button" data-do="map">지도에서 보기</button>' + (c.choices > 1 ? '<button type="button" data-do="next">다른 코스</button>' : '') + '</div>';
  }
  function courseOnMap() {
    var c = td.course; courseLayer.clearLayers();
    var pts = [[td.at.lat, td.at.lon]].concat(c.stops.map(function (x) { return [x.it.lat, x.it.lon]; }));
    L.polyline(c.line || pts, { color: '#0f766e', weight: 4, dashArray: '6 8' }).addTo(courseLayer);
    c.stops.forEach(function (x, i) { L.marker([x.it.lat, x.it.lon], { zIndexOffset: 1000, title: koName(x.it, W5.countryAt(x.it, airports) || ''), icon: L.divIcon({ className: '', iconSize: [34, 34], html: '<div class="pin stop">' + (i + 1) + '</div>' }) }).on('click', function () { stopDetail(x); }).addTo(courseLayer); });
    $('#today').close(); map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [30, 160], paddingBottomRight: [30, window.innerHeight * 0.45], maxZoom: 17, animate: false });
    $('#btnCourseOff').hidden = false;
  }
  $('#btnCourseOff').onclick = function () { courseLayer.clearLayers(); this.hidden = true; };
  function stopDetail(x) { showDetail({ it: x.it, d: x.d, why: [], toilet: x.toilet, safety: FS.safety(x.it, st.cctvIdx) }); }

  // ── 떠나기(v0.5): 자차 · 배 · 비행기 견주기 + 나라 정보 ──
  var DESTS = ['제주', '후쿠오카', '오사카', '타이베이', '다낭', '방콕', '싱가포르', '칭다오'];
  function drawTrip() {
    $('#todayBody').innerHTML = '<form id="tripForm"><input id="tpFrom" placeholder="출발 (비우면 지금 지도 위치)" aria-label="출발" value="' + esc(td.tpFrom || '') + '"><div class="row"><input id="tpTo" placeholder="어디로 떠날까요?" aria-label="도착" value="' + esc(td.tpTo || '') + '"><button type="submit">알아보기</button></div></form><div class="pick">' +
      DESTS.map(function (x) { return '<button type="button" class="chip" data-dest="' + x + '">' + x + '</button>'; }).join('') + '</div><select id="tpCity" aria-label="나라별 도시"><option value="">나라별 도시 고르기</option></select><div id="trip">' + (td.tripHtml || '<p class="small">자차, 배, 비행기로 가는 길과 그 나라에서 필요한 정보를 한 번에 보여 줍니다.</p>') + '</div>';
    fillCities();
  }
  function fillCities() {
    bundleIdx.then(function (list) {
      var el = $('#tpCity'), by = {}; if (!el) return;
      list.forEach(function (b) { if (b.cc && b.cc !== 'KR') (by[b.cc] = by[b.cc] || []).push(b.name); });
      el.innerHTML = '<option value="">나라별 도시 고르기</option>' + Object.keys(by).map(function (k) { return '<optgroup label="' + W5.COUNTRIES[k].ko + '">' + by[k].sort().map(function (n) { return '<option' + (n === td.tpTo ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</optgroup>'; }).join('');
      el.onchange = function () { if (el.value) { $('#tpTo').value = el.value; runTrip(); } };
    });
  }
  function runTrip() {
    var to = $('#tpTo').value.trim(), from = $('#tpFrom').value.trim(); if (!to) return toast('어디로 갈지 적어 주세요');
    td.tpTo = to; td.tpFrom = from; td.tripHtml = ''; var my = ++td.seq; $('#trip').innerHTML = '<p class="small">가는 길을 찾는 중…</p>';
    function say(h) { if (my === td.seq && $('#trip')) { td.tripHtml = h; $('#trip').innerHTML = h; } }
    (from ? geocode(from) : Promise.resolve(st.pos || centerPos())).then(function (a) {
      if (!a) return say('<p>출발지 “' + esc(from) + '”을(를) 못 찾았습니다.</p>');
      if (a.ask) a = a.ask[1];
      if (a.cc || a.far) return say('<p>출발지는 “' + esc(from) + '”처럼 나라 이름 말고 도시 이름을 적어 주세요.</p>');
      return Promise.all([geocode(to), getAirports()]).then(function (r) {
        var b = r[0]; if (!b) return say('<p>“' + esc(to) + '”을(를) 못 찾았습니다.</p>');
        if (b.ask) return say('<p>“' + esc(to) + '”은(는) 두 곳이 있어요. 중국이면 「칭다오」, 경북이면 「청도군」으로 적어 주세요.</p>');
        if (b.cc || b.far) return say('<p>“' + esc(to) + '”의 어느 도시로 갈지 적어 주세요. 위의 「나라별 도시 고르기」에서 골라도 됩니다.</p>');
        if (!r[1]) return say('<p>공항 자료를 받지 못했습니다. 잠시 뒤 다시 눌러 주세요.</p>');
        var t = W5.planTrip(a, b, r[1]); td.trip = { to: b, t: t };
        var land = t.land && t.to && !(W5.COUNTRIES[t.to] || {}).noDrive && t.d < 1500000;
        return Promise.all([land ? osrm('car', [a, b]) : null, t.to && t.to !== 'KR' ? loadRates() : null]).then(function (x) { say(tripHtml(t, to, land, x[0], x[1])); });
      });
    }).catch(function () { say('<p>지명 검색 서버가 응답하지 않습니다. 잠시 뒤 다시 눌러 주세요.</p>'); });
  }
  var ratesJob = null;
  function loadRates() { return ratesJob = ratesJob || cfgJob.then(function (c) { return c.rates ? fetch(c.rates).then(function (r) { return r.json(); }).then(function (j) { return j.rates; }) : null; }).catch(function () { ratesJob = null; return null; }); }
  function tripHtml(t, name, land, road, rates) {
    var h = '<p class="cost">' + esc(name) + '까지 직선 ' + FS.fmtDist(t.d) + '</p><ul class="ways">', hm = W5.hm;
    if (land) h += '<li><b>자차</b> ' + (road ? '약 ' + hm(Math.round(road.duration / 60)) + ' · ' + FS.fmtDist(road.distance) : '길 시간을 받지 못했습니다') + '<div class="small">막힘은 빼고 계산했습니다.</div></li>';
    else if (t.from !== t.to || !t.land) h += '<li><b>자차</b> ' + (t.from === 'KR' || t.to === 'KR' || t.from === t.to ? '바다를 건너야 해서 차만으로는 갈 수 없습니다' : '다른 나라까지 차로 가는 길은 계산하지 않습니다') + (t.ferries.some(function (f) { return f.car === 1 && f.state !== 'stop'; }) ? '. 아래 「차 실을 수 있음」 배를 보세요.' : '.') + '</li>';
    t.flights.forEach(function (f) { h += '<li><b>비행기</b> ' + f.from.code + ' → ' + f.to.code + ' · 하늘에서 약 ' + hm(f.air) + '<div class="small">집 앞부터 약 ' + hm(Math.round(f.total / 10) * 10) + '(공항 가는 시간과 수속 포함 어림). 직항이 있는지와 값은 검색에서 확인하세요.</div><a class="btnlink" target="_blank" rel="noopener" href="' + f.url + '">항공권 찾아보기</a></li>'; });
    t.ferries.forEach(function (f) { h += '<li' + (f.state === 'stop' ? ' class="off"' : '') + '><b>배</b> ' + f.from.name + ' → ' + f.to.name + ' · ' + (f.sea ? '바다에서 약 ' + hm(f.sea) : '시간 모름') + (f.car === 1 ? ' · 차 실을 수 있음' : f.car === 0 ? ' · 차는 못 실음' : '') + '<div class="small">' + (f.state === 'ok' ? '운항 확인: ' : f.state === 'stop' ? '' : '지금 운항하는지 선사에 확인하세요. 항로는 공개 지도 자료입니다.') + esc(f.why) + '</div></li>'; });
    h += '</ul>';
    var c = W5.COUNTRIES[t.to];
    if (c && t.to !== 'KR') {
      h += '<p class="' + alertCls(t.to, td.trip && td.trip.to) + '">' + alertBox(t.to, td.trip && td.trip.to, true) + '</p><h4>' + c.ko + '에서 알아 둘 것</h4><dl class="kv"><dt>운전</dt><dd>' + c.lic + ' · 차는 ' + c.side + '으로 다님' + (c.licNote ? '. ' + c.licNote : '') + '</dd><dt>긴급전화</dt><dd>' + c.tel.map(function (x) { return x[0] + ' <a href="tel:' + x[1] + '">' + x[1] + '</a>'; }).join(' · ') + '</dd>' +
        (rates && rates[c.cur] ? '<dt>환율</dt><dd>1만 원 ≈ ' + (rates[c.cur] * 10000).toLocaleString('ko-KR', { maximumFractionDigits: rates[c.cur] * 10000 < 100 ? 1 : 0 }) + ' ' + c.cur + ' <a class="small" target="_blank" rel="noopener" href="https://www.exchangerate-api.com">Rates By Exchange Rate API</a></dd>' : '') + '</dl>' + (c.note ? '<p class="small">' + c.note + '</p>' : '') +
        phraseBox(c, t.to) +
        '<p class="small">면허와 긴급번호는 떠나기 전 <a target="_blank" rel="noopener" href="https://www.0404.go.kr">외교부 해외안전여행</a>에서 다시 확인하세요. 영사콜센터 <a href="tel:+82232100404">+82-2-3210-0404</a></p>';
    }
    if (!c && t.to && t.to !== 'KR') h += '<p class="' + alertCls(t.to) + '">' + alertBox(t.to, null, true) + '</p>';
    return h + '<div class="go2"><button type="button" data-do="goto">' + esc(name) + ' 주변 화장실·쉴 곳 보기</button></div>';
  }
  /** 현지 사람에게 보여 주는 말. 누르면 화면 가득 크게 보임(인터넷 없이도 됨) */
  function phraseBox(c, cc) {
    var L = W5.PHRASES[c.lang].map(function (x, i) { return [W5.PHRASE_KO[i], x]; }).concat(W5.MORE[c.lang] || []), P = W5.PLACES.filter(function (p) { return p.cc === cc; });
    return '<h4>보여 주는 말</h4><p class="small">누르면 크게 보여요. 그대로 보여 주거나 소리로 들려주세요.</p>' +
      (P.length ? '<div class="pick">' + P.map(function (p) { return '<button type="button" class="chip" data-big="请带我去' + esc(p.zh) + '。" data-ko="' + esc(p.ko) + '까지 가 주세요" data-lang="' + c.lang + '">🚕 ' + esc(p.ko) + '</button>'; }).join('') + '</div>' : '') +
      '<ul class="phr">' + L.map(function (x) { return '<li><span class="small">' + x[0] + '</span><b lang="' + c.lang + '">' + x[1] + '</b><button type="button" data-big="' + esc(x[1]) + '" data-ko="' + esc(x[0]) + '" data-lang="' + c.lang + '">크게</button></li>'; }).join('') + '</ul>';
  }
  function bigSay(d) {
    $('#sayBody').innerHTML = '<p class="saybig" lang="' + d.lang + '">' + esc(d.big) + '</p><p class="small">' + esc(d.ko) + '</p><div class="go2"><button type="button" id="saySpeak">🔊 소리로 듣기</button></div>';
    $('#saySpeak').onclick = function () { speak(d.big, d.lang); }; $('#sayDlg').showModal();
  }
  function speak(text, lang) {
    var code = { ja: 'ja-JP', vi: 'vi-VN', th: 'th-TH', id: 'id-ID', ms: 'ms-MY', en: 'en-US' }[lang] || lang;
    if (window.FSApp) return window.FSApp.speak(text, code);
    if (!window.speechSynthesis) return toast('이 기기는 소리로 읽기가 안 됩니다');
    var u = new SpeechSynthesisUtterance(text); u.lang = code; u.rate = 0.9;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }

  function drawSave() {
    var list = store('fs_saved'), s = R4.savings(list, new Date());
    $('#todayBody').innerHTML = '<p class="big">' + won(s.month) + '</p><p class="small">이번 달 ' + s.monthCount + '번 · 지금까지 ' + won(s.total) + '</p>' +
      '<h4>돈을 냈다면 얼마였을까요?</h4><form id="saveForm"><input id="svPlace" placeholder="어디에서 (예: 경포 공영주차장)" maxlength="40" value="' + esc(td.savePlace) + '"><div class="pick">' +
      [2000, 5000, 10000, 30000].map(function (n) { return '<button type="button" class="chip" data-won="' + n + '">' + won(n) + '</button>'; }).join('') +
      '</div><div class="row"><input id="svWon" inputmode="numeric" placeholder="금액(원)" aria-label="금액(원)"><button type="submit">적기</button></div></form>' +
      '<ul class="logs">' + list.slice(0, 50).map(function (e, i) { return '<li><span>' + dayText(e.t) + ' ' + esc(e.place || '') + '</span><b>' + won(R4.cleanWon(e.won)) + '</b><button type="button" data-delsave="' + i + '" aria-label="지우기">×</button></li>'; }).join('') + '</ul>' +
      '<p class="small">직접 적은 금액만 더합니다. 이 휴대폰에만 저장됩니다.</p>';
  }
  var FEELS = ['많이 지침', '조금 지침', '보통', '괜찮음', '편안함'];
  function drawDiary() {
    var list = store('fs_diary');
    $('#todayBody').innerHTML = '<h4>' + esc(R4.questionOf(new Date())) + '</h4><form id="diaryForm"><textarea id="dyText" rows="2" maxlength="200" placeholder="한 줄이면 충분해요" aria-label="한 줄 일기"></textarea>' +
      '<div class="pick">' + FEELS.map(function (f, i) { return '<button type="button" class="chip" data-feel="' + (i + 1) + '" aria-pressed="' + (td.feel === i + 1) + '">' + f + '</button>'; }).join('') + '</div><div class="row"><button type="submit">남기기</button></div></form>' +
      '<ul class="logs">' + list.slice(0, 50).map(function (e, i) { return '<li><span><b>' + dayText(e.t) + (e.feel ? ' · ' + FEELS[e.feel - 1] : '') + '</b><br>' + esc(e.text) + '</span><button type="button" data-deldiary="' + i + '" aria-label="지우기">×</button></li>'; }).join('') + '</ul>' +
      '<p class="small">일기는 이 휴대폰에만 저장되고 어디에도 보내지 않습니다. 마음이 많이 힘든 날에는 <a href="tel:109">109</a>에 전화하세요. 24시간 들어 줍니다.</p>';
  }
  function drawSafe() {
    var here = st.pos || centerPos(), kr = FS.inKorea(here), cc = W5.COUNTRIES[W5.countryAt(here, airports)];
    if (!kr && !airports) getAirports().then(function (a) { if (a && td.tab === 'safe' && $('#today').open) drawSafe(); });
    $('#todayBody').innerHTML = '<h4>급할 때</h4><div class="go">' + (kr
      ? '<a href="tel:119">119 구조·구급</a><a href="tel:112">112 경찰</a><a href="tel:1330">1330 여행 안내</a><a href="tel:109">109 마음 상담</a>'
      : (cc ? cc.tel.map(function (x) { return '<a href="tel:' + x[1] + '">' + x[1] + ' ' + x[0] + '</a>'; }).join('') : '') + '<a href="tel:+82232100404">영사콜센터</a>') + '</div>' + (kr ? '' : '<p class="' + alertCls(W5.countryAt(here, airports), here) + '">' + alertBox(W5.countryAt(here, airports), here, true) + '</p>') + (kr ? '' : '<p class="small">' + (cc ? cc.ko + ' 번호로 보여 드립니다. ' : '') + '나라마다 긴급번호가 다르니 도착하면 먼저 확인하세요.</p>' + (cc ? phraseBox(cc, W5.countryAt(here, airports)) : '')) +
      '<h4>믿는 사람에게 알리기</h4><p class="small">지금 위치와 연락할 시각을 담은 글을 만듭니다. 보낼 사람은 직접 고릅니다.</p><div class="row"><select id="sfHour" aria-label="연락할 시각">' +
      [1, 2, 3, 6, 12].map(function (h) { return '<option value="' + h + '">' + h + '시간 뒤까지 연락할게요</option>'; }).join('') + '</select><button type="button" data-do="tell">글 만들기</button></div>' +
      '<h4>차에서 쉴 때' + (kr ? '' : '(한국 기준)') + '</h4><ul class="tips"><li>공영주차장에서는 텐트·취사·불 피우기를 하지 마세요. 과태료가 1차 30만, 2차 40만, 3차부터 50만 원입니다.</li>' +
      '<li>무료 공영주차장에 한 달 넘게 세워 두면 장기 방치로 과태료를 낼 수 있습니다.</li>' +
      '<li>문을 닫은 차나 텐트 안에서 난로·버너·숯을 쓰지 마세요. 환기를 하고 일산화탄소 경보기를 챙기세요.</li>' +
      '<li>머리가 아프고 어지럽거나 메스꺼우면 바로 밖으로 나와 ' + (kr ? '119에 전화하세요' : '위의 구급 번호로 전화하세요') + '.</li><li>현장에 「야영 금지」 표지가 있으면 앱보다 표지를 따르세요.</li></ul>';
  }
  function tellSomeone() {
    if (!navigator.geolocation) return toast('이 기기는 위치를 알 수 없어요');
    var h = +$('#sfHour').value; toast('내 위치를 확인하는 중…');
    navigator.geolocation.getCurrentPosition(function (g) {
      var la = g.coords.latitude.toFixed(5), lo = g.coords.longitude.toFixed(5), by = new Date(Date.now() + h * 3600000);
      var text = '저 지금 여기 있어요. ' + dayText(by) + ' ' + clock(by) + '까지 연락이 없으면 전화해 주세요. https://www.google.com/maps?q=' + la + ',' + lo;
      if (navigator.share) navigator.share({ text: text }).catch(function () { });
      else if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { toast('글을 복사했어요. 메시지에 붙여 보내세요', 4000); }, function () { prompt('복사해 쓰세요', text); });
      else prompt('복사해 쓰세요', text);
    }, function () { toast('위치 권한이 없어 글을 만들 수 없어요', 4000); }, { enableHighAccuracy: true, timeout: 10000 });
  }
  $('#todayBody').addEventListener('click', function (ev) {
    var b = ev.target.closest('button,[data-s]'); if (!b) return; var d = b.dataset;
    if (d.mood) { td.mood = d.mood; td.skip = 0; drawCourse(); }
    else if (d.way) { td.way = d.way; td.skip = 0; drawCourse(); }
    else if (d.do === 'next') { td.skip++; drawCourse(); }
    else if (d.do === 'map') courseOnMap();
    else if (d.do === 'tell') tellSomeone();
    else if (d.dest) { $('#tpTo').value = d.dest; runTrip(); }
    else if (d.big) bigSay(d);
    else if (d.do === 'goto') { var g = td.trip.to; $('#today').close(); st.follow = false; track = false; goTo(g, 15); search({ lat: g.lat, lon: g.lon }); }
    else if (d.s) stopDetail(td.course.stops[+d.s]);
    else if (d.won) $('#svWon').value = d.won;
    else if (d.feel) { td.feel = td.feel === +d.feel ? 0 : +d.feel; b.parentNode.querySelectorAll('[data-feel]').forEach(function (x) { x.setAttribute('aria-pressed', +x.dataset.feel === td.feel); }); }
    else if (d.delsave || d.deldiary) { var k = d.delsave ? 'fs_saved' : 'fs_diary', a = store(k); if (confirm('이 기록을 지울까요?')) { a.splice(+(d.delsave || d.deldiary), 1); store(k, a); drawToday(); } }
  });
  $('#todayBody').addEventListener('submit', function (ev) {
    ev.preventDefault(); var a;
    if (ev.target.id === 'tripForm') return runTrip();
    if (ev.target.id === 'saveForm') {
      var w = R4.cleanWon($('#svWon').value); if (!w) return toast('금액을 적어 주세요');
      a = store('fs_saved'); a.unshift({ t: Date.now(), won: w, place: $('#svPlace').value.trim() }); store('fs_saved', a); td.savePlace = '';
    } else {
      var tx = $('#dyText').value.trim(); if (!tx) return toast('한 줄만 적어 주세요');
      a = store('fs_diary'); a.unshift({ t: Date.now(), text: tx, feel: td.feel }); store('fs_diary', a); td.feel = 0;
    }
    drawToday();
  });

  // 내 기록 백업: 휴대폰을 바꾸거나 브라우저 자료를 지워도 되돌릴 수 있게
  var MINE = ['fs_saved', 'fs_diary', 'fs_favs'];
  $('#btnBackup').onclick = function () {
    var o = { app: 'freespot', v: 1 }; MINE.forEach(function (k) { o[k] = store(k); }); o.fs_tpl = tpl.mine; o.fs_sets = tpl.sets; o.fs_reports = st.reports; // 내가 만든 찾기 단추와 템플릿, 현장 기록도
    if (window.FSApp) return window.FSApp.save('쉼표지도_내기록.json', JSON.stringify(o, null, 1));
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(o, null, 1)], { type: 'application/json' }));
    a.download = '쉼표지도_내기록.json'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  };
  $('#restoreFile').onchange = function (ev) {
    var f = ev.target.files[0]; if (!f) return; ev.target.value = '';
    f.text().then(function (t) {
      var o = JSON.parse(t); if (o.app !== 'freespot') throw 0;
      MINE.forEach(function (k) { // 지금 기록에 합침(같은 기록은 한 번만)
        var seen = {}, all = store(k).concat(Array.isArray(o[k]) ? o[k] : []).filter(function (e) {
          if (!e || typeof e !== 'object' || !isFinite(e.t) || (k === 'fs_favs' && !(FS.CATS[e.cat] && isFinite(e.lat) && isFinite(e.lon)))) return false;
          if (k === 'fs_diary') e.feel = FEELS[e.feel - 1] ? +e.feel : 0;
          var id = e.k || e.t; if (seen[id]) return false; return (seen[id] = true); });
        store(k, all.sort(function (a, b) { return b.t - a.t; }));
      });
      if (Array.isArray(o.fs_tpl)) { o.fs_tpl.forEach(function (x) { if (typeof x === 'string' && x.length <= 60 && tpl.mine.indexOf(x) < 0 && tpl.mine.length < 12) tpl.mine.push(x); }); saveTpl(); }
      if (Array.isArray(o.fs_sets)) { o.fs_sets.forEach(function (x) { x = T6.cleanSet(x, SET_MODES); if (x) tpl.sets = T6.putSet(tpl.sets, x) || tpl.sets; }); saveTpl(); }
      FS.mergeReports(st.reports, o.fs_reports); keep('fs_reports', JSON.stringify(st.reports)); updateReportCount();
      favs = store('fs_favs'); renderFavs(); toast('기록을 되돌렸어요');
    }).catch(function () { toast('쉼표지도 백업 파일이 아닙니다'); });
  };

  // ── 안드로이드 앱(android/)에서 열렸을 때: 공유·자동 알림은 휴대폰 기능을 씀 ──
  if (window.FSApp && $('#autoRow')) {
    navigator.share = function (o) { window.FSApp.share([o.text, o.url].filter(Boolean).join(' ')); return Promise.resolve(); };
    $('#autoRow').hidden = false; $('#optAuto').checked = window.FSApp.getAuto();
    $('#optAuto').onchange = function () { window.FSApp.setAuto(this.checked); };
    // 인터넷이 되면 화면은 늘 최신. 설치 파일은 인터넷이 없을 때 쓰이므로 오래됐으면 알려 줌(새 파일마다 한 번)
    fetch('download/version.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
      var have = (/FreeSpotApp\/([\d.]+)/.exec(navigator.userAgent) || [])[1], ok = have === j.version;
      $('#apkRow').hidden = false; $('#apkRow a').hidden = ok; $('#apkRow a').textContent = '새 설치 파일 받기(' + j.version + ')';
      $('#apkRow a').href = 'https://github.com/kimcheol-ops/freespot/raw/gh-pages/download/freespot.apk'; // 앱 안에서는 내려받기가 안 되어 바깥 브라우저로 엶
      $('#apkNote').textContent = ok ? '설치 파일도 최신이에요(' + have + ')' : '설치한 파일: ' + (have || '예전 것') + '. 인터넷이 되면 그대로 써도 최신입니다. 인터넷이 안 되는 곳에 갈 때는 새 파일을 기존 앱 위에 설치하세요(지우지 마세요).';
      if (!ok && localStorage.getItem('fs_apk') !== j.version) { keep('fs_apk', j.version); setTimeout(function () { toast('새 설치 파일이 있어요. 설정 화면에서 받을 수 있습니다', 5000); }, 6000); }
    }).catch(function () { });
  } else if (/Android/.test(navigator.userAgent) && $('#apkRow')) $('#apkRow').hidden = false;

  // ── 시작 ──
  renderChips();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(function () { });
  var u = new URLSearchParams(location.search);
  var p0 = { lat: parseFloat(u.get('lat')), lon: parseFloat(u.get('lon')) };
  if (Math.abs(p0.lat) <= 85 && Math.abs(p0.lon) <= 180) { if (Object.keys(MODE_CATS).indexOf(u.get('mode')) >= 0) { st.mode = u.get('mode'); st.cats = MODE_CATS[st.mode].slice(); renderChips(); } goTo(p0, 15); search(p0); }
  else if (set.start && set.city) { quickAt = 'set'; goFind(set.city, [], 'set'); }
  else locate();
  if (u.get('today') != null) openToday(u.get('today') || 'course');
  window.__fs = st; window.__td = td; // 시험용
})();
