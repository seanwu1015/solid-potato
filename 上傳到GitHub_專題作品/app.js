/**
 * BallerCave - 主應用程式控制器（v2.0 專業轉播包廂改版）
 * - 依第 3 週實測回饋移除多餘的「狂按集氣」區塊，改以專業賽事記分板、Box Score 數據表、場上動態與寬敞慢聊討論室為核心。
 * - 保留雙模式自動偵測（file:// 離線單機模擬 vs http:// Python 即時連線）。
 */
(function (global) {
  'use strict';

  var DATA = global.BALLERCAVE_DATA;
  var LOGIC = global.BALLERCAVE_LOGIC;

  var memoryStore = {};
  function safeGet(key, fallback) {
    try {
      var val = global.localStorage.getItem(key);
      return val !== null ? val : fallback;
    } catch (e) {
      return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : fallback;
    }
  }
  function safeSet(key, val) {
    memoryStore[key] = String(val);
    try {
      global.localStorage.setItem(key, String(val));
    } catch (e) {
      // file:// 受限時靜默降級
    }
  }

  var state = {
    clientId: 'fan_' + Math.random().toString(36).slice(2, 10),
    liveServerMode: false,
    nickname: safeGet('ballercave_nick', ''),
    cooldownSeconds: Number(safeGet('ballercave_cooldown', DATA.CONFIG.DEFAULT_COOLDOWN_SECONDS)),
    simEnabled: true,
    activeConf: 'ALL',
    searchQuery: '',
    currentTeamId: null,
    rooms: {},
    cooldownRemaining: 0,
    muteRemaining: 0,
    warningsCount: 0,
    cooldownTimerId: null,
    muteTimerId: null,
    simTimerId: null,
    pollTimerId: null
  };

  var el = {};

  function cacheDom() {
    el.connectionModeChip = document.getElementById('connection-mode-chip');
    el.lobbyView = document.getElementById('lobby-view');
    el.roomView = document.getElementById('room-view');
    el.nicknameInput = document.getElementById('nickname-input');
    el.lobbyCooldownPills = document.getElementById('lobby-cooldown-pills');
    el.spotlightBanner = document.getElementById('spotlight-banner');
    el.featuredMatchups = document.getElementById('featured-matchups');
    el.confTabs = document.getElementById('conf-tabs');
    el.teamSearch = document.getElementById('team-search');
    el.teamsGrid = document.getElementById('teams-grid');

    el.backLobbyBtn = document.getElementById('back-lobby-btn');
    el.roomTeamBadge = document.getElementById('room-team-badge');
    el.roomTeamTitle = document.getElementById('room-team-title');
    el.roomTeamSlogan = document.getElementById('room-team-slogan');
    el.roomOnlinePill = document.getElementById('room-online-pill');
    el.cooldownBadge = document.getElementById('cooldown-badge');
    el.settingsToggleBtn = document.getElementById('settings-toggle-btn');
    el.roomSettingsDrawer = document.getElementById('room-settings-drawer');
    el.toggleSimBtn = document.getElementById('toggle-sim-btn');
    el.simPlayBtn = document.getElementById('sim-play-btn');

    el.sbQuarter = document.getElementById('sb-quarter');
    el.sbHomeBadge = document.getElementById('sb-home-badge');
    el.sbHomeName = document.getElementById('sb-home-name');
    el.sbHomeScore = document.getElementById('sb-home-score');
    el.sbAwayScore = document.getElementById('sb-away-score');
    el.sbAwayName = document.getElementById('sb-away-name');
    el.sbAwayBadge = document.getElementById('sb-away-badge');
    el.roomMatchLabel = document.getElementById('room-match-label');

    el.playerStatsPanel = document.getElementById('player-stats-panel');
    el.playerStatsTbody = document.getElementById('player-stats-tbody');
    el.toggleStatsBtn = document.getElementById('toggle-stats-btn');
    el.pbpFeed = document.getElementById('pbp-feed');
    el.quickPlayBtn = document.getElementById('quick-play-btn');

    el.chatMessages = document.getElementById('chat-messages');
    el.personalAlert = document.getElementById('personal-alert');
    el.gateProgressFill = document.getElementById('gate-progress-fill');
    el.chatForm = document.getElementById('chat-form');
    el.chatInput = document.getElementById('chat-input');
    el.charCount = document.getElementById('char-count');
    el.gateHint = document.getElementById('gate-hint');
    el.sendBtn = document.getElementById('send-btn');
  }

  function formatTimeNow() {
    var d = new Date();
    var hh = String(d.getHours()).padStart(2, '0');
    var mm = String(d.getMinutes()).padStart(2, '0');
    var ss = String(d.getSeconds()).padStart(2, '0');
    return hh + ':' + mm + ':' + ss;
  }

  function findMatchupForTeam(teamId) {
    for (var i = 0; i < DATA.FEATURED_MATCHUPS.length; i++) {
      var m = DATA.FEATURED_MATCHUPS[i];
      if (m.homeId === teamId || m.awayId === teamId) {
        return {
          homeId: m.homeId,
          awayId: m.awayId,
          quarter: m.quarter,
          homeScore: m.homeScore,
          awayScore: m.awayScore,
          subtitle: m.title
        };
      }
    }
    // 其他隊伍找一個同區或預設對手呈現對戰記分板
    var opponent = teamId === 'LAL' ? 'GSW' : 'LAL';
    for (var j = 0; j < DATA.NBA_TEAMS.length; j++) {
      if (DATA.NBA_TEAMS[j].id !== teamId) {
        opponent = DATA.NBA_TEAMS[j].id;
        break;
      }
    }
    return {
      homeId: teamId,
      awayId: opponent,
      quarter: 'Q3 06:15',
      homeScore: 86,
      awayScore: 83,
      subtitle: '今日例行賽・主隊專屬隔離包廂'
    };
  }

  function getOrCreateRoomState(teamId, matchupOverride) {
    if (state.rooms[teamId]) return state.rooms[teamId];

    var team = LOGIC.getTeamById(teamId);
    var seeds = DATA.TEAM_CHAT_SEEDS[teamId] || DATA.GENERIC_TEAM_SEEDS;
    var matchInfo = matchupOverride || findMatchupForTeam(teamId);

    var initialMessages = [
      {
        type: 'system',
        author: '系統',
        time: formatTimeNow(),
        text: '已進入【' + team.nameZh + '】主隊專屬包廂，與對手文字討論完全隔離。'
      }
    ];
    for (var i = 0; i < Math.min(3, seeds.length); i++) {
      initialMessages.push({
        type: 'fan',
        author: seeds[i].author,
        time: formatTimeNow(),
        text: seeds[i].text
      });
    }

    var basePlayers = DATA.TEAM_PLAYER_STATS[teamId] || DATA.DEFAULT_PLAYER_STATS;
    var clonedPlayers = basePlayers.map(function (p) {
      return {
        num: p.num,
        name: p.name,
        pos: p.pos,
        pts: p.pts,
        reb: p.reb,
        ast: p.ast,
        fgm: p.fgm,
        fga: p.fga
      };
    });

    var plays = DATA.SIMULATED_PLAYS[teamId] || DATA.SIMULATED_PLAYS.DEFAULT;
    state.rooms[teamId] = {
      match: {
        homeId: matchInfo.homeId,
        awayId: matchInfo.awayId,
        quarter: matchInfo.quarter,
        homeScore: matchInfo.homeScore,
        awayScore: matchInfo.awayScore,
        subtitle: matchInfo.subtitle
      },
      seedCursor: 3,
      playCursor: 0,
      players: clonedPlayers,
      lastUpdatedPlayerIdx: -1,
      onlineRealCount: 1,
      pbpItems: [
        { time: formatTimeNow(), text: plays[0] }
      ],
      messages: initialMessages
    };
    return state.rooms[teamId];
  }

  /* ==================== 大廳渲染 ==================== */
  function renderSpotlight() {
    if (!el.spotlightBanner) return;
    var primary = DATA.FEATURED_MATCHUPS[0];
    if (!primary) return;
    var home = LOGIC.getTeamById(primary.homeId);
    var away = LOGIC.getTeamById(primary.awayId);

    el.spotlightBanner.innerHTML =
      '<div class="spotlight-top">' +
      '  <span class="spotlight-tag"><span class="live-dot">LIVE</span> 焦點轉播主戰場</span>' +
      '  <span class="spotlight-sub">' + primary.highlight + '</span>' +
      '</div>' +
      '<div class="spotlight-board">' +
      '  <div class="spot-side">' +
      '    <div class="spot-team-info">' +
      '      <span class="spot-badge" style="background:' + home.primary + '; border-color:' + home.accent + ';">' + home.id + '</span>' +
      '      <div>' +
      '        <span class="spot-team-name">' + home.nameZh + '</span>' +
      '        <span class="spot-team-en">' + home.nameEn + '</span>' +
      '      </div>' +
      '    </div>' +
      '    <strong class="spot-score">' + primary.homeScore + '</strong>' +
      '  </div>' +
      '  <div class="spot-center">' +
      '    <span class="spot-clock">' + primary.quarter + '</span>' +
      '    <span class="spot-vs">VS</span>' +
      '  </div>' +
      '  <div class="spot-side is-away">' +
      '    <div class="spot-team-info">' +
      '      <span class="spot-badge" style="background:' + away.primary + '; border-color:' + away.accent + ';">' + away.id + '</span>' +
      '      <div>' +
      '        <span class="spot-team-name">' + away.nameZh + '</span>' +
      '        <span class="spot-team-en">' + away.nameEn + '</span>' +
      '      </div>' +
      '    </div>' +
      '    <strong class="spot-score">' + primary.awayScore + '</strong>' +
      '  </div>' +
      '</div>' +
      '<div class="spotlight-actions">' +
      '  <button type="button" class="team-enter-btn" data-team="' + home.id + '" style="background:' + home.primary + '; border:1.5px solid ' + home.accent + ';">進入【' + home.shortZh + '主隊包廂】</button>' +
      '  <button type="button" class="team-enter-btn" data-team="' + away.id + '" style="background:' + away.primary + '; border:1.5px solid ' + away.accent + ';">進入【' + away.shortZh + '主隊包廂】</button>' +
      '</div>';

    el.spotlightBanner.querySelectorAll('.team-enter-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        enterRoom(btn.getAttribute('data-team'), {
          homeId: primary.homeId,
          awayId: primary.awayId,
          quarter: primary.quarter,
          homeScore: primary.homeScore,
          awayScore: primary.awayScore,
          subtitle: primary.title
        });
      });
    });
  }

  function renderFeaturedMatchups() {
    el.featuredMatchups.innerHTML = '';
    // 除了頭條主戰場以外的其餘焦點對戰（保留所有焦點賽事卡片可點擊）
    var list = DATA.FEATURED_MATCHUPS.slice(1);
    list.forEach(function (m) {
      var home = LOGIC.getTeamById(m.homeId);
      var away = LOGIC.getTeamById(m.awayId);
      var card = document.createElement('article');
      card.className = 'matchup-card';

      card.innerHTML =
        '<div class="matchup-top">' +
        '  <span>' + m.title + '</span>' +
        '  <span>' + m.quarter + '</span>' +
        '</div>' +
        '<div class="matchup-score-line">' +
        '  <div class="score-team">' +
        '    <span class="mini-badge" style="background:' + home.primary + '; border-color:' + home.accent + ';">' + home.id + '</span>' +
        '    <span>' + home.shortZh + '</span>' +
        '  </div>' +
        '  <span class="score-nums">' + m.homeScore + ' : ' + m.awayScore + '</span>' +
        '  <div class="score-team is-away">' +
        '    <span>' + away.shortZh + '</span>' +
        '    <span class="mini-badge" style="background:' + away.primary + '; border-color:' + away.accent + ';">' + away.id + '</span>' +
        '  </div>' +
        '</div>' +
        '<div class="matchup-actions">' +
        '  <button type="button" class="team-enter-btn" data-team="' + home.id + '" style="background:' + home.primary + '; border:1.5px solid ' + home.accent + ';">進入【' + home.shortZh + '】</button>' +
        '  <button type="button" class="team-enter-btn" data-team="' + away.id + '" style="background:' + away.primary + '; border:1.5px solid ' + away.accent + ';">進入【' + away.shortZh + '】</button>' +
        '</div>';

      card.querySelectorAll('.team-enter-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          enterRoom(btn.getAttribute('data-team'), {
            homeId: m.homeId,
            awayId: m.awayId,
            quarter: m.quarter,
            homeScore: m.homeScore,
            awayScore: m.awayScore,
            subtitle: m.title
          });
        });
      });

      el.featuredMatchups.appendChild(card);
    });
  }

  function renderTeamsGrid() {
    el.teamsGrid.innerHTML = '';
    var q = state.searchQuery.trim().toLowerCase();
    var filtered = DATA.NBA_TEAMS.filter(function (t) {
      var confMatch = state.activeConf === 'ALL' || t.conf === state.activeConf;
      var textMatch =
        !q ||
        t.nameZh.toLowerCase().indexOf(q) !== -1 ||
        t.nameEn.toLowerCase().indexOf(q) !== -1 ||
        t.id.toLowerCase().indexOf(q) !== -1;
      return confMatch && textMatch;
    });

    if (filtered.length === 0) {
      el.teamsGrid.innerHTML = '<p class="section-hint">找不到符合的 NBA 球隊，請清除搜尋條件試試。</p>';
      return;
    }

    filtered.forEach(function (t) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'team-card';
      btn.setAttribute('data-team-id', t.id);
      btn.style.setProperty('--card-accent', t.accent);
      btn.innerHTML =
        '<span class="team-badge" style="background:' + t.primary + '; border-color:' + t.accent + ';">' + t.id + '</span>' +
        '<span class="team-card-meta">' +
        '  <strong>' + t.nameZh + '</strong>' +
        '  <small>' + (t.conf === 'West' ? '西區' : '東區') + ' ・ ' + t.nameEn + '</small>' +
        '</span>';
      btn.addEventListener('click', function () {
        enterRoom(t.id);
      });
      el.teamsGrid.appendChild(btn);
    });
  }

  function syncCooldownPills() {
    el.lobbyCooldownPills.querySelectorAll('.pill-btn').forEach(function (b) {
      var val = Number(b.getAttribute('data-cooldown'));
      b.classList.toggle('active', val === state.cooldownSeconds);
    });
  }

  /* ==================== 進入與切換包廂 ==================== */
  function applyTeamTheme(team) {
    var root = document.documentElement;
    root.style.setProperty('--team-primary', team.primary);
    root.style.setProperty('--team-accent', team.accent);
  }

  function enterRoom(teamId, matchupOverride) {
    var team = LOGIC.getTeamById(teamId);
    if (!team) return;

    state.currentTeamId = team.id;
    applyTeamTheme(team);

    el.lobbyView.classList.add('hidden');
    el.roomView.classList.remove('hidden');

    el.roomTeamBadge.textContent = team.id;
    el.roomTeamBadge.style.background = team.primary;
    el.roomTeamBadge.style.borderColor = team.accent;
    el.roomTeamTitle.textContent = team.nameZh;
    el.roomTeamSlogan.textContent = team.slogan;
    el.cooldownBadge.textContent =
      state.cooldownSeconds > 0 ? state.cooldownSeconds + 's 慢聊' : '無冷卻對照';

    el.personalAlert.classList.add('hidden');
    el.personalAlert.textContent = '';

    getOrCreateRoomState(team.id, matchupOverride);
    renderOnlinePill();
    renderScoreboard();
    renderPlayerStats();
    renderPbpFeed();
    renderChatMessages();
    updateSendGateUI();
    startSimLoop();

    if (state.liveServerMode) {
      syncLiveRoom();
      startLivePollLoop();
    }
  }

  function leaveRoom() {
    stopSimLoop();
    stopLivePollLoop();
    state.currentTeamId = null;
    el.roomView.classList.add('hidden');
    el.lobbyView.classList.remove('hidden');
  }

  function renderOnlinePill() {
    if (!el.roomOnlinePill || !state.currentTeamId) return;
    var room = getOrCreateRoomState(state.currentTeamId);
    if (state.liveServerMode) {
      var label = room.onlineRealCount >= 2
        ? '真人連線 ' + room.onlineRealCount + ' 人'
        : '連線在線 1 人' + (state.simEnabled ? '（模擬隊友同行）' : '');
      el.roomOnlinePill.innerHTML =
        '<span class="online-dot" aria-hidden="true"></span>' + label;
    } else {
      el.roomOnlinePill.innerHTML =
        '<span class="online-dot" aria-hidden="true"></span>' +
        '同隊在線 38（含模擬）';
    }
  }

  /* ==================== 電視轉播記分板、Box Score 與動態 ==================== */
  function renderScoreboard() {
    if (!state.currentTeamId) return;
    var room = getOrCreateRoomState(state.currentTeamId);
    var m = room.match;
    var home = LOGIC.getTeamById(m.homeId);
    var away = LOGIC.getTeamById(m.awayId);

    el.sbQuarter.textContent = m.quarter;
    el.sbHomeBadge.textContent = home.id;
    el.sbHomeBadge.style.background = home.primary;
    el.sbHomeBadge.style.borderColor = home.accent;
    el.sbHomeName.textContent = home.shortZh;
    el.sbHomeScore.textContent = m.homeScore;

    el.sbAwayBadge.textContent = away.id;
    el.sbAwayBadge.style.background = away.primary;
    el.sbAwayBadge.style.borderColor = away.accent;
    el.sbAwayName.textContent = away.shortZh;
    el.sbAwayScore.textContent = m.awayScore;
    el.roomMatchLabel.textContent = m.subtitle + '・主隊文字隔離保護中';
  }

  function renderPlayerStats() {
    if (!state.currentTeamId || !el.playerStatsTbody) return;
    var room = getOrCreateRoomState(state.currentTeamId);
    el.playerStatsTbody.innerHTML = '';

    room.players.forEach(function (p, idx) {
      var tr = document.createElement('tr');
      if (room.lastUpdatedPlayerIdx === idx) tr.className = 'is-updated';
      tr.innerHTML =
        '<td>' +
        '  <div class="bs-player-cell">' +
        '    <span class="bs-num">#' + p.num + '</span>' +
        '    <span class="bs-name">' + p.name + '</span>' +
        '  </div>' +
        '</td>' +
        '<td class="bs-pts">' + p.pts + '</td>' +
        '<td>' + p.reb + '</td>' +
        '<td>' + p.ast + '</td>' +
        '<td>' + p.fgm + '/' + p.fga + '</td>';
      el.playerStatsTbody.appendChild(tr);
    });
  }

  function renderPbpFeed() {
    if (!state.currentTeamId || !el.pbpFeed) return;
    var room = getOrCreateRoomState(state.currentTeamId);
    el.pbpFeed.innerHTML = '';

    var items = room.pbpItems.slice(-4).reverse();
    items.forEach(function (it) {
      var li = document.createElement('li');
      li.className = 'pbp-item';
      var tSpan = document.createElement('span');
      tSpan.className = 'pbp-time';
      tSpan.textContent = it.time;
      var txt = document.createTextNode(it.text);
      li.appendChild(tSpan);
      li.appendChild(txt);
      el.pbpFeed.appendChild(li);
    });
  }

  function tickPlayerStat(teamId, isBigPlay) {
    var room = getOrCreateRoomState(teamId);
    if (!room.players || room.players.length === 0) return null;

    var idx = room.playCursor % room.players.length;
    var p = room.players[idx];
    var ptsGain = 0;

    if (isBigPlay) {
      ptsGain = (room.playCursor % 2 === 0) ? 3 : 2;
      p.pts += ptsGain;
      p.fgm += 1;
      p.fga += 1;
      room.players[(idx + 1) % room.players.length].ast += 1;
      if (room.match.homeId === teamId) room.match.homeScore += ptsGain;
      else if (room.match.awayId === teamId) room.match.awayScore += ptsGain;
      else room.match.homeScore += ptsGain;
    } else {
      var roll = room.seedCursor % 3;
      if (roll === 0) {
        ptsGain = 2;
        p.pts += 2;
        p.fgm += 1;
        p.fga += 1;
        if (room.match.homeId === teamId) room.match.homeScore += 2;
        else if (room.match.awayId === teamId) room.match.awayScore += 2;
      } else if (roll === 1) {
        p.reb += 1;
      } else {
        p.ast += 1;
      }
    }

    room.lastUpdatedPlayerIdx = idx;
    if (state.currentTeamId === teamId) {
      renderScoreboard();
      renderPlayerStats();
    }
    return p;
  }

  /* ==================== Python 多人連線同步模組 (BC整合雙模式) ==================== */
  function postLiveApi(path, payload, onSuccess) {
    if (!state.liveServerMode || !global.fetch) return;
    global.fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (res) {
      if (!res.ok) return null;
      return res.json();
    }).then(function (data) {
      if (data && typeof onSuccess === 'function') onSuccess(data);
    }).catch(function () {});
  }

  function syncLiveRoom() {
    if (!state.liveServerMode || !state.currentTeamId || !global.fetch) return;
    var teamId = state.currentTeamId;
    var url = '/api/room?team=' + encodeURIComponent(teamId) + '&clientId=' + encodeURIComponent(state.clientId);
    global.fetch(url, { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) return null;
        return res.json();
      })
      .then(function (snapshot) {
        if (!snapshot || state.currentTeamId !== teamId) return;
        var room = getOrCreateRoomState(teamId);
        room.onlineRealCount = snapshot.onlineRealCount || 1;
        if (typeof snapshot.homeScore === 'number' && typeof snapshot.awayScore === 'number') {
          room.match.homeScore = snapshot.homeScore;
          room.match.awayScore = snapshot.awayScore;
        }
        if (Array.isArray(snapshot.players) && snapshot.players.length > 0) {
          room.players = snapshot.players;
          room.lastUpdatedPlayerIdx = snapshot.lastUpdatedPlayerIdx;
        }
        if (Array.isArray(snapshot.pbpItems) && snapshot.pbpItems.length > 0) {
          room.pbpItems = snapshot.pbpItems;
        }
        if (Array.isArray(snapshot.messages)) {
          room.messages = snapshot.messages.map(function (m) {
            return {
              type: (m.clientId && m.clientId === state.clientId) ? 'self' : m.type,
              author: m.author,
              time: m.time,
              text: m.text
            };
          });
        }
        renderOnlinePill();
        renderScoreboard();
        renderPlayerStats();
        renderPbpFeed();
        renderChatMessages();
      })
      .catch(function () {});
  }

  function startLivePollLoop() {
    stopLivePollLoop();
    if (!state.liveServerMode || !state.currentTeamId) return;
    state.pollTimerId = setInterval(syncLiveRoom, 1200);
  }

  function stopLivePollLoop() {
    if (state.pollTimerId) {
      clearInterval(state.pollTimerId);
      state.pollTimerId = null;
    }
  }

  function detectServerMode() {
    if (!global.location || global.location.protocol === 'file:' || typeof global.fetch !== 'function') {
      return;
    }
    global.fetch('/api/health', { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) return null;
        return res.json();
      })
      .then(function (info) {
        if (info && info.ok) {
          state.liveServerMode = true;
          if (el.connectionModeChip) {
            el.connectionModeChip.innerHTML =
              '<span class="chip-dot" aria-hidden="true"></span>多人即時連線中';
          }
          if (state.currentTeamId) {
            renderOnlinePill();
            syncLiveRoom();
            startLivePollLoop();
          }
        }
      })
      .catch(function () {});
  }

  /* ==================== 慢聊訊息與模擬賽況 (REQ-04) ==================== */
  function appendRoomMessage(teamId, msgObj) {
    var room = getOrCreateRoomState(teamId);
    room.messages.push(msgObj);
    if (room.messages.length > 80) {
      room.messages.shift();
    }
    if (state.currentTeamId === teamId) {
      renderChatMessages();
    }
  }

  function renderChatMessages() {
    if (!state.currentTeamId) return;
    var room = getOrCreateRoomState(state.currentTeamId);
    el.chatMessages.innerHTML = '';

    room.messages.forEach(function (m) {
      var item = document.createElement('div');
      var cls = 'msg-item';
      if (m.type === 'self') cls += ' is-self';
      else if (m.type === 'helper') cls += ' is-helper';
      else if (m.type === 'system') cls += ' is-system';
      item.className = cls;

      if (m.type === 'system') {
        item.textContent = m.text;
      } else {
        var meta = document.createElement('div');
        meta.className = 'msg-meta';
        var avatar = document.createElement('span');
        avatar.className = 'msg-avatar';
        avatar.textContent = m.type === 'helper' ? '🛡️' : m.author.charAt(0);
        var rolePill = document.createElement('span');
        rolePill.className = 'msg-role-pill';
        rolePill.textContent = m.type === 'self' ? '本人' : (m.type === 'helper' ? '小幫手' : '同隊');
        var authorSpan = document.createElement('span');
        authorSpan.className = 'msg-author';
        authorSpan.textContent = m.author;
        var timeSpan = document.createElement('span');
        timeSpan.className = 'msg-time';
        timeSpan.textContent = m.time;
        meta.appendChild(avatar);
        meta.appendChild(rolePill);
        meta.appendChild(authorSpan);
        meta.appendChild(timeSpan);

        var body = document.createElement('div');
        body.className = 'msg-body';
        body.textContent = m.text;

        item.appendChild(meta);
        item.appendChild(body);
      }
      el.chatMessages.appendChild(item);
    });

    el.chatMessages.scrollTop = el.chatMessages.scrollHeight;
  }

  function triggerSimulatedKeyPlay() {
    if (!state.currentTeamId) return;
    var teamId = state.currentTeamId;
    if (state.liveServerMode) {
      postLiveApi('/api/room/play', { teamId: teamId }, syncLiveRoom);
      return;
    }
    var room = getOrCreateRoomState(teamId);
    var plays = DATA.SIMULATED_PLAYS[teamId] || DATA.SIMULATED_PLAYS.DEFAULT;
    var playText = plays[room.playCursor % plays.length];
    var scorer = tickPlayerStat(teamId, true);
    room.playCursor += 1;

    var statNote = scorer ? '（' + scorer.name + ' ' + scorer.pts + ' 分）' : '';
    var timeStr = formatTimeNow();
    room.pbpItems.push({ time: timeStr, text: playText + statNote });
    renderPbpFeed();

    appendRoomMessage(teamId, {
      type: 'system',
      author: '賽況動態',
      time: timeStr,
      text: playText + statNote
    });
  }

  function startSimLoop() {
    stopSimLoop();
    if (!state.simEnabled || !state.currentTeamId) return;

    state.simTimerId = setInterval(function () {
      if (!state.currentTeamId || !state.simEnabled) return;
      var teamId = state.currentTeamId;
      var room = getOrCreateRoomState(teamId);
      if (state.liveServerMode && room.onlineRealCount >= 2) return;

      var seeds = DATA.TEAM_CHAT_SEEDS[teamId] || DATA.GENERIC_TEAM_SEEDS;
      var nextSeed = seeds[room.seedCursor % seeds.length];
      room.seedCursor += 1;

      if (state.liveServerMode) {
        postLiveApi('/api/room/message', {
          teamId: teamId,
          type: 'fan',
          author: nextSeed.author,
          clientId: 'sim',
          text: nextSeed.text
        }, syncLiveRoom);
        return;
      }

      tickPlayerStat(teamId, false);
      appendRoomMessage(teamId, {
        type: 'fan',
        author: nextSeed.author,
        time: formatTimeNow(),
        text: nextSeed.text
      });
    }, DATA.CONFIG.SIMULATED_CHAT_INTERVAL_MS);
  }

  function stopSimLoop() {
    if (state.simTimerId) {
      clearInterval(state.simTimerId);
      state.simTimerId = null;
    }
  }

  /* ==================== 冷卻倒數與禁言閘門 (REQ-04, REQ-05, REQ-06) ==================== */
  function updateSendGateUI() {
    var gate = LOGIC.getSendGateState(state.cooldownRemaining, state.muteRemaining, el.chatInput.value);
    // 僅在冷卻或禁言期間鎖住送出鈕，避免注音輸入法組字時誤鎖按鈕
    el.sendBtn.disabled = (state.cooldownRemaining > 0 || state.muteRemaining > 0);
    el.sendBtn.textContent = gate.buttonLabel === '送出觀點' ? '送出' : gate.buttonLabel;

    el.chatInput.disabled = state.muteRemaining > 0;
    if (el.charCount) {
      el.charCount.textContent = el.chatInput.value.length + '/160';
    }
    el.gateHint.classList.remove('is-cooldown', 'is-muted');
    if (el.gateProgressFill) {
      el.gateProgressFill.classList.remove('is-muted');
    }

    if (state.muteRemaining > 0) {
      el.gateHint.classList.add('is-muted');
      el.gateHint.textContent = '暫時禁言倒數 ' + state.muteRemaining + ' 秒：冷靜一下，對球不對人。';
      if (el.gateProgressFill) {
        el.gateProgressFill.classList.add('is-muted');
        el.gateProgressFill.style.width = Math.round((state.muteRemaining / DATA.CONFIG.MUTE_SECONDS) * 100) + '%';
      }
    } else if (state.cooldownRemaining > 0) {
      el.gateHint.classList.add('is-cooldown');
      el.gateHint.textContent = state.cooldownSeconds + ' 秒慢聊冷卻中（剩 ' + state.cooldownRemaining + ' 秒），確保每則觀點都能被好好看見。';
      if (el.gateProgressFill) {
        var denom = Math.max(1, state.cooldownSeconds);
        el.gateProgressFill.style.width = Math.round((state.cooldownRemaining / denom) * 100) + '%';
      }
    } else {
      el.gateHint.textContent = '可自由評論戰術、球員表現與裁判尺度，請尊重同隊戰友。';
      if (el.gateProgressFill) {
        el.gateProgressFill.style.width = '0%';
      }
    }
  }

  function startCooldown() {
    if (state.cooldownSeconds <= 0) return;
    if (state.cooldownTimerId) clearInterval(state.cooldownTimerId);
    state.cooldownRemaining = state.cooldownSeconds;
    updateSendGateUI();

    state.cooldownTimerId = setInterval(function () {
      state.cooldownRemaining = Math.max(0, state.cooldownRemaining - 1);
      updateSendGateUI();
      if (state.cooldownRemaining === 0) {
        clearInterval(state.cooldownTimerId);
        state.cooldownTimerId = null;
      }
    }, 1000);
  }

  function startMute(seconds) {
    if (state.muteTimerId) clearInterval(state.muteTimerId);
    state.muteRemaining = seconds;
    updateSendGateUI();

    state.muteTimerId = setInterval(function () {
      state.muteRemaining = Math.max(0, state.muteRemaining - 1);
      updateSendGateUI();
      if (state.muteRemaining === 0) {
        clearInterval(state.muteTimerId);
        state.muteTimerId = null;
        el.personalAlert.classList.add('hidden');
      }
    }, 1000);
  }

  function handleSendSubmit(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!state.currentTeamId) return;
    if (state.muteRemaining > 0 || state.cooldownRemaining > 0) return;

    var rawText = el.chatInput.value.trim();
    if (!rawText) return;

    var senderName = state.nickname.trim() || '主隊球迷（我）';
    var safety = LOGIC.evaluateMessageSafety(rawText, state.warningsCount, DATA);
    state.warningsCount = safety.nextWarnings;

    if (safety.action === 'block_mute') {
      el.personalAlert.textContent = safety.helperMessage;
      el.personalAlert.classList.remove('hidden');
      el.chatInput.value = '';
      startMute(safety.muteSeconds);
      return;
    }

    el.personalAlert.classList.add('hidden');

    appendRoomMessage(state.currentTeamId, {
      type: 'self',
      author: senderName,
      time: formatTimeNow(),
      text: safety.displayText
    });

    if (safety.action === 'warn') {
      appendRoomMessage(state.currentTeamId, {
        type: 'helper',
        author: '系統小幫手（友善調解）',
        time: formatTimeNow(),
        text: safety.helperMessage
      });
    }

    if (state.liveServerMode) {
      var targetTeam = state.currentTeamId;
      postLiveApi('/api/room/message', {
        teamId: targetTeam,
        type: 'fan',
        author: senderName,
        clientId: state.clientId,
        text: safety.displayText
      }, function () {
        if (safety.action === 'warn') {
          postLiveApi('/api/room/message', {
            teamId: targetTeam,
            type: 'helper',
            author: '系統小幫手（友善調解）',
            clientId: 'helper',
            text: safety.helperMessage
          }, syncLiveRoom);
        } else {
          syncLiveRoom();
        }
      });
    }

    el.chatInput.value = '';
    startCooldown();
    updateSendGateUI();
  }

  /* ==================== 事件綁定與啟動 ==================== */
  function bindEvents() {
    el.nicknameInput.value = state.nickname;
    el.nicknameInput.addEventListener('input', function () {
      state.nickname = el.nicknameInput.value;
      safeSet('ballercave_nick', state.nickname);
    });

    el.lobbyCooldownPills.addEventListener('click', function (e) {
      var btn = e.target.closest('.pill-btn');
      if (!btn) return;
      state.cooldownSeconds = Number(btn.getAttribute('data-cooldown'));
      safeSet('ballercave_cooldown', state.cooldownSeconds);
      syncCooldownPills();
    });

    el.confTabs.addEventListener('click', function (e) {
      var btn = e.target.closest('.tab-btn');
      if (!btn) return;
      state.activeConf = btn.getAttribute('data-conf');
      el.confTabs.querySelectorAll('.tab-btn').forEach(function (b) {
        b.classList.toggle('active', b === btn);
      });
      renderTeamsGrid();
    });

    el.teamSearch.addEventListener('input', function () {
      state.searchQuery = el.teamSearch.value;
      renderTeamsGrid();
    });

    el.backLobbyBtn.addEventListener('click', leaveRoom);

    if (el.settingsToggleBtn && el.roomSettingsDrawer) {
      el.settingsToggleBtn.addEventListener('click', function () {
        var isHidden = el.roomSettingsDrawer.classList.toggle('hidden');
        el.settingsToggleBtn.setAttribute('aria-expanded', String(!isHidden));
      });
    }

    el.toggleSimBtn.addEventListener('click', function () {
      state.simEnabled = !state.simEnabled;
      el.toggleSimBtn.textContent = state.simEnabled ? '模擬隊友：開' : '模擬隊友：關';
      el.toggleSimBtn.classList.toggle('active', state.simEnabled);
      el.toggleSimBtn.setAttribute('aria-pressed', String(state.simEnabled));
      if (state.simEnabled) startSimLoop();
      else stopSimLoop();
    });

    el.simPlayBtn.addEventListener('click', triggerSimulatedKeyPlay);
    if (el.quickPlayBtn) {
      el.quickPlayBtn.addEventListener('click', triggerSimulatedKeyPlay);
    }

    if (el.toggleStatsBtn && el.playerStatsPanel) {
      el.toggleStatsBtn.addEventListener('click', function () {
        var collapsed = el.playerStatsPanel.classList.toggle('is-collapsed');
        el.toggleStatsBtn.textContent = collapsed ? '展開' : '收合';
        el.toggleStatsBtn.setAttribute('aria-expanded', String(!collapsed));
      });
    }

    el.chatInput.addEventListener('input', updateSendGateUI);
    el.chatInput.addEventListener('compositionend', updateSendGateUI);
    el.chatInput.addEventListener('keydown', function (e) {
      // 避免中文注音輸入法選字按 Enter 時誤觸送出或被阻擋組字
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        handleSendSubmit(e);
      }
    });
    el.sendBtn.addEventListener('click', handleSendSubmit);
    el.chatForm.addEventListener('submit', handleSendSubmit);

    document.querySelectorAll('.mini-test-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (state.muteRemaining > 0) return;
        el.chatInput.value = btn.getAttribute('data-sample') || '';
        updateSendGateUI();
        el.chatInput.focus();
      });
    });
  }

  function init() {
    cacheDom();
    syncCooldownPills();
    renderSpotlight();
    renderFeaturedMatchups();
    renderTeamsGrid();
    bindEvents();
    detectServerMode();
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
