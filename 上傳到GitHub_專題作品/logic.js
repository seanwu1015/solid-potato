/**
 * FanZone / BallerCave - 核心純邏輯模組
 * 負責：髒字遮蔽 (REQ-05)、只防對人不防對事兩級調解 (REQ-06)、冷卻與禁言計算 (REQ-04)。
 */
(function (global) {
  'use strict';

  function getTeamById(teamId, teams) {
    var list = teams || (global.BALLERCAVE_DATA && global.BALLERCAVE_DATA.NBA_TEAMS) || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === teamId) return list[i];
    }
    return list[0] || null;
  }

  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /**
   * REQ-05: 髒字過濾，將命中的不雅詞彙替換為 ***
   */
  function maskProfanity(rawText, profanityList) {
    var list = profanityList || (global.BALLERCAVE_DATA && global.BALLERCAVE_DATA.PROFANITY_LIST) || [];
    var text = String(rawText || '');
    var maskedCount = 0;

    // 由長到短排序，避免短詞先切碎長詞（如「他媽的」優先於「媽的」）
    var sorted = list.slice().sort(function (a, b) {
      return b.length - a.length;
    });

    for (var i = 0; i < sorted.length; i++) {
      var word = sorted[i];
      if (!word) continue;
      var regex = new RegExp(escapeRegExp(word), 'gi');
      text = text.replace(regex, function () {
        maskedCount += 1;
        return '***';
      });
    }

    return {
      maskedText: text,
      hadProfanity: maskedCount > 0,
      maskedCount: maskedCount
    };
  }

  function matchesAny(text, patterns) {
    for (var i = 0; i < patterns.length; i++) {
      if (patterns[i].test(text)) return true;
    }
    return false;
  }

  function containsAnyWord(text, words) {
    for (var i = 0; i < words.length; i++) {
      if (text.indexOf(words[i]) !== -1) return true;
    }
    return false;
  }

  /**
   * REQ-06: 系統小幫手「只防對人不防對事」兩級調解規則
   * @param {string} rawText 原始輸入（在髒字遮蔽前判斷攻擊意圖，避免被 *** 掩蓋）
   * @param {number} priorWarnings 使用者目前已累積之輕度警告次數
   * @returns {{ action: 'allow'|'warn'|'block_mute', displayText: string, hadProfanity: boolean, helperMessage: string, nextWarnings: number, muteSeconds: number }}
   */
  function evaluateMessageSafety(rawText, priorWarnings, dataRef) {
    var data = dataRef || global.BALLERCAVE_DATA;
    var text = String(rawText || '').trim();
    var warnings = Number(priorWarnings || 0);
    var muteDuration = (data && data.CONFIG && data.CONFIG.MUTE_SECONDS) || 30;

    var profanityResult = maskProfanity(text, data && data.PROFANITY_LIST);
    var isLevel2 = matchesAny(text, (data && data.LEVEL2_PERSONAL_ATTACK_PATTERNS) || []);
    var isLevel1 = !isLevel2 && matchesAny(text, (data && data.LEVEL1_PROVOCATION_PATTERNS) || []);

    // 若未命中任何對球迷的攻擊/挑釁模式，即使有對球賽/裁判/球員吐槽（甚至帶過濾後髒字）也不誤殺為人身攻擊
    if (!isLevel2 && !isLevel1) {
      return {
        action: 'allow',
        displayText: profanityResult.maskedText,
        hadProfanity: profanityResult.hadProfanity,
        helperMessage: '',
        nextWarnings: warnings,
        muteSeconds: 0,
        isOnTopicCritique: containsAnyWord(text, (data && data.ON_TOPIC_CRITIQUE_WORDS) || [])
      };
    }

    // 第二級：明確對球迷人身攻擊，或曾收過警告後再犯輕度挑釁 -> 攔截不上牆 + 30 秒暫時禁言
    if (isLevel2 || warnings >= 1) {
      return {
        action: 'block_mute',
        displayText: '',
        hadProfanity: profanityResult.hadProfanity,
        helperMessage:
          '【系統小幫手攔截】我們是同隊戰友，只對球不對人喔！偵測到針對球迷的人身攻擊或累犯挑釁，此訊息未送出，並啟動 ' +
          muteDuration +
          ' 秒冷靜禁言。',
        nextWarnings: 0,
        muteSeconds: muteDuration,
        isOnTopicCritique: false
      };
    }

    // 第一級：輕度或疑似挑釁 -> 經髒字遮蔽後放行，由小幫手公開溫柔調解
    return {
      action: 'warn',
      displayText: profanityResult.maskedText,
      hadProfanity: profanityResult.hadProfanity,
      helperMessage:
        '【系統小幫手調解】大家支持同一隊都是戰友，吐槽裁判或戰術沒問題，但對人請保持尊重喔！（再次挑釁將啟動 ' +
        muteDuration +
        ' 秒禁言）',
      nextWarnings: warnings + 1,
      muteSeconds: 0,
      isOnTopicCritique: false
    };
  }

  /**
   * 檢查使用者目前是否可發送文字（冷卻倒數與禁言倒數）
   */
  function getSendGateState(cooldownRemainingSec, muteRemainingSec, rawText) {
    if (muteRemainingSec > 0) {
      return {
        canSend: false,
        reason: 'muted',
        buttonLabel: '禁言中 ' + muteRemainingSec + 's'
      };
    }
    if (cooldownRemainingSec > 0) {
      return {
        canSend: false,
        reason: 'cooldown',
        buttonLabel: '冷卻 ' + cooldownRemainingSec + 's'
      };
    }
    if (!String(rawText || '').trim()) {
      return {
        canSend: false,
        reason: 'empty',
        buttonLabel: '送出觀點'
      };
    }
    return {
      canSend: true,
      reason: 'ready',
      buttonLabel: '送出觀點'
    };
  }

  global.BALLERCAVE_LOGIC = {
    getTeamById: getTeamById,
    maskProfanity: maskProfanity,
    evaluateMessageSafety: evaluateMessageSafety,
    getSendGateState: getSendGateState
  };
})(window);
