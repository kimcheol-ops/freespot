// 쉼표지도 오프라인용: 앱 화면은 미리 저장, 지도 타일은 본 것만 저장
var V = 'freespot-v0.8.2';
var SHELL = ['./', 'index.html', 'style.css', 'logic.js', 'rest.js', 'world.js', 'trend.js', 'config.json', 'app.js', 'manifest.json', 'icon.svg',
  'lib/leaflet.css', 'lib/leaflet.js'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(V).then(function (c) { return c.addAll(SHELL.map(function (u) { return new Request(u, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== V && k !== 'tiles' && k !== 'trip'; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); })); });

// 지도 그림: 한 번 본 것은 7일 동안 저장본을 씀(무료 지도 서버와 데이터 요금을 아낌). 인터넷이 없으면 오래된 것도 보여 줌
var TILE_MAX = 1500, TILE_MS = 7 * 864e5, puts = 0;
function tile(req) {
  return caches.open('tiles').then(function (c) { return c.match(req).then(function (hit) {
    if (hit && Date.now() - +hit.headers.get('x-saved') < TILE_MS) return hit;
    return fetch(req).then(function (r) {
      if (!r.ok) return hit || r;
      r.clone().blob().then(function (b) { return c.put(req, new Response(b, { headers: { 'Content-Type': r.headers.get('Content-Type') || 'image/png', 'x-saved': String(Date.now()) } })); })
        .then(function () { if (++puts % 50) return; return c.keys().then(function (ks) { return Promise.all(ks.slice(0, Math.max(0, ks.length - TILE_MAX)).map(function (k) { return c.delete(k); })); }); }).catch(function () { });
      return r;
    }, function (e) { if (hit) return hit; throw e; });
  }); });
}
// 앱 파일: 새것 먼저. 신호가 약해 4초 넘게 걸리면 저장본. 잘못된 응답(404·5xx)은 저장하지 않음
function own(req) {
  var old = caches.match(req).then(function (h) { return h || caches.match(req, { ignoreSearch: true }); });
  var net = fetch(req).then(function (r) { if (r.ok) { var q = new URL(req.url).search; if (!q || /^\?v=[\w.-]+$/.test(q)) { var cp = r.clone(); caches.open(V).then(function (c) { return c.put(req, cp); }).catch(function () { }); } return r; } // 좌표가 적힌 주소(?lat=)는 저장하지 않음
    return old.then(function (h) { return h || r; }); });
  var slow = new Promise(function (res) { setTimeout(function () { old.then(function (h) { if (h) res(h); }); }, 4000); });
  return Promise.race([net.catch(function (e) { return old.then(function (h) { if (h) return h; throw e; }); }), slow]);
}
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || /\.apk$/.test(u.pathname)) return; // Overpass(POST)는 앱이 직접 IndexedDB에 저장
  if (/(^|\.)(tile\.openstreetmap\.org|tile\.opentopomap\.org|tiles\.maps\.eox\.at)$/.test(u.hostname)) return e.respondWith(tile(e.request));
  if (u.origin === self.location.origin) e.respondWith(own(e.request)); // 주소·날씨·길찾기 응답에는 내 위치가 들어 있어 저장하지 않음
});
