/* 쉼표지도 외국 이름 한글로(v0.12): 휴대폰 안에서 규칙으로 바꿈. 인터넷·요금 없음. 한자 표는 sounddata.js */
(function (root) {
  'use strict';
  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ', JONG = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇ';
  // 소리 기호: 대문자 S=sh C=ch J=j N=ng E=어 U=으 A=애 W=위 O=외, P T K X Q = 된소리
  var ON = { p: 'ㅍ', t: 'ㅌ', k: 'ㅋ', b: 'ㅂ', d: 'ㄷ', g: 'ㄱ', s: 'ㅅ', z: 'ㅈ', f: 'ㅍ', v: 'ㅂ', S: 'ㅅ', C: 'ㅊ', J: 'ㅈ', h: 'ㅎ', m: 'ㅁ', n: 'ㄴ', l: 'ㄹ', r: 'ㄹ', c: 'ㅊ', P: 'ㅃ', T: 'ㄸ', K: 'ㄲ', X: 'ㅆ', Q: 'ㅉ' };
  var V = { a: 'ㅏ', e: 'ㅔ', i: 'ㅣ', o: 'ㅗ', u: 'ㅜ', E: 'ㅓ', U: 'ㅡ', A: 'ㅐ', W: 'ㅟ', O: 'ㅚ' }, YV = { a: 'ㅑ', e: 'ㅖ', o: 'ㅛ', u: 'ㅠ', E: 'ㅕ', A: 'ㅒ', i: 'ㅣ', U: 'ㅠ', O: 'ㅛ', W: 'ㅠ' }, WV = { a: 'ㅘ', e: 'ㅞ', i: 'ㅟ', o: 'ㅝ', E: 'ㅝ', A: 'ㅙ', u: 'ㅜ', U: 'ㅜ' };
  var END = { n: 'ㄴ', m: 'ㅁ', N: 'ㅇ', l: 'ㄹ' }, STOP = { p: 'ㅂ', t: 'ㅅ', k: 'ㄱ' }, ALONE = { S: '시', C: '치', J: '지', s: '스', c: '츠' };
  function syl(c, v, j) { return String.fromCharCode(0xAC00 + CHO.indexOf(c) * 588 + JUNG.indexOf(v) * 28 + (j ? JONG.indexOf(j) : 0)); }
  /** 소리 기호 → 한글. hard: 받침 쓰기(짧은 모음 뒤의 p·t·k) */
  function compose(s, hard) {
    var out = [], open = false; // open: 바로 앞 글자에 받침을 붙일 수 있는가
    function tail(j) { var k = out.pop(); out.push(String.fromCharCode(k.charCodeAt(0) + JONG.indexOf(j))); open = false; }
    for (var i = 0; i < s.length; i++) {
      var c = s[i], g = '', n;
      if (!ON[c] && !V[c] && c !== 'N' && c !== 'y' && c !== 'w') { out.push(c); open = false; continue; }
      var con = ON[c] ? c : ''; n = con ? i + 1 : i;
      if ((s[n] === 'y' || s[n] === 'w') && V[s[n + 1]]) { g = s[n]; n++; }
      if (c !== 'N' && V[s[n]]) {
        var v = g === 'y' ? YV[s[n]] : g === 'w' ? WV[s[n]] : V[s[n]];
        if (con === 'S' && !g) v = YV[s[n]] || v; if (con === 'S' && g === 'w') v = WV[s[n]];
        if (/[CJzcQ]/.test(con)) v = { 'ㅑ': 'ㅏ', 'ㅕ': 'ㅓ', 'ㅛ': 'ㅗ', 'ㅠ': 'ㅜ', 'ㅖ': 'ㅔ', 'ㅒ': 'ㅐ' }[v] || v;
        if (con === 'l' && open && i) tail('ㄹ'); // 사이 l 은 ㄹㄹ
        out.push(syl(con ? ON[con] : 'ㅇ', v)); open = true; i = n; continue;
      }
      if (c === 'y') { out.push('이'); open = true; continue; } if (c === 'w') { out.push('우'); open = true; continue; }
      if (END[c] && open) { tail(END[c]); continue; }
      if (c === 'N') { out.push('응'); continue; }
      var next = s[i + 1];
      if (STOP[c] && open && hard !== 0 && (!next || !/[lrmnSszwyjv]/.test(c === 'k' && next === 's' ? '' : next) || hard === 2) && !(s[i - 1] && hard === 1 && /[aeiouEAWO][iuE]$/.test(s.slice(0, i)))) { tail(STOP[c]); continue; }
      if (ALONE[c]) { out.push(c === 'S' && next ? '슈' : ALONE[c]); open = false; continue; }
      out.push(syl(ON[c], 'ㅡ')); open = c !== 'r' || next === 'l';
    }
    return out.join('');
  }
  // 철자 → 소리 규칙. 앞에 ^ 는 낱말 첫머리, _ 는 낱말 끝. 적힌 차례대로 맞춰 봄
  var BASE = 'a>a b>b c>k d>d e>e f>f g>g h>h i>i j>J k>k l>l m>m n>n o>o p>p q>k r>r s>s t>t u>u v>v w>w x>ks y>i z>z';
  var TWO = '([bdfgklmnprstz])\\1>$';
  var R = {
    es: 'ch>C ll(?=[aeiouáéíóú])>y ll>l rr>r qu(?=[eiéí])>k gu(?=[eiéí])>g gü>gu g(?=[eiéí])>h j>h ñ(?=[aeiouáéíóú])>ny ñ>n hu(?=[aeo])>w h> c(?=[eiéí])>s cc>ks z>s v>b y(?=[aeiouáéíóú])>y u(?=[aeoáéó])>w ^x>s n(?=[cgkq])>N ' + TWO,
    it: 'gli(?=[aeou])>ly gli>li gn(?=[aeiou])>ny sch>sk sci(?=[aou])>S sc(?=[ei])>S cch>k ch>k ggh>g gh>g cci(?=[aou])>C cc(?=[ei])>C ci(?=[aou])>C c(?=[ei])>C ggi(?=[aou])>J gg(?=[ei])>J gi(?=[aou])>J g(?=[ei])>J zz>c z>c h> qu>kw j>y u(?=[aeo])>w n(?=[cgq])>N cc>k ' + TWO,
    fr: 'ck>k ean_>aN eaux?_>o aux?_>o eau>o au>o oû>u oux?_>u ou(?=[aei])>w ou>u oin>wAN oi[stx]?_>wa oî>wa oi>wa œu>O eux?_>O eu>O aille_>ai aill>ay eille_>ei eil_>ei ill(?=[aeiou])>iy aî>e ai[stx]?_>e ai(?=[nm][aeiouyéè])>e ai[nm]>AN ei[nm](?=[^aeiouy])>AN ei>e ien(?=[^aeiouyén])>yAN tion>syoN [ae][nm](?=[bcdfgjklpqrstvz])>aN an_>aN ent?_>aN em?ps_>aN i[nm](?=[bcdfgjklpqrstvz_])>AN u[nm]_>AN o[nm](?=[bcdfgjklpqrstvz_])>oN o[nm][dt]s?_>oN ch>S gn>ny ph>f th>t qu>k ç>s sc(?=[eiyéè])>s c(?=[eiyéèê])>s ge(?=[ao])>J g(?=[eiyéèê])>J gu(?=[eiéè])>g j>J [éèêë]es?_>e [éèêë]>e er_>e ers_>e ez_>e et_>e es_> e_> e(?=[bcdfgjklpqrstvz][aeiouyéèêàâ])>U ss>s s(?=[aeiouyéè])>z ^s>s û>W ü>W u(?=[aeiouyéè])>W u>W h> y(?=[aeiou])>y [tdpxszg]s?_> ' + TWO,
    de: 'tsch>C sch>S ^st>St ^sp>Sp ß>s ss>s ach>ah och>oh uch>uh ch(?=[aeiouäöü])>h ch>hi ck>k tz>c z>c chs>ks ph>f th>t qu>kv y(?=[aeiou])>y ei>ai ai>ai [eä]u>oi ie>i aa>a ee>e oo>o ah(?=[^aeiouäöü])>a eh(?=[^aeiouäöü])>e oh(?=[^aeiouäöü])>o uh(?=[^aeiouäöü])>u ih>i ä>e ö>O ü>W er_>E er(?=s_)>E ig_>ihi ng>N nk>Nk s(?=[aeiouäöü])>z j>y w>v v>f d_>t g_>k b_>p y>W ' + TWO,
    pt: 'ões_>oiNs ão>auN ã>aN nh>ny lh>ly ch>S ç>s c(?=[eiéíê])>s ge>Je gi>Ji g(?=[eiéí])>J j>J x>S qu(?=[eiéí])>k gu(?=[eiéí])>g ou>o rr>h ^r>h os_>us o_>u es_>is e_>i am_>aN [eé]m_>eN im_>iN om_>oN [n](?=[cgq])>N h> ' + TWO,
    vi: 'ngh>N^ ng(?=[aăâeêioôơuưy])>N^ nh_>N ng_>N nh>ny tr>Q ch_>k ch>Q kh>k gh>g gi(?=[aăâeêoôơuư])>J th>t ph>f qu>Kw đ>d d>J x>X s>s c_>k p_>p t_>t k>K c>K t>T p>P iê>iE yê>iE ươ>UE uô>uo ôi>oi oa>wa oe>we uy>wi ă>a â>E ê>e ô>o ơ>E ư>U y>i w>w',
    id: 'h_> ngg>Ng ng>N ny>ny sy>S kh>k c>C j>J y>y e>E v>f',
    tr: "fya>fia ç>C ş>S ğ> c>J ı>U i̇>i ö>O ü>W y>y h> â>a î>i û>u " + TWO,
    uz: "sh>S ch>C o['ʻʼ‘’`]>o g['ʻʼ‘’`]>g ['ʻʼ‘’`]> x>h q>k j>J y>y ts>c ng_>N n(?=[gk])>N " + TWO,
    pl: 'szcz>SC cz>C sz>S rz>J dzi>J d[źż]>J ch>h ci(?=[aeouąęó])>C si(?=[aeouąęó])>S zi(?=[aeouąęó])>J ni(?=[aeouąęó])>ny ć>C ś>S [źż]>J ń>n ł>w w_>f w>v c>c ó>u ą>oN ę>eN j>y y>i',
    cz: 'ch>h č>C š>S ž>J ř>rJ ď>d ť>t ň>n ě>e ů>u ý>i w>v v_>f c>c j>y y>i', // 체코·슬로바키아·크로아티아·슬로베니아·발트
    hr: 'dž>J lj>ly nj>ny č>C ć>C š>S ž>J đ>J c>c j>y ķ>k ģ>g ļ>l ņ>n ė>e ų>u ū>u ī>i ā>a ē>e',
    hu: 'sz>s zs>J cs>C ch>C gy>J ly>y ny>ny ty>C s>S c>c j>y [öő]>O [üű]>W ' + TWO,
    ro: 'ch>k gh>g [șş]>S [țţ]>c ă>E [âî]>U c(?=[ei])>C g(?=[ei])>J j>J',
    nl: 'sch>sh ch>h ij>ei oe>u eu(?=m)>eu eu>O ui>W uu>W ou>au ie>i oo>o aa>a ee>e g>h j>y w>v v>f en_>en ng>N nk>Nk ' + TWO,
    sv: 'å>o ä>e ö>O ø>O æ>A y>W j>y ck>k skj>S sj>S w>v c>k g(?=s_)>g ng>N nk>Nk aa>o ð>d þ>s ' + TWO,
    fi: 'ä>A ö>O y>W aa>a ää>A ee>e ii>i oo>o öö>O uu>u yy>W j>y w>v õ>E ü>W nk>Nk ng>N ' + TWO,
    en: "a(?=[’'])>a [’']s_>s tch>C ch>C sh>S ^ph>f ph>f ^kn>n ^wr>r ^wh>w wh>w ck>k qu>kw tion_>SEn tions_>SEns sion_>JEn ture_>CE ough_>o ought>ot igh>ai eigh>ei augh>o all_>ol alk>ok ee>i ea(?=[dl]th)>e ea>i oo>u oul>u ou(?=[nst])>au ou>u ow_>o own_>aun ow>au oa>o ai>ei ay>ei ey_>i oi>oi oy>oi au>o aw>o ew>yu ue_>u ie_>i ies_>is ire_>aiE are_>eE ore_>o ere_>iE ar(?=[^aeiouy])>a or(?=[^aeiouy])>o [eiu]r(?=[^aeiouy])>E ers_>Es er_>E our(?=[^aeiouy])>o build>bild ice_>is a_>a ae>e a(?=[bcdfgkmnpstvz]e[_s])>ei i(?=[bcdfgklmnpstvz]e[_s])>ai o(?=[bcdfgklmnpstvz]e[_s])>o u(?=[bcdfgklmnpstvz]e[_s])>yu [td]le_>tEl ble_>bEl le_>l al_>El el_>el ce_>s ge_>J es_>s e_> c(?=[eiy])>s g(?=[eiy]n)>J dge_>J j>J th>s ing_>iN ng>N nk>Nk n(?=[gk])>N ^y>y y(?=[aeou])>y y_>i x_>ks ^x>z ss>s a>A u(?=[^aeiou_])>E " + TWO,
    th: "r(?=[nmtdkspb])> dh>d bh>b ch>C sh>S th>t kh>k ph>p ng>N y(?=[aeiou])>y oo>u ee>i ae>A aa>a j>J x>ks q>k " + TWO,
    la: "dh>d bh>b ck>k [’']s_>s ch>C sh>S th>t kh>k gh>g ph>f ts>c dz>z zh>J ng>N j>J y(?=[aeiou])>y qu>k q>k x>ks ou>u oo>u ee>i ai>ai aa>a ae>A ' > " + TWO
  };
  function rules(txt) {
    return (txt ? txt + ' ' + BASE : BASE).split(' ').filter(Boolean).map(function (r) { var i = r.lastIndexOf('>'), a = r.slice(0, i), s = a[0] === '^'; return { re: new RegExp(s ? a.slice(1) : a, 'y'), s: s, to: r.slice(i + 1) }; });
  }
  var made = {};
  /** 로마자 한 낱말 → 한글 */
  function latin(w, lang) {
    var rs = made[lang] || (made[lang] = rules(R[lang] || R.la)), s, o = '', p = 1; w = w.toLowerCase();
    if (lang === 'vi' && /^[a-z]+$/.test(w)) w = w.replace(/d/g, 'đ'); // 부호 없이 적은 이름
    if (lang === 'vi') w = w.normalize('NFD').replace(/[\u0300\u0301\u0303\u0309\u0323]/g, '').normalize('NFC');
    s = '_' + w + '_';
    while (p < s.length - 1) {
      var hit = null;
      for (var i = 0; i < rs.length && !hit; i++) { var r = rs[i]; if (r.s && p !== 1) continue; r.re.lastIndex = p; var m = r.re.exec(s); if (m && m[0]) { hit = m; o += r.to === '$' ? plain(m[1], lang) : r.to; } }
      if (hit) { p += hit[0].length; continue; }
      var b = s[p].normalize('NFD')[0]; if (b !== s[p] && /[a-z]/.test(b)) { s = s.slice(0, p) + b + s.slice(p + 1); continue; } // 붙은 부호를 떼고 다시
      if (!/['’ʼ\u0300-\u036f]/.test(s[p])) o += s[p]; p++;
    }
    return compose(o.replace(/N\^/g, '응').replace(/_/g, '').replace(/([pbtdkgszfvmnlrhSC])\1/g, '$1'), { en: 1, la: 1, id: 2, vi: 2, th: 2, de: 1, nl: 1, es: 1, pt: 0, fr: 0, it: 0, tr: 1, uz: 1 }[lang] || 0).replace(/응([아-잏])/g, '응$1');
  }
  function plain(c, lang) { return lang === 'es' && c === 'z' ? 's' : lang === 'it' && c === 'z' ? 'c' : c; }

  // 흔한 낱말(영어 철자는 소리와 달라 사전으로)
  var WORDS = {}; ('hotel 호텔 hostel 호스텔 motel 모텔 resort 리조트 inn 인 house 하우스 guest 게스트 guesthouse 게스트하우스 home 홈 homestay 홈스테이 apartment 아파트먼트 apartments 아파트먼츠 suite 스위트 suites 스위츠 residence 레지던스 villa 빌라 lodge 로지 cafe 카페 café 카페 caffe 카페 caffè 카페 coffee 커피 tea 티 bar 바 pub 펍 restaurant 레스토랑 ristorante 리스토란테 restaurante 레스타우란테 bistro 비스트로 grill 그릴 kitchen 키친 food 푸드 foods 푸즈 pizza 피자 pizzeria 피체리아 burger 버거 burgers 버거스 chicken 치킨 steak 스테이크 sushi 스시 ramen 라멘 noodle 누들 noodles 누들스 rice 라이스 bakery 베이커리 bread 브레드 market 마켓 supermarket 슈퍼마켓 mart 마트 minimart 미니마트 store 스토어 shop 숍 mall 몰 plaza 플라자 square 스퀘어 center 센터 centre 센터 central 센트럴 street 스트리트 st 세인트 st. 세인트 saint 세인트 road 로드 rd 로드 avenue 애비뉴 ave 애비뉴 lane 레인 drive 드라이브 park 파크 parking 파킹 garden 가든 gardens 가든스 green 그린 greenhouse 그린하우스 museum 뮤지엄 gallery 갤러리 art 아트 arts 아츠 library 라이브러리 university 유니버시티 college 칼리지 school 스쿨 church 처치 temple 템플 mosque 모스크 palace 팰리스 castle 캐슬 tower 타워 bridge 브리지 gate 게이트 station 스테이션 airport 에어포트 terminal 터미널 port 포트 harbour 하버 harbor 하버 beach 비치 island 아일랜드 bay 베이 lake 레이크 river 리버 view 뷰 viewpoint 뷰포인트 hill 힐 hills 힐스 mountain 마운틴 valley 밸리 forest 포레스트 sea 시 ocean 오션 sun 선 sunset 선셋 moon 문 star 스타 sky 스카이 garage 개라지 car 카 bus 버스 public 퍼블릭 toilet 토일렛 toilets 토일렛 restroom 레스트룸 city 시티 town 타운 village 빌리지 national 내셔널 international 인터내셔널 grand 그랜드 royal 로열 king 킹 queen 퀸 prince 프린스 golden 골든 gold 골드 silver 실버 red 레드 blue 블루 black 블랙 white 화이트 big 빅 little 리틀 new 뉴 old 올드 the 더 of 오브 and 앤드 & 앤 at 앳 in 인 on 온 by 바이 for 포 to 투 a 어 an 언 no 노 my 마이 jr 주니어 world 월드 super 슈퍼 express 익스프레스 fast 패스트 fresh 프레시 family 패밀리 computer 컴퓨터 communication 커뮤니케이션 service 서비스 sport 스포츠 sports 스포츠 club 클럽 pool 풀 spa 스파 massage 마사지 laundry 론드리 wash 워시 bank 뱅크 hospital 호스피털 clinic 클리닉 pharmacy 파머시 police 폴리스 office 오피스 tourist 투어리스트 information 인포메이션 memorial 메모리얼 monument 모뉴먼트 zoo 주 aquarium 아쿠아리움 theatre 시어터 theater 시어터 cinema 시네마 music 뮤직 seafood 시푸드 thai 타이 indian 인디언 chinese 차이니즈 japanese 재패니즈 korean 코리안 italian 이탈리안 french 프렌치 vietnamese 베트나미즈 mexican 멕시칸 turkish 터키시 halal 할랄 vegan 비건 vegetarian 베지테리언 garden. 가든 north 노스 south 사우스 east 이스트 west 웨스트 upper 어퍼 lower 로어 great 그레이트 angel 에인절 eat 잇 good 굿 best 베스트 happy 해피 love 러브 life 라이프 time 타임 day 데이 night 나이트 one 원 two 투 three 스리 corner 코너 cottage 코티지 cabin 캐빈 camp 캠프 camping 캠핑 campground 캠프그라운드 area 에어리어 zone 존 point 포인트 rest 레스트 water 워터 fire 파이어 stone 스톤 rock 록 wood 우드 oak 오크 rose 로즈 flower 플라워 dragon 드래건 tiger 타이거 lion 라이언 elephant 엘리펀트 mcdonald’s 맥도날드 mcdonald\'s 맥도날드 mcdonalds 맥도날드 starbucks 스타벅스 subway 서브웨이 kfc KFC 7-eleven 세븐일레븐 eleven 일레븐 familymart 패밀리마트 lawson 로손 ministop 미니스톱 costa 코스타 domino\'s 도미노 domino’s 도미노 domino 도미노 hilton 힐튼 marriott 메리어트 hyatt 하얏트 sheraton 쉐라톤 ibis 이비스 novotel 노보텔 mercure 머큐어 intercontinental 인터컨티넨탈 carrefour 까르푸 lidl 리들 aldi 알디 tesco 테스코 costco 코스트코 walmart 월마트 ikea 이케아 tim 팀 hortons 호턴스 dunkin 던킨 dunkin\' 던킨 nando\'s 난도스 pret 프레 manger 망제 burgerking 버거킹 taco 타코 bell 벨 wendy\'s 웬디스 paris 파리 london 런던 rome 로마 united 유나이티드 states 스테이츠 building 빌딩 courtyard 코트야드 las 라스 vegas 베이거스 abu 아부 dhabi 다비 jumeirah 주메이라 burj 부르즈 khalifa 칼리파 al 알 wat 왓 chiang 치앙 mai 마이 phuket 푸껫 pattaya 파타야 budapest 부다페스트 göteborg 예테보리 praha 프라하 wien 빈 berlin 베를린 madrid 마드리드 barcelona 바르셀로나 istanbul 이스탄불 singapore 싱가포르 trade 트레이드 heritage 헤리티지 business 비즈니스 boutique 부티크 breakfast 브렉퍼스트 country 컨트리 perfect 퍼펙트 mansion 맨션 hyper 하이퍼 hypermarket 하이퍼마켓 price 프라이스 fair 페어 fine 파인 ice 아이스 cream 크림 juice 주스 wine 와인 beer 비어 yoga 요가 twin 트윈 side 사이드 new-york 뉴욕 york 요크 tokyo 도쿄 osaka 오사카 kyoto 교토 bangkok 방콕 hanoi 하노이 dubai 두바이 doha 도하 tashkent 타슈켄트 samarkand 사마르칸트 moscow 모스크바 riyadh 리야드 jeddah 제다 mecca 메카 medina 메디나 louvre 루브르 eiffel 에펠 versailles 베르사유 musée 뮈제 de 드 du 뒤 la 라 le 르 les 레 des 데').split(' ').forEach(function (x, i, a) { if (i % 2 === 0) WORDS[x] = a[i + 1]; });
  var OWN = { fr: 'hôtel 오텔 hotel 오텔 musée 뮈제 et 에 est 에 rue 뤼 place 플라스 parc 파르크 jardin 자르댕 gare 가르 église 에글리즈 château 샤토 pont 퐁 marché 마르셰 boulangerie 불랑주리 pâtisserie 파티스리 brasserie 브라스리 mer 메르 fer 페르 tour 투르 saint 생 sainte 생트 grand 그랑 petit 프티 petite 프티트 au 오 aux 오 chez 셰 restaurant 레스토랑 monoprix 모노프리 franprix 프랑프리 parking 파르킹 palais 팔레 notre-dame 노트르담 port 포르 a 아 sur 쉬르 en 앙 un 앵 une 윈 d\' 드 l\' 르 bar 바르', es: 'de 데 la 라 el 엘 los 로스 las 라스 y 이 del 델 a 아 san 산 santa 산타 hotel 오텔 plaza 플라사 museo 무세오 restaurante 레스타우란테 bar 바르 le 레 des 데스 en 엔 playa 플라야 no 노', it: 'de 데 di 디 la 라 il 일 le 레 del 델 della 델라 e 에 a 아 san 산 santa 산타 al 알 hotel 호텔 museo 무세오 in 인 bar 바르 piazza 피아차 parco 파르코 stazione 스타치오네 duomo 두오모 pizza 피차 des 데스', de: 'de 데 am 암 an 안 im 임 zum 춤 zur 추어 der 데어 die 디 das 다스 und 운트 in 인 park 파르크 museum 무제움 haus 하우스 bahnhof 반호프 straße 슈트라세 platz 플라츠 garten 가르텐 markt 마르크트 kirche 키르헤 schloss 슐로스 hotel 호텔 bar 바르 la 라 des 데스 le 레 les 레스 a 아 the 더', pt: 'de 드 da 다 do 두 dos 두스 das 다스 e 이 o 우 a 아 são 상 santa 산타 la 라 le 레 hotel 오텔 museu 무제우 praia 프라이아 restaurante 헤스타우란트', id: 'de 데 di 디 dan 단 la 라 taman 타만 jalan 잘란 masjid 마스짓 warung 와룽 pasar 파사르 pantai 판타이 toko 토코 rumah 루마 makan 마칸 kedai 크다이 restoran 레스토란', tr: 've 베 cami 자미 camii 자미 müze 뮈제 müzesi 뮈제시 otel 오텔 park 파르크 lokanta 로칸타 çarşı 차르시 de 데 la 라', uz: 'park 파르크 toshkent 타슈켄트 o\'zbekiston 우즈베키스탄 samarqand 사마르칸트 buxoro 부하라 xiva 히바 registon 레기스탄 choyxona 초이호나 bozor 보조르 bozori 보조리 masjid 마스지드 madrasa 마드라사 mehmonxona 메흐몬호나 restoran 레스토란 va 바 ko\'cha 코차', vi: 'phở 퍼 nhà 냐 hàng 항 quán 꽌 khách 카익 sạn 산 cơm 껌 bún 분 bánh 바인 mì 미 chợ 쩌 công 꽁 viên 비엔 bảo 바오 tàng 땅 đường 드엉 hồ 호 chùa 쭈어 nguyễn 응우옌 việt 비엣 nam 남 sài 사이 gòn 곤 cà 까 phê 페' };
  Object.keys(OWN).forEach(function (k) { var a = OWN[k].split(' '), o = {}; for (var i = 0; i < a.length; i += 2) o[a[i]] = a[i + 1]; OWN[k] = o; });
  var LANG = { ES: 'es', MX: 'es', PE: 'es', IT: 'it', FR: 'fr', BE: 'fr', LU: 'fr', DE: 'de', AT: 'de', CH: 'de', PT: 'pt', VN: 'vi', ID: 'id', MY: 'id', BN: 'id', TH: 'th', LA: 'th', KH: 'th', TR: 'tr', UZ: 'uz', KZ: 'uz', KG: 'uz', PL: 'pl', CZ: 'cz', SK: 'cz', HR: 'hr', SI: 'hr', ME: 'hr', LT: 'hr', LV: 'hr', HU: 'hu', RO: 'ro', NL: 'nl', SE: 'sv', NO: 'sv', DK: 'sv', IS: 'sv', FI: 'fi', EE: 'fi', JP: 'ja', US: 'en', GB: 'en', CA: 'en', AU: 'en', NZ: 'en', IE: 'en', SG: 'en', PH: 'en', GU: 'en', MP: 'en', HK: 'en', MT: 'en' };

  // ── 일본어 ──
  var KANA = { }; ('あa いi うu えe おo かka きki くku けke こko さsa しshi すsu せse そso たta ちchi つtsu てte とto なna にni ぬnu ねne のno はha ひhi ふfu へhe ほho まma みmi むmu めme もmo やya ゆyu よyo らra りri るru れre ろro わwa をo んn がga ぎgi ぐgu げge ごgo ざza じji ずzu ぜze ぞzo だda ぢji づzu でde どdo ばba びbi ぶbu べbe ぼbo ぱpa ぴpi ぷpu ぺpe ぽpo ゔvu').split(' ').forEach(function (x) { KANA[x[0]] = x.slice(1); });
  var SMALL = { 'ゃ': 'ya', 'ゅ': 'yu', 'ょ': 'yo', 'ぁ': 'a', 'ぃ': 'i', 'ぅ': 'u', 'ぇ': 'e', 'ぉ': 'o' };
  function kana(s) { // 가나 → 로마자
    var o = ''; s = s.replace(/[ァ-ヴ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x60); });
    for (var i = 0; i < s.length; i++) {
      var c = s[i], r = KANA[c];
      if (c === 'っ') { o += 'Q'; continue; } if (c === 'ー') continue;
      if (SMALL[c]) { var y = SMALL[c]; if (y[0] === 'y') o = /(sh|ch|j)i$/.test(o) ? o.replace(/i$/, y[1]) : o.replace(/i$/, y); else o = /(fu|vu)$/.test(o) ? o.slice(0, -1) + y : /u$/.test(o) && y !== 'u' ? o.replace(/u$/, 'w' + y) : o.replace(/[aiueo]$/, '') + y; continue; }
      o += r || c;
    }
    return o;
  }
  var JC = { '': 'ㅇ', k: 'ㅋ', g: 'ㄱ', s: 'ㅅ', sh: 'ㅅ', z: 'ㅈ', j: 'ㅈ', t: 'ㅌ', d: 'ㄷ', ch: 'ㅊ', ts: 'ㅆ', n: 'ㄴ', h: 'ㅎ', f: 'ㅎ', b: 'ㅂ', p: 'ㅍ', m: 'ㅁ', r: 'ㄹ', v: 'ㅂ', w: 'ㅇ', y: 'ㅇ', l: 'ㄹ' }, JHEAD = { k: 'ㄱ', t: 'ㄷ', ch: 'ㅈ' };
  /** 일본어 로마자 → 한글(외래어 표기법: 첫소리 か 가, 가운데 카, つ 쓰, 긴소리는 적지 않음) */
  function jaRoma(s, katakana) {
    s = s.toLowerCase().replace(/[āâ]/g, 'a').replace(/[ōô]/g, 'o').replace(/[ūû]/g, 'u').replace(/ī/g, 'i').replace(/ē/g, 'e').replace(/q/g, 'Q'); var o = '', first = true, m, re = /(Q|kk|ss(?=h?)|tt|pp|tch)?(sh|ch|ts|[kgsztdnhfbpmrvwyjl])?(y|w)?([aiueo])|n(?![aiueoy])['’-]?|m(?=[bp])|[^a-zQ]+|./g;
    if (!katakana) s = s.replace(/ou/g, 'o').replace(/oo/g, 'o').replace(/uu/g, 'u');
    while ((m = re.exec(s))) {
      if (/^n/.test(m[0]) && !m[4] || m[0] === 'm') { if (o && /[가-힣]$/.test(o)) o = o.slice(0, -1) + add(o.slice(-1), 'ㄴ'); else o += '은'; first = false; continue; }
      if (!m[4]) { if (m[0] !== 'Q') { o += m[0]; first = true; } continue; }
      var c = m[2] || (m[1] && m[1] !== 'Q' ? (m[1] === 'tch' ? 'ch' : m[1][0]) : ''), g = m[3] || '', v = m[4];
      if (m[1] && o && /[가-힣]$/.test(o)) o = o.slice(0, -1) + add(o.slice(-1), 'ㅅ');
      if (c === 'y' || c === 'w') { g = c; c = ''; }
      var j = g === 'y' ? YV[v] : g === 'w' ? WV[v] : V[v]; if (c === 'sh') j = { a: 'ㅑ', u: 'ㅠ', o: 'ㅛ', e: 'ㅖ', i: 'ㅣ' }[v]; if (c === 'f' && v !== 'u') { j = V[v]; }
      if (/^(s|z|ts)$/.test(c) && v === 'u') j = 'ㅡ'; if (c === 'j' || c === 'ch') j = V[v];
      var k = c === 'f' && v !== 'u' ? 'ㅍ' : first && !katakana && JHEAD[c] && !m[1] ? JHEAD[c] : JC[c]; o += syl(k, j); first = false;
    }
    return o;
  }
  function add(ch, j) { var n = ch.charCodeAt(0) - 0xAC00; return n >= 0 && n % 28 === 0 ? String.fromCharCode(ch.charCodeAt(0) + JONG.indexOf(j)) : ch; }
  // 낱말=읽기(소리)|뜻
  var JA = dict('駐車禁止=주샤 긴시|주차 금지 立入禁止=다치이리 긴시|들어가지 마세요 通行止め=쓰코도메|통행 금지 撮影禁止=사쓰에이 긴시|사진 촬영 금지 遊泳禁止=유에이 긴시|수영 금지 火気厳禁=가키 겐킨|불 사용 금지 禁煙=긴엔|금연 禁止=긴시|금지 危険=기켄|위험 注意=주이|주의 非常口=히조구치|비상구 入口=이리구치|입구 出口=데구치|출구 営業中=에이교추|영업 중 準備中=준비추|준비 중(아직 안 열었어요) 営業時間=에이교 지칸|영업 시간 定休日=데이큐비|쉬는 날 休業=규교|휴업 閉店=헤이텐|영업 끝 工事中=고지추|공사 중 故障中=고쇼추|고장 満車=만샤|자리 없음(만차) 空車=구샤|자리 있음 押す=오스|미세요 引く=히쿠|당기세요 セブン-イレブン=세븐일레븐 セブンイレブン=세븐일레븐 ファミリーマート=패밀리마트 ミニストップ=미니스톱 スターバックス=스타벅스 マクドナルド=맥도날드 モスバーガー=모스버거 ケンタッキー=켄터키 バーガーキング=버거킹 ドトール=도토루 デニーズ=데니즈 ガスト=가스토 サイゼリヤ=사이제리야 ドン・キホーテ=돈키호테 ダイソー=다이소 ユニクロ=유니클로 レストラン=레스토랑 カフェ=카페 ホテル=호텔 ホステル=호스텔 ゲストハウス=게스트하우스 コーヒー=커피 カレー=카레 パーキング=파킹|주차장 タクシー=택시 トイレ=토이레|화장실 センター=센터 ビジネス=비즈니스 ゲーム=게임 フェア=페어 カラオケ=가라오케 ジム=짐 サロン=살롱 プール=풀 ランド=랜드 ワールド=월드 インターナショナル=인터내셔널 グランド=그랜드 ロイヤル=로열 ニュー=뉴 リゾート=리조트 ヴィラ=빌라 サービス=서비스 エリア=에리어 コイン=코인 タイムズ=타임스 ローソン=로손 マックスバリュ=맥스밸류 イオン=이온 トヨタ=도요타 レンタカー=렌터카 タワー=타워 ガーデン=가든 パーク=파크 ハウス=하우스 ビル=비루|빌딩 スーパー=슈퍼 ストア=스토어 ショップ=숍 マーケット=마켓 マート=마트 バス=버스 ターミナル=터미널 イン=인 コンビニ=콘비니|편의점 ドラッグ=드러그 クリニック=클리닉 スポーツ=스포츠 キッチン=키친 ダイニング=다이닝 グリル=그릴 ピザ=피자 パスタ=파스타 ステーキ=스테이크 ハンバーグ=햄버그 ハンバーガー=햄버거 アイス=아이스 ケーキ=케이크 ベーカリー=베이커리 ビール=비루|맥주 ワイン=와인 プラザ=플라자 モール=몰 ビーチ=비치 ミュージアム=뮤지엄 ギャラリー=갤러리 シティ=시티 キャンプ=캠프 うどん=우동 そば=소바 ラーメン=라멘 らーめん=라멘 たこ焼き=다코야키 とんかつ=돈카쓰 おにぎり=오니기리|주먹밥 東京=도쿄 大阪=오사카 京都=교토 福岡=후쿠오카 博多=하카타 天神=덴진 札幌=삿포로 小樽=오타루 函館=하코다테 名古屋=나고야 横浜=요코하마 神戸=고베 奈良=나라 広島=히로시마 沖縄=오키나와 那覇=나하 北海道=홋카이도 九州=규슈 熊本=구마모토 長崎=나가사키 鹿児島=가고시마 別府=벳푸 由布院=유후인 湯布院=유후인 大分=오이타 宮崎=미야자키 北九州=기타큐슈 小倉=고쿠라 下関=시모노세키 仙台=센다이 金沢=가나자와 新宿=신주쿠 渋谷=시부야 上野=우에노 浅草=아사쿠사 銀座=긴자 池袋=이케부쿠로 秋葉原=아키하바라 品川=시나가와 新橋=신바시 原宿=하라주쿠 六本木=롯폰기 難波=난바 心斎橋=신사이바시 道頓堀=도톤보리 梅田=우메다 日本橋=니혼바시 天王寺=덴노지 祇園=기온 清水=기요미즈 嵐山=아라시야마 伏見=후시미 稲荷=이나리 太宰府=다자이후 中洲=나카스 大濠=오호리 箱根=하코네 日光=닛코 鎌倉=가마쿠라 成田=나리타 羽田=하네다 関西=간사이 関東=간토 富士山=후지산|후지산 富士=후지 国際通り=고쿠사이도리|국제거리 日本=니혼 中央=주오|중앙 本町=혼마치 駅前=에키마에|역 앞 駅南=에키미나미|역 남쪽 駅東=에키히가시|역 동쪽 駅北=에키키타|역 북쪽 駅西=에키니시|역 서쪽 駅=에키|역 空港=구코|공항 公園=고엔|공원 神社=진자|신사 神宮=진구|신궁 大社=다이샤|대사(신사) 天満宮=덴만구|덴만구(신사) 寺=지|절 城=조|성 博物館=하쿠부쓰칸|박물관 美術館=비주쓰칸|미술관 図書館=도쇼칸|도서관 記念館=기넨칸|기념관 水族館=스이조쿠칸|수족관 動物園=도부쓰엔|동물원 植物園=쇼쿠부쓰엔|식물원 庭園=데이엔|정원 展望台=덴보다이|전망대 駐車場=주샤조|주차장 駐輪場=주린조|자전거 주차장 公衆トイレ=고슈토이레|공중화장실 便所=벤조|화장실 病院=뵤인|병원 大学=다이가쿠|대학 学校=갓코|학교 市役所=시야쿠쇼|시청 区役所=구야쿠쇼|구청 警察署=게이사쓰쇼|경찰서 郵便局=유빈쿄쿠|우체국 銀行=긴코|은행 温泉=온센|온천 旅館=료칸|여관 民宿=민슈쿠|민박 食堂=쇼쿠도|식당 居酒屋=이자카야|술집 酒場=사카바|술집 喫茶=깃사|찻집 珈琲=코히|커피 弁当=벤토|도시락 市場=이치바|시장 商店街=쇼텐가이|상점가 商店=쇼텐|상점 百貨店=햣카텐|백화점 薬局=얏쿄쿠|약국 本店=혼텐|본점 支店=시텐|지점 東口=히가시구치|동쪽 출구 西口=니시구치|서쪽 출구 南口=미나미구치|남쪽 출구 北口=기타구치|북쪽 출구 前店=마에텐|앞 지점 店=텐|점 号店=고텐|호점 丁目=초메|번가 通り=도리|거리 橋=바시|다리 川=가와|강 山=야마|산 海岸=가이간|해안 海水浴場=가이스이요쿠조|해수욕장 湖=코|호수 島=시마|섬 港=미나토|항구 館=칸|관 堂=도 屋=야 家=야|집 亭=데이 軒=켄 庵=안 焼肉=야키니쿠|고기구이 焼き鳥=야키토리|닭꼬치 焼鳥=야키토리|닭꼬치 お好み焼き=오코노미야키|일본식 부침개 焼き=야키|구이 焼=야키|구이 寿司=스시|초밥 鮨=스시|초밥 鮓=스시|초밥 蕎麦=소바|메밀국수 天ぷら=덴푸라|튀김 牛丼=규동|소고기덮밥 丼=돈|덮밥 鍋=나베|전골 肉=니쿠|고기 牛=규|소 豚=부타|돼지 鶏=도리|닭 鳥=도리|닭 魚=사카나|생선 海鮮=가이센|해산물 麺=멘|국수 酒=사케|술 茶=차|차 湯=유|목욕탕 中国=주고쿠|중국 中華=주카|중화요리 韓国=간코쿠|한국 料理=료리|요리 餃子=교자|만두 串=쿠시|꼬치 大=다이 小=쇼 新=신 南=미나미|남 北=기타|북 東=히가시|동 西=니시|서 中=나카 上=우에 下=시타 本=혼 前=마에|앞 口=구치 北極=홋쿄쿠 松屋=마쓰야 吉野家=요시노야 すき家=스키야 一蘭=이치란 一風堂=잇푸도 丸亀製麺=마루가메 세이멘 餃子の王将=교자노 오쇼 鳥貴族=도리키조쿠 無印良品=무지루시료힌|무인양품 東横=도요코 お茶=오차|차 薬師=야쿠시 不動=후도 浄土真宗=조도신슈 浄土宗=조도슈 浄土=조도 蓬莱=호라이 薩摩=사쓰마 運動公園=운도코엔|운동공원 運動場=운도조|운동장 運動=운도|운동 記念=기넨|기념 両替=료가에|환전 兵衛=베에 名物=메이부쓰|명물 居留地=교류치 保育園=호이쿠엔|어린이집 幼稚園=요치엔|유치원 消防署=쇼보쇼|소방서 歯科=시카|치과 医院=이인|의원 整骨院=세이코쓰인|접골원 美容室=비요시쓰|미용실 理容=리요|이발 写真=샤신|사진 書店=쇼텐|서점 文具=분구|문구 時計=도케이|시계 眼鏡=메가네|안경 靴=구쓰|신발 菓子=가시|과자 和菓子=와가시|일본 과자 洋菓子=요가시|양과자 農園=노엔|농원 直売所=조쿠바이조|직판장 産直=산초쿠|산지 직송 案内所=안나이조|안내소 観光案内所=간코안나이조|관광안내소 休憩所=규케이조|휴게소 避難所=히난조|대피소 多目的トイレ=다모쿠테키토이레|다목적 화장실 男子=단시|남자 女子=조시|여자 男=오토코|남자 女=온나|여자 無人=무진|무인 月極=쓰키기메|월정기 立体=릿타이|입체 平面=헤이멘|평면 第三=다이산|제3 第四=다이욘|제4 中央公園=주오코엔|중앙공원 総合=소고|종합 国際=고쿠사이|국제 県庁=겐초|현청 合同庁舎=고도초샤|합동청사 庁舎=초샤|청사 会館=가이칸|회관 公民館=고민칸|마을회관 市民会館=시민카이칸|시민회관 教会=교카이|교회 神父=신푸 大聖堂=다이세이도|대성당 大仏=다이부쓰|대불 五重塔=고주노토|오층탑 塔=토|탑 古墳=고훈|고분 史跡=시세키|유적 滝=타키|폭포 渓谷=게이코쿠|계곡 高原=고겐|고원 岬=미사키|곶 灯台=도다이|등대 桟橋=산바시|부두 道の駅=미치노에키|도로 휴게소 海の駅=우미노에키 第一=다이이치|제1 第二=다이니|제2 花=하나 月=쓰키 星=호시 龍=류 竜=류 虎=토라 一=이치 二=니 三=산 八=하치 金=킨 銀=긴 人=히토 町=마치 村=무라 市=시 区=구 県=켄 都=토 立=리쓰 静岡=시즈오카 倉敷=구라시키 高知=고치 佐賀=사가 青森=아오모리 松江=마쓰에 高松=다카마쓰 石垣=이시가키 門司=모지 四条=시조 五条=고조 六条=로쿠조 神田=간다 浪速=나니와 道後=도고 讃岐=사누키 両国=료고쿠 観音=간논 釧路=구시로 丸亀=마루가메 吉野=요시노 愛媛=에히메 琉球=류큐 宮古=미야코 尾道=오노미치 由比=유이 富良野=후라노 台湾=다이완|대만 台湾=다이완|대만 横濱=요코하마 阿波=아와 江戸=에도 昭和=쇼와 平安=헤이안 初台=하쓰다이 淀=요도 処=도코로 緑地=료쿠치|녹지 緑地広場=료쿠치 히로바|녹지 광장 広場=히로바|광장 専門店=센몬텐|전문점 専門=센몬|전문 児童遊園地=지도유엔치|어린이 놀이터 児童遊園=지도유엔|어린이 놀이터 児童公園=지도코엔|어린이공원 児童=지도|어린이 街区公園=가이쿠코엔|동네 공원 遊園地=유엔치|놀이공원 炭火=스미비|숯불 鉄板=뎃판|철판 割烹=갓포|일식집 手打=데우치|수타 和食=와쇼쿠|일식 洋食=요쇼쿠|양식 定食=데이쇼쿠|정식 味噌=미소|된장 食事処=쇼쿠지도코로|식당 回転=가이텐|회전 創作=소사쿠|창작 有料=유료|유료 無料=무료|무료 観光=간코|관광 歴史=레키시|역사 文化=분카|문화 工房=고보|공방 画廊=가로|화랑 道場=도조|도장 別院=베쓰인 別館=벳칸|별관 別邸=벳테이 元祖=간소|원조 世界=세카이|세계 太陽=다이요|태양 太郎=다로 次郎=지로 客様=갸쿠사마|손님 お客様=오캬쿠사마|손님 専用=센요|전용 倶楽部=구라부|클럽 横丁=요코초|골목 番街=반가이|번가 号街=고가이 代目=다이메|대째 食堂街=쇼쿠도가이|식당가 時間貸=지칸가시|시간제 生鮮=세이센|신선식품 水産=스이산|수산 牧場=보쿠조|목장 出張所=슛초조|출장소 株式会社=가부시키가이샤|주식회사 市民=시민|시민 芸術=게이주쓰|예술 図書室=도쇼시쓰|도서실 体育館=다이이쿠칸|체육관 交番=고반|파출소 神宮寺=진구지 屋台=야타이|포장마차 屋上=오쿠조|옥상 地下=지카|지하 海鮮丼=가이센동|해산물덮밥 担々麺=단단멘|탄탄면 旅籠=하타고|여관 旬彩=슌사이 名鉄協商=메이테쓰 교쇼 展望=덴보|전망 緑道=료쿠도|산책길 呉服町=고후쿠마치 美味=비미|맛있는 田舎=이나카|시골 国立=고쿠리쓰|국립 県立=켄리쓰|현립 市立=시리쓰|시립');
  // 한 글자 한자: 가게 이름에서 흔한 읽기 하나만 고름. 실제와 다를 수 있어 「어림」으로 표시
  var JA1 = {}; ('田다 宮미야 岡오카 和와 徳토쿠 井이 木키 京쿄 街가이 丸마루 野노 福후쿠 味아지 番반 潟가타 好요시 吉요시 院인 取토리 天텐 飯메시 宿야도 台다이 香카 浜하마 門몬 石이시 号고 地치 舗호 条조 松마쓰 寿스 幸사치 風후 旭아사히 匠다쿠미 日히 園엔 森모리 路지 菜사이 里사토 古코 子코 荘소 別베쓰 平히라 蔵쿠라 坂자카 河카와 原하라 栄사카에 願간 庭니와 白시로 光히카리 長나가 竹다케 藤후지 庁초 油아부라 丘오카 食쇼쿠 桜사쿠라 十주 四욘 久히사 海우미 総소 夢유메 鶴쓰루 水미즈 坊보 梅우메 源겐 泉이즈미 鈴스즈 崎사키 系케이 乃노 内우치 道미치 王오 柳야나기 所쇼 苑엔 楼로 紅베니 五고 黒쿠로 美미 富토미 宝타카라 谷타니 青아오 見미 民민 鮮센 楽라쿠 太타 尊손 郎로 千센 米코메 出데 生나마 部부 遊유 体타이 形카타 鉄테쓰 衆슈 根네 津쓰 江에 喜키 政마사 製세이 華카 雲쿠모 杉스기 洋요 横요코 板이타 場바 郷고 名나 房보 国쿠니 勝카쓰 笑와라 葉하 善젠 志시 営에이 雪유키 玉타마 塚쓰카 浦우라 分분 端하타 庄쇼 堀호리 彦히코 正마사 玄겐 亀카메 坪쓰보 仙센 会카이 室시쓰 椿쓰바키 万만 赤아카 袋부쿠로 閣가쿠 満만 炭스미 火히 助스케 骨호네 塩시오 車쿠루마 安야스 六로쿠 俺오레 池이케 重시게 広히로 剛고 跡아토 社샤 揚아게 鹿시카 鰻우나기 心코코로 樹키 側가와 流나가레 錦니시키 百햐쿠 殿도노 瀬세 廣히로 豆마메 橘다치바나 今이마 敷시키 滝다키 真신 舎샤 秀히데 豊유타카 座자 縁엔 夜요루 旧큐 蓮렌 旬슌 料료 尾오 神카미 馬우마 陽요 春하루 彩아야 辻쓰지 杜모리 畑하타 関세키 唐카라 黄키 男오토코 輪와 文분 明메이 元모토 七나나 開카이 膳젠 圓엔 猫네코 鴨카모 倉쿠라 緑미도리 武타케 鴻코 司쓰카사 麵멘 釜카마 雅미야비 清키요 友토모 力치카라 多타 湊미나토 禅젠 浪나미 時토키 虎토라 老로 厨추 船후네 足아시 曙아케보노 高다카 林하야시 芳요시 桃모모 咲사쿠 琴코토 照테루 鐡테쓰 鉄테쓰 九큐 初하쓰 沢사와 澤사와 伊이 勢세이 加카 賀가 久쿠 保호 阿아 佐사 々 々 音오토 空소라 夏나쓰 秋아키 冬후유 朝아사 昼히루 夕유 色이로 母하하 父치치 女온나 若와카 手테 目메 耳미미 入이리 谷타니 岩이와 岸기시 崎사키 峠도게 沼누마 滝타키 波나미 潮시오 芝시바 草쿠사 栗쿠리 柿카키 桐키리 菊키쿠 蘭란 梨나시 麦무기 糸이토 絹키누 紙카미 絵에 歌우타 笛후에 舞마이 祭마쓰리 宴우타게 宗소 永나가 長나가 近치카 遠토오 深후카 浅아사 細호소 太후토 丹탄 紫무라사키 藍아이 茜아카네 翠미도리 通도리 御고 成나리 代다이 法호 伝덴 妙묘 土쓰치 来라이 公코 萬만 品시나 稲이나 慶케이 昌쇼 浄조 戸토 泰다이 之노 間마 学가쿠 居이 円엔 丁초 烏카라스 鳴나루 治지 阪사카 須스 興코 季키 教쿄 作사쿠 仁진 洞도 事고토 行유키 仏붓쓰 笠카사 恵메구미 智토모 方카타 材자이 合아이 記키 将쇼 祥쇼 州슈 相아이 束쓰카 精세이 熊쿠마 良요시 急큐 覚카쿠 歩아유미 甘아마 念넨 株카부 貴키 奥오쿠 桂카쓰라 連렌 沖오키 極고쿠 洗아라이 信신 辛카라 魂타마시 派하 晴하레 常쓰네 吟긴 茂시게 軽카루 盛모리 直나오 知토모 養요 弥야 団단 駒코마 臨린 片카타 峰미네 珍친 汐시오 然젠 韓칸 鳳호 気키 銭센 壽스 利토시 向무카이 菓카 運운 者샤 惣소 活가쓰 物모노 組구미 甲코 那나 後고 燈아카리 産산 庫쿠라 半한 住스미 工코 扇오기 綾아야 全젠 弁벤 定사다 愛아이 専센 鯛타이 計케이 角카도 鏡카가미 築쓰키 寮료 資시 樓로 棟무네 佳카 階카이 隆타카 孝타카 誠마코토 健켄 康야스 進스스무 鶏토리 羊히쓰지 蛸타코 蟹카니 鮎아유 鯉코이 貝카이 卵타마고 餅모치 飴아메 汁시루 粉코나 鮭사케 昆콘 布후 漁료 農노 売우리 駅에키 線센 電덴 郵유 便빈 交코 署쇼 消쇼 防보 育이쿠 児지 童도 療료 医이 科카 歯하 眼간 薬야쿠 整세이 接세쓰 鍼하리 灸큐 容요 理리 髪카미 服후쿠 靴쿠쓰 鞄카반 傘카사 書쇼 具구 印인 刷사쓰 写샤 館칸').split(' ').forEach(function (x) { if (x.length > 1) JA1[x[0]] = x.slice(1); });
  // ── 중국어: 뜻을 아는 낱말(간체·번체) ──
  var ZH = dict('肯德基=KFC 麦当劳=맥도날드 麥當勞=맥도날드 星巴克=스타벅스 瑞幸咖啡=루이싱 커피 必胜客=피자헛 必勝客=피자헛 汉堡王=버거킹 漢堡王=버거킹 德克士=더커스 全家=패밀리마트 罗森=로손 7-eleven=세븐일레븐 萊爾富=하이라이프 沃尔玛=월마트 家乐福=까르푸 家樂福=까르푸 海底捞=하이디라오 海底撈=하이디라오 蜜雪冰城=미쉐빙청 摩斯漢堡=모스버거 摩斯汉堡=모스버거 韩国=한궈|한국 韓國=한궈|한국 香港=샹강|홍콩 香港=홍콩 澳門=아오먼|마카오 澳门=아오먼|마카오 便利店=볜리뎬|편의점 便利商店=볜리상뎬|편의점 超市=차오스|마트 超級市場=차오지 스창|슈퍼마켓 購物中心=거우우중신|쇼핑몰 购物中心=거우우중신|쇼핑몰 百貨=바이훠|백화점 百货=바이훠|백화점 广场=광창|광장 廣場=광창|광장 公园=궁위안|공원 公園=궁위안|공원 花园=화위안|정원 花園=화위안|정원 博物馆=보우관|박물관 博物館=보우관|박물관 美术馆=메이수관|미술관 美術館=메이수관|미술관 纪念馆=지녠관|기념관 紀念館=지녠관|기념관 图书馆=투수관|도서관 圖書館=투수관|도서관 科技馆=커지관|과학관 海底世界=하이디스제|수족관 动物园=둥우위안|동물원 動物園=둥우위안|동물원 植物园=즈우위안|식물원 植物園=즈우위안|식물원 体育馆=티위관|체육관 體育館=티위관|체육관 大酒店=다주뎬|대형 호텔 酒店=주뎬|호텔 宾馆=빈관|호텔 賓館=빈관|호텔 快捷酒店=콰이제 주뎬|비즈니스호텔 大饭店=다판뎬|호텔 饭店=판뎬|호텔·식당 飯店=판뎬|호텔·식당 旅馆=뤼관|여관 旅館=뤼관|여관 旅店=뤼뎬|여관 民宿=민쑤|민박 公寓=궁위|아파트 餐厅=찬팅|식당 餐廳=찬팅|식당 餐馆=찬관|식당 餐館=찬관|식당 酒楼=주러우|음식점 酒樓=주러우|음식점 小吃=샤오츠|분식 火锅=훠궈 火鍋=훠궈 烧烤=사오카오|구이 燒烤=사오카오|구이 烤肉=카오러우|고기구이 饺子=자오쯔|만두 餃子=자오쯔|만두 水饺=수이자오|물만두 包子=바오쯔|만두 面馆=몐관|국숫집 麵館=몐관|국숫집 拉面=라몐|국수 拉麵=라몐|국수 牛肉面=뉴러우몐|소고기국수 牛肉麵=뉴러우몐|소고기국수 海鲜=하이셴|해산물 海鮮=하이셴|해산물 家常菜=자창차이|가정식 咖啡厅=카페이팅|카페 咖啡廳=카페이팅|카페 咖啡馆=카페이관|카페 咖啡館=카페이관|카페 咖啡=카페이|커피 奶茶=나이차|밀크티 茶馆=차관|찻집 茶館=차관|찻집 面包=몐바오|빵 麵包=몐바오|빵 停车场=팅처창|주차장 停車場=팅처창|주차장 地下=디샤|지하 卫生间=웨이성젠|화장실 洗手间=시서우젠|화장실 洗手間=시서우젠|화장실 公共厕所=궁궁처쒀|공중화장실 公共廁所=궁궁처쒀|공중화장실 公厕=궁처|공중화장실 公廁=궁처|공중화장실 厕所=처쒀|화장실 廁所=처쒀|화장실 地铁站=디톄잔|지하철역 地鐵站=디톄잔|지하철역 地铁=디톄|지하철 火车站=훠처잔|기차역 火車站=훠처잔|기차역 汽车站=치처잔|버스터미널 机场=지창|공항 機場=지창|공항 站=잔|역 码头=마터우|부두 碼頭=마터우|부두 医院=이위안|병원 醫院=이위안|병원 药店=야오뎬|약국 药房=야오팡|약국 藥局=야오쥐|약국 银行=인항|은행 銀行=인항|은행 邮局=유쥐|우체국 郵局=유쥐|우체국 大学=다쉐|대학 大學=다쉐|대학 学院=쉐위안|대학 學院=쉐위안|대학 中学=중쉐|중학교 小学=샤오쉐|초등학교 学校=쉐샤오|학교 學校=쉐샤오|학교 教堂=자오탕|성당·교회 天主堂=톈주탕|성당 清真寺=칭전쓰|이슬람 사원 寺=쓰|절 宫=궁|궁 宮=궁|궁 庙=먀오|사당 廟=먀오|사당 塔=타|탑 桥=차오|다리 橋=차오|다리 海水浴场=하이수이위창|해수욕장 海水浴場=하이수이위창|해수욕장 风景区=펑징취|관광지 風景區=펑징취|관광지 旧址=주즈|옛터 舊址=주즈|옛터 故居=구쥐|옛집 大厦=다샤|빌딩 大廈=다샤|빌딩 中心=중신|센터 市场=스창|시장 市場=스창|시장 夜市=예스|야시장 商店=상뎬|상점 商场=상창|쇼핑몰 商場=상창|쇼핑몰 街道=제다오|동네 社区=서취|동네 社區=서취|동네 大街=다제|큰길 大道=다다오|큰길 步行街=부싱제|보행자 거리 高速=가오쑤|고속도로 重庆=충칭 重慶=충칭 长沙=창사 厦门=샤먼 廈門=샤먼 成都=청두 西藏=시짱|티베트 朝鲜=차오셴 人民=런민|인민 国际=궈지|국제 國際=궈지|국제 中国=중궈|중국 中國=중궈|중국 禁止停车=진즈 팅처|주차 금지 禁止停車=진즈 팅처|주차 금지 禁止入内=진즈 루네이|들어가지 마세요 禁止入內=진즈 루네이|들어가지 마세요 禁止通行=진즈 퉁싱|통행 금지 禁止吸烟=진즈 시옌|금연 禁止吸煙=진즈 시옌|금연 禁止拍照=진즈 파이자오|사진 촬영 금지 禁止游泳=진즈 유융|수영 금지 禁止=진즈|금지 请勿靠近=칭우 카오진|가까이 가지 마세요 请勿触摸=칭우 추모|만지지 마세요 请勿入内=칭우 루네이|들어가지 마세요 请勿吸烟=칭우 시옌|금연 请勿拍照=칭우 파이자오|사진 찍지 마세요 请勿停车=칭우 팅처|주차하지 마세요 小心地滑=샤오신 디화|바닥이 미끄러워요 请勿=칭우|하지 마세요: 請勿=칭우|하지 마세요: 危险=웨이셴|위험 危險=웨이셴|위험 小心=샤오신|조심 注意=주이|주의 紧急出口=진지 추커우|비상구 緊急出口=진지 추커우|비상구 安全出口=안취안 추커우|비상구 暂停营业=잔팅 잉예|영업 잠시 중단 暫停營業=잔팅 잉예|영업 잠시 중단 营业中=잉예중|영업 중 營業中=잉예중|영업 중 营业时间=잉예 스젠|영업 시간 營業時間=잉예 스젠|영업 시간 正在维修=정짜이 웨이슈|수리 중 维修=웨이슈|수리 施工=스궁|공사 免费=몐페이|무료 免費=몐페이|무료 收费=서우페이|유료 收費=서우페이|유료 男=난|남자 女=뉘|여자 无障碍=우장아이|장애인용 無障礙=우장아이|장애인용 推=투이|미세요 拉=라|당기세요 请=칭|해 주세요: 青年旅舍=칭녠 뤼서|유스호스텔 栈桥=잔차오|잔교 棧橋=잔차오|잔교 啤酒=피주|맥주 觀光=관광|관광 观光=관광|관광 美食=메이스|음식 小吃店=샤오츠뎬|분식집 汉堡=한바오|햄버거 漢堡=한바오|햄버거 便當=볜당|도시락 早餐=짜오찬|아침 식사 客栈=커잔|여관 客棧=커잔|여관 食堂=스탕|식당 餐館=찬관|식당 菜館=차이관|식당 菜馆=차이관|식당 車站=처잔|역 车站=처잔|역 廁所=처쒀|화장실 文化=원화|문화 旅游=뤼유|관광 旅遊=뤼유|관광 入口=루커우|입구 出口=추커우|출구 地下停车场=디샤 팅처창|지하 주차장 音乐=인웨|음악 音樂=인웨|음악 快乐=콰이러 店=뎬|점');
  function dict(t) { var o = {}; t.split(/ (?=[^ =]+=)/).forEach(function (x) { var i = x.indexOf('='), b = x.slice(i + 1).split('|'); o[x.slice(0, i)] = { s: b[0], m: b[1] || '' }; }); o.max = Object.keys(o).reduce(function (m, k) { return Math.max(m, k.length); }, 0); return o; }
  var han = null, HAN1 = /[㐀-鿿]/;
  function hanzi(c) { if (!han) { han = {}; ((root.FSSoundData || {}).han || '').split(';').forEach(function (x) { var k = /^[가-힣]+/.exec(x); if (k) Array.from(x.slice(k[0].length)).forEach(function (h) { han[h] = k[0]; }); }); } return han[c] || ''; }
  /** 한자가 든 글 → { s: 소리, m: 뜻을 아는 낱말은 뜻으로, bad: 못 읽은 글자 수 } */
  function cjk(t, D, one) {
    if (D === JA && !D.more) { D.more = 1; ((root.FSSoundData || {}).ja || '').split(' ').forEach(function (x) { var i = x.indexOf('='), k = x.slice(0, i); if (i > 0 && !D[k]) { D[k] = { s: jaRoma(x.slice(i + 1)), m: '' }; D.max = Math.max(D.max, k.length); } }); }
    var s = '', m = '', bad = 0, guess = 0, i = 0;
    while (i < t.length) {
      var hit = null, n = Math.min(D.max, t.length - i);
      for (; n > 0 && !hit; n--) { var w = t.substr(i, n).toLowerCase(); if (D[w] && D[w].s && !(n === 1 && D === ZH && (i < 2 || HAN1.test(t[i + 1] || '')))) hit = [D[w], n]; }
      if (hit && D === JA && hit[1] === 1 && HAN1.test(t[i + 1] || '')) { s += hit[0].s; m += hit[0].s; i++; continue; } // 이름 가운데의 한 글자는 뜻이 아니라 소리로
      if (hit) { s += ' ' + hit[0].s + ' '; m += ' ' + (hit[0].m || hit[0].s) + ' '; i += hit[1]; continue; }
      var c = t[i], k = one(t, i); if (k.bad) bad++; if (k.guess) guess++; s += k.s; m += k.s; i += k.n || 1;
    }
    return { s: tidy(s), m: tidy(m), bad: bad, guess: guess };
  }
  function tidy(s) { return s.replace(/[（(]\s*/g, ' (').replace(/\s*[）)]/g, ') ').replace(/[·・•]/g, '·').replace(/\s+/g, ' ').replace(/\s+([)·,.!?])/g, '$1').replace(/([·(])\s+/g, '$1').trim(); }
  function run(t, i, re) { re.lastIndex = i; var m = re.exec(t); return m ? m[0] : ''; }
  var LAT = /[A-Za-zÀ-ɏḀ-ỿʻʼ'’&\u0300-\u036f][A-Za-zÀ-ɏḀ-ỿʻʼ'’\u0300-\u036f.]*/y;
  function zhOne(t, i) { var k = hanzi(t[i]), l; if (k) return { s: k }; if ((l = run(t, i, LAT))) return { s: ' ' + words(l, 'en') + ' ', n: l.length }; if ((l = run(t, i, /[ぁ-ヶー]+/y))) return { s: jaRoma(kana(l)), n: l.length }; return { s: t[i], bad: /[㐀-鿿]/.test(t[i]) }; }
  function jaOne(t, i) { var l = run(t, i, /[ァ-ヶー]+/y); if (l) return { s: jaRoma(kana(l), true), n: l.length }; if ((l = run(t, i, /[ぁ-んー]+/y))) return { s: jaRoma(kana(l)), n: l.length }; if ((l = run(t, i, LAT))) return { s: ' ' + words(l, 'ja') + ' ', n: l.length }; if (JA1[t[i]]) return { s: JA1[t[i]], guess: true }; return { s: t[i] === 'の' ? '노' : t[i], bad: /[㐀-鿿々]/.test(t[i]) }; }

  // ── 다른 글자 ──
  function table(t) { var o = {}; t.split(' ').forEach(function (x) { o[x[0]] = x.slice(1); }); return o; }
  var CYR = table('аa бb вv гg дd еye ёyo жJ зz иi йy кk лl мm нn оo пp рr сs тt уu фf хh цc чC шS щS ъ ыi ь эe юyu яya іi їyi єye ґg ўo қk ғg ҳh әA өO ұu үu ңN һh ҷJ ӣi ӯu'), GRK = table('αa βv γg δd εe ζz ηi θs ιi κk λl μm νn ξks οo πp ρr σs ςs τt υi φf χh ψps ωo άa έe ήi ίi όo ύi ώo ϊi ϋi ΐi ΰi'), GEO = table('აa ბb გg დd ეe ვv ზz თt იi კk ლl მm ნn ოo პp ჟJ რr სs ტt უu ფp ქk ღg ყk შS ჩC ცc ძz წc ჭC ხh ჯJ ჰh'), ARM = table('աa բb գg դd եye զz էe ըE թt ժJ իi լl խh ծc կk հh ձz ղg ճC մm յy նn շS ոo չC պp ջJ ռr սs վv տt րr ցc ւv փp քk օo ֆf');
  function cyr(w, cc) {
    w = w.toLowerCase(); var o = '', P = { 'е': 1, 'ё': 1, 'ю': 1, 'я': 1, 'и': 1, 'ь': 1 };
    for (var i = 0; i < w.length; i++) {
      var c = w[i], r = CYR[c]; if (r === undefined) { o += c; continue; }
      if (c === 'е' && i && !/[аеёиоуыэюяьъәөүұ]/.test(w[i - 1])) r = 'e'; if (c === 'г' && /^(ого|его)$/.test(w.slice(-3)) && i === w.length - 2 && cc !== 'MN') r = 'v';
      if (cc === 'MN') r = { 'е': 'ye', 'ө': 'o', 'ү': 'u', 'ы': 'i', 'ж': 'J', 'з': 'z', 'в': 'v', 'х': 'h', 'э': 'e' }[c] || r; if (cc === 'BG' && c === 'щ') r = 'St'; if (cc === 'BG' && c === 'ъ') r = 'E'; if (cc === 'BG' && c === 'е') r = 'e';
      if ((c === 'ы' || c === 'и') && o.slice(-1) === 'i') continue; if (c === 'й' && (w[i + 1] === undefined || /[иы]/.test(w[i - 1]))) r = /[иы]/.test(w[i - 1]) ? '' : 'i';
      if (c === 'в' && (i === w.length - 1 || /[кпстфхцчшщ]/.test(w[i + 1])) && i) r = 'f'; if (i === w.length - 1 && i) r = { 'д': 't', 'б': 'p', 'г': 'k', 'з': 's', 'ж': 'S' }[c] && cc !== 'MN' ? { 'д': 't', 'б': 'p', 'г': 'k', 'з': 's', 'ж': 'S' }[c] : r;
      if (cc === 'MN' && c === w[i - 1]) continue; if (c === w[i - 1] && /[бвгджзклмнпрстф]/.test(c)) continue; o += r;
    }
    return compose(o, 1);
  }
  var RU = { 'кафе': '카페', 'ресторан': '레스토란', 'отель': '오텔', 'гостиница': '고스티니차', 'парк': '파르크', 'музей': '무제이', 'магазин': '마가진', 'супермаркет': '수페르마르케트', 'вокзал': '보크잘', 'улица': '울리차', 'площадь': '플로샤디', 'столовая': '스톨로바야', 'чайхана': '차이하나', 'базар': '바자르', 'аптека': '아프테카', 'москва': '모스크바', 'улаанбаатар': '울란바토르', 'сүхбаатарын': '수흐바타르', 'талбай': '탈바이', 'санкт-петербург': '상트페테르부르크', 'бишкек': '비슈케크', 'алматы': '알마티', 'ташкент': '타슈켄트', 'самарканд': '사마르칸트', 'хостел': '호스텔', 'и': '이', 'в': '브', 'на': '나' };
  var RUM = { 'кафе': '카페', 'ресторан': '식당', 'отель': '호텔', 'гостиница': '호텔', 'парк': '공원', 'музей': '박물관', 'магазин': '가게', 'супермаркет': '마트', 'вокзал': '기차역', 'улица': '거리', 'площадь': '광장', 'столовая': '구내식당', 'чайхана': '찻집', 'базар': '시장', 'аптека': '약국', 'туалет': '화장실', 'рынок': '시장', 'парковка': '주차장', 'банк': '은행', 'театр': '극장', 'зах': '시장', 'талбай': '광장', 'зочид': '손님', 'буудал': '숙소' };
  function grk(w) { w = w.toLowerCase().replace(/ου|ού/g, 'U').replace(/αι|αί/g, 'ε').replace(/ει|εί|οι|οί|υι/g, 'ι').replace(/^μπ/, 'B').replace(/μπ/g, 'μB').replace(/^ντ/, 'D').replace(/ντ/g, 'νD').replace(/γκ|γγ/g, 'νG').replace(/αυ|αύ/g, 'αβ').replace(/ευ|εύ/g, 'εβ').replace(/γ(?=[ιίηήεέυύ])/g, 'Y').replace(/([βγδζκλμνπρστφχ])\1/g, '$1'); return compose(Array.from(w).map(function (c) { return { U: 'u', B: 'b', D: 'd', G: 'g', Y: 'y' }[c] || (GRK[c] === undefined ? c : GRK[c]); }).join(''), 0); }
  var AR = table('اa أa إi آa بb تt ثs جJ حh خh دd ذd رr زz سs شS صs ضd طt ظz عa غg فf قk كk لl مm نn هh وw يy ىa ةa ئi ؤu ء پp چC ڤv گg یy کk'), ARW = { 'مطعم': ['마트암', '식당'], 'فندق': ['푼두크', '호텔'], 'مسجد': ['마스지드', '이슬람 사원'], 'صيدلية': ['사이달리야', '약국'], 'شارع': ['샤리아', '거리'], 'مقهى': ['마크하', '카페'], 'كافيه': ['카페', '카페'], 'سوق': ['수크', '시장'], 'مول': ['몰', '쇼핑몰'], 'حديقة': ['하디카', '공원'], 'متحف': ['마트하프', '박물관'], 'مستشفى': ['무스타슈파', '병원'], 'محطة': ['마하타', '역'], 'موقف': ['마우키프', '주차장'], 'مواقف': ['마와키프', '주차장'], 'مطار': ['마타르', '공항'], 'مخبز': ['마크바즈', '빵집'], 'دبي': ['두바이', ''], 'الرياض': ['리야드', ''], 'جدة': ['제다', ''], 'مكة': ['메카', ''], 'القاهرة': ['카이로', ''], 'الدوحة': ['도하', ''], 'السعودية': ['사우디아라비아', ''], 'الملك': ['알말리크', '왕'], 'المملكة': ['알맘라카', '왕국'], 'محمد': ['무함마드', ''], 'عبد': ['압드', ''], 'بن': ['빈', ''], 'الله': ['알라', ''], 'مركز': ['마르카즈', '센터'], 'دورة': ['다우라', ''], 'مياه': ['미야', '물'], 'برج': ['부르즈', '타워'], 'شاطئ': ['샤티', '해변'], 'حرام': ['하람', ''], 'نبوي': ['나바위', ''], 'بيت': ['바이트', '집'], 'مدينة': ['마디나', '도시'], 'جامعة': ['자미아', '대학'], 'مكتبة': ['마크타바', '서점'], 'قهوة': ['카흐와', '커피'], 'بوابة': ['바우와바', '문'], 'جسر': ['지스르', '다리'], 'قصر': ['카스르', '궁'] };
  function ara(w) { // 짧은 모음을 적지 않는 글자라 어림으로 채움
    w = w.replace(/[\u064b-\u0652ـ]/g, ''); var al = /^ال.../.test(w), o = ''; if (al) w = w.slice(2); w = Array.from(w);
    w.forEach(function (c, i) { var r = AR[c]; if (r === undefined) { o += c; return; } var n = w[i + 1], pv = /[aeiou]$/.test(o); if (c === 'و') r = pv || i === 0 ? 'w' : 'u'; if (c === 'ي' || c === 'ی') r = pv || i === 0 ? 'y' : 'i'; if (c === 'ا' && pv) r = ''; o += r; if (r && !/[aeiou]$/.test(r) && n && !/[اأإآويىةیع]/.test(n) && (i === 0 || pv === false)) o += 'a'; });
    return (al ? '알' : '') + compose(o, 1);
  }
  var ENG = /^(the|of|and|by|house|home|street|road|coffee|kitchen|food|foods|restaurant|shop|store|mall|center|centre|park|garden|beach|view|guest|inn|lodge|resort|apartments?|suites?|massage|laundry|market|supermarket|hypermarket|bakery|museum|church|bridge|city|station|parking|tower|hill|hills|island|river|lake|pool|villas?|club|burger|chicken|noodles?|grill|world|big|little|new|old|green|blue|red|black|white|golden|breakfast)$/;
  function words(t, lang) {
    var eng = lang !== 'en' && lang !== 'ja' && t.toLowerCase().split(/[^a-z]+/).some(function (w) { return ENG.test(w); }); // 다른 나라의 영어 간판
    return t.replace(/\b(7|seven)[-\s]?eleven\b/gi, '세븐일레븐').replace(/\bfamily\s?mart\b/gi, '패밀리마트').split(/([\s\-–—/,+|:;!?"“”«»]+)/).map(function (w, i, a) {
      if (i % 2 || !w || /^[가-힣]+$/.test(w)) return w; var k = w.toLowerCase().replace(/[’ʻʼ‘`]/g, "'"), b = k.replace(/[.]$/, ''), own = OWN[lang] || {}, m;
      if (/^([a-z]\.)+[a-z]?$/.test(k)) return w; if (b === 'st' && lang === 'en' && i && (i > a.length - 2 || !/^[A-Z]/.test(a[i + 2]) || !/^\s+$/.test(a[i + 1]))) return '스트리트';
      if (own[b]) return own[b]; if ((m = /^(d|l)'(.+)$/.exec(b)) && lang === 'fr') { var x = own[m[2]] || latin(m[2], 'fr'), c0 = m[1] === 'd' ? 'ㄷ' : 'ㄹ', q = x.charCodeAt(0) - 0xAC00; return q >= 0 && Math.floor(q / 588) === 11 ? String.fromCharCode(0xAC00 + CHO.indexOf(c0) * 588 + q % 588) + x.slice(1) : (m[1] === 'd' ? '드' : '르') + x; }
      if (WORDS[b] && (lang === 'en' || lang === 'la' || lang === 'th' || lang === 'ja' || eng || b === '&' || b.length > 3)) return WORDS[b];
      if (/^[A-Z0-9.&]{2,4}$/.test(w) && !/[AEIOUY]/.test(w.slice(1, -1)) || /^\d/.test(w) || w.length < 2) return w; // 머리글자는 그대로
      if (lang === 'ja') return /^((kk|ss|tt|pp|tch)?(sh|ch|ts|[kgsztdnhfbpmrwyj])?y?[aiueoāīūēōâîûêô]|n(?![aiueo])'?|m(?=[bp]))+$/.test(b) ? jaRoma(b) : latin(b, 'en');
      return latin(b, eng && !/[^a-z']/.test(b) && /tion|ck|ee|oo|gh|wh|ea|sh|ou|ow|[bcdfgklmnprstvz]e$|ll|[^aeiou]y$|er$|ss$/.test(b) ? 'en' : lang);
    }).join('');
  }
  /** 외국 이름 → { ko: 화면에 쓸 한글, say: 소리 그대로, how: 'zh'|'ja'|…, rough: 어림이면 true }. 바꿀 것이 없으면 null */
  function read(name, cc, en) {
    name = String(name || '').trim(); if (!name || /[가-힣]/.test(name) || !/[^\d\s.,:;°%#/()\-–+&'"!?*@]/.test(name)) return null;
    var key = name + '|' + cc + '|' + (en || ''); if (memo[key] !== undefined) return memo[key]; if (++count > 6000) { memo = {}; count = 0; }
    var r = make(name.normalize('NFC'), cc, en); if (r && (!/[가-힣A-Z]/.test(r.ko) || r.ko === name)) r = null; return memo[key] = r;
  }
  var memo = {}, count = 0;
  function make(n, cc, en) {
    var r, t, lang = LANG[cc] || 'la';
    if (/[ぁ-んァ-ヶ]/.test(n) || cc === 'JP' && /[㐀-鿿]/.test(n)) {
      r = cjk(n, JA, jaOne); if ((r.bad || r.guess) && en && !/[㐀-鿿ぁ-ヶ]/.test(en)) { t = words(en, 'ja'); return { ko: t, say: t, how: 'ja', rough: false }; } // 읽는 법을 모르는 한자는 지도에 적힌 영문 이름으로
      return { ko: r.m, say: r.s, how: 'ja', rough: r.bad + r.guess > 0 };
    }
    if (/[㐀-鿿]/.test(n)) { r = cjk(n, ZH, zhOne); r.s = r.s.replace(/ (루|제)$/, '$1'); r.m = r.m.replace(/ (루|제)$/, '$1'); return { ko: r.m, say: r.s, how: 'zh', rough: r.bad > 0 }; }
    var one = function (re, f, M, how, rough) { var S = {}, s = n.replace(re, function (w) { return f(w); }), m = n.replace(re, function (w) { return M && M[w.toLowerCase()] || f(w); }); return fin(s, m, how, rough); };
    function fin(s, m, how, rough) { var L = function (x) { return tidy(x.replace(/[A-Za-zÀ-ỿ'’]{2,}/g, function (w) { return words(w, how === 'ru' ? 'en' : lang); })); }; return { say: L(s), ko: L(m), how: how, rough: !!rough }; }
    if (/[Ѐ-ӿ]/.test(n)) return one(/[Ѐ-ӿ]+/g, function (w) { return RU[w.toLowerCase()] || cyr(w, cc); }, RUM, 'ru');
    if (/[Ͱ-Ͽἀ-῿]/.test(n)) return one(/[Ͱ-Ͽἀ-῿]+/g, grk, null, 'el');
    if (/[Ⴀ-ჿ]/.test(n)) return one(/[Ⴀ-ჿ]+/g, function (w) { return compose(Array.from(w).map(function (c) { return GEO[c] === undefined ? c : GEO[c]; }).join(''), 0); }, null, 'ka');
    if (/[Ա-֏]/.test(n)) return one(/[Ա-և]+/g, function (w) { return compose(Array.from(w.toLowerCase().replace(/ու/g, 'У')).map(function (c) { return c === 'у' || c === 'У' ? 'u' : ARM[c] === undefined ? c : ARM[c]; }).join(''), 0); }, null, 'hy');
    if (/[؀-ۿ]/.test(n)) { if (en && !/[؀-ۿ]/.test(en)) { t = words(en, 'la'); return { ko: t, say: t, how: 'ar', rough: false }; } var M = {}; Object.keys(ARW).forEach(function (k) { if (ARW[k][1]) M[k] = M['ال' + k] = ARW[k][1]; }); return one(/[ء-ۿـ]+/g, function (w) { var b = w.replace(/^ال/, ''); return ARW[w] ? ARW[w][0] : ARW[b] ? '알' + ARW[b][0] : ara(w); }, M, 'ar', true); }
    if (/[\u0900-\u0eff\u1000-\u109f\u1780-\u17ff]/.test(n)) {
      if (en && /[A-Za-z]/.test(en)) { t = words(en, 'la'); return { ko: t, say: t, how: 'th', rough: false }; }
      var l = ((root.FSSoundData || {}).lat || {})[n]; if (!l) return null;
      t = words(l.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase().replace(/([bcdfghjklmnpqrstvwxz]{2,})(?=\s|$)/g, function (x) { return x.length > 2 ? x[0] + 'o' + x.slice(1) : x[0] + 'o' + x[1]; }), 'la'); return { ko: t, say: t, how: 'th', rough: true };
    }
    if (/[A-Za-z]/.test(n)) { t = tidy(words(n, lang)); return { ko: t, say: t, how: lang, rough: false }; }
    return null;
  }
  // 표지판 말의 뜻. 글 안에 들어 있으면 그 뜻을 알림(긴 것부터)
  var SIGN = {}; ('no parking=주차 금지|no entry=들어가지 마세요|do not enter=들어가지 마세요|keep out=들어가지 마세요|no smoking=금연|no swimming=수영 금지|no camping=야영 금지|no overnight parking=밤샘 주차 금지|no overnight=밤샘 금지|no photography=사진 촬영 금지|no trespassing=들어가면 안 되는 땅|private property=개인 땅|tow away=견인 구역|danger=위험|warning=경고|caution=조심|emergency exit=비상구|out of order=고장|out of service=쓸 수 없음|closed=닫힘|customers only=손님만|customer parking only=손님만 주차|staff only=직원만|permit holders only=허가받은 차만|free parking=무료 주차|' +
    'stationnement interdit=주차 금지|défense de stationner=주차 금지|défense d\'entrer=들어가지 마세요|accès interdit=들어가지 마세요|sortie de secours=비상구|hors service=고장|fermé=닫힘|ouvert=열림|gratuit=무료|sortie=출구|entrée=입구|prohibido aparcar=주차 금지|prohibido estacionar=주차 금지|prohibido el paso=들어가지 마세요|peligro=위험|cerrado=닫힘|abierto=열림|salida de emergencia=비상구|divieto di sosta=주차 금지|vietato l\'ingresso=들어가지 마세요|vietato=금지|pericolo=위험|chiuso=닫힘|aperto=열림|uscita=출구|parken verboten=주차 금지|eintritt verboten=들어가지 마세요|verboten=금지|notausgang=비상구|geschlossen=닫힘|geöffnet=열림|ausgang=출구|eingang=입구|achtung=주의|' +
    'cấm đỗ xe=주차 금지|cấm vào=들어가지 마세요|cấm hút thuốc=금연|nguy hiểm=위험|lối thoát hiểm=비상구|đóng cửa=닫힘|dilarang parkir=주차 금지|dilarang masuk=들어가지 마세요|dilarang merokok=금연|awas=조심|bahaya=위험|park yapılmaz=주차 금지|girilmez=들어가지 마세요|tehlike=위험|acil çıkış=비상구|kapalı=닫힘|açık=열림|парковка запрещена=주차 금지|стоянка запрещена=주차 금지|вход воспрещен=들어가지 마세요|вход воспрещён=들어가지 마세요|не курить=금연|опасно=위험|осторожно=조심|запасный выход=비상구|закрыто=닫힘|открыто=열림|бесплатно=무료|выход=출구|вход=입구|' +
    'ممنوع الوقوف=주차 금지|ممنوع الدخول=들어가지 마세요|ممنوع التدخين=금연|ممنوع=금지|خطر=위험|مخرج الطوارئ=비상구|مخرج=출구|مدخل=입구|مغلق=닫힘|مفتوح=열림|ห้ามจอด=주차 금지|ห้ามเข้า=들어가지 마세요|ห้ามสูบบุหรี่=금연|อันตราย=위험|ระวัง=조심|ทางออกฉุกเฉิน=비상구|ทางออก=출구|ทางเข้า=입구').split('|').forEach(function (x) { var i = x.indexOf('='); SIGN[x.slice(0, i)] = x.slice(i + 1); });
  var SKEY = Object.keys(SIGN).sort(function (a, b) { return b.length - a.length; });
  function sign(t) {
    t = ' ' + String(t || '').normalize('NFC').toLowerCase().replace(/[’`]/g, "'").replace(/[\s.,!?:;()\-]+/g, ' ') + ' ';
    var k = SKEY.filter(function (x) { return /[\u0e00-\u0e7f]/.test(x) ? t.indexOf(x) >= 0 : t.indexOf(' ' + x + ' ') >= 0; })[0]; return k ? SIGN[k] : '';
  }
  /** 비슷하게 적은 한글을 같게 봄: 타이동=타이둥, 샤오위샨=샤오위산, 난징로=난징루 */
  function loose(t) {
    return Array.from(String(t || '').toLowerCase().replace(/[\s·.\-()（）,'’]+/g, '').replace(/로$/, '루')).map(function (c) {
      var n = c.charCodeAt(0) - 0xAC00; if (n < 0 || n > 11171) return c;
      var a = CHO[Math.floor(n / 588)], v = JUNG[Math.floor(n % 588 / 28)], j = n % 28;
      a = { 'ㄲ': 'ㄱ', 'ㄸ': 'ㄷ', 'ㅃ': 'ㅂ', 'ㅆ': 'ㅅ', 'ㅉ': 'ㅈ' }[a] || a; v = { 'ㅑ': 'ㅏ', 'ㅕ': 'ㅓ', 'ㅛ': 'ㅗ', 'ㅠ': 'ㅜ', 'ㅖ': 'ㅔ', 'ㅐ': 'ㅔ', 'ㅒ': 'ㅔ' }[v] || v; if (v === 'ㅗ' && JONG[j] === 'ㅇ') v = 'ㅜ';
      return String.fromCharCode(0xAC00 + CHO.indexOf(a) * 588 + JUNG.indexOf(v) * 28 + j);
    }).join('');
  }
  /** 찾는 말이 이 이름과 얼마나 맞는가: 3 같음 · 2 앞부분 · 1 들어 있음 · 0 아님. q 는 loose() 를 거친 것 */
  function match(q, name, cc, en) {
    var h = read(name, cc, en), best = 0; if (!q) return 0;
    [name, h && h.ko, h && h.say].forEach(function (x) { if (!x) return; var n = loose(x), i = n.indexOf(q); best = Math.max(best, n === q ? 3 : i === 0 ? 2 : i > 0 ? 1 : 0); }); return best;
  }
  root.FSHangul = { loose: loose, match: match, sign: sign, read: read, LANG: LANG };
})(window);
