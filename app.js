/* 쉼표지도 화면 — 지도·목록·검색·제보·공공데이터 넣기 */
(function () {
  'use strict';
  var FS = window.FS, $ = function (s) { return document.querySelector(s); };
  var DEFAULT_POS = { lat: 37.5665, lon: 126.9780 }; // 서울시청(위치 허용 전)
  var MODE_CATS = {
    basic: ['parking', 'toilet', 'lodging', 'convenience'],
    free: ['parking', 'toilet', 'lodging', 'water'],
    urgent: ['toilet'],
    rest: ['parking', 'toilet', 'convenience', 'mart', 'water'],
    safe: ['parking', 'toilet', 'convenience', 'lodging']
  };
  var st = {
    pos: null, mode: 'basic', cats: MODE_CATS.basic.slice(), items: [], cctvIdx: null,
    lastQuery: null, follow: false, busy: false, endpointStart: 0, reports: {}
  };

  // ── 저장소(IndexedDB: 공공데이터 · 캐시) ──
  var dbp = new Promise(function (res) {
    if (!window.indexedDB) return res(null);
    var r = indexedDB.open('freespot', 1);
    r.onupgradeneeded = function () { var d = r.result; d.createObjectStore('kr', { keyPath: 'id' }); d.createObjectStore('cache'); };
    r.onsuccess = function () { res(r.result); }; r.onerror = function () { res(null); };
  });
  function idb(store, mode, fn) { return dbp.then(function (d) { if (!d) return null; return new Promise(function (res, rej) {
    var tx = d.transaction(store, mode), os = tx.objectStore(store), out = fn(os); tx.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); }; tx.onerror = function () { rej(tx.error); }; }); }); }
  function krInBox(p, R) {
    var dLat = R / 111000, dLon = R / (111000 * Math.cos(p.lat * Math.PI / 180));
    return dbp.then(function (d) { if (!d) return []; return new Promise(function (res) {
      var out = [], cur = d.transaction('kr').objectStore('kr').openCursor();
      cur.onsuccess = function () { var c = cur.result; if (!c) return res(out); var v = c.value;
        if (Math.abs(v.lat - p.lat) < dLat && Math.abs(v.lon - p.lon) < dLon) out.push(v); c.continue(); };
      cur.onerror = function () { res(out); };
    }); });
  }
  try { st.reports = JSON.parse(localStorage.getItem('fs_reports') || '{}'); } catch (e) { st.reports = {}; }

  // ── 지도 ──
  var map = L.map('map', { zoomControl: false, attributionControl: true }).setView([DEFAULT_POS.lat, DEFAULT_POS.lon], 15);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
  var layer = L.layerGroup().addTo(map), cctvLayer = L.layerGroup().addTo(map), meMarker = null;
  map.on('moveend', function () {
    if (!st.lastQuery) return;
    var c = map.getCenter(); var d = FS.haversine(st.lastQuery.pos, { lat: c.lat, lon: c.lng });
    $('#btnHere').hidden = d < st.lastQuery.radius * 0.4;
  });

  function toast(msg, ms) { var t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('on'); }, ms || 2600); }

  // ── 모드·분류 단추 ──
  function renderChips() {
    $('#modes').innerHTML = Object.keys(FS.MODES).map(function (k) {
      return '<button class="chip" data-mode="' + k + '" aria-pressed="' + (st.mode === k) + '">' + FS.MODES[k].ko + '</button>'; }).join('');
    $('#cats').innerHTML = Object.keys(FS.CATS).filter(function (c) { return c !== 'cctv'; }).map(function (c) {
      return '<button class="chip cat" style="--c:' + FS.CATS[c].color + '" data-cat="' + c + '" aria-pressed="' + (st.cats.indexOf(c) >= 0) + '">' + FS.CATS[c].ko + '</button>'; }).join('');
  }
  $('#modes').addEventListener('click', function (e) {
    var b = e.target.closest('[data-mode]'); if (!b) return;
    st.mode = b.dataset.mode; st.cats = MODE_CATS[st.mode].slice(); renderChips();
    var missing = st.cats.some(function (c) { return !st.lastQuery || st.lastQuery.cats.indexOf(c) < 0; });
    if (missing && st.pos) search(st.pos); else render();
  });
  $('#cats').addEventListener('click', function (e) {
    var b = e.target.closest('[data-cat]'); if (!b) return;
    var c = b.dataset.cat, i = st.cats.indexOf(c);
    if (i >= 0) st.cats.splice(i, 1); else st.cats.push(c);
    renderChips();
    if (i < 0 && st.pos && (!st.lastQuery || st.lastQuery.cats.indexOf(c) < 0)) search(st.pos); else render();
  });

  // ── 자료 가져오기 ──
  function fetcher(url, body, timeout) {
    var ac = new AbortController(), h = setTimeout(function () { ac.abort(); }, timeout);
    return fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(body), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ac.signal })
      .then(function (r) { clearTimeout(h); if (r.status !== 200) return { status: r.status }; return r.json().then(function (j) { return { status: 200, json: j }; }); })
      .catch(function (e) { clearTimeout(h); throw e; });
  }
  function cacheKey(p, R, cats) { return p.lat.toFixed(3) + ',' + p.lon.toFixed(3) + ',' + R + ',' + cats.slice().sort().join('+'); }

  // 지역 묶음(미리 받아 둔 자료): 공용 서버가 모두 멈춰도 동작(2026-12-17 실제로 3곳 동시 장애 확인)
  var bundleIdx = fetch('bundles/index.json').then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; });
  var bundleCache = {};
  function bundleFor(p, R) {
    return bundleIdx.then(function (list) {
      var b = list.filter(function (x) { return FS.haversine(p, x) + R <= x.radius * 1.05; })[0];
      if (!b) return null;
      return bundleCache[b.name] || (bundleCache[b.name] = fetch('bundles/' + encodeURIComponent(b.name) + '.json').then(function (r) { return r.json(); }));
    });
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function loadArea(p, R, cats) {
    return bundleFor(p, R).then(function (b) {
      if (b) return { els: b.elements.filter(function (e) { return FS.haversine(p, e) <= R; }), offline: false, bundle: b.name + ' (' + b.date + ')' };
      return loadLive(p, R, cats);
    });
  }
  function loadLive(p, R, cats) {
    var q = FS.buildOverpassQuery(p, R, cats.concat(['cctv']));
    var key = cacheKey(p, R, cats);
    var opts = { timeout: 45000, hedgeMs: 12000, startIndex: st.endpointStart };
    return FS.fetchHedged(FS.OVERPASS_ENDPOINTS, q, fetcher, opts)
      .catch(function () { $('#summary').textContent = '지도 서버가 바빠 8초 뒤 한 번 더 시도합니다…'; return wait(8000).then(function () { return FS.fetchHedged(FS.OVERPASS_ENDPOINTS, q, fetcher, opts); }); })
      .then(function (r) {
        st.endpointStart = FS.OVERPASS_ENDPOINTS.indexOf(r.url); // 잘 되던 서버부터
        idb('cache', 'readwrite', function (os) { os.put({ t: Date.now(), els: r.json.elements }, key); });
        return { els: r.json.elements, offline: false };
      }, function () {
        return idb('cache', 'readonly', function (os) { return os.get(key); }).then(function (c) {
          if (c && c.els) return { els: c.els, offline: true, age: Date.now() - c.t };
          throw new Error('offline');
        });
      });
  }

  function useful(items, p) {
    return FS.rank(items, p, st.mode, { now: new Date(), cats: st.cats, strictFree: $('#optStrict').checked }).list.length;
  }

  function search(p, opts) {
    opts = opts || {};
    if (st.busy) return; st.busy = true; st.pos = p;
    var R = opts.radius || FS.PARAMS.radiusSteps[st.mode === 'rest' ? 2 : st.mode === 'urgent' ? 0 : 1];
    var cats = st.cats.slice(); if (st.mode === 'rest') MODE_CATS.rest.forEach(function (c) { if (cats.indexOf(c) < 0) cats.push(c); });
    $('#summary').textContent = '찾는 중… (반경 ' + FS.fmtDist(R) + ')';
    var expansions = 0;
    function step(radius) {
      return Promise.all([loadArea(p, radius, cats), krInBox(p, radius)]).then(function (res) {
        var osm = res[0].els.map(FS.classifyOsm).filter(Boolean);
        var all = FS.dedupe(osm.concat(res[1] || []));
        all.forEach(function (it) { it.reports = (it.mergedIds || [it.id]).reduce(function (a, id) { return a.concat(st.reports[id] || []); }, []); });
        var nextR = FS.nextRadius(radius, useful(all, p), FS.PARAMS);
        if (nextR && expansions < 2 && !res[0].offline) { expansions++; $('#summary').textContent = '조금 더 넓게 찾는 중… (' + FS.fmtDist(nextR) + ')'; return step(nextR); }
        return { all: all, radius: radius, offline: res[0].offline, age: res[0].age, bundle: res[0].bundle };
      });
    }
    step(R).then(function (r) {
      st.items = r.all; st.cctvIdx = FS.buildIndex(r.all, 'cctv');
      st.lastQuery = { pos: p, radius: r.radius, t: Date.now(), cats: cats };
      $('#btnHere').hidden = true;
      if (r.bundle) toast('미리 받아 둔 지역 자료 사용: ' + r.bundle, 3000);
      if (r.offline) toast('인터넷이 안 돼서 ' + Math.round(r.age / 60000) + '분 전 저장 자료를 보여 줍니다', 4000);
      render(true);
    }).catch(function () {
      $('#summary').textContent = '자료를 못 받았습니다. 잠시 뒤 다시 해 주세요.';
      toast('지도 자료 서버가 응답하지 않습니다 (모든 예비 서버 실패)', 4000);
    }).then(function () { st.busy = false; });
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
  var SUB_KO = { underground: '지하', 'multi-storey': '주차빌딩', surface: '평면', street_side: '길가', lane: '노상', rooftop: '옥상',
    camp_site: '야영장', caravan_site: '오토캠핑장', hostel: '호스텔', hotel: '호텔', motel: '모텔', guest_house: '게스트하우스',
    alpine_hut: '산장', wilderness_hut: '무인 대피소', shelter: '쉼터·정자', apartment: '숙소', supermarket: '슈퍼마켓', department_store: '백화점',
    wholesale: '창고형 마트', mall: '쇼핑몰', restaurant: '식당', fast_food: '패스트푸드', cafe: '카페', food_court: '푸드코트' };
  function subKo(s) { return SUB_KO[s] || s; }
  function title(it) { return it.name || (FS.CATS[it.cat].ko + (it.sub ? ' · ' + subKo(it.sub) : '')); }

  function render(fit) {
    layer.clearLayers(); cctvLayer.clearLayers();
    var p = st.pos; if (!p) return;
    var ctx = { now: new Date(), cats: st.cats, strictFree: $('#optStrict').checked, cctvIndex: st.cctvIdx };
    var rows, dropped = 0;
    if (st.mode === 'rest') {
      rows = FS.restCombos(st.items, p, ctx).slice(0, 40);
    } else {
      var r = FS.rank(st.items, p, st.mode, ctx); rows = r.list.slice(0, 60); dropped = r.dropped;
      if ($('#optWalk').checked) rows.sort(function (a, b) { return (a.d - b.d) - (b.score - a.score) * 300; });
    }
    if ($('#optCctv').checked) st.items.forEach(function (it) {
      if (it.cat === 'cctv') L.marker([it.lat, it.lon], { icon: L.divIcon({ className: '', iconSize: [8, 8], html: '<div class="cctv-dot"></div>' }), interactive: false }).addTo(cctvLayer);
    });
    var html = rows.map(function (e, i) {
      var it = e.it, c = FS.CATS[it.cat];
      L.marker([it.lat, it.lon], { icon: pinIcon(it, i > 15), title: title(it) }).on('click', function () { showDetail(e); }).addTo(layer);
      return '<li data-i="' + i + '"><div class="badge" style="background:' + c.color + '">' + c.icon + '</div><div class="li-main"><div class="li-name">' + esc(title(it)) + '</div>' +
        '<div class="li-why">' + feeTag(it) + e.why.filter(function (w) { return !/^무료|요금 모름/.test(w); }).map(function (w) { return '<span class="tag' + (/닫힘|엇갈림/.test(w) ? ' warn' : '') + '">' + esc(w) + '</span>'; }).join('') + '</div></div>' +
        '<div class="li-dist">' + FS.fmtDist(e.d) + '</div></li>';
    }).join('');
    $('#list').innerHTML = html || '<li><div class="li-main"><div class="li-name">조건에 맞는 곳이 없습니다</div><div class="li-why">분류를 더 고르거나 「무료만」을 끄거나 지도를 옮겨 다시 찾아 보세요.</div></div></li>';
    $('#list').onclick = function (ev) { var li = ev.target.closest('li[data-i]'); if (li) showDetail(rows[+li.dataset.i]); };
    var nFree = rows.filter(function (e) { return e.it.fee === 'free'; }).length;
    $('#summary').textContent = (st.mode === 'rest' ? '쉼 세트 ' : '') + rows.length + '곳 · 무료 ' + nFree + (dropped ? ' · 조건 밖 ' + dropped : '') + ' · 반경 ' + FS.fmtDist(st.lastQuery ? st.lastQuery.radius : 0);
    if (fit && rows.length) {
      var b = L.latLngBounds(rows.slice(0, 12).map(function (e) { return [e.it.lat, e.it.lon]; }).concat([[p.lat, p.lon]]));
      map.fitBounds(b, { paddingTopLeft: [20, 150], paddingBottomRight: [20, window.innerHeight * 0.42] , maxZoom: 17 });
    }
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function showDetail(e) {
    var it = e.it, c = FS.CATS[it.cat], kr = FS.inKorea(it);
    var nm = encodeURIComponent(title(it));
    var links = kr
      ? '<a target="_blank" rel="noopener" href="https://map.kakao.com/link/to/' + nm + ',' + it.lat + ',' + it.lon + '">카카오맵 길찾기</a>' +
        '<a target="_blank" rel="noopener" href="https://map.naver.com/p/directions/-/' + it.lon + ',' + it.lat + ',' + nm + ',,/-/car">네이버 길찾기</a>'
      : '';
    links += '<a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + it.lat + ',' + it.lon + '">구글 길찾기</a>';
    var kv = [['분류', c.ko + (it.sub ? ' (' + subKo(it.sub) + ')' : '')], ['요금', FS.FEE_KO[it.fee] + (it.feeInferred ? ' (추정)' : '') + (it.feeText ? ' · ' + it.feeText : '')],
      ['운영', FS.OWNER_KO[it.owner] || '모름'], ['출입', FS.ACCESS_KO[it.access] || '모름'], ['시간', it.hours || '모름'],
      ['휠체어', it.wheelchair === 'yes' ? '가능' : it.wheelchair === 'no' ? '불가' : it.wheelchair || '모름'],
      ['안심', e.safety && e.safety.cams ? '반경 ' + FS.PARAMS.cctvSafetyRadius + 'm 안 CCTV ' + e.safety.cams + '대' : '근처 CCTV 정보 없음'],
      ['신뢰도', Math.round(FS.confidence(it, Date.now()) * 100) + '% · 출처 ' + it.srcs.map(function (s) { return { osm: 'OSM', kr_public: '공공데이터', user: '제보' }[s] || s; }).join('+')]];
    if (it.capacity) kv.splice(5, 0, ['규모', it.capacity + '면']);
    if (it.extra.addr) kv.push(['주소', it.extra.addr]);
    if (it.extra.operator) kv.push(['관리', it.extra.operator]);
    if (it.extra.phone) kv.push(['전화', '<a href="tel:' + esc(it.extra.phone) + '">' + esc(it.extra.phone) + '</a>']);
    var flags = []; ['diaper:기저귀 교환대', 'shower:샤워', 'water:식수', 'power:전기', 'toilets:화장실', 'unisex:남녀공용'].forEach(function (x) { var p = x.split(':'); if (it.extra[p[0]]) flags.push(p[1]); });
    if (flags.length) kv.push(['편의', flags.join(', ')]);
    var combo = e.toilet ? '<p class="combo">🚻 화장실 ' + FS.fmtDist(e.toilet.d) + ' · ' + esc(title(e.toilet.it)) + (e.store ? '<br>🏪 ' + FS.CATS[e.store.it.cat].ko + ' ' + FS.fmtDist(e.store.d) + ' · ' + esc(title(e.store.it)) : '') + '</p>' : '';
    $('#detailBody').innerHTML = '<h3>' + esc(title(it)) + '</h3><div>' + feeTag(it) + e.why.filter(function (w) { return !/요금 모름/.test(w); }).map(function (w) { return '<span class="tag">' + esc(w) + '</span>'; }).join('') + '</div>' + combo +
      '<div class="go">' + links + '</div><dl class="kv">' + kv.map(function (r) { return '<dt>' + r[0] + '</dt><dd style="margin:0">' + (r[0] === '전화' ? r[1] : esc(r[1])) + '</dd>'; }).join('') + '</dl>' +
      '<h4>직접 가 보니 어땠나요?</h4><div class="rep">' +
      [['ok', '맞아요 👍'], ['paid', '유료였어요'], ['closed', '닫혀 있어요'], ['gone', '없어졌어요'], ['dirty', '이용 불편']].map(function (b) { return '<button data-r="' + b[0] + '">' + b[1] + '</button>'; }).join('') +
      '</div><p class="small">제보는 이 휴대폰에 저장되어 신뢰도에 바로 반영됩니다. (공유 서버는 다음 단계)</p>';
    $('#detailBody').querySelector('.rep').onclick = function (ev) {
      var b = ev.target.closest('[data-r]'); if (!b) return;
      (st.reports[it.id] = st.reports[it.id] || []).push({ type: b.dataset.r, t: Date.now() });
      localStorage.setItem('fs_reports', JSON.stringify(st.reports));
      it.reports = (it.reports || []).concat([{ type: b.dataset.r, t: Date.now() }]);
      if (b.dataset.r === 'paid') { it.fee = 'paid'; it.feeInferred = false; }
      toast('고맙습니다! 반영했어요'); $('#detail').close(); render();
    };
    $('#detail').showModal();
  }

  // ── 내 위치 ──
  function setMe(p) {
    if (!meMarker) meMarker = L.circleMarker([p.lat, p.lon], { radius: 8, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }).addTo(map);
    else meMarker.setLatLng([p.lat, p.lon]);
  }
  var watchId = null;
  function locate() {
    if (!navigator.geolocation) { toast('이 기기는 위치를 알 수 없어요. 검색을 써 주세요'); search(centerPos()); return; }
    toast('내 위치를 찾는 중…');
    navigator.geolocation.getCurrentPosition(function (g) {
      var p = { lat: g.coords.latitude, lon: g.coords.longitude }; setMe(p); map.setView([p.lat, p.lon], 15); search(p);
      if (watchId == null) watchId = navigator.geolocation.watchPosition(function (w) {
        var cur = { pos: { lat: w.coords.latitude, lon: w.coords.longitude }, t: Date.now() }; setMe(cur.pos);
        var kmh = w.coords.speed != null ? w.coords.speed * 3.6 : null;
        if (st.follow && FS.shouldRequery(st.lastQuery, cur, FS.PARAMS)) search(cur.pos, { radius: FS.radiusForSpeed(kmh, FS.PARAMS) });
      }, null, { enableHighAccuracy: false, maximumAge: 30000 });
      st.follow = true;
    }, function () { toast('위치 권한이 없어 지도 가운데로 찾습니다'); search(centerPos()); }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  }
  function centerPos() { var c = map.getCenter(); return { lat: c.lat, lon: c.lng }; }
  $('#btnLocate').onclick = locate;
  $('#btnHere').onclick = function () { st.follow = false; search(centerPos()); };

  // ── 장소 검색(Nominatim, 무료·초당 1회) ──
  var lastGeo = 0;
  $('#searchForm').onsubmit = function (ev) {
    ev.preventDefault(); var q = $('#q').value.trim(); if (!q) return;
    if (Date.now() - lastGeo < 1100) return toast('잠시 뒤 다시 눌러 주세요');
    lastGeo = Date.now(); $('#q').blur();
    fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=ko&q=' + encodeURIComponent(q))
      .then(function (r) { return r.json(); }).then(function (a) {
        if (!a.length) return toast('“' + q + '”을(를) 못 찾았어요');
        var p = { lat: +a[0].lat, lon: +a[0].lon }; st.follow = false; map.setView([p.lat, p.lon], 15); search(p);
      }).catch(function () { toast('검색 서버가 응답하지 않습니다'); });
  };

  // ── 목록 시트 ──
  $('#grip').onclick = $('#summary').onclick = function () { var s = $('#sheet'); s.className = s.classList.contains('tall') ? 'low' : s.classList.contains('low') ? '' : 'tall'; };
  $('#btnMore').onclick = function () { updateReportCount(); $('#menu').showModal(); };
  ['#optStrict', '#optCctv', '#optWalk'].forEach(function (s) { $(s).onchange = function () { render(); }; });
  function updateReportCount() { var n = 0; for (var k in st.reports) n += st.reports[k].length; $('#reportCount').textContent = '지금까지 제보 ' + n + '건'; }
  $('#btnClearCache').onclick = function () {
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
        return Promise.all(rs.map(function (r) { return idb('kr', 'readwrite', function (os) { r.items.forEach(function (it) { os.put(it); }); }); })).then(function () { return rs; });
      }).then(function (rs) {
        log.innerHTML = rs.map(function (r) { return esc(r.file) + ': ' + (r.kind ? FS.CATS[r.kind].ko + ' ' + r.items.length + '건 저장' + (r.skipped ? ', 좌표 없는 ' + r.skipped + '건 건너뜀' : '') : '종류를 모르는 파일(머리글 확인)'); }).join('<br>');
        if (st.pos) search(st.pos);
      });
  };

  // ── 시작 ──
  renderChips();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(function () { });
  var u = new URLSearchParams(location.search);
  if (u.get('lat') && u.get('lon')) { var p0 = { lat: +u.get('lat'), lon: +u.get('lon') }; if (u.get('mode') && FS.MODES[u.get('mode')]) { st.mode = u.get('mode'); st.cats = MODE_CATS[st.mode].slice(); renderChips(); } map.setView([p0.lat, p0.lon], 15); search(p0); }
  else locate();
  window.__fs = st; // 시험용
})();
