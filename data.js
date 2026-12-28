// HistoryEarthPrototype — 人類史データ（状態帯・転換点イベント・ビリヤード因果リンク）
// 横軸 = 時間（T）、次元1 = 地域（Region）、次元2 = 分野（Field）、次元3 = 色・因果距離

window.HISTORY_EARTH_DATA = (function () {
  const REGIONS = [
    { id: 'global',  label: 'アメリカ・世界',   short: '世界',   color: '#8b5cf6' },
    { id: 'europe',  label: 'ヨーロッパ',       short: '欧州',   color: '#4f86f7' },
    { id: 'mideast', label: '中東・地中海',     short: '中東',   color: '#10b981' },
    { id: 'india',   label: 'インド・南アジア', short: 'インド', color: '#f59e0b' },
    { id: 'china',   label: '中国・東アジア',   short: '東亜',   color: '#ef4444' },
    { id: 'japan',   label: '日本',             short: '日本',   color: '#ec4899' },
  ];

  const FIELDS = [
    { id: 'politics', label: '🏛️ 政治・国家・紛争', short: '政治',   color: '#ef4444' },
    { id: 'religion', label: '📖 宗教・思想・暦',   short: '宗教/暦', color: '#a855f7' },
    { id: 'science',  label: '📐 数学・科学',       short: '科学',   color: '#3b82f6' },
    { id: 'energy',   label: '🔥 資源・化学・動力', short: '資源',   color: '#f59e0b' },
    { id: 'tech',     label: '⚙️ 技術・交通・兵器', short: '技術',   color: '#10b981' },
    { id: 'info',     label: '📡 情報・IT・暮らし', short: '情報',   color: '#06b6d4' },
  ];

  const LINK_TYPES = {
    enable:   { label: '可能にした',       color: '#22c55e', dash: [] },
    need:     { label: '必要を生んだ',     color: '#f59e0b', dash: [] },
    spread:   { label: '広げた・加速した', color: '#38bdf8', dash: [] },
    conflict: { label: '対立・問題を生んだ', color: '#f43f5e', dash: [6, 4] },
    feedback: { label: '跳ね返った',       color: '#c084fc', dash: [3, 3] },
  };

  // =========================================================================
  // 1. 状態帯（Bands）：続いていた時代・王朝・インフラの「帯」
  //    帯の始まり・終わりが「歴史が動いた境目」になる
  // =========================================================================
  const BANDS = [
    // --- ヨーロッパ ---
    { id: 'b_greece',   name: '古代ギリシャ',       start: -800,  end: -146, region: 'europe',  field: 'politics', sub: 0, startReason: 'ポリス（都市国家）の形成と地中海交易の拡大', endReason: 'ローマの進出により属州化。ただし学問・哲学はローマとイスラム世界へ継承された' },
    { id: 'b_rome',     name: 'ローマ帝国',         start: -27,   end: 476,  region: 'europe',  field: 'politics', sub: 0, startReason: '地中海世界を統一し、道路網・法制度・通貨を標準化', endReason: 'ゲルマン人の移動と財政悪化で西ローマ滅亡。東はビザンツ帝国として続く' },
    { id: 'b_byzantine',name: 'ビザンツ帝国',       start: 395,   end: 1453, region: 'europe',  field: 'politics', sub: 1, startReason: 'ローマ帝国の東西分裂。コンスタンティノープルを拠点に東方を維持', endReason: 'オスマン帝国に陥落。これがヨーロッパの東方貿易遮断と大航海時代の引き金に' },
    { id: 'b_feudal',   name: 'フランク・封建欧州', start: 481,   end: 1500, region: 'europe',  field: 'politics', sub: 0, startReason: '西ローマ崩壊後、荘園とキリスト教会を軸にした分散社会が形成', endReason: '火薬・印刷・大航海により王権が強化され、近世の主権国家へ移行' },
    { id: 'b_britain',  name: '大英帝国・近代欧州', start: 1588,  end: 1945, region: 'europe',  field: 'politics', sub: 0, startReason: '海洋交易と産業革命で世界の工場・覇権国へ急拡大', endReason: '二度の世界大戦で疲弊し、植民地独立と冷戦の時代へ' },
    { id: 'b_eu',       name: 'EU・現代欧州',       start: 1957,  end: 2026, region: 'europe',  field: 'politics', sub: 0, startReason: '二度の大戦の反省から、石炭・鉄鋼の共同管理を起点に欧州統合へ', endReason: '現在も継続中（エネルギー・安全保障の再編に直面）' },

    // --- 中東・地中海 ---
    { id: 'b_meso',     name: 'メソポタミア文明',   start: -3500, end: -539, region: 'mideast', field: 'politics', sub: 0, startReason: 'チグリス・ユーフラテス川の灌漑農業から最古の都市国家が誕生', endReason: 'アケメネス朝ペルシアに統合。暦・60進法・文字は周辺文明へ広がった' },
    { id: 'b_egypt',    name: '古代エジプト',       start: -3100, end: -30,  region: 'mideast', field: 'politics', sub: 1, startReason: 'ナイル川の定期的な氾濫を測る太陽暦と測量技術で統一王国が成立', endReason: 'プトレマイオス朝の滅亡によりローマ帝国へ編入' },
    { id: 'b_persia',   name: 'ペルシア帝国',       start: -550,  end: 651,  region: 'mideast', field: 'politics', sub: 0, startReason: '駅伝制・通貨・寛容な統治で西アジアを統合（アケメネス朝〜ササン朝）', endReason: 'イスラム勢力の拡大によりササン朝滅亡' },
    { id: 'b_islam',    name: 'イスラム帝国',       start: 661,   end: 1258, region: 'mideast', field: 'politics', sub: 0, startReason: 'イスラム教の広がりとともに広大な交易・学術圏（知恵の館）を形成', endReason: 'モンゴル軍によるバグダード陥落でアッバース朝滅亡' },
    { id: 'b_ottoman',  name: 'オスマン帝国',       start: 1299,  end: 1922, region: 'mideast', field: 'politics', sub: 0, startReason: '小アジアから台頭し、東西交易の要衝と地中海・バルカンを支配', endReason: '第一次世界大戦の敗戦とトルコ革命で解体。現代中東の国境線の原点に' },
    { id: 'b_mideast_m',name: '現代中東・産油国',   start: 1923,  end: 2026, region: 'mideast', field: 'politics', sub: 0, startReason: 'オスマン解体後の国境線と石油資源の重要化が地域政治を規定', endReason: '現在もエネルギー・宗教・領土が交錯' },

    // --- インド ---
    { id: 'b_indus',    name: 'インダス・古代インド', start: -2600, end: 550, region: 'india',  field: 'politics', sub: 0, startReason: '計画都市からマウリヤ朝・グプタ朝へ。仏教とゼロ・十進法が開花', endReason: 'グプタ朝衰退後、地方王朝が分立' },
    { id: 'b_mughal',   name: 'ムガル帝国',         start: 1526,  end: 1858, region: 'india',  field: 'politics', sub: 0, startReason: '火器を活かした軍事力とイスラム・ヒンドゥー融合文化で繁栄。世界一の綿織物産地', endReason: 'イギリス東インド会社の進出とインド大反乱により滅亡' },
    { id: 'b_raj',      name: '英領インド',         start: 1858,  end: 1947, region: 'india',  field: 'politics', sub: 0, startReason: 'イギリスの綿工業・鉄道網の原料供給地および市場として直接統治', endReason: '独立運動と第二次大戦後の脱植民地化によりインド・パキスタン分離独立' },
    { id: 'b_india_m',  name: '現代インド',         start: 1947,  end: 2026, region: 'india',  field: 'politics', sub: 0, startReason: '民主国家として独立、のちに数学教育の強みを背景に世界的なIT大国へ', endReason: '世界最大の人口を抱え現在も成長中' },

    // --- 中国・東アジア ---
    { id: 'b_shang',    name: '殷・周・春秋戦国',   start: -1600, end: -221, region: 'china',  field: 'politics', sub: 0, startReason: '青銅器・甲骨文字から鉄製農具の普及へ。諸子百家が花開く', endReason: '秦による初の中国統一（度量衡・文字・貨幣の統一）' },
    { id: 'b_qinhan',   name: '秦・漢帝国',         start: -221,  end: 220,  region: 'china',  field: 'politics', sub: 0, startReason: '官僚制とシルクロード交易で東アジアの巨大帝国を確立。紙を発明', endReason: '豪族の台頭と黄巾の乱を経て三国時代へ分裂' },
    { id: 'b_suitang',  name: '隋・唐帝国',         start: 581,   end: 907,  region: 'china',  field: 'politics', sub: 0, startReason: '大運河と科挙で再統一。国際都市・長安の制度が日本・朝鮮へ波及', endReason: '節度使の反乱と黄巣の乱により解体' },
    { id: 'b_songyuan', name: '宋・元時代',         start: 960,   end: 1368, region: 'china',  field: 'politics', sub: 0, startReason: '活版印刷・羅針盤・火薬・紙幣が揃い、元（モンゴル）がユーラシアを直結', endReason: '紅巾の乱と明の建国により元は北方へ退却' },
    { id: 'b_mingqing', name: '明・清帝国',         start: 1368,  end: 1912, region: 'china',  field: 'politics', sub: 0, startReason: '銀経済と鄭和の大航海、清の最盛期には世界最大のGDPを誇った', endReason: 'アヘン戦争以後の西洋の衝撃と辛亥革命で2000年の皇帝制が終了' },
    { id: 'b_china_m',  name: '現代中国',           start: 1912,  end: 2026, region: 'china',  field: 'politics', sub: 0, startReason: '中華民国→中華人民共和国成立、改革開放で「世界の工場」かつAI大国へ', endReason: '現在も継続中' },

    // --- 日本 ---
    { id: 'b_jomon',    name: '縄文・弥生時代',     start: -3500, end: 300,  region: 'japan',  field: 'politics', sub: 0, startReason: '定住狩猟採集から大陸伝来の稲作・金属器へ転換', endReason: 'クニの統合が進み古墳・ヤマト政権へ' },
    { id: 'b_kodai_jp', name: '飛鳥・奈良・平安',   start: 593,   end: 1185, region: 'japan',  field: 'politics', sub: 0, startReason: '隋・唐の律令・仏教・暦を取り入れ中央集権国家を形成', endReason: '武士の台頭と源平合戦により鎌倉幕府へ' },
    { id: 'b_bushi',    name: '鎌倉・室町・戦国',   start: 1185,  end: 1603, region: 'japan',  field: 'politics', sub: 0, startReason: '武家政権の時代。後半は鉄砲伝来と大航海時代の波が到達', endReason: '関ヶ原の戦いを経て徳川家康が全国を安定化' },
    { id: 'b_edo',      name: '江戸幕府',           start: 1603,  end: 1868, region: 'japan',  field: 'politics', sub: 0, startReason: '260年の平和のもと、識字率・商業・和算・都市文化が高度に成熟', endReason: '黒船来航とペリーの衝撃から開国・明治維新へ' },
    { id: 'b_meiji',    name: '近代日本（明治〜戦前）', start: 1868, end: 1945, region: 'japan', field: 'politics', sub: 0, startReason: '鉄道・太陽暦・標準時・工業化を猛スピードで導入し近代国家へ', endReason: '第二次世界大戦の敗戦により体制が一新' },
    { id: 'b_japan_m',  name: '戦後・現代日本',     start: 1945,  end: 2026, region: 'japan',  field: 'politics', sub: 0, startReason: '平和憲法と自動車・電子機器・新幹線などの技術力で高度経済成長', endReason: '少子高齢化とデジタル・AI転換期' },

    // --- アメリカ・世界 ---
    { id: 'b_americas', name: 'マヤ・アステカ・インカ', start: -500, end: 1533, region: 'global', field: 'politics', sub: 0, startReason: '独自にトウモロコシ・ジャガイモ栽培と精密な暦・ゼロを発展', endReason: '大航海時代によるスペインの征服と旧大陸の感染症で崩壊。作物は世界へ拡散' },
    { id: 'b_usa',      name: 'アメリカ合衆国',     start: 1776,  end: 2026, region: 'global', field: 'politics', sub: 0, startReason: '独立革命と憲法で近代共和国を樹立。石油・自動車・IT・AIの中心地へ', endReason: '現在も継続中' },
    { id: 'b_coldwar',  name: '冷戦（米ソ対立）',   start: 1947,  end: 1991, region: 'global', field: 'politics', sub: 1, startReason: '第二次大戦後、資本主義陣営と社会主義陣営が核と宇宙開発で競争', endReason: 'ソ連崩壊で終結。軍事R&Dから生まれたGPSとネットが民生爆発へ' },

    // --- 分野別の長い「基盤の帯」（分野モード 90° で圧倒的に効く！） ---
    { id: 'b_cal_lunar',name: '太陰暦・不定時法の時代', start: -3000, end: 1582, region: 'mideast', field: 'religion', sub: 1, startReason: '月の満ち欠けと日の出・日の入りで暮らす自然な時間の時代', endReason: '天文学と遠洋航海・近代国家の要請で太陽暦・定時法へ移行' },
    { id: 'b_cal_std',  name: 'グレゴリオ暦・標準時の時代', start: 1582, end: 2026, region: 'global', field: 'religion', sub: 1, startReason: '教皇グレゴリウス13世の改暦から、19世紀の鉄道・電信を経て世界標準時へ', endReason: '現在は原子時計とGPSが10億分の1秒単位で地球を同期' },

    { id: 'b_en_bio',   name: '人力・畜力・水力の時代', start: -3500, end: 1769, region: 'global', field: 'energy', sub: 0, startReason: '筋肉・家畜・風車・水車・薪など地表の再生可能エネルギーが上限', endReason: '石炭と蒸気機関が「地下の化石エネルギー」を解放し、生産力の天井を突破' },
    { id: 'b_en_coal',  name: '石炭と蒸気の時代',   start: 1769,  end: 1910, region: 'europe', field: 'energy', sub: 0, startReason: 'ワットの蒸気機関と炭鉱が工場・鉄道・蒸気船を駆動', endReason: 'より熱量が高く扱いやすい石油・電力へ主役が交代' },
    { id: 'b_en_oil',   name: '石油と電力の時代',   start: 1859,  end: 2026, region: 'global', field: 'energy', sub: 1, startReason: '商業掘削・発電所・化学工業が自動車・航空・プラスチック社会を実現', endReason: '地球温暖化への危機感から脱炭素・再エネ転換が進行中' },

    { id: 'b_info_ms',  name: '手書き写本・文字の時代', start: -3200, end: 1450, region: 'mideast', field: 'info', sub: 0, startReason: '粘土板・パピルス・紙により知識が脳の外に保存可能に', endReason: '活版印刷の発明で複製コストが激減し、知識が大衆化' },
    { id: 'b_info_prt', name: '印刷とマスメディア', start: 1450,  end: 1969, region: 'europe', field: 'info', sub: 0, startReason: '本・新聞・電信・ラジオ・TVが国民国家と科学コミュニティを形成', endReason: 'コンピュータとパケット通信網が双方向デジタル時代を開く' },
    { id: 'b_info_net', name: 'デジタル・ネット・AI時代', start: 1969, end: 2026, region: 'global', field: 'info', sub: 0, startReason: 'ARPANETからWeb・スマホ・SNS・生成AIへ指数関数的に加速', endReason: '人類の知能と社会構造そのものを再編中' },
  ];

  // =========================================================================
  // 2. 代表的な転換点イベント（Events）
  //    tier: 1 = 超マクロでも見える / 2 = 中ズームで出現 / 3 = 近接ズームで出現
  // =========================================================================
  const EVENTS = [
    // --- 古代（BC3500〜AD650） ---
    {
      id: 'e_meso_time', year: -3000, displayYear: '前3000年頃', tier: 1,
      icon: '🌙', name: '60進法・7曜日・文字',
      region: 'mideast', field: 'science',
      tagline: '今の時計の「60分」と「月火水木…」の生まれ故郷',
      summary: 'メソポタミアで税の記録から楔形文字と60進法が生まれ、月の満ち欠けと7つの天体から1週間＝7日が定着した。',
      highlight: '朝スマホの時計を見るたび、5000年前のメソポタミアを使っている。'
    },
    {
      id: 'e_egypt_cal', year: -2700, displayYear: '前2700年頃', tier: 2,
      icon: '☀️', name: '太陽暦（1年365日）',
      region: 'mideast', field: 'religion',
      tagline: 'ナイルの氾濫を予測するために生まれた12ヶ月',
      summary: 'エジプトではシリウスの観測から1年を365日・12ヶ月とする太陽暦を整備。これがローマを経て今のカレンダーの原型になった。',
      highlight: '農業と天体観測が、現代のカレンダーの土台を作った。'
    },
    {
      id: 'e_judaism', year: -1200, displayYear: '前1200年頃', tier: 2,
      icon: '✡️', name: 'ユダヤ教の成立',
      region: 'mideast', field: 'religion',
      tagline: '唯一神の思想が、のちに世界の半分の価値観の源流に',
      summary: '唯一神ヤハウェを信仰するユダヤ教が成立。のちにキリスト教・イスラム教という二大世界宗教の母体となる。',
      highlight: '1200年後にキリスト教、さらに610年後にイスラム教へ枝分かれする。'
    },
    {
      id: 'e_iron', year: -1200, displayYear: '前1200年頃', tier: 2,
      icon: '⛏️', name: '鉄器と金属加工',
      region: 'mideast', field: 'energy',
      tagline: '農具も武器も一気に強くなり、帝国が巨大化',
      summary: 'ヒッタイトから鉄の精錬技術が拡散。青銅より硬く豊富に採れる鉄が農業生産と戦争の規模を劇的に変えた。',
      highlight: 'のちに鋼（はがね）のレールや蒸気機関のボイラーへつながる。'
    },
    {
      id: 'e_pythagoras', year: -530, displayYear: '前530年頃', tier: 2,
      icon: '📐', name: 'ギリシャ数学・幾何学',
      region: 'europe', field: 'science',
      tagline: '「測る道具」だった数学が「証明する学問」へ',
      summary: 'エジプト・バビロニアの実用計算をギリシャが論理証明（ピタゴラス・ユークリッド）へ昇華。自然を数式で捉える礎になった。',
      highlight: 'イスラム世界経由でルネサンス欧州に逆輸入され科学革命を起こす。'
    },
    {
      id: 'e_christianity', year: 30, displayYear: '1世紀', tier: 1,
      icon: '✝️', name: 'キリスト教の誕生',
      region: 'mideast', field: 'religion',
      tagline: 'ローマ帝国の道路網に乗って世界宗教へ',
      summary: 'ユダヤ教を母体に誕生。ローマ帝国の国教化により中世ヨーロッパの社会・学問・暦（西暦）を形づくった。',
      highlight: 'ローマの「道路と平和」というインフラが宗教の伝播を加速した。'
    },
    {
      id: 'e_paper', year: 105, displayYear: '105年', tier: 2,
      icon: '📜', name: '紙の発明（蔡倫）',
      region: 'china', field: 'info',
      tagline: '軽くて安い記録メディアが知識の保存コストを激減',
      summary: '後漢で製紙法が改良。タラス河畔の戦いを経てイスラム世界へ、さらにヨーロッパへ伝わり、後の活版印刷の前提条件になった。',
      highlight: '戦争（タラス河畔の戦い）が結果的に「紙の技術」を西へ運んだ。'
    },
    {
      id: 'e_zero', year: 500, displayYear: '5〜6世紀', tier: 2,
      icon: '0️⃣', name: 'ゼロと十進位取り記数法',
      region: 'india', field: 'science',
      tagline: '「何もない」を数字にしたら計算力が爆発した',
      summary: 'インドで「0」と位取り記数法が確立。アラビア数字としてイスラム世界から欧州へ伝わり、筆算・商業・科学計算を劇的に高速化した。',
      highlight: 'ローマ数字（MMXXVI）のままだと現代の金融もコンピュータも作れない。'
    },
    {
      id: 'e_islam', year: 610, displayYear: '610年', tier: 1,
      icon: '☪️', name: 'イスラム教の誕生',
      region: 'mideast', field: 'religion',
      tagline: '商業と学問を重んじる巨大な国際ネットワーク',
      summary: 'ムハンマドへの啓示から成立。アッバース朝の「知恵の館」でギリシャ・インド・中国の知識が翻訳・融合された。',
      highlight: 'ユーラシアの真ん中で東西の知識をつなぐ巨大ハブになった。'
    },
    {
      id: 'e_algebra', year: 820, displayYear: '820年頃', tier: 3,
      icon: '🧮', name: '代数学とアルゴリズム',
      region: 'mideast', field: 'science',
      tagline: 'フワーリズミーの名が「アルゴリズム」の語源に',
      summary: 'バグダードの学者フワーリズミーがインド数字と方程式の解法を体系化。計算手順（Algorithm）という発想が世界へ広まった。',
      highlight: '現代プログラミングの「アルゴリズム」は9世紀バグダードの数学者由来。'
    },
    {
      id: 'e_compass_gunpowder', year: 1050, displayYear: '11世紀', tier: 2,
      icon: '🧭', name: '羅針盤・火薬（宋）',
      region: 'china', field: 'tech',
      tagline: '中国の発明がユーラシアを越えて世界史をひっくり返す',
      summary: '宋代に磁気羅針盤が航海に使われ、火薬が兵器化。モンゴル帝国の交通網とイスラム商人を通じてヨーロッパへ伝わった。',
      highlight: '羅針盤は「大航海時代」、火薬は「封建騎士の終焉」を引き起こした。'
    },

    // --- 中世〜近世（1200〜1750） ---
    {
      id: 'e_mongol', year: 1206, displayYear: '1206年〜', tier: 2,
      icon: '🐎', name: 'モンゴル帝国と東西直結',
      region: 'china', field: 'politics',
      tagline: 'ユーラシア最速の駅伝網が技術もペストも運んだ',
      summary: 'ユーラシア大陸の大半を統合（パクス・モンゴリカ）。火薬・羅針盤・印刷技術が西へ伝わる一方、黒死病（ペスト）も欧州へ到達した。',
      highlight: '交易の高速化は「知識の爆発」と「パンデミック」を同時に運ぶ。'
    },
    {
      id: 'e_printing', year: 1450, displayYear: '1450年頃', tier: 1,
      icon: '🖨️', name: '活版印刷（グーテンベルク）',
      region: 'europe', field: 'info',
      tagline: '人類初の情報革命。本が誰の手にも届く時代に',
      summary: '紙・金属活字・ぶどう圧搾機の組み合わせで書籍を大量生産。宗教改革、科学論文の共有、識字率向上を一気に加速した。',
      highlight: '「紙（中国）×金属加工×圧搾機」という異分野合流の典型。'
    },
    {
      id: 'e_constantinople', year: 1453, displayYear: '1453年', tier: 2,
      icon: '🏰', name: 'コンスタンティノープル陥落',
      region: 'mideast', field: 'politics',
      tagline: '陸と地中海の香辛料ルートが塞がり、欧州が海へ出る',
      summary: 'オスマン帝国がビザンツ帝国を滅ぼし東方貿易を掌握。香辛料の高騰が、スペイン・ポルトガルを新航路開拓へ駆り立てた。',
      highlight: '帯の「終わり」が、まったく別の地域で「大航海時代」の始まりを生んだ。'
    },
    {
      id: 'e_discovery', year: 1492, displayYear: '1492年〜', tier: 1,
      icon: '⛵', name: '大航海時代・世界の一体化',
      region: 'europe', field: 'tech',
      tagline: 'コロンブス交換で食卓・人口・世界経済が激変',
      summary: '羅針盤・帆船・天体観測で欧州がアメリカ大陸とインド航路へ到達。ジャガイモ・トウモロコシ・銀・綿花・奴隷貿易が地球規模で動き出した。',
      highlight: '南米のジャガイモが欧州の飢饉を減らし、人口爆発の土台になった。'
    },
    {
      id: 'e_cotton', year: 1600, displayYear: '17世紀', tier: 2,
      icon: '👕', name: '綿織物の世界ブーム',
      region: 'india', field: 'energy',
      tagline: '軽くて洗えるインド綿が、産業革命の最大の引き金に',
      summary: 'インド産キャリコ（綿布）が欧州で大流行。自国で大量生産したいイギリスが紡績の機械化に挑み、アメリカ南部の綿花プランテーション需要を生んだ。',
      highlight: '「服の素材」が、機械化・奴隷制・工場制度を連鎖的に引き起こした。'
    },
    {
      id: 'e_logarithm', year: 1614, displayYear: '1614年', tier: 3,
      icon: '📊', name: '対数・負の数の実用化',
      region: 'europe', field: 'science',
      tagline: '天文学と遠洋航海の「計算地獄」を救った数学ハック',
      summary: 'ネイピアが対数を発明し、巨大な掛け算を足し算に変換。天体観測と航海計算の寿命を2倍にしたと言われ、複式簿記や国債など近代金融とも結びついた。',
      highlight: '「遠洋航海したい」という現場の悩みが数学のブレークスルーを呼んだ。'
    },
    {
      id: 'e_newton', year: 1687, displayYear: '1687年', tier: 1,
      icon: '🍎', name: 'ニュートン力学・微積分',
      region: 'europe', field: 'science',
      tagline: '「動く世界」を数式で予測できるようになった瞬間',
      summary: '『プリンキピア』で万有引力と運動法則・微積分を確立。天体の運行から振り子時計・歯車・砲弾・機械設計まで計算可能になった。',
      highlight: '科学革命の頂点。ここから機械工学と近代物理学が走り出す。'
    },

    // --- 産業革命〜19世紀（ビリヤード大衝突ゾーン！） ---
    {
      id: 'e_steam', year: 1769, displayYear: '1769年', tier: 1,
      icon: '🚂', name: '蒸気機関（ワット改良）',
      region: 'europe', field: 'energy',
      tagline: '「炭鉱の排水ポンプ」から始まった人類の動力革命',
      summary: 'イギリスの炭鉱で地下水を汲み上げるニーズから改良。石炭の熱を回転運動に変え、紡績工場・鉄道・蒸気船の心臓になった。',
      highlight: '石炭を掘るために作った機械が、さらに石炭を運ぶ鉄道を生む自己増幅ループ！'
    },
    {
      id: 'e_jacquard', year: 1804, displayYear: '1804年', tier: 3,
      icon: '🧵', name: 'ジャカード織機（パンチカード）',
      region: 'europe', field: 'info',
      tagline: 'なんと「織物の柄」がプログラムの原点だった！',
      summary: '穴あきカードで複雑な織柄を自動制御。この「穴のあり／なしで機械に命令する」仕組みが、後の統計機（IBM）や初期コンピュータの設計へ直結した。',
      highlight: '綿織物（服）とコンピュータ（IT）が、穴あきカード1枚で繋がっている。'
    },
    {
      id: 'e_railway', year: 1825, displayYear: '1825年〜', tier: 1,
      icon: '🚆', name: '鉄道の誕生と拡大',
      region: 'europe', field: 'tech',
      tagline: '「距離」だけでなく「時間の感じ方」まで変えた発明',
      summary: '蒸気機関×鋼レールで陸上の高速大量輸送を実現。都市ごとにバラバラだった太陽時では列車が衝突するため、「標準時」の必要性を生んだ。',
      highlight: '鉄道はモノだけでなく「全国共通の時計」を運んだ。'
    },
    {
      id: 'e_telegraph', year: 1837, displayYear: '1837年〜', tier: 2,
      icon: '⚡', name: '電信と電磁気学',
      region: 'europe', field: 'info',
      tagline: '史上初めて「情報」が人間や馬より速く移動した',
      summary: '電気と磁気の研究からモールス電信が実用化。鉄道線路沿いに電線が張られ、天文台の正確な時刻を瞬時に駅へ送れるようになった。',
      highlight: '交通（鉄道）と通信（電信）がタッグを組んで地球を縮めた。'
    },
    {
      id: 'e_oil', year: 1859, displayYear: '1859年', tier: 1,
      icon: '🛢️', name: '石油の商業採掘・化学工業',
      region: 'global', field: 'energy',
      tagline: 'ランプの油から、20世紀の世界政治を動かす血液へ',
      summary: '米国ペンシルベニアで石油井戸の掘削に成功。有機化学の発展と合わさり、ガソリン・合成ゴム（タイヤ）・プラスチックを生み出した。',
      highlight: '石油×化学分子→ガソリン＆タイヤ。自動車と中東地政学の引き金。'
    },
    {
      id: 'e_meiji', year: 1868, displayYear: '1868年', tier: 2,
      icon: '🏯', name: '明治維新',
      region: 'japan', field: 'politics',
      tagline: '江戸の帯が終わり、西洋のOSを丸ごと取り込む大転換',
      summary: '開国の衝撃から新政府が誕生。鉄道・電信・太陽暦・標準時・学校教育をわずか20年で一気に導入し、東アジアの力関係を塗り替えた。',
      highlight: '政治の帯の境目と同時に、暦・交通・産業の帯も一斉に切り替わる。'
    },
    {
      id: 'e_electricity', year: 1879, displayYear: '1879〜1882年', tier: 2,
      icon: '💡', name: '電球と発電所（電力網）',
      region: 'global', field: 'energy',
      tagline: '夜を昼に変え、家庭と工場のすべてを電化',
      summary: 'エジソン・テスラらの電化により、エネルギーを電線で瞬時に分配可能に。夜間の労働・学習、モーター、後の電子回路の前提になった。',
      highlight: '「電気」という共通電源が、20世紀のあらゆる家電とITの土台。'
    },
    {
      id: 'e_car', year: 1886, displayYear: '1886年〜', tier: 1,
      icon: '🚗', name: '自動車の発明と量産',
      region: 'europe', field: 'tech',
      tagline: '石油×化学（タイヤ）×歯車（力学）×鋼鉄の合流点！',
      summary: 'ベンツのガソリン車からフォードの大量生産へ。道路網・郊外住宅・石油需要を爆発させ、同時に大気汚染と温暖化の主要因にもなった。',
      highlight: 'いろいろ年表.drawioで最も多くの矢印が集まっていた「異分野合流の象徴」。'
    },
    {
      id: 'e_fertilizer', year: 1909, displayYear: '1909年', tier: 2,
      icon: '🌾', name: 'ハーバー・ボッシュ法（化学肥料）',
      region: 'europe', field: 'energy',
      tagline: '「空気からパンを作る」技術が世界人口を80億へ',
      summary: '空気中の窒素からアンモニアを合成。化学肥料で食料生産が激増した一方、同じ技術が火薬（爆薬）の大量生産にも使われ第一次大戦を長期化させた。',
      highlight: '1つの化学発見が「人類の満腹」と「総力戦の爆薬」の両方を生んだ。'
    },

    // --- 20世紀〜現代（1914〜2026） ---
    {
      id: 'e_ww', year: 1914, displayYear: '1914〜1945年', tier: 1,
      icon: '⚔️', name: '二つの世界大戦と近代兵器',
      region: 'europe', field: 'politics',
      tagline: '産業革命の科学技術が、戦車・戦闘機・暗号解読へ総動員',
      summary: '鉄道・石油・化学・航空が総力戦に投入され未曾有の惨禍に。欧州の覇権とオスマン帝国が終わり、米ソ二極の冷戦と国連体制が生まれた。',
      highlight: '戦争の極限ニーズが、皮肉にも計算機・レーダー・原子力を急加速させた。'
    },
    {
      id: 'e_nuclear', year: 1945, displayYear: '1945年', tier: 2,
      icon: '☢️', name: '核兵器と原子力',
      region: 'global', field: 'tech',
      tagline: '物理学（E=mc²）が戦争のルールそのものを変えた',
      summary: '量子力学と相対性理論の成果が核兵器として結実。広島・長崎への投下を経て、冷戦期の「核抑止」と現代の安全保障を規定し続けている。',
      highlight: '基礎科学の発見が、わずか数十年で地球規模の政治の前提になった。'
    },
    {
      id: 'e_transistor', year: 1947, displayYear: '1947年', tier: 1,
      icon: '🔌', name: 'トランジスタ・半導体の発明',
      region: 'global', field: 'tech',
      tagline: '電気のスイッチを極小化。デジタル文明の心臓部',
      summary: 'ベル研究所で量子力学を応用し発明。真空管を置き換え、集積回路（IC）へ進化することでコンピュータを部屋サイズから手のひらサイズにした。',
      highlight: '数学（0と1）×電気回路×量子力学が、この小さな石の中で合流した。'
    },
    {
      id: 'e_computer', year: 1946, displayYear: '1946〜1960s', tier: 2,
      icon: '💻', name: '電子コンピュータの誕生',
      region: 'global', field: 'info',
      tagline: '計算の自動化が、科学・金融・宇宙開発の限界を突破',
      summary: '弾道計算や暗号解読の要請＋パンチカードの系譜＋トランジスタが合流。のちにパーソナルコンピュータとして個人の机へ降りてきた。',
      highlight: '「織機のカード」「代数学」「戦争の計算」が1台の機械に集結した。'
    },
    {
      id: 'e_gps_space', year: 1969, displayYear: '1969〜1978年', tier: 2,
      icon: '🛰️', name: '宇宙開発とGPS・インターネット',
      region: 'global', field: 'info',
      tagline: '冷戦の軍事技術が、今の日常インフラになった',
      summary: '核攻撃に耐える分散通信網（ARPANET）と軍事測位衛星（GPS・相対性理論の補正が必須！）が誕生。冷戦終結後に民間開放され世界を変えた。',
      highlight: 'Googleマップがズレないのは、アインシュタインの相対性理論で衛星の時計を補正しているから！'
    },
    {
      id: 'e_warming', year: 1988, displayYear: '1988年〜現在', tier: 2,
      icon: '🌍', name: '地球温暖化の顕在化',
      region: 'global', field: 'energy',
      tagline: '石炭と石油がもたらした繁栄の、地球規模の跳ね返り',
      summary: 'IPCC設立以降、化石燃料によるCO2増加と気候変動が人類共通の課題に。再エネ・EV・国際協調へと社会システムが再設計を迫られている。',
      highlight: '産業革命（1769年）のビリヤードの玉が、200年越しに地球環境へ跳ね返ってきた。'
    },
    {
      id: 'e_smartphone', year: 2007, displayYear: '2007年', tier: 1,
      icon: '📱', name: 'スマートフォンの登場',
      region: 'global', field: 'info',
      tagline: '5000年の人類史が全部詰まった手のひらの箱',
      summary: '半導体・無線通信・GPS・電池・タッチパネル・インターネットが合体。世界中の誰もが「図書館・時計・地図・カメラ・放送局」を持ち歩く時代へ。',
      highlight: 'メソポタミアの60進法も、ニュートンも、冷戦の衛星も、全部ポケットの中にある。'
    },
    {
      id: 'e_sns', year: 2010, displayYear: '2010年代', tier: 2,
      icon: '💬', name: 'SNSと常時接続社会',
      region: 'global', field: 'info',
      tagline: '個人が世界へ発信できる一方、情報戦と分断も加速',
      summary: 'スマホ×高速通信でYouTube・X・LINE等が爆発。知識や共感の共有が瞬時になる一方、世論形成・選挙・紛争のあり方も一変した。',
      highlight: '活版印刷から560年、今度は「全員が印刷機を持つ」時代になった。'
    },
    {
      id: 'e_conflicts', year: 2022, displayYear: '2020年代', tier: 2,
      icon: '🕊️', name: '現代の地域紛争（欧州・中東）',
      region: 'mideast', field: 'politics',
      tagline: '古代の宗教・近代の国境・現代の兵器とSNSが交差する現場',
      summary: 'ウクライナ情勢や中東紛争は、冷戦後の秩序・オスマン解体後の国境・宗教的聖地・エネルギー依存・ドローンやSNS情報戦が何重にも絡み合っている。',
      highlight: '今日のニュースの裏には、数百〜数千年前の「帯の境目」が生きている。'
    },
    {
      id: 'e_ai', year: 2023, displayYear: '2023〜2026年', tier: 1,
      icon: '🤖', name: '生成AIの社会実装',
      region: 'global', field: 'info',
      tagline: '確率・統計×膨大なデータ×半導体が「知性」を拡張する',
      summary: '数学（線形代数・確率・微積分）と超並列半導体、インターネット上の人類の全テキストが合流し、言語・科学・教育・労働の前提を書き換えつつある。',
      highlight: '代数学から1200年、紙と印刷が蓄えた人類の言葉をAIが読み解く時代へ。'
    },
  ];

  // =========================================================================
  // 3. ビリヤード・リンク（Links）：異分野・異時代をつなぐ因果の玉突き
  // =========================================================================
  const LINKS = [
    // 古代の暦・数学・宗教ネットワーク
    { from: 'e_meso_time',  to: 'e_pythagoras', type: 'enable', verb: '実用計算を伝えた', note: 'バビロニアの高度な計算・天文学がギリシャの論証数学の土台に' },
    { from: 'e_egypt_cal',  to: 'e_pythagoras', type: 'enable', verb: '測量術を伝えた',   note: 'ナイル氾濫後の土地測量（ジオメトリー）が幾何学の語源になった' },
    { from: 'e_judaism',    to: 'e_christianity', type: 'enable', verb: '唯一神の母体',   note: 'ユダヤ教の聖典と預言者の伝統からキリスト教が誕生' },
    { from: 'e_christianity', to: 'e_islam',    type: 'enable', verb: '啓典の系譜',       note: '同じ唯一神の系譜として610年にイスラム教が成立' },
    { from: 'e_pythagoras', to: 'e_algebra',    type: 'enable', verb: '古典を翻訳・継承', note: 'イスラム帝国の「知恵の館」でギリシャ数学がアラビア語に翻訳された' },
    { from: 'e_zero',       to: 'e_algebra',    type: 'enable', verb: '0と十進法を提供',  note: 'インドのゼロと位取り記数法がアラビア代数学と筆算を完成させた' },
    { from: 'e_islam',      to: 'e_algebra',    type: 'spread', verb: '知恵の館で融合',   note: 'イスラム世界の国際交易網がインド・ギリシャ・中国の知を1箇所に集めた' },
    { from: 'e_paper',      to: 'e_algebra',    type: 'enable', verb: '安価な記録媒体',   note: '紙がイスラム世界へ伝わり、膨大な翻訳書と計算書が流通できた' },
    { from: 'e_paper',      to: 'e_printing',   type: 'enable', verb: '印刷の土台',       note: '羊皮紙より圧倒的に安い「紙」があったから活版印刷が爆発的に広まった' },
    { from: 'e_iron',       to: 'e_printing',   type: 'enable', verb: '金属活字の技術',   note: '精密な金属鋳造技術が丈夫な活字の量産を可能にした' },

    // 東西交流・大航海・科学革命
    { from: 'e_compass_gunpowder', to: 'e_mongol', type: 'enable', verb: '軍事と交通',    note: '宋代の火薬・技術がモンゴル帝国を通じてユーラシア全域へ拡散' },
    { from: 'e_mongol',     to: 'e_discovery',  type: 'spread', verb: '羅針盤と東方への憧れ', note: 'マルコ・ポーロの記録と羅針盤の伝来がヨーロッパの外洋進出を刺激' },
    { from: 'e_compass_gunpowder', to: 'e_discovery', type: 'enable', verb: '外洋航海の目', note: '羅針盤が陸の見えない大洋での針路維持を可能にした' },
    { from: 'e_constantinople', to: 'e_discovery', type: 'need', verb: '新航路の切実な必要', note: 'オスマン帝国による東方貿易路の掌握が、西回り・南回り航路開拓を促した' },
    { from: 'e_printing',   to: 'e_newton',     type: 'spread', verb: '科学知識を共有',   note: '印刷本により各地の観測データや数式を科学者同士が検証できるようになった' },
    { from: 'e_algebra',    to: 'e_logarithm',  type: 'enable', verb: '記号計算の土台',   note: 'アラビア数字と代数が複雑な数値計算と対数表の発明を支えた' },
    { from: 'e_discovery',  to: 'e_logarithm',  type: 'need',   verb: '航海計算の需要',   note: '遠洋航海と天体観測の膨大な乗算を高速化する必要が対数を生んだ' },
    { from: 'e_logarithm',  to: 'e_newton',     type: 'enable', verb: '解析計算の武器',   note: '対数・座標幾何の発展がニュートンの微積分・力学の完成を後押し' },
    { from: 'e_discovery',  to: 'e_cotton',     type: 'spread', verb: '世界貿易網を形成', note: 'インド航路とアメリカ大陸の結合が綿織物と綿花栽培を地球規模にした' },

    // 産業革命・綿花・鉄道・時計のビリヤード！
    { from: 'e_cotton',     to: 'e_steam',      type: 'need',   verb: '大量生産の動力需要', note: 'インド綿に対抗するための紡績工場が安定した大出力動力を求めた' },
    { from: 'e_cotton',     to: 'e_jacquard',   type: 'need',   verb: '織柄の自動化需要', note: '複雑な織物を熟練工なしで速く織るためにパンチカード織機が誕生' },
    { from: 'e_iron',       to: 'e_steam',      type: 'enable', verb: '高圧ボイラー素材', note: '製鉄・金属加工の進歩が高圧蒸気に耐えるシリンダーを可能にした' },
    { from: 'e_newton',     to: 'e_steam',      type: 'enable', verb: '力学と熱の理解',   note: '大気圧や運動法則の科学的理解が蒸気機関の効率を飛躍的に高めた' },
    { from: 'e_steam',      to: 'e_railway',    type: 'enable', verb: '自走する蒸気機関', note: '蒸気機関を車輪に乗せ、鉄のレール上を走らせることで鉄道が誕生' },
    { from: 'e_iron',       to: 'e_railway',    type: 'enable', verb: '鋼鉄のレール',     note: '重い機関車を支える鉄・鋼の大量生産が全国鉄道網を可能にした' },
    { from: 'e_railway',    to: 'e_steam',      type: 'feedback', verb: '石炭輸送を加速', note: '鉄道が石炭を安く運べるようになり、さらに蒸気工場が増える循環に' },
    { from: 'e_railway',    to: 'e_telegraph',  type: 'spread', verb: '線路沿いに電線敷設', note: '鉄道の安全運行のため線路に沿って電信網が一気に全国へ広がった' },

    // 日本の近代化
    { from: 'e_railway',    to: 'e_meiji',      type: 'spread', verb: '西洋近代化の衝撃', note: '蒸気船・鉄道を擁する欧米列強の圧力が幕末の開国と明治維新を促した' },
    { from: 'e_meiji',      to: 'e_ww',         type: 'conflict', verb: '列強との競争へ', note: '急速な工業化・近代化を遂げた日本が、20世紀の列強競争と大戦へ組み込まれる' },

    // 自動車・石油・化学・温暖化ルート（いろいろ年表.drawio の花形！）
    { from: 'e_oil',        to: 'e_car',        type: 'enable', verb: '高密度燃料＆タイヤ', note: 'ガソリンと化学合成のゴムタイヤが軽量・高出力の自動車を実現' },
    { from: 'e_newton',     to: 'e_car',        type: 'enable', verb: '歯車・機械力学',   note: '力学と精密な歯車・内燃機関の設計が自動車の駆動系を支えた' },
    { from: 'e_iron',       to: 'e_car',        type: 'enable', verb: '車体とエンジン鋼', note: '安価な鋼鉄の量産が一般市民でも買える自動車を実現した' },
    { from: 'e_car',        to: 'e_oil',        type: 'feedback', verb: '石油需要が爆発', note: '自動車の普及が石油を20世紀最大の戦略資源へ押し上げた' },
    { from: 'e_steam',      to: 'e_warming',    type: 'conflict', verb: '石炭CO2の蓄積開始', note: '産業革命以来の化石燃料の大量燃焼が大気中CO2濃度を押し上げた' },
    { from: 'e_car',        to: 'e_warming',    type: 'conflict', verb: '排気と化石燃料依存', note: '世界中の道路・自動車社会が温暖化を加速させ、脱炭素への転換を迫る' },
    { from: 'e_oil',        to: 'e_fertilizer', type: 'enable', verb: '高圧化学工業の発達', note: '化学工学と化石燃料エネルギーが空気からの窒素固定（化学肥料）を可能に' },
    { from: 'e_fertilizer', to: 'e_ww',         type: 'conflict', verb: '爆薬の大量供給', note: 'アンモニア合成技術が火薬原料にも転用され、総力戦を長期化させた' },

    // 戦争・核・現代紛争
    { from: 'e_railway',    to: 'e_ww',         type: 'conflict', verb: '総力戦の動員網',   note: '鉄道網が数百万の兵士と物資を国境へ瞬時に送り込む近代戦を可能にした' },
    { from: 'e_car',        to: 'e_ww',         type: 'conflict', verb: '戦車・機械化部隊', note: '内燃機関と石油が戦車・戦闘機を生み、戦争の破壊力を桁違いに高めた' },
    { from: 'e_ww',         to: 'e_nuclear',    type: 'need',   verb: '極限の兵器開発競争', note: '第二次大戦のマンハッタン計画が原子核物理学を核兵器へ結実させた' },
    { from: 'e_ww',         to: 'e_conflicts',  type: 'conflict', verb: '中東・欧州の国境線', note: 'オスマン解体と大戦・冷戦後の秩序の歪みが現代の紛争の遠因に残る' },
    { from: 'e_judaism',    to: 'e_conflicts',  type: 'conflict', verb: '聖地と歴史的アイデンティティ', note: '数千年にわたる宗教・聖地の記憶が現代の中東政治にも深く影響している' },
    { from: 'e_oil',        to: 'e_conflicts',  type: 'conflict', verb: 'エネルギー地政学', note: '石油・天然ガスへの依存が中東や欧州の国際緊張と直結している' },

    // 数学・電気・半導体・冷戦 → スマホ・SNS・AI ルート！
    { from: 'e_telegraph',  to: 'e_electricity', type: 'enable', verb: '電気工学の実用化', note: '電池・電線・電磁石の応用が発電機と電力網へ発展した' },
    { from: 'e_electricity',to: 'e_transistor',  type: 'enable', verb: '電子回路の基盤',   note: '安定した電力と電子工学の発達が半導体デバイス研究を支えた' },
    { from: 'e_algebra',    to: 'e_computer',   type: 'enable', verb: 'アルゴリズムと論理', note: '計算手順を記号で書く発想がプログラム内蔵方式のコンピュータへ結実' },
    { from: 'e_jacquard',   to: 'e_computer',   type: 'enable', verb: 'パンチカード入力', note: '織機の穴あきカードが、データ処理機と初期コンピュータの記憶・命令方式に' },
    { from: 'e_ww',         to: 'e_computer',   type: 'need',   verb: '暗号解読・弾道計算', note: '戦争中の膨大な計算需要が電子計算機（ENIAC・チューリング）を急成長させた' },
    { from: 'e_transistor', to: 'e_computer',   type: 'enable', verb: '小型化と超高速化', note: 'トランジスタとICがコンピュータを巨大機械から手のひらサイズへ進化させた' },
    { from: 'e_nuclear',    to: 'e_gps_space',  type: 'need',   verb: '冷戦の宇宙・耐核通信', note: '核抑止の冷戦競争が人工衛星・GPS・核攻撃に耐える分散網（ARPANET）を生んだ' },
    { from: 'e_computer',   to: 'e_gps_space',  type: 'enable', verb: 'パケット通信と軌道計算', note: 'コンピュータ同士を繋ぐ技術がインターネットと衛星制御を実現' },
    { from: 'e_newton',     to: 'e_gps_space',  type: 'enable', verb: '衛星軌道と物理法則', note: '万有引力による軌道計算＋相対性理論の時刻補正がGPS精度を支える' },
    { from: 'e_transistor', to: 'e_smartphone', type: 'enable', verb: '超微細チップ',     note: '数十億個のトランジスタを1cm角に詰め込むことでスマホが成立' },
    { from: 'e_computer',   to: 'e_smartphone', type: 'enable', verb: 'OSとアプリ基盤',   note: 'PCで成熟したOS・UI・ソフトウェア資産がポケットに収まった' },
    { from: 'e_gps_space',  to: 'e_smartphone', type: 'enable', verb: '常時ネット＆現在地', note: 'インターネットとGPS衛星がスマホを「世界と繋がる魔法の板」に変えた' },
    { from: 'e_smartphone', to: 'e_sns',        type: 'spread', verb: 'いつでも撮影・投稿', note: '全員がカメラとネットを持ち歩いたことでSNSが社会インフラ化' },
    { from: 'e_sns',        to: 'e_conflicts',  type: 'conflict', verb: '情報戦と世論分断', note: '戦場の映像やプロパガンダが瞬時に世界中へ拡散される時代になった' },
    { from: 'e_computer',   to: 'e_ai',         type: 'enable', verb: '超並列GPU計算',    note: '半導体の計算力爆発がディープラーニングの学習を現実にした' },
    { from: 'e_sns',        to: 'e_ai',         type: 'enable', verb: '膨大な言語データ', note: 'インターネット上に蓄積された人類の文章と知識が生成AIの学習源になった' },
    { from: 'e_newton',     to: 'e_ai',         type: 'enable', verb: '微積分（勾配降下法）', note: '生成AIが誤差を減らして賢くなる学習の心臓部は17世紀の「微分」そのもの！' },
    { from: 'e_printing',   to: 'e_sns',        type: 'spread', verb: '情報拡散の系譜',   note: '印刷機で始まった「知識の大衆化」がSNSで全員発信の時代へ到達' },
  ];

  // =========================================================================
  // 4. 探索の入口プリセット（強制ではなく「どこから飛び回ろう？」のジャンプ台）
  // =========================================================================
  const PRESETS = [
    { id: 'overview', label: '🌍 人類史全体',      start: -3500, end: 2026, roll: 0,  select: null,            hint: 'ホイールで好きな時代へズーム！上のスライダーで地域↔分野を回せます' },
    { id: 'car',      label: '🚗 車の合流点',      start: 1650,  end: 2026, roll: 90, select: 'e_car',           hint: '石油×化学×力学×製鉄が合流し、温暖化へ跳ね返る連鎖' },
    { id: 'phone',    label: '📱 スマホのルーツ',  start: 1800,  end: 2026, roll: 90, select: 'e_smartphone',    hint: '半導体・冷戦GPS・コンピュータ・電気の合流点を辿る' },
    { id: 'cotton_ai',label: '🧵 綿花 → AI',       start: 1550,  end: 2026, roll: 90, path: ['e_cotton', 'e_ai'], hint: '一見無関係な「綿の服」と「生成AI」がパンチカード経由で繋がる！' },
  ];

  // =========================================================================
  // 5. 深掘りヒント（Wikipedia/YouTube検索語＋オフライン時の因果ステップ）
  //    未登録のイベント・リンクは ui.js / deepdive.js 側で自動生成する
  // =========================================================================
  const DEEP_DIVE_HINTS = {
    links: {
      'e_telegraph->e_electricity': {
        steps: [
          '電信の普及により、電池・電線・絶縁・電磁石の実用技術が社会インフラとして整った。',
          'ファラデーらの電磁誘導の発見が、電気を大量に生み出す発電機（ダイナモ）へ発展した。',
          '「信号を送る電気」が「都市を照らし機械を回す電気」へと転用され、中央発電所と電力網が生まれた。',
        ],
        questions: ['なぜ約40年もかかった？', 'ファラデーの役割は？'],
        wikiQuery: '白熱電球 発電機',
        ytQuery: '電信 発電機 エジソン テスラ 歴史',
      },
      'e_electricity->e_transistor': {
        steps: [
          '電力網の広がりによって、家庭や工場・研究所で安定した電力をいつでも使える環境が整った。',
          'エジソンの白熱電球研究で見つかった熱電子放出から、信号を増幅・制御する真空管が生まれた。',
          '大きく壊れやすく発熱する真空管の弱点を克服するため、量子力学を応用した半導体トランジスタが発明された。',
        ],
        questions: ['電球と真空管の関係は？', 'なぜベル研で誕生した？'],
        wikiQuery: 'エジソン効果 真空管 トランジスタ',
        ytQuery: '真空管 トランジスタ 発明 歴史',
      },
      'e_oil->e_car': {
        steps: [
          'ランプ用だった原油の分留技術が進み、高エネルギー密度のガソリンが大量に得られるようになった。',
          '石油化学と有機化学の発達で、路面衝撃を受け止めるゴムタイヤや潤滑油の実用化が進んだ。',
          '内燃機関にガソリンとタイヤを組み合わせたことで、馬車や鉄道から独立して走る自動車が成立した。',
        ],
        questions: ['なぜ電気自動車に勝った？', 'ガソリンは元は廃物だった？'],
        wikiQuery: 'ガソリン 自動車の歴史 内燃機関',
        ytQuery: '石油 ガソリン 自動車 誕生 歴史',
      },
      'e_car->e_oil': {
        steps: [
          'フォードのT型など自動車の大量生産で、一般市民が車を持つ時代が一気に到来した。',
          '照明が電灯へ移り需要減が危ぶまれていた石油産業が、自動車燃料という巨大市場を獲得した。',
          '油田開発・精製・中東外交が国家戦略の中心となり、石油は20世紀を左右する血液になった。',
        ],
        questions: ['電灯が油の需要を減らした？', '中東産油国との関係は？'],
        wikiQuery: '石油産業 モータリゼーション',
        ytQuery: '自動車 普及 石油 需要 地政学',
      },
      'e_car->e_warming': {
        steps: [
          '自動車の爆発的な普及と高速道路網の整備が、都市と郊外の生活様式を化石燃料前提に変えた。',
          'ガソリン・軽油の燃焼で大量のCO2が大気へ放出され続け、産業革命来の蓄積を急加速させた。',
          '大気汚染対策から地球規模の気候変動問題へと発展し、EVや再エネ転換の圧力として跳ね返った。',
        ],
        questions: ['車のCO2排出はどの割合？', 'EV転換の課題は何？'],
        wikiQuery: '地球温暖化 自動車 温室効果ガス',
        ytQuery: '自動車 地球温暖化 CO2 歴史',
      },
      'e_cotton->e_jacquard': {
        steps: [
          'インド綿の世界的ブームで、複雑な模様の織物を安く大量に作る需要がヨーロッパで高まった。',
          '熟練職人の手作業では速度と再現性に限界があり、織機の制御を自動化する工夫が重ねられた。',
          '穴のあり・なしで糸の上下を指示するパンチカード式ジャカード織機が誕生し、情報制御の原型となった。',
        ],
        questions: ['なぜ穴あきカードだった？', 'バベッジへの影響は？'],
        wikiQuery: 'ジャカード織機 パンチカード',
        ytQuery: 'ジャカード織機 パンチカード コンピュータ 歴史',
      },
      'e_jacquard->e_computer': {
        steps: [
          'ジャカード織機のパンチカードは「指示（データ）を機械に読ませて自動化する」発想を定着させた。',
          'ホレリスが国勢調査の集計にパンチカード統計機を応用し、後のIBMなどの情報処理産業を生んだ。',
          'この符号化入力の系譜に電子回路とプログラム内蔵方式が合流し、現代の電子コンピュータへ直結した。',
        ],
        questions: ['織機とIBMのつながりは？', '初期PCにも使われた？'],
        wikiQuery: 'パンチカード タビュレーティングマシン',
        ytQuery: 'パンチカード IBM コンピュータ 歴史',
      },
      'e_steam->e_railway': {
        steps: [
          'ワットの改良により蒸気機関の効率と回転出力が高まり、固定工場以外にも積める見込みが立った。',
          '炭鉱の石炭運びで使われていたレールと高圧蒸気機関が結びつき、トレヴィシックらが蒸気機関車を試作した。',
          'スティーブンソンの実用路線開業で、馬車を超える高速大量輸送インフラとしての鉄道網が始まった。',
        ],
        questions: ['なぜ最初は炭鉱だった？', '「標準時」を生んだ理由は？'],
        wikiQuery: '蒸気機関車 鉄道の歴史',
        ytQuery: '蒸気機関 鉄道 産業革命 歴史',
      },
      'e_gps_space->e_smartphone': {
        steps: [
          '冷戦期に核攻撃に耐える分散通信網（ARPANET）と軍事測位衛星（GPS）が国家投資で構築された。',
          '冷戦終結後に両技術が民間開放され、Webの普及と小型GPS受信チップの低価格化が同時に進んだ。',
          '無線通信と電池・半導体に常時ネットと現在地測位が加わり、スマートフォンが「世界と繋がる板」になった。',
        ],
        questions: ['GPSに相対性理論がなぜ必要？', '民間開放のきっかけは？'],
        wikiQuery: 'グローバル・ポジショニング・システム ARPANET',
        ytQuery: 'GPS インターネット 冷戦 スマホ 歴史',
      },
      'e_newton->e_ai': {
        steps: [
          'ニュートンらが体系化した微分積分により、変化の傾きを数式で計算する道具が確立された。',
          '20世紀の最適化理論と結びつき、誤差が小さくなる方向へ少しずつ調整する「勾配降下法」が生まれた。',
          '現代の生成AIが数十億個の重みを賢く学習する心臓部は、まさに微分の連鎖（誤差逆伝播法）である。',
        ],
        questions: ['勾配降下法をやさしく言うと？', '高校数学とどう繋がる？'],
        wikiQuery: '微分積分学 勾配降下法 誤差逆伝播法',
        ytQuery: '生成AI 微分 勾配降下法 わかりやすく',
      },
      'e_paper->e_printing': {
        steps: [
          '後漢で改良された製紙法がイスラム世界を経て中世ヨーロッパへ伝わり、羊皮紙に代わる安い紙が普及した。',
          'ルネサンス期に大学や都市が成長し、手書き写本では追いつかないほど書籍の需要が急増した。',
          '安価で大量生産できる「紙」に金属活字と圧搾機が組み合わさり、活版印刷が一気に知識革命を起こした。',
        ],
        questions: ['羊皮紙と比べて何倍安い？', '中国の活版との違いは？'],
        wikiQuery: '製紙法 活版印刷 グーテンベルク',
        ytQuery: '紙 活版印刷 グーテンベルク 歴史',
      },
      'e_railway->e_telegraph': {
        steps: [
          '単線鉄道では列車同士の正面衝突を防ぐため、駅間で先発・到着を瞬時に知らせる手段が必須になった。',
          '鉄道会社が所有する真っすぐな線路用地は、電柱を立てて電信線を張るうえで最も効率の良いルートだった。',
          '鉄道の安全運行と時刻同期を支える電信網が全国へ広がり、社会全体の通信速度が革命的に上がった。',
        ],
        questions: ['鉄道の標準時はどう生まれた？', '海底ケーブルへどう広がった？'],
        wikiQuery: '電信 鉄道の歴史 標準時',
        ytQuery: '鉄道 電信 モールス信号 標準時 歴史',
      },
    },
    events: {
      e_electricity: {
        wikiQuery: '白熱電球 発電所',
        ytQuery: '電球 発電所 エジソン テスラ 電力網 歴史',
        questions: ['直流vs交流の電流戦争とは？', '日本の竹フィラメントとは？'],
      },
      e_car: {
        wikiQuery: '自動車の歴史',
        ytQuery: '自動車 歴史 ベンツ フォード',
        questions: ['T型フォードは何を変えた？', 'なぜガソリン車が主流に？'],
      },
      e_smartphone: {
        wikiQuery: 'スマートフォン',
        ytQuery: 'スマートフォン 歴史 iPhone',
        questions: ['iPhone以前と何が違う？', 'どの部品が技術ブレイクスルー？'],
      },
      e_ai: {
        wikiQuery: '大規模言語モデル 生成AI',
        ytQuery: '生成AI 歴史 Transformer わかりやすく',
        questions: ['なぜ2020年代に急成長？', 'Transformerとは何か？'],
      },
      e_railway: {
        wikiQuery: '鉄道の歴史',
        ytQuery: '鉄道 産業革命 世界史',
        questions: ['鉄道が変えた時間感覚とは？', 'なぜイギリスで生まれた？'],
      },
      e_printing: {
        wikiQuery: 'グーテンベルク 活版印刷',
        ytQuery: '活版印刷 グーテンベルク 歴史',
        questions: ['宗教改革をどう後押しした？', '本の価格はどれくらい下がった？'],
      },
      e_transistor: {
        wikiQuery: 'トランジスタ',
        ytQuery: 'トランジスタ 発明 半導体 歴史',
        questions: ['半導体って何が「半」？', '集積回路へどう進化した？'],
      },
      e_oil: {
        wikiQuery: '石油産業',
        ytQuery: '石油 歴史 化学工業',
        questions: ['最初はランプの油だった？', '化学工業とどう結びついた？'],
      },
      e_telegraph: {
        wikiQuery: '電信 モールス符号',
        ytQuery: '電信 モールス 歴史',
        questions: ['世界初の海底ケーブルは？', '新聞や金融をどう変えた？'],
      },
      e_steam: {
        wikiQuery: '蒸気機関 ジェームズ・ワット',
        ytQuery: '蒸気機関 ワット 産業革命',
        questions: ['ニューコメン機関との違い？', '石炭とどう循環した？'],
      },
    },
  };

  return { REGIONS, FIELDS, LINK_TYPES, BANDS, EVENTS, LINKS, PRESETS, DEEP_DIVE_HINTS };
})();
