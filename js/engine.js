// ============================================================
// 信長の野望 - 戦国群雄伝 ゲームロジック＆8x8合戦エンジン
// NobunagaB.py の全計算式・AI・イベント・合戦ルールを完全移植
// ============================================================

import {
  MAX_CASTLE,
  MAX_FORT,
  BASE_MAX_MINE_LV,
  BASE_MAX_PORT_LV,
  BATTLE_SIZE,
  MAX_ROUNDS,
  MAP_TYPE_NAMES,
  COURT_RANKS,
  INITIAL_OFFICER_DB,
  INITIAL_PROVINCES,
  INITIAL_DAIMYO_STATS,
} from "./data.js";

// ------------------------------------------------------------
// 乱数ヘルパー (Python random モジュール互換)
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
// 初期ステート生成
// ------------------------------------------------------------
export function createInitialState() {
  const provinces = structuredClone(INITIAL_PROVINCES);
  const officers = structuredClone(INITIAL_OFFICER_DB);
  const daimyoStats = structuredClone(INITIAL_DAIMYO_STATS);
  return {
    selectedPid: 9,
    mapViewMode: "military",
    year: 1551,
    month: 1,
    merchantPresent: true,
    riceRate: 1.0,
    alliances: ["松平"],
    courtRankIdx: 0,
    ap: provinces[9].officers.length,
    provinces,
    officers,
    daimyoStats,
    logs: [
      "1551年1月：織田信長、尾張那古野城より天下布武の第一歩を踏み出す。",
    ],
    gameOver: null, // null | "victory" | "defeat"
  };
}

export function appendLog(state, text) {
  state.logs.unshift(`[${state.year}年${state.month}月] ${text}`);
  if (state.logs.length > 200) {
    state.logs.length = 200;
  }
}

// ------------------------------------------------------------
// 基本パラメータ計算関数群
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
    }
  );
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
  return Math.max(800, Math.floor(p.pop / 80) + Math.floor(p.culture * 8));
}

export function getMaxTown(p) {
  return Math.max(800, Math.floor(p.pop / 80) + Math.floor(p.culture * 10));
}

export function getMaxCulture(p) {
  return p.max_cul ?? 100;
}

export function getMaxPopCap(p) {
  return 30000 + (p.kokudaka + p.town) * 65 + p.culture * 500;
}

export function getTotalSoldiers(p) {
  return p.ash + p.cav + p.gun + p.drg;
}

export function calcEffectivePower(ash, cav, gun, drg, tr, ar, leadVal, defVal = 0, fortVal = 0) {
  const unitScore = ash * 1.0 + cav * 1.45 + gun * 1.45 + drg * 1.9;
  const quality = (0.8 + tr / 200.0 + ar / 250.0) * (leadVal / 85.0);
  const castleMult = 1.0 + defVal / 650.0 + fortVal * 0.06;
  return unitScore * quality * castleMult;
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
  let gradeName, tileLabel, tileBg, tileFg, baseMult;
  if (defenseVal >= 300) {
    gradeName = "巨城天守";
    tileLabel = "巨城";
    tileBg = "#4E342E";
    tileFg = "#FFD54F";
    baseMult = 2.2;
  } else if (defenseVal >= 180) {
    gradeName = "石垣城郭";
    tileLabel = "石垣";
    tileBg = "#78909C";
    tileFg = "#FFFFFF";
    baseMult = 1.85;
  } else if (defenseVal >= 80) {
    gradeName = "土塁城柵";
    tileLabel = "城柵";
    tileBg = "#8D6E63";
    tileFg = "#FFF8E1";
    baseMult = 1.5;
  } else if (defenseVal > 0) {
    gradeName = "破損木柵";
    tileLabel = "破柵";
    tileBg = "#A1887F";
    tileFg = "#ECEFF1";
    baseMult = 1.2;
  } else {
    gradeName = "防壁崩壊";
    tileLabel = "崩壊";
    tileBg = "#81C784";
    tileFg = "#1B5E20";
    baseMult = 1.0;
  }
  const totalCastleMult = baseMult + defenseVal / 500.0 + fortCnt * 0.12;
  const dmgCutPct = Math.floor((1.0 - 1.0 / totalCastleMult) * 100);
  const barragePwr =
    defenseVal > 0 || fortCnt > 0 ? Math.floor(defenseVal * 0.14 + fortCnt * 18) : 0;
  return {
    gradeName,
    tileLabel,
    tileBg,
    tileFg,
    mult: totalCastleMult,
    cutPct: dmgCutPct,
    barrage: barragePwr,
  };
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
    if (p.daimyo === deadName) {
      affectedFaction = p.owner;
    }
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
    const msg = `👑 朝廷より官位勅許！当主・${st.名前}に新官位【${rData.title}】が授与されました！（内政・訓練効率+${Math.round(
      (rData.eff_bonus - 1.0) * 100
    )}% / 外交・登用率+${Math.round(rData.dip_bonus * 100)}%）`;
    appendLog(state, msg);
    return msg;
  }
  return null;
}

// ------------------------------------------------------------
// 戦略フェーズ コマンド実行関数群
// ------------------------------------------------------------
export function cmdRecruit(state, pid, utype, cnt) {
  const p = state.provinces[pid];
  const gc =
    utype === "足軽"
      ? 1
      : utype === "騎馬"
      ? 3
      : utype === "鉄砲"
      ? p.culture >= 70
        ? 3
        : 4
      : p.culture >= 70
      ? 5
      : 6;
  const rc = utype === "騎馬" || utype === "鉄騎" ? 2 : 1;
  const popLimit = Math.max(0, Math.min(p.pop - 15000, Math.floor(p.pop / 8), 500 * state.ap));
  const maxAfford = Math.min(Math.floor(p.gold / gc), Math.floor(p.rice / rc), popLimit);
  if (cnt < 1 || cnt > maxAfford) {
    return { ok: false, msg: "金・兵糧・徴兵可能人口またはAPが不足しています。" };
  }
  const apUsed = Math.max(1, Math.min(state.ap, Math.ceil(cnt / 500.0)));
  p.gold -= cnt * gc;
  p.rice -= cnt * rc;
  p.pop -= cnt;
  const curTot = getTotalSoldiers(p);
  p.tr = Math.floor((curTot * p.tr + cnt * 30) / (curTot + cnt));
  if (utype === "足軽") p.ash += cnt;
  else if (utype === "騎馬") p.cav += cnt;
  else if (utype === "鉄砲") p.gun += cnt;
  else if (utype === "鉄騎") p.drg += cnt;

  const drop = Math.min(35, Math.max(2, Math.floor(cnt / 35)));
  p.loyalty = Math.max(5, p.loyalty - drop);
  state.ap = Math.max(0, state.ap - apUsed);
  const msg = `${p.name}にて【${utype}】を ${cnt}名 一括徴集しました！（消費AP:${apUsed} / 民忠-${drop}）`;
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
  const rBonus = getCurrentRankData(state).eff_bonus;
  const gain = Math.max(2, Math.floor((inv / 15.0) * (bestLead / 85.0) * rBonus));
  p.tr = Math.min(100, p.tr + gain);
  state.ap = Math.max(0, state.ap - apUsed);
  const msg = `${p.name}で軍事教練を実施：訓練度 +${gain} → ${p.tr}（消費AP:${apUsed}）`;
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
  const rBonus = getCurrentRankData(state).eff_bonus;
  const gain = Math.max(
    2,
    Math.floor((inv / 15.0) * (1.0 + p.port * 0.08 + p.culture / 200.0) * rBonus)
  );
  p.ar = Math.min(100, p.ar + gain);
  state.ap = Math.max(0, state.ap - apUsed);
  const msg = `${p.name}で武具調達を実施：武装度 +${gain} → ${p.ar}（消費AP:${apUsed}）`;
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
      msg: "現在の人口・文化規模における石高・商業上限に達しています。さらに拡張するには「文化振興」を行うか、人口の増加を待ってください。",
    };
  }
  const maxInv = Math.min(300 * state.ap, p.gold);
  if (inv < 20 || inv > maxInv) return { ok: false, msg: "投入金が範囲外です。" };
  const apUsed = Math.max(1, Math.min(state.ap, Math.ceil(inv / 300.0)));
  const [, polVal] = getBestPolOfficer(state, p);
  const rBonus = getCurrentRankData(state).eff_bonus;
  p.gold -= inv;
  const gk = Math.max(4, Math.floor((inv / 6.0) * (polVal / 85.0) * rBonus));
  const gt = Math.max(4, Math.floor((inv / 6.0) * (polVal / 85.0) * rBonus));
  p.kokudaka = Math.min(curMaxK, p.kokudaka + gk);
  p.town = Math.min(curMaxT, p.town + gt);
  p.pop = Math.min(getMaxPopCap(p), p.pop + (gk + gt) * 20);
  state.ap = Math.max(0, state.ap - apUsed);
  addDaimyoExp(state, "織田", 20 * apUsed);
  const msg = `${p.name}で開墾・楽市投資：石高+${gk} / 商業+${gt} / 人口+${((gk + gt) * 20).toLocaleString()}人（消費AP:${apUsed}）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdInvestCulture(state, pid, inv) {
  const p = state.provinces[pid];
  const maxInv = Math.min(300 * state.ap, p.gold);
  if (inv < 50 || inv > maxInv) return { ok: false, msg: "投入金が範囲外です。" };
  const apUsed = Math.max(1, Math.min(state.ap, Math.ceil(inv / 300.0)));
  const [, polVal] = getBestPolOfficer(state, p);
  const rBonus = getCurrentRankData(state).eff_bonus;
  p.gold -= inv;
  p.max_cul = (p.max_cul ?? 100) + 3 * apUsed;
  const gc = Math.max(2, Math.floor((inv / 16.0) * (polVal / 80.0) * rBonus));
  p.culture = Math.min(p.max_cul, p.culture + gc);
  p.loyalty = Math.min(100, p.loyalty + 4 * apUsed);
  state.ap = Math.max(0, state.ap - apUsed);
  const promoMsg = checkAutoCourtPromotion(state);
  const msg =
    `${p.name}で文化・茶の湯振興：文化+${gc} → ${p.culture}/${p.max_cul}（石高上限${getMaxKokudaka(
      p
    )}・商業上限${getMaxTown(p)}へ拡張 / 消費AP:${apUsed}）` +
    (promoMsg ? `\n${promoMsg}` : "");
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdFloodAndAlms(state, pid, inv) {
  const p = state.provinces[pid];
  const maxInv = Math.min(250 * state.ap, p.gold);
  if (inv < 20 || inv > maxInv) return { ok: false, msg: "投入金が範囲外です。" };
  const apUsed = Math.max(1, Math.min(state.ap, Math.ceil(inv / 250.0)));
  const [, polVal] = getBestPolOfficer(state, p);
  const rBonus = getCurrentRankData(state).eff_bonus;
  p.gold -= inv;
  const gain = Math.max(2, Math.floor((inv / 9.0) * (polVal / 80.0) * rBonus));
  p.flood = Math.min(100, p.flood + gain);
  p.loyalty = Math.min(100, p.loyalty + Math.max(3, Math.floor(gain / 2)));
  p.pop = Math.min(getMaxPopCap(p), p.pop + gain * 35);
  state.ap = Math.max(0, state.ap - apUsed);
  const msg = `${p.name}で治水・施し実施：治水+${gain} → ${p.flood} / 民忠→${p.loyalty} / 人口+${(
    gain * 35
  ).toLocaleString()}人（消費AP:${apUsed}）`;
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
  const msg = `${p.name}の城壁を修復：城壁 ${p.defense}/${p.max_def}（消費AP:${apUsed}）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdExpandCastle(state, pid, inv) {
  const p = state.provinces[pid];
  if (p.max_def >= MAX_CASTLE) return { ok: false, msg: `城郭上限（${MAX_CASTLE}）に達しています。` };
  const maxG = Math.min(300 * state.ap, p.gold);
  if (inv < 50 || inv > maxG) return { ok: false, msg: "投入金が範囲外です。" };
  const apUsed = Math.max(1, Math.min(state.ap, Math.ceil(inv / 300.0)));
  const rBonus = getCurrentRankData(state).eff_bonus;
  p.gold -= inv;
  const gain = Math.max(5, Math.floor(inv * 0.25 * rBonus));
  p.max_def = Math.min(MAX_CASTLE, p.max_def + gain);
  p.defense = Math.min(p.max_def, p.defense + gain);
  state.ap = Math.max(0, state.ap - apUsed);
  const msg = `${p.name}の巨城拡張：城壁 ${p.defense}/${p.max_def}（消費AP:${apUsed}）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdBuildFort(state, pid, cnt) {
  const p = state.provinces[pid];
  const maxF = Math.min(MAX_FORT - p.fort, state.ap, Math.floor(p.gold / 350), Math.floor(p.rice / 200));
  if (cnt < 1 || cnt > maxF) return { ok: false, msg: "出丸砦の築造数が上限外または物資・AP不足です。" };
  p.gold -= 350 * cnt;
  p.rice -= 200 * cnt;
  p.fort += cnt;
  p.max_def = Math.min(MAX_CASTLE, p.max_def + 25 * cnt);
  p.defense = Math.min(p.max_def, p.defense + 25 * cnt);
  state.ap = Math.max(0, state.ap - cnt);
  const msg = `${p.name}に出丸砦を ${cnt}基 築造（計${p.fort}/${MAX_FORT}基 / 消費AP:${cnt}）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdDigMine(state, pid, cnt) {
  const p = state.provinces[pid];
  const maxM = getMaxMineLv(p);
  const maxUp = Math.min(maxM - p.mine, state.ap * 2, Math.floor(p.gold / 300));
  if (p.mine === 0 || cnt < 1 || cnt > maxUp) {
    return { ok: false, msg: "金山開発が不可能です（上限到達または金・AP不足）。" };
  }
  const apUsed = Math.max(1, Math.min(state.ap, Math.ceil(cnt / 2.0)));
  p.gold -= 300 * cnt;
  p.mine += cnt;
  state.ap = Math.max(0, state.ap - apUsed);
  const msg = `${p.name}の金山を Lv${p.mine}/${maxM} に拡張！（消費AP:${apUsed}）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdDevPort(state, pid, cnt) {
  const p = state.provinces[pid];
  const maxP = getMaxPortLv(p);
  const maxUp = Math.min(maxP - p.port, state.ap * 2, Math.floor(p.gold / 250));
  if (p.port === 0 || cnt < 1 || cnt > maxUp) {
    return { ok: false, msg: "港湾開発が不可能です（上限到達または金・AP不足）。" };
  }
  const apUsed = Math.max(1, Math.min(state.ap, Math.ceil(cnt / 2.0)));
  p.gold -= 250 * cnt;
  p.port += cnt;
  p.max_cul = (p.max_cul ?? 100) + 2 * cnt;
  p.culture = Math.min(p.max_cul, p.culture + 3 * cnt);
  p.town = Math.min(getMaxTown(p), p.town + 25 * cnt);
  state.ap = Math.max(0, state.ap - apUsed);
  const msg = `${p.name}の港湾を Lv${p.port}/${maxP} に拡張！（商業+${25 * cnt} / 南蛮文化+${3 * cnt} / 消費AP:${apUsed}）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdRecruitRonin(state, pid, roninName) {
  const p = state.provinces[pid];
  if (p.owner !== "織田" || !p.ronin.includes(roninName)) {
    return { ok: false, msg: "対象の浪人が見当たりません。" };
  }
  if (state.ap <= 0 || p.gold < 150) {
    return { ok: false, msg: "仕官支度金（金150）または行動力（AP1）が不足しています。" };
  }
  p.gold -= 150;
  p.ronin = p.ronin.filter((r) => r !== roninName);
  p.officers.push(roninName);
  state.ap = Math.max(0, state.ap - 1);
  const msg = `${p.name}にて名将【${roninName}】を召し抱えました！（金150 / 1AP消費）`;
  appendLog(state, msg);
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
    return { ok: false, msg: "武将またはAPが不足しています。" };
  }
  src.officers = src.officers.filter((o) => o !== offName);
  dst.officers.push(offName);
  state.ap = Math.max(0, state.ap - 1);
  const msg = `武将【${offName}】が ${src.name} から ${dst.name} へ着任しました！（1AP消費）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdCourtDonation(state) {
  if (state.ap <= 0) return { ok: false, msg: "行動力（AP）が不足しています。" };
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
  const msg = `👑 朝廷献金（${richest.name}より金${reqGold}）により【${newR.title}】に叙任されました！`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdAlliance(state, targetPid) {
  if (state.ap <= 0) return { ok: false, msg: "行動力（AP）が不足しています。" };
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
  const culBonusProb = (myMaxCulture - 50) * 0.005 + rData.dip_bonus;

  richest.gold -= 600;
  state.ap = Math.max(0, state.ap - 1);
  if (Math.random() < Math.min(0.95, 0.55 + culBonusProb)) {
    state.alliances.push(targetOwner);
    const msg = `🤝 ${p.daimyo}（${targetOwner}家）と同盟を締結しました！（金600 / 1AP消費）`;
    appendLog(state, msg);
    return { ok: true, msg };
  }
  const msg = `使者を派遣しましたが、${p.daimyo}に同盟を拒絶されました…（金600 / 1AP消費）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdBreakAlliance(state, targetOwner) {
  if (state.ap <= 0) return { ok: false, msg: "行動力（AP）が不足しています。" };
  if (!state.alliances.includes(targetOwner)) {
    return { ok: false, msg: "同盟関係にありません。" };
  }
  state.alliances = state.alliances.filter((a) => a !== targetOwner);
  state.ap = Math.max(0, state.ap - 1);
  const msg = `📜 ${targetOwner}家へ手切れ状を送付し、同盟を破棄しました！（1AP消費）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdThreat(state, targetPid) {
  if (state.ap <= 0) return { ok: false, msg: "行動力（AP）が不足しています。" };
  const p = state.provinces[targetPid];
  const targetOwner = p.owner;
  if (targetOwner === "織田") return { ok: false, msg: "自領には実行できません。" };
  const myLands = Object.values(state.provinces).filter((v) => v.owner === "織田");
  const myMaxCulture = myLands.reduce((acc, v) => Math.max(acc, v.culture), 50);
  const rData = getCurrentRankData(state);
  const pTot = myLands.reduce((acc, v) => acc + getTotalSoldiers(v), 0);
  const tTot = Object.values(state.provinces)
    .filter((v) => v.owner === targetOwner)
    .reduce((acc, v) => acc + getTotalSoldiers(v), 0);

  state.ap = Math.max(0, state.ap - 1);
  const ratioReq = Math.max(1.7, 2.8 - myMaxCulture / 250.0 - rData.dip_bonus);
  const submittable = ["北畠", "朝倉", "足利", "畠山", "浅井", "百地", "長野"];
  if (pTot > tTot * ratioReq && submittable.includes(targetOwner)) {
    const oldDaimyo = p.daimyo;
    p.owner = "織田";
    p.daimyo = state.daimyoStats["織田"].名前;
    const promo = checkAutoCourtPromotion(state);
    const msg =
      `⚔ 降伏勧告成功！${oldDaimyo}は戦わずして【${p.name}】を献上しました！` +
      (promo ? `\n${promo}` : "");
    appendLog(state, msg);
    return { ok: true, msg };
  }
  const msg = `${p.daimyo}は降伏勧告を一蹴し、徹底抗戦を宣言しました！`;
  appendLog(state, msg);
  return { ok: true, msg };
}

export function cmdNinja(state, targetPid, type) {
  if (state.ap <= 0) return { ok: false, msg: "行動力（AP）が不足しています。" };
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
      const msg = `🔥 ${p.name}への放火工作成功！兵糧 -${lr}、足軽 -${ls}、城壁 -25！`;
      appendLog(state, msg);
      return { ok: true, msg };
    }
    const msg = `${p.name}へ潜入した忍びは捕縛され、放火工作は失敗しました。`;
    appendLog(state, msg);
    return { ok: true, msg };
  } else {
    if (Math.random() < 0.7) {
      p.loyalty = Math.max(5, p.loyalty - 25);
      const msg = `🗣 ${p.name}への流言飛語成功！民忠が -25 低下（現在:${p.loyalty}）！`;
      appendLog(state, msg);
      return { ok: true, msg };
    }
    const msg = `${p.name}での流言は敵奉行に鎮静化されました。`;
    appendLog(state, msg);
    return { ok: true, msg };
  }
}

export function cmdMerchant(state, pid, action, amount = 0) {
  const p = state.provinces[pid];
  if (!state.merchantPresent || p.owner !== "織田" || state.ap <= 0) {
    return { ok: false, msg: "商人取引を実行できません。" };
  }
  if (action === "buy_rice") {
    const maxB = Math.floor(p.gold / state.riceRate);
    if (amount < 10 || amount > maxB) return { ok: false, msg: "購入量が範囲外です。" };
    p.gold -= Math.floor(amount * state.riceRate);
    p.rice += amount;
    state.ap = Math.max(0, state.ap - 1);
    const msg = `${p.name}にて兵糧 ${amount}石 を購入（相場:${state.riceRate.toFixed(2)}金）`;
    appendLog(state, msg);
    return { ok: true, msg };
  }
  if (action === "sell_rice") {
    if (amount < 10 || amount > p.rice) return { ok: false, msg: "売却量が範囲外です。" };
    p.rice -= amount;
    p.gold += Math.floor(amount * state.riceRate * 0.85);
    state.ap = Math.max(0, state.ap - 1);
    const msg = `${p.name}にて兵糧 ${amount}石 を売却`;
    appendLog(state, msg);
    return { ok: true, msg };
  }
  if (action === "buy_tea") {
    if (p.gold < 300) return { ok: false, msg: "金300が必要です。" };
    p.gold -= 300;
    p.max_cul = (p.max_cul ?? 100) + 8;
    p.culture = Math.min(p.max_cul, p.culture + 12);
    p.loyalty = Math.min(100, p.loyalty + 8);
    state.ap = Math.max(0, state.ap - 1);
    const promo = checkAutoCourtPromotion(state);
    const msg =
      `${p.name}で名物茶器を購入！文化上限+8(→${p.max_cul}) / 文化+12(→${p.culture}) / 民忠+8` +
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
  if (state.ap <= 0) return { ok: false, msg: "行動力（AP）が不足しています。" };
  if (g < 0 || r < 0 || g > src.gold || r > src.rice || (g === 0 && r === 0)) {
    return { ok: false, msg: "輸送数量が不正です。" };
  }
  src.gold -= g;
  src.rice -= r;
  dst.gold += g;
  dst.rice += r;
  state.ap = Math.max(0, state.ap - 1);
  const msg = `${src.name}から${dst.name}へ 金${g.toLocaleString()}・兵糧${r.toLocaleString()} を輸送しました！（1AP消費）`;
  appendLog(state, msg);
  return { ok: true, msg };
}

// ------------------------------------------------------------
// 出陣準備（自領合流 or 合戦開始判定）
// ------------------------------------------------------------
export function prepareMarch(state, srcPid, targetPid, unitConfigs, cg, cr) {
  const src = state.provinces[srcPid];
  const dst = state.provinces[targetPid];
  if (!src || !dst || src.owner !== "織田") return { ok: false, msg: "自領から出陣してください。" };
  if (state.ap <= 0) return { ok: false, msg: "行動力（AP）が不足しています。" };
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
  for (const cfg of unitConfigs) {
    if (cfg.count < 0) return { ok: false, msg: "兵数は0以上を指定してください。" };
    if (cfg.type === "足軽") reqAsh += cfg.count;
    else if (cfg.type === "騎馬") reqCav += cfg.count;
    else if (cfg.type === "鉄砲") reqGun += cfg.count;
    else if (cfg.type === "鉄騎") reqDrg += cfg.count;
  }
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
      msg: "兵数上限・留守居兵1名以上・携帯兵糧（出撃兵数以上）を確認してください。",
    };
  }

  // AP消費
  state.ap = Math.max(0, state.ap - 1);

  let marchingLeaders = [];
  for (const cfg of unitConfigs) {
    if (cfg.count > 0 && !marchingLeaders.includes(cfg.leader)) {
      marchingLeaders.push(cfg.leader);
    }
  }
  if (marchingLeaders.length >= src.officers.length) {
    marchingLeaders = marchingLeaders.slice(0, -1);
  }
  src.officers = src.officers.filter((o) => !marchingLeaders.includes(o));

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
    const msg = `${src.name}の軍勢が ${dst.name} へ入城・合流しました！（兵${tot}名）`;
    appendLog(state, msg);
    return { ok: true, mode: "reinforce", msg };
  }

  return {
    ok: true,
    mode: "battle",
    srcPid,
    targetPid,
    unitConfigs,
    cg,
    cr,
    marchingLeaders,
  };
}

// ------------------------------------------------------------
// 8x8 合戦エンジン (攻城戦・防衛迎撃戦 共通)
// ------------------------------------------------------------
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

function buildCustomArmy(configs, owner, coords) {
  const units = [];
  configs.forEach((cfg, i) => {
    if (cfg.count > 0 && i < coords.length) {
      const [y, x] = coords[i];
      units.push({
        id: i + 1,
        name: cfg.name,
        leader: cfg.leader,
        count: cfg.count,
        max_count: cfg.count,
        type: cfg.type,
        is_general: cfg.is_general,
        owner,
        y,
        x,
        alive: true,
        acted: false,
        confused: false,
        formation: cfg.formation || "鶴翼",
        morale: 100,
      });
    }
  });
  return units;
}

function buildAutoArmy(state, owner, troops, officers, coords, isDefender) {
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
    ["第1部隊(本陣)", offs[0], u1Cnt, "足軽", true, isDefender ? "方円" : "鶴翼"],
    ["第2部隊(鉄騎)", offs[1 % offs.length], d, "鉄騎", false, "魚鱗"],
    ["第3部隊(騎馬)", offs[2 % offs.length], c, "騎馬", false, "魚鱗"],
    ["第4部隊(鉄砲)", offs[3 % offs.length], g, "鉄砲", false, "鶴翼"],
    ["第5部隊(足軽)", offs[4 % offs.length], u5Cnt, "足軽", false, "鶴翼"],
  ];
  data.forEach(([uname, leader, cnt, utype, isGen, form], i) => {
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
        acted: false,
        confused: false,
        formation: form,
        morale: 100,
      });
    }
  });
  return units;
}

export function createBattleState(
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
  const weather = rW < 0.25 ? "雨" : rW < 0.45 ? "濃霧" : "晴れ";
  const terrain = generateProvincialTerrain(bMapType, atkDir.code, dst.fort || 0);
  const [atkCoords, defCoords] = getDirectionalSpawnCoords(atkDir.code);

  const deployableCells = [];
  for (let y = 0; y < 5; y++) {
    for (let x = 0; x < BATTLE_SIZE; x++) {
      const [ry, rx] = transformCoord(y, x, atkDir.code);
      if (terrain[ry][rx] !== 2) {
        deployableCells.push(`${ry},${rx}`);
      }
    }
  }

  let playerUnits, enemyUnits, deploymentPhase;
  if (!isPlayerDefender) {
    playerUnits = buildCustomArmy(playerConfigs, "織田", atkCoords);
    const defT = { ash: dst.ash, cav: dst.cav, gun: dst.gun, drg: dst.drg };
    enemyUnits = buildAutoArmy(state, dst.owner, defT, dst.officers, defCoords, true);
    deploymentPhase = false;
  } else {
    playerUnits = buildCustomArmy(playerConfigs, "織田", defCoords);
    enemyUnits = buildAutoArmy(state, src.owner, aiAtkTroops, src.officers, atkCoords, false);
    deploymentPhase = true;
  }

  const battle = {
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
    deployableCells,
    playerUnits,
    enemyUnits,
    deploymentPhase,
    deploySelectedUnitId: playerUnits[0]?.id ?? null,
    turnOrder: [],
    currentUnitIdx: 0,
    roundNum: 0,
    selectedAction: null,
    awaitingPlayer: false,
    awaitingAi: false,
    battleEnded: false,
    victory: null,
    killedInAction: [],
    battleLogs: [
      `${isPlayerDefender ? "【防衛迎撃戦】" : "【侵攻合戦】"}${dst.name}合戦 [${atkDir.name}] 開戦！（天候：${weather}）`,
    ],
    lastPopup: null,
  };

  if (!deploymentPhase) {
    initBattleRound(state, battle);
  }
  return battle;
}

export function getBattleCurrentUnit(battle) {
  if (battle.deploymentPhase) {
    return battle.playerUnits.find((u) => u.id === battle.deploySelectedUnitId) || null;
  }
  return battle.turnOrder[battle.currentUnitIdx] || null;
}

export function findBattleUnitAt(battle, y, x) {
  for (const u of [...battle.playerUnits, ...battle.enemyUnits]) {
    if (u.alive && u.y === y && u.x === x) return u;
  }
  return null;
}

export function getValidTargetsForAction(battle, unit, action) {
  if (!unit || !action) return new Set();
  const valid = new Set();
  for (let y = 0; y < BATTLE_SIZE; y++) {
    for (let x = 0; x < BATTLE_SIZE; x++) {
      const dist = Math.abs(unit.y - y) + Math.abs(unit.x - x);
      const target = findBattleUnitAt(battle, y, x);
      if (action === "移動") {
        let maxMv = unit.type === "騎馬" || unit.type === "鉄騎" ? 3 : 2;
        const tDest = battle.terrain[y][x];
        if (tDest === 4 && (unit.type === "騎馬" || unit.type === "鉄騎")) continue;
        if (tDest === 2) maxMv = Math.max(1, maxMv - 1);
        if (dist >= 1 && dist <= maxMv && !target) valid.add(`${y},${x}`);
      } else if (["攻撃", "突撃", "火計", "同士討"].includes(action)) {
        if (dist === 1 && target && target.owner !== unit.owner) valid.add(`${y},${x}`);
      } else if (action === "射撃") {
        const maxRng = unit.type === "鉄騎" ? 2 : 3;
        if (dist >= 1 && dist <= maxRng && target && target.owner !== unit.owner) valid.add(`${y},${x}`);
      }
    }
  }
  return valid;
}

export function battleSelectDeployUnit(battle, unitId) {
  if (!battle.deploymentPhase) return;
  battle.deploySelectedUnitId = unitId;
}

export function battleCycleDeployFormation(battle) {
  if (!battle.deploymentPhase) return;
  const u = getBattleCurrentUnit(battle);
  if (!u) return;
  const order = ["魚鱗", "鶴翼", "方円"];
  u.formation = order[(order.indexOf(u.formation) + 1) % 3];
}

export function battleStartFromDeployment(state, battle) {
  if (!battle.deploymentPhase) return;
  battle.deploymentPhase = false;
  battle.battleLogs.unshift("布陣完了！合戦の火蓋が切られました！");
  initBattleRound(state, battle);
}

function countSurroundingAllies(battle, targetUnit, attackerOwner) {
  const allies = attackerOwner === "織田" ? battle.playerUnits : battle.enemyUnits;
  return allies.filter(
    (u) => u.alive && Math.abs(u.y - targetUnit.y) + Math.abs(u.x - targetUnit.x) === 1
  ).length;
}

function checkKiaRisk(state, battle, unit, isWiped, isCharge = false) {
  const leader = unit.leader;
  if (battle.killedInAction.includes(leader) || !state.officers[leader]) return "";
  const st = getOffStat(state, leader);
  const banyu = st.蛮勇;
  const intel = st.知略;
  let prob = 0;
  if (isWiped) {
    prob = Math.max(2.0, Math.min(48.0, 10.0 + banyu * 0.32 - intel * 0.18));
  } else if (isCharge && unit.count < unit.max_count * 0.35) {
    prob = Math.max(0.5, (banyu - 65) * 0.22 - (intel - 70) * 0.1);
  } else {
    return "";
  }
  if (randUniform(0, 100) < prob) {
    unit.alive = false;
    unit.count = 0;
    battle.killedInAction.push(leader);
    const succ = handleOfficerDeath(state, leader);
    const kiaMsg = `💀【壮絶討死】${leader}(享年${st.age}・蛮勇${banyu})は討死しました！${
      succ ? `（後継:${succ}）` : ""
    }`;
    appendLog(state, kiaMsg);
    return `\n${kiaMsg}`;
  }
  return "";
}

function executeCastleBarrage(state, battle) {
  const dst = state.provinces[battle.dstPid];
  if (dst.defense <= 0 && dst.fort <= 0) return;
  const cInfo = getCastleGradeInfo(dst.defense, dst.fort);
  const basePwr = cInfo.barrage;
  if (basePwr <= 0) return;

  const defendingUnits = battle.isPlayerDefender ? battle.playerUnits : battle.enemyUnits;
  const attackingUnits = battle.isPlayerDefender ? battle.enemyUnits : battle.playerUnits;
  const mannedFortUnits = defendingUnits.filter(
    (du) => du.alive && [3, 6].includes(battle.terrain[du.y][du.x])
  );
  if (mannedFortUnits.length === 0) return;

  const hitLogs = [];
  for (const au of attackingUnits) {
    if (!au.alive) continue;
    const adjDefenders = mannedFortUnits.filter(
      (du) => Math.abs(au.y - du.y) + Math.abs(au.x - du.x) === 1
    );
    if (adjDefenders.length > 0) {
      const shooter = adjDefenders[0];
      const tLabel = battle.terrain[shooter.y][shooter.x] === 3 ? cInfo.tileLabel : "出丸砦";
      const dmg = Math.floor(
        basePwr * (1.0 + 0.25 * (adjDefenders.length - 1)) * randUniform(0.85, 1.2)
      );
      au.count -= dmg;
      hitLogs.push(
        `・【${tLabel}】守備の${shooter.leader}隊が隣接する${au.leader}隊へ狭間射撃！ (-${dmg}人)`
      );
      if (au.count <= 0) {
        au.alive = false;
        hitLogs.push(`  ★★ ${au.leader}隊は城砦からの至近銃撃により壊滅！`);
        const kiaM = checkKiaRisk(state, battle, au, true);
        if (kiaM) hitLogs.push(`  ${kiaM.trim()}`);
      }
    }
  }
  if (hitLogs.length > 0) {
    const popupText = `【${dst.name}城・城砦駐留部隊による接敵迎撃！】\n\n` + hitLogs.join("\n");
    battle.battleLogs.unshift(`🏯 城砦迎撃：${hitLogs[0].replace(/^・/, "")}`);
    battle.lastPopup = { title: `🏯 城郭・出丸砦 接敵迎撃 (${cInfo.gradeName})`, body: popupText };
  }
}

export function initBattleRound(state, battle) {
  battle.roundNum += 1;
  if (battle.roundNum > MAX_ROUNDS) {
    if (battle.isPlayerDefender) {
      battle.lastPopup = {
        title: "防衛成功！",
        body: `${MAX_ROUNDS}刻にわたり城を守り抜きました！\n寄せ手は兵糧が尽き、退却していきます！`,
      };
      finishBattle(state, battle, true);
    } else {
      battle.lastPopup = {
        title: "時間切れ撤退",
        body: `${MAX_ROUNDS}刻が経過し、我が軍の兵糧が尽きました。\nやむなく軍を退きます。`,
      };
      finishBattle(state, battle, false);
    }
    return;
  }
  if (battle.roundNum >= 2) {
    executeCastleBarrage(state, battle);
    if (checkBattleEnd(state, battle)) return;
  }
  if (Math.random() < 0.25) {
    battle.weather = randChoice(["晴れ", "晴れ", "濃霧", "雨"]);
  }
  battle.turnOrder = [...battle.playerUnits, ...battle.enemyUnits].filter((u) => u.alive);
  battle.turnOrder.sort(
    (a, b) => getOffStat(state, b.leader).統率 - getOffStat(state, a.leader).統率
  );
  for (const u of battle.turnOrder) {
    u.acted = false;
    if (u.confused && Math.random() < 0.5) u.confused = false;
  }
  battle.currentUnitIdx = 0;
  advanceBattleTurn(state, battle);
}

export function advanceBattleTurn(state, battle) {
  if (battle.battleEnded || checkBattleEnd(state, battle)) return;

  while (battle.currentUnitIdx < battle.turnOrder.length) {
    const cur = battle.turnOrder[battle.currentUnitIdx];
    if (!cur.alive || cur.acted) {
      battle.currentUnitIdx += 1;
      continue;
    }
    if (cur.confused) {
      battle.battleLogs.unshift(`💫 ${cur.name}(${cur.leader}) は混乱して動けません！`);
      cur.acted = true;
      battle.currentUnitIdx += 1;
      continue;
    }
    if (cur.owner === "織田") {
      battle.awaitingPlayer = true;
      battle.awaitingAi = false;
      return;
    } else {
      battle.awaitingPlayer = false;
      battle.awaitingAi = true;
      return;
    }
  }

  // 全員行動済み -> 次の刻へ
  initBattleRound(state, battle);
}

export function battleCycleFormation(battle) {
  const cur = getBattleCurrentUnit(battle);
  if (!cur || cur.owner !== "織田") return;
  const order = ["魚鱗", "鶴翼", "方円"];
  cur.formation = order[(order.indexOf(cur.formation) + 1) % 3];
}

export function battleUnitWait(state, battle) {
  const cur = getBattleCurrentUnit(battle);
  if (!cur || cur.owner !== "織田") return;
  cur.morale = Math.min(100, cur.morale + 10);
  battle.selectedAction = null;
  battle.battleLogs.unshift(`${cur.leader}隊は待機し、士気を整えた（士気:${cur.morale}）`);
  cur.acted = true;
  battle.currentUnitIdx += 1;
  advanceBattleTurn(state, battle);
}

export function battleRetreat(state, battle) {
  battle.lastPopup = { title: "全軍退却", body: "全軍に退却を命じました。" };
  finishBattle(state, battle, false);
}

export function battleClickCell(state, battle, ty, tx) {
  if (battle.battleEnded) return { ok: false };

  if (battle.deploymentPhase) {
    const clickedU = findBattleUnitAt(battle, ty, tx);
    const selU = getBattleCurrentUnit(battle);
    if (clickedU && clickedU.owner === "織田") {
      if (selU && selU.id !== clickedU.id) {
        const [sy, sx] = [selU.y, selU.x];
        selU.y = ty;
        selU.x = tx;
        clickedU.y = sy;
        clickedU.x = sx;
      }
      battle.deploySelectedUnitId = clickedU.id;
      return { ok: true };
    }
    if (selU) {
      if (!battle.deployableCells.includes(`${ty},${tx}`)) {
        return { ok: false, msg: "「◎」が表示されている自陣エリアに配置してください。" };
      }
      if (battle.terrain[ty][tx] === 4 && (selU.type === "騎馬" || selU.type === "鉄騎")) {
        return { ok: false, msg: "騎馬・鉄騎隊は【山岳】には布陣できません。" };
      }
      if (!clickedU) {
        selU.y = ty;
        selU.x = tx;
        return { ok: true };
      }
    }
    return { ok: false };
  }

  const cur = getBattleCurrentUnit(battle);
  if (!cur || cur.owner !== "織田" || !battle.selectedAction) return { ok: false };

  const action = battle.selectedAction;
  const dist = Math.abs(cur.y - ty) + Math.abs(cur.x - tx);
  const target = findBattleUnitAt(battle, ty, tx);

  if (action === "移動") {
    let maxMv = cur.type === "騎馬" || cur.type === "鉄騎" ? 3 : 2;
    const tDest = battle.terrain[ty][tx];
    if (tDest === 4 && (cur.type === "騎馬" || cur.type === "鉄騎")) {
      return { ok: false, msg: "騎馬・鉄騎隊は山岳に進入できません！" };
    }
    if (tDest === 2) maxMv = Math.max(1, maxMv - 1);
    if (dist < 1 || dist > maxMv || target !== null) {
      return { ok: false, msg: "移動範囲外か、既に他部隊が駐屯しています。" };
    }
    battle.selectedAction = null;
    cur.y = ty;
    cur.x = tx;
    battle.battleLogs.unshift(`${cur.leader}隊が (${tx}, ${ty}) へ移動`);
    cur.acted = true;
    battle.currentUnitIdx += 1;
    advanceBattleTurn(state, battle);
    return { ok: true };
  }

  if (action === "攻撃" || action === "突撃") {
    if (dist !== 1 || !target || target.owner === cur.owner) {
      return { ok: false, msg: "隣接（上下左右1マス）する敵部隊をタップしてください。" };
    }
    battle.selectedAction = null;
    executeCombat(state, battle, cur, target, action);
    return { ok: true };
  }

  if (action === "射撃") {
    const maxRng = cur.type === "鉄騎" ? 2 : 3;
    if (dist < 1 || dist > maxRng || !target || target.owner === cur.owner) {
      return { ok: false, msg: `射程1〜${maxRng}マスの敵部隊をタップしてください。` };
    }
    battle.selectedAction = null;
    executeCombat(state, battle, cur, target, "射撃");
    return { ok: true };
  }

  if (action === "火計" || action === "同士討") {
    if (dist !== 1 || !target || target.owner === cur.owner) {
      return { ok: false, msg: "隣接（上下左右1マス）する敵部隊をタップしてください。" };
    }
    battle.selectedAction = null;
    executeStratagem(state, battle, cur, target, action);
    return { ok: true };
  }

  return { ok: false };
}

function executeStratagem(state, battle, att, dfn, sType) {
  const attInt = getOffStat(state, att.leader).知略;
  const dfnInt = getOffStat(state, dfn.leader).知略;
  const tCode = battle.terrain[dfn.y][dfn.x];

  let prob;
  if (sType === "火計") {
    prob = 22.0 + (attInt - dfnInt) * 0.4;
    if ([1, 3, 6].includes(tCode)) prob += 8.0;
    if (battle.weather === "雨") prob -= 15.0;
    prob = Math.max(5.0, Math.min(45.0, prob));
  } else {
    prob = 16.0 + (attInt - dfnInt) * 0.4;
    prob = Math.max(5.0, Math.min(38.0, prob));
  }

  let msg;
  if (randUniform(0, 100) < prob) {
    if (sType === "火計") {
      const dmg = Math.floor(dfn.count * 0.25 * (attInt / 85.0) + randInt(15, 35));
      dfn.count -= dmg;
      dfn.confused = true;
      msg = `🔥【火計成功！】(成功率:${Math.floor(prob)}%)\n${att.leader}の火計で${dfn.leader}隊に ${dmg}人 の損害＆【混乱】！`;
    } else {
      const dmg = Math.floor(dfn.count * 0.28 * (attInt / 85.0) + randInt(20, 40));
      dfn.count -= dmg;
      dfn.confused = true;
      msg = `🌀【同士討ち成功！】(成功率:${Math.floor(prob)}%)\n${att.leader}の謀略で${dfn.leader}隊が混乱！(${dmg}人損害)`;
    }
    if (dfn.count <= 0) {
      dfn.alive = false;
      msg += checkKiaRisk(state, battle, dfn, true);
    }
  } else {
    msg = `【計略失敗・看破】(成功率:${Math.floor(prob)}%)\n${att.leader}の${sType}は${dfn.leader}に看破されました！`;
  }

  battle.battleLogs.unshift(msg.replace(/\n/g, " "));
  battle.lastPopup = { title: "計略結果", body: msg };
  att.acted = true;
  battle.currentUnitIdx += 1;
  advanceBattleTurn(state, battle);
}

function executeCombat(state, battle, att, dfn, cType) {
  const src = state.provinces[battle.srcPid];
  const dst = state.provinces[battle.dstPid];
  const dist = Math.abs(att.y - dfn.y) + Math.abs(att.x - dfn.x);

  const attSt = getOffStat(state, att.leader);
  const defSt = getOffStat(state, dfn.leader);
  const tCode = battle.terrain[dfn.y][dfn.x];
  const attTCode = battle.terrain[att.y][att.x];
  const cInfo = getCastleGradeInfo(dst.defense, dst.fort);

  const castleMod =
    tCode === 3 ? cInfo.mult : tCode === 6 ? 1.85 + dst.defense / 800.0 : 1.0;
  const terrainDef = { 0: 1.0, 1: 1.35, 2: 0.85, 3: 1.0, 4: 1.55, 5: 1.0, 6: 1.0 }[tCode] ?? 1.0;
  const fAtk = { 魚鱗: 1.3, 鶴翼: 1.05, 方円: 0.8 }[att.formation] ?? 1.0;
  const fDef = { 魚鱗: 0.85, 鶴翼: 1.05, 方円: 1.45 }[dfn.formation] ?? 1.0;
  const surr = countSurroundingAllies(battle, dfn, att.owner);
  const surroundBonus = 1.0 + Math.max(0, surr - 1) * 0.28;

  const attEffBuyu = getEffectiveBuyu(state, att.leader, cType === "突撃");
  const defEffBuyu = getEffectiveBuyu(state, dfn.leader, false);
  const srcTr = att.owner === battle.attOwner ? src.tr : dst.tr;
  const dstTr = dfn.owner === battle.defOwner ? dst.tr : src.tr;
  const attFortBonus = att.owner === battle.defOwner && [3, 6].includes(attTCode) ? 1.25 : 1.0;

  const attMod =
    ((attSt.統率 + attEffBuyu) / 165.0) *
    (1.0 + srcTr / 150.0) *
    fAtk *
    surroundBonus *
    attFortBonus;
  const defModNoCastle =
    ((defSt.統率 + defEffBuyu) / 165.0) * (1.0 + dstTr / 150.0) * terrainDef * fDef;
  const defMod = defModNoCastle * castleMod;
  const retaliateFortBonus = [3, 6].includes(tCode) ? 1.35 : 1.0;

  let rawDmg, dmg, msg;
  if (cType === "攻撃") {
    rawDmg = Math.floor(att.count * 0.4 * (attMod / defModNoCastle) + randInt(5, 15));
    dmg = Math.floor(att.count * 0.4 * (attMod / defMod) + randInt(5, 15) / castleMod);
    const retaliate = Math.floor(
      dfn.count * 0.3 * retaliateFortBonus * (defMod / attMod) + randInt(3, 10)
    );
    dfn.count -= dmg;
    att.count -= retaliate;
    msg = `【${att.leader} (実効武${attEffBuyu})】隣接白兵攻撃！\n${dfn.leader}隊に ${dmg}人 の損害！ (反撃: -${retaliate}人)`;
  } else if (cType === "突撃") {
    const mult = att.type === "鉄騎" ? 0.9 : 0.85;
    rawDmg = Math.floor(att.count * mult * (attMod / defModNoCastle) + randInt(20, 40));
    dmg = Math.floor(att.count * mult * (attMod / defMod) + randInt(20, 40) / castleMod);
    const retaliate = Math.floor(
      dfn.count * 0.55 * retaliateFortBonus * (defMod / attMod) + randInt(15, 30)
    );
    dfn.count -= dmg;
    att.count -= retaliate;
    msg = `【${att.leader} (蛮勇${attSt.蛮勇}・実効武${attEffBuyu}) 隣接猛突撃！】\n${dfn.leader}隊に ${dmg}人 の打撃！ (反撃: -${retaliate}人)`;
    if (dfn.count > 0 && Math.random() < 0.45 / castleMod) {
      dfn.confused = true;
      msg += `\n★${dfn.leader}隊は【混乱】！`;
    }
  } else {
    const weatherMult =
      battle.weather === "雨" ? 0.5 : battle.weather === "濃霧" ? 0.75 : 1.0;
    const wTag =
      battle.weather === "雨"
        ? " [雨天威力半減]"
        : battle.weather === "濃霧"
        ? " [濃霧減衰]"
        : "";
    const baseS = att.type === "鉄騎" ? 0.72 : 0.65;
    rawDmg = Math.floor(
      att.count * baseS * weatherMult * (attMod / defModNoCastle) +
        randInt(15, 35) * weatherMult
    );
    dmg = Math.floor(
      att.count * baseS * weatherMult * (attMod / defMod) +
        (randInt(15, 35) * weatherMult) / castleMod
    );
    dfn.count -= dmg;
    msg = `🔫【${att.leader} (${att.type}) 遠隔射撃 (距離${dist}マス)】${wTag}\n${dfn.leader}隊の ${dmg}人 を射殺！ (無反撃)`;
    if (dfn.count > 0 && Math.random() < (0.35 * weatherMult) / castleMod) {
      dfn.confused = true;
      msg += `\n★${dfn.leader}隊は銃火に【混乱】！`;
    }
  }

  if (castleMod > 1.05 && rawDmg > dmg) {
    const saved = rawDmg - dmg;
    const cutP = Math.floor((saved / Math.max(1, rawDmg)) * 100);
    const tLabel = tCode === 3 ? cInfo.gradeName : "出丸砦";
    msg += `\n\n🏯【${tLabel} 防備効果】\n城壁(防${dst.defense})・砦(${dst.fort}基)により被害を ${cutP}% 軽減！\n(軽減前 ${rawDmg}人 ➔ 実被害 ${dmg}人 / ${saved}人を保護)`;
  }

  if (dfn.owner === battle.defOwner && [3, 6].includes(tCode) && dst.defense > 0) {
    const wallLoss = cType === "突撃" ? randInt(8, 20) : randInt(5, 14);
    dst.defense = Math.max(0, dst.defense - wallLoss);
    msg += `\n🔨 城壁強度が -${wallLoss} 低下 (残り城壁: ${dst.defense})`;
  }

  if (dfn.count <= 0) {
    dfn.alive = false;
    msg += `\n★★ 【${dfn.leader}】隊 壊滅！`;
    if (dfn.is_general) {
      msg += `\n★★★★★ 総大将【${dfn.leader}】を撃破！！`;
    }
    msg += checkKiaRisk(state, battle, dfn, true);
  }

  if (att.count <= 0) {
    att.alive = false;
    msg += `\n【${att.leader}】隊が全滅...` + checkKiaRisk(state, battle, att, true);
  } else if (cType === "突撃") {
    msg += checkKiaRisk(state, battle, att, false, true);
  }

  battle.battleLogs.unshift(msg.split("\n").slice(0, 2).join(" "));
  battle.lastPopup = { title: "合戦交戦結果", body: msg };
  att.acted = true;
  battle.currentUnitIdx += 1;
  advanceBattleTurn(state, battle);
}

export function battleStepAiTurn(state, battle) {
  if (battle.battleEnded || !battle.awaitingAi) return;
  const cur = getBattleCurrentUnit(battle);
  if (!cur || !cur.alive || cur.owner === "織田") {
    battle.awaitingAi = false;
    advanceBattleTurn(state, battle);
    return;
  }

  const targets = battle.playerUnits.filter((u) => u.alive);
  if (targets.length === 0) {
    battle.awaitingAi = false;
    advanceBattleTurn(state, battle);
    return;
  }

  const curStat = getOffStat(state, cur.leader);
  const adjTargets = targets.filter(
    (t) => Math.abs(t.y - cur.y) + Math.abs(t.x - cur.x) === 1
  );

  if (adjTargets.length > 0) {
    const unconfusedAdj = adjTargets.filter((t) => !t.confused);
    if (curStat.知略 >= 92 && unconfusedAdj.length > 0 && Math.random() < 0.2) {
      unconfusedAdj.sort((a, b) => b.count - a.count);
      executeStratagem(
        state,
        battle,
        cur,
        unconfusedAdj[0],
        battle.weather === "雨" ? "同士討" : "火計"
      );
      return;
    }
    adjTargets.sort((a, b) => (a.is_general ? 0 : 1) - (b.is_general ? 0 : 1) || a.count - b.count);
    if (cur.is_general && !battle.isPlayerDefender) {
      cur.formation = "方円";
      executeCombat(state, battle, cur, adjTargets[0], "攻撃");
      return;
    }
    if (
      (cur.type === "騎馬" || cur.type === "鉄騎") &&
      cur.count >= adjTargets[0].count * 0.5
    ) {
      cur.formation = "魚鱗";
      executeCombat(state, battle, cur, adjTargets[0], "突撃");
      return;
    }
    cur.formation = "鶴翼";
    executeCombat(state, battle, cur, adjTargets[0], "攻撃");
    return;
  }

  if (cur.type === "鉄砲" || cur.type === "鉄騎") {
    const maxR = cur.type === "鉄騎" ? 2 : 3;
    const shootTargets = targets.filter((t) => {
      const d = Math.abs(t.y - cur.y) + Math.abs(t.x - cur.x);
      return d >= 2 && d <= maxR;
    });
    if (shootTargets.length > 0) {
      cur.formation = "鶴翼";
      shootTargets.sort(
        (a, b) => (a.is_general ? 0 : 1) - (b.is_general ? 0 : 1) || a.count - b.count
      );
      executeCombat(state, battle, cur, shootTargets[0], "射撃");
      return;
    }
  }

  if (cur.is_general && !battle.isPlayerDefender) {
    cur.formation = "方円";
    battle.battleLogs.unshift(`敵本陣【${cur.leader}】は方円の陣で構えている`);
    cur.acted = true;
    battle.currentUnitIdx += 1;
    advanceBattleTurn(state, battle);
    return;
  }

  targets.sort(
    (a, b) =>
      (a.is_general ? 0 : 1) - (b.is_general ? 0 : 1) ||
      Math.abs(a.y - cur.y) + Math.abs(a.x - cur.x) - (Math.abs(b.y - cur.y) + Math.abs(b.x - cur.x))
  );
  const tgt = targets[0];
  let maxStep = cur.type === "騎馬" || cur.type === "鉄騎" ? 3 : 2;
  if (battle.terrain[cur.y][cur.x] === 2) maxStep = Math.max(1, maxStep - 1);

  for (let s = 0; s < maxStep; s++) {
    if (Math.abs(tgt.y - cur.y) + Math.abs(tgt.x - cur.x) <= 1) break;
    let bestPos = null;
    let bestDist = Math.abs(tgt.y - cur.y) + Math.abs(tgt.x - cur.x);
    for (const [dy, dx] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const ny = cur.y + dy;
      const nx = cur.x + dx;
      if (ny >= 0 && ny < BATTLE_SIZE && nx >= 0 && nx < BATTLE_SIZE) {
        if (findBattleUnitAt(battle, ny, nx) !== null) continue;
        if (battle.terrain[ny][nx] === 4 && (cur.type === "騎馬" || cur.type === "鉄騎")) continue;
        const d = Math.abs(tgt.y - ny) + Math.abs(tgt.x - nx);
        if (d < bestDist) {
          bestDist = d;
          bestPos = [ny, nx];
        }
      }
    }
    if (bestPos) {
      [cur.y, cur.x] = bestPos;
    } else {
      break;
    }
  }

  battle.battleLogs.unshift(`敵軍【${cur.leader}】隊が進軍 (${cur.x}, ${cur.y})`);
  cur.acted = true;
  battle.currentUnitIdx += 1;
  advanceBattleTurn(state, battle);
}

function checkBattleEnd(state, battle) {
  const pGen = battle.playerUnits.find((u) => u.is_general);
  if (!pGen || !pGen.alive || !battle.playerUnits.some((u) => u.alive)) {
    battle.lastPopup = {
      title: "合戦敗北",
      body: "我が軍の本陣が壊滅しました！\n合戦は敗北に終わりました。",
    };
    finishBattle(state, battle, false);
    return true;
  }
  const eGen = battle.enemyUnits.find((u) => u.is_general);
  if (!eGen || !eGen.alive || !battle.enemyUnits.some((u) => u.alive)) {
    battle.lastPopup = {
      title: "合戦大勝利",
      body: `敵総大将【${eGen.leader}】を撃破！\n我が軍の大勝利です！`,
    };
    finishBattle(state, battle, true);
    return true;
  }
  return false;
}

function finishBattle(state, battle, victory) {
  if (battle.battleEnded) return;
  battle.battleEnded = true;
  battle.awaitingPlayer = false;
  battle.awaitingAi = false;
  battle.victory = victory;
}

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

  // 防衛迎撃戦の結果反映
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
      const rep = `★【防衛勝利】${dst.name} にて ${ctx.fac}軍の大軍を撃退しました！`;
      appendLog(state, rep);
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
      dst.ash = Math.max(80, ea);
      dst.cav = ec;
      dst.gun = eg;
      dst.drg = ed;
      dst.defense = 70;
      const rep = `【落城悲報】${dst.name} は ${ctx.fac}軍の大攻勢に陥落しました…`;
      appendLog(state, rep);
      return { report: rep };
    }
  }

  // 侵攻合戦の結果反映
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
    dst.officers = mLeaders.length > 0 ? [...mLeaders] : ["織田城代"];

    const remainingLands = Object.values(state.provinces).filter((p) => p.owner === oldOwner);
    const hireProb = Math.min(
      0.92,
      0.58 + src.culture / 500.0 + getCurrentRankData(state).dip_bonus
    );
    const hired = [];
    const escaped = [];
    for (const off of defeatedOfficers) {
      if (off === oldDaimyo) {
        if (remainingLands.length > 0) {
          remainingLands[0].officers.unshift(off);
        } else {
          dst.ronin.push(off);
          escaped.push(`${off}(旧当主・下野)`);
        }
      } else if (Math.random() < hireProb) {
        dst.officers.push(off);
        hired.push(off);
      } else if (remainingLands.length > 0 && Math.random() < 0.5) {
        remainingLands[0].officers.push(off);
      } else {
        dst.ronin.push(off);
        escaped.push(off);
      }
    }

    let msg = `【落城・領国平定】 ${dst.name} を支配下に置きました！\n`;
    if (remainingLands.length === 0) {
      msg += `★★ 【${oldOwner}家（${oldDaimyo}）】は完全に滅亡しました！ ★★\n`;
    }
    if (hired.length > 0) msg += `★降伏・仕官武将: ${hired.join(", ")}\n`;
    if (escaped.length > 0) msg += `※下野・浪人武将: ${escaped.join(", ")}\n`;

    addDaimyoExp(state, "織田", 80);
    state.selectedPid = battle.dstPid;
    const promo = checkAutoCourtPromotion(state);
    if (promo) msg += `\n${promo}`;
    appendLog(state, `${dst.name}を攻略！${hired.length ? ` 仕官:${hired.join("・")}` : ""}`);
    return { postTitle: "戦後論功行賞", postMsg: msg };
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
    appendLog(state, `${dst.name}攻城戦は敗退に終わりました。`);
    return { postTitle: null, postMsg: null };
  }
}

// ------------------------------------------------------------
// 月次進行 & AI大名ターン（防衛戦割り込み対応）
// ------------------------------------------------------------
export function beginNextTurn(state) {
  const monthlyReports = [];
  state.merchantPresent = Math.random() < 0.7;
  state.riceRate = Number(randUniform(0.7, 1.6).toFixed(2));

  for (const pid of Object.keys(state.provinces).map(Number)) {
    const p = state.provinces[pid];
    if (!p.owner) continue;
    if (
      (p.culture >= 75 || (p.owner === "織田" && state.courtRankIdx >= 3)) &&
      p.loyalty < 95
    ) {
      p.loyalty = Math.min(100, p.loyalty + 1);
    }
    const capPop = getMaxPopCap(p);
    if (p.pop < capPop) {
      p.pop = Math.min(
        capPop,
        p.pop +
          Math.max(
            30,
            Math.floor(p.pop * 0.005 * ((capPop - p.pop) / capPop) * (p.loyalty / 75.0))
          )
      );
    } else if (p.pop > capPop) {
      p.pop = Math.max(capPop, p.pop - 300);
    }

    const monthlyTax = Math.floor(
      p.town * 0.22 * (1.0 + p.culture / 330.0) * Math.min(1.4, 0.8 + p.pop / 250000.0)
    );
    const upkeepGold = Math.floor(p.cav * 0.03 + p.gun * 0.04 + p.drg * 0.06 + p.fort * 8);
    const netGold = monthlyTax - upkeepGold + p.mine * 65 + p.port * 50;
    p.gold = Math.max(0, p.gold + netGold);

    if (state.month === 6 && Math.random() < 0.35) {
      const fd = Math.max(0, Math.floor((100 - p.flood) * 1.8));
      if (fd > 20) {
        p.kokudaka = Math.max(100, p.kokudaka - fd);
        p.pop = Math.max(12000, p.pop - fd * 35);
        if (p.owner === "織田") monthlyReports.push(`※梅雨水害！【${p.name}】石高 -${fd}`);
      }
    }

    if (state.month === 9) {
      const harvest = Math.floor(
        p.kokudaka * 2.4 * Math.min(1.35, 0.8 + p.pop / 250000.0)
      );
      p.rice += harvest;
      if (p.owner === "織田") monthlyReports.push(`🌾【秋収】${p.name}: 年貢米 +${harvest}石`);
    }

    const totS = getTotalSoldiers(p);
    if (totS > 0) {
      const eat = Math.max(
        4,
        Math.floor((p.ash + p.gun + (p.cav + p.drg) * 1.3) / 20.0)
      );
      p.rice = Math.max(0, p.rice - eat);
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
  ]);

  return continueAiTurnLoop(state, aiFactions, [], monthlyReports);
}

export function continueAiTurnLoop(state, remainingFactions, aiReports, monthlyReports) {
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
      if (p.defense < p.max_def && p.gold >= 150) {
        p.gold -= 80;
        p.defense = Math.min(p.max_def, p.defense + 45);
      }
      const totCurS = getTotalSoldiers(p);
      const maxAiArmy = Math.max(2800, Math.floor(p.pop * 0.08));
      if (p.gold >= 150 && p.rice >= 180 && totCurS < maxAiArmy) {
        p.gold -= 120;
        p.rice -= 100;
        p.kokudaka = Math.min(getMaxKokudaka(p), p.kokudaka + 25);
        p.town = Math.min(getMaxTown(p), p.town + 20);
        const offMult = 1.0 + p.officers.length * 0.06;
        const addAsh = Math.floor(85 * offMult);
        const addCav = Math.floor(
          (fac === "武田" ? 70 : ["長尾", "北条"].includes(fac) ? 55 : 35) * offMult
        );
        const addGun = Math.floor(
          (fac === "本願寺" ? 75 : ["長尾", "斎藤", "商人", "百地"].includes(fac) ? 55 : 35) *
            offMult
        );
        const addDrg = ["武田", "長尾", "本願寺", "北条", "斎藤", "今川"].includes(fac)
          ? 45
          : 25;
        p.ash += addAsh;
        p.cav += addCav;
        p.gun += addGun;
        p.drg += addDrg;
        p.pop = Math.max(15000, p.pop - Math.floor((addAsh + addCav + addGun + addDrg) / 2));
        p.tr = Math.min(100, p.tr + 8);
        p.ar = Math.min(100, p.ar + 8);
        addDaimyoExp(state, fac, 25);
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
          (enemyAdjs.length === 0 || getTotalSoldiers(p) >= 1200) &&
          allyFrontAdjs.length > 0 &&
          getTotalSoldiers(p) >= 600
        ) {
          const dstFront = state.provinces[allyFrontAdjs[0]];
          if (getTotalSoldiers(dstFront) < 5000) {
            const sa = Math.floor(p.ash * 0.5),
              sc = Math.floor(p.cav * 0.5),
              sg = Math.floor(p.gun * 0.5),
              sd = Math.floor(p.drg * 0.5),
              sr = Math.floor(p.rice * 0.45);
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
    for (const bPid of facPids) {
      const base = state.provinces[bPid];
      const totBase = getTotalSoldiers(base);
      const reserveNeeded =
        base.adj.filter((a) => state.provinces[a].owner !== fac).length >= 2 ? 250 : 180;
      if (totBase <= reserveNeeded + 350) continue;
      const availRatio = Math.min(0.78, (totBase - reserveNeeded) / totBase);
      const atkA = Math.floor(base.ash * availRatio),
        atkC = Math.floor(base.cav * availRatio),
        atkG = Math.floor(base.gun * availRatio),
        atkD = Math.floor(base.drg * availRatio);
      const totAtk = atkA + atkC + atkG + atkD;
      if (totAtk < 400 || base.rice < totAtk) continue;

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
          target.defense,
          target.fort
        );
        const winRatio = atkPwr / Math.max(100.0, defPwr);
        if (winRatio >= 0.88 || (totAtk >= 1300 && winRatio >= 0.72)) {
          const score = winRatio * (target.owner === "織田" ? 1.2 : 1.0);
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
      base.rice = Math.max(0, base.rice - totAtk);

      // 織田領への侵攻 -> 防衛迎撃戦のために一旦中断してUIへ委譲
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

      // AI同士の自動合戦解決
      const totDef = getTotalSoldiers(target);
      const { atkPwr, defPwr } = bestPlan;
      const attLoss = Math.min(
        totAtk,
        Math.floor((defPwr / (atkPwr + defPwr + 1)) * totAtk * 0.45 + 15)
      );
      const defLoss = Math.min(
        totDef,
        Math.floor((atkPwr / (atkPwr + defPwr + 1)) * totDef * 0.8 + 30)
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
        const remLands = Object.values(state.provinces).filter((p) => p.owner === oldOw);
        for (const o of oldOffs) {
          if (o === oldDm) {
            if (remLands.length > 0) remLands[0].officers.unshift(o);
            else target.ronin.push(o);
          } else if (Math.random() < 0.65) {
            target.officers.push(o);
          } else {
            target.ronin.push(o);
          }
        }
        target.ash = Math.floor(remAtk * 0.45);
        target.cav = Math.floor(remAtk * 0.25);
        target.gun = Math.floor(remAtk * 0.2);
        target.drg = Math.floor(remAtk * 0.1);
        target.defense = 70;
        const rep = `【諸国動乱】${fac}軍（${base.daimyo}）が ${target.name} を攻略しました！`;
        aiReports.push(rep);
        appendLog(state, rep);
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

  const odaLands = Object.values(state.provinces).filter((p) => p.owner === "織田");
  state.ap = Math.max(
    2,
    odaLands.reduce((acc, p) => acc + p.officers.length, 0)
  );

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
