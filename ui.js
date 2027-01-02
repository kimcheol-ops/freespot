/* 쉼표지도 화면 꾸미기(v0.15). 화면이 그려지기 전에 먼저 읽혀 깜박이지 않게 함. 고른 것은 이 휴대폰에만 저장 */
(function (root) {
  'use strict';
  var H = document.documentElement;
  var UIS = {
    basic: { ko: '기본', d: '지금까지 쓰던 화면' },
    glass: { ko: '유리', d: '지도가 비치는 떠 있는 화면' },
    bento: { ko: '카드', d: '크고 작은 카드로 한눈에' },
    ai: { ko: 'AI 한 곳', d: '고민 없이 제일 좋은 한 곳부터' },
    easy: { ko: '큰 글씨', d: '크고 또렷하게, 누르기 쉽게' }
  };
  var LIGHTS = { light: '☀️ 밝게', dark: '🌙 어둡게', auto: '🌗 해 지면' };
  var ui = 'basic', light = 'light', night = false;
  try { var j = JSON.parse(localStorage.getItem('fs_ui') || '{}'); if (UIS[j.ui]) ui = j.ui; if (LIGHTS[j.light]) light = j.light; night = !!j.night; } catch (e) { }
  function dark() { return light === 'dark' || light === 'auto' && night; }
  function put() {
    if (ui === 'basic') H.removeAttribute('data-ui'); else H.setAttribute('data-ui', ui);
    if (dark()) H.setAttribute('data-dark', ''); else H.removeAttribute('data-dark');
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.content = dark() ? '#0b1220' : '#0f766e';
  }
  function save() { try { localStorage.setItem('fs_ui', JSON.stringify({ ui: ui, light: light, night: night })); } catch (e) { } }
  function set(o) {
    var was = ui + dark(); if (UIS[o.ui]) ui = o.ui; if (LIGHTS[o.light]) light = o.light; if (o.night != null) night = !!o.night;
    put(); save(); return was !== ui + dark(); // 보이는 것이 달라졌는가
  }
  /** 지금 시각에 어울리는 찾기 말(휴대폰 안에서 시각만 보고 고름) */
  function ideas(h) {
    return h < 5 ? [['🚻', '지금 열린 화장실', '근처 지금 열린 화장실'], ['🏪', '24시간 편의점', '근처 24시간 편의점'], ['🌙', '밤길 안심', '밤길 안심 화장실 주차장']]
      : h < 10 ? [['🚻', '가까운 화장실', '근처 지금 열린 화장실'], ['🅿️', '무료 주차', '근처 무료 주차장'], ['💧', '식수', '근처 식수']]
      : h < 14 ? [['🍚', '밥·카페', '근처 음식'], ['🅿️', '무료 주차', '근처 무료 주차장'], ['🌄', '풍경·쉴 곳', '근처 풍경']]
      : h < 18 ? [['🌄', '풍경·쉴 곳', '근처 풍경'], ['🛒', '대형마트', '근처 대형마트'], ['🚻', '가까운 화장실', '근처 지금 열린 화장실']]
      : h < 21 ? [['🍚', '저녁밥', '근처 음식'], ['⛺', '야영장·휴양림', '근처 캠핑장'], ['🅿️', '무료 주차', '근처 무료 주차장']]
      : [['🌙', '밤길 안심', '밤길 안심 화장실 주차장'], ['🏪', '24시간 편의점', '근처 24시간 편의점'], ['🚻', '지금 열린 화장실', '근처 지금 열린 화장실']];
  }
  put();
  root.FSUI = { UIS: UIS, LIGHTS: LIGHTS, set: set, dark: dark, ideas: ideas, get ui() { return ui; }, get light() { return light; } };
})(window);
