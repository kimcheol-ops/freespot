// 쉼표지도 오프라인용: 앱 화면은 미리 저장, 지도 타일은 본 것만 저장
var V = 'freespot-v0.7.0';
var SHELL = ['./', 'index.html', 'style.css', 'logic.js', 'rest.js', 'world.js', 'config.json', 'app.js', 'manifest.json', 'icon.svg',
  'lib/leaflet.css', 'lib/leaflet.js'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(V).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== V && k !== 'tiles'; }).map(function (k) { return caches.delete(k); })); })); });
self.addEventListener('fetch', function (e) {
  var u = e.request.url;
  if (e.request.method !== 'GET' || /\.apk$/.test(u)) return; // Overpass(POST)는 앱이 직접 IndexedDB에 저장
  if (/tile\.openstreetmap\.org|tile\.opentopomap\.org|tiles\.maps\.eox\.at/.test(u)) {
    e.respondWith(caches.open('tiles').then(function (c) { return c.match(e.request).then(function (hit) {
      var net = fetch(e.request).then(function (r) { if (r.ok) c.put(e.request, r.clone()); return r; });
      return hit || net; }); }));
    return;
  }
  e.respondWith(fetch(e.request).then(function (r) { var cp = r.clone(); caches.open(V).then(function (c) { c.put(e.request, cp); }); return r; })
    .catch(function () { return caches.match(e.request).then(function (hit) { return hit || caches.match(e.request, { ignoreSearch: true }); }); }));
});
