/**
 * FanZone / BallerCave - 靜態資料與模擬事件庫
 * 使用全域 window.BALLERCAVE_DATA，確保離線雙擊 index.html (file://) 可直接載入無 CORS 限制。
 */
(function (global) {
  'use strict';

  var CONFIG = {
    DEFAULT_COOLDOWN_SECONDS: 5,
    COOLDOWN_OPTIONS: [0, 5, 8],
    MUTE_SECONDS: 30,
    BURST_THRESHOLD: 15,
    SIMULATED_CHAT_INTERVAL_MS: 5500
  };

  var NBA_TEAMS = [
    // 西區 (15)
    { id: 'LAL', nameZh: '洛杉磯湖人', nameEn: 'Los Angeles Lakers', shortZh: '湖人', conf: 'West', primary: '#552583', accent: '#FDB927', textOnPrimary: '#FFFFFF', slogan: '紫金榮耀・Lakeshow 集氣中' },
    { id: 'GSW', nameZh: '金州勇士', nameEn: 'Golden State Warriors', shortZh: '勇士', conf: 'West', primary: '#1D428A', accent: '#FFC72C', textOnPrimary: '#FFFFFF', slogan: 'Dub Nation・三分雨不停' },
    { id: 'DEN', nameZh: '丹佛金塊', nameEn: 'Denver Nuggets', shortZh: '金塊', conf: 'West', primary: '#0E2240', accent: '#FEC524', textOnPrimary: '#FFFFFF', slogan: '高原主場・Mile High Basketball' },
    { id: 'DAL', nameZh: '達拉斯獨行俠', nameEn: 'Dallas Mavericks', shortZh: '獨行俠', conf: 'West', primary: '#00538C', accent: '#B8C4CA', textOnPrimary: '#FFFFFF', slogan: 'MFFL・達拉斯藍色浪潮' },
    { id: 'OKC', nameZh: '奧克拉荷馬雷霆', nameEn: 'Oklahoma City Thunder', shortZh: '雷霆', conf: 'West', primary: '#007AC1', accent: '#EF3B24', textOnPrimary: '#FFFFFF', slogan: 'Thunder Up・青春風暴' },
    { id: 'MIN', nameZh: '明尼蘇達灰狼', nameEn: 'Minnesota Timberwolves', shortZh: '灰狼', conf: 'West', primary: '#0C2340', accent: '#78BE20', textOnPrimary: '#FFFFFF', slogan: '狼群咆哮・Raise the Pack' },
    { id: 'PHX', nameZh: '鳳凰城太陽', nameEn: 'Phoenix Suns', shortZh: '太陽', conf: 'West', primary: '#1D1160', accent: '#E56020', textOnPrimary: '#FFFFFF', slogan: 'Valley Pride・烈日灼燒' },
    { id: 'LAC', nameZh: '洛杉磯快艇', nameEn: 'LA Clippers', shortZh: '快艇', conf: 'West', primary: '#C8102E', accent: '#1D428A', textOnPrimary: '#FFFFFF', slogan: 'Clipper Nation・全力出擊' },
    { id: 'SAC', nameZh: '沙加緬度國王', nameEn: 'Sacramento Kings', shortZh: '國王', conf: 'West', primary: '#5A2D81', accent: '#63727A', textOnPrimary: '#FFFFFF', slogan: 'Light The Beam・點亮紫光' },
    { id: 'HOU', nameZh: '休士頓火箭', nameEn: 'Houston Rockets', shortZh: '火箭', conf: 'West', primary: '#CE1141', accent: '#C4CED4', textOnPrimary: '#FFFFFF', slogan: 'Clutch City・升空倒數' },
    { id: 'MEM', nameZh: '曼菲斯灰熊', nameEn: 'Memphis Grizzlies', shortZh: '灰熊', conf: 'West', primary: '#5D76A9', accent: '#12173F', textOnPrimary: '#FFFFFF', slogan: 'Grit & Grind・鐵血防守' },
    { id: 'NOP', nameZh: '紐奧良鵜鶘', nameEn: 'New Orleans Pelicans', shortZh: '鵜鶘', conf: 'West', primary: '#0C2340', accent: '#C8102E', textOnPrimary: '#FFFFFF', slogan: 'Won\'t Bow Down・紐奧良起飛' },
    { id: 'SAS', nameZh: '聖安東尼奧馬刺', nameEn: 'San Antonio Spurs', shortZh: '馬刺', conf: 'West', primary: '#1F2429', accent: '#C4CED4', textOnPrimary: '#FFFFFF', slogan: 'Go Spurs Go・銀黑傳承' },
    { id: 'POR', nameZh: '波特蘭拓荒者', nameEn: 'Portland Trail Blazers', shortZh: '拓荒者', conf: 'West', primary: '#E03A3E', accent: '#1F2429', textOnPrimary: '#FFFFFF', slogan: 'Rip City・玫瑰之城' },
    { id: 'UTA', nameZh: '猶他爵士', nameEn: 'Utah Jazz', shortZh: '爵士', conf: 'West', primary: '#002B5C', accent: '#F9A01B', textOnPrimary: '#FFFFFF', slogan: 'Take Note・鹽湖城節奏' },

    // 東區 (15)
    { id: 'BOS', nameZh: '波士頓塞爾提克', nameEn: 'Boston Celtics', shortZh: '塞爾提克', conf: 'East', primary: '#007A33', accent: '#BA9653', textOnPrimary: '#FFFFFF', slogan: 'Bleed Green・綠血軍團' },
    { id: 'NYK', nameZh: '紐約尼克', nameEn: 'New York Knicks', shortZh: '尼克', conf: 'East', primary: '#006BB6', accent: '#F58426', textOnPrimary: '#FFFFFF', slogan: 'New York Forever・麥迪遜狂熱' },
    { id: 'MIL', nameZh: '密爾瓦基公鹿', nameEn: 'Milwaukee Bucks', shortZh: '公鹿', conf: 'East', primary: '#00471B', accent: '#EEE1C6', textOnPrimary: '#FFFFFF', slogan: 'Fear The Deer・鹿群出擊' },
    { id: 'PHI', nameZh: '費城76人', nameEn: 'Philadelphia 76ers', shortZh: '76人', conf: 'East', primary: '#006BB6', accent: '#ED174C', textOnPrimary: '#FFFFFF', slogan: 'Phila Unite・兄弟之城' },
    { id: 'CLE', nameZh: '克里夫蘭騎士', nameEn: 'Cleveland Cavaliers', shortZh: '騎士', conf: 'East', primary: '#860038', accent: '#FDBB30', textOnPrimary: '#FFFFFF', slogan: 'Let Em Know・克城騎士' },
    { id: 'ORL', nameZh: '奧蘭多魔術', nameEn: 'Orlando Magic', shortZh: '魔術', conf: 'East', primary: '#0077C0', accent: '#C4CED4', textOnPrimary: '#FFFFFF', slogan: 'Magic Together・藍色魔力' },
    { id: 'IND', nameZh: '印第安納溜馬', nameEn: 'Indiana Pacers', shortZh: '溜馬', conf: 'East', primary: '#002D62', accent: '#FDBB30', textOnPrimary: '#FFFFFF', slogan: 'Boom Baby・極速狂飆' },
    { id: 'MIA', nameZh: '邁阿密熱火', nameEn: 'Miami Heat', shortZh: '熱火', conf: 'East', primary: '#98002E', accent: '#F9A01B', textOnPrimary: '#FFFFFF', slogan: 'HEAT Culture・南灘熱血' },
    { id: 'ATL', nameZh: '亞特蘭大老鷹', nameEn: 'Atlanta Hawks', shortZh: '老鷹', conf: 'East', primary: '#E03A3E', accent: '#C1D32F', textOnPrimary: '#FFFFFF', slogan: 'True To Atlanta・鷹擊長空' },
    { id: 'CHI', nameZh: '芝加哥公牛', nameEn: 'Chicago Bulls', shortZh: '公牛', conf: 'East', primary: '#CE1141', accent: '#1F2429', textOnPrimary: '#FFFFFF', slogan: 'See Red・風城紅潮' },
    { id: 'BKN', nameZh: '布魯克林籃網', nameEn: 'Brooklyn Nets', shortZh: '籃網', conf: 'East', primary: '#1F2429', accent: '#A8B2BD', textOnPrimary: '#FFFFFF', slogan: 'Brooklyn Grit・黑白信仰' },
    { id: 'TOR', nameZh: '多倫多暴龍', nameEn: 'Toronto Raptors', shortZh: '暴龍', conf: 'East', primary: '#CE1141', accent: '#A1A1A4', textOnPrimary: '#FFFFFF', slogan: 'We The North・北境守護' },
    { id: 'CHA', nameZh: '夏洛特黃蜂', nameEn: 'Charlotte Hornets', shortZh: '黃蜂', conf: 'East', primary: '#1D1160', accent: '#00788C', textOnPrimary: '#FFFFFF', slogan: 'Buzz City・蜂群來襲' },
    { id: 'DET', nameZh: '底特律活塞', nameEn: 'Detroit Pistons', shortZh: '活塞', conf: 'East', primary: '#C8102E', accent: '#1D42BA', textOnPrimary: '#FFFFFF', slogan: 'Detroit Basketball・汽車城重擊' },
    { id: 'WAS', nameZh: '華盛頓巫師', nameEn: 'Washington Wizards', shortZh: '巫師', conf: 'East', primary: '#002B5C', accent: '#E31837', textOnPrimary: '#FFFFFF', slogan: 'DC Family・首都應援' }
  ];

  var FEATURED_MATCHUPS = [
    {
      id: 'LAL-GSW',
      title: '焦點主戰場：湖勇大戰',
      homeId: 'LAL',
      awayId: 'GSW',
      quarter: 'Q4 02:18',
      homeScore: 108,
      awayScore: 106,
      highlight: '讀秒拉鋸！雙方主隊包廂已湧入大批鐵粉集氣',
      isPrimaryMVP: true
    },
    {
      id: 'BOS-NYK',
      title: '東區世仇對決：綠衫軍 vs. 尼克',
      homeId: 'BOS',
      awayId: 'NYK',
      quarter: 'Q3 05:42',
      homeScore: 84,
      awayScore: 81,
      highlight: '防守肉搏戰，主隊板凳暴徒連續得分',
      isPrimaryMVP: false
    },
    {
      id: 'DEN-DAL',
      title: '西區強權碰撞：金塊 vs. 獨行俠',
      homeId: 'DEN',
      awayId: 'DAL',
      quarter: 'Q4 04:05',
      homeScore: 99,
      awayScore: 101,
      highlight: '關鍵擋拆攻防，慢聊區戰術討論升溫中',
      isPrimaryMVP: false
    }
  ];

  // 去識別化模擬同隊球迷發言庫（明確標示為模擬同隊夥伴，不偽造真實測試者）
  var TEAM_CHAT_SEEDS = {
    LAL: [
      { author: '紫金老靈魂 [模擬同隊]', text: '這波換防終於有把外線守住，接下來穩穩打進禁區就對了！' },
      { author: '西區看球人 [模擬同隊]', text: '有人跟我一樣邊吃宵夜邊看這場嗎？在這裡跟同隊一起聊球真的比較不孤單哈哈' },
      { author: '戰術筆記控 [模擬同隊]', text: '剛剛那個高低位策應超漂亮，Luka 跟 Kessler 擋拆把對方護框手拉出來了' },
      { author: 'Lakeshow迷 [模擬同隊]', text: '看左邊數據表 Reaves 效率也很穩，最後兩分鐘守住這波我們就贏了！' },
      { author: '斯台普斯夜貓 [模擬同隊]', text: '慢聊區真的看得比較清楚，以前看直播彈幕根本來不及讀戰術分析' }
    ],
    GSW: [
      { author: '灣區三分雨 [模擬同隊]', text: '無球跑動終於把空間拉出來了！只要再進一顆外線氣勢就完全回來！' },
      { author: '大通中心夜風 [模擬同隊]', text: '平時身邊都沒朋友看球，能在勇士專屬包廂一起討論太爽了' },
      { author: '小球戰術迷 [模擬同隊]', text: 'Jimmy Butler 跟 Curry 的雙人配合節奏很好，籃板卡位再提醒一下就行' },
      { author: 'DubNation應援團 [模擬同隊]', text: '關鍵球來了！守下這波回頭打一個戰術！！' },
      { author: '灣區觀察員 [模擬同隊]', text: '只跟同隊聊真的舒服很多，不用一直看對面進來亂噴' }
    ]
  };

  var GENERIC_TEAM_SEEDS = [
    { author: '主隊死忠迷 [模擬同隊]', text: '這球防守輪轉超積極！大家繼續保持這個專注度！' },
    { author: '孤獨看球轉正 [模擬同隊]', text: '平時自己看球都沒人可以分享，進來主隊包廂終於有伴了' },
    { author: '板凳分析師 [模擬同隊]', text: '教練這波暫停叫得很及時，把對面的反攻節奏切斷了' },
    { author: '關鍵球守護者 [模擬同隊]', text: '準備打最後關鍵時刻了，看看先發主力的數據今晚真的很穩！' },
    { author: '慢聊新手 [模擬同隊]', text: '有冷卻時間真的比較讀得懂大家在聊什麼戰術，推一個' }
  ];

  var SIMULATED_PLAYS = {
    LAL: [
      '湖人快攻一條龍爆扣得分！全場紫金聲量沸騰！',
      '關鍵底角三分命中！分差縮小到一球之遙！',
      '精彩追魂鍋封阻對手反擊！全隊士氣大振！'
    ],
    GSW: [
      'LOGO 三分線外拔起空心入網！全場瞬間引爆！',
      '連續傳導找到底線空檔上籃得手！',
      '關鍵抄截發動快攻，三分冷箭命中！'
    ],
    DEFAULT: [
      '主隊投進關鍵三分球！全場歡呼能量飆升！',
      '精彩抄截反快攻雙手灌籃！',
      '高難度後仰跳投命中，穩住領先優勢！'
    ]
  };

  // 髒字過濾詞庫（替換為 ***）
  var PROFANITY_LIST = [
    '幹你娘', '操你媽', '他媽的', '媽的', '靠北', '靠腰', '雞掰', '機掰',
    '白痴', '智障', '腦殘', '廢物', '垃圾', '去死', '滾蛋', '狗屎',
    'fuck', 'shit', 'bitch', 'asshole', 'idiot', 'stupid'
  ];

  // 明確針對「同隊其他球迷」的人身攻擊片語（第二級：直接攔截＋30 秒禁言）
  var LEVEL2_PERSONAL_ATTACK_PATTERNS = [
    /你(這個|這)?(白痴|智障|腦殘|垃圾|廢物|低能|可悲)/i,
    /(樓上|你們|這些|某些人).{0,6}(白痴|智障|腦殘|垃圾|廢物|低能|去死|滾)/i,
    /假球迷.{0,4}滾/,
    /滾出(這|包廂|聊天室)/,
    /去死吧?/,
    /你媽/,
    /你全家/
  ];

  // 輕度／疑似針對球迷挑釁片語（第一級：放行但小幫手溫柔提醒）
  var LEVEL1_PROVOCATION_PATTERNS = [
    /你懂不懂球/,
    /根本沒看球/,
    /一日球迷/,
    /閉嘴/,
    /別吵/,
    /少在那邊(嘴|叫|講)/,
    /樓上(很吵|搞笑|不懂)/,
    /笑死.{0,4}(你|樓上)/,
    /雲球迷/
  ];

  // 對事吐槽關鍵字（協助區分「吐槽球賽/裁判/球員」不誤判）
  var ON_TOPIC_CRITIQUE_WORDS = [
    '裁判', '哨音', '吹判', '教練', '調度', '戰術', '球員', '投籃', '防守',
    '進攻', '籃板', '失誤', '罰球', '三分', '這球', '這場', '傳球', '陣容', '犯規'
  ];

  // 主隊焦點球員即時數據初始庫（依 2026-27 NBA 現況陣容設計之離線模擬跳動資料）
  var TEAM_PLAYER_STATS = {
    LAL: [
      { num: '77', name: 'Luka Doncic', pos: 'G/F', pts: 33, reb: 9, ast: 10, fgm: 11, fga: 21 },
      { num: '15', name: 'Austin Reaves', pos: 'G', pts: 21, reb: 4, ast: 6, fgm: 7, fga: 14 },
      { num: '14', name: 'Walker Kessler', pos: 'C', pts: 14, reb: 12, ast: 2, fgm: 6, fga: 9 }
    ],
    GSW: [
      { num: '30', name: 'Stephen Curry', pos: 'G', pts: 31, reb: 5, ast: 7, fgm: 11, fga: 21 },
      { num: '10', name: 'Jimmy Butler III', pos: 'F', pts: 22, reb: 6, ast: 6, fgm: 8, fga: 15 },
      { num: '23', name: 'Draymond Green', pos: 'F', pts: 9, reb: 9, ast: 8, fgm: 4, fga: 7 }
    ],
    BOS: [
      { num: '0', name: 'Jayson Tatum', pos: 'F', pts: 30, reb: 9, ast: 5, fgm: 10, fga: 20 },
      { num: '13', name: 'Paul George', pos: 'G/F', pts: 23, reb: 6, ast: 4, fgm: 8, fga: 17 },
      { num: '9', name: 'Derrick White', pos: 'G', pts: 16, reb: 4, ast: 6, fgm: 6, fga: 11 }
    ],
    NYK: [
      { num: '11', name: 'Jalen Brunson', pos: 'G', pts: 31, reb: 3, ast: 8, fgm: 11, fga: 22 },
      { num: '32', name: 'Karl-Anthony Towns', pos: 'C', pts: 24, reb: 11, ast: 3, fgm: 8, fga: 15 },
      { num: '25', name: 'Mikal Bridges', pos: 'F', pts: 17, reb: 4, ast: 3, fgm: 7, fga: 13 }
    ],
    DEN: [
      { num: '15', name: 'Nikola Jokic', pos: 'C', pts: 28, reb: 14, ast: 11, fgm: 11, fga: 18 },
      { num: '27', name: 'Jamal Murray', pos: 'G', pts: 22, reb: 4, ast: 7, fgm: 8, fga: 17 },
      { num: '32', name: 'Aaron Gordon', pos: 'F', pts: 16, reb: 7, ast: 3, fgm: 7, fga: 11 }
    ],
    DAL: [
      { num: '32', name: 'Cooper Flagg', pos: 'F', pts: 24, reb: 8, ast: 4, fgm: 9, fga: 17 },
      { num: '11', name: 'Kyrie Irving', pos: 'G', pts: 27, reb: 4, ast: 6, fgm: 10, fga: 19 },
      { num: '25', name: 'P.J. Washington', pos: 'F', pts: 15, reb: 7, ast: 2, fgm: 6, fga: 12 }
    ],
    OKC: [
      { num: '2', name: 'Shai Gilgeous-Alexander', pos: 'G', pts: 32, reb: 5, ast: 7, fgm: 11, fga: 20 },
      { num: '7', name: 'Chet Holmgren', pos: 'C', pts: 20, reb: 10, ast: 3, fgm: 8, fga: 14 },
      { num: '8', name: 'Jalen Williams', pos: 'F', pts: 21, reb: 5, ast: 5, fgm: 8, fga: 16 }
    ],
    SAS: [
      { num: '1', name: 'Victor Wembanyama', pos: 'C', pts: 28, reb: 12, ast: 4, fgm: 10, fga: 19 },
      { num: '2', name: 'Dylan Harper', pos: 'G', pts: 19, reb: 4, ast: 6, fgm: 7, fga: 15 },
      { num: '3', name: 'Keldon Johnson', pos: 'F', pts: 15, reb: 6, ast: 2, fgm: 6, fga: 12 }
    ],
    MIN: [
      { num: '5', name: 'Anthony Edwards', pos: 'G', pts: 29, reb: 6, ast: 5, fgm: 10, fga: 21 },
      { num: '1', name: 'LaMelo Ball', pos: 'G', pts: 23, reb: 5, ast: 9, fgm: 8, fga: 18 },
      { num: '27', name: 'Rudy Gobert', pos: 'C', pts: 13, reb: 13, ast: 1, fgm: 6, fga: 8 }
    ]
  };

  var DEFAULT_PLAYER_STATS = [
    { num: '1', name: '主隊當家王牌', pos: 'F', pts: 26, reb: 7, ast: 6, fgm: 9, fga: 18 },
    { num: '0', name: '先發組織主控', pos: 'G', pts: 19, reb: 4, ast: 9, fgm: 7, fga: 14 },
    { num: '33', name: '禁區防守核心', pos: 'C', pts: 15, reb: 11, ast: 2, fgm: 6, fga: 10 }
  ];

  global.BALLERCAVE_DATA = {
    CONFIG: CONFIG,
    NBA_TEAMS: NBA_TEAMS,
    FEATURED_MATCHUPS: FEATURED_MATCHUPS,
    TEAM_CHAT_SEEDS: TEAM_CHAT_SEEDS,
    GENERIC_TEAM_SEEDS: GENERIC_TEAM_SEEDS,
    SIMULATED_PLAYS: SIMULATED_PLAYS,
    TEAM_PLAYER_STATS: TEAM_PLAYER_STATS,
    DEFAULT_PLAYER_STATS: DEFAULT_PLAYER_STATS,
    PROFANITY_LIST: PROFANITY_LIST,
    LEVEL2_PERSONAL_ATTACK_PATTERNS: LEVEL2_PERSONAL_ATTACK_PATTERNS,
    LEVEL1_PROVOCATION_PATTERNS: LEVEL1_PROVOCATION_PATTERNS,
    ON_TOPIC_CRITIQUE_WORDS: ON_TOPIC_CRITIQUE_WORDS
  };
})(window);
