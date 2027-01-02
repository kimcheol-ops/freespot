/* 쉼표지도 인터넷 없는 지도(v0.11): 미리 넣어 둔 지도 자료(tools/make_offmap.py)를 휴대폰이 직접 그림. 자료 © OpenStreetMap contributors (ODbL) */
(function (root) {
  'use strict';
  var DIR = 'data/off/qingdao/', idx = null, base = null, names = null, cells = {};
  var FILL = { a: '#e9e6ef', g: '#cfe8bd', o: '#bddcae', b: '#f7e9b5', w: '#a9d3e6', u: '#dcd3c8' }, ORDER = 'aogbwu';
  // 길: [색, 테두리 색, 배율별 굵기를 정하는 기준(미터), 보이기 시작하는 배율]
  var LINE = { e: ['#a9d3e6', '', 6, 12], f: ['#cf9a86', '', 1.6, 15], v: ['#ffffff', '#cfc8bf', 4, 15], r: ['#ffffff', '#c9c2b8', 7, 13], t: ['#ffffff', '#b9b1a5', 10, 12], s: ['#fdf3b0', '#c9b25a', 13, 10], p: ['#fcd98f', '#cf9d45', 16, 9], m: ['#f2a27e', '#c4694a', 18, 8], y: ['#c9c4d6', '', 45, 11], l: ['#8a8a8a', '', 2.5, 10], k: ['#7a6fc0', '', 3, 11] };
  var LORD = 'eyfvrtspmlk';
  var MARK = { c: [15, 700, '#333', 8, 13], S: [12, 700, '#4b3fa0', 12, 30], A: [12, 600, '#8a4b12', 14, 30], q: [13, 600, '#555', 12, 15], H: [11, 600, '#b3261e', 15, 30], G: [11, 600, '#2f6b2f', 14, 30], h: [11, 400, '#555', 13, 30], R: [11, 500, '#6b5a33', 14, 30], L: [10, 400, '#666', 16, 30] }, RANK = 'cSAqHGhRL';
  function again(job, n) { return job().catch(function (e) { if (n < 1) throw e; return new Promise(function (r) { setTimeout(r, 700); }).then(function () { return again(job, n - 1); }); }); }
  function get(n) { return again(function () { return fetch(DIR + n + '?v=' + (idx ? idx.date : '')).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }, 3); }
  function path(a) { var x = 0, y = 0, o = new Int32Array(a.length); for (var i = 0; i < a.length; i += 2) { o[i] = x += a[i]; o[i + 1] = y += a[i + 1]; } return o; }
  function feat(f) {
    var g = { c: f[0], r: f.slice(1).map(path), b: [1e9, 1e9, -1e9, -1e9] }, a = g.r[0], b = g.b;
    for (var i = 0; i < a.length; i += 2) { if (a[i] < b[0]) b[0] = a[i]; if (a[i] > b[2]) b[2] = a[i]; if (a[i + 1] < b[1]) b[1] = a[i + 1]; if (a[i + 1] > b[3]) b[3] = a[i + 1]; }
    return g;
  }
  var start = null;
  function load() {
    return start = start || again(function () { return fetch(DIR + 'index.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }, 3).then(function (j) { idx = j; return Promise.all([get('base.json'), get('names.json')]); })
      .then(function (a) { base = { land: a[0].land.map(function (r) { return feat(['land', r]); }), f: a[0].f.map(feat) }; names = (root.FSWorld ? root.FSWorld.PLACES.map(function (p) { return ['A', Math.round((p.lon - idx.w) * idx.sc), Math.round((p.lat - idx.s) * idx.sc), p.ko, 1]; }) : []).concat(a[1]); })
      .catch(function (e) { start = null; throw e; });
  }
  function cell(k) { return cells[k] = cells[k] || get(k + '.json').then(function (a) { return a.map(feat); }).catch(function () { delete cells[k]; return []; }); }
  /** 이 자리에 넣어 둔 지도가 있는가 */
  function covers(p) { return p.lat > 35.85 && p.lat < 36.45 && p.lon > 120 && p.lon < 120.78; }
  function lat2y(la) { var s = Math.sin(la * Math.PI / 180); return .5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); }
  function y2lat(y) { return Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI; }

  function draw(cv, c, size) {
    var z = c.z, world = 256 * Math.pow(2, z), x0 = c.x * size.x, y0 = c.y * size.y, sc = idx.sc;
    var w = x0 / world * 360 - 180, e = (x0 + size.x) / world * 360 - 180, n = y2lat(y0 / world), s = y2lat((y0 + size.y) / world);
    var box = [(w - idx.w) * sc, (s - idx.s) * sc, (e - idx.w) * sc, (n - idx.s) * sc], full = (idx.e - idx.w) * sc, tall = (idx.n - idx.s) * sc;
    if (box[2] < 0 || box[3] < 0 || box[0] > full || box[1] > tall) return Promise.resolve();
    var need = []; // 가까이 볼 때만 골목·건물 칸을 읽음
    if (z >= 13) for (var i = Math.floor(box[1] / sc / idx.step); i <= Math.floor(box[3] / sc / idx.step); i++) for (var j = Math.floor(box[0] / sc / idx.step); j <= Math.floor(box[2] / sc / idx.step); j++) if (idx.cells.indexOf(i + '_' + j) >= 0) need.push(cell(i + '_' + j));
    return Promise.all(need).then(function (a) {
      var dpr = Math.min(2, root.devicePixelRatio || 1), g = cv.getContext('2d'); cv.width = size.x * dpr; cv.height = size.y * dpr; g.scale(dpr, dpr);
      var kx = world / 360 / sc, ox = (idx.w + 180) / 360 * world - x0;
      // 위도는 이 조각 안에서 곧은 비율로 봐도 어긋남이 1픽셀보다 작음(배율 10 아래는 점마다 계산)
      var ya = lat2y(s) * world - y0, yb = lat2y(n) * world - y0, ky = (yb - ya) / (box[3] - box[1]), exact = z < 11;
      function Y(v) { return exact ? lat2y(idx.s + v / sc) * world - y0 : ya + (v - box[1]) * ky; }
      function trace(r, shut) { g.moveTo(ox + r[0] * kx, Y(r[1])); for (var i = 2; i < r.length; i += 2) g.lineTo(ox + r[i] * kx, Y(r[i + 1])); if (shut) g.closePath(); }
      var pad = 40 / kx, hit = function (f) { return f.b[2] > box[0] - pad && f.b[0] < box[2] + pad && f.b[3] > box[1] - pad && f.b[1] < box[3] + pad; };
      g.save(); g.beginPath(); g.rect(ox, Y(tall), full * kx, Y(0) - Y(tall)); g.clip(); // 자료가 있는 네모까지만
      g.fillStyle = FILL.w; g.fillRect(0, 0, size.x, size.y); g.fillStyle = '#f4f1ea';
      base.land.forEach(function (f) { if (!hit(f)) return; g.beginPath(); trace(f.r[0], 1); g.fill(); });
      var by = {}; [base.f].concat(a).forEach(function (L) { L.forEach(function (f) { if (hit(f)) (by[f.c] = by[f.c] || []).push(f); }); });
      ORDER.split('').forEach(function (k) {
        if (!by[k] || k === 'u' && z < 15) return; g.fillStyle = FILL[k];
        by[k].forEach(function (f) { g.beginPath(); f.r.forEach(function (r) { trace(r, 1); }); g.fill('evenodd'); if (k === 'u' && z > 16) { g.strokeStyle = '#c4b9ab'; g.lineWidth = .7; g.stroke(); } });
      });
      var m = world * Math.cos((s + n) / 2 * Math.PI / 180) * 0 + world / (40075016 * Math.cos(36.1 * Math.PI / 180)); g.lineJoin = g.lineCap = 'round'; // 1미터가 몇 픽셀인지
      var wide = function (k) { var l = LINE[k]; return Math.max('mps'.indexOf(k) >= 0 ? (z > 13 ? 3 : 1.6) : k === 'f' ? 1 : 1.2, l[2] * m); };
      [1, 0].forEach(function (edge) { LORD.split('').forEach(function (k) { // 테두리를 모두 그린 뒤 속을 그려 교차로가 이어져 보이게
        var l = LINE[k]; if (!by[k] || z < l[3] || edge && (!l[1] || z < 13)) return; g.beginPath(); by[k].forEach(function (f) { trace(f.r[0]); });
        g.strokeStyle = edge ? l[1] : l[0]; g.lineWidth = wide(k) + (edge ? 1.6 : 0); g.setLineDash(k === 'f' ? [3, 3] : k === 'k' ? [7, 4] : []); g.lineCap = k === 'f' || k === 'k' ? 'butt' : 'round'; g.stroke();
      }); }); g.setLineDash([]);
      label(g, z, box, kx, ox, Y, size); g.restore();
    });
  }
  /** 이름: 조각마다 따로 그려도 이어지도록, 둘레까지 같은 차례로 놓아 보고 겹치는 낮은 순위를 뺌 */
  var ko = true, live = [];
  function label(g, z, box, kx, ox, Y, size) {
    var pad = 260 / kx, put = [], L = names.filter(function (n) { var k = MARK[n[0]]; return z >= (n[4] ? 12 : k[3]) && z <= k[4] && n[1] > box[0] - pad && n[1] < box[2] + pad && n[2] > box[1] - pad && n[2] < box[3] + pad; });
    L.sort(function (a, b) { return (b[4] || 0) - (a[4] || 0) || RANK.indexOf(a[0]) - RANK.indexOf(b[0]) || a[1] - b[1] || a[2] - b[2]; });
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    L.forEach(function (n) {
      var k = MARK[n[0]], t = (n[0] === 'S' ? 'Ⓜ ' : '') + (n[3].length > 16 ? n[3].slice(0, 15) + '…' : n[3]), px = n[4] ? 13 : k[0]; g.font = (n[4] ? 700 : k[1]) + ' ' + px + 'px "Noto Sans SC","Malgun Gothic","Microsoft YaHei",system-ui,sans-serif';
      var org = '', r = ko && root.FSHangul ? root.FSHangul.read(n[3], 'CN') : null; if (r) { if (n[0] !== 'R' && n[0] !== 'L') org = t; t = r.ko.length > 16 ? r.ko.slice(0, 15) + '…' : r.ko; if (n[0] === 'S') t = 'Ⓜ ' + t; } // 길은 한글만, 장소는 아래에 현지 글자도
      var x = ox + n[1] * kx, y = Y(n[2]), w = g.measureText(t).width / 2 + 5, h = px / 2 + 4, f0 = g.font, f1 = f0.replace(/\d+px/, '10px'); if (org) { g.font = f1; w = Math.max(w, g.measureText(org).width / 2 + 5); g.font = f0; h += 6; }
      if (put.some(function (p) { return Math.abs(p[0] - x) < p[2] + w && Math.abs(p[1] - y) < p[3] + h; })) return; put.push([x, y, w, h]);
      if (x + w < 0 || x - w > size.x || y + h < 0 || y - h > size.y) return;
      g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 3; g.fillStyle = k[2]; if (org) { g.strokeText(t, x, y - 6); g.fillText(t, x, y - 6); g.font = f1; g.strokeText(org, x, y + 7); g.fillText(org, x, y + 7); } else { g.strokeText(t, x, y); g.fillText(t, x, y); }
    });
  }
  function layer(opts) {
    var T = L.GridLayer.extend({ createTile: function (c, done) {
      var cv = document.createElement('canvas'), size = this.getTileSize(); cv.width = size.x; cv.height = size.y; cv.style.width = size.x + 'px'; cv.style.height = size.y + 'px';
      load().then(function () { return draw(cv, c, size); }).then(function () { done(null, cv); }, function (e) { done(e, cv); }); return cv;
    } });
    var t = new T(Object.assign({ minZoom: 8, maxZoom: 19, className: 'offmap', attribution: '인터넷 없는 지도 · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>' }, opts || {})); live = live.filter(function (x) { return x._map; }); live.push(t); return t;
  }
  /** 도시를 저장할 때 함께 담을 파일들 */
  function files() { return load().then(function () { return [DIR + 'index.json'].concat(['base', 'names'].concat(idx.cells).map(function (k) { return DIR + k + '.json?v=' + idx.date; })); }); }
  /** 이름을 한글로 쓸지 바꾸고 보이는 지도를 다시 그림 */
  function hangul(on) { if (ko === !!on) return; ko = !!on; live.forEach(function (x) { if (x._map) x.redraw(); }); }
  /** 넣어 둔 칭다오 이름 9천여 개에서 한글·한자로 찾기(인터넷 없이). 가까운 것부터 [{ lat, lon, ko, org, s }] */
  function find(text, near, max) {
    return load().then(function () {
      var q = root.FSHangul.loose(String(text || '').replace(/^\s*(중국\s*)?(칭다오|칭따오|청도)(시)?\s+/, '')), seen = {}; if (q.length < 2) return [];
      return names.map(function (n) { var s = root.FSHangul.match(q, n[3], 'CN'); return s && { s: s, lat: idx.s + n[2] / idx.sc, lon: idx.w + n[1] / idx.sc, org: n[3], k: n[0] }; }).filter(Boolean)
        .map(function (x) { x.d = near ? Math.hypot((x.lat - near.lat) * 111, (x.lon - near.lon) * 90) : 0; var h = root.FSHangul.read(x.org, 'CN'); x.ko = h ? h.ko : x.org; return x; })
        .sort(function (a, b) { return b.s - a.s || (a.k === 'R') - (b.k === 'R') || a.d - b.d; }).filter(function (x) { if (seen[x.org]) return false; return seen[x.org] = 1; }).slice(0, max || 1);
    });
  }
  root.FSOff = { find: find, hangul: hangul, layer: layer, covers: covers, files: files, load: load };
})(window);
