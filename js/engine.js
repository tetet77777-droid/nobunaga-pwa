// ============================================================
// 信長の野望 - 戦国群雄伝 大志×天下創世 統合エンジン
// ・全28か国・全267武将・全23勢力対応（越中・飛騨・大和・紀伊・若狭・武蔵・上総安房・常陸）
// ・軍団兵種の前回設定記憶＆未設定時「足軽」自動適用
// ・『天下創世』4x4箱庭城下町・隣接ボーナス・天守増築
// ・『信長の野望・大志』流 決戦システム（作戦選択・陣形・自動進行観戦・戦況ゲージ）
// ============================================================

import {
  MAX_CASTLE,
  MAX_FORT,
  BASE_MAX_MINE_LV,
  BASE_MAX_PORT_LV,
  BATTLE_SIZE,
  MAX_KESSEN_TICKS,
  MAP_TYPE_NAMES,
  UNIT_TYPE_LIST,
  TAISHI_TACTICS,
  CASTLE_TOWN_BUILDINGS,
  CASTLE_KEEP_TIERS,
  OFFICER_RANKS,
  SHINSEI_POLICIES,
  TACTICAL_SKILLS,
  COURT_RANKS,
  INITIAL_OFFICER_DB,
  INITIAL_PROVINCES,
  INITIAL_DAIMYO_STATS,
} from "./data.js";

// ------------------------------------------------------------
// 乱数ヘルパー
// ------------------------------------------------------------
export function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function randUniform(min, max) {
  return Math.random() * (max - min) + min;
}

export function randChoice(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// ------------------------------------------------------------
// 軍団兵種の記憶＆フォールバック（「前に設定したのを残す・なければ足軽」）
// ------------------------------------------------------------
export function normalizeUnitType(t) {
  if (!t || typeof t !== "string") return "足軽";
  const trimmed = t.trim();
  if (UNIT_TYPE_LIST.includes(trimmed)) return trimmed;
  if (trimmed.startsWith("騎馬鉄砲") || trimmed.startsWith("鉄騎")) return "鉄騎";
  if (trimmed.startsWith("騎馬")) return "騎馬";
  if (trimmed.startsWith("鉄砲")) return "鉄砲";
  return "足軽";
}

export function getSavedMarchSetup(state, pid) {
  const p = state.provinces?.[pid];
  const raw =
    (p && Array.isArray(p.lastMarchSetup) && p.lastMarchSetup.length > 0 && p.lastMarchSetup) ||
    (Array.isArray(state.savedMarchSetup) && state.savedMarchSetup.length > 0 && state.savedMarchSetup) ||
    [];

  return [0, 1, 2, 3, 4].map((i) => {
    const item = raw[i] || {};
    return {
      type: normalizeUnitType(item.type),
      leader: item.leader || null,
      formation: item.formation || (i === 0 ? "鶴翼" : "魚鱗"),
    };
  });
}

export function saveMarchSetup(state, pid, configs) {
  const normalized = [0, 1, 2, 3, 4].map((i) => {
    const c = configs[i] || {};
    return {
      type: normalizeUnitType(c.type),
      leader: c.leader || null,
      formation: c.formation || (i === 0 ? "鶴翼" : "魚鱗"),
    };
  });
  state.savedMarchSetup = normalized;
  if (state.provinces?.[pid]) {
    state.provinces[pid].lastMarchSetup = structuredClone(normalized);
  }
}

// ------------------------------------------------------------
// ステート初期化＆旧セーブマイグレーション（28か国・4兵種・箱庭対応）
// ------------------------------------------------------------
const UNLOCK_ORDER = [4, 5, 6, 7, 8, 9, 10, 11, 0, 1, 2, 3, 12, 13, 14, 15];

export function getCastleKeepTier(p) {
  const def = p.defense || 0;
  let cur = CASTLE_KEEP_TIERS[0];
  for (const t of CASTLE_KEEP_TIERS) {
    if (def >= t.minDef) cur = t;
  }
  return cur;
}

export function isPlotUnlocked(p, slotIdx) {
  const tier = getCastleKeepTier(p);
  const pos = UNLOCK_ORDER.indexOf(slotIdx);
  return pos !== -1 && pos < tier.slots;
}

export function ensureShinseiFields(state) {
  if (!state.policies) state.policies = {};
  if (typeof state.prestigeBonus !== "number") state.prestigeBonus = 0;
  if (!Array.isArray(state.gushin)) state.gushin = [];
  if (!state.savedTactic) state.savedTactic = "breakthrough";
  if (!Array.isArray(state.savedMarchSetup)) {
    state.savedMarchSetup = [
      { type: "足軽", leader: null, formation: "鶴翼" },
      { type: "足軽", leader: null, formation: "魚鱗" },
      { type: "足軽", leader: null, formation: "魚鱗" },
      { type: "足軽", leader: null, formation: "鶴翼" },
      { type: "足軽", leader: null, formation: "鶴翼" },
    ];
  }
  if (!Array.isArray(state.tickerEvents)) {
    state.tickerEvents = [
      { icon: "🏯", text: "織田信長、清洲城にて天下布武を掲ぐ" },
      { icon: "⚔", text: "全28か国・267武将の群雄割拠が開幕！" },
    ];
  }

  // 新規武将・大名データを補完
  for (const [name, st] of Object.entries(INITIAL_OFFICER_DB)) {
    if (!state.officers[name]) {
      state.officers[name] = structuredClone(st);
    } else if (typeof state.officers[name].merit !== "number") {
      const tot = (st.統率 || 75) + (st.武勇 || 75) + (st.知略 || 75) + (st.政道 || 75);
      state.officers[name].merit = tot >= 355 ? 700 : tot >= 330 ? 380 : tot >= 305 ? 180 : 60;
    }
  }
  for (const [fac, dst] of Object.entries(INITIAL_DAIMYO_STATS)) {
    if (!state.daimyoStats[fac]) {
      state.daimyoStats[fac] = structuredClone(dst);
    }
  }

  // 全28か国補完＆座標・隣接同期
  for (const [pidStr, baseP] of Object.entries(INITIAL_PROVINCES)) {
    if (!state.provinces[pidStr]) {
      state.provinces[pidStr] = structuredClone(baseP);
    } else {
      const p = state.provinces[pidStr];
      p.center = structuredClone(baseP.center);
      p.poly = structuredClone(baseP.poly);
      p.adj = structuredClone(baseP.adj);
      p.castle = baseP.castle;
      p.name = baseP.name;
      if (!p.lord || !p.officers.includes(p.lord)) {
        p.lord = p.officers[0] || p.daimyo;
      }
      if (typeof p.control !== "number") p.control = 65;
      // 前バージョンの装備在庫形式からの復元
      if ((p.cav === 0 && p.gun === 0 && p.drg === 0) && ((p.horses || 0) > 0 || (p.guns || 0) > 0)) {
        const tot = p.ash || 600;
        const moveCav = Math.min(Math.floor(tot * 0.25), p.horses || 0);
        const moveGun = Math.min(Math.floor(tot * 0.25), p.guns || 0);
        const moveDrg = Math.min(Math.floor(tot * 0.1), Math.floor((p.horses || 0) / 2));
        p.ash = Math.max(100, tot - moveCav - moveGun - moveDrg);
        p.cav = moveCav;
        p.gun = moveGun;
        p.drg = moveDrg;
      }
      if (!Array.isArray(p.townGrid) || p.townGrid.length !== 16) {
        p.townGrid = structuredClone(baseP.townGrid);
      }
    }
  }

  if (typeof state.maxAp !== "number") {
    state.maxAp = calcMaxLabor(state);
  }
  if (state.gushin.length === 0) {
    state.gushin = generateGushinProposals(state);
  }
  return state;
}

export function createInitialState() {
  const provinces = structuredClone(INITIAL_PROVINCES);
  const officers = structuredClone(INITIAL_OFFICER_DB);
  const daimyoStats = structuredClone(INITIAL_DAIMYO_STATS);
  const state = {
    selectedPid: 9,
    mapViewMode: "military",
    year: 1551,
    month: 1,
    merchantPresent: true,
    riceRate: 1.0,
    alliances: ["松平"],
    courtRankIdx: 0,
    ap: provinces[9].officers.length,
    maxAp: provinces[9].officers.length,
    policies: {},
    prestigeBonus: 0,
    savedTactic: "breakthrough",
    savedMarchSetup: [
      { type: "足軽", leader: null, formation: "鶴翼" },
      { type: "足軽", leader: null, formation: "魚鱗" },
      { type: "足軽", leader: null, formation: "魚鱗" },
      { type: "足軽", leader: null, formation: "鶴翼" },
      { type: "足軽", leader: null, formation: "鶴翼" },
    ],
    gushin: [],
    tickerEvents: [
      { icon: "🏯", text: "1551年1月 織田信長、尾張・清洲城より出立" },
      { icon: "🤝", text: "松平広忠（岡崎城）と同盟中" },
    ],
    provinces,
    officers,
    daimyoStats,
    logs: [
      "[1551年1月] 織田信長、尾張・清洲城より天下布武の第一歩を踏み出す（全28か国・267武将）。",
    ],
    gameOver: null,
  };
  state.gushin = generateGushinProposals(state);
  return state;
}

export function appendLog(state, text) {
  state.logs.unshift(`[${state.year}年${state.month}月] ${text}`);
  if (state.logs.length > 260) {
    state.logs.length = 260;
  }
}

export function pushTicker(state, icon, text) {
  if (!Array.isArray(state.tickerEvents)) state.tickerEvents = [];
  state.tickerEvents.unshift({ icon, text });
  if (state.tickerEvents.length > 14) {
    state.tickerEvents.length = 14;
  }
}

// ------------------------------------------------------------
// 『天下創世』4x4 城下町グリッド計算＆隣接ボーナス
// ------------------------------------------------------------
export function calcTownGridOutput(state, p) {
  const grid = p.townGrid || Array(16).fill(null);
  let goldIncome = 0;
  let riceHarvestBonus = 0;
  let autoAsh = 0;
  let autoCav = 0;
  let autoGun = 0;
  let autoDrg = 0;
  let cavDiscount = 0;
  let gunDiscount = 0;
  let trainBonus = 0;
  let armsBonus = 0;
  let loyaltyBonus = 0;
  let cultureBonus = 0;
  let prestigeBonus = 0;
  const cellDetails = Array(16).fill(null);

  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  for (let idx = 0; idx < 16; idx++) {
    const cell = grid[idx];
    if (!cell) continue;
    const bDef = CASTLE_TOWN_BUILDINGS.find((b) => b.id === cell.type);
    if (!bDef) continue;

    const r = Math.floor(idx / 4);
    const c = idx % 4;
    let adjMatches = 0;
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < 4 && nc >= 0 && nc < 4) {
        const nb = grid[nr * 4 + nc];
        if (nb && bDef.adjTarget.includes(nb.type)) {
          adjMatches += 1;
        }
      }
    }

    const lv = cell.lv || 1;
    const synMult =
      cell.type === "paddy"
        ? 1.0 + adjMatches * 0.35
        : cell.type === "town" || cell.type === "nanban"
        ? 1.0 + adjMatches * 0.25
        : 1.0 + adjMatches * 0.3;

    if (cell.type === "paddy") {
      riceHarvestBonus += Math.floor(170 * lv * synMult);
    } else if (cell.type === "town") {
      goldIncome += Math.floor(55 * lv * synMult);
    } else if (cell.type === "smith") {
      autoGun += Math.floor(14 * lv * synMult);
      if (lv >= 2) autoDrg += Math.floor(5 * (lv - 1) * synMult);
      gunDiscount += 1;
    } else if (cell.type === "ranch") {
      autoCav += Math.floor(14 * lv * synMult);
      cavDiscount += 1;
    } else if (cell.type === "barracks") {
      autoAsh += Math.floor(28 * lv * synMult);
      trainBonus += 2 * lv;
      if (adjMatches > 0) armsBonus += 2 * lv;
    } else if (cell.type === "temple") {
      loyaltyBonus += 2 * lv;
      cultureBonus += 2 * lv + (adjMatches > 0 ? lv : 0);
      prestigeBonus += 10 * lv;
    } else if (cell.type === "nanban") {
      autoGun += Math.floor(10 * lv * synMult);
      autoDrg += Math.floor(6 * lv * synMult);
      cultureBonus += 3 * lv;
      goldIncome += Math.floor(50 * lv * synMult);
    }

    cellDetails[idx] = {
      ...cell,
      meta: bDef,
      adjMatches,
      synPct: Math.round((synMult - 1.0) * 100),
    };
  }

  return {
    goldIncome,
    riceHarvestBonus,
    autoAsh,
    autoCav,
    autoGun,
    autoDrg,
    cavDiscount: Math.min(1, cavDiscount > 0 ? 1 : 0),
    gunDiscount: Math.min(1, gunDiscount > 0 ? 1 : 0),
    trainBonus,
    armsBonus,
    loyaltyBonus,
    cultureBonus,
    prestigeBonus,
    cellDetails,
  };
}

export function cmdBuildOrUpgradePlot(state, pid, slotIdx, buildingType) {
  const p = state.provinces[pid];
  if (!p || p.owner !== "織田") return { ok: false, msg: "自領の城を選択してください。" };
  if (!isPlotUnlocked(p, slotIdx)) {
    return { ok: false, msg: "この区画は未解放です。「天守増築」で城郭規模を広げてください。" };
  }
  if (state.ap <= 0) return { ok: false, msg: "労力(AP)が不足しています。" };

  const existing = p.townGrid[slotIdx];
  const targetType = existing ? existing.type : buildingType;
  const bDef = CASTLE_TOWN_BUILDINGS.find((b) => b.id === targetType);
  if (!bDef) return { ok: false, msg: "建設する施設を選択してください。" };

  const curLv = existing ? existing.lv : 0;
  if (curLv >= bDef.maxLv) {
    return { ok: false, msg: `${bDef.name}はすでに最大Lv.${bDef.maxLv}です。` };
  }

  const cost = Math.floor(bDef.costGold * (1 + curLv * 0.5));
  if (p.gold < cost) {
    return { ok: false, msg: `資金が不足しています（必要: 金${cost.toLocaleString()}）` };
  }

  p.gold -= cost;
  p.townGrid[slotIdx] = { type: targetType, lv: curLv + 1 };
  p.control = Math.min(100, (p.control ?? 65) + 5);
  state.ap = Math.max(0, state.ap - 1);
  if (p.lord) addOfficerMerit(state, p.lord, 25);

  const actWord = curLv === 0 ? "建設" : "拡張";
  const msg = `${bDef.icon} ${p.castle || p.name}の城下町に【${bDef.name} Lv.${curLv + 1}】を${actWord}！（金-${cost}・労力1 / 掌握+5%）`;
  appendLog(state, msg);
  pushTicker(state, bDef.icon, `${p.castle || p.name}城下に${bDef.name}Lv.${curLv + 1}${actWord}`);
  return { ok: true, msg };
}

export function cmdDemolishPlot(state, pid, slotIdx) {
  const p = state.provinces[pid];
  if (!p || p.owner !== "織田" || !p.townGrid[slotIdx]) {
    return { ok: false, msg: "撤去する施設がありません。" };
  }
  const old = p.townGrid[slotIdx];
  const bDef = CASTLE_TOWN_BUILDINGS.find((b) => b.id === old.type);
  p.townGrid[slotIdx] = null;
  const msg = `${p.castle || p.name}城下の【${bDef?.name || "施設"}】を更地に戻しました（労力消費なし）。`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdUpgradeKeep(state, pid) {
  const p = state.provinces[pid];
  if (!p || p.owner !== "織田") return { ok: false, msg: "自領の城を選択してください。" };
  if (state.ap <= 0) return { ok: false, msg: "労力(AP)が不足しています。" };
  const tier = getCastleKeepTier(p);
  if (tier.tier >= 4 || tier.upgCost <= 0) {
    return { ok: false, msg: "すでに最高規模の【巨城天守】(16区画全解放)です。" };
  }
  if (p.gold < tier.upgCost) {
    return { ok: false, msg: `天守増築には金${tier.upgCost.toLocaleString()}が必要です。` };
  }
  p.gold -= tier.upgCost;
  p.max_def = Math.max(p.max_def, tier.nextDef + 40);
  p.defense = Math.max(p.defense, tier.nextDef);
  state.ap = Math.max(0, state.ap - 1);
  const newTier = getCastleKeepTier(p);
  const msg = `🏯 ${p.castle || p.name}を【${newTier.name}】へ天守増築！城壁${p.defense}・城下区画が${newTier.slots}マスに拡張！`;
  appendLog(state, msg);
  pushTicker(state, "🏯", `${p.castle || p.name}が【${newTier.name}】へ増築！`);
  return { ok: true, msg };
}

// ------------------------------------------------------------
// コア計算（能力・身分・政策・威信・労力・収支予測）
// ------------------------------------------------------------
export function getOffStat(state, name) {
  return (
    state.officers[name] || {
      統率: 78,
      武勇: 78,
      知略: 78,
      政道: 78,
      蛮勇: 60,
      age: 28,
      lifespan: 90,
      alive: true,
      merit: 60,
    }
  );
}

export function getOfficerRank(state, name) {
  const st = getOffStat(state, name);
  const merit = st.merit ?? 60;
  let rank = OFFICER_RANKS[0];
  for (const r of OFFICER_RANKS) {
    if (merit >= r.reqMerit) rank = r;
  }
  return rank;
}

export function addOfficerMerit(state, name, amt) {
  const st = state.officers[name];
  if (!st || !st.alive) return null;
  const oldRank = getOfficerRank(state, name);
  st.merit = (st.merit ?? 60) + amt;
  const newRank = getOfficerRank(state, name);
  if (newRank.id > oldRank.id) {
    const msg = `🎖【昇進】${name}が功績を挙げ【${newRank.name}】へ昇進しました！`;
    appendLog(state, msg);
    pushTicker(state, "🎖", `${name}が${newRank.name}へ昇進`);
    return msg;
  }
  return null;
}

export function getPolicyLv(state, policyId) {
  return state.policies?.[policyId] || 0;
}

export function getTotalPolicyUpkeep(state) {
  let sum = 0;
  for (const pol of SHINSEI_POLICIES) {
    const lv = getPolicyLv(state, pol.id);
    if (lv > 0) sum += pol.upkeep[lv - 1];
  }
  return sum;
}

export function calcOdaPrestige(state) {
  const odaLands = Object.values(state.provinces).filter((p) => p.owner === "織田");
  let score = 50 + odaLands.length * 30 + state.courtRankIdx * 45 + (state.prestigeBonus || 0);
  if (state.provinces[2]?.owner === "織田") score += 120;
  for (const p of odaLands) {
    const tOut = calcTownGridOutput(state, p);
    score += Math.floor(p.culture / 10) + tOut.prestigeBonus;
  }
  for (const pol of SHINSEI_POLICIES) {
    const lv = getPolicyLv(state, pol.id);
    if (lv > 0) score += pol.prestige[lv - 1];
  }
  return score;
}

export function calcMaxLabor(state) {
  const odaLands = Object.values(state.provinces).filter((p) => p.owner === "織田");
  const offCnt = odaLands.reduce((acc, p) => acc + p.officers.length, 0);
  const seidoBonus = getPolicyLv(state, "seido") * 2;
  return Math.max(2, offCnt + seidoBonus);
}

export function getTotalSoldiers(p) {
  return (p.ash || 0) + (p.cav || 0) + (p.gun || 0) + (p.drg || 0);
}

export function calcEffectivePower(ash, cav, gun, drg, tr, ar, leadVal, defVal = 0, fortVal = 0) {
  const unitScore = ash * 1.0 + cav * 1.45 + gun * 1.45 + drg * 1.9;
  const quality = (0.8 + tr / 200.0 + ar / 250.0) * (leadVal / 85.0);
  const castleMult = 1.0 + defVal / 650.0 + fortVal * 0.06;
  return unitScore * quality * castleMult;
}

export function calcMonthlyNetGoldForProvince(state, p) {
  const rakuichiMult = p.owner === "織田" ? 1.0 + getPolicyLv(state, "rakuichi") * 0.2 : 1.0;
  const controlMult = 0.75 + ((p.control ?? 65) / 100.0) * 0.45;
  const tOut = calcTownGridOutput(state, p);

  const monthlyTax = Math.floor(
    p.town * 0.24 * (1.0 + p.culture / 300.0) * Math.min(1.45, 0.85 + p.pop / 240000.0) * rakuichiMult * controlMult
  );
  const upkeepGold = Math.floor(
    (p.cav || 0) * 0.02 + (p.gun || 0) * 0.03 + (p.drg || 0) * 0.045 + (p.fort || 0) * 6
  );
  return monthlyTax - upkeepGold + p.mine * 75 + p.port * 60 + tOut.goldIncome;
}

export function calcMonthlyRiceEatForProvince(p) {
  const tot = getTotalSoldiers(p);
  if (tot <= 0) return 0;
  return Math.max(3, Math.floor(((p.ash || 0) + (p.gun || 0) + ((p.cav || 0) + (p.drg || 0)) * 1.25) / 42.0));
}

export function calcHarvestForProvince(state, p, seasonMult = 3.1) {
  const tOut = calcTownGridOutput(state, p);
  const kangaiMult = p.owner === "織田" ? 1.0 + getPolicyLv(state, "kangai") * 0.2 : 1.0;
  const farmBonus = Math.floor(tOut.riceHarvestBonus * (seasonMult >= 2.5 ? 1.0 : 0.5));
  return (
    Math.floor(p.kokudaka * seasonMult * Math.min(1.4, 0.85 + p.pop / 240000.0) * kangaiMult) +
    farmBonus
  );
}

export function calcOdaMonthlyEstimates(state) {
  const odaLands = Object.values(state.provinces).filter((p) => p.owner === "織田");
  const grossGold = odaLands.reduce((a, p) => a + calcMonthlyNetGoldForProvince(state, p), 0);
  const polUpkeep = getTotalPolicyUpkeep(state);
  const monthlyRiceEat = odaLands.reduce((a, p) => a + calcMonthlyRiceEatForProvince(p), 0);
  const estAutumnHarvest = odaLands.reduce((a, p) => a + calcHarvestForProvince(state, p, 3.1), 0);
  return {
    netGold: grossGold - polUpkeep,
    policyUpkeep: polUpkeep,
    monthlyRiceEat,
    estAutumnHarvest,
  };
}

export function getEffectiveBuyu(state, name, isCharge = false) {
  const st = getOffStat(state, name);
  return st.武勇 + Math.floor(st.蛮勇 * (isCharge ? 0.35 : 0.22));
}

export function getMaxMineLv(p) {
  return Math.min(50, BASE_MAX_MINE_LV + Math.max(0, Math.floor((p.culture - 80) / 4)));
}

export function getMaxPortLv(p) {
  return Math.min(50, BASE_MAX_PORT_LV + Math.max(0, Math.floor((p.culture - 80) / 4)));
}

export function getMaxKokudaka(p) {
  return Math.max(800, Math.floor(p.pop / 75) + Math.floor(p.culture * 9));
}

export function getMaxTown(p) {
  return Math.max(800, Math.floor(p.pop / 75) + Math.floor(p.culture * 11));
}

export function getMaxCulture(p) {
  return p.max_cul ?? 100;
}

export function getMaxPopCap(p) {
  return 35000 + (p.kokudaka + p.town) * 70 + p.culture * 550;
}

export function getBestPolOfficer(state, p) {
  if (!p.officers || p.officers.length === 0) return ["代官", 75];
  let best = p.officers[0];
  let bestVal = getOffStat(state, best).政道;
  for (const o of p.officers) {
    const val = getOffStat(state, o).政道;
    if (val > bestVal) {
      best = o;
      bestVal = val;
    }
  }
  return [best, bestVal];
}

export function getAttackDirection(srcP, dstP) {
  const vx = srcP.center[0] - dstP.center[0];
  const vy = srcP.center[1] - dstP.center[1];
  if (Math.abs(vx) > Math.abs(vy)) {
    return vx > 0 ? { code: "east", name: "東大手口" } : { code: "west", name: "西搦手口" };
  }
  return vy > 0 ? { code: "south", name: "南表街道口" } : { code: "north", name: "北山道口" };
}

export function getCastleGradeInfo(defenseVal, fortCnt) {
  let gradeName, tileLabel, baseMult;
  if (defenseVal >= 360) {
    gradeName = "巨城天守";
    tileLabel = "巨城";
    baseMult = 2.15;
  } else if (defenseVal >= 260) {
    gradeName = "平山城";
    tileLabel = "山城";
    baseMult = 1.85;
  } else if (defenseVal >= 150) {
    gradeName = "平城";
    tileLabel = "平城";
    baseMult = 1.5;
  } else if (defenseVal > 0) {
    gradeName = "砦・土塁";
    tileLabel = "砦";
    baseMult = 1.25;
  } else {
    gradeName = "防壁崩壊";
    tileLabel = "崩壊";
    baseMult = 1.0;
  }
  const totalCastleMult = baseMult + defenseVal / 520.0 + fortCnt * 0.1;
  const dmgCutPct = Math.floor((1.0 - 1.0 / totalCastleMult) * 100);
  const barragePwr =
    defenseVal > 0 || fortCnt > 0 ? Math.floor(defenseVal * 0.12 + fortCnt * 15) : 0;
  return { gradeName, tileLabel, mult: totalCastleMult, cutPct: dmgCutPct, barrage: barragePwr };
}

export function getCurrentRankData(state) {
  return COURT_RANKS[Math.min(COURT_RANKS.length - 1, state.courtRankIdx)];
}

export function handleOfficerDeath(state, deadName) {
  if (state.officers[deadName]) {
    state.officers[deadName].alive = false;
  }
  let affectedFaction = null;
  for (const pid of Object.keys(state.provinces)) {
    const p = state.provinces[pid];
    p.officers = p.officers.filter((o) => o !== deadName);
    p.ronin = p.ronin.filter((r) => r !== deadName);
    if (p.lord === deadName) p.lord = p.officers[0] || p.daimyo;
    if (p.daimyo === deadName) affectedFaction = p.owner;
  }
  let successor = null;
  if (affectedFaction) {
    const facLands = Object.values(state.provinces).filter((p) => p.owner === affectedFaction);
    const allOffs = facLands.flatMap((p) => p.officers);
    if (allOffs.length > 0) {
      allOffs.sort((a, b) => {
        const sa = getOffStat(state, a);
        const sb = getOffStat(state, b);
        return sb.統率 + sb.政道 - (sa.統率 + sa.政道);
      });
      successor = allOffs[0];
    } else {
      successor = `${affectedFaction}一門`;
      for (const p of facLands) {
        if (p.officers.length === 0) p.officers.push(successor);
      }
    }
    for (const p of facLands) {
      p.daimyo = successor;
      if (!p.officers.includes(p.lord)) p.lord = p.officers[0] || successor;
    }
    if (state.daimyoStats[affectedFaction]) {
      state.daimyoStats[affectedFaction].名前 = successor;
    }
  }
  return successor;
}

export function addDaimyoExp(state, faction, amt) {
  const st = state.daimyoStats[faction];
  if (!st) return false;
  if (st.Lv >= 10) {
    st.exp = 0;
    return false;
  }
  st.exp += amt;
  if (st.exp >= st.Lv * 150) {
    st.Lv += 1;
    st.exp = 0;
    st.統率 = Math.min(110, st.統率 + 1);
    st.武勇 = Math.min(110, st.武勇 + 1);
    st.政道 = Math.min(110, st.政道 + 1);
    return true;
  }
  return false;
}

export function checkAutoCourtPromotion(state) {
  const myPids = Object.keys(state.provinces)
    .map(Number)
    .filter((pid) => state.provinces[pid].owner === "織田");
  const numLands = myPids.length;
  const maxCul = myPids.reduce((acc, pid) => Math.max(acc, state.provinces[pid].culture), 50);
  let targetLv = state.courtRankIdx;
  for (const r of COURT_RANKS) {
    if (numLands >= r.req_lands) targetLv = Math.max(targetLv, r.lv);
  }
  if (myPids.includes(2) && targetLv < 3) targetLv = 3;
  if (maxCul >= 90 && targetLv < 2) targetLv = 2;

  if (targetLv > state.courtRankIdx) {
    state.courtRankIdx = targetLv;
    const rData = getCurrentRankData(state);
    const st = state.daimyoStats["織田"];
    st.統率 = Math.min(110, st.統率 + 2);
    st.政道 = Math.min(110, st.政道 + 2);
    for (const pid of myPids) {
      state.provinces[pid].loyalty = Math.min(100, state.provinces[pid].loyalty + 8);
    }
    const msg = `👑 朝廷より官位勅許！当主・${st.名前}に新官位【${rData.title}】が授与されました！`;
    appendLog(state, msg);
    pushTicker(state, "👑", `${st.名前}、${rData.title}に叙任`);
    return msg;
  }
  return null;
}

// ------------------------------------------------------------
// 戦略コマンド群（4兵種徴兵・城主任命・政策・具申・内政・外交・調略・商人・輸送）
// ------------------------------------------------------------
export function cmdAppointLord(state, pid, officerName) {
  const p = state.provinces[pid];
  if (!p || p.owner !== "織田" || !p.officers.includes(officerName)) {
    return { ok: false, msg: "自領に在籍する武将を指定してください。" };
  }
  p.lord = officerName;
  const rk = getOfficerRank(state, officerName);
  const msg = `🏯 ${p.castle || p.name}の城主に【${officerName}】(${rk.name})を任命しました！（労力消費なし）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdEnactPolicy(state, policyId) {
  const pol = SHINSEI_POLICIES.find((x) => x.id === policyId);
  if (!pol) return { ok: false, msg: "政策が見つかりません。" };
  if (state.ap <= 0) return { ok: false, msg: "労力(AP)が不足しています。" };
  const odaLands = Object.values(state.provinces).filter((p) => p.owner === "織田");
  if (odaLands.length < pol.reqLands) {
    return { ok: false, msg: `この政策の発令には織田領 ${pol.reqLands}か国以上が必要です。` };
  }
  const curLv = getPolicyLv(state, policyId);
  if (curLv >= pol.maxLv) return { ok: false, msg: `【${pol.name}】はすでに最大Lv${pol.maxLv}です。` };

  const cost = pol.enactCost[curLv];
  const richest = odaLands.reduce((a, b) => (b.gold > a.gold ? b : a));
  if (richest.gold < cost) {
    return { ok: false, msg: `最大国庫（${richest.name}: 金${richest.gold.toLocaleString()}）に金${cost.toLocaleString()}が必要です。` };
  }

  richest.gold -= cost;
  state.policies[policyId] = curLv + 1;
  state.ap = Math.max(0, state.ap - 1);
  if (policyId === "seido") {
    state.maxAp = calcMaxLabor(state);
    state.ap += 2;
  }
  const msg = `📜 政策【${pol.name} Lv.${curLv + 1}】を発令しました！（発令費: 金${cost.toLocaleString()} / 維持費: ${pol.upkeep[curLv]}/月）`;
  appendLog(state, msg);
  pushTicker(state, "📜", `政策【${pol.name} Lv.${curLv + 1}】発令！`);
  return { ok: true, msg };
}

export function cmdRevokePolicy(state, policyId) {
  const pol = SHINSEI_POLICIES.find((x) => x.id === policyId);
  if (!pol) return { ok: false, msg: "政策が見つかりません。" };
  const curLv = getPolicyLv(state, policyId);
  if (curLv <= 0) return { ok: false, msg: "発令されていません。" };
  state.policies[policyId] = 0;
  state.maxAp = calcMaxLabor(state);
  const msg = `政策【${pol.name}】を撤廃しました。`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function generateGushinProposals(state) {
  const odaPids = Object.keys(state.provinces)
    .map(Number)
    .filter((pid) => state.provinces[pid].owner === "織田");
  if (odaPids.length === 0) return [];

  const proposals = [];
  const sairyoMult = 1.0 + getPolicyLv(state, "sairyo") * 0.25;
  const maxCount = Math.min(5, 3 + (getPolicyLv(state, "sairyo") >= 2 ? 1 : 0));

  const econPid = randChoice(odaPids);
  const econP = state.provinces[econPid];
  const econOff = getBestPolOfficer(state, econP)[0];
  const townGain = Math.floor(55 * sairyoMult);
  proposals.push({
    id: `g_market_${state.year}_${state.month}_${econPid}`,
    type: "market",
    icon: "🏮",
    shortLabel: "市場拡張",
    officer: econOff,
    pid: econPid,
    costGold: 220,
    costAp: 1,
    summary: `${econP.castle || econP.name}の商業 +${townGain}・掌握 +8%`,
    quote: `「殿！${econP.castle || econP.name}の城下に市を広げれば、商業が大きく伸びまする！」`,
  });

  const farmPid = randChoice(odaPids);
  const farmP = state.provinces[farmPid];
  const farmOff = farmP.lord || farmP.officers[0] || "織田家臣";
  const kokuGain = Math.floor(60 * sairyoMult);
  proposals.push({
    id: `g_farm_${state.year}_${state.month}_${farmPid}`,
    type: "farm",
    icon: "🌾",
    shortLabel: "新田開発",
    officer: farmOff,
    pid: farmPid,
    costGold: 220,
    costAp: 1,
    summary: `${farmP.castle || farmP.name}の石高 +${kokuGain}・人口 +1,800`,
    quote: `「${farmP.name}の荒地を開墾し、秋収の兵糧を増やしましょうぞ！」`,
  });

  const adjEnemyPids = [];
  for (const pid of odaPids) {
    for (const a of state.provinces[pid].adj) {
      if (state.provinces[a].owner !== "織田" && !state.alliances.includes(state.provinces[a].owner)) {
        if (!adjEnemyPids.includes(a)) adjEnemyPids.push(a);
      }
    }
  }
  if (adjEnemyPids.length > 0) {
    const tgtPid = randChoice(adjEnemyPids);
    const tgtP = state.provinces[tgtPid];
    const allOdaOffs = odaPids.flatMap((id) => state.provinces[id].officers);
    allOdaOffs.sort((a, b) => getOffStat(state, b).知略 - getOffStat(state, a).知略);
    const schemer = allOdaOffs[0] || "木下藤吉郎";

    const pullable = tgtP.officers.filter((o) => o !== tgtP.daimyo);
    if (pullable.length > 0 && Math.random() < 0.5) {
      const targetOff = randChoice(pullable);
      proposals.push({
        id: `g_pull_${state.year}_${state.month}_${tgtPid}`,
        type: "pull",
        icon: "🕵",
        shortLabel: "引抜工作",
        officer: schemer,
        pid: odaPids[0],
        targetPid: tgtPid,
        targetOfficer: targetOff,
        costGold: 320,
        costAp: 1,
        summary: `${tgtP.name}(${tgtP.owner}家)の【${targetOff}】を織田家へ引き抜く`,
        quote: `「${tgtP.owner}家の${targetOff}に不満の色あり。某が直々に調略し引き抜いてみせましょう！」`,
      });
    } else {
      proposals.push({
        id: `g_burn_${state.year}_${state.month}_${tgtPid}`,
        type: "burn",
        icon: "🔥",
        shortLabel: "焼討調略",
        officer: schemer,
        pid: odaPids[0],
        targetPid: tgtPid,
        costGold: 180,
        costAp: 1,
        summary: `${tgtP.castle || tgtP.name}の兵糧・城壁・守備兵を奇襲焼討`,
        quote: `「${tgtP.castle || tgtP.name}の兵糧蔵に忍びを放ち、敵の出鼻を挫きましょう！」`,
      });
    }
  }

  const roninPid = odaPids.find((id) => state.provinces[id].ronin.length > 0);
  if (roninPid) {
    const rp = state.provinces[roninPid];
    const rName = rp.ronin[0];
    proposals.push({
      id: `g_ronin_${state.year}_${state.month}_${roninPid}`,
      type: "hire_ronin",
      icon: "📜",
      shortLabel: "名将登用",
      officer: rp.lord || rp.officers[0] || "織田信長",
      pid: roninPid,
      targetOfficer: rName,
      costGold: 150,
      costAp: 1,
      summary: `${rp.name}の在野名将【${rName}】を召し抱える`,
      quote: `「${rp.name}に在野の逸材・${rName}殿がおりまする！今すぐ召し抱えるべきです！」`,
    });
  } else {
    const milPid = randChoice(odaPids);
    const mp = state.provinces[milPid];
    const milOff = mp.officers[1 % mp.officers.length] || mp.lord;
    const addTroops = Math.floor(260 * sairyoMult);
    proposals.push({
      id: `g_drill_${state.year}_${state.month}_${milPid}`,
      type: "recruit_boost",
      icon: "⚔",
      shortLabel: "精兵募集",
      officer: milOff,
      pid: milPid,
      costGold: 260,
      costAp: 1,
      summary: `${mp.castle || mp.name}に足軽+${addTroops}・練度+8（民忠低下なし）`,
      quote: `「諸国の兵が集まっております。${mp.castle || mp.name}で精兵を募りましょう！」`,
    });
  }

  return proposals.slice(0, maxCount);
}

export function cmdExecuteGushin(state, proposalId) {
  const idx = (state.gushin || []).findIndex((g) => g.id === proposalId);
  if (idx === -1) return { ok: false, msg: "その具申はすでに処理済みです。" };
  const g = state.gushin[idx];
  if (state.ap < g.costAp) return { ok: false, msg: "労力(AP)が不足しています。" };

  const odaLands = Object.values(state.provinces).filter((p) => p.owner === "織田");
  const payProv =
    state.provinces[g.pid]?.owner === "織田" && state.provinces[g.pid].gold >= g.costGold
      ? state.provinces[g.pid]
      : odaLands.reduce((a, b) => (b.gold > a.gold ? b : a));

  if (!payProv || payProv.gold < g.costGold) {
    return { ok: false, msg: `資金が不足しています（必要: 金${g.costGold}）` };
  }

  payProv.gold -= g.costGold;
  state.ap = Math.max(0, state.ap - g.costAp);
  state.gushin.splice(idx, 1);

  const sairyoMult = 1.0 + getPolicyLv(state, "sairyo") * 0.25;
  let resultMsg = "";

  if (g.type === "market") {
    const p = state.provinces[g.pid];
    const gain = Math.floor(55 * sairyoMult);
    p.town = Math.min(getMaxTown(p), p.town + gain);
    p.control = Math.min(100, (p.control ?? 65) + 8);
    resultMsg = `🏮【具申採用：市場拡張】${g.officer}の献策により${p.castle || p.name}の商業 +${gain}・掌握 +8%！`;
  } else if (g.type === "farm") {
    const p = state.provinces[g.pid];
    const gain = Math.floor(60 * sairyoMult);
    p.kokudaka = Math.min(getMaxKokudaka(p), p.kokudaka + gain);
    p.pop = Math.min(getMaxPopCap(p), p.pop + 1800);
    p.control = Math.min(100, (p.control ?? 65) + 6);
    resultMsg = `🌾【具申採用：新田開発】${g.officer}の献策により${p.castle || p.name}の石高 +${gain}・人口 +1,800！`;
  } else if (g.type === "pull") {
    const tgt = state.provinces[g.targetPid];
    const dst = state.provinces[g.pid];
    const schInt = getOffStat(state, g.officer).知略;
    const prob = Math.min(0.75, 0.42 + (schInt - 80) * 0.01 + getCurrentRankData(state).dip_bonus * 0.5);
    if (tgt && tgt.officers.includes(g.targetOfficer) && Math.random() < prob) {
      tgt.officers = tgt.officers.filter((o) => o !== g.targetOfficer);
      if (tgt.lord === g.targetOfficer) tgt.lord = tgt.officers[0] || tgt.daimyo;
      dst.officers.push(g.targetOfficer);
      resultMsg = `🕵【引抜成功！】${g.officer}の調略により、${tgt.owner}家の【${g.targetOfficer}】が織田家へ寝返りました！`;
      pushTicker(state, "🕵", `${g.targetOfficer}を織田家へ引抜成功！`);
    } else {
      resultMsg = `🕵【引抜失敗】${g.targetOfficer}への調略は敵方の警戒に阻まれ失敗しました。`;
    }
  } else if (g.type === "burn") {
    const tgt = state.provinces[g.targetPid];
    const lr = Math.floor(randInt(400, 750) * sairyoMult);
    const ld = Math.floor(35 * sairyoMult);
    const ls = Math.floor(randInt(70, 140) * sairyoMult);
    tgt.rice = Math.max(0, tgt.rice - lr);
    tgt.defense = Math.max(0, tgt.defense - ld);
    tgt.ash = Math.max(0, tgt.ash - ls);
    resultMsg = `🔥【焼討成功！】${g.officer}の奇襲で${tgt.castle || tgt.name}の兵糧-${lr}・城壁-${ld}・足軽-${ls}！`;
    pushTicker(state, "🔥", `${tgt.castle || tgt.name}への焼討成功`);
  } else if (g.type === "hire_ronin") {
    const p = state.provinces[g.pid];
    if (p.ronin.includes(g.targetOfficer)) {
      p.ronin = p.ronin.filter((r) => r !== g.targetOfficer);
      p.officers.push(g.targetOfficer);
      resultMsg = `📜【名将登用】${g.officer}の推挙により【${g.targetOfficer}】を召し抱えました！`;
      pushTicker(state, "📜", `名将・${g.targetOfficer}が織田家へ仕官`);
    } else {
      resultMsg = "対象の浪人はすでに他家へ仕官していました。";
    }
  } else if (g.type === "recruit_boost") {
    const p = state.provinces[g.pid];
    const add = Math.floor(260 * sairyoMult);
    p.ash += add;
    p.tr = Math.min(100, p.tr + 8);
    resultMsg = `⚔【精兵募集】${g.officer}の献策により${p.castle || p.name}に足軽 +${add}名・練度 +8！`;
  }

  addOfficerMerit(state, g.officer, 40);
  appendLog(state, resultMsg);
  return { ok: true, msg: resultMsg };
}

export function getRecruitUnitCosts(state, p, utype) {
  const teppoLv = p.owner === "織田" ? getPolicyLv(state, "teppo") : 0;
  const tOut = calcTownGridOutput(state, p);
  const gunBase = p.culture >= 70 ? 3 : 4;
  const drgBase = p.culture >= 70 ? 5 : 6;
  const gc =
    utype === "足軽"
      ? 1
      : utype === "騎馬"
      ? Math.max(2, 3 - tOut.cavDiscount)
      : utype === "鉄砲"
      ? Math.max(2, gunBase - (teppoLv >= 1 ? 1 : 0) - tOut.gunDiscount)
      : Math.max(3, drgBase - (teppoLv >= 2 ? 1 : 0) - tOut.gunDiscount);
  const rc = utype === "騎馬" || utype === "鉄騎" ? 2 : 1;
  return { gc, rc };
}

export function cmdRecruit(state, pid, utype, cnt) {
  const p = state.provinces[pid];
  const { gc, rc } = getRecruitUnitCosts(state, p, utype);
  const popLimit = Math.max(0, Math.min(p.pop - 15000, Math.floor(p.pop / 8), 500 * state.ap));
  const maxAfford = Math.min(Math.floor(p.gold / gc), Math.floor(p.rice / rc), popLimit);
  if (cnt < 1 || cnt > maxAfford) {
    return { ok: false, msg: "金・兵糧・徴兵可能人口または労力(AP)が不足しています。" };
  }
  const apUsed = Math.max(1, Math.min(state.ap, Math.ceil(cnt / 500.0)));
  p.gold -= cnt * gc;
  p.rice -= cnt * rc;
  p.pop -= cnt;
  const curTot = getTotalSoldiers(p);
  p.tr = Math.floor((curTot * p.tr + cnt * 32) / (curTot + cnt));
  if (utype === "足軽") p.ash += cnt;
  else if (utype === "騎馬") p.cav += cnt;
  else if (utype === "鉄砲") p.gun += cnt;
  else if (utype === "鉄騎") p.drg += cnt;

  const heinoLv = getPolicyLv(state, "heino");
  const dropMult = heinoLv > 0 ? Math.max(0.35, 1.0 - heinoLv * 0.22) : 1.0;
  const drop = Math.max(1, Math.floor(Math.min(32, Math.max(2, Math.floor(cnt / 38))) * dropMult));
  p.loyalty = Math.max(5, p.loyalty - drop);
  state.ap = Math.max(0, state.ap - apUsed);
  const msg = `${p.castle || p.name}にて【${utype}】を ${cnt}名 徴兵！（消費: 金${(
    cnt * gc
  ).toLocaleString()}・糧${(cnt * rc).toLocaleString()}・労力${apUsed} / 民忠-${drop}）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdTrain(state, pid, inv) {
  const p = state.provinces[pid];
  if (p.tr >= 100) return { ok: false, msg: "訓練度はすでに100です。" };
  const maxR = Math.min(300 * state.ap, p.rice);
  if (inv < 20 || inv > maxR) return { ok: false, msg: "投入兵糧が範囲外です。" };
  const apUsed = Math.max(1, Math.min(state.ap, Math.ceil(inv / 300.0)));
  p.rice -= inv;
  const bestLead = p.officers.reduce((acc, o) => Math.max(acc, getOffStat(state, o).統率), 75);
  const rBonus = getCurrentRankData(state).eff_bonus * (1.0 + getPolicyLv(state, "heino") * 0.12);
  const gain = Math.max(2, Math.floor((inv / 15.0) * (bestLead / 85.0) * rBonus));
  p.tr = Math.min(100, p.tr + gain);
  state.ap = Math.max(0, state.ap - apUsed);
  const msg = `${p.castle || p.name}で軍事教練を実施：訓練度 +${gain} → ${p.tr}（消費: 兵糧${inv}・労力${apUsed}）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdArms(state, pid, inv) {
  const p = state.provinces[pid];
  if (p.ar >= 100) return { ok: false, msg: "武装度はすでに100です。" };
  const maxG = Math.min(300 * state.ap, p.gold);
  if (inv < 20 || inv > maxG) return { ok: false, msg: "投入金が範囲外です。" };
  const apUsed = Math.max(1, Math.min(state.ap, Math.ceil(inv / 300.0)));
  p.gold -= inv;
  const rBonus = getCurrentRankData(state).eff_bonus * (1.0 + getPolicyLv(state, "heino") * 0.12);
  const gain = Math.max(
    2,
    Math.floor((inv / 15.0) * (1.0 + p.port * 0.08 + p.culture / 200.0) * rBonus)
  );
  p.ar = Math.min(100, p.ar + gain);
  state.ap = Math.max(0, state.ap - apUsed);
  const msg = `${p.castle || p.name}で武具調達を実施：武装度 +${gain} → ${p.ar}（消費: 金${inv}・労力${apUsed}）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdInvestLandTown(state, pid, inv) {
  const p = state.provinces[pid];
  const curMaxK = getMaxKokudaka(p);
  const curMaxT = getMaxTown(p);
  if (p.kokudaka >= curMaxK && p.town >= curMaxT) {
    return {
      ok: false,
      msg: "現在の人口・文化規模における石高・商業上限に達しています。「文化振興」を行うか人口の増加を待ってください。",
    };
  }
  const maxInv = Math.min(300 * state.ap, p.gold);
  if (inv < 20 || inv > maxInv) return { ok: false, msg: "投入金が範囲外です。" };
  const apUsed = Math.max(1, Math.min(state.ap, Math.ceil(inv / 300.0)));
  const [bestOff, polVal] = getBestPolOfficer(state, p);
  const rBonus = getCurrentRankData(state).eff_bonus;
  p.gold -= inv;
  const gk = Math.max(4, Math.floor((inv / 6.0) * (polVal / 85.0) * rBonus));
  const gt = Math.max(4, Math.floor((inv / 6.0) * (polVal / 85.0) * rBonus));
  p.kokudaka = Math.min(curMaxK, p.kokudaka + gk);
  p.town = Math.min(curMaxT, p.town + gt);
  p.pop = Math.min(getMaxPopCap(p), p.pop + (gk + gt) * 20);
  p.control = Math.min(100, (p.control ?? 65) + 4 * apUsed);
  state.ap = Math.max(0, state.ap - apUsed);
  addDaimyoExp(state, "織田", 20 * apUsed);
  addOfficerMerit(state, bestOff, 20 * apUsed);
  const msg = `${p.castle || p.name}で開墾・楽市投資：石高+${gk} / 商業+${gt} / 掌握+${4 * apUsed}%（消費: 金${inv}・労力${apUsed}）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdInvestCulture(state, pid, inv) {
  const p = state.provinces[pid];
  const maxInv = Math.min(300 * state.ap, p.gold);
  if (inv < 50 || inv > maxInv) return { ok: false, msg: "投入金が範囲外です。" };
  const apUsed = Math.max(1, Math.min(state.ap, Math.ceil(inv / 300.0)));
  const [bestOff, polVal] = getBestPolOfficer(state, p);
  const rBonus = getCurrentRankData(state).eff_bonus;
  p.gold -= inv;
  p.max_cul = (p.max_cul ?? 100) + 3 * apUsed;
  const gc = Math.max(2, Math.floor((inv / 16.0) * (polVal / 80.0) * rBonus));
  p.culture = Math.min(p.max_cul, p.culture + gc);
  p.loyalty = Math.min(100, p.loyalty + 4 * apUsed);
  state.ap = Math.max(0, state.ap - apUsed);
  addOfficerMerit(state, bestOff, 18 * apUsed);
  const promoMsg = checkAutoCourtPromotion(state);
  const msg =
    `${p.name}で文化・茶の湯振興：文化+${gc} → ${p.culture}/${p.max_cul}（消費: 金${inv}・労力${apUsed}）` +
    (promoMsg ? `\n${promoMsg}` : "");
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdFloodAndAlms(state, pid, inv) {
  const p = state.provinces[pid];
  const maxInv = Math.min(250 * state.ap, p.gold);
  if (inv < 20 || inv > maxInv) return { ok: false, msg: "投入金が範囲外です。" };
  const apUsed = Math.max(1, Math.min(state.ap, Math.ceil(inv / 250.0)));
  const [bestOff, polVal] = getBestPolOfficer(state, p);
  const rBonus = getCurrentRankData(state).eff_bonus;
  p.gold -= inv;
  const gain = Math.max(2, Math.floor((inv / 9.0) * (polVal / 80.0) * rBonus));
  p.flood = Math.min(100, p.flood + gain);
  p.loyalty = Math.min(100, p.loyalty + Math.max(3, Math.floor(gain / 2)));
  p.pop = Math.min(getMaxPopCap(p), p.pop + gain * 35);
  state.ap = Math.max(0, state.ap - apUsed);
  addOfficerMerit(state, bestOff, 15 * apUsed);
  const msg = `${p.name}で治水・施し実施：治水+${gain} → ${p.flood} / 民忠→${p.loyalty}（消費: 金${inv}・労力${apUsed}）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdRepairCastle(state, pid, inv) {
  const p = state.provinces[pid];
  if (p.defense >= p.max_def) return { ok: false, msg: "城壁はすでに最大まで修復されています。" };
  const maxG = Math.min(300 * state.ap, p.gold);
  if (inv < 20 || inv > maxG) return { ok: false, msg: "投入金が範囲外です。" };
  const apUsed = Math.max(1, Math.min(state.ap, Math.ceil(inv / 300.0)));
  const rBonus = getCurrentRankData(state).eff_bonus;
  p.gold -= inv;
  p.defense = Math.min(p.max_def, p.defense + Math.floor(inv * 0.45 * rBonus));
  state.ap = Math.max(0, state.ap - apUsed);
  const msg = `${p.castle || p.name}の城壁を修復：城壁 ${p.defense}/${p.max_def}（消費: 金${inv}・労力${apUsed}）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdBuildFort(state, pid, cnt) {
  const p = state.provinces[pid];
  const maxF = Math.min(MAX_FORT - p.fort, state.ap, Math.floor(p.gold / 350), Math.floor(p.rice / 200));
  if (cnt < 1 || cnt > maxF) return { ok: false, msg: "出丸砦の築造数が上限外または物資・労力不足です。" };
  p.gold -= 350 * cnt;
  p.rice -= 200 * cnt;
  p.fort += cnt;
  p.max_def = Math.min(MAX_CASTLE, p.max_def + 25 * cnt);
  p.defense = Math.min(p.max_def, p.defense + 25 * cnt);
  state.ap = Math.max(0, state.ap - cnt);
  const msg = `${p.castle || p.name}に出丸砦を ${cnt}基 築造（計${p.fort}/${MAX_FORT}基 / 消費: 金${350 * cnt}・兵糧${200 * cnt}・労力${cnt}）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdDigMine(state, pid, cnt) {
  const p = state.provinces[pid];
  const maxM = getMaxMineLv(p);
  const maxUp = Math.min(maxM - p.mine, state.ap * 2, Math.floor(p.gold / 300));
  if (p.mine === 0 || cnt < 1 || cnt > maxUp) {
    return { ok: false, msg: "金山開発が不可能です（上限到達または金・労力不足）。" };
  }
  const apUsed = Math.max(1, Math.min(state.ap, Math.ceil(cnt / 2.0)));
  p.gold -= 300 * cnt;
  p.mine += cnt;
  state.ap = Math.max(0, state.ap - apUsed);
  const msg = `${p.name}の金山を Lv${p.mine}/${maxM} に拡張！（消費: 金${300 * cnt}・労力${apUsed}）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdDevPort(state, pid, cnt) {
  const p = state.provinces[pid];
  const maxP = getMaxPortLv(p);
  const maxUp = Math.min(maxP - p.port, state.ap * 2, Math.floor(p.gold / 250));
  if (p.port === 0 || cnt < 1 || cnt > maxUp) {
    return { ok: false, msg: "港湾開発が不可能です（上限到達または金・労力不足）。" };
  }
  const apUsed = Math.max(1, Math.min(state.ap, Math.ceil(cnt / 2.0)));
  p.gold -= 250 * cnt;
  p.port += cnt;
  p.max_cul = (p.max_cul ?? 100) + 2 * cnt;
  p.culture = Math.min(p.max_cul, p.culture + 3 * cnt);
  p.town = Math.min(getMaxTown(p), p.town + 25 * cnt);
  state.ap = Math.max(0, state.ap - apUsed);
  const msg = `${p.name}の港湾を Lv${p.port}/${maxP} に拡張！（商業+${25 * cnt} / 南蛮文化+${3 * cnt} / 消費: 金${250 * cnt}・労力${apUsed}）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdRecruitRonin(state, pid, roninName) {
  const p = state.provinces[pid];
  if (p.owner !== "織田" || !p.ronin.includes(roninName)) {
    return { ok: false, msg: "対象の浪人が見当たりません。" };
  }
  if (state.ap <= 0 || p.gold < 150) {
    return { ok: false, msg: "仕官支度金（金150）または労力（1）が不足しています。" };
  }
  p.gold -= 150;
  p.ronin = p.ronin.filter((r) => r !== roninName);
  p.officers.push(roninName);
  state.ap = Math.max(0, state.ap - 1);
  const msg = `${p.name}にて名将【${roninName}】を召し抱えました！（消費: 金150・労力1）`;
  appendLog(state, msg);
  pushTicker(state, "📜", `名将・${roninName}を登用`);
  return { ok: true, msg };
}

export function cmdTransferOfficer(state, srcPid, dstPid, offName) {
  const src = state.provinces[srcPid];
  const dst = state.provinces[dstPid];
  if (!src || !dst || src.owner !== "織田" || dst.owner !== "織田") {
    return { ok: false, msg: "自領同士を選択してください。" };
  }
  if (src.officers.length <= 1) {
    return { ok: false, msg: "最低1名の城代武将を残す必要があります。" };
  }
  if (!src.officers.includes(offName) || state.ap <= 0) {
    return { ok: false, msg: "武将または労力(AP)が不足しています。" };
  }
  src.officers = src.officers.filter((o) => o !== offName);
  if (src.lord === offName) src.lord = src.officers[0] || src.daimyo;
  dst.officers.push(offName);
  state.ap = Math.max(0, state.ap - 1);
  const msg = `武将【${offName}】が ${src.castle || src.name} から ${dst.castle || dst.name} へ着任しました！（消費: 労力1）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdCourtDonation(state) {
  if (state.ap <= 0) return { ok: false, msg: "労力(AP)が不足しています。" };
  if (state.courtRankIdx >= COURT_RANKS.length - 1) {
    return { ok: false, msg: "すでに最高官位（征夷大将軍）です。" };
  }
  const myLands = Object.values(state.provinces).filter((v) => v.owner === "織田");
  if (myLands.length === 0) return { ok: false, msg: "自領がありません。" };
  const richest = myLands.reduce((a, b) => (b.gold > a.gold ? b : a));
  const reqGold = 600 + state.courtRankIdx * 300;
  if (richest.gold < reqGold) {
    return { ok: false, msg: `最大国庫（${richest.name}: 金${richest.gold}）に金 ${reqGold} が必要です。` };
  }
  richest.gold -= reqGold;
  state.courtRankIdx += 1;
  const newR = getCurrentRankData(state);
  state.daimyoStats["織田"].統率 = Math.min(110, state.daimyoStats["織田"].統率 + 2);
  state.daimyoStats["織田"].政道 = Math.min(110, state.daimyoStats["織田"].政道 + 2);
  state.ap = Math.max(0, state.ap - 1);
  const msg = `👑 朝廷献金（${richest.name}より金${reqGold}・労力1）により【${newR.title}】に叙任されました！`;
  appendLog(state, msg);
  pushTicker(state, "👑", `${newR.title}に叙任！`);
  return { ok: true, msg };
}

export function cmdAlliance(state, targetPid) {
  if (state.ap <= 0) return { ok: false, msg: "労力(AP)が不足しています。" };
  const p = state.provinces[targetPid];
  const targetOwner = p.owner;
  if (targetOwner === "織田" || state.alliances.includes(targetOwner)) {
    return { ok: false, msg: "すでに自領または同盟済みです。" };
  }
  const myLands = Object.values(state.provinces).filter((v) => v.owner === "織田");
  const richest = myLands.reduce((a, b) => (b.gold > a.gold ? b : a));
  if (richest.gold < 600) return { ok: false, msg: "使者支度金（金600）が不足しています。" };

  const myMaxCulture = myLands.reduce((acc, v) => Math.max(acc, v.culture), 50);
  const rData = getCurrentRankData(state);
  const prestigeBonus = Math.min(0.15, calcOdaPrestige(state) / 3000.0);
  const culBonusProb = (myMaxCulture - 50) * 0.004 + rData.dip_bonus + prestigeBonus;

  richest.gold -= 600;
  state.ap = Math.max(0, state.ap - 1);
  if (Math.random() < Math.min(0.88, 0.5 + culBonusProb)) {
    state.alliances.push(targetOwner);
    const msg = `🤝 ${p.daimyo}（${targetOwner}家）と同盟を締結しました！（消費: 金600・労力1）`;
    appendLog(state, msg);
    pushTicker(state, "🤝", `${targetOwner}家と同盟締結`);
    return { ok: true, msg };
  }
  const msg = `使者を派遣しましたが、${p.daimyo}に同盟を拒絶されました…（消費: 金600・労力1）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdBreakAlliance(state, targetOwner) {
  if (state.ap <= 0) return { ok: false, msg: "労力(AP)が不足しています。" };
  if (!state.alliances.includes(targetOwner)) {
    return { ok: false, msg: "同盟関係にありません。" };
  }
  state.alliances = state.alliances.filter((a) => a !== targetOwner);
  state.ap = Math.max(0, state.ap - 1);
  const msg = `📜 ${targetOwner}家へ手切れ状を送付し、同盟を破棄しました！（消費: 労力1）`;
  appendLog(state, msg);
  pushTicker(state, "📜", `${targetOwner}家との同盟を破棄`);
  return { ok: true, msg };
}

export function cmdThreat(state, targetPid) {
  if (state.ap <= 0) return { ok: false, msg: "労力(AP)が不足しています。" };
  const p = state.provinces[targetPid];
  const targetOwner = p.owner;
  if (targetOwner === "織田") return { ok: false, msg: "自領には実行できません。" };

  const targetLands = Object.values(state.provinces).filter((v) => v.owner === targetOwner);
  state.ap = Math.max(0, state.ap - 1);

  if (targetLands.length >= 2) {
    const msg = `⚔ ${p.daimyo}（${targetOwner}家・領${targetLands.length}国）は「我らにまだ余力あり！」と降伏勧告を一蹴しました！（消費: 労力1）`;
    appendLog(state, msg);
    return { ok: true, msg };
  }

  const myLands = Object.values(state.provinces).filter((v) => v.owner === "織田");
  const pTot = myLands.reduce((acc, v) => acc + getTotalSoldiers(v), 0);
  const tTot = getTotalSoldiers(p);
  const daimyoSt = getOffStat(state, p.daimyo);
  const pridePenalty = (daimyoSt.統率 + daimyoSt.蛮勇) / 400.0;
  const prestigeBonus = Math.min(0.2, calcOdaPrestige(state) / 2500.0);
  const successProb = Math.max(0.12, Math.min(0.65, 0.45 + prestigeBonus - pridePenalty));

  if (pTot >= Math.max(2500, tTot * 3.8) && Math.random() < successProb) {
    const oldDaimyo = p.daimyo;
    const oldOffs = [...p.officers];
    p.owner = "織田";
    p.daimyo = state.daimyoStats["織田"].名前;
    p.control = 40;
    p.officers = [];
    for (const o of oldOffs) {
      if (o === oldDaimyo) p.ronin.push(o);
      else p.officers.push(o);
    }
    if (p.officers.length === 0) p.officers = ["織田城代"];
    p.lord = p.officers[0];

    const promo = checkAutoCourtPromotion(state);
    const msg =
      `⚔ 降伏勧告成功！孤立無援となった${oldDaimyo}はついに【${p.castle || p.name}】を明け渡しました！` +
      (promo ? `\n${promo}` : "");
    appendLog(state, msg);
    pushTicker(state, "🏳", `${p.castle || p.name}が降伏勧告に屈し開城`);
    return { ok: true, msg };
  }

  const msg = `⚔ ${p.daimyo}は城門を固く閉ざし、徹底抗戦を宣言しました！（消費: 労力1）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdNinja(state, targetPid, type) {
  if (state.ap <= 0) return { ok: false, msg: "労力(AP)が不足しています。" };
  const p = state.provinces[targetPid];
  if (p.owner === "織田") return { ok: false, msg: "敵領を選択してください。" };
  const myLands = Object.values(state.provinces).filter((v) => v.owner === "織田");
  const src = myLands.reduce((a, b) => (b.gold > a.gold ? b : a));
  if (src.gold < 150) return { ok: false, msg: "忍び工作資金（金150）が不足しています。" };

  src.gold -= 150;
  state.ap = Math.max(0, state.ap - 1);
  if (type === "arson") {
    if (Math.random() < 0.65) {
      const lr = randInt(300, 700);
      const ls = randInt(40, 100);
      p.rice = Math.max(0, p.rice - lr);
      p.ash = Math.max(0, p.ash - ls);
      p.defense = Math.max(0, p.defense - 25);
      const msg = `🔥 ${p.castle || p.name}への放火工作成功！兵糧 -${lr}、足軽 -${ls}、城壁 -25！（消費: 金150・労力1）`;
      appendLog(state, msg);
      return { ok: true, msg };
    }
    const msg = `${p.name}へ潜入した忍びは捕縛され、放火工作は失敗しました。（消費: 金150・労力1）`;
    appendLog(state, msg);
    return { ok: true, msg };
  } else {
    if (Math.random() < 0.7) {
      p.loyalty = Math.max(5, p.loyalty - 25);
      const msg = `🗣 ${p.name}への流言飛語成功！民忠が -25 低下（現在:${p.loyalty}）！（消費: 金150・労力1）`;
      appendLog(state, msg);
      return { ok: true, msg };
    }
    const msg = `${p.name}での流言は敵奉行に鎮静化されました。（消費: 金150・労力1）`;
    appendLog(state, msg);
    return { ok: true, msg };
  }
}

export function cmdMerchant(state, pid, action, amount = 0) {
  const p = state.provinces[pid];
  if (!state.merchantPresent || p.owner !== "織田" || state.ap <= 0) {
    return { ok: false, msg: "商人取引を実行できません。" };
  }
  const rakuichiDisc = 1.0 - getPolicyLv(state, "rakuichi") * 0.05;
  if (action === "buy_rice") {
    const effRate = Math.max(0.45, state.riceRate * rakuichiDisc);
    const maxB = Math.floor(p.gold / effRate);
    if (amount < 10 || amount > maxB) return { ok: false, msg: "購入量が範囲外です。" };
    const costG = Math.floor(amount * effRate);
    p.gold -= costG;
    p.rice += amount;
    state.ap = Math.max(0, state.ap - 1);
    const msg = `${p.name}にて兵糧 ${amount}石 を購入（消費: 金${costG.toLocaleString()}・労力1）`;
    appendLog(state, msg);
    return { ok: true, msg };
  }
  if (action === "sell_rice") {
    if (amount < 10 || amount > p.rice) return { ok: false, msg: "売却量が範囲外です。" };
    const gainG = Math.floor(amount * state.riceRate * (0.85 + getPolicyLv(state, "rakuichi") * 0.04));
    p.rice -= amount;
    p.gold += gainG;
    state.ap = Math.max(0, state.ap - 1);
    const msg = `${p.name}にて兵糧 ${amount}石 を売却（獲得: 金${gainG.toLocaleString()} / 消費: 兵糧${amount}・労力1）`;
    appendLog(state, msg);
    return { ok: true, msg };
  }
  if (action === "buy_tea") {
    if (p.gold < 300) return { ok: false, msg: "金300が必要です。" };
    p.gold -= 300;
    p.max_cul = (p.max_cul ?? 100) + 8;
    p.culture = Math.min(p.max_cul, p.culture + 12);
    p.loyalty = Math.min(100, p.loyalty + 8);
    state.prestigeBonus = (state.prestigeBonus || 0) + 12;
    state.ap = Math.max(0, state.ap - 1);
    const promo = checkAutoCourtPromotion(state);
    const msg =
      `${p.name}で名物茶器を購入！文化+12 / 文化上限+8 / 威信+12（消費: 金300・労力1）` +
      (promo ? `\n${promo}` : "");
    appendLog(state, msg);
    return { ok: true, msg };
  }
  return { ok: false, msg: "不明な取引です。" };
}

export function cmdTransport(state, srcPid, dstPid, g, r) {
  const src = state.provinces[srcPid];
  const dst = state.provinces[dstPid];
  if (!src || !dst || src.owner !== "織田" || dst.owner !== "織田" || !src.adj.includes(dstPid)) {
    return { ok: false, msg: "隣接する自領を選択してください。" };
  }
  if (state.ap <= 0) return { ok: false, msg: "労力(AP)が不足しています。" };
  if (g < 0 || r < 0 || g > src.gold || r > src.rice || (g === 0 && r === 0)) {
    return { ok: false, msg: "輸送数量が不正です。" };
  }
  src.gold -= g;
  src.rice -= r;
  dst.gold += g;
  dst.rice += r;
  state.ap = Math.max(0, state.ap - 1);
  const msg = `${src.name}から${dst.name}へ 金${g.toLocaleString()}・兵糧${r.toLocaleString()} を輸送しました！（消費: 労力1）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

// ------------------------------------------------------------
// 出陣準備（前回設定した兵種を記憶＆未設定は足軽）
// ------------------------------------------------------------
export function prepareMarch(state, srcPid, targetPid, unitConfigs, cg, cr) {
  const src = state.provinces[srcPid];
  const dst = state.provinces[targetPid];
  if (!src || !dst || src.owner !== "織田") return { ok: false, msg: "自領から出陣してください。" };
  if (state.ap <= 0) return { ok: false, msg: "労力(AP)が不足しています。" };
  if (!src.adj.includes(targetPid)) return { ok: false, msg: `${dst.name}とは街道が直結していません！` };
  if (state.alliances.includes(dst.owner)) {
    return { ok: false, msg: `${dst.daimyo}とは不戦同盟中です！` };
  }
  if (src.officers.length <= 1) {
    return { ok: false, msg: "留守居役を含め2名以上の武将が必要です。" };
  }

  let reqAsh = 0,
    reqCav = 0,
    reqGun = 0,
    reqDrg = 0;
  const normalizedConfigs = unitConfigs.map((cfg, idx) => {
    const t = normalizeUnitType(cfg.type);
    const cnt = Math.max(0, Number(cfg.count) || 0);
    if (t === "足軽") reqAsh += cnt;
    else if (t === "騎馬") reqCav += cnt;
    else if (t === "鉄砲") reqGun += cnt;
    else if (t === "鉄騎") reqDrg += cnt;
    return {
      ...cfg,
      type: t,
      name: `第${idx + 1}部隊(${t})`,
      count: cnt,
      is_general: idx === 0,
      formation: cfg.formation || (idx === 0 ? "鶴翼" : "魚鱗"),
    };
  });

  const tot = reqAsh + reqCav + reqGun + reqDrg;
  if (
    tot === 0 ||
    reqAsh > src.ash ||
    reqCav > src.cav ||
    reqGun > src.gun ||
    reqDrg > src.drg ||
    tot >= getTotalSoldiers(src) ||
    cr < tot ||
    cg < 0 ||
    cg > src.gold ||
    cr > src.rice
  ) {
    return {
      ok: false,
      msg: "各兵種の保有上限・留守居兵1名以上・携帯兵糧（出撃兵数以上）を確認してください。",
    };
  }

  // 出陣した部隊の兵種設定を記憶（次回も同じ兵種を残す）
  saveMarchSetup(state, srcPid, normalizedConfigs);

  state.ap = Math.max(0, state.ap - 1);

  let marchingLeaders = [];
  for (const cfg of normalizedConfigs) {
    if (cfg.count > 0 && !marchingLeaders.includes(cfg.leader)) {
      marchingLeaders.push(cfg.leader);
    }
  }
  if (marchingLeaders.length >= src.officers.length) {
    marchingLeaders = marchingLeaders.slice(0, -1);
  }
  src.officers = src.officers.filter((o) => !marchingLeaders.includes(o));
  if (!src.officers.includes(src.lord)) src.lord = src.officers[0] || src.daimyo;

  src.ash -= reqAsh;
  src.cav -= reqCav;
  src.gun -= reqGun;
  src.drg -= reqDrg;
  src.gold -= cg;
  src.rice -= cr;

  if (dst.owner === "織田") {
    dst.ash += reqAsh;
    dst.cav += reqCav;
    dst.gun += reqGun;
    dst.drg += reqDrg;
    dst.gold += cg;
    dst.rice += cr;
    for (const lName of marchingLeaders) {
      if (!dst.officers.includes(lName)) dst.officers.push(lName);
    }
    const msg = `${src.castle || src.name}の軍勢が ${dst.castle || dst.name} へ入城・合流しました！（兵${tot}名・金${cg}・米${cr}）`;
    appendLog(state, msg);
    return { ok: true, mode: "reinforce", msg };
  }

  return {
    ok: true,
    mode: "battle",
    srcPid,
    targetPid,
    unitConfigs: normalizedConfigs,
    cg,
    cr,
    marchingLeaders,
  };
}

// ============================================================
// 『信長の野望・大志』流 決戦（Kessen）エンジン
// ・開戦前軍議（作戦5種・陣形・配置確認）→ 自動進行観戦（1x/2x/スキップ）
// ・戦況ゲージ（0〜100%）＋ 作戦相性 ＋ 挟撃・釣り野伏せ奇襲・戦法カットイン
// ============================================================
export function getTaishiTacticMeta(tacticId) {
  return TAISHI_TACTICS.find((t) => t.id === tacticId) || TAISHI_TACTICS[0];
}

export function getUnitTypeMatchup(attType, defType) {
  if (attType === "鉄騎") {
    if (defType === "鉄騎") return { mult: 1.0, label: "" };
    return { mult: 1.18, label: "精鋭優位" };
  }
  if (defType === "鉄騎") return { mult: 0.9, label: "対鉄騎" };
  if (
    (attType === "騎馬" && defType === "鉄砲") ||
    (attType === "鉄砲" && defType === "足軽") ||
    (attType === "足軽" && defType === "騎馬")
  ) {
    return { mult: 1.3, label: `有利(${attType[0]}＞${defType[0]})` };
  }
  if (
    (attType === "鉄砲" && defType === "騎馬") ||
    (attType === "足軽" && defType === "鉄砲") ||
    (attType === "騎馬" && defType === "足軽")
  ) {
    return { mult: 0.82, label: `不利(${attType[0]}＜${defType[0]})` };
  }
  return { mult: 1.0, label: "" };
}

export function getUnitTacticalSkill(state, unit) {
  if (!unit) return TACTICAL_SKILLS.kobu;
  for (const key of ["sandan", "akazonae", "kurumagakari", "shinsan"]) {
    const sk = TACTICAL_SKILLS[key];
    if (sk.officers.includes(unit.leader)) return sk;
  }
  const st = getOffStat(state, unit.leader);
  if (unit.type === "鉄砲" || unit.type === "鉄騎") return TACTICAL_SKILLS.sandan;
  if (unit.type === "騎馬") return TACTICAL_SKILLS.akazonae;
  if (st.知略 >= 88) return TACTICAL_SKILLS.shinsan;
  if (st.武勇 >= 88) return TACTICAL_SKILLS.kurumagakari;
  return TACTICAL_SKILLS.kobu;
}

export function isPincerAttack(battle, att, dfn) {
  const oppY = 2 * dfn.y - att.y;
  const oppX = 2 * dfn.x - att.x;
  if (oppY < 0 || oppY >= BATTLE_SIZE || oppX < 0 || oppX >= BATTLE_SIZE) return false;
  const oppU = findKessenUnitAt(battle, oppY, oppX);
  return Boolean(oppU && oppU.alive && oppU.owner === att.owner && oppU.id !== att.id);
}

export function findKessenUnitAt(battle, y, x) {
  for (const u of [...battle.playerUnits, ...battle.enemyUnits]) {
    if (u.alive && u.y === y && u.x === x) return u;
  }
  return null;
}

function transformCoord(y, x, dirCode) {
  const N = BATTLE_SIZE - 1;
  if (dirCode === "south") return [y, x];
  if (dirCode === "north") return [N - y, N - x];
  if (dirCode === "east") return [x, y];
  if (dirCode === "west") return [N - x, N - y];
  return [y, x];
}

function getDirectionalSpawnCoords(dirCode) {
  const baseAtk = [
    [7, 3],
    [7, 1],
    [7, 5],
    [6, 2],
    [6, 4],
  ];
  const baseDef = [
    [0, 3],
    [1, 1],
    [1, 5],
    [1, 2],
    [1, 4],
  ];
  return [
    baseAtk.map(([y, x]) => transformCoord(y, x, dirCode)),
    baseDef.map(([y, x]) => transformCoord(y, x, dirCode)),
  ];
}

function generateProvincialTerrain(bType, dirCode, fortCount) {
  const baseT = Array.from({ length: BATTLE_SIZE }, () => Array(BATTLE_SIZE).fill(0));
  for (let x = 2; x < 6; x++) {
    baseT[0][x] = 3;
    baseT[1][x] = 3;
  }
  if (bType === "mountain") {
    for (let y = 2; y < 7; y++) {
      baseT[y][0] = 4;
      baseT[y][7] = 4;
    }
    baseT[3][2] = 4;
    baseT[3][5] = 4;
    baseT[4][2] = 1;
    baseT[4][5] = 1;
  } else if (bType === "river") {
    for (let x = 0; x < BATTLE_SIZE; x++) {
      baseT[3][x] = 2;
      baseT[4][x] = 2;
    }
    baseT[3][2] = 5;
    baseT[4][2] = 5;
    baseT[3][5] = 5;
    baseT[4][5] = 5;
    baseT[2][2] = 3;
    baseT[2][5] = 3;
  } else if (bType === "coast") {
    for (let y = 0; y < BATTLE_SIZE; y++) {
      baseT[y][0] = 2;
      if ([2, 3, 4, 5].includes(y)) baseT[y][1] = 2;
    }
    baseT[2][6] = 4;
    baseT[3][6] = 4;
    baseT[4][6] = 1;
  } else if (bType === "fortress") {
    for (const x of [1, 2, 5, 6]) {
      baseT[2][x] = 3;
      baseT[4][x] = 3;
    }
    for (const x of [0, 3, 4, 7]) {
      baseT[3][x] = 1;
    }
  } else {
    baseT[3][1] = 1;
    baseT[3][6] = 1;
    baseT[4][3] = 2;
    baseT[4][4] = 2;
  }

  let placed = 0;
  for (const [fy, fx] of [
    [2, 3],
    [2, 4],
    [2, 1],
    [2, 6],
    [3, 3],
    [3, 4],
  ]) {
    if (placed >= fortCount) break;
    if (![2, 4, 5].includes(baseT[fy][fx])) {
      baseT[fy][fx] = 6;
      placed += 1;
    }
  }

  const rotT = Array.from({ length: BATTLE_SIZE }, () => Array(BATTLE_SIZE).fill(0));
  for (let y = 0; y < BATTLE_SIZE; y++) {
    for (let x = 0; x < BATTLE_SIZE; x++) {
      const [ny, nx] = transformCoord(y, x, dirCode);
      rotT[ny][nx] = baseT[y][x];
    }
  }
  return rotT;
}

function buildCustomKessenArmy(configs, owner, coords) {
  const units = [];
  configs.forEach((cfg, i) => {
    const cnt = Math.max(0, Number(cfg.count) || 0);
    if (cnt > 0 && i < coords.length) {
      const [y, x] = coords[i];
      const uType = normalizeUnitType(cfg.type);
      units.push({
        id: i + 1,
        name: `第${i + 1}部隊(${uType})`,
        leader: cfg.leader,
        count: cnt,
        max_count: cnt,
        type: uType,
        is_general: i === 0,
        owner,
        y,
        x,
        alive: true,
        confused: false,
        formation: cfg.formation || (i === 0 ? "鶴翼" : "魚鱗"),
        morale: 100,
        gauge: 35,
        role: i === 0 ? "main" : i === 1 || i === 2 ? "flank" : "vanguard",
      });
    }
  });
  return units;
}

function buildAutoKessenArmy(state, owner, troops, officers, coords, isDefender) {
  const units = [];
  const offs =
    officers && officers.length > 0
      ? officers
      : [state.daimyoStats[owner]?.名前 || "守備大将"];
  const a = troops.ash || 0,
    c = troops.cav || 0,
    g = troops.gun || 0,
    d = troops.drg || 0;
  const u1Cnt = Math.max(25, Math.floor(a / 2));
  const u5Cnt = Math.max(0, a - u1Cnt);

  const data = [
    ["第1部隊(本陣)", offs[0], u1Cnt, "足軽", true, isDefender ? "方円" : "鶴翼", "main"],
    ["第2部隊(鉄騎)", offs[1 % offs.length], d, "鉄騎", false, "魚鱗", "flank"],
    ["第3部隊(騎馬)", offs[2 % offs.length], c, "騎馬", false, "魚鱗", "flank"],
    ["第4部隊(鉄砲)", offs[3 % offs.length], g, "鉄砲", false, "鶴翼", "vanguard"],
    ["第5部隊(足軽)", offs[4 % offs.length], u5Cnt, "足軽", false, "鶴翼", "vanguard"],
  ];
  data.forEach(([uname, leader, cnt, utype, isGen, form, role], i) => {
    if (cnt > 0 && i < coords.length) {
      const [y, x] = coords[i];
      units.push({
        id: i + 1,
        name: uname,
        leader,
        count: cnt,
        max_count: cnt,
        type: utype,
        is_general: isGen,
        owner,
        y,
        x,
        alive: true,
        confused: false,
        formation: form,
        morale: 100,
        gauge: 30,
        role,
      });
    }
  });
  return units;
}

function chooseAiTactic(owner, isDefender) {
  if (isDefender) return randChoice(["fortify", "volley", "ambush"]);
  if (owner === "武田" || owner === "長尾") return randChoice(["breakthrough", "encircle"]);
  if (owner === "本願寺" || owner === "雑賀" || owner === "商人") return "volley";
  if (owner === "百地" || owner === "斎藤" || owner === "浅井") return "ambush";
  return randChoice(["breakthrough", "encircle", "volley", "fortify"]);
}

export function createKessenState(
  state,
  {
    srcPid,
    dstPid,
    playerConfigs,
    carGold = 0,
    carRice = 0,
    isPlayerDefender = false,
    aiAtkTroops = null,
    marchingLeaders = [],
    defenseContext = null,
  }
) {
  const src = state.provinces[srcPid];
  const dst = state.provinces[dstPid];
  const bMapType = dst.b_map || "plain";
  const atkDir = getAttackDirection(src, dst);
  const rW = Math.random();
  const weather = rW < 0.22 ? "雨" : rW < 0.42 ? "濃霧" : "晴れ";
  const terrain = generateProvincialTerrain(bMapType, atkDir.code, dst.fort || 0);
  const [atkCoords, defCoords] = getDirectionalSpawnCoords(atkDir.code);

  // 要所（2箇所）
  const kpCandidates = [
    transformCoord(3, 2, atkDir.code),
    transformCoord(4, 5, atkDir.code),
    transformCoord(4, 2, atkDir.code),
    transformCoord(3, 5, atkDir.code),
  ];
  const keyPoints = [];
  for (const [ky, kx] of kpCandidates) {
    if (keyPoints.length >= 2) break;
    if (terrain[ky][kx] !== 2 && terrain[ky][kx] !== 4) {
      keyPoints.push({ y: ky, x: kx, owner: null, name: keyPoints.length === 0 ? "要所・甲" : "要所・乙" });
    }
  }

  let playerUnits, enemyUnits;
  if (!isPlayerDefender) {
    playerUnits = buildCustomKessenArmy(playerConfigs, "織田", atkCoords);
    const defT = { ash: dst.ash, cav: dst.cav, gun: dst.gun, drg: dst.drg };
    enemyUnits = buildAutoKessenArmy(state, dst.owner, defT, dst.officers, defCoords, true);
  } else {
    playerUnits = buildCustomKessenArmy(playerConfigs, "織田", defCoords);
    enemyUnits = buildAutoKessenArmy(state, src.owner, aiAtkTroops, src.officers, atkCoords, false);
  }

  const initialTotalTroops =
    playerUnits.reduce((a, u) => a + u.count, 0) + enemyUnits.reduce((a, u) => a + u.count, 0);

  const aiOwner = isPlayerDefender ? src.owner : dst.owner;
  const enemyTactic = chooseAiTactic(aiOwner, !isPlayerDefender);
  const playerTactic = state.savedTactic || (isPlayerDefender ? "fortify" : "breakthrough");

  return {
    srcPid,
    dstPid,
    bMapType,
    mapTypeName: MAP_TYPE_NAMES[bMapType] || "野戦",
    atkDirCode: atkDir.code,
    atkDirName: atkDir.name,
    carGold,
    carRice,
    isPlayerDefender,
    marchingLeaders,
    defenseContext,
    attOwner: src.owner,
    defOwner: dst.owner,
    weather,
    terrain,
    keyPoints,
    playerUnits,
    enemyUnits,
    initialTotalTroops,
    playerTactic,
    enemyTactic,
    councilPhase: true, // 開戦前軍議フェイズ
    selectedCouncilUnitId: playerUnits[0]?.id ?? null,
    tickNum: 0,
    paused: true,
    speed: 1,
    warGauge: 50, // 大志・戦況ゲージ (0=織田総崩れ / 50=拮抗 / 100=敵総崩れ)
    battleEnded: false,
    victory: null,
    endReason: "",
    killedInAction: [],
    fxList: [],
    cutin: null,
    kessenLogs: [
      `【大志決戦・軍議】${dst.castle || dst.name}合戦！作戦と陣形を決定し「⚔ 決戦開始」を押してください。`,
    ],
  };
}

export function kessenSetPlayerTactic(state, battle, tacticId) {
  if (!TAISHI_TACTICS.some((t) => t.id === tacticId)) return;
  battle.playerTactic = tacticId;
  state.savedTactic = tacticId;
  const tMeta = getTaishiTacticMeta(tacticId);
  // 作戦に応じた推奨陣形を自動セット
  for (const u of battle.playerUnits) {
    if (!u.alive) continue;
    if (tacticId === "breakthrough") u.formation = "魚鱗";
    else if (tacticId === "encircle") u.formation = u.is_general ? "鶴翼" : "魚鱗";
    else if (tacticId === "ambush") u.formation = "鶴翼";
    else if (tacticId === "volley") u.formation = u.type === "鉄砲" || u.type === "鉄騎" ? "鶴翼" : "方円";
    else if (tacticId === "fortify") u.formation = "方円";
  }
  battle.kessenLogs.unshift(`📜 作戦を【${tMeta.name}】に設定（${tMeta.desc}）`);
}

export function kessenCycleUnitFormation(battle, unitId) {
  const u = battle.playerUnits.find((x) => x.id === unitId && x.alive);
  if (!u) return;
  const order = ["魚鱗", "鶴翼", "方円"];
  u.formation = order[(order.indexOf(u.formation) + 1) % 3];
}

export function kessenStartAutoBattle(battle) {
  battle.councilPhase = false;
  battle.paused = false;

  const pTac = getTaishiTacticMeta(battle.playerTactic);
  const eTac = getTaishiTacticMeta(battle.enemyTactic);
  let startShift = 0;
  let matchNote = `敵軍の作戦は【${eTac.name}】！`;

  if (pTac.beats === eTac.id) {
    startShift = 8;
    matchNote = `✨作戦看破！我が軍の【${pTac.name}】が敵の【${eTac.name}】に完全優位！（開戦戦況 +8%）`;
  } else if (eTac.beats === pTac.id) {
    startShift = -7;
    matchNote = `⚠敵の【${eTac.name}】が我が【${pTac.name}】に有利！（開戦戦況 -7%）`;
  }

  if (battle.tickNum === 0) {
    battle.warGauge = Math.max(20, Math.min(80, 50 + startShift));
  }
  battle.cutin = {
    title: `⚔ 決戦開始！【${pTac.name}】 vs 【${eTac.name}】`,
    subtitle: matchNote,
  };
  battle.kessenLogs.unshift(matchNote);
}

// ------------------------------------------------------------
// 『大志』自動進行1刻（全軍が作戦・陣形・個性に従って自律行動＆自動決着）
// ------------------------------------------------------------
export function stepKessenTick(state, battle) {
  if (battle.battleEnded || battle.councilPhase) return;

  battle.tickNum += 1;
  battle.fxList = [];
  battle.cutin = null;

  if (battle.tickNum > MAX_KESSEN_TICKS) {
    if (battle.isPlayerDefender) {
      battle.endReason = `${MAX_KESSEN_TICKS}刻にわたり城を守り抜き、寄せ手は兵糧が尽きて撤退しました！`;
      finishKessen(battle, true);
    } else {
      battle.endReason = `${MAX_KESSEN_TICKS}刻が経過し兵糧が尽きたため、やむなく撤退します。`;
      finishKessen(battle, false);
    }
    return;
  }

  if (battle.tickNum % 8 === 0 && Math.random() < 0.3) {
    battle.weather = randChoice(["晴れ", "晴れ", "濃霧", "雨"]);
    battle.kessenLogs.unshift(`🌤 戦場の天候が【${battle.weather}】に変化！`);
  }

  // 城郭からの狭間迎撃（3刻ごと）
  const dst = state.provinces[battle.dstPid];
  if (battle.tickNum % 3 === 0 && (dst.defense > 0 || dst.fort > 0)) {
    const cInfo = getCastleGradeInfo(dst.defense, dst.fort);
    const defUnits = battle.isPlayerDefender ? battle.playerUnits : battle.enemyUnits;
    const atkUnits = battle.isPlayerDefender ? battle.enemyUnits : battle.playerUnits;
    const manned = defUnits.filter((u) => u.alive && [3, 6].includes(battle.terrain[u.y][u.x]));
    if (manned.length > 0 && cInfo.barrage > 0) {
      for (const au of atkUnits) {
        if (!au.alive) continue;
        const adj = manned.find((du) => Math.abs(au.y - du.y) + Math.abs(au.x - du.x) === 1);
        if (adj) {
          const dmg = Math.max(12, Math.floor(cInfo.barrage * 0.75 * randUniform(0.85, 1.15)));
          au.count -= dmg;
          battle.fxList.push({ type: "dmg", y: au.y, x: au.x, text: `🏯-${dmg}`, color: "#fb923c" });
          if (au.count <= 0) {
            au.alive = false;
            checkKiaRisk(state, battle, au, true);
          }
        }
      }
    }
  }

  const allUnits = [...battle.playerUnits, ...battle.enemyUnits].filter((u) => u.alive);
  allUnits.sort((a, b) => getOffStat(state, b.leader).統率 - getOffStat(state, a.leader).統率);

  const horoBonus = getPolicyLv(state, "horoshu") * 3;
  const teppoBonus = 1.0 + getPolicyLv(state, "teppo") * 0.14;
  const tenkaBonus = 1.0 + getPolicyLv(state, "tenkafubu") * 0.12;

  for (const u of allUnits) {
    if (!u.alive) continue;

    if (u.confused) {
      if (Math.random() < 0.48) u.confused = false;
      else continue;
    }

    const isOda = u.owner === "織田";
    const myTac = getTaishiTacticMeta(isOda ? battle.playerTactic : battle.enemyTactic);
    const oppTac = getTaishiTacticMeta(isOda ? battle.enemyTactic : battle.playerTactic);
    const tacticCounterMult = myTac.beats === oppTac.id ? 1.16 : oppTac.beats === myTac.id ? 0.9 : 1.0;

    const gaugeAdd =
      (myTac.id === "fortify" ? 24 : 18) + (isOda ? horoBonus : 0);
    u.gauge = Math.min(100, (u.gauge || 0) + gaugeAdd);

    const enemies = (isOda ? battle.enemyUnits : battle.playerUnits).filter((e) => e.alive);
    if (enemies.length === 0) break;

    // 1. 戦法ゲージ100%で自動戦法発動！
    if (u.gauge >= 100) {
      u.gauge = 0;
      const skill = getUnitTacticalSkill(state, u);
      if (isOda) addOfficerMerit(state, u.leader, 25);

      if (skill.id === "kobu") {
        const allies = isOda ? battle.playerUnits : battle.enemyUnits;
        for (const a of allies) {
          if (a.alive) {
            a.morale = Math.min(100, a.morale + 20);
            a.count += Math.min(a.max_count - a.count, Math.floor(a.max_count * 0.08));
          }
        }
        battle.warGauge = Math.max(0, Math.min(100, battle.warGauge + (isOda ? 7 : -7)));
        battle.fxList.push({ type: "skill", y: u.y, x: u.x, text: `⚡${skill.name.slice(0, 4)}`, color: "#fef08a" });
        battle.kessenLogs.unshift(`⚡ ${u.owner}軍・${u.leader}が戦法【${skill.name}】を発動！全軍士気向上！`);
        continue;
      }

      enemies.sort(
        (a, b) =>
          Math.abs(a.y - u.y) + Math.abs(a.x - u.x) - (Math.abs(b.y - u.y) + Math.abs(b.x - u.x))
      );
      const tgt = enemies[0];
      const st = getOffStat(state, u.leader);
      const effB = getEffectiveBuyu(state, u.leader, true);
      const sDmg = Math.max(
        28,
        Math.floor(
          u.count *
            0.56 *
            tacticCounterMult *
            (isOda ? tenkaBonus : 1.0) *
            ((st.統率 + effB) / 165.0) +
            randInt(25, 48)
        )
      );
      tgt.count -= sDmg;
      tgt.confused = true;
      tgt.morale = Math.max(0, tgt.morale - 22);
      battle.fxList.push({ type: "beam", y: u.y, x: u.x, y2: tgt.y, x2: tgt.x, color: isOda ? "#facc15" : "#fb7185" });
      battle.fxList.push({ type: "dmg", y: tgt.y, x: tgt.x, text: `⚡-${sDmg}`, color: "#fef08a" });
      battle.warGauge = Math.max(0, Math.min(100, battle.warGauge + (isOda ? 9 : -9)));
      battle.cutin = {
        title: `⚡ 戦法発動【${skill.name}】`,
        subtitle: `${u.owner}軍・${u.leader}隊が${tgt.leader}隊へ ${sDmg} の大打撃！`,
      };
      battle.kessenLogs.unshift(`⚡ ${u.leader}の戦法【${skill.name}】炸裂！${tgt.leader}隊に-${sDmg}＆混乱！`);
      if (tgt.count <= 0) {
        tgt.alive = false;
        battle.warGauge = Math.max(0, Math.min(100, battle.warGauge + (isOda ? 14 : -14)));
        checkKiaRisk(state, battle, tgt, true);
      }
      continue;
    }

    // 2. 遠距離射撃（鉄砲・鉄騎）
    if (u.type === "鉄砲" || u.type === "鉄騎") {
      const maxR = u.type === "鉄騎" ? 2 : 3;
      const shootable = enemies.filter((e) => {
        const d = Math.abs(e.y - u.y) + Math.abs(e.x - u.x);
        return d >= 1 && d <= maxR;
      });
      if (shootable.length > 0) {
        shootable.sort((a, b) => a.count - b.count);
        const dfn = shootable[0];
        executeAutoVolley(state, battle, u, dfn, myTac, oppTac, tacticCounterMult, teppoBonus, tenkaBonus);
        continue;
      }
    }

    // 3. 隣接白兵交戦
    const adjEnemies = enemies.filter((e) => Math.abs(e.y - u.y) + Math.abs(e.x - u.x) === 1);
    if (adjEnemies.length > 0) {
      adjEnemies.sort((a, b) => a.count - b.count);
      executeAutoMelee(state, battle, u, adjEnemies[0], myTac, oppTac, tacticCounterMult, tenkaBonus);
      continue;
    }

    // 4. 作戦アルゴリズムに基づく自動進軍
    executeAutoMovement(battle, u, enemies, myTac);
  }

  // 要所制圧による戦況ゲージ変動
  const odaKp = (battle.keyPoints || []).filter((k) => k.owner === "織田").length;
  const eneKp = (battle.keyPoints || []).filter((k) => k.owner && k.owner !== "織田").length;
  if (odaKp !== eneKp) {
    battle.warGauge = Math.max(0, Math.min(100, battle.warGauge + (odaKp - eneKp) * 3));
  }

  checkKessenEnd(battle);
}

function executeAutoMovement(battle, u, enemies, myTac) {
  // 鉄壁堅守の本陣は城・本陣位置を死守
  if (myTac.id === "fortify" && u.is_general) return;

  // 釣り野伏せの最初の3刻は前衛が誘引のため後退・待機
  if (myTac.id === "ambush" && battle.tickNum <= 3 && u.role === "vanguard") {
    return;
  }

  let targetY = enemies[0].y;
  let targetX = enemies[0].x;

  if (myTac.id === "encircle" && u.role === "flank") {
    // 鶴翼包囲：左右両翼へ回り込んで挟撃位置を目指す
    const eGen = enemies.find((e) => e.is_general) || enemies[0];
    const sideX = u.id % 2 === 1 ? Math.max(0, eGen.x - 1) : Math.min(BATTLE_SIZE - 1, eGen.x + 1);
    targetY = eGen.y;
    targetX = sideX;
  } else if (myTac.id === "ambush" && u.role === "flank") {
    // 釣り野伏せ：側面から中央の敵へ奇襲突入
    enemies.sort(
      (a, b) =>
        Math.abs(a.y - u.y) + Math.abs(a.x - u.x) - (Math.abs(b.y - u.y) + Math.abs(b.x - u.x))
    );
    targetY = enemies[0].y;
    targetX = enemies[0].x;
  } else {
    // 要所または最寄りの敵へ進軍
    const openKp = (battle.keyPoints || []).find((k) => k.owner !== u.owner);
    if (openKp && u.id === 4) {
      targetY = openKp.y;
      targetX = openKp.x;
    } else {
      enemies.sort(
        (a, b) =>
          Math.abs(a.y - u.y) + Math.abs(a.x - u.x) - (Math.abs(b.y - u.y) + Math.abs(b.x - u.x))
      );
      targetY = enemies[0].y;
      targetX = enemies[0].x;
    }
  }

  const steps = u.type === "騎馬" || u.type === "鉄騎" ? 2 : 1;
  for (let s = 0; s < steps; s++) {
    if (Math.abs(targetY - u.y) + Math.abs(targetX - u.x) === 0) break;
    let bestPos = null;
    let bestDist = Math.abs(targetY - u.y) + Math.abs(targetX - u.x);
    for (const [dy, dx] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const ny = u.y + dy;
      const nx = u.x + dx;
      if (ny < 0 || ny >= BATTLE_SIZE || nx < 0 || nx >= BATTLE_SIZE) continue;
      if (battle.terrain[ny][nx] === 2) continue;
      if (battle.terrain[ny][nx] === 4 && (u.type === "騎馬" || u.type === "鉄騎")) continue;
      if (findKessenUnitAt(battle, ny, nx) !== null) continue;
      const d = Math.abs(targetY - ny) + Math.abs(targetX - nx);
      if (d < bestDist) {
        bestDist = d;
        bestPos = [ny, nx];
      }
    }
    if (bestPos) {
      [u.y, u.x] = bestPos;
      for (const kp of battle.keyPoints || []) {
        if (kp.y === u.y && kp.x === u.x && kp.owner !== u.owner) {
          kp.owner = u.owner;
          battle.warGauge = Math.max(0, Math.min(100, battle.warGauge + (u.owner === "織田" ? 8 : -8)));
          battle.fxList.push({
            type: "skill",
            y: u.y,
            x: u.x,
            text: `🚩${kp.name}制圧`,
            color: u.owner === "織田" ? "#38bdf8" : "#fb7185",
          });
          battle.kessenLogs.unshift(`🚩 ${u.owner}軍・${u.leader}隊が【${kp.name}】を制圧！`);
        }
      }
    } else {
      break;
    }
  }
}

function executeAutoMelee(state, battle, att, dfn, myTac, oppTac, tacticCounterMult, tenkaBonus) {
  const src = state.provinces[battle.srcPid];
  const dst = state.provinces[battle.dstPid];
  const attSt = getOffStat(state, att.leader);
  const defSt = getOffStat(state, dfn.leader);
  const matchup = getUnitTypeMatchup(att.type, dfn.type);
  const pincer = isPincerAttack(battle, att, dfn);
  const isAmbushStrike = myTac.id === "ambush" && battle.tickNum >= 4 && battle.tickNum <= 7 && att.role === "flank";

  const flankMult = pincer || isAmbushStrike ? myTac.flankBonus : 1.0;
  const polMult = att.owner === "織田" ? tenkaBonus : 1.0;

  const tCode = battle.terrain[dfn.y][dfn.x];
  const cInfo = getCastleGradeInfo(dst.defense, dst.fort);
  const castleMod = tCode === 3 ? cInfo.mult : tCode === 6 ? 1.75 : 1.0;
  const terrainDef = { 0: 1.0, 1: 1.3, 2: 0.85, 3: 1.0, 4: 1.45, 5: 1.0, 6: 1.0 }[tCode] ?? 1.0;
  const fAtk = { 魚鱗: 1.25, 鶴翼: 1.05, 方円: 0.82 }[att.formation] ?? 1.0;
  const fDef = { 魚鱗: 0.88, 鶴翼: 1.05, 方円: 1.38 }[dfn.formation] ?? 1.0;

  const attEffB = getEffectiveBuyu(state, att.leader, att.type === "騎馬" || att.type === "鉄騎");
  const defEffB = getEffectiveBuyu(state, dfn.leader, false);
  const srcTr = att.owner === battle.attOwner ? src.tr : dst.tr;
  const dstTr = dfn.owner === battle.defOwner ? dst.tr : src.tr;

  const attPwr =
    ((attSt.統率 + attEffB) / 165.0) *
    (1.0 + srcTr / 160.0) *
    fAtk *
    matchup.mult *
    myTac.atkMult *
    tacticCounterMult *
    flankMult *
    polMult;
  const defPwr =
    ((defSt.統率 + defEffB) / 165.0) *
    (1.0 + dstTr / 160.0) *
    fDef *
    terrainDef *
    castleMod *
    oppTac.defMult;

  const dmg = Math.max(10, Math.floor(att.count * 0.28 * (attPwr / defPwr) + randInt(6, 16)));
  const ret = Math.max(4, Math.floor(dfn.count * (pincer || isAmbushStrike ? 0.08 : 0.16) * (defPwr / attPwr) + randInt(2, 8)));

  dfn.count -= dmg;
  att.count -= ret;
  att.gauge = Math.min(100, (att.gauge || 0) + 10);
  dfn.gauge = Math.min(100, (dfn.gauge || 0) + 8);

  if ((pincer || isAmbushStrike) && dfn.count > 0) {
    dfn.morale = Math.max(0, dfn.morale - 16);
    if (!dfn.confused && Math.random() < 0.4) dfn.confused = true;
  }

  const tag = isAmbushStrike ? "🌲奇襲" : pincer ? "⚡挟撃" : "";
  battle.fxList.push({
    type: "dmg",
    y: dfn.y,
    x: dfn.x,
    text: `${tag}-${dmg}`,
    color: att.owner === "織田" ? "#7dd3fc" : "#fda4af",
  });

  if (dfn.owner === battle.defOwner && [3, 6].includes(tCode) && dst.defense > 0) {
    dst.defense = Math.max(0, dst.defense - randInt(4, 10));
  }

  const gDelta = Math.max(1, Math.min(8, Math.floor(dmg / 40)));
  battle.warGauge = Math.max(0, Math.min(100, battle.warGauge + (att.owner === "織田" ? gDelta : -gDelta)));

  if (dfn.count <= 0) {
    dfn.alive = false;
    if (att.owner === "織田") addOfficerMerit(state, att.leader, 40);
    battle.warGauge = Math.max(0, Math.min(100, battle.warGauge + (att.owner === "織田" ? 15 : -15)));
    battle.kessenLogs.unshift(`💥 ${att.owner}軍・${att.leader}隊が敵【${dfn.leader}】隊を撃破！`);
    checkKiaRisk(state, battle, dfn, true);
  }
  if (att.count <= 0) {
    att.alive = false;
    checkKiaRisk(state, battle, att, true);
  }
}

function executeAutoVolley(state, battle, att, dfn, myTac, oppTac, tacticCounterMult, teppoBonus, tenkaBonus) {
  const weatherMult = battle.weather === "雨" ? 0.55 : battle.weather === "濃霧" ? 0.78 : 1.0;
  const matchup = getUnitTypeMatchup(att.type, dfn.type);
  const polMult = att.owner === "織田" ? teppoBonus * tenkaBonus : 1.0;
  const attSt = getOffStat(state, att.leader);

  const dmg = Math.max(
    12,
    Math.floor(
      att.count *
        0.28 *
        weatherMult *
        matchup.mult *
        myTac.shootMult *
        tacticCounterMult *
        polMult *
        (attSt.統率 / 85.0) +
        randInt(8, 18)
    )
  );
  dfn.count -= dmg;
  att.gauge = Math.min(100, (att.gauge || 0) + 12);

  battle.fxList.push({
    type: "beam",
    y: att.y,
    x: att.x,
    y2: dfn.y,
    x2: dfn.x,
    color: att.owner === "織田" ? "#38bdf8" : "#fb7185",
  });
  battle.fxList.push({
    type: "dmg",
    y: dfn.y,
    x: dfn.x,
    text: `🔫-${dmg}`,
    color: att.owner === "織田" ? "#bae6fd" : "#fecdd3",
  });

  const gDelta = Math.max(1, Math.min(7, Math.floor(dmg / 45)));
  battle.warGauge = Math.max(0, Math.min(100, battle.warGauge + (att.owner === "織田" ? gDelta : -gDelta)));

  if (dfn.count <= 0) {
    dfn.alive = false;
    if (att.owner === "織田") addOfficerMerit(state, att.leader, 40);
    battle.warGauge = Math.max(0, Math.min(100, battle.warGauge + (att.owner === "織田" ? 15 : -15)));
    battle.kessenLogs.unshift(`🔫 ${att.owner}軍・${att.leader}隊の一斉射撃で【${dfn.leader}】隊が壊滅！`);
    checkKiaRisk(state, battle, dfn, true);
  }
}

function checkKiaRisk(state, battle, unit, isWiped) {
  const leader = unit.leader;
  if (battle.killedInAction.includes(leader) || !state.officers[leader]) return "";
  const st = getOffStat(state, leader);
  const prob = isWiped ? Math.max(2.0, Math.min(40.0, 8.0 + st.蛮勇 * 0.28 - st.知略 * 0.16)) : 0;
  if (prob > 0 && randUniform(0, 100) < prob) {
    unit.alive = false;
    unit.count = 0;
    battle.killedInAction.push(leader);
    const succ = handleOfficerDeath(state, leader);
    const kiaMsg = `💀【討死】${leader}(享年${st.age})が戦場で討死！${succ ? `（後継:${succ}）` : ""}`;
    appendLog(state, kiaMsg);
    battle.kessenLogs.unshift(kiaMsg);
    return kiaMsg;
  }
  return "";
}

export function kessenRetreat(battle) {
  battle.endReason = "全軍に退却を下知し、戦場を離脱しました。";
  finishKessen(battle, false);
}

export function resolveKessenToEnd(state, battle) {
  if (battle.councilPhase) {
    kessenStartAutoBattle(battle);
  }
  battle.paused = false;
  let safety = 0;
  while (!battle.battleEnded && safety < 50) {
    stepKessenTick(state, battle);
    safety += 1;
  }
}

function checkKessenEnd(battle) {
  if (battle.battleEnded) return true;
  const pGen = battle.playerUnits.find((u) => u.is_general);
  if (!pGen || !pGen.alive || !battle.playerUnits.some((u) => u.alive)) {
    battle.endReason = "我が軍の本陣が壊滅し、決戦は敗北に終わりました…";
    finishKessen(battle, false);
    return true;
  }
  const eGen = battle.enemyUnits.find((u) => u.is_general);
  if (!eGen || !eGen.alive || !battle.enemyUnits.some((u) => u.alive)) {
    battle.endReason = `敵総大将【${eGen.leader}】を撃破！我が軍の大勝利です！`;
    finishKessen(battle, true);
    return true;
  }
  if (battle.warGauge >= 100) {
    battle.endReason = "戦況ゲージが100%に到達！敵軍は戦意を喪失し総崩れとなりました！";
    finishKessen(battle, true);
    return true;
  }
  if (battle.warGauge <= 0) {
    battle.endReason = "戦況ゲージが尽き、我が軍は総崩れとなりました…";
    finishKessen(battle, false);
    return true;
  }
  return false;
}

function finishKessen(battle, victory) {
  if (battle.battleEnded) return;
  battle.battleEnded = true;
  battle.paused = true;
  battle.victory = victory;
}

// ------------------------------------------------------------
// 厳格化した「威風（弱・中・強）」発動処理
// ------------------------------------------------------------
function triggerIfuShockwave(state, centerPid, totalTroops) {
  const tenkaLv = getPolicyLv(state, "tenkafubu");
  const effTroops = totalTroops + tenkaLv * 400;
  let tier = null;
  if (effTroops >= 4500) tier = "強";
  else if (effTroops >= 2800) tier = "中";
  else if (effTroops >= 1500) tier = "弱";
  if (!tier) return "";

  const centerP = state.provinces[centerPid];
  const prestigeGain = tier === "強" ? 130 : tier === "中" ? 65 : 25;
  state.prestigeBonus = (state.prestigeBonus || 0) + prestigeGain;

  const adjEnemies = centerP.adj
    .map((id) => ({ id, p: state.provinces[id] }))
    .filter(({ p }) => p.owner !== "織田" && !state.alliances.includes(p.owner));

  const effects = [];
  let flippedCount = 0;

  for (const { p } of adjEnemies) {
    const loyalDrop = tier === "強" ? 24 : tier === "中" ? 16 : 10;
    const defDrop = tier === "強" ? 60 : tier === "中" ? 35 : 20;
    p.loyalty = Math.max(5, p.loyalty - loyalDrop);
    p.defense = Math.max(0, p.defense - defDrop);

    const ownerLandsCount = Object.values(state.provinces).filter((v) => v.owner === p.owner).length;
    const canFlip =
      tier === "強" &&
      flippedCount < 1 &&
      (ownerLandsCount === 1 || (p.loyalty <= 35 && getTotalSoldiers(p) < 700));

    if (canFlip && Math.random() < 0.25) {
      const oldOwner = p.owner;
      const oldOffs = [...p.officers];
      p.owner = "織田";
      p.daimyo = state.daimyoStats["織田"].名前;
      p.control = 35;
      const remLands = Object.values(state.provinces).filter((v) => v.owner === oldOwner);
      if (remLands.length > 0) {
        for (const o of oldOffs) {
          if (!remLands[0].officers.includes(o)) remLands[0].officers.push(o);
        }
        p.officers = ["織田城代"];
        p.lord = "織田城代";
      } else {
        p.officers = oldOffs.length > 0 ? oldOffs : ["織田城代"];
        p.lord = p.officers[0];
      }
      flippedCount += 1;
      effects.push(`★【威風開城！】孤立した${p.castle || p.name}(${p.name})が威風に屈し開城！`);
      pushTicker(state, "🌪", `威風・${tier}により${p.castle || p.name}が開城！`);
    } else {
      effects.push(`・${p.castle || p.name}: 動揺（民忠-${loyalDrop}・城壁-${defDrop}）`);
    }
  }

  pushTicker(state, "🌪", `${centerP.castle || centerP.name}にて【威風・${tier}】発生！`);
  const summary =
    `\n\n🌪【威風・${tier} 発生！】（動員兵数:${totalTroops.toLocaleString()}名 / 威信+${prestigeGain}）\n` +
    (effects.length > 0 ? effects.join("\n") : "織田家の武威が近隣諸国を震え上がらせました！");
  appendLog(state, `🌪【威風・${tier}】${centerP.castle || centerP.name}にて発生！（威信+${prestigeGain}）`);
  return summary;
}

// ------------------------------------------------------------
// 戦後処理
// ------------------------------------------------------------
export function applyBattleOutcomeToWorld(state, battle) {
  const sa = battle.playerUnits
    .filter((u) => u.alive && u.type === "足軽")
    .reduce((a, u) => a + u.count, 0);
  const sc = battle.playerUnits
    .filter((u) => u.alive && u.type === "騎馬")
    .reduce((a, u) => a + u.count, 0);
  const sg = battle.playerUnits
    .filter((u) => u.alive && u.type === "鉄砲")
    .reduce((a, u) => a + u.count, 0);
  const sd = battle.playerUnits
    .filter((u) => u.alive && u.type === "鉄騎")
    .reduce((a, u) => a + u.count, 0);

  const ea = battle.enemyUnits
    .filter((u) => u.alive && u.type === "足軽")
    .reduce((a, u) => a + u.count, 0);
  const ec = battle.enemyUnits
    .filter((u) => u.alive && u.type === "騎馬")
    .reduce((a, u) => a + u.count, 0);
  const eg = battle.enemyUnits
    .filter((u) => u.alive && u.type === "鉄砲")
    .reduce((a, u) => a + u.count, 0);
  const ed = battle.enemyUnits
    .filter((u) => u.alive && u.type === "鉄騎")
    .reduce((a, u) => a + u.count, 0);

  const src = state.provinces[battle.srcPid];
  const dst = state.provinces[battle.dstPid];

  if (battle.isPlayerDefender) {
    const ctx = battle.defenseContext;
    if (battle.victory) {
      dst.ash = sa + ctx.resAsh;
      dst.cav = sc + ctx.resCav;
      dst.gun = sg + ctx.resGun;
      dst.drg = sd + ctx.resDrg;
      src.ash += ea;
      src.cav += ec;
      src.gun += eg;
      src.drg += ed;
      addDaimyoExp(state, "織田", 80);
      for (const u of battle.playerUnits) {
        if (u.alive) addOfficerMerit(state, u.leader, 55);
      }
      const ifuTxt = triggerIfuShockwave(state, battle.dstPid, battle.initialTotalTroops || 1500);
      const rep = `★【防衛大勝利】${dst.castle || dst.name}にて${ctx.fac}軍を撃退！` + ifuTxt;
      appendLog(state, `★【防衛勝利】${dst.castle || dst.name}にて${ctx.fac}軍を撃退！`);
      pushTicker(state, "🛡", `${dst.castle || dst.name}防衛戦に勝利！`);
      return { report: rep };
    } else {
      const myOther = Object.keys(state.provinces)
        .map(Number)
        .filter((pid) => state.provinces[pid].owner === "織田" && pid !== battle.dstPid);
      if (myOther.length > 0) {
        const refuge = state.provinces[myOther[0]];
        for (const o of dst.officers) {
          if (getOffStat(state, o).alive && !refuge.officers.includes(o)) {
            refuge.officers.push(o);
          }
        }
      }
      dst.owner = ctx.fac;
      dst.daimyo = src.daimyo;
      dst.officers = src.officers.length > 0 ? [src.officers[0]] : [src.daimyo];
      dst.lord = dst.officers[0];
      dst.ash = Math.max(80, ea);
      dst.cav = ec;
      dst.gun = eg;
      dst.drg = ed;
      dst.defense = 70;
      const rep = `【落城悲報】${dst.castle || dst.name} は ${ctx.fac}軍の攻勢に陥落（家臣団は他領へ撤退）…`;
      appendLog(state, rep);
      pushTicker(state, "⚠", `${dst.castle || dst.name}が${ctx.fac}軍に陥落`);
      return { report: rep };
    }
  }

  const mLeaders = (battle.marchingLeaders || []).filter((l) => getOffStat(state, l).alive);
  if (battle.victory) {
    const oldOwner = dst.owner;
    const oldDaimyo = dst.daimyo;
    const defeatedOfficers = dst.officers.filter((o) => getOffStat(state, o).alive);

    dst.owner = "織田";
    dst.daimyo = state.daimyoStats["織田"].名前;
    dst.ash = sa;
    dst.cav = sc;
    dst.gun = sg;
    dst.drg = sd;
    dst.gold += battle.carGold;
    dst.rice += battle.carRice;
    dst.tr = src.tr;
    dst.ar = src.ar;
    dst.defense = Math.max(50, dst.defense);
    dst.control = 30;
    dst.officers = mLeaders.length > 0 ? [...mLeaders] : ["織田城代"];
    dst.lord = dst.officers[0];

    for (const l of dst.officers) addOfficerMerit(state, l, 65);

    const remainingLands = Object.values(state.provinces).filter((p) => p.owner === oldOwner);
    const hired = [];
    const escaped = [];
    const retreated = [];

    if (remainingLands.length > 0) {
      remainingLands.sort((a, b) => getTotalSoldiers(b) + b.kokudaka - (getTotalSoldiers(a) + a.kokudaka));
      const retreatDest = remainingLands[0];
      for (const off of defeatedOfficers) {
        if (off === oldDaimyo) {
          if (!retreatDest.officers.includes(off)) retreatDest.officers.unshift(off);
        } else {
          if (!retreatDest.officers.includes(off)) retreatDest.officers.push(off);
        }
        retreated.push(off);
      }
    } else {
      const hireProb = Math.min(
        0.92,
        0.58 + src.culture / 500.0 + getCurrentRankData(state).dip_bonus
      );
      for (const off of defeatedOfficers) {
        if (off === oldDaimyo) {
          dst.ronin.push(off);
          escaped.push(`${off}(旧当主・下野)`);
        } else if (Math.random() < hireProb) {
          dst.officers.push(off);
          hired.push(off);
        } else {
          dst.ronin.push(off);
          escaped.push(off);
        }
      }
    }

    let msg = `【落城・領国平定】 ${dst.castle || dst.name}（${dst.name}）を攻略しました！\n`;
    pushTicker(state, "⚔", `織田家が${dst.castle || dst.name}を攻略！`);
    if (remainingLands.length > 0) {
      msg += `▶ 主家【${oldOwner}家】存続のため、敵家臣団は残存領国(${remainingLands[0].name})へ撤退：\n  撤退武将(${retreated.length}名): ${retreated.join("、")}\n`;
    } else {
      msg += `★★ 【${oldOwner}家（${oldDaimyo}）】は完全に滅亡しました！ ★★\n`;
      pushTicker(state, "💀", `${oldOwner}家は織田家により滅亡`);
      if (hired.length > 0) msg += `★降伏・仕官武将: ${hired.join(", ")}\n`;
      if (escaped.length > 0) msg += `※下野・浪人武将: ${escaped.join(", ")}\n`;
    }

    msg += triggerIfuShockwave(state, battle.dstPid, battle.initialTotalTroops || 1500);

    addDaimyoExp(state, "織田", 80);
    state.selectedPid = battle.dstPid;
    const promo = checkAutoCourtPromotion(state);
    if (promo) msg += `\n${promo}`;
    appendLog(
      state,
      `${dst.castle || dst.name}を攻略！${
        remainingLands.length > 0
          ? `敵将は${remainingLands[0].name}へ撤退`
          : hired.length
          ? `仕官:${hired.join("・")}`
          : ""
      }`
    );
    return { postTitle: "戦後論功行賞・威風報告", postMsg: msg };
  } else {
    for (const lName of mLeaders) {
      if (!src.officers.includes(lName)) src.officers.push(lName);
    }
    src.ash += sa;
    src.cav += sc;
    src.gun += sg;
    src.drg += sd;
    src.gold += battle.carGold;
    src.rice += battle.carRice;
    dst.ash = Math.max(30, ea);
    dst.cav = ec;
    dst.gun = eg;
    dst.drg = ed;
    appendLog(state, `${dst.castle || dst.name}攻城戦は敗退に終わりました。`);
    return { postTitle: null, postMsg: null };
  }
}

// ------------------------------------------------------------
// 月次進行（年2回収穫＋箱庭城下町の4兵種自動増員＋全23勢力AI富国強兵）
// ------------------------------------------------------------
export function beginNextTurn(state) {
  ensureShinseiFields(state);
  const monthlyReports = [];
  state.merchantPresent = Math.random() < 0.72;
  state.riceRate = Number(randUniform(0.7, 1.55).toFixed(2));

  const seidoMult = 1.0 + getPolicyLv(state, "seido") * 0.15;
  const sairyoMult = 1.0 + getPolicyLv(state, "sairyo") * 0.3;
  const kangaiLv = getPolicyLv(state, "kangai");
  const heinoLv = getPolicyLv(state, "heino");
  const rakuichiLv = getPolicyLv(state, "rakuichi");

  for (const pid of Object.keys(state.provinces).map(Number)) {
    const p = state.provinces[pid];
    if (!p.owner) continue;
    const tOut = calcTownGridOutput(state, p);

    if (
      (p.culture >= 75 || (p.owner === "織田" && state.courtRankIdx >= 3)) &&
      p.loyalty < 95
    ) {
      p.loyalty = Math.min(100, p.loyalty + 1);
    }

    // 箱庭城下町の月次生産（足軽・騎馬・鉄砲・鉄騎の自動補充＆訓練・武装・文化）
    p.ash += tOut.autoAsh;
    p.cav += tOut.autoCav;
    p.gun += tOut.autoGun;
    p.drg += tOut.autoDrg;
    p.tr = Math.min(100, p.tr + tOut.trainBonus + (p.owner === "織田" ? heinoLv * 2 : 0));
    p.ar = Math.min(100, p.ar + tOut.armsBonus + (p.owner === "織田" ? heinoLv * 2 : 0));
    p.loyalty = Math.min(100, p.loyalty + tOut.loyaltyBonus);
    p.culture = Math.min(getMaxCulture(p), p.culture + tOut.cultureBonus);

    // 織田領の城主自主内政
    if (p.owner === "織田" && p.officers.length > 0) {
      const lordName = p.officers.includes(p.lord) ? p.lord : p.officers[0];
      p.lord = lordName;
      const lordSt = getOffStat(state, lordName);
      const lordRank = getOfficerRank(state, lordName);
      const devPower = (lordSt.政道 / 85.0) * lordRank.devMult * seidoMult * sairyoMult;

      p.kokudaka = Math.min(getMaxKokudaka(p), p.kokudaka + Math.max(2, Math.floor(8 * devPower)));
      p.town = Math.min(
        getMaxTown(p),
        p.town + Math.max(2, Math.floor((8 + rakuichiLv * 4) * devPower))
      );
      p.control = Math.min(100, (p.control ?? 65) + Math.max(2, Math.floor(4 * devPower)));
      if (p.defense < p.max_def) {
        p.defense = Math.min(p.max_def, p.defense + Math.floor(6 * devPower));
      }
      addOfficerMerit(state, lordName, 12);
    }

    const capPop = getMaxPopCap(p);
    const popGrowthMult = p.owner === "織田" ? 1.0 + kangaiLv * 0.25 : 1.05;
    if (p.pop < capPop) {
      const baseGrow = Math.max(
        40,
        Math.floor(p.pop * 0.0055 * ((capPop - p.pop) / capPop) * (p.loyalty / 75.0) * popGrowthMult)
      );
      p.pop = Math.min(capPop, p.pop + baseGrow);
    } else if (p.pop > capPop) {
      p.pop = Math.max(capPop, p.pop - 300);
    }

    const netGold = calcMonthlyNetGoldForProvince(state, p);
    p.gold = Math.max(0, p.gold + netGold);

    if (state.month === 6) {
      const summerH = calcHarvestForProvince(state, p, 1.35);
      p.rice += summerH;
      if (p.owner === "織田") monthlyReports.push(`🌾【麦秋収】${p.castle || p.name}: 夏年貢米 +${summerH}石`);
      if (Math.random() < 0.28) {
        let fd = Math.max(0, Math.floor((100 - p.flood) * 1.5));
        if (p.owner === "織田" && kangaiLv > 0) fd = Math.floor(fd * Math.max(0.3, 1.0 - kangaiLv * 0.25));
        if (fd > 20) {
          p.kokudaka = Math.max(100, p.kokudaka - fd);
          p.pop = Math.max(12000, p.pop - fd * 30);
          if (p.owner === "織田") monthlyReports.push(`※梅雨水害！【${p.name}】石高 -${fd}`);
        }
      }
    }

    if (state.month === 9) {
      const harvest = calcHarvestForProvince(state, p, 3.1);
      p.rice += harvest;
      if (p.owner === "織田") monthlyReports.push(`🌾【秋大収】${p.castle || p.name}: 年貢米 +${harvest}石`);
    }

    const eat = calcMonthlyRiceEatForProvince(p);
    if (eat > 0) p.rice = Math.max(0, p.rice - eat);
  }

  const polUpkeep = getTotalPolicyUpkeep(state);
  if (polUpkeep > 0) {
    const odaLands = Object.values(state.provinces).filter((p) => p.owner === "織田");
    if (odaLands.length > 0) {
      const richest = odaLands.reduce((a, b) => (b.gold > a.gold ? b : a));
      richest.gold = Math.max(0, richest.gold - polUpkeep);
    }
  }

  const aiFactions = shuffleArray([
    "本願寺",
    "斎藤",
    "武田",
    "長尾",
    "北条",
    "今川",
    "松平",
    "朝倉",
    "浅井",
    "北畠",
    "足利",
    "畠山",
    "百地",
    "長野",
    "商人",
    "神保",
    "姉小路",
    "雑賀",
    "筒井",
    "若狭武田",
    "里見",
    "佐竹",
  ]);

  return continueAiTurnLoop(state, aiFactions, [], monthlyReports);
}

export function continueAiTurnLoop(state, remainingFactions, aiReports, monthlyReports) {
  const odaLandsCount = Object.values(state.provinces).filter((p) => p.owner === "織田").length;
  const yearsElapsed = Math.max(0, state.year - 1551);
  const midgameScale = 1.0 + yearsElapsed * 0.28 + Math.max(0, odaLandsCount - 1) * 0.22;
  const warlikeFactions = ["武田", "長尾", "北条", "今川", "本願寺", "斎藤", "足利", "朝倉", "長野", "里見", "佐竹", "雑賀"];

  while (remainingFactions.length > 0) {
    const fac = remainingFactions.shift();
    const facPids = Object.keys(state.provinces)
      .map(Number)
      .filter((pid) => state.provinces[pid].owner === fac);
    if (facPids.length === 0) continue;

    for (const pid of facPids) {
      const p = state.provinces[pid];

      if (p.ronin.length > 0 && p.gold >= 150) {
        p.officers.push(p.ronin.shift());
        p.gold -= 120;
      }
      if (p.defense < p.max_def && p.gold >= 120) {
        p.gold -= 80;
        p.defense = Math.min(p.max_def, p.defense + 60);
      }

      // 箱庭城下町の建設＆天守増築
      const tier = getCastleKeepTier(p);
      if (tier.tier < 4 && p.gold >= tier.upgCost + 250 && Math.random() < 0.35) {
        p.gold -= tier.upgCost;
        p.max_def = Math.max(p.max_def, tier.nextDef + 40);
        p.defense = Math.max(p.defense, tier.nextDef);
      } else if (p.gold >= 320 && Math.random() < 0.5) {
        const unlocked = UNLOCK_ORDER.slice(0, getCastleKeepTier(p).slots);
        const emptyIdx = unlocked.find((i) => !p.townGrid[i]);
        if (emptyIdx !== undefined) {
          p.gold -= 260;
          p.townGrid[emptyIdx] = { type: randChoice(["paddy", "town", "smith", "ranch", "barracks"]), lv: 1 };
        }
      }

      // 富国投資
      const [, bestPol] = getBestPolOfficer(state, p);
      const polMult = (bestPol / 82.0) * (1.0 + yearsElapsed * 0.08);
      if (p.gold >= 180) {
        const invest = Math.min(250, Math.floor(p.gold * 0.25));
        if (invest >= 80) {
          p.gold -= invest;
          p.kokudaka = Math.min(getMaxKokudaka(p), p.kokudaka + Math.max(12, Math.floor((invest / 5.0) * polMult)));
          p.town = Math.min(getMaxTown(p), p.town + Math.max(12, Math.floor((invest / 5.0) * polMult)));
          p.culture = Math.min(getMaxCulture(p), p.culture + 2);
          p.loyalty = Math.min(100, p.loyalty + 2);
        }
      }

      // 兵糧自動買付（兵糧0防止）
      const totCurS = getTotalSoldiers(p);
      const desiredRice = Math.max(2500, Math.floor(totCurS * 1.6));
      if (p.rice < desiredRice && p.gold >= 220) {
        const spendGold = Math.min(Math.floor(p.gold * 0.45), Math.ceil((desiredRice - p.rice) * 0.9));
        if (spendGold >= 80) {
          const boughtRice = Math.floor(spendGold / Math.max(0.75, state.riceRate));
          p.gold -= spendGold;
          p.rice += boughtRice;
        }
      }

      // 強兵（4兵種バランス徴兵）
      const popRatio = 0.095 + yearsElapsed * 0.015 + Math.max(0, odaLandsCount - 1) * 0.012;
      const maxAiArmy = Math.max(Math.floor(4000 * midgameScale), Math.floor(p.pop * popRatio));
      if (p.gold >= 160 && p.rice >= Math.max(900, Math.floor(totCurS * 0.8)) && totCurS < maxAiArmy) {
        const recGold = Math.min(300, Math.floor(p.gold * 0.32));
        p.gold -= recGold;
        p.rice = Math.max(0, p.rice - Math.floor(recGold * 0.35));
        const offMult = (1.0 + p.officers.length * 0.05) * midgameScale * (recGold / 140.0);
        const addAsh = Math.floor(105 * offMult);
        const addCav = Math.floor((fac === "武田" || fac === "里見" ? 85 : 42) * offMult);
        const addGun = Math.floor((fac === "本願寺" || fac === "雑賀" || fac === "商人" ? 90 : 42) * offMult);
        const addDrg = Math.floor(32 * midgameScale);
        p.ash += addAsh;
        p.cav += addCav;
        p.gun += addGun;
        p.drg += addDrg;
        p.pop = Math.max(15000, p.pop - Math.floor((addAsh + addCav + addGun + addDrg) / 3));
        p.tr = Math.min(100, p.tr + 8);
        p.ar = Math.min(100, p.ar + 8);
        addDaimyoExp(state, fac, 35);
      }
    }

    if (facPids.length >= 2) {
      for (const pid of facPids) {
        const p = state.provinces[pid];
        const enemyAdjs = p.adj.filter((a) => state.provinces[a].owner !== fac);
        const allyFrontAdjs = p.adj.filter(
          (a) =>
            state.provinces[a].owner === fac &&
            state.provinces[a].adj.some((na) => state.provinces[na].owner !== fac)
        );
        if (
          (enemyAdjs.length === 0 || getTotalSoldiers(p) >= 1400) &&
          allyFrontAdjs.length > 0 &&
          getTotalSoldiers(p) >= 650
        ) {
          allyFrontAdjs.sort(
            (a, b) => getTotalSoldiers(state.provinces[a]) - getTotalSoldiers(state.provinces[b])
          );
          const dstFront = state.provinces[allyFrontAdjs[0]];
          if (getTotalSoldiers(dstFront) < 16000) {
            const sa = Math.floor(p.ash * 0.55),
              sc = Math.floor(p.cav * 0.55),
              sg = Math.floor(p.gun * 0.55),
              sd = Math.floor(p.drg * 0.55),
              sr = Math.floor(p.rice * 0.55);
            p.ash -= sa;
            p.cav -= sc;
            p.gun -= sg;
            p.drg -= sd;
            p.rice -= sr;
            dstFront.ash += sa;
            dstFront.cav += sc;
            dstFront.gun += sg;
            dstFront.drg += sd;
            dstFront.rice += sr;
          }
        }
      }
    }

    let bestPlan = null;
    const isWarlike = warlikeFactions.includes(fac);
    const antiOdaCoalition = odaLandsCount >= 5;

    for (const bPid of facPids) {
      const base = state.provinces[bPid];
      const totBase = getTotalSoldiers(base);
      const reserveNeeded =
        base.adj.filter((a) => state.provinces[a].owner !== fac).length >= 2 ? 240 : 160;
      if (totBase <= reserveNeeded + 320) continue;
      const availRatio = Math.min(0.84, (totBase - reserveNeeded) / totBase);
      const atkA = Math.floor(base.ash * availRatio),
        atkC = Math.floor(base.cav * availRatio),
        atkG = Math.floor(base.gun * availRatio),
        atkD = Math.floor(base.drg * availRatio);
      const totAtk = atkA + atkC + atkG + atkD;
      if (totAtk < 380 || base.rice < Math.floor(totAtk * 0.7)) continue;

      const attLead = state.daimyoStats[fac]?.統率 ?? 85;
      const atkPwr = calcEffectivePower(atkA, atkC, atkG, atkD, base.tr, base.ar, attLead);

      for (const adjPid of base.adj) {
        const target = state.provinces[adjPid];
        if (
          target.owner === fac ||
          (state.alliances.includes(fac) && target.owner === "織田")
        ) {
          continue;
        }
        const defLead = state.daimyoStats[target.owner]?.統率 ?? 80;
        const defPwr = calcEffectivePower(
          target.ash,
          target.cav,
          target.gun,
          target.drg,
          target.tr,
          target.ar,
          defLead,
          Math.floor(target.defense * 0.5),
          Math.floor(target.fort * 0.45)
        );
        const winRatio = atkPwr / Math.max(100.0, defPwr);
        const minRatioNeeded = isWarlike ? 0.65 : 0.78;
        if (
          winRatio >= minRatioNeeded ||
          (totAtk >= 1200 && winRatio >= 0.52) ||
          (antiOdaCoalition && target.owner === "織田" && totAtk >= 1000 && winRatio >= 0.48)
        ) {
          const coalitionBoost =
            antiOdaCoalition && target.owner === "織田" ? 1.55 : target.owner === "織田" ? 1.25 : 1.0;
          const score = winRatio * coalitionBoost;
          if (!bestPlan || score > bestPlan.score) {
            bestPlan = {
              bPid,
              tPid: adjPid,
              score,
              a: atkA,
              c: atkC,
              g: atkG,
              d: atkD,
              tot: totAtk,
              atkPwr,
              defPwr,
            };
          }
        }
      }
    }

    if (bestPlan) {
      const base = state.provinces[bestPlan.bPid];
      const target = state.provinces[bestPlan.tPid];
      const { a: atkA, c: atkC, g: atkG, d: atkD, tot: totAtk } = bestPlan;
      base.ash -= atkA;
      base.cav -= atkC;
      base.gun -= atkG;
      base.drg -= atkD;
      base.rice = Math.max(0, base.rice - Math.floor(totAtk * 0.75));

      if (target.owner === "織田" && getTotalSoldiers(target) > 0) {
        return {
          status: "DEFENSE_REQUIRED",
          defenseEvent: {
            basePid: bestPlan.bPid,
            targetPid: bestPlan.tPid,
            fac,
            aiTroops: { ash: atkA, cav: atkC, gun: atkG, drg: atkD },
            remainingFactions,
            aiReports,
            monthlyReports,
          },
        };
      }

      const totDef = getTotalSoldiers(target);
      const { atkPwr, defPwr } = bestPlan;
      const attLoss = Math.min(
        totAtk,
        Math.floor((defPwr / (atkPwr + defPwr + 1)) * totAtk * 0.45 + 15)
      );
      const defLoss = Math.min(
        totDef,
        Math.floor((atkPwr / (atkPwr + defPwr + 1)) * totDef * 0.82 + 30)
      );
      target.defense = Math.max(0, target.defense - randInt(25, 50));
      const rD = defLoss / (totDef + 0.001);
      target.ash = Math.max(0, target.ash - Math.floor(target.ash * rD));
      target.cav = Math.max(0, target.cav - Math.floor(target.cav * rD));
      target.gun = Math.max(0, target.gun - Math.floor(target.gun * rD));
      target.drg = Math.max(0, target.drg - Math.floor(target.drg * rD));

      const remAtk = totAtk - attLoss;
      if (getTotalSoldiers(target) <= 0) {
        const oldOw = target.owner;
        const oldDm = target.daimyo;
        const oldOffs = [...target.officers];
        target.owner = fac;
        target.daimyo = base.daimyo;
        target.officers =
          base.officers.length > 1 ? [base.officers.pop()] : [base.daimyo];
        target.lord = target.officers[0];
        const remLands = Object.values(state.provinces).filter((p) => p.owner === oldOw);
        if (remLands.length > 0) {
          for (const o of oldOffs) {
            if (o === oldDm) {
              if (!remLands[0].officers.includes(o)) remLands[0].officers.unshift(o);
            } else {
              if (!remLands[0].officers.includes(o)) remLands[0].officers.push(o);
            }
          }
        } else {
          for (const o of oldOffs) {
            if (o === oldDm) target.ronin.push(o);
            else if (Math.random() < 0.65) target.officers.push(o);
            else target.ronin.push(o);
          }
          pushTicker(state, "💀", `${oldOw}家は${fac}家により滅亡`);
        }
        target.ash = Math.floor(remAtk * 0.45);
        target.cav = Math.floor(remAtk * 0.25);
        target.gun = Math.floor(remAtk * 0.2);
        target.drg = Math.floor(remAtk * 0.1);
        target.defense = 70;
        addDaimyoExp(state, fac, 60);
        const rep = `【諸国動乱】${fac}軍（${base.daimyo}）が ${target.castle || target.name} を攻略しました！`;
        aiReports.push(rep);
        appendLog(state, rep);
        pushTicker(state, "⚔", `${fac}家が${target.castle || target.name}を攻略`);
      } else {
        base.ash += Math.floor(remAtk * 0.45);
        base.cav += Math.floor(remAtk * 0.25);
        base.gun += Math.floor(remAtk * 0.2);
        base.drg += Math.floor(remAtk * 0.1);
      }
    }
  }

  return finalizeNextTurn(state, aiReports, monthlyReports);
}

export function finalizeNextTurn(state, aiReports, monthlyReports) {
  const promoMsg = checkAutoCourtPromotion(state);

  state.month += 1;
  if (state.month > 12) {
    state.month = 1;
    state.year += 1;
    for (const st of Object.values(state.officers)) {
      if (st.alive) st.age += 1;
    }
  }

  const deathNoticias = [];
  for (const [name, st] of Object.entries(state.officers)) {
    if (!st.alive) continue;
    if (st.age >= st.lifespan && Math.random() < 0.08) {
      const succ = handleOfficerDeath(state, name);
      const dMsg = `【大往生】${name}殿（享年${st.age}歳）が天寿を全うしました。${
        succ ? `（後継:${succ}）` : ""
      }`;
      deathNoticias.push(dMsg);
      appendLog(state, dMsg);
    }
  }

  state.maxAp = calcMaxLabor(state);
  state.ap = state.maxAp;
  state.gushin = generateGushinProposals(state);

  const owners = new Set(Object.values(state.provinces).map((p) => p.owner));
  if (owners.size === 1 && owners.has("織田")) {
    state.gameOver = "victory";
  } else if (!owners.has("織田")) {
    state.gameOver = "defeat";
  }

  return {
    status: "TURN_COMPLETE",
    aiReports,
    monthlyReports,
    deathNoticias,
    promoMsg,
  };
}
