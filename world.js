/* 쉼표지도 「떠나기」 로직(v0.5) — 나라 정보 · 항공/선박/자차 견주기 · 실제 길 시간 반영
 * 화면·네트워크와 떨어진 순수 함수와 표만 둡니다. */
(function (root) {
  'use strict';
  var FS = root.FS;

  // ───────────────────────── 나라 ─────────────────────────
  // lic: 외교부 해외안전여행 「운전면허 상호인정·국제운전면허증」(2026-08 기준) 확인 2026-12-20
  // tel: 위키백과 긴급전화 목록(2026-12-20) — 화면에 「떠나기 전 확인」이라고 함께 보여 줌
  var GENEVA = '국제운전면허증 인정(제네바 협약)';
  var NOT_LISTED = '외교부 국제운전면허증 인정 목록에 없음. 빌리는 곳과 대사관에 먼저 확인하세요';
  var COUNTRIES = {
    KR: { ko: '대한민국', cur: 'KRW', side: '오른쪽', lang: 'ko', tel: [['경찰', '112'], ['구급·소방', '119']] },
    JP: { ko: '일본', cur: 'JPY', side: '왼쪽', lang: 'ja', tel: [['경찰', '110'], ['구급·소방', '119']], lic: GENEVA },
    TW: { ko: '대만', cur: 'TWD', side: '오른쪽', lang: 'zh-TW', tel: [['경찰', '110'], ['구급·소방', '119']], lic: '국제운전면허증 인정(상호인정 약정)' },
    CN: { ko: '중국', cur: 'CNY', side: '오른쪽', lang: 'zh-CN', tel: [['경찰', '110'], ['구급', '120'], ['소방', '119']], lic: '외교부 인정 목록에 없음. 직접 운전은 하지 마세요', noDrive: true,
      note: '구글 지도가 잘 열리지 않습니다. 길찾기는 가오더 지도(Amap)로 이어 드립니다. 공개 지도에 주차장·화장실이 적게 올라와 있습니다.' },
    HK: { ko: '홍콩', cur: 'HKD', side: '왼쪽', lang: 'zh-TW', tel: [['경찰·구급·소방', '999']], lic: GENEVA },
    MO: { ko: '마카오', cur: 'MOP', side: '왼쪽', lang: 'zh-TW', tel: [['경찰·구급·소방', '999']], lic: GENEVA },
    VN: { ko: '베트남', cur: 'VND', side: '오른쪽', lang: 'vi', tel: [['경찰', '113'], ['구급', '115'], ['소방', '114']], lic: '국제운전면허증 인정(상호인정 협정)', licNote: '현장 단속에서 문제가 됐다는 글도 있으니 빌리는 곳에 먼저 확인하세요.' },
    TH: { ko: '태국', cur: 'THB', side: '왼쪽', lang: 'th', tel: [['경찰', '191'], ['구급', '1669'], ['소방', '199']], lic: GENEVA },
    PH: { ko: '필리핀', cur: 'PHP', side: '오른쪽', lang: 'en', tel: [['경찰·구급·소방', '911']], lic: GENEVA },
    SG: { ko: '싱가포르', cur: 'SGD', side: '왼쪽', lang: 'en', tel: [['경찰', '999'], ['구급·소방', '995']], lic: GENEVA },
    MY: { ko: '말레이시아', cur: 'MYR', side: '왼쪽', lang: 'ms', tel: [['경찰·구급·소방', '999']], lic: GENEVA },
    ID: { ko: '인도네시아', cur: 'IDR', side: '왼쪽', lang: 'id', tel: [['경찰', '110'], ['구급', '118'], ['소방', '113']], lic: '외교부 인정 목록에 없음. 직접 운전은 하지 마세요', noDrive: true },
    KH: { ko: '캄보디아', cur: 'KHR', side: '오른쪽', lang: 'en', tel: [['경찰', '117'], ['구급', '119'], ['소방', '118']], lic: GENEVA },
    LA: { ko: '라오스', cur: 'LAK', side: '오른쪽', lang: 'en', tel: [['경찰', '191'], ['구급', '195'], ['소방', '190']], lic: GENEVA },
    // v0.7 (면허 외교부 목록, 긴급전화 위키백과 원문 확인 2026-12-21)
    MN: { ko: '몽골', cur: 'MNT', side: '오른쪽', lang: 'en', tel: [['경찰', '102'], ['구급', '103'], ['소방', '101']], lic: '외교부 인정 목록에 없음. 직접 운전은 하지 마세요', noDrive: true },
    KZ: { ko: '카자흐스탄', cur: 'KZT', side: '오른쪽', lang: 'ru', tel: [['경찰', '102'], ['구급', '103'], ['소방', '101']], lic: NOT_LISTED },
    UZ: { ko: '우즈베키스탄', cur: 'UZS', side: '오른쪽', lang: 'ru', tel: [['경찰', '102'], ['구급', '103'], ['소방', '101']], lic: NOT_LISTED },
    NP: { ko: '네팔', cur: 'NPR', side: '왼쪽', lang: 'en', tel: [['경찰', '100'], ['구급', '102'], ['소방', '101']], lic: '외교부 인정 목록에 없음. 직접 운전은 하지 마세요', noDrive: true },
    LK: { ko: '스리랑카', cur: 'LKR', side: '왼쪽', lang: 'en', tel: [['경찰', '119'], ['구급·소방', '110']], lic: GENEVA, licNote: '현지에서 따로 허가를 요구하는지 빌리는 곳에 먼저 확인하세요.' },
    GU: { ko: '괌', cur: 'USD', side: '오른쪽', lang: 'en', tel: [['경찰·구급·소방', '911']], lic: '영문운전면허증 인정(외교부 목록)', licNote: '빌리는 곳에 먼저 확인하세요.' },
    MP: { ko: '사이판(북마리아나)', cur: 'USD', side: '오른쪽', lang: 'en', tel: [['경찰·구급·소방', '911']], lic: '영문운전면허증 인정(외교부 목록)', licNote: '빌리는 곳에 먼저 확인하세요.' },
    US: { ko: '미국', cur: 'USD', side: '오른쪽', lang: 'en', tel: [['경찰·구급·소방', '911']], lic: GENEVA, licNote: '주마다 규정이 달라 빌리는 곳에 먼저 확인하세요.' },
    CA: { ko: '캐나다', cur: 'CAD', side: '오른쪽', lang: 'en', tel: [['경찰·구급·소방', '911']], lic: GENEVA, licNote: '주마다 규정이 달라 빌리는 곳에 먼저 확인하세요.' },
    AU: { ko: '호주', cur: 'AUD', side: '왼쪽', lang: 'en', tel: [['경찰·구급·소방', '000']], lic: GENEVA, licNote: '주마다 규정이 달라 빌리는 곳에 먼저 확인하세요.' },
    NZ: { ko: '뉴질랜드', cur: 'NZD', side: '왼쪽', lang: 'en', tel: [['경찰·구급·소방', '111']], lic: GENEVA },
    GB: { ko: '영국', cur: 'GBP', side: '왼쪽', lang: 'en', tel: [['경찰·구급·소방', '999']], lic: GENEVA },
    FR: { ko: '프랑스', cur: 'EUR', side: '오른쪽', lang: 'fr', tel: [['경찰', '17'], ['구급', '15'], ['소방', '18']], lic: GENEVA },
    IT: { ko: '이탈리아', cur: 'EUR', side: '오른쪽', lang: 'it', tel: [['경찰·구급·소방', '112']], lic: GENEVA, licNote: '옛 시내는 차가 못 들어가는 구역(ZTL)이 많습니다. 들어가면 벌금이 나올 수 있습니다.' },
    ES: { ko: '스페인', cur: 'EUR', side: '오른쪽', lang: 'es', tel: [['경찰·구급·소방', '112']], lic: GENEVA },
    PT: { ko: '포르투갈', cur: 'EUR', side: '오른쪽', lang: 'pt', tel: [['경찰·구급·소방', '112']], lic: GENEVA },
    DE: { ko: '독일', cur: 'EUR', side: '오른쪽', lang: 'de', tel: [['경찰', '110'], ['구급·소방', '112']], lic: NOT_LISTED },
    AT: { ko: '오스트리아', cur: 'EUR', side: '오른쪽', lang: 'de', tel: [['경찰', '133'], ['구급', '144'], ['소방', '122']], lic: GENEVA },
    CH: { ko: '스위스', cur: 'CHF', side: '오른쪽', lang: 'de', tel: [['경찰', '117'], ['구급', '144'], ['소방', '118']], lic: '영문운전면허증 인정(외교부 목록)', licNote: '빌리는 곳에 먼저 확인하세요.' },
    CZ: { ko: '체코', cur: 'CZK', side: '오른쪽', lang: 'cs', tel: [['경찰·구급·소방', '112']], lic: GENEVA },
    HU: { ko: '헝가리', cur: 'HUF', side: '오른쪽', lang: 'hu', tel: [['경찰·구급·소방', '112']], lic: GENEVA },
    HR: { ko: '크로아티아', cur: 'EUR', side: '오른쪽', lang: 'hr', tel: [['경찰·구급·소방', '112']], lic: GENEVA },
    NL: { ko: '네덜란드', cur: 'EUR', side: '오른쪽', lang: 'nl', tel: [['경찰·구급·소방', '112']], lic: GENEVA },
    BE: { ko: '벨기에', cur: 'EUR', side: '오른쪽', lang: 'fr', tel: [['경찰·구급·소방', '112']], lic: GENEVA },
    GR: { ko: '그리스', cur: 'EUR', side: '오른쪽', lang: 'el', tel: [['경찰·구급·소방', '112']], lic: GENEVA },
    TR: { ko: '튀르키예', cur: 'TRY', side: '오른쪽', lang: 'tr', tel: [['경찰·구급·소방', '112']], lic: GENEVA },
    DK: { ko: '덴마크', cur: 'DKK', side: '오른쪽', lang: 'en', tel: [['경찰·구급·소방', '112']], lic: GENEVA },
    SE: { ko: '스웨덴', cur: 'SEK', side: '오른쪽', lang: 'en', tel: [['경찰·구급·소방', '112']], lic: GENEVA },
    NO: { ko: '노르웨이', cur: 'NOK', side: '오른쪽', lang: 'en', tel: [['경찰', '112'], ['구급', '113'], ['소방', '110']], lic: GENEVA },
    FI: { ko: '핀란드', cur: 'EUR', side: '오른쪽', lang: 'en', tel: [['경찰·구급·소방', '112']], lic: GENEVA },
    IS: { ko: '아이슬란드', cur: 'ISK', side: '오른쪽', lang: 'en', tel: [['경찰·구급·소방', '112']], lic: GENEVA },
    GE: { ko: '조지아', cur: 'GEL', side: '오른쪽', lang: 'en', tel: [['경찰·구급·소방', '112']], lic: GENEVA },
    AE: { ko: '아랍에미리트', cur: 'AED', side: '오른쪽', lang: 'en', tel: [['경찰', '999'], ['구급', '998'], ['소방', '997']], lic: GENEVA },
    // v0.8 (면허 외교부 목록 2026-08, 긴급전화 위키백과 2026-12-23)
    IE: { ko: '아일랜드', cur: 'EUR', side: '왼쪽', lang: 'en', tel: [['경찰·구급·소방', '112']], lic: GENEVA },
    PL: { ko: '폴란드', cur: 'PLN', side: '오른쪽', lang: 'en', tel: [['경찰·구급·소방', '112']], lic: GENEVA },
    SK: { ko: '슬로바키아', cur: 'EUR', side: '오른쪽', lang: 'en', tel: [['경찰·구급·소방', '112']], lic: GENEVA },
    SI: { ko: '슬로베니아', cur: 'EUR', side: '오른쪽', lang: 'en', tel: [['경찰', '113'], ['구급·소방', '112']], lic: GENEVA },
    EE: { ko: '에스토니아', cur: 'EUR', side: '오른쪽', lang: 'en', tel: [['경찰·구급·소방', '112']], lic: GENEVA },
    LV: { ko: '라트비아', cur: 'EUR', side: '오른쪽', lang: 'en', tel: [['경찰·구급·소방', '112']], lic: '영문운전면허증 인정(외교부 목록)', licNote: '빌리는 곳에 먼저 확인하세요.' },
    LT: { ko: '리투아니아', cur: 'EUR', side: '오른쪽', lang: 'en', tel: [['경찰·구급·소방', '112']], lic: GENEVA },
    MT: { ko: '몰타', cur: 'EUR', side: '왼쪽', lang: 'en', tel: [['경찰·구급·소방', '112']], lic: GENEVA },
    LU: { ko: '룩셈부르크', cur: 'EUR', side: '오른쪽', lang: 'fr', tel: [['경찰·구급·소방', '112']], lic: GENEVA },
    RO: { ko: '루마니아', cur: 'RON', side: '오른쪽', lang: 'en', tel: [['경찰·구급·소방', '112']], lic: GENEVA },
    BG: { ko: '불가리아', cur: 'EUR', side: '오른쪽', lang: 'en', tel: [['경찰·구급·소방', '112']], lic: GENEVA },
    ME: { ko: '몬테네그로', cur: 'EUR', side: '오른쪽', lang: 'en', tel: [['경찰', '122'], ['구급', '124'], ['소방', '123']], lic: GENEVA },
    EG: { ko: '이집트', cur: 'EGP', side: '오른쪽', lang: 'en', tel: [['경찰', '122'], ['구급', '123'], ['소방', '180']], lic: GENEVA, note: '떠나기 전 외교부 해외안전여행(0404.go.kr)에서 여행경보를 꼭 확인하세요.' },
    MA: { ko: '모로코', cur: 'MAD', side: '오른쪽', lang: 'fr', tel: [['경찰', '19'], ['구급·소방', '15']], lic: GENEVA, note: '떠나기 전 외교부 해외안전여행(0404.go.kr)에서 여행경보를 꼭 확인하세요.' },
    QA: { ko: '카타르', cur: 'QAR', side: '오른쪽', lang: 'en', tel: [['경찰·구급·소방', '999']], lic: NOT_LISTED, note: '떠나기 전 외교부 해외안전여행(0404.go.kr)에서 여행경보를 꼭 확인하세요.' },
    MX: { ko: '멕시코', cur: 'MXN', side: '오른쪽', lang: 'es', tel: [['경찰·구급·소방', '911']], lic: '영문운전면허증을 일부 주에서만 인정(외교부 목록: 멕시코시티·칸쿤이 있는 킨타나로주 등)', licNote: '빌리는 곳에 먼저 확인하세요.', note: '떠나기 전 외교부 해외안전여행(0404.go.kr)에서 여행경보를 꼭 확인하세요.' },
    PE: { ko: '페루', cur: 'PEN', side: '오른쪽', lang: 'es', tel: [['경찰', '105'], ['구급', '106'], ['소방', '116']], lic: GENEVA, note: '떠나기 전 외교부 해외안전여행(0404.go.kr)에서 여행경보를 꼭 확인하세요.' },
    IN: { ko: '인도', cur: 'INR', side: '왼쪽', lang: 'en', tel: [['경찰·구급·소방', '112']], lic: GENEVA, note: '떠나기 전 외교부 해외안전여행(0404.go.kr)에서 여행경보를 꼭 확인하세요.' },
    BN: { ko: '브루나이', cur: 'BND', side: '왼쪽', lang: 'ms', tel: [['경찰', '993'], ['구급', '991'], ['소방', '995']], lic: GENEVA, note: '떠나기 전 외교부 해외안전여행(0404.go.kr)에서 여행경보를 꼭 확인하세요.' },
    KG: { ko: '키르기스스탄', cur: 'KGS', side: '오른쪽', lang: 'ru', tel: [['경찰·구급·소방', '112']], lic: GENEVA, note: '떠나기 전 외교부 해외안전여행(0404.go.kr)에서 여행경보를 꼭 확인하세요.' },
    MV: { ko: '몰디브', cur: 'MVR', side: '왼쪽', lang: 'en', tel: [['경찰', '119']], lic: '영문운전면허증 인정(외교부 목록)', licNote: '빌리는 곳에 먼저 확인하세요.', note: '떠나기 전 외교부 해외안전여행(0404.go.kr)에서 여행경보를 꼭 확인하세요.' }
  };
  var PHRASE_KO = ['화장실이 어디예요?', '여기에 주차해도 되나요?', '무료인가요?', '도와주세요!', '고맙습니다'];
  var PHRASES = {
    'ja': ['トイレはどこですか？', 'ここに駐車してもいいですか？', '無料ですか？', '助けてください！', 'ありがとうございます'],
    'zh-TW': ['請問廁所在哪裡？', '這裡可以停車嗎？', '這是免費的嗎？', '請幫幫我！', '謝謝'],
    'zh-CN': ['请问厕所在哪里？', '这里可以停车吗？', '这是免费的吗？', '请帮帮我！', '谢谢'],
    'vi': ['Nhà vệ sinh ở đâu ạ?', 'Tôi đỗ xe ở đây được không?', 'Có miễn phí không ạ?', 'Giúp tôi với!', 'Cảm ơn'],
    'th': ['ห้องน้ำอยู่ที่ไหน', 'จอดรถตรงนี้ได้ไหม', 'ฟรีไหม', 'ช่วยด้วย!', 'ขอบคุณ'],
    'id': ['Toilet di mana?', 'Boleh parkir di sini?', 'Apakah ini gratis?', 'Tolong!', 'Terima kasih'],
    'ms': ['Tandas di mana?', 'Boleh parkir di sini?', 'Adakah ini percuma?', 'Tolong!', 'Terima kasih'],
    'ru': ['Где здесь туалет?', 'Можно здесь припарковаться?', 'Это бесплатно?', 'Помогите, пожалуйста!', 'Спасибо'],
    'fr': ['Où sont les toilettes ?', 'Puis-je me garer ici ?', 'C’est gratuit ?', 'Aidez-moi, s’il vous plaît !', 'Merci'],
    'it': ['Dov’è il bagno?', 'Posso parcheggiare qui?', 'È gratis?', 'Mi aiuti, per favore!', 'Grazie'],
    'es': ['¿Dónde está el baño?', '¿Puedo aparcar aquí?', '¿Es gratis?', '¡Ayúdeme, por favor!', 'Gracias'],
    'pt': ['Onde fica a casa de banho?', 'Posso estacionar aqui?', 'É grátis?', 'Ajude-me, por favor!', 'Obrigado'],
    'de': ['Wo ist die Toilette?', 'Darf ich hier parken?', 'Ist das kostenlos?', 'Bitte helfen Sie mir!', 'Danke'],
    'cs': ['Kde je toaleta?', 'Mohu tady zaparkovat?', 'Je to zdarma?', 'Pomozte mi, prosím!', 'Děkuji'],
    'hu': ['Hol van a mosdó?', 'Parkolhatok itt?', 'Ez ingyenes?', 'Kérem, segítsen!', 'Köszönöm'],
    'hr': ['Gdje je WC?', 'Mogu li ovdje parkirati?', 'Je li besplatno?', 'Molim vas, pomozite mi!', 'Hvala'],
    'nl': ['Waar is het toilet?', 'Mag ik hier parkeren?', 'Is het gratis?', 'Help me, alstublieft!', 'Dank u wel'],
    'el': ['Πού είναι η τουαλέτα;', 'Μπορώ να παρκάρω εδώ;', 'Είναι δωρεάν;', 'Βοηθήστε με, παρακαλώ!', 'Ευχαριστώ'],
    'tr': ['Tuvalet nerede?', 'Buraya park edebilir miyim?', 'Ücretsiz mi?', 'Lütfen yardım edin!', 'Teşekkür ederim'],
    'en': ['Where is the toilet?', 'Can I park here?', 'Is it free?', 'Please help me!', 'Thank you']
  };

  /** 좌표 → 나라(추정). 한국 밖이면 가장 가까운 공항의 나라로 봄 */
  var CITIES = []; // 받아 둔 해외 도시(나라를 확실히 앎) — v0.8. 국경 도시는 가까운 공항이 옆 나라일 수 있음
  function setCities(list) { CITIES = (list || []).filter(function (b) { return b.cc && b.cc !== 'KR'; }); }
  function cityCc(p) {
    var cc = null, bd = 1e9;
    CITIES.forEach(function (b) { if (Math.abs(b.lat - p.lat) > 0.2) return; var d = FS.haversine(p, b); if (d < bd && d <= (b.radius || 0) + 2000) { bd = d; cc = b.cc; } });
    return cc;
  }
  // v0.10 칭다오 가는 곳: [한글, 현지 글자, 위도, 경도, 다른 이름들]. 좌표는 오픈스트리트맵(2027-01-02). 인터넷이 없어도 이름으로 찾음
  var PLACES = [
    ['칭다오역', '青岛站', 36.0637, 120.3093, '역 기차역 서역 青岛站'], ['칭다오북역', '青岛北站', 36.16947, 120.3719, '북역 青岛北站'], ['칭다오 공항', '青岛胶东国际机场', 36.3603, 120.0896, '공항 자오둥공항 교동공항 국제공항 자오둥국제공항 교동국제공항 青岛胶东国际机场 胶东机场'],
    ['잔교', '栈桥', 36.06063, 120.3146, '*잔교 잔차오 栈桥'], ['5·4광장', '五四广场', 36.06449, 120.3753, '*54광장 오사광장 5월의바람 五四广场'], ['칭다오 맥주박물관', '青岛啤酒博物馆', 36.07897, 120.3425, '맥주박물관 맥주공장 맥주거리 青岛啤酒博物馆'],
    ['팔대관', '八大关', 36.05379, 120.3456, '*팔대관 바다관 八大关'], ['소청도', '小青岛', 36.0528, 120.3187, '샤오칭다오 등대 小青岛'], ['신호산 공원', '信号山公园', 36.06633, 120.3264, '신호산 신호산공원 信号山公园'], ['천주교당', '圣弥爱尔大教堂', 36.06801, 120.3156, '천주교당 성당 성미카엘성당 대성당 天主教堂'],
    ['소어산 공원', '小鱼山公园', 36.05866, 120.3312, '*소어산 소어산공원 小鱼山公园'], ['제1해수욕장', '第一海水浴场', 36.0566, 120.3372, '제1해수욕장 1해수욕장 해수욕장 第一海水浴场'], ['제2해수욕장', '第二海水浴场', 36.04994, 120.3467, '제2해수욕장 2해수욕장 第二海水浴场'],
    ['스라오런 해수욕장', '石老人海水浴场', 36.09064, 120.4633, '*스라오런 *석노인 석노인해수욕장 스라오런해수욕장 石老人'], ['라오산 타이칭궁', '太清宫', 36.1402, 120.6718, '*타이칭궁 *태청궁 타이칭 태청 太清宫'], ['라오산', '崂山风景区', 36.1402, 120.6718, '*라오산 *노산 라오산풍경구 崂山'],
    ['올림픽 요트센터', '青岛奥帆中心', 36.0557, 120.3911, '올림픽요트센터 요트센터 올림픽공원 요트경기장 奥帆中心'], ['중산공원', '中山公园', 36.06626, 120.3479, '중산공원 中山公园'], ['타이둥 보행가', '台东步行街', 36.08319, 120.3463, '타이둥 타이동 태동 타이둥야시장 타이동야시장 야시장 台东步行街'],
    ['해저세계', '青岛海底世界', 36.05691, 120.3308, '해저세계 수족관 아쿠아리움 青岛海底世界'], ['금사탄 해수욕장', '金沙滩', 35.9585, 120.2402, '*금사탄 *진사탄 황금해변 金沙滩'], ['피차이위안', '劈柴院', 36.07104, 120.313, '*피차이위안 벽시원 먹자골목 꼬치거리 劈柴院'], ['독일총독부 옛 관저', '青岛德国总督楼旧址', 36.06475, 120.3279, '영빈관 독일총독부 총독관저 迎宾馆']
  ].map(function (x) { return { ko: x[0], zh: x[1], lat: x[2], lon: x[3], cc: 'CN', keys: x[4].split(' ') }; });
  /** 이름표에서 찾기. 「칭다오 …」로 적거나, 다른 곳과 헷갈리지 않는 이름(*)과 현지 글자는 그대로 */
  function placeOf(text) {
    var q = String(text || '').toLowerCase().replace(/[\s·.ㆍ]+/g, ''), m = q.match(/^(중국)?(칭다오|칭따오|청도|qingdao)(시)?(.+)$/), r = m ? m[4] : q;
    if (!r) return null; if (!m && /^青岛.+/.test(q)) m = [0], r = q;
    return PLACES.filter(function (p) { return p.keys.some(function (k) { return k.replace('*', '') === r && (m || k[0] === '*' || /[\u4e00-\u9fff]/.test(k)) || m && p.zh === '青岛' + r; }) || p.ko.length > 5 && p.ko.replace(/[\s·]+/g, '') === r; })[0] || null;
  }
  /** 1.5km 안에서 가장 가까운 이름표 명소 */
  function nearPlace(p) { var b = null, m = 1500; PLACES.forEach(function (x) { var d = Math.hypot((x.lat - p.lat) * 111000, (x.lon - p.lon) * 111000 * Math.cos(p.lat * Math.PI / 180)); if (d < m && x.zh !== p.name) { m = d; b = x; } }); return b; }
  /** 우리나라에도 중국에도 있는 이름: 어느 쪽인지 물음 */
  function twoPlaces(text) {
    var q = String(text || '').replace(/\s+/g, '');
    if (q === '청도') return [{ ko: '중국 칭다오(청도)', lat: 36.062, lon: 120.38 }, { ko: '경북 청도군', lat: 35.64794, lon: 128.73557 }];
    if (q === '청도역') return [{ ko: '중국 칭다오역', lat: 36.0637, lon: 120.3093 }, { ko: '경북 청도역', lat: 35.63985, lon: 128.74617 }];
    return null;
  }
  // 여행에서 자주 쓰는 말 더(나라 말: [우리말, 현지 말])
  var MORE = { 'zh-CN': [['저는 한국 사람이에요. 중국어를 못해요', '我是韩国人，不会说中文。'], ['여기로 가 주세요(화면을 보여 주며)', '请带我去这里。'], ['공항으로 가 주세요', '请带我去青岛胶东国际机场。'], ['여기에서 세워 주세요', '请在这里停车。'], ['얼마예요?', '多少钱？'],
    ['현금으로 내도 되나요?', '可以付现金吗？'], ['외국 카드로 낼 수 있나요?', '可以刷外国信用卡吗？'], ['영수증 주세요', '请给我小票。'], ['휴지 있나요?', '请问有卫生纸吗？'], ['물 한 병 주세요', '请给我一瓶水。'], ['맵지 않게 해 주세요', '请不要放辣。'], ['와이파이 비밀번호가 뭐예요?', '请问Wi-Fi密码是多少？'],
    ['여기에서 잠깐 쉬어도 되나요?', '可以在这里休息一下吗？'], ['길을 잃었어요', '我迷路了。'], ['몸이 아파요. 병원에 데려다 주세요', '我不舒服，请送我去医院。'], ['경찰을 불러 주세요', '请帮我报警。']] };
  /** 나라 이름만 적었으면 나라 코드, 아니면 빈칸. 「중국」을 지도에서 찾으면 나라 한가운데 시골로 가던 것을 막음 — v0.9.9 */
  var CC_ALIAS = { 한국: 'KR', 우리나라: 'KR', 타이완: 'TW', 터키: 'TR', 몽고: 'MN', 타이: 'TH', 오스트레일리아: 'AU', 체코공화국: 'CZ', 미합중국: 'US', 아메리카: 'US', 사이판: 'MP', 그루지야: 'GE',
    KOREA: 'KR', JAPAN: 'JP', CHINA: 'CN', TAIWAN: 'TW', VIETNAM: 'VN', THAILAND: 'TH', PHILIPPINES: 'PH', USA: 'US', FRANCE: 'FR', ITALY: 'IT', SPAIN: 'ES', GERMANY: 'DE', UK: 'GB', AUSTRALIA: 'AU', CANADA: 'CA' };
  function countryOf(text) { var q = String(text || '').replace(/\s+/g, ''); return Object.keys(COUNTRIES).filter(function (k) { return COUNTRIES[k].ko === q; })[0] || (Object.prototype.hasOwnProperty.call(CC_ALIAS, q.toUpperCase()) ? CC_ALIAS[q.toUpperCase()] : ''); }
  function countryAt(p, airports) {
    if (FS.inKorea(p)) return 'KR';
    var own = cityCc(p); if (own) return own;
    var best = null, bd = 1e9;
    (airports || []).forEach(function (a) { if (Math.abs(a[2] - p.lat) > 6) return; var d = FS.haversine(p, { lat: a[2], lon: a[3] }); if (d < bd) { bd = d; best = a[4]; } });
    return bd < 500000 ? best : null;
  }

  // ───────────────────────── 그곳의 시각(v0.6.8) ─────────────────────────
  // 한국에서 파리를 볼 때 「지금 열림」을 한국 시각으로 따지지 않게 함
  var TZ = { KR: 'Asia/Seoul', JP: 'Asia/Tokyo', TW: 'Asia/Taipei', CN: 'Asia/Shanghai', HK: 'Asia/Hong_Kong', MO: 'Asia/Macau', VN: 'Asia/Ho_Chi_Minh', TH: 'Asia/Bangkok', PH: 'Asia/Manila', SG: 'Asia/Singapore', MY: 'Asia/Kuala_Lumpur', KH: 'Asia/Phnom_Penh', LA: 'Asia/Vientiane',
    MN: 'Asia/Ulaanbaatar', KZ: 'Asia/Almaty', UZ: 'Asia/Tashkent', NP: 'Asia/Kathmandu', LK: 'Asia/Colombo', GU: 'Pacific/Guam', MP: 'Pacific/Saipan', NZ: 'Pacific/Auckland', GB: 'Europe/London', FR: 'Europe/Paris', IT: 'Europe/Rome', ES: 'Europe/Madrid', PT: 'Europe/Lisbon',
    DE: 'Europe/Berlin', AT: 'Europe/Vienna', CH: 'Europe/Zurich', CZ: 'Europe/Prague', HU: 'Europe/Budapest', HR: 'Europe/Zagreb', NL: 'Europe/Amsterdam', BE: 'Europe/Brussels', GR: 'Europe/Athens', TR: 'Europe/Istanbul', DK: 'Europe/Copenhagen', SE: 'Europe/Stockholm',
    NO: 'Europe/Oslo', FI: 'Europe/Helsinki', IS: 'Atlantic/Reykjavik', GE: 'Asia/Tbilisi', AE: 'Asia/Dubai',
    IE: 'Europe/Dublin', PL: 'Europe/Warsaw', SK: 'Europe/Bratislava', SI: 'Europe/Ljubljana', EE: 'Europe/Tallinn', LV: 'Europe/Riga', LT: 'Europe/Vilnius', MT: 'Europe/Malta', LU: 'Europe/Luxembourg', RO: 'Europe/Bucharest', BG: 'Europe/Sofia', ME: 'Europe/Podgorica', EG: 'Africa/Cairo', MA: 'Africa/Casablanca', QA: 'Asia/Qatar', PE: 'America/Lima', IN: 'Asia/Kolkata', BN: 'Asia/Brunei', KG: 'Asia/Bishkek', MV: 'Indian/Maldives' };
  function tzAt(p, airports) {
    var c = countryAt(p, airports), x = p.lon;
    if (c === 'ID') return x < 114.3 ? 'Asia/Jakarta' : x < 125 ? 'Asia/Makassar' : 'Asia/Jayapura';
    if (c === 'US') return x < -150 ? (p.lat < 30 ? 'Pacific/Honolulu' : 'America/Anchorage') : x < -114.5 ? 'America/Los_Angeles' : x < -102 ? 'America/Denver' : x < -87 ? 'America/Chicago' : 'America/New_York';
    if (c === 'CA') return x < -118 ? 'America/Vancouver' : x < -110 ? 'America/Edmonton' : x < -90 ? 'America/Winnipeg' : x < -68 ? 'America/Toronto' : 'America/Halifax';
    if (c === 'AU') return x < 129 ? 'Australia/Perth' : x < 141 ? 'Australia/Adelaide' : p.lat > -28.6 ? 'Australia/Brisbane' : 'Australia/Sydney';
    if (c === 'MX') return x > -89 ? 'America/Cancun' : x < -114.7 ? 'America/Tijuana' : 'America/Mexico_City';
    return TZ[c] || null;
  }
  /** 그곳의 벽시계 시각을 담은 Date(getHours 등이 현지 시각). 나라를 모르면 경도로 어림 */
  function localNow(p, airports, when) {
    var d = when || new Date(), kr = FS.inKorea(p), z = kr ? TZ.KR : airports ? tzAt(p, airports) : null; // 한국은 공항 목록이 없어도 앎
    if (!z) return !airports ? d : new Date(d.getTime() + (Math.round(p.lon / 15) * 60 + d.getTimezoneOffset()) * 60000);
    try {
      var o = {}; new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(d).forEach(function (q) { o[q.type] = +q.value; });
      return new Date(o.year, o.month - 1, o.day, o.hour % 24, o.minute, o.second);
    } catch (e) { return d; }
  }

  // ───────────────────────── 뱃길 ─────────────────────────
  // 항로·걸리는 시간·차량 표시는 OpenStreetMap, 운항 확인은 ok/stop 에 적은 자료만. 나머지는 「확인 필요」
  var PORT = {
    부산: [35.117, 129.049], 인천: [37.453, 126.6], 평택: [36.97, 126.84], 군산: [35.98, 126.625], 동해: [37.493, 129.126], 포항: [36.05, 129.38], 강릉: [37.77, 128.95], 후포: [36.677, 129.455],
    완도: [34.316, 126.757], 목포: [34.783, 126.386], 여수: [34.738, 127.728], 녹동: [34.524, 127.137], 제주: [33.524, 126.538], 울릉: [37.48, 130.905],
    후쿠오카: [33.606, 130.397], 시모노세키: [33.948, 130.938], 오사카: [34.64, 135.42], 히타카쓰: [34.653, 129.465], 이즈하라: [34.194, 129.29], 사카이미나토: [35.55, 133.25], 블라디보스토크: [43.11, 131.88],
    칭다오: [36.08, 120.31], 웨이하이: [37.43, 122.16], 옌타이: [37.55, 121.39], 스다오: [36.88, 122.43], 롄윈강: [34.74, 119.45], 단둥: [39.86, 124.15], 다롄: [38.93, 121.65], 톈진: [38.98, 117.78]
  };
  var ICN_OK = '2026년 9월 운항 보도', ICN_STOP = '2026년 여객 운항 멈춤 보도';
  // [한국 쪽, 건너편, 시간(분, 모르면 0), 차량(1 가능 · 0 안 됨 · null 모름), 상태(ok/stop/''), 근거]
  var FERRIES = [
    ['부산', '후쿠오카', 360, 1, 'ok', '고려훼리(뉴카멜리아) 안내. 밤배는 항구에서 기다려 더 걸리고, 차는 예약 전 확인'], ['부산', '시모노세키', 0, 1, '', ''], ['부산', '오사카', 1140, null, '', ''],
    ['부산', '히타카쓰', 80, 0, '', ''], ['부산', '이즈하라', 140, null, '', ''], ['동해', '사카이미나토', 900, null, '', ''], ['동해', '블라디보스토크', 1200, null, '', ''],
    ['인천', '웨이하이', 900, null, 'ok', ICN_OK], ['인천', '옌타이', 900, null, 'ok', ICN_OK], ['인천', '스다오', 900, null, 'ok', ICN_OK], ['인천', '단둥', 0, null, 'ok', ICN_OK], ['인천', '롄윈강', 0, null, 'ok', ICN_OK],
    ['인천', '칭다오', 960, null, 'stop', ICN_STOP], ['인천', '다롄', 900, null, 'stop', ICN_STOP], ['인천', '톈진', 0, null, 'stop', ICN_STOP],
    ['평택', '웨이하이', 0, null, '', ''], ['평택', '옌타이', 0, null, '', ''], ['평택', '롄윈강', 0, null, '', ''], ['군산', '스다오', 0, null, '', ''],
    ['완도', '제주', 160, 1, '', ''], ['목포', '제주', 270, null, '', ''], ['여수', '제주', 360, 1, '', ''], ['녹동', '제주', 220, 1, '', ''],
    ['포항', '울릉', 210, 1, '', ''], ['강릉', '울릉', 180, null, '', ''], ['동해', '울릉', 160, null, '', ''], ['후포', '울릉', 250, 1, '', '']
  ];
  function port(n) { var a = PORT[n]; return { name: n, lat: a[0], lon: a[1] }; }

  // ───────────────────────── 견주기 ─────────────────────────
  function isJeju(p) { return p.lat > 33 && p.lat < 33.7 && p.lon > 126 && p.lon < 127.1; }
  function isUlleung(p) { return p.lat > 37.2 && p.lat < 37.6 && p.lon > 130.7 && p.lon < 131.9; }
  /** 땅으로 이어져 차로 갈 수 있나(한국 안). 다른 나라 안은 같은 나라면 길찾기에 맡김 */
  function landLinked(a, b, ca, cb) { return ca === cb && isJeju(a) === isJeju(b) && isUlleung(a) === isUlleung(b); }

  /** 가까운 공항: 큰 공항을 조금 더 좋게 봄 */
  function airportsNear(p, airports, n) {
    return (airports || []).filter(function (a) { return Math.abs(a[2] - p.lat) < 3; }).map(function (a) { var d = FS.haversine(p, { lat: a[2], lon: a[3] }); return { code: a[0], name: a[1], lat: a[2], lon: a[3], cc: a[4], big: a[5], d: d, s: d + (a[5] ? 0 : 60000) }; })
      .filter(function (a) { return a.d < 250000; }).sort(function (x, y) { return x.s - y.s; }).slice(0, n || 1);
  }
  // 도시에 공항이 여럿일 때 장거리 국제선이 다니는 쪽(v0.7)
  var HUB = ' CDG JFK LHR FCO MXP LAX SFO SEA LAS HNL YVR YYZ SYD MEL BNE AKL BCN MAD LIS BER MUC FRA VIE ZRH PRG BUD AMS BRU ATH IST CPH ARN OSL HEL KEF DXB CGK SPN CMB ORD IAD OTP ';
  // 자동으로 고르면 어색한 곳만 정해 줌: 위도, 경도, 거리(km), 공항 — v0.8
  var PICK = [[35.48, 133.6, 65, 'YGJ'], [20.25, 105.94, 30, 'HAN'], [-8.5, 119.89, 30, 'LBJ'], [30.66, 104.07, 40, 'TFU'], [53.4, -2.98, 20, 'MAN'], [37.92, 29.12, 30, 'DNZ'], [24.48, 54.36, 40, 'AUH'], [40.85, 14.26, 40, 'NAP']];
  function picked(p, airports) {
    var k = PICK.filter(function (x) { return FS.haversine(p, { lat: x[0], lon: x[1] }) < x[2] * 1000; })[0], a = k && (airports || []).filter(function (x) { return x[0] === k[3]; })[0];
    return a ? { code: a[0], name: a[1], lat: a[2], lon: a[3], cc: a[4], big: a[5], d: FS.haversine(p, { lat: a[2], lon: a[3] }) } : null;
  }
  function hubFirst(l) { return l.filter(function (x) { return HUB.indexOf(' ' + x.code + ' ') >= 0; })[0] || l[0]; }
  function roadMin(m) { return Math.round(m * 1.3 / 1000 / 60 * 60); } // 어림: 시속 60km

  /** 출발·도착 → { land, flights, ferries } (모두 어림. 편성·요금은 모름) */
  function planTrip(from, to, airports) {
    var ca = countryAt(from, airports), cb = countryAt(to, airports), d = FS.haversine(from, to), out = { d: d, from: ca, to: cb, land: landLinked(from, to, ca, cb), flights: [], ferries: [] };
    if (d > 120000) {
      var A = airportsNear(from, airports, 1)[0], B = airportsNear(to, airports, 1)[0];
      // 국제선은 큰 공항끼리만(작은 공항은 국제선이 거의 없음)
      if (ca !== cb) { A = airportsNear(from, airports, 12).filter(function (x) { return x.big && x.cc === ca && x.code !== 'GMP'; })[0] || A; B = hubFirst(airportsNear(to, airports, 12).filter(function (x) { return (x.big || HUB.indexOf(' ' + x.code + ' ') >= 0) && x.cc === cb; })) || B; }
      if (ca !== cb) B = picked(to, airports) || B;
      if (A && B && A.code !== B.code) {
        var fd = FS.haversine(A, B), air = Math.round(fd / 1000 / 750 * 60 + 40) + (ca === 'KR' && fd > 7000000 && B.lon < 30 && B.lon > -25 ? 90 : 0); // 유럽 가는 길은 돌아가서 더 걸림
        out.flights.push({ from: A, to: B, air: air, total: roadMin(A.d) + (ca === cb ? 60 : 120) + air + (ca === cb ? 20 : 50) + roadMin(B.d),
          url: 'https://www.google.com/travel/flights?hl=ko&q=' + encodeURIComponent('Flights from ' + A.code + ' to ' + B.code) });
      }
    }
    FERRIES.forEach(function (f) {
      [[port(f[0]), port(f[1])], [port(f[1]), port(f[0])]].forEach(function (pr) {
        var da = FS.haversine(from, pr[0]), db = FS.haversine(to, pr[1]);
        if (da > 450000 || db > 250000 || out.land) return;
        if (countryAt(pr[0], airports) !== ca || countryAt(pr[1], airports) !== cb) return;
        if (!landLinked(from, pr[0], ca, ca) || !landLinked(to, pr[1], cb, cb)) return;
        if (da + db > d * 1.2 + 100000) return; // 너무 돌아가는 항로는 뺌
        out.ferries.push({ from: pr[0], to: pr[1], sea: f[2], car: f[3], state: f[4], why: f[5], da: da, db: db, s: (f[4] === 'stop' ? 1e7 : f[4] === 'ok' ? 0 : 60000) + da + db });
      });
    });
    out.ferries.sort(function (x, y) { return x.s - y.s; }); /* 가까운 4개 + 바로 그곳으로 가던 멈춘 항로(모르고 항구에 가지 않게) */
    out.ferries = out.ferries.filter(function (f, i) { return i < 4 || (f.state === 'stop' && f.db < 60000); });
    return out;
  }
  function hm(min) { return min < 60 ? min + '분' : Math.floor(min / 60) + '시간' + (min % 60 ? ' ' + (min % 60) + '분' : ''); }

  // ───────────────────────── 실제 길 시간 ─────────────────────────
  /** 코스에 실제 길 시간(초 배열: 출발→1→2→…→출발)을 넣어 시각을 다시 계산 */
  function applyLegs(course, legs, stay) {
    if (!course || !legs || legs.length !== course.stops.length + 1 || !legs.every(function (s) { return isFinite(s) && s >= 0; })) return false;
    var t = course.start.getTime(), extra = course.way === 'car' ? 3 : 0;
    course.stops.forEach(function (x, i) {
      x.min = Math.max(1, Math.round(legs[i] / 60) + extra); t += x.min * 60000; x.at = new Date(t);
      t += (x.kind === 'meal' ? stay.meal : stay.spot) * 60000;
    });
    course.backMin = Math.max(1, Math.round(legs[legs.length - 1] / 60) + extra); t += course.backMin * 60000;
    course.end = new Date(t); course.minutes = Math.round((t - course.start) / 60000); course.real = true;
    return true;
  }

  root.FSWorld = { COUNTRIES: COUNTRIES, PHRASES: PHRASES, PHRASE_KO: PHRASE_KO, FERRIES: FERRIES, PORT: PORT, countryAt: countryAt, countryOf: countryOf, PLACES: PLACES, placeOf: placeOf, nearPlace: nearPlace, twoPlaces: twoPlaces, MORE: MORE, setCities: setCities, localNow: localNow, airportsNear: airportsNear, landLinked: landLinked, planTrip: planTrip, hm: hm, applyLegs: applyLegs };
})(typeof window !== 'undefined' ? window : this);
