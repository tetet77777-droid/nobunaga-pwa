// ============================================================
// 信長の野望 - 戦国群雄伝 大志×天下創世 スマホ縦画面UIコントローラ
// ・全28か国・全267武将・全23勢力対応（越中・飛騨ほか8か国追加）
// ・軍団兵種は前回設定を記憶＆未設定時は「足軽」
// ・『天下創世』4x4箱庭城下町建設＆天守増築
// ・『信長の野望・大志』流 決戦（軍議・作戦5種・陣形・自動進行観戦・戦況ゲージ）
// ============================================================

import {
  MAP_WIDTH,
  MAP_HEIGHT,
  MAX_CASTLE,
  MAX_FORT,
  BATTLE_SIZE,
  MAX_KESSEN_TICKS,
  UNIT_TYPE_LIST,
  TAISHI_TACTICS,
  CASTLE_TOWN_BUILDINGS,
  COURT_RANKS,
  SHINSEI_POLICIES,
  COLOR_MAP,
  INITIAL_PROVINCES,
} from "./data.js";

import {
  normalizeUnitType,
  getSavedMarchSetup,
  saveMarchSetup,
  getCastleKeepTier,
  isPlotUnlocked,
  ensureShinseiFields,
  createInitialState,
  calcTownGridOutput,
  cmdBuildOrUpgradePlot,
  cmdDemolishPlot,
  cmdUpgradeKeep,
  getOffStat,
  getOfficerRank,
  getPolicyLv,
  getTotalPolicyUpkeep,
  calcOdaPrestige,
  calcOdaMonthlyEstimates,
  getMaxMineLv,
  getMaxPortLv,
  getMaxKokudaka,
  getMaxTown,
  getMaxCulture,
  getTotalSoldiers,
  getBestPolOfficer,
  getAttackDirection,
  getCastleGradeInfo,
  getCurrentRankData,
  getUnitTacticalSkill,
  cmdAppointLord,
  cmdEnactPolicy,
  cmdRevokePolicy,
  cmdExecuteGushin,
  getRecruitUnitCosts,
  cmdRecruit,
  cmdTrain,
  cmdArms,
  cmdInvestLandTown,
  cmdInvestCulture,
  cmdFloodAndAlms,
  cmdRepairCastle,
  cmdBuildFort,
  cmdDigMine,
  cmdDevPort,
  cmdRecruitRonin,
  cmdTransferOfficer,
  cmdCourtDonation,
  cmdAlliance,
  cmdBreakAlliance,
  cmdThreat,
  cmdNinja,
  cmdMerchant,
  cmdTransport,
  prepareMarch,
  createKessenState,
  getTaishiTacticMeta,
  findKessenUnitAt,
  kessenSetPlayerTactic,
  kessenCycleUnitFormation,
  kessenStartAutoBattle,
  stepKessenTick,
  kessenRetreat,
  resolveKessenToEnd,
  applyBattleOutcomeToWorld,
  beginNextTurn,
  continueAiTurnLoop,
} from "./engine.js";

import {
  saveGameSlot,
  loadGameSlot,
  getAllSaveSlots,
  exportSaveJson,
} from "./storage.js";

// ------------------------------------------------------------
// 全23大名家 家紋（Kamon）SVGベクター描画
// ------------------------------------------------------------
function getClanKamonSvg(owner) {
  switch (owner) {
    case "織田":
      return `
        <g fill="#fff8e1" stroke="#0b2239" stroke-width="0.7">
          <circle cx="0" cy="-6.2" r="4.1"/><circle cx="5.9" cy="-1.9" r="4.1"/>
          <circle cx="3.6" cy="5.0" r="4.1"/><circle cx="-3.6" cy="5.0" r="4.1"/>
          <circle cx="-5.9" cy="-1.9" r="4.1"/>
          <circle cx="0" cy="0" r="3.4" fill="#ffd54f"/>
        </g>`;
    case "武田":
    case "若狭武田":
      return `
        <g fill="#fff8e1" stroke="#5d0c0c" stroke-width="0.6">
          <polygon points="0,-9 4.2,-4.6 0,-0.4 -4.2,-4.6"/>
          <polygon points="0,0.4 4.2,4.6 0,9 -4.2,4.6"/>
          <polygon points="-5.0,-4.3 -0.8,0 -5.0,4.3 -9.2,0"/>
          <polygon points="5.0,-4.3 9.2,0 5.0,4.3 0.8,0"/>
        </g>`;
    case "長尾":
      return `<text x="0" y="5" text-anchor="middle" font-size="14" font-weight="900" fill="#ffffff" font-family="serif">毘</text>`;
    case "北条":
      return `
        <g fill="#1e293b" stroke="#fff8e1" stroke-width="0.6">
          <polygon points="0,-9 4.6,-0.8 -4.6,-0.8"/>
          <polygon points="-4.8,0 -0.2,8 -9.4,8"/>
          <polygon points="4.8,0 9.4,8 0.2,8"/>
        </g>`;
    case "今川":
    case "神保":
      return `
        <g fill="#fff8e1">
          <rect x="-8.5" y="-5.2" width="17" height="3.2" rx="1"/>
          <rect x="-8.5" y="2.0" width="17" height="3.2" rx="1"/>
        </g>`;
    case "松平":
      return `
        <g fill="#fff8e1" stroke="#0f3d1e" stroke-width="0.6">
          <circle cx="0" cy="-5.2" r="4.2"/>
          <circle cx="-4.8" cy="3.4" r="4.2"/>
          <circle cx="4.8" cy="3.4" r="4.2"/>
          <circle cx="0" cy="0.5" r="2.1" fill="#1b5e20"/>
        </g>`;
    case "本願寺":
      return `
        <g fill="#fff8e1">
          <path d="M 0,-8 C 5,-8 8,-3 7,3 C 5,7 2,8 0,4 C -2,8 -5,7 -7,3 C -8,-3 -5,-8 0,-8 Z" fill="none" stroke="#fff8e1" stroke-width="2.1"/>
          <circle cx="0" cy="0" r="2.8" fill="#ffd54f"/>
        </g>`;
    case "斎藤":
      return `
        <g fill="#fff8e1">
          <polygon points="0,-9 2.4,-2.6 9,-2.6 3.6,1.4 5.6,8 0,4.2 -5.6,8 -3.6,1.4 -9,-2.6 -2.4,-2.6"/>
          <circle cx="0" cy="0" r="2.2" fill="#5d4037"/>
        </g>`;
    case "浅井":
      return `
        <g fill="none" stroke="#fff8e1" stroke-width="1.8">
          <polygon points="0,-8.5 3.6,-6.5 3.6,-2.5 0,-0.5 -3.6,-2.5 -3.6,-6.5"/>
          <polygon points="-4.2,-0.2 -0.6,1.8 -0.6,5.8 -4.2,7.8 -7.8,5.8 -7.8,1.8"/>
          <polygon points="4.2,-0.2 7.8,1.8 7.8,5.8 4.2,7.8 0.6,5.8 0.6,1.8"/>
        </g>`;
    case "朝倉":
    case "姉小路":
      return `
        <g fill="#fff8e1">
          <ellipse cx="0" cy="-5" rx="4.5" ry="3.2"/>
          <ellipse cx="-4.6" cy="3.5" rx="4.5" ry="3.2"/>
          <ellipse cx="4.6" cy="3.5" rx="4.5" ry="3.2"/>
        </g>`;
    case "足利":
    case "里見":
      return `
        <g fill="none" stroke="#fff8e1" stroke-width="2.2">
          <circle cx="0" cy="0" r="8.2"/>
          <line x1="-6.8" y1="-2.4" x2="6.8" y2="-2.4"/>
          <line x1="-6.8" y1="2.4" x2="6.8" y2="2.4"/>
        </g>`;
    case "北畠":
      return `
        <g fill="#fff8e1">
          <polygon points="0,-9 8.5,0 0,9 -8.5,0"/>
          <polygon points="0,-4.5 4.2,0 0,4.5 -4.2,0" fill="#bf360c"/>
        </g>`;
    case "畠山":
      return `
        <g fill="#fff8e1">
          <rect x="-7.5" y="-5" width="15" height="3.2"/>
          <rect x="-7.5" y="1.8" width="15" height="3.2"/>
        </g>`;
    case "百地":
      return `
        <g fill="#fff8e1">
          <polygon points="0,-9 2.4,-2.4 9,0 2.4,2.4 0,9 -2.4,2.4 -9,0 -2.4,-2.4"/>
          <circle cx="0" cy="0" r="2.2" fill="#3e2723"/>
        </g>`;
    case "商人":
      return `
        <g fill="#1e293b" stroke="#fff8e1" stroke-width="0.9">
          <path d="M -5,-7 L 5,-7 C 3,-2 3,2 5,7 L -5,7 C -3,2 -3,-2 -5,-7 Z"/>
        </g>`;
    case "長野":
    case "佐竹":
      return `
        <g fill="#1e293b" stroke="#fff8e1" stroke-width="0.8">
          <path d="M 0,7 L -8.5,-4 A 11,11 0 0,1 8.5,-4 Z"/>
        </g>`;
    case "雑賀":
      return `<text x="0" y="5" text-anchor="middle" font-size="13" font-weight="900" fill="#ffffff" font-family="serif">雑</text>`;
    case "筒井":
      return `
        <g fill="none" stroke="#fff8e1" stroke-width="2">
          <rect x="-6.5" y="-6.5" width="13" height="13" rx="2"/>
          <circle cx="0" cy="0" r="2.5" fill="#fff8e1"/>
        </g>`;
    default:
      return `<circle cx="0" cy="0" r="5" fill="#fff8e1"/>`;
  }
}

class NobunagaMobileApp {
  constructor() {
    this.state = this.loadInitialOrAutosave();
    this.activeTab = "map";
    this.offFilter = "oda";
    this.offSort = "統率";
    this.offQuery = "";
    this.gushinOpen = true;
    this.battle = null;
    this.kessenTimer = null;

    this.mapCam = {
      cx: 600,
      cy: 525,
      zoom: 1.05,
    };

    this.bindGlobalEvents();
    this.renderAll();
  }

  migrateSaveState(st) {
    if (!st || !st.provinces) return st;
    return ensureShinseiFields(st);
  }

  loadInitialOrAutosave() {
    const auto = loadGameSlot("auto");
    if (auto && auto.state && auto.state.provinces) {
      return this.migrateSaveState(auto.state);
    }
    const init = createInitialState();
    saveGameSlot("auto", init);
    return init;
  }

  bindGlobalEvents() {
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.activeTab = btn.dataset.tab;
        this.renderAll();
      });
    });

    document.getElementById("btn-hdr-next-turn").addEventListener("click", () => {
      if (this.battle) return;
      this.triggerNextTurn();
    });

    document.getElementById("btn-system-menu").addEventListener("click", () => {
      this.openSystemSheet();
    });

    document.getElementById("sheet-backdrop").addEventListener("click", () => {
      if (!this.sheetLocked) this.closeSheet();
    });

    document.getElementById("sheet-close-btn").addEventListener("click", () => {
      if (!this.sheetLocked) this.closeSheet();
    });
  }

  showToast(msg, isWarn = false) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.className = isWarn ? "toast show warn" : "toast show";
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      el.className = "toast";
    }, 3400);
  }

  showAlertModal(title, body, onOk = null) {
    this.openSheet(
      title,
      `
      <div class="alert-body">${this.escapeHtml(body).replace(/\n/g, "<br>")}</div>
      <button class="btn-primary full-w" id="modal-alert-ok">確認</button>
      `,
      true
    );
    document.getElementById("modal-alert-ok").addEventListener("click", () => {
      this.closeSheet(true);
      if (onOk) onOk();
    });
  }

  openSheet(title, htmlContent, locked = false) {
    this.sheetLocked = locked;
    document.getElementById("sheet-title").textContent = title;
    document.getElementById("sheet-body").innerHTML = htmlContent;
    document.getElementById("sheet-close-btn").style.display = locked ? "none" : "inline-flex";
    document.getElementById("sheet-backdrop").classList.add("open");
    document.getElementById("bottom-sheet").classList.add("open");
  }

  closeSheet(force = false) {
    if (this.sheetLocked && !force) return;
    this.sheetLocked = false;
    document.getElementById("sheet-backdrop").classList.remove("open");
    document.getElementById("bottom-sheet").classList.remove("open");
  }

  escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  getMapViewBox() {
    const z = Math.max(0.95, Math.min(3.2, this.mapCam.zoom));
    const vw = MAP_WIDTH / z;
    const vh = MAP_HEIGHT / z;
    let vx = this.mapCam.cx - vw / 2;
    let vy = this.mapCam.cy - vh / 2;
    vx = Math.max(-40, Math.min(MAP_WIDTH - vw + 40, vx));
    vy = Math.max(-40, Math.min(MAP_HEIGHT - vh + 40, vy));
    this.mapCam.cx = vx + vw / 2;
    this.mapCam.cy = vy + vh / 2;
    return { vx, vy, vw, vh };
  }

  focusCameraOnProvince(pid, targetZoom = null) {
    const p = this.state.provinces[pid];
    if (!p) return;
    this.mapCam.cx = p.center[0];
    this.mapCam.cy = p.center[1];
    if (targetZoom !== null) {
      this.mapCam.zoom = Math.max(0.95, Math.min(3.2, targetZoom));
    }
  }

  renderAll() {
    this.renderHeader();
    this.renderTabs();

    if (this.battle) {
      document.getElementById("strategy-view").style.display = "none";
      document.getElementById("bottom-tab-bar").style.display = "none";
      document.getElementById("battle-view").style.display = "flex";
      this.renderKessenView();
    } else {
      document.getElementById("battle-view").style.display = "none";
      document.getElementById("strategy-view").style.display = "flex";
      document.getElementById("bottom-tab-bar").style.display = "grid";
      this.renderActiveTabContent();
    }
  }

  renderHeader() {
    const s = this.state;
    const st = s.daimyoStats["織田"];
    const odaLands = Object.values(s.provinces).filter((p) => p.owner === "織田");
    const totalGold = odaLands.reduce((a, p) => a + p.gold, 0);
    const totalRice = odaLands.reduce((a, p) => a + p.rice, 0);
    const est = calcOdaMonthlyEstimates(s);
    const prestige = calcOdaPrestige(s);

    document.getElementById("hdr-date").textContent = `${s.year}年 ${s.month}月`;
    document.getElementById("hdr-treasury").textContent = `💰${totalGold.toLocaleString()}(${
      est.netGold >= 0 ? "+" : ""
    }${est.netGold}/月) 🌾${totalRice.toLocaleString()}`;
    document.getElementById("hdr-daimyo").textContent = `🌸${st.名前}`;
    document.getElementById("hdr-prestige").textContent = `👑威信 ${prestige}`;
    document.getElementById("hdr-ap").textContent = `🔨労力 ${s.ap}/${s.maxAp || s.ap}`;
    document.getElementById("btn-hdr-next-turn").disabled = Boolean(this.battle);
  }

  renderTabs() {
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === this.activeTab);
    });
  }

  renderActiveTabContent() {
    const container = document.getElementById("strategy-view");
    if (this.activeTab === "map") {
      this.renderMapTab(container);
    } else if (this.activeTab === "town") {
      this.renderTownTab(container);
    } else if (this.activeTab === "officers") {
      this.renderOfficersTab(container);
    } else if (this.activeTab === "factions") {
      this.renderFactionsTab(container);
    } else if (this.activeTab === "turn") {
      this.renderTurnTab(container);
    }
  }

  // ----------------------------------------------------------
  // タブ1: 全28か国 3D立体全国図 + 具申 + 城詳細
  // ----------------------------------------------------------
  renderMapTab(container) {
    const s = this.state;
    const p = s.provinces[s.selectedPid];
    const isOda = p.owner === "織田";
    const keepTier = getCastleKeepTier(p);
    const cInfo = getCastleGradeInfo(p.defense, p.fort);
    const lordName = p.lord || p.officers[0] || p.daimyo;
    const lordRank = getOfficerRank(s, lordName);
    const totalProvs = Object.keys(s.provinces).length;

    const gushinList = s.gushin || [];
    const tickers = (s.tickerEvents || []).slice(0, 2);

    container.innerHTML = `
      <div class="map-stage">
        <div class="gushin-dock">
          <button class="gushin-toggle-bar" id="btn-toggle-gushin">
            <span>📜 具申 (${gushinList.length})</span>
            <span>${this.gushinOpen ? "▾" : "▸"}</span>
          </button>
          ${
            this.gushinOpen
              ? `
            <div class="gushin-list">
              ${
                gushinList.length > 0
                  ? gushinList
                      .map(
                        (g) => `
                  <button class="gushin-item-btn" data-gid="${this.escapeHtml(g.id)}">
                    <span class="g-ico">${g.icon}</span>
                    <span class="g-txt"><b>${g.shortLabel}</b><small>${g.officer.slice(0, 4)}</small></span>
                  </button>
                `
                      )
                      .join("")
                  : `<div class="gushin-empty">今月の具申済</div>`
              }
            </div>
          `
              : ""
          }
        </div>

        <div class="map-float-right">
          <div class="seg-group glass-bar mini-seg">
            <button class="seg-btn ${s.mapViewMode === "military" ? "active" : ""}" data-mmode="military">兵</button>
            <button class="seg-btn ${s.mapViewMode === "economy" ? "active" : ""}" data-mmode="economy">経</button>
            <button class="seg-btn ${s.mapViewMode === "defense" ? "active" : ""}" data-mmode="defense">城</button>
          </div>
          <div class="zoom-stack">
            <button class="map-ctrl-btn" id="btn-zoom-in" title="拡大">＋</button>
            <button class="map-ctrl-btn" id="btn-zoom-out" title="縮小">－</button>
            <button class="map-ctrl-btn" id="btn-zoom-focus" title="選択城へ注目">🎯</button>
            <button class="map-ctrl-btn" id="btn-zoom-reset" title="全体表示">全</button>
          </div>
        </div>

        <div class="map-viewport" id="map-viewport">
          ${this.buildJapanSvgMap()}
        </div>

        <div class="ticker-dock">
          ${tickers
            .map(
              (tk) => `<div class="ticker-line"><span>${tk.icon}</span> ${this.escapeHtml(tk.text)}</div>`
            )
            .join("")}
        </div>
      </div>

      <div class="prov-detail-card">
        <div class="prov-header-row">
          <div class="prov-title-wrap">
            <span class="prov-badge" style="background:${COLOR_MAP[p.owner] || "#ccc"}">${p.owner}家</span>
            <strong class="prov-title">${p.castle || p.name}</strong>
            <span class="prov-subname">(${p.name})</span>
            <span class="keep-chip">${keepTier.name}</span>
          </div>
          <div class="prov-nav-btns">
            <button class="mini-nav-btn" id="btn-prev-prov">◀</button>
            <button class="mini-nav-btn" id="btn-next-prov">▶</button>
          </div>
        </div>

        <div class="chigyo-strip">
          <span>👤城主: <b>${lordName}</b><em class="rank-chip">${lordRank.name}</em></span>
          <span>掌握 <b>${p.control ?? 65}%</b></span>
          <span>全${totalProvs}か国</span>
        </div>

        <div class="stat-grid-3">
          <div class="stat-cell"><span>人口 / 治水</span><b>${p.pop.toLocaleString()}</b><small>治水${p.flood} / 民忠${p.loyalty}</small></div>
          <div class="stat-cell"><span>石高 / 商業</span><b>${p.kokudaka}/${p.town}</b><small>上限${getMaxKokudaka(p)}/${getMaxTown(p)}</small></div>
          <div class="stat-cell"><span>城壁 / 文化</span><b>${cInfo.tileLabel}${p.defense}</b><small>被害-${cInfo.cutPct}% / 文${p.culture}</small></div>
          <div class="stat-cell highlight-stock"><span>💰 国庫金</span><b>${p.gold.toLocaleString()}</b><small>金${p.mine} 港${p.port}</small></div>
          <div class="stat-cell highlight-stock"><span>🌾 兵糧</span><b>${p.rice.toLocaleString()}</b><small>${s.merchantPresent ? `相場${s.riceRate.toFixed(1)}` : "商人不在"}</small></div>
          <div class="stat-cell highlight-troop"><span>⚔ 兵力</span><b>${getTotalSoldiers(p).toLocaleString()}</b><small>練${p.tr} / 武${p.ar}</small></div>
        </div>

        <div class="troop-bar">
          <span>足軽:${p.ash} / 騎馬:${p.cav} / 鉄砲:${p.gun} / 鉄騎:${p.drg}</span>
          <span>家臣${p.officers.length}名${p.ronin.length ? `・浪${p.ronin.length}` : ""}</span>
        </div>

        <div class="cmd-grid">
          <button class="cmd-btn cmd-war" id="cmd-march" ${!isOda ? "disabled" : ""}>⚔ 出陣・大志決戦</button>
          <button class="cmd-btn cmd-chigyo" id="cmd-town" ${!isOda ? "disabled" : ""}>🏘 城下町箱庭</button>
          <button class="cmd-btn cmd-mil" id="cmd-mil" ${!isOda ? "disabled" : ""}>🛡 軍備・徴兵</button>
          <button class="cmd-btn cmd-pol" id="cmd-policy">📜 政策評定</button>
          <button class="cmd-btn cmd-dom" id="cmd-dom" ${!isOda ? "disabled" : ""}>🌾 開墾・商文</button>
          <button class="cmd-btn cmd-dom" id="cmd-flood" ${!isOda ? "disabled" : ""}>💧 治水・施し</button>
          <button class="cmd-btn cmd-bld" id="cmd-res" ${!isOda || (p.mine === 0 && p.port === 0) ? "disabled" : ""}>⛏ 金山・港湾</button>
          <button class="cmd-btn cmd-hr" id="cmd-hr" ${!isOda ? "disabled" : ""}>👤 登用・異動</button>
          <button class="cmd-btn cmd-dip" id="cmd-dip">👑 外交・朝廷</button>
          <button class="cmd-btn cmd-nin" id="cmd-nin" ${isOda ? "disabled" : ""}>🥷 諜報調略</button>
          <button class="cmd-btn cmd-mer" id="cmd-mer" ${!isOda || !s.merchantPresent ? "disabled" : ""}>⚖ 商人取引</button>
          <button class="cmd-btn cmd-trn" id="cmd-trn" ${!isOda ? "disabled" : ""}>📦 物資輸送</button>
        </div>
      </div>
    `;

    document.getElementById("btn-toggle-gushin").addEventListener("click", () => {
      this.gushinOpen = !this.gushinOpen;
      this.renderAll();
    });
    container.querySelectorAll("[data-gid]").forEach((btn) => {
      btn.addEventListener("click", () => this.openGushinDetailSheet(btn.dataset.gid));
    });

    container.querySelectorAll("[data-mmode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        s.mapViewMode = btn.dataset.mmode;
        this.renderAll();
      });
    });

    document.getElementById("btn-zoom-in").addEventListener("click", () => {
      this.mapCam.zoom = Math.min(3.2, this.mapCam.zoom * 1.32);
      this.applyCameraToSvg();
    });
    document.getElementById("btn-zoom-out").addEventListener("click", () => {
      this.mapCam.zoom = Math.max(0.95, this.mapCam.zoom / 1.32);
      this.applyCameraToSvg();
    });
    document.getElementById("btn-zoom-focus").addEventListener("click", () => {
      this.focusCameraOnProvince(s.selectedPid, Math.max(2.0, this.mapCam.zoom));
      this.applyCameraToSvg();
    });
    document.getElementById("btn-zoom-reset").addEventListener("click", () => {
      this.mapCam = { cx: 600, cy: 525, zoom: 1.05 };
      this.applyCameraToSvg();
    });

    this.bindMapPanZoom();

    document.getElementById("btn-prev-prov").addEventListener("click", () => {
      const maxId = Object.keys(s.provinces).length;
      s.selectedPid = s.selectedPid <= 1 ? maxId : s.selectedPid - 1;
      if (this.mapCam.zoom > 1.35) this.focusCameraOnProvince(s.selectedPid);
      this.renderAll();
    });
    document.getElementById("btn-next-prov").addEventListener("click", () => {
      const maxId = Object.keys(s.provinces).length;
      s.selectedPid = s.selectedPid >= maxId ? 1 : s.selectedPid + 1;
      if (this.mapCam.zoom > 1.35) this.focusCameraOnProvince(s.selectedPid);
      this.renderAll();
    });

    document.getElementById("cmd-march").addEventListener("click", () => this.openMarchSheet());
    document.getElementById("cmd-town").addEventListener("click", () => {
      this.activeTab = "town";
      this.renderAll();
    });
    document.getElementById("cmd-mil").addEventListener("click", () => this.openMilitarySheet());
    document.getElementById("cmd-policy").addEventListener("click", () => this.openPolicySheet());
    document.getElementById("cmd-dom").addEventListener("click", () => this.openCultivateSheet());
    document.getElementById("cmd-flood").addEventListener("click", () => this.openFloodSheet());
    document.getElementById("cmd-res").addEventListener("click", () => this.openResourceSheet());
    document.getElementById("cmd-hr").addEventListener("click", () => this.openHrSheet());
    document.getElementById("cmd-dip").addEventListener("click", () => this.openDiplomacySheet());
    document.getElementById("cmd-nin").addEventListener("click", () => this.openNinjaSheet());
    document.getElementById("cmd-mer").addEventListener("click", () => this.openMerchantSheet());
    document.getElementById("cmd-trn").addEventListener("click", () => this.openTransportSheet());
  }

  applyCameraToSvg() {
    const svg = document.getElementById("japan-svg-el");
    if (!svg) return;
    const { vx, vy, vw, vh } = this.getMapViewBox();
    svg.setAttribute("viewBox", `${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`);
  }

  bindMapPanZoom() {
    const vp = document.getElementById("map-viewport");
    const svg = document.getElementById("japan-svg-el");
    if (!vp || !svg) return;

    let dragging = false;
    let movedDist = 0;
    let lastX = 0, lastY = 0;
    let pinchStartDist = 0;
    let pinchStartZoom = 1.0;

    const getTapPid = (target) => {
      const node = target?.closest?.("[data-pid]");
      return node ? Number(node.dataset.pid) : null;
    };

    vp.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length === 1) {
          dragging = true;
          movedDist = 0;
          lastX = e.touches[0].clientX;
          lastY = e.touches[0].clientY;
        } else if (e.touches.length === 2) {
          dragging = false;
          const dx = e.touches[0].clientX - e.touches[1].clientX;
          const dy = e.touches[0].clientY - e.touches[1].clientY;
          pinchStartDist = Math.hypot(dx, dy);
          pinchStartZoom = this.mapCam.zoom;
        }
      },
      { passive: true }
    );

    vp.addEventListener(
      "touchmove",
      (e) => {
        if (e.touches.length === 1 && dragging) {
          e.preventDefault();
          const curX = e.touches[0].clientX;
          const curY = e.touches[0].clientY;
          const dx = curX - lastX;
          const dy = curY - lastY;
          movedDist += Math.hypot(dx, dy);
          const rect = svg.getBoundingClientRect();
          const { vw, vh } = this.getMapViewBox();
          this.mapCam.cx -= (dx / Math.max(1, rect.width)) * vw;
          this.mapCam.cy -= (dy / Math.max(1, rect.height)) * vh;
          lastX = curX;
          lastY = curY;
          this.applyCameraToSvg();
        } else if (e.touches.length === 2 && pinchStartDist > 0) {
          e.preventDefault();
          const dx = e.touches[0].clientX - e.touches[1].clientX;
          const dy = e.touches[0].clientY - e.touches[1].clientY;
          const dist = Math.hypot(dx, dy);
          this.mapCam.zoom = Math.max(0.95, Math.min(3.2, pinchStartZoom * (dist / pinchStartDist)));
          movedDist = 99;
          this.applyCameraToSvg();
        }
      },
      { passive: false }
    );

    vp.addEventListener("touchend", (e) => {
      if (dragging && movedDist < 10 && e.changedTouches.length === 1) {
        const pid = getTapPid(e.target);
        if (pid) {
          this.state.selectedPid = pid;
          this.renderAll();
        }
      }
      if (e.touches.length === 0) {
        dragging = false;
        pinchStartDist = 0;
      }
    });

    vp.addEventListener("mousedown", (e) => {
      dragging = true;
      movedDist = 0;
      lastX = e.clientX;
      lastY = e.clientY;
    });

    vp.addEventListener("mousemove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      movedDist += Math.hypot(dx, dy);
      const rect = svg.getBoundingClientRect();
      const { vw, vh } = this.getMapViewBox();
      this.mapCam.cx -= (dx / Math.max(1, rect.width)) * vw;
      this.mapCam.cy -= (dy / Math.max(1, rect.height)) * vh;
      lastX = e.clientX;
      lastY = e.clientY;
      this.applyCameraToSvg();
    });

    vp.addEventListener("mouseup", (e) => {
      if (dragging && movedDist < 8) {
        const pid = getTapPid(e.target);
        if (pid) {
          this.state.selectedPid = pid;
          this.renderAll();
        }
      }
      dragging = false;
    });

    vp.addEventListener("mouseleave", () => {
      dragging = false;
    });

    vp.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
        this.mapCam.zoom = Math.max(0.95, Math.min(3.2, this.mapCam.zoom * factor));
        this.applyCameraToSvg();
      },
      { passive: false }
    );
  }

  buildJapanSvgMap() {
    const s = this.state;
    const provs = s.provinces;
    const { vx, vy, vw, vh } = this.getMapViewBox();

    let svg = `<svg id="japan-svg-el" viewBox="${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(
      1
    )} ${vh.toFixed(1)}" class="japan-svg" xmlns="http://www.w3.org/2000/svg">`;

    svg += `
      <defs>
        <filter id="borderGlow" x="-15%" y="-15%" width="130%" height="130%">
          <feGaussianBlur stdDeviation="4.5" result="blur"/>
          <feMerge>
            <feMergeNode in="blur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
        <filter id="pinShadow" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#000000" flood-opacity="0.75"/>
        </filter>
        <radialGradient id="goldRim" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#fff9c4"/>
          <stop offset="55%" stop-color="#eab308"/>
          <stop offset="100%" stop-color="#854d0e"/>
        </radialGradient>
      </defs>
    `;

    svg += `<image href="./assets/japan_relief.jpg" x="0" y="0" width="${MAP_WIDTH}" height="${MAP_HEIGHT}" preserveAspectRatio="none"/>`;

    for (const [pidStr, p] of Object.entries(provs)) {
      const pid = Number(pidStr);
      const col = COLOR_MAP[p.owner] || "#90CAF9";
      const isSel = pid === s.selectedPid;
      const pts = p.poly.map((pt) => pt.join(",")).join(" ");
      svg += `<polygon points="${pts}" fill="${col}" fill-opacity="${
        isSel ? 0.28 : 0.14
      }" stroke="${isSel ? "#FFF59D" : col}" stroke-width="${
        isSel ? 5.2 : 3.0
      }" stroke-opacity="${isSel ? 0.98 : 0.86}" stroke-linejoin="round" filter="${
        isSel || p.owner === "織田" ? "url(#borderGlow)" : ""
      }" data-pid="${pid}" class="map-poly"/>`;
    }

    svg += `<g fill="none" stroke-linecap="round">`;
    for (const [pidStr, p] of Object.entries(provs)) {
      const pid = Number(pidStr);
      const [x1, y1] = p.center;
      for (const adjId of p.adj) {
        if (adjId > pid && provs[adjId]) {
          const [x2, y2] = provs[adjId].center;
          const mx = (x1 + x2) / 2 + (y1 - y2) * 0.08;
          const my = (y1 + y2) / 2 + (x2 - x1) * 0.08;
          const d = `M ${x1},${y1} Q ${mx.toFixed(1)},${my.toFixed(1)} ${x2},${y2}`;
          svg += `<path d="${d}" stroke="#1c140d" stroke-opacity="0.52" stroke-width="3.8"/>`;
          svg += `<path d="${d}" stroke="#ebd5a0" stroke-opacity="0.7" stroke-width="1.6" stroke-dasharray="6,4"/>`;
        }
      }
    }
    svg += `</g>`;

    for (const [pidStr, p] of Object.entries(provs)) {
      const pid = Number(pidStr);
      const [cx, cy] = p.center;
      const col = COLOR_MAP[p.owner] || "#90CAF9";
      const isSel = pid === s.selectedPid;

      let subTxt, subCol;
      if (s.mapViewMode === "military") {
        subTxt = `兵${getTotalSoldiers(p)}`;
        subCol = "#93c5fd";
      } else if (s.mapViewMode === "economy") {
        subTxt = `石${p.kokudaka}`;
        subCol = "#fde047";
      } else {
        subTxt = `城${p.defense}`;
        subCol = "#86efac";
      }

      svg += `<g data-pid="${pid}" class="map-node" transform="translate(${cx}, ${cy})">`;
      if (isSel) {
        svg += `<circle cx="0" cy="0" r="24" fill="none" stroke="#fde047" stroke-width="3.0" stroke-dasharray="6,4" opacity="0.95"/>`;
      }
      if (p.defense >= 260) {
        svg += `<path d="M -8,-17 L 8,-17 L 5,-23 L -5,-23 Z M -4,-23 L 4,-23 L 2.5,-28 L -2.5,-28 Z" fill="#fef08a" stroke="#1e1b18" stroke-width="1.1"/>`;
      }
      svg += `<g filter="url(#pinShadow)">`;
      svg += `<circle cx="0" cy="0" r="16.5" fill="url(#goldRim)"/>`;
      svg += `<circle cx="0" cy="0" r="13.8" fill="${col}" stroke="#1a1410" stroke-width="1.3"/>`;
      svg += getClanKamonSvg(p.owner);
      svg += `</g>`;

      if (s.alliances.includes(p.owner)) {
        svg += `<circle cx="13" cy="-12" r="6" fill="#059669" stroke="#ecfdf5" stroke-width="1.1"/>`;
        svg += `<text x="13" y="-9" text-anchor="middle" font-size="8" font-weight="900" fill="#ffffff">盟</text>`;
      }

      svg += `<rect x="-34" y="17" width="68" height="23" rx="4" fill="#10151c" fill-opacity="0.88" stroke="${
        isSel ? "#fde047" : "#64748b"
      }" stroke-width="${isSel ? 1.7 : 0.8}"/>`;
      svg += `<text x="0" y="27.5" text-anchor="middle" font-size="10.5" font-weight="800" fill="#ffffff">${p.name}</text>`;
      svg += `<text x="0" y="38" text-anchor="middle" font-size="9.2" font-weight="700" fill="${subCol}">${subTxt}</text>`;
      svg += `</g>`;
    }

    svg += `</svg>`;
    return svg;
  }

  // ----------------------------------------------------------
  // タブ2: 『天下創世』4x4 箱庭城下町建設＆天守増築ビュー
  // ----------------------------------------------------------
  renderTownTab(container) {
    const s = this.state;
    const p = s.provinces[s.selectedPid];
    const isOda = p.owner === "織田";
    const keepTier = getCastleKeepTier(p);
    const tOut = calcTownGridOutput(s, p);
    const maxId = Object.keys(s.provinces).length;

    let gridCellsHtml = "";
    for (let idx = 0; idx < 16; idx++) {
      const unlocked = isPlotUnlocked(p, idx);
      const cell = tOut.cellDetails[idx];

      if (!unlocked) {
        gridCellsHtml += `
          <div class="town-plot locked">
            <span class="tp-lock">🔒</span>
            <small>要天守増築</small>
          </div>
        `;
      } else if (!cell) {
        gridCellsHtml += `
          <button class="town-plot empty" data-plot-idx="${idx}" ${!isOda ? "disabled" : ""}>
            <span class="tp-plus">＋</span>
            <small>区画建設</small>
          </button>
        `;
      } else {
        gridCellsHtml += `
          <button class="town-plot built ${cell.adjMatches > 0 ? "synergy" : ""}" data-plot-idx="${idx}" ${
          !isOda ? "disabled" : ""
        }>
            <div class="tp-top">
              <span class="tp-ico">${cell.meta.icon}</span>
              <span class="tp-lv">Lv.${cell.lv}</span>
            </div>
            <div class="tp-name">${cell.meta.name}</div>
            ${
              cell.adjMatches > 0
                ? `<div class="tp-syn">✨連係+${cell.synPct}%</div>`
                : `<div class="tp-sub">単体稼働</div>`
            }
          </button>
        `;
      }
    }

    container.innerHTML = `
      <div class="town-view-wrap">
        <div class="prov-header-row">
          <div class="prov-title-wrap">
            <span class="prov-badge" style="background:${COLOR_MAP[p.owner] || "#ccc"}">${p.owner}家</span>
            <strong class="prov-title">${p.castle || p.name} 城下町</strong>
            <span class="keep-chip">${keepTier.name} (${keepTier.slots}/16区画)</span>
          </div>
          <div class="prov-nav-btns">
            <button class="mini-nav-btn" id="btn-town-prev">◀</button>
            <button class="mini-nav-btn" id="btn-town-next">▶</button>
          </div>
        </div>

        <div class="keep-upgrade-bar">
          <div>
            <b>城壁:${p.defense}/${p.max_def}</b> | 城主:<b>${p.lord || p.officers[0]}</b>
            <div class="small-note">保有金: <b>${p.gold.toLocaleString()}</b> | 労力: <b>${s.ap}/${s.maxAp || s.ap}</b></div>
          </div>
          <div class="inline-row">
            <button class="btn-sm btn-secondary" id="btn-town-lord" ${!isOda ? "disabled" : ""}>👤城主</button>
            <button class="btn-sm btn-primary" id="btn-town-keep-upg" ${
              !isOda || keepTier.tier >= 4 || p.gold < keepTier.upgCost || s.ap <= 0 ? "disabled" : ""
            }>${keepTier.tier >= 4 ? "巨城天守済" : `🏯天守増築(金${keepTier.upgCost})`}</button>
          </div>
        </div>

        <div class="town-prod-strip">
          <span>💰金+${tOut.goldIncome}/月</span>
          <span>🌾収穫+${tOut.riceHarvestBonus}</span>
          <span>🛡足軽+${tOut.autoAsh}/月</span>
          <span>🐎騎馬+${tOut.autoCav}/月</span>
          <span>🔫鉄砲+${tOut.autoGun}/月</span>
          <span>⚡鉄騎+${tOut.autoDrg}/月</span>
        </div>

        <div class="town-grid-4x4">
          ${gridCellsHtml}
        </div>

        <div class="sheet-note">
          <b>💡『天下創世』隣接ボーナス:</b> 水田・町並・鍛冶屋・牧場・兵舎・寺社・南蛮館を上下左右に並べて配置すると毎月の自動増員・金収・収穫が大きく伸びます！
        </div>
      </div>
    `;

    document.getElementById("btn-town-prev").addEventListener("click", () => {
      s.selectedPid = s.selectedPid <= 1 ? maxId : s.selectedPid - 1;
      this.renderAll();
    });
    document.getElementById("btn-town-next").addEventListener("click", () => {
      s.selectedPid = s.selectedPid >= maxId ? 1 : s.selectedPid + 1;
      this.renderAll();
    });

    document.getElementById("btn-town-lord").addEventListener("click", () => {
      this.openAppointLordSheet();
    });

    document.getElementById("btn-town-keep-upg").addEventListener("click", () => {
      const res = cmdUpgradeKeep(s, s.selectedPid);
      if (!res.ok) return this.showToast(res.msg, true);
      this.renderAll();
      this.showToast(res.msg);
    });

    container.querySelectorAll("[data-plot-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.openPlotBuildSheet(Number(btn.dataset.plotIdx));
      });
    });
  }

  openAppointLordSheet() {
    const s = this.state;
    const p = s.provinces[s.selectedPid];
    this.openSheet(
      `👤 ${p.castle || p.name} - 城主任命（労力0）`,
      `
      <div class="sheet-note">城主を任命すると、毎月末に政道・身分に応じた自主内政を自動実行します。</div>
      <div class="fac-list">
        ${p.officers
          .map((o) => {
            const st = getOffStat(s, o);
            const rk = getOfficerRank(s, o);
            const isCur = p.lord === o;
            return `
            <div class="slot-card">
              <div>
                <strong>${o}</strong> <span class="rank-chip">${rk.name}</span>
                <div class="small-note">政道:${st.政道} / 統率:${st.統率} / 武勇:${st.武勇} / 知略:${st.知略}</div>
              </div>
              <button class="btn-sm btn-save" data-set-lord="${this.escapeHtml(o)}" ${
              isCur ? "disabled" : ""
            }>${isCur ? "現城主" : "任命"}</button>
            </div>
          `;
          })
          .join("")}
      </div>
      `
    );

    document.querySelectorAll("[data-set-lord]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const res = cmdAppointLord(s, s.selectedPid, btn.dataset.setLord);
        if (!res.ok) return this.showToast(res.msg, true);
        this.closeSheet(true);
        this.renderAll();
        this.showToast(res.msg);
      });
    });
  }

  openPlotBuildSheet(slotIdx) {
    const s = this.state;
    const p = s.provinces[s.selectedPid];
    const existing = p.townGrid[slotIdx];

    if (existing) {
      const bDef = CASTLE_TOWN_BUILDINGS.find((b) => b.id === existing.type);
      const maxed = existing.lv >= bDef.maxLv;
      const upgCost = Math.floor(bDef.costGold * (1 + existing.lv * 0.5));
      this.openSheet(
        `${bDef.icon} 区画#${slotIdx + 1}：${bDef.name} Lv.${existing.lv}`,
        `
        <div class="sheet-note">
          <b>施設効果:</b> ${bDef.desc}<br>
          <b>隣接ボーナス:</b> ${bDef.adjLabel}
        </div>
        <button class="btn-primary full-w" id="btn-upg-plot" ${
          maxed || p.gold < upgCost || s.ap <= 0 ? "disabled" : ""
        }>${maxed ? "最大Lv.3到達" : `⬆ Lv.${existing.lv + 1}へ増築 (金${upgCost}・労力1)`}</button>
        <button class="btn-danger full-w mt-6" id="btn-del-plot">🗑 更地に戻す（労力消費なし）</button>
        `
      );

      document.getElementById("btn-upg-plot").addEventListener("click", () => {
        const res = cmdBuildOrUpgradePlot(s, s.selectedPid, slotIdx, existing.type);
        if (!res.ok) return this.showToast(res.msg, true);
        this.closeSheet(true);
        this.renderAll();
        this.showToast(res.msg);
      });
      document.getElementById("btn-del-plot").addEventListener("click", () => {
        const res = cmdDemolishPlot(s, s.selectedPid, slotIdx);
        if (!res.ok) return this.showToast(res.msg, true);
        this.closeSheet(true);
        this.renderAll();
        this.showToast(res.msg);
      });
      return;
    }

    const r = Math.floor(slotIdx / 4);
    const c = slotIdx % 4;
    const neighbors = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ]
      .map(([dr, dc]) => {
        const nr = r + dr,
          nc = c + dc;
        if (nr < 0 || nr >= 4 || nc < 0 || nc >= 4) return null;
        return p.townGrid[nr * 4 + nc];
      })
      .filter(Boolean);

    this.openSheet(
      `🏘 区画#${slotIdx + 1} に城下施設を建設（保有金:${p.gold.toLocaleString()} / 労力:${s.ap}）`,
      `
      <div class="fac-list">
        ${CASTLE_TOWN_BUILDINGS.map((b) => {
          const synCount = neighbors.filter((nb) => b.adjTarget.includes(nb.type)).length;
          return `
            <div class="slot-card">
              <div>
                <strong>${b.icon} ${b.name}</strong>
                ${synCount > 0 ? `<span class="badge badge-ally">✨隣接ボーナス×${synCount}!</span>` : ""}
                <div class="small-note">${b.desc}</div>
              </div>
              <button class="btn-sm btn-save" data-new-btype="${b.id}" ${
            p.gold < b.costGold || s.ap <= 0 ? "disabled" : ""
          }>金${b.costGold}</button>
            </div>
          `;
        }).join("")}
      </div>
      `
    );

    document.querySelectorAll("[data-new-btype]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const res = cmdBuildOrUpgradePlot(s, s.selectedPid, slotIdx, btn.dataset.newBtype);
        if (!res.ok) return this.showToast(res.msg, true);
        this.closeSheet(true);
        this.renderAll();
        this.showToast(res.msg);
      });
    });
  }

  // ----------------------------------------------------------
  // 出陣・5部隊編成シート
  // ※「軍団の兵種は前に設定したのを残してそのとおりに。兵種がない場合には足軽で良い。」
  // ----------------------------------------------------------
  openMarchSheet() {
    if (!this.checkApOrWarn()) return;
    const s = this.state;
    const src = s.provinces[s.selectedPid];
    if (getTotalSoldiers(src) <= 20) {
      this.showToast("守備兵が不足しています。", true);
      return;
    }
    if (src.officers.length <= 1) {
      this.showToast("留守居役を含め2名以上の武将が必要です。", true);
      return;
    }

    const targets = src.adj.filter((id) => !s.alliances.includes(s.provinces[id].owner));
    if (targets.length === 0) {
      this.showToast("出陣可能な隣接国がありません（同盟国除く）。", true);
      return;
    }

    // 前回設定された兵種を取得（未設定なら必ず「足軽」）
    const savedSetup = getSavedMarchSetup(s, s.selectedPid);
    const chosenTypes = [0, 1, 2, 3, 4].map((i) => normalizeUnitType(savedSetup[i]?.type));

    // 各兵種の保有兵数を、同じ兵種が選ばれた部隊数で自動配分
    const poolMap = { 足軽: src.ash, 騎馬: src.cav, 鉄砲: src.gun, 鉄騎: src.drg };
    const typeCountsInSetup = { 足軽: 0, 騎馬: 0, 鉄砲: 0, 鉄騎: 0 };
    for (const t of chosenTypes) typeCountsInSetup[t] += 1;

    const assignedSoFar = { 足軽: 0, 騎馬: 0, 鉄砲: 0, 鉄騎: 0 };
    const defaultCounts = chosenTypes.map((t) => {
      const slotsForType = typeCountsInSetup[t];
      const totalAvail = Math.max(0, poolMap[t] - (t === "足軽" ? 50 : 0));
      const share = slotsForType > 0 ? Math.floor(totalAvail / slotsForType) : 0;
      assignedSoFar[t] += share;
      return share;
    });

    this.openSheet(
      `⚔ ${src.castle || src.name} - 軍団編成（前回兵種を継承・未設定は足軽）`,
      `
      <div id="march-res-preview"></div>
      <div class="form-block">
        <label>進軍先（隣接国）※出陣後『大志』決戦（軍議・作戦選択）へ移行</label>
        <select id="march-dst" class="form-select full-w">
          ${targets
            .map((id) => {
              const dp = s.provinces[id];
              const dir = getAttackDirection(src, dp);
              return `<option value="${id}">${dp.castle || dp.name} (${dp.name}・${dp.owner}家 / 兵${getTotalSoldiers(dp)} / ${dir.name})</option>`;
            })
            .join("")}
        </select>
      </div>
      ${[0, 1, 2, 3, 4]
        .map((i) => {
          const savedLead = savedSetup[i]?.leader;
          const defaultLead =
            savedLead && src.officers.includes(savedLead)
              ? savedLead
              : src.officers[i % src.officers.length];
          return `
        <div class="unit-cfg-row">
          <span class="u-idx">${i === 0 ? "★本陣" : `第${i + 1}隊`}</span>
          <select id="m-lead-${i}" class="form-select sm-sel">
            ${src.officers
              .map(
                (o) =>
                  `<option value="${this.escapeHtml(o)}" ${o === defaultLead ? "selected" : ""}>${o}</option>`
              )
              .join("")}
          </select>
          <select id="m-type-${i}" class="form-select xs-sel">
            ${UNIT_TYPE_LIST.map(
              (t) => `<option value="${t}" ${t === chosenTypes[i] ? "selected" : ""}>${t}</option>`
            ).join("")}
          </select>
          <input type="number" id="m-cnt-${i}" class="form-input xs-inp" min="0" value="${Math.max(
            0,
            defaultCounts[i]
          )}"/>
        </div>
      `;
        })
        .join("")}
      <div class="inline-row mt-6">
        <div class="half-col">
          <label>💰 携帯金 (保有:${src.gold.toLocaleString()})</label>
          <input type="number" id="march-gold" class="form-input full-w" min="0" max="${src.gold}" value="${Math.floor(
      src.gold / 2
    )}"/>
        </div>
        <div class="half-col">
          <label>🌾 携帯米 (出撃兵以上 / 保有:${src.rice.toLocaleString()})</label>
          <input type="number" id="march-rice" class="form-input full-w" min="0" max="${src.rice}" value="${Math.floor(
      src.rice / 2
    )}"/>
        </div>
      </div>
      <button class="btn-danger full-w mt-8" id="btn-confirm-march">⚔ 出陣！</button>
      `
    );

    const preview = document.getElementById("march-res-preview");
    const btnMarch = document.getElementById("btn-confirm-march");
    const inpGold = document.getElementById("march-gold");
    const inpRice = document.getElementById("march-rice");

    const persistCurrentDraftSetup = () => {
      const cfgs = [0, 1, 2, 3, 4].map((i) => ({
        leader: document.getElementById(`m-lead-${i}`).value,
        type: normalizeUnitType(document.getElementById(`m-type-${i}`).value),
      }));
      saveMarchSetup(s, s.selectedPid, cfgs);
    };

    const updateMarchPreview = () => {
      persistCurrentDraftSetup();
      let reqAsh = 0, reqCav = 0, reqGun = 0, reqDrg = 0;
      for (let i = 0; i < 5; i++) {
        const t = normalizeUnitType(document.getElementById(`m-type-${i}`).value);
        const c = Math.max(0, Number(document.getElementById(`m-cnt-${i}`).value) || 0);
        if (t === "足軽") reqAsh += c;
        else if (t === "騎馬") reqCav += c;
        else if (t === "鉄砲") reqGun += c;
        else if (t === "鉄騎") reqDrg += c;
      }
      const totOut = reqAsh + reqCav + reqGun + reqDrg;
      const totSrc = getTotalSoldiers(src);
      const staySoldiers = totSrc - totOut;
      const cg = Math.max(0, Number(inpGold.value) || 0);
      const cr = Math.max(0, Number(inpRice.value) || 0);
      const overTroop =
        reqAsh > src.ash || reqCav > src.cav || reqGun > src.gun || reqDrg > src.drg || staySoldiers < 1;
      const lackRice = cr < totOut || cr > src.rice;

      preview.innerHTML = this.buildResourceHeroHtml(
        `出撃兵数・携帯物資サマリー（留守居残存: ${staySoldiers}名）`,
        this.buildResCell("⚔ 総出撃兵数", `${totSrc}名`, `${totOut}名出陣`, `足${reqAsh}/${src.ash} 騎${reqCav}/${src.cav} 鉄${reqGun}/${src.gun} 騎鉄${reqDrg}/${src.drg}`, overTroop) +
          this.buildResCell("🌾 携帯兵糧", src.rice.toLocaleString(), (src.rice - cr).toLocaleString(), lackRice ? `要${totOut}石以上！` : `携帯 ${cr.toLocaleString()}石`, lackRice) +
          this.buildResCell("💰 携帯金", src.gold.toLocaleString(), (src.gold - cg).toLocaleString(), `携帯 ${cg.toLocaleString()}金`, cg > src.gold) +
          this.buildResCell("🔨 消費労力", `${s.ap}`, `${s.ap - 1}`, "-1労力")
      );
      btnMarch.textContent = `⚔ 兵${totOut}名・米${cr.toLocaleString()}・金${cg.toLocaleString()}で出陣！(1労力)`;
    };

    for (let i = 0; i < 5; i++) {
      document.getElementById(`m-lead-${i}`).addEventListener("change", updateMarchPreview);
      document.getElementById(`m-type-${i}`).addEventListener("change", updateMarchPreview);
      document.getElementById(`m-cnt-${i}`).addEventListener("input", updateMarchPreview);
    }
    inpGold.addEventListener("input", updateMarchPreview);
    inpRice.addEventListener("input", updateMarchPreview);
    updateMarchPreview();

    btnMarch.addEventListener("click", () => {
      const dstPid = Number(document.getElementById("march-dst").value);
      const cg = Number(inpGold.value);
      const cr = Number(inpRice.value);
      const configs = [0, 1, 2, 3, 4].map((i) => {
        const utype = normalizeUnitType(document.getElementById(`m-type-${i}`).value);
        return {
          name: `第${i + 1}部隊(${utype})`,
          leader: document.getElementById(`m-lead-${i}`).value,
          type: utype,
          count: Number(document.getElementById(`m-cnt-${i}`).value),
          is_general: i === 0,
        };
      });

      const res = prepareMarch(s, s.selectedPid, dstPid, configs, cg, cr);
      if (!res.ok) return this.showToast(res.msg, true);

      this.closeSheet(true);
      if (res.mode === "reinforce") {
        this.renderAll();
        this.showAlertModal("配備完了", res.msg);
      } else {
        this.battle = createKessenState(s, {
          srcPid: res.srcPid,
          dstPid: res.targetPid,
          playerConfigs: res.unitConfigs,
          carGold: res.cg,
          carRice: res.cr,
          isPlayerDefender: false,
          marchingLeaders: res.marchingLeaders,
        });
        this.renderAll();
      }
    });
  }

  // ----------------------------------------------------------
  // 防衛迎撃・5部隊編成シート（前回兵種継承・未設定は足軽）
  // ----------------------------------------------------------
  openDefenseFormationSheet(ev) {
    const s = this.state;
    const base = s.provinces[ev.basePid];
    const target = s.provinces[ev.targetPid];
    const dir = getAttackDirection(base, target);
    const totEnemy = Object.values(ev.aiTroops).reduce((a, b) => a + b, 0);
    const cInfo = getCastleGradeInfo(target.defense, target.fort);

    const savedSetup = getSavedMarchSetup(s, ev.targetPid);
    const chosenTypes = [0, 1, 2, 3, 4].map((i) => normalizeUnitType(savedSetup[i]?.type));

    const poolMap = { 足軽: target.ash, 騎馬: target.cav, 鉄砲: target.gun, 鉄騎: target.drg };
    const typeCounts = { 足軽: 0, 騎馬: 0, 鉄砲: 0, 鉄騎: 0 };
    for (const t of chosenTypes) typeCounts[t] += 1;
    const defaultCounts = chosenTypes.map((t) => {
      const cnt = typeCounts[t] > 0 ? Math.floor(poolMap[t] / typeCounts[t]) : 0;
      return cnt;
    });

    const choices = target.officers.length > 0 ? target.officers : ["織田守備隊長"];

    this.openSheet(
      `🚨 【防衛決戦】${target.castle || target.name}防衛 (${dir.name})`,
      `
      <div class="alert-banner">
        ${base.name}より ${base.owner}軍（${base.daimyo}）が侵攻！<br>
        敵軍勢: 計${totEnemy}名 (足${ev.aiTroops.ash}/騎${ev.aiTroops.cav}/鉄${ev.aiTroops.gun}/鉄騎${ev.aiTroops.drg})<br>
        🏯 ${cInfo.gradeName} (城壁${target.defense}/砦${target.fort}基 → 被害-${cInfo.cutPct}%軽減)
      </div>
      <div id="def-res-preview"></div>
      ${[0, 1, 2, 3, 4]
        .map(
          (i) => `
        <div class="unit-cfg-row">
          <span class="u-idx">${i === 0 ? "★本陣" : `第${i + 1}隊`}</span>
          <select id="d-lead-${i}" class="form-select sm-sel">
            ${choices
              .map(
                (o, idx) =>
                  `<option value="${this.escapeHtml(o)}" ${
                    idx === i % choices.length ? "selected" : ""
                  }>${o}</option>`
              )
              .join("")}
          </select>
          <select id="d-type-${i}" class="form-select xs-sel">
            ${UNIT_TYPE_LIST.map(
              (t) => `<option value="${t}" ${t === chosenTypes[i] ? "selected" : ""}>${t}</option>`
            ).join("")}
          </select>
          <input type="number" id="d-cnt-${i}" class="form-input xs-inp" min="0" value="${Math.max(
            0,
            defaultCounts[i]
          )}"/>
        </div>
      `
        )
        .join("")}
      <button class="btn-primary full-w mt-8" id="btn-confirm-def">🚩 決戦軍議へ進む！</button>
      `,
      true
    );

    const defPreview = document.getElementById("def-res-preview");
    const updateDefPreview = () => {
      let reqAsh = 0, reqCav = 0, reqGun = 0, reqDrg = 0;
      for (let i = 0; i < 5; i++) {
        const t = normalizeUnitType(document.getElementById(`d-type-${i}`).value);
        const c = Math.max(0, Number(document.getElementById(`d-cnt-${i}`).value) || 0);
        if (t === "足軽") reqAsh += c;
        else if (t === "騎馬") reqCav += c;
        else if (t === "鉄砲") reqGun += c;
        else if (t === "鉄騎") reqDrg += c;
      }
      const over = reqAsh > target.ash || reqCav > target.cav || reqGun > target.gun || reqDrg > target.drg;
      defPreview.innerHTML = this.buildResourceHeroHtml(
        "迎撃に投入する守備兵力（労力消費なし）",
        this.buildResCell(
          "🛡 出陣合計",
          `${getTotalSoldiers(target)}名`,
          `${reqAsh + reqCav + reqGun + reqDrg}名`,
          `足${reqAsh}/${target.ash} 騎${reqCav}/${target.cav} 鉄${reqGun}/${target.gun} 騎鉄${reqDrg}/${target.drg}`,
          over
        )
      );
    };
    for (let i = 0; i < 5; i++) {
      document.getElementById(`d-type-${i}`).addEventListener("change", updateDefPreview);
      document.getElementById(`d-cnt-${i}`).addEventListener("input", updateDefPreview);
    }
    updateDefPreview();

    document.getElementById("btn-confirm-def").addEventListener("click", () => {
      let reqAsh = 0, reqCav = 0, reqGun = 0, reqDrg = 0;
      const configs = [0, 1, 2, 3, 4].map((i) => {
        const utype = normalizeUnitType(document.getElementById(`d-type-${i}`).value);
        const cnt = Number(document.getElementById(`d-cnt-${i}`).value);
        if (utype === "足軽") reqAsh += cnt;
        else if (utype === "騎馬") reqCav += cnt;
        else if (utype === "鉄砲") reqGun += cnt;
        else if (utype === "鉄騎") reqDrg += cnt;
        return {
          name: `第${i + 1}部隊(${utype})`,
          leader: document.getElementById(`d-lead-${i}`).value,
          type: utype,
          formation: i === 0 ? "方円" : "鶴翼",
          count: cnt,
          is_general: i === 0,
        };
      });

      if (
        configs[0].count <= 0 ||
        reqAsh > target.ash ||
        reqCav > target.cav ||
        reqGun > target.gun ||
        reqDrg > target.drg
      ) {
        this.showToast("第1部隊（本陣）の配置必須および保有兵数上限を確認してください。", true);
        return;
      }

      saveMarchSetup(s, ev.targetPid, configs);
      this.closeSheet(true);
      this.battle = createKessenState(s, {
        srcPid: ev.basePid,
        dstPid: ev.targetPid,
        playerConfigs: configs,
        isPlayerDefender: true,
        aiAtkTroops: ev.aiTroops,
        defenseContext: {
          ...ev,
          resAsh: target.ash - reqAsh,
          resCav: target.cav - reqCav,
          resGun: target.gun - reqGun,
          resDrg: target.drg - reqDrg,
        },
      });
      this.renderAll();
    });
  }

  // ------------------------------------------------------------
  // 『信長の野望・大志』流 決戦（Kessen）画面＆自動進行ループ
  // ------------------------------------------------------------
  syncKessenLoop() {
    clearInterval(this.kessenTimer);
    this.kessenTimer = null;
    const b = this.battle;
    if (!b || b.battleEnded || b.councilPhase || b.paused) return;

    const ms = b.speed === 2 ? 420 : 820;
    this.kessenTimer = setInterval(() => {
      if (!this.battle || this.battle.battleEnded || this.battle.paused || this.battle.councilPhase) {
        clearInterval(this.kessenTimer);
        this.kessenTimer = null;
        return;
      }
      stepKessenTick(this.state, this.battle);
      this.renderAll();
      if (this.battle && this.battle.battleEnded) {
        clearInterval(this.kessenTimer);
        this.kessenTimer = null;
      }
    }, ms);
  }

  renderKessenView() {
    const b = this.battle;
    const s = this.state;
    const dst = s.provinces[b.dstPid];
    const cInfo = getCastleGradeInfo(dst.defense, dst.fort);

    const pTot = b.playerUnits.filter((u) => u.alive).reduce((a, u) => a + u.count, 0);
    const eTot = b.enemyUnits.filter((u) => u.alive).reduce((a, u) => a + u.count, 0);
    const pTac = getTaishiTacticMeta(b.playerTactic);
    const eTac = getTaishiTacticMeta(b.enemyTactic);
    const gaugePct = Math.max(4, Math.min(96, Math.round(b.warGauge)));

    const terrainMeta = {
      0: { label: "平地", cls: "t-plain" },
      1: { label: "森林", cls: "t-forest" },
      2: { label: "水域", cls: "t-water" },
      3: { label: cInfo.tileLabel, cls: "t-castle" },
      4: { label: "山岳", cls: "t-mountain" },
      5: { label: "大橋", cls: "t-bridge" },
      6: { label: "出丸砦", cls: "t-fort" },
    };

    let gridHtml = "";
    for (let y = 0; y < BATTLE_SIZE; y++) {
      for (let x = 0; x < BATTLE_SIZE; x++) {
        const tCode = b.terrain[y][x];
        const tInfo = terrainMeta[tCode];
        const u = findKessenUnitAt(b, y, x);
        const kp = (b.keyPoints || []).find((k) => k.y === y && k.x === x);

        let kpCls = "";
        if (kp) {
          kpCls = kp.owner === "織田" ? "kp-oda" : kp.owner ? "kp-enemy" : "kp-neutral";
        }

        let cellInner = `<span class="t-lbl">${kp ? "🚩要所" : tInfo.label}</span>`;
        let unitCls = "";
        if (u) {
          unitCls = u.owner === "織田" ? "u-oda" : "u-enemy";
          const gen = u.is_general ? "★" : "";
          const fMark = u.confused ? "乱" : u.formation[0];
          const gPct = Math.min(100, Math.floor(u.gauge || 0));
          cellInner = `
            <div class="u-name">${gen}${u.leader.slice(0, 3)}[${fMark}]</div>
            <div class="u-cnt">${u.type[0]}:${u.count}</div>
            <div class="u-gauge-bg"><div class="u-gauge-fill ${gPct >= 100 ? "ready" : ""}" style="width:${gPct}%"></div></div>
          `;
        }

        gridHtml += `
          <div class="b-cell ${tInfo.cls} ${kpCls} ${unitCls}">
            ${cellInner}
          </div>
        `;
      }
    }

    const cellCenter = (cy, cx) => [(cx + 0.5) * 100, (cy + 0.5) * 100];
    let overlaySvg = `<svg class="battle-fx-svg" viewBox="0 0 800 800" xmlns="http://www.w3.org/2000/svg">`;
    for (const fx of b.fxList || []) {
      if (fx.type === "beam") {
        const [x1, y1] = cellCenter(fx.y, fx.x);
        const [x2, y2] = cellCenter(fx.y2, fx.x2);
        overlaySvg += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${fx.color}" stroke-width="6" stroke-opacity="0.85" stroke-linecap="round"/>`;
      } else if (fx.type === "dmg" || fx.type === "skill") {
        const [cx, cy] = cellCenter(fx.y, fx.x);
        overlaySvg += `<rect x="${cx - 46}" y="${cy - 34}" width="92" height="24" rx="6" fill="#090d16" fill-opacity="0.88" stroke="${fx.color}" stroke-width="1.5"/>`;
        overlaySvg += `<text x="${cx}" y="${cy - 17}" text-anchor="middle" font-size="16" font-weight="900" fill="${fx.color}">${this.escapeHtml(fx.text)}</text>`;
      }
    }
    overlaySvg += `</svg>`;

    const container = document.getElementById("battle-view");
    container.innerHTML = `
      <div class="battle-top-bar">
        <div>
          <strong>${b.isPlayerDefender ? "【防衛決戦】" : "【侵攻決戦】"}${dst.castle || dst.name}</strong>
          <small>[${b.atkDirName}]</small>
        </div>
        <div>第${b.tickNum}/${MAX_KESSEN_TICKS}刻 | <b>${b.weather}</b></div>
      </div>

      <!-- 『大志』戦況ゲージ -->
      <div class="adv-gauge-wrap">
        <span class="adv-lbl-oda">織田 ${pTot}</span>
        <div class="adv-bar-track">
          <div class="adv-bar-oda" style="width:${gaugePct}%"></div>
          <div class="adv-bar-ene" style="width:${100 - gaugePct}%"></div>
          <span class="adv-center-txt">戦況 ${gaugePct}%（${pTac.icon}${pTac.name}）</span>
        </div>
        <span class="adv-lbl-ene">敵 ${eTot}</span>
      </div>

      <div class="battle-grid-wrap">
        <div class="battle-board-box">
          <div class="battle-grid">${gridHtml}</div>
          ${overlaySvg}
          ${
            b.cutin
              ? `
            <div class="skill-cutin-banner">
              <div class="sc-title">${this.escapeHtml(b.cutin.title)}</div>
              <div class="sc-sub">${this.escapeHtml(b.cutin.subtitle)}</div>
            </div>
          `
              : ""
          }
        </div>
      </div>

      <div class="battle-log-strip">${this.escapeHtml(b.kessenLogs[0] || "")}</div>

      ${
        b.battleEnded
          ? `
        <div class="battle-end-box">
          <div class="battle-end-msg">${this.escapeHtml(b.endReason)}</div>
          <button class="btn-primary full-w" id="btn-kessen-conclude">⚔ 戦後論功行賞へ進む</button>
        </div>
      `
          : b.councilPhase
          ? `
        <!-- 『大志』軍議フェイズ（作戦選択＋陣形確認＋自動決戦開始） -->
        <div class="kessen-council-box">
          <div class="kc-head">
            <b>📜 大志軍議：作戦を選択（押せば自動進行で決着）</b>
          </div>
          <div class="tactic-grid">
            ${TAISHI_TACTICS.map(
              (tc) => `
              <button class="tactic-btn ${b.playerTactic === tc.id ? "active" : ""}" data-tactic="${tc.id}">
                <span>${tc.icon} ${tc.name}</span>
              </button>
            `
            ).join("")}
          </div>
          <div class="small-note">${pTac.desc}</div>
          <div class="deploy-unit-strip">
            ${b.playerUnits
              .map((u) =>
                u.alive
                  ? `<button class="dep-u-btn" data-form-uid="${u.id}">${u.leader.slice(0, 3)}(${u.type[0]}/${u.formation[0]})</button>`
                  : `<button class="dep-u-btn" disabled>壊滅</button>`
              )
              .join("")}
          </div>
          <div class="inline-row">
            <button class="btn-primary half-col" id="btn-kessen-start">⚔ 決戦開始（自動進行）</button>
            <button class="btn-secondary" id="btn-kessen-instant">⏭ 即決着</button>
          </div>
        </div>
      `
          : `
        <!-- 自動進行観戦コントロール -->
        <div class="battle-deck">
          <div class="small-note">自軍作戦: <b>${pTac.icon}${pTac.name}</b> vs 敵軍作戦: <b>${eTac.icon}${eTac.name}</b>（各部隊は自動行動中）</div>
          <div class="b-cmd-grid">
            <button class="b-cmd ${!b.paused ? "btn-running" : "btn-paused"}" id="btn-k-pause">
              ${b.paused ? "▶ 観戦再開" : "⏸ 軍議・一時停止"}
            </button>
            <button class="b-cmd" id="btn-k-speed">速度: ${b.speed}x</button>
            <button class="b-cmd b-skill skill-ready" id="btn-k-skip">⏭ 結果まで自動決着</button>
          </div>
          <button class="b-cmd b-retreat full-w" id="btn-k-retreat">全軍退却</button>
        </div>
      `
      }
    `;

    if (b.battleEnded) {
      document.getElementById("btn-kessen-conclude").addEventListener("click", () => {
        this.concludeKessen();
      });
      return;
    }

    if (b.councilPhase) {
      container.querySelectorAll("[data-tactic]").forEach((btn) => {
        btn.addEventListener("click", () => {
          kessenSetPlayerTactic(s, b, btn.dataset.tactic);
          this.renderAll();
        });
      });
      container.querySelectorAll("[data-form-uid]").forEach((btn) => {
        btn.addEventListener("click", () => {
          kessenCycleUnitFormation(b, Number(btn.dataset.formUid));
          this.renderAll();
        });
      });
      document.getElementById("btn-kessen-start").addEventListener("click", () => {
        kessenStartAutoBattle(b);
        this.renderAll();
        this.syncKessenLoop();
      });
      document.getElementById("btn-kessen-instant").addEventListener("click", () => {
        resolveKessenToEnd(s, b);
        this.renderAll();
      });
    } else {
      document.getElementById("btn-k-pause").addEventListener("click", () => {
        if (!b.paused) {
          b.paused = true;
          b.councilPhase = true;
          this.syncKessenLoop();
          this.renderAll();
        } else {
          b.paused = false;
          this.renderAll();
          this.syncKessenLoop();
        }
      });
      document.getElementById("btn-k-speed").addEventListener("click", () => {
        b.speed = b.speed === 1 ? 2 : 1;
        this.renderAll();
        this.syncKessenLoop();
      });
      document.getElementById("btn-k-skip").addEventListener("click", () => {
        resolveKessenToEnd(s, b);
        this.syncKessenLoop();
        this.renderAll();
      });
      document.getElementById("btn-k-retreat").addEventListener("click", () => {
        kessenRetreat(b);
        this.syncKessenLoop();
        this.renderAll();
      });
    }
  }

  concludeKessen() {
    clearInterval(this.kessenTimer);
    this.kessenTimer = null;
    const finishedBattle = this.battle;
    this.battle = null;
    const outcome = applyBattleOutcomeToWorld(this.state, finishedBattle);
    this.renderAll();

    if (finishedBattle.isPlayerDefender) {
      const ctx = finishedBattle.defenseContext;
      if (outcome.report) ctx.aiReports.push(outcome.report);
      const nextStep = continueAiTurnLoop(
        this.state,
        ctx.remainingFactions,
        ctx.aiReports,
        ctx.monthlyReports
      );
      this.handleTurnStepResult(nextStep);
    } else if (outcome.postMsg) {
      this.showAlertModal(outcome.postTitle, outcome.postMsg);
    }
  }

  // ----------------------------------------------------------
  // 軍備・4兵種徴兵シート
  // ----------------------------------------------------------
  openMilitarySheet() {
    if (!this.checkApOrWarn()) return;
    const s = this.state;
    const p = s.provinces[s.selectedPid];
    const popLimit = Math.max(0, Math.min(p.pop - 15000, Math.floor(p.pop / 8), 500 * s.ap));

    const costs = {};
    const maxMap = {};
    for (const ut of UNIT_TYPE_LIST) {
      const c = getRecruitUnitCosts(s, p, ut);
      costs[ut] = c;
      maxMap[ut] = Math.min(Math.floor(p.gold / c.gc), Math.floor(p.rice / c.rc), popLimit);
    }
    const maxTrR = Math.min(300 * s.ap, p.rice);
    const maxArG = Math.min(300 * s.ap, p.gold);

    this.openSheet(
      `🛡 ${p.castle || p.name} - 軍備・4兵種徴兵`,
      `
      <div id="mil-res-preview"></div>
      <div class="form-block">
        <label><b>1. 兵種と徴兵数を選択</b>（城下町の牧場・鍛冶屋で単価割引＆毎月自動増員）</label>
        <div class="inline-row">
          <select id="mil-utype" class="form-select">
            <option value="足軽" data-max="${maxMap["足軽"]}" data-gc="${costs["足軽"].gc}" data-rc="${costs["足軽"].rc}" data-cur="${p.ash}">足軽 (金${costs["足軽"].gc}/糧${costs["足軽"].rc} | 最大${maxMap["足軽"]})</option>
            <option value="騎馬" data-max="${maxMap["騎馬"]}" data-gc="${costs["騎馬"].gc}" data-rc="${costs["騎馬"].rc}" data-cur="${p.cav}">騎馬 (金${costs["騎馬"].gc}/糧${costs["騎馬"].rc} | 最大${maxMap["騎馬"]})</option>
            <option value="鉄砲" data-max="${maxMap["鉄砲"]}" data-gc="${costs["鉄砲"].gc}" data-rc="${costs["鉄砲"].rc}" data-cur="${p.gun}">鉄砲 (金${costs["鉄砲"].gc}/糧${costs["鉄砲"].rc} | 最大${maxMap["鉄砲"]})</option>
            <option value="鉄騎" data-max="${maxMap["鉄騎"]}" data-gc="${costs["鉄騎"].gc}" data-rc="${costs["鉄騎"].rc}" data-cur="${p.drg}">★鉄騎 (金${costs["鉄騎"].gc}/糧${costs["鉄騎"].rc} | 最大${maxMap["鉄騎"]})</option>
          </select>
          <input type="number" id="mil-cnt" class="form-input" min="1" max="${maxMap["足軽"]}" value="${Math.min(200, maxMap["足軽"])}"/>
        </div>
        <div class="quick-btns">
          <button type="button" class="q-btn" data-q="min">最小(1)</button>
          <button type="button" class="q-btn" data-q="500">1労力分(500)</button>
          <button type="button" class="q-btn" data-q="max">最大(${maxMap["足軽"]})</button>
        </div>
        <button class="btn-primary full-w mt-6" id="btn-exec-recruit" ${popLimit <= 0 ? "disabled" : ""}>徴兵を実行</button>
      </div>
      <div class="form-block">
        <label><b>2. 一括軍事教練</b> (使用: 兵糧300毎1労力 / 現練度 ${p.tr}/100)</label>
        <div class="inline-row">
          <input type="number" id="mil-train-r" class="form-input" min="20" max="${maxTrR}" value="${Math.min(300, maxTrR)}"/>
          <button class="btn-secondary" id="btn-exec-train" ${p.tr >= 100 || maxTrR < 20 ? "disabled" : ""}>教練(米使用)</button>
        </div>
      </div>
      <div class="form-block">
        <label><b>3. 一括武具調達</b> (使用: 金300毎1労力 / 現武装 ${p.ar}/100)</label>
        <div class="inline-row">
          <input type="number" id="mil-arms-g" class="form-input" min="20" max="${maxArG}" value="${Math.min(300, maxArG)}"/>
          <button class="btn-secondary" id="btn-exec-arms" ${p.ar >= 100 || maxArG < 20 ? "disabled" : ""}>調達(金使用)</button>
        </div>
      </div>
      `
    );

    const selType = document.getElementById("mil-utype");
    const inpCnt = document.getElementById("mil-cnt");
    const previewBox = document.getElementById("mil-res-preview");
    const btnRecruit = document.getElementById("btn-exec-recruit");

    const updatePreview = () => {
      const opt = selType.selectedOptions[0];
      const utype = selType.value;
      const maxM = Number(opt.dataset.max);
      const gc = Number(opt.dataset.gc);
      const rc = Number(opt.dataset.rc);
      const curUnit = Number(opt.dataset.cur);
      const cnt = Math.max(0, Number(inpCnt.value) || 0);
      const costG = cnt * gc;
      const costR = cnt * rc;
      const apUsed = cnt > 0 ? Math.max(1, Math.min(s.ap, Math.ceil(cnt / 500.0))) : 0;

      previewBox.innerHTML = this.buildResourceHeroHtml(
        `使用する物資・兵種【${utype}】`,
        this.buildResCell(`⚔ ${utype}兵数`, `${curUnit}名`, `${curUnit + cnt}名`, `+${cnt}名増加`) +
          this.buildResCell("💰 使用する金", p.gold.toLocaleString(), (p.gold - costG).toLocaleString(), `-${costG.toLocaleString()}金`, costG > p.gold) +
          this.buildResCell("🌾 使用する兵糧", p.rice.toLocaleString(), (p.rice - costR).toLocaleString(), `-${costR.toLocaleString()}石`, costR > p.rice) +
          this.buildResCell("🔨 消費労力", `${s.ap}`, `${Math.max(0, s.ap - apUsed)}`, `-${apUsed}労力 (500人毎1)`)
      );
      btnRecruit.textContent = `⚔ 金${costG.toLocaleString()}・兵糧${costR.toLocaleString()}・労力${apUsed}で【${utype} ${cnt}名】徴兵`;
      const qMaxBtn = document.querySelector('[data-q="max"]');
      if (qMaxBtn) qMaxBtn.textContent = `最大(${maxM})`;
    };

    selType.addEventListener("change", () => {
      const m = Number(selType.selectedOptions[0].dataset.max);
      inpCnt.max = m;
      inpCnt.value = Math.min(200, m);
      updatePreview();
    });
    inpCnt.addEventListener("input", updatePreview);
    document.querySelectorAll(".q-btn").forEach((qb) => {
      qb.addEventListener("click", () => {
        const m = Number(selType.selectedOptions[0].dataset.max);
        if (qb.dataset.q === "min") inpCnt.value = Math.min(1, m);
        else if (qb.dataset.q === "500") inpCnt.value = Math.min(500, m);
        else inpCnt.value = m;
        updatePreview();
      });
    });
    updatePreview();

    btnRecruit.addEventListener("click", () => {
      const res = cmdRecruit(s, s.selectedPid, selType.value, Number(inpCnt.value));
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showToast(res.msg);
    });
    document.getElementById("btn-exec-train").addEventListener("click", () => {
      const res = cmdTrain(s, s.selectedPid, Number(document.getElementById("mil-train-r").value));
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showToast(res.msg);
    });
    document.getElementById("btn-exec-arms").addEventListener("click", () => {
      const res = cmdArms(s, s.selectedPid, Number(document.getElementById("mil-arms-g").value));
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showToast(res.msg);
    });
  }

  // ----------------------------------------------------------
  // 具申・政策・内政・外交・調略・商人・輸送シート
  // ----------------------------------------------------------
  openGushinDetailSheet(gid) {
    const s = this.state;
    const g = (s.gushin || []).find((x) => x.id === gid);
    if (!g) return;
    const st = getOffStat(s, g.officer);
    const rk = getOfficerRank(s, g.officer);
    const odaLands = Object.values(s.provinces).filter((p) => p.owner === "織田");
    const payProv =
      s.provinces[g.pid]?.owner === "織田" && s.provinces[g.pid].gold >= g.costGold
        ? s.provinces[g.pid]
        : odaLands.reduce((a, b) => (b.gold > a.gold ? b : a));

    this.openSheet(
      `${g.icon} 家臣からの具申【${g.shortLabel}】`,
      `
      <div class="gushin-dialogue-box">
        <div class="gd-head">
          <strong>${g.officer}</strong> <span class="rank-chip">${rk.name}</span>
          <small>統${st.統率} 武${st.武勇} 知${st.知略} 政${st.政道}</small>
        </div>
        <div class="gd-quote">${this.escapeHtml(g.quote)}</div>
      </div>

      ${this.buildResourceHeroHtml(
        `具申実行に必要な物資（支出元: ${payProv.castle || payProv.name}）`,
        this.buildResCell("💰 使用する金", payProv.gold.toLocaleString(), (payProv.gold - g.costGold).toLocaleString(), `-${g.costGold}金`, payProv.gold < g.costGold) +
          this.buildResCell("🔨 消費労力", `${s.ap}`, `${s.ap - g.costAp}`, `-${g.costAp}労力`, s.ap < g.costAp)
      )}

      <div class="sheet-note"><b>期待効果:</b> ${this.escapeHtml(g.summary)}（採用で${g.officer}の功績 +40）</div>

      <button class="btn-primary full-w" id="btn-accept-gushin" ${
        payProv.gold < g.costGold || s.ap < g.costAp ? "disabled" : ""
      }>${g.icon} 金${g.costGold}・労力${g.costAp}で具申を採用する</button>
      `
    );

    document.getElementById("btn-accept-gushin").addEventListener("click", () => {
      const res = cmdExecuteGushin(s, g.id);
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showAlertModal("具申実行結果", res.msg);
    });
  }

  openPolicySheet() {
    const s = this.state;
    const odaLands = Object.values(s.provinces).filter((p) => p.owner === "織田");
    const richest = odaLands.reduce((a, b) => (b.gold > a.gold ? b : a));
    const totalUpkeep = getTotalPolicyUpkeep(s);

    this.openSheet(
      `📜 織田家 政策評定（威信 ${calcOdaPrestige(s)}）`,
      `
      ${this.buildResourceHeroHtml(
        `最大国庫（${richest.castle || richest.name}）と政策維持費`,
        this.buildResCell("💰 最大国庫金", richest.gold.toLocaleString(), "発令費に使用", `現・政策維持費: -${totalUpkeep}/月`) +
          this.buildResCell("🔨 残り労力", `${s.ap}/${s.maxAp || s.ap}`, "発令に1労力", `織田領: ${odaLands.length}か国`)
      )}
      <div class="fac-list">
        ${SHINSEI_POLICIES.map((pol) => {
          const lv = getPolicyLv(s, pol.id);
          const maxed = lv >= pol.maxLv;
          const nextCost = maxed ? 0 : pol.enactCost[lv];
          const curUp = lv > 0 ? pol.upkeep[lv - 1] : 0;
          const nextUp = maxed ? curUp : pol.upkeep[lv];
          const locked = odaLands.length < pol.reqLands;
          return `
            <div class="policy-card ${lv > 0 ? "pol-active" : ""}">
              <div class="list-card-top">
                <strong>📜 ${pol.name} <span class="pol-lv-badge">Lv.${lv}/${pol.maxLv}</span></strong>
                <small class="small-note">維持費: ${curUp}→${nextUp}/月</small>
              </div>
              <div class="small-note">${pol.desc}</div>
              <div class="inline-row mt-6">
                <button class="btn-sm btn-save half-col" data-enact-pol="${pol.id}" ${
                  locked || maxed || richest.gold < nextCost || s.ap <= 0 ? "disabled" : ""
                }>${
                  locked
                    ? `要${pol.reqLands}国以上`
                    : maxed
                    ? "最大Lv発令中"
                    : `金${nextCost.toLocaleString()}・1労力でLv.${lv + 1}発令`
                }</button>
                ${
                  lv > 0
                    ? `<button class="btn-sm btn-danger" data-revoke-pol="${pol.id}">撤廃</button>`
                    : ""
                }
              </div>
            </div>
          `;
        }).join("")}
      </div>
      `
    );

    document.querySelectorAll("[data-enact-pol]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const res = cmdEnactPolicy(s, btn.dataset.enactPol);
        if (!res.ok) return this.showToast(res.msg, true);
        this.renderAll();
        this.showToast(res.msg);
        this.openPolicySheet();
      });
    });

    document.querySelectorAll("[data-revoke-pol]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const res = cmdRevokePolicy(s, btn.dataset.revokePol);
        if (!res.ok) return this.showToast(res.msg, true);
        this.renderAll();
        this.showToast(res.msg);
        this.openPolicySheet();
      });
    });
  }

  openHrSheet() {
    if (!this.checkApOrWarn()) return;
    const s = this.state;
    const src = s.provinces[s.selectedPid];
    const myLands = Object.entries(s.provinces)
      .map(([id, p]) => ({ id: Number(id), name: p.name, castle: p.castle }))
      .filter((v) => s.provinces[v.id].owner === "織田" && v.id !== s.selectedPid);

    this.openSheet(
      `👤 ${src.castle || src.name} - 浪人登用・武将異動`,
      `
      ${this.buildResourceHeroHtml(
        "人事コマンド費用",
        this.buildResCell("💰 国庫金", src.gold.toLocaleString(), "浪人登用150金", `浪人:${src.ronin.length}名`) +
          this.buildResCell("🔨 残り労力", `${s.ap}/${s.maxAp || s.ap}`, "-1労力", `在籍家臣:${src.officers.length}名`)
      )}
      <div class="form-block">
        <label><b>1. 在野浪人の登用</b>（支度金150・1労力）</label>
        ${
          src.ronin.length > 0
            ? src.ronin
                .map((r) => {
                  const st = getOffStat(s, r);
                  return `
                  <div class="slot-card">
                    <div>
                      <strong>${r}</strong> <small>(${st.age}歳)</small>
                      <div class="small-note">統${st.統率} 武${st.武勇} 知${st.知略} 政${st.政道} 蛮${st.蛮勇}</div>
                    </div>
                    <button class="btn-sm btn-save" data-hire-ronin="${this.escapeHtml(r)}" ${
                    src.gold < 150 ? "disabled" : ""
                  }>金150で登用</button>
                  </div>`;
                })
                .join("")
            : `<div class="sheet-note">この国に在野浪人はいません。</div>`
        }
      </div>
      <div class="form-block">
        <label><b>2. 家臣の他城への異動</b>（1労力・最低1名残留）</label>
        ${
          myLands.length > 0 && src.officers.length > 1
            ? `
            <select id="tr-off-name" class="form-select full-w">
              ${src.officers
                .map((o) => {
                  const st = getOffStat(s, o);
                  const rk = getOfficerRank(s, o);
                  return `<option value="${this.escapeHtml(o)}">${o} [${rk.name}] 統${st.統率}/武${st.武勇}/知${st.知略}/政${st.政道}</option>`;
                })
                .join("")}
            </select>
            <select id="tr-off-dst" class="form-select full-w mt-6">
              ${myLands.map((l) => `<option value="${l.id}">${l.castle || l.name} (${l.name})</option>`).join("")}
            </select>
            <button class="btn-primary full-w mt-6" id="btn-exec-tr-off">異動発令 (1労力消費)</button>
          `
            : `<div class="sheet-note">異動可能な他の織田領国、または残留可能な家臣が不足しています。</div>`
        }
      </div>
      `
    );

    document.querySelectorAll("[data-hire-ronin]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const res = cmdRecruitRonin(s, s.selectedPid, btn.dataset.hireRonin);
        if (!res.ok) return this.showToast(res.msg, true);
        this.closeSheet(true);
        this.renderAll();
        this.showToast(res.msg);
      });
    });

    const trBtn = document.getElementById("btn-exec-tr-off");
    if (trBtn) {
      trBtn.addEventListener("click", () => {
        const res = cmdTransferOfficer(
          s,
          s.selectedPid,
          Number(document.getElementById("tr-off-dst").value),
          document.getElementById("tr-off-name").value
        );
        if (!res.ok) return this.showToast(res.msg, true);
        this.closeSheet(true);
        this.renderAll();
        this.showToast(res.msg);
      });
    }
  }

  openCultivateSheet() {
    if (!this.checkApOrWarn()) return;
    const s = this.state;
    const p = s.provinces[s.selectedPid];
    const [bestOff, polVal] = getBestPolOfficer(s, p);
    const maxInv = Math.min(300 * s.ap, p.gold);

    this.openSheet(
      `🌾 ${p.name} - 開墾・商業・文化振興`,
      `
      <div id="dom-res-preview"></div>
      <div class="sheet-note">
        担当奉行:【${bestOff}】(政道:${polVal}) | 石高:${p.kokudaka}/${getMaxKokudaka(p)} | 商業:${p.town}/${getMaxTown(p)} | 文化:${p.culture}/${getMaxCulture(p)}
      </div>
      <div class="form-block">
        <label><b>開墾・楽市一括投資</b> (金300毎1労力 → 石高・商業・掌握UP)</label>
        <div class="inline-row">
          <input type="number" id="dom-land-inv" class="form-input" min="20" max="${maxInv}" value="${Math.min(300, maxInv)}"/>
          <button class="btn-primary" id="btn-exec-land" ${maxInv < 20 ? "disabled" : ""}>投資実行</button>
        </div>
      </div>
      <div class="form-block">
        <label><b>文化・茶の湯一括振興</b> (金300毎1労力 → 文化&各上限拡張)</label>
        <div class="inline-row">
          <input type="number" id="dom-cul-inv" class="form-input" min="50" max="${maxInv}" value="${Math.min(300, maxInv)}"/>
          <button class="btn-secondary" id="btn-exec-cul" ${maxInv < 50 ? "disabled" : ""}>振興実行</button>
        </div>
      </div>
      `
    );

    const inpLand = document.getElementById("dom-land-inv");
    const inpCul = document.getElementById("dom-cul-inv");
    const preview = document.getElementById("dom-res-preview");
    const updateDomPreview = (amt) => {
      const v = Math.max(0, Number(amt) || 0);
      const apUsed = v > 0 ? Math.max(1, Math.min(s.ap, Math.ceil(v / 300.0))) : 0;
      preview.innerHTML = this.buildResourceHeroHtml(
        "使用する資金・労力",
        this.buildResCell("💰 使用する金", p.gold.toLocaleString(), (p.gold - v).toLocaleString(), `-${v.toLocaleString()}金`, v > p.gold) +
          this.buildResCell("🔨 消費労力", `${s.ap}`, `${Math.max(0, s.ap - apUsed)}`, `-${apUsed}労力 (300金毎1)`)
      );
    };
    inpLand.addEventListener("input", () => updateDomPreview(inpLand.value));
    inpCul.addEventListener("input", () => updateDomPreview(inpCul.value));
    updateDomPreview(inpLand.value);

    document.getElementById("btn-exec-land").addEventListener("click", () => {
      const res = cmdInvestLandTown(s, s.selectedPid, Number(inpLand.value));
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showToast(res.msg);
    });
    document.getElementById("btn-exec-cul").addEventListener("click", () => {
      const res = cmdInvestCulture(s, s.selectedPid, Number(inpCul.value));
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showToast(res.msg);
    });
  }

  openFloodSheet() {
    if (!this.checkApOrWarn()) return;
    const s = this.state;
    const p = s.provinces[s.selectedPid];
    const maxInv = Math.min(250 * s.ap, p.gold);

    this.openSheet(
      `💧 ${p.name} - 治水・施し・城壁修復`,
      `
      <div id="flood-res-preview"></div>
      <div class="sheet-note">治水:${p.flood}/100 | 民忠:${p.loyalty}/100 | 城壁:${p.defense}/${p.max_def} | 砦:${p.fort}/${MAX_FORT}</div>
      <div class="form-block">
        <label><b>治水・施し</b> (金250毎1労力 / 治水・民忠・人口向上)</label>
        <div class="inline-row">
          <input type="number" id="flood-inv" class="form-input" min="20" max="${maxInv}" value="${Math.min(250, maxInv)}"/>
          <button class="btn-primary" id="btn-exec-flood" ${maxInv < 20 ? "disabled" : ""}>実行</button>
        </div>
      </div>
      <div class="form-block">
        <label><b>城壁修復・出丸砦築造</b></label>
        <div class="inline-row">
          <button class="btn-secondary half-col" id="btn-exec-rep" ${p.defense >= p.max_def || p.gold < 200 ? "disabled" : ""}>城壁修復(金200)</button>
          <button class="btn-secondary half-col" id="btn-exec-fort" ${p.fort >= MAX_FORT || p.gold < 350 || p.rice < 200 ? "disabled" : ""}>出丸砦築造(金350)</button>
        </div>
      </div>
      `
    );

    const inp = document.getElementById("flood-inv");
    const preview = document.getElementById("flood-res-preview");
    const update = () => {
      const v = Math.max(0, Number(inp.value) || 0);
      const apUsed = v > 0 ? Math.max(1, Math.min(s.ap, Math.ceil(v / 250.0))) : 0;
      preview.innerHTML = this.buildResourceHeroHtml(
        "使用する資金・労力",
        this.buildResCell("💰 使用する金", p.gold.toLocaleString(), (p.gold - v).toLocaleString(), `-${v.toLocaleString()}金`, v > p.gold) +
          this.buildResCell("🔨 消費労力", `${s.ap}`, `${Math.max(0, s.ap - apUsed)}`, `-${apUsed}労力`)
      );
    };
    inp.addEventListener("input", update);
    update();

    document.getElementById("btn-exec-flood").addEventListener("click", () => {
      const res = cmdFloodAndAlms(s, s.selectedPid, Number(inp.value));
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showToast(res.msg);
    });
    document.getElementById("btn-exec-rep").addEventListener("click", () => {
      const res = cmdRepairCastle(s, s.selectedPid, 200);
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showToast(res.msg);
    });
    document.getElementById("btn-exec-fort").addEventListener("click", () => {
      const res = cmdBuildFort(s, s.selectedPid, 1);
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showToast(res.msg);
    });
  }

  openResourceSheet() {
    if (!this.checkApOrWarn()) return;
    const s = this.state;
    const p = s.provinces[s.selectedPid];
    const maxM = getMaxMineLv(p);
    const maxP = getMaxPortLv(p);
    const maxUpM = p.mine > 0 ? Math.min(maxM - p.mine, s.ap * 2, Math.floor(p.gold / 300)) : 0;
    const maxUpP = p.port > 0 ? Math.min(maxP - p.port, s.ap * 2, Math.floor(p.gold / 250)) : 0;

    this.openSheet(
      `⛏ ${p.name} - 金山・港湾開発`,
      `
      ${this.buildResourceHeroHtml(
        "特産開発コストと保有資金",
        this.buildResCell("💰 保有国庫金", p.gold.toLocaleString(), "開発Lvに応じ消費", "金山300金/Lv・港湾250金/Lv") +
          this.buildResCell("🔨 残り労力", `${s.ap}`, "2Lv毎1労力", `金山Lv${p.mine}/${maxM} | 港湾Lv${p.port}/${maxP}`)
      )}
      <div class="form-block">
        <label><b>金山一括開発</b> (1Lv: 金300 / 2Lv毎1労力 [最大+${maxUpM}Lv])</label>
        <div class="inline-row">
          <input type="number" id="res-mine-cnt" class="form-input" min="1" max="${Math.max(1, maxUpM)}" value="1"/>
          <button class="btn-primary" id="btn-exec-mine" ${maxUpM <= 0 ? "disabled" : ""}>金山開発</button>
        </div>
      </div>
      <div class="form-block">
        <label><b>港湾一括拡張</b> (1Lv: 金250 / 2Lv毎1労力 [最大+${maxUpP}Lv])</label>
        <div class="inline-row">
          <input type="number" id="res-port-cnt" class="form-input" min="1" max="${Math.max(1, maxUpP)}" value="1"/>
          <button class="btn-secondary" id="btn-exec-port" ${maxUpP <= 0 ? "disabled" : ""}>港湾拡張</button>
        </div>
      </div>
      `
    );

    document.getElementById("btn-exec-mine").addEventListener("click", () => {
      const res = cmdDigMine(s, s.selectedPid, Number(document.getElementById("res-mine-cnt").value));
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showToast(res.msg);
    });
    document.getElementById("btn-exec-port").addEventListener("click", () => {
      const res = cmdDevPort(s, s.selectedPid, Number(document.getElementById("res-port-cnt").value));
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showToast(res.msg);
    });
  }

  openDiplomacySheet() {
    if (!this.checkApOrWarn()) return;
    const s = this.state;
    const p = s.provinces[s.selectedPid];
    const rData = getCurrentRankData(s);
    const nextRank = COURT_RANKS[Math.min(COURT_RANKS.length - 1, s.courtRankIdx + 1)];
    const reqGold = 600 + s.courtRankIdx * 300;
    const myLands = Object.values(s.provinces).filter((v) => v.owner === "織田");
    const richest = myLands.reduce((a, b) => (b.gold > a.gold ? b : a));
    const isEnemy = p.owner !== "織田";
    const isAlly = s.alliances.includes(p.owner);

    this.openSheet(
      `👑 外交・朝廷叙任`,
      `
      ${this.buildResourceHeroHtml(
        `最大国庫（${richest.name}）と威信 (${calcOdaPrestige(s)})`,
        this.buildResCell("💰 最大国庫金", richest.gold.toLocaleString(), "朝廷/同盟で使用", `朝廷:${reqGold}金 / 同盟:600金`) +
          this.buildResCell("🔨 残り労力", `${s.ap}`, `${s.ap - 1}`, "-1労力消費")
      )}
      <div class="sheet-note">
        現官位:【${rData.title}】 | 対象国: ${p.castle || p.name} (${p.owner}家 / 大名:${p.daimyo})
      </div>
      <div class="stack-btns">
        <button class="btn-primary full-w" id="btn-dip-court" ${
          s.courtRankIdx >= COURT_RANKS.length - 1 ? "disabled" : ""
        }>👑 朝廷献金・叙任奏請 (金${reqGold}・1労力 → ${nextRank.title})</button>
        <button class="btn-secondary full-w" id="btn-dip-ally" ${
          !isEnemy || isAlly ? "disabled" : ""
        }>🤝 同盟締結 (金600・1労力 → ${p.daimyo}と不可侵条約)</button>
        <button class="btn-secondary full-w" id="btn-dip-break" ${
          !isAlly ? "disabled" : ""
        }>📜 同盟破棄 (1労力 → ${p.owner}家へ手切れ状送付)</button>
        <button class="btn-danger full-w" id="btn-dip-threat" ${
          !isEnemy ? "disabled" : ""
        }>⚔ 脅迫・降伏勧告 (1労力 → 残り1国の弱小勢力へ開城要求)</button>
      </div>
      `
    );

    document.getElementById("btn-dip-court").addEventListener("click", () => {
      const res = cmdCourtDonation(s);
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showAlertModal("👑 官位勅許！", res.msg);
    });
    document.getElementById("btn-dip-ally").addEventListener("click", () => {
      const res = cmdAlliance(s, s.selectedPid);
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showAlertModal("外交結果", res.msg);
    });
    document.getElementById("btn-dip-break").addEventListener("click", () => {
      const res = cmdBreakAlliance(s, p.owner);
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showToast(res.msg);
    });
    document.getElementById("btn-dip-threat").addEventListener("click", () => {
      const res = cmdThreat(s, s.selectedPid);
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showAlertModal("降伏勧告結果", res.msg);
    });
  }

  openNinjaSheet() {
    if (!this.checkApOrWarn()) return;
    const s = this.state;
    const p = s.provinces[s.selectedPid];
    const myLands = Object.values(s.provinces).filter((v) => v.owner === "織田");
    const src = myLands.reduce((a, b) => (b.gold > a.gold ? b : a));

    this.openSheet(
      `🥷 ${p.castle || p.name} - 諜報調略`,
      `
      ${this.buildResourceHeroHtml(
        `工作資金（${src.name}より支出）`,
        this.buildResCell("💰 使用する金", src.gold.toLocaleString(), Math.max(0, src.gold - 150).toLocaleString(), "-150金", src.gold < 150) +
          this.buildResCell("🔨 消費労力", `${s.ap}`, `${s.ap - 1}`, "-1労力")
      )}
      <div class="sheet-note">対象国: ${p.castle || p.name} (${p.daimyo}) | 兵糧:${p.rice} | 城壁:${p.defense} | 民忠:${p.loyalty}</div>
      <div class="stack-btns">
        <button class="btn-danger full-w" id="btn-nin-arson">🔥 放火工作 (金150・1労力 → 兵糧庫・城壁・兵力破壊)</button>
        <button class="btn-secondary full-w" id="btn-nin-rumor">🗣 流言飛語 (金150・1労力 → 民忠激減・一揆誘発)</button>
      </div>
      `
    );

    document.getElementById("btn-nin-arson").addEventListener("click", () => {
      const res = cmdNinja(s, s.selectedPid, "arson");
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showAlertModal("忍び報告", res.msg);
    });
    document.getElementById("btn-nin-rumor").addEventListener("click", () => {
      const res = cmdNinja(s, s.selectedPid, "rumor");
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showAlertModal("忍び報告", res.msg);
    });
  }

  openMerchantSheet() {
    if (!this.checkApOrWarn()) return;
    const s = this.state;
    const p = s.provinces[s.selectedPid];
    const effRate = Math.max(0.45, s.riceRate * (1.0 - getPolicyLv(s, "rakuichi") * 0.05));
    const maxBuy = Math.floor(p.gold / effRate);

    this.openSheet(
      `⚖ 堺・博多商人取引`,
      `
      ${this.buildResourceHeroHtml(
        `取引相場：1石 = ${effRate.toFixed(2)}金`,
        this.buildResCell("💰 保有金", p.gold.toLocaleString(), "取引で増減", `茶器購入: 300金 (威信+12)`) +
          this.buildResCell("🌾 保有兵糧", p.rice.toLocaleString(), "取引で増減", `労力1消費`)
      )}
      <div class="form-block">
        <label><b>兵糧を買う</b> (最大 ${maxBuy}石)</label>
        <div class="inline-row">
          <input type="number" id="mer-buy-amt" class="form-input" min="10" max="${maxBuy}" value="${Math.min(500, maxBuy)}"/>
          <button class="btn-primary" id="btn-mer-buy" ${maxBuy < 10 ? "disabled" : ""}>購入</button>
        </div>
      </div>
      <div class="form-block">
        <label><b>兵糧を売る</b> (最大 ${p.rice}石)</label>
        <div class="inline-row">
          <input type="number" id="mer-sell-amt" class="form-input" min="10" max="${p.rice}" value="${Math.min(500, p.rice)}"/>
          <button class="btn-secondary" id="btn-mer-sell" ${p.rice < 10 ? "disabled" : ""}>売却</button>
        </div>
      </div>
      <button class="btn-primary full-w mt-6" id="btn-mer-tea" ${p.gold < 300 ? "disabled" : ""}>🍵 名物茶器の購入 (金300・1労力 → 文化+12 & 威信+12)</button>
      `
    );

    document.getElementById("btn-mer-buy").addEventListener("click", () => {
      const res = cmdMerchant(s, s.selectedPid, "buy_rice", Number(document.getElementById("mer-buy-amt").value));
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showToast(res.msg);
    });
    document.getElementById("btn-mer-sell").addEventListener("click", () => {
      const res = cmdMerchant(s, s.selectedPid, "sell_rice", Number(document.getElementById("mer-sell-amt").value));
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showToast(res.msg);
    });
    document.getElementById("btn-mer-tea").addEventListener("click", () => {
      const res = cmdMerchant(s, s.selectedPid, "buy_tea");
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showAlertModal("茶器買付", res.msg);
    });
  }

  openTransportSheet() {
    if (!this.checkApOrWarn()) return;
    const s = this.state;
    const src = s.provinces[s.selectedPid];
    const adjOda = src.adj.filter((id) => s.provinces[id].owner === "織田");
    if (adjOda.length === 0) {
      this.showToast("隣接する織田領国がありません。", true);
      return;
    }

    this.openSheet(
      `📦 ${src.castle || src.name} - 物資輸送`,
      `
      <div id="trn-res-preview"></div>
      <div class="form-block">
        <label>輸送先の隣接自領</label>
        <select id="trn-dst" class="form-select full-w">
          ${adjOda.map((id) => `<option value="${id}">${s.provinces[id].castle || s.provinces[id].name} (${s.provinces[id].name})</option>`).join("")}
        </select>
      </div>
      <div class="form-block">
        <label>輸送する金 (保有: ${src.gold.toLocaleString()})</label>
        <input type="number" id="trn-gold" class="form-input full-w" min="0" max="${src.gold}" value="${Math.floor(src.gold / 2)}"/>
      </div>
      <div class="form-block">
        <label>輸送する兵糧 (保有: ${src.rice.toLocaleString()})</label>
        <input type="number" id="trn-rice" class="form-input full-w" min="0" max="${src.rice}" value="${Math.floor(src.rice / 2)}"/>
      </div>
      <button class="btn-primary full-w" id="btn-exec-trn">輸送開始 (1労力消費)</button>
      `
    );

    const inpG = document.getElementById("trn-gold");
    const inpR = document.getElementById("trn-rice");
    const preview = document.getElementById("trn-res-preview");
    const update = () => {
      const g = Math.max(0, Number(inpG.value) || 0);
      const r = Math.max(0, Number(inpR.value) || 0);
      preview.innerHTML = this.buildResourceHeroHtml(
        `${src.name}から送り出す物資`,
        this.buildResCell("💰 輸送する金", src.gold.toLocaleString(), (src.gold - g).toLocaleString(), `-${g.toLocaleString()}金`, g > src.gold) +
          this.buildResCell("🌾 輸送する兵糧", src.rice.toLocaleString(), (src.rice - r).toLocaleString(), `-${r.toLocaleString()}石`, r > src.rice) +
          this.buildResCell("🔨 消費労力", `${s.ap}`, `${s.ap - 1}`, "-1労力")
      );
    };
    inpG.addEventListener("input", update);
    inpR.addEventListener("input", update);
    update();

    document.getElementById("btn-exec-trn").addEventListener("click", () => {
      const res = cmdTransport(
        s,
        s.selectedPid,
        Number(document.getElementById("trn-dst").value),
        Number(inpG.value),
        Number(inpR.value)
      );
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showToast(res.msg);
    });
  }

  // ----------------------------------------------------------
  // タブ3: 家臣団名鑑（全267武将）
  // ----------------------------------------------------------
  renderOfficersTab(container) {
    const s = this.state;
    const rows = [];
    for (const [pidStr, p] of Object.entries(s.provinces)) {
      const pid = Number(pidStr);
      for (const off of p.officers) {
        rows.push({
          name: off,
          pid,
          provName: p.castle || p.name,
          owner: p.owner,
          isLord: p.lord === off,
          status: "現役",
          stat: getOffStat(s, off),
          rank: getOfficerRank(s, off),
        });
      }
      for (const ron of p.ronin) {
        rows.push({
          name: ron,
          pid,
          provName: p.name,
          owner: p.owner,
          isLord: false,
          status: "浪人",
          stat: getOffStat(s, ron),
          rank: getOfficerRank(s, ron),
        });
      }
    }

    const filtered = rows
      .filter((r) => {
        if (this.offFilter === "oda" && !(r.owner === "織田" && r.status === "現役")) return false;
        if (this.offFilter === "ronin" && r.status !== "浪人") return false;
        if (this.offQuery && !r.name.includes(this.offQuery) && !r.provName.includes(this.offQuery)) return false;
        return true;
      })
      .sort((a, b) => {
        if (this.offSort === "age") return a.stat.age - b.stat.age;
        if (this.offSort === "merit") return (b.stat.merit ?? 0) - (a.stat.merit ?? 0);
        return b.stat[this.offSort] - a.stat[this.offSort];
      });

    container.innerHTML = `
      <div class="list-toolbar col-toolbar">
        <div class="seg-group">
          <button class="seg-btn ${this.offFilter === "oda" ? "active" : ""}" data-of="oda">織田家臣</button>
          <button class="seg-btn ${this.offFilter === "ronin" ? "active" : ""}" data-of="ronin">在野浪人</button>
          <button class="seg-btn ${this.offFilter === "all" ? "active" : ""}" data-of="all">全国現役 (${rows.filter((x) => x.status === "現役").length})</button>
        </div>
        <div class="filter-row">
          <input type="search" id="off-search-input" class="search-input" placeholder="武将名・城名で検索..." value="${this.escapeHtml(
            this.offQuery
          )}"/>
          <select id="off-sort-select" class="sort-select">
            <option value="統率" ${this.offSort === "統率" ? "selected" : ""}>統率順</option>
            <option value="武勇" ${this.offSort === "武勇" ? "selected" : ""}>武勇順</option>
            <option value="知略" ${this.offSort === "知略" ? "selected" : ""}>知略順</option>
            <option value="政道" ${this.offSort === "政道" ? "selected" : ""}>政道順</option>
            <option value="merit" ${this.offSort === "merit" ? "selected" : ""}>身分・功績順</option>
            <option value="age" ${this.offSort === "age" ? "selected" : ""}>年齢順</option>
          </select>
        </div>
      </div>

      <div class="scroll-list">
        ${filtered
          .map(
            (r) => `
          <div class="list-card" data-jump-pid="${r.pid}">
            <div class="list-card-top">
              <div>
                <span class="prov-badge" style="background:${
                  r.status === "浪人" ? "#64748b" : COLOR_MAP[r.owner] || "#ccc"
                }">${r.status === "浪人" ? "浪人" : r.owner}</span>
                <strong>${r.name}</strong>
                <span class="rank-chip">${r.rank.name}</span>
                ${r.isLord ? `<span class="badge badge-gold">城主</span>` : ""}
              </div>
              <small class="eff-buyu">功績:${r.stat.merit ?? 60} (${r.provName})</small>
            </div>
            <div class="stat-pills-5">
              <span>統 <b>${r.stat.統率}</b></span>
              <span>武 <b>${r.stat.武勇}</b></span>
              <span>知 <b>${r.stat.知略}</b></span>
              <span>政 <b>${r.stat.政道}</b></span>
              <span>蛮 <b>${r.stat.蛮勇}</b></span>
            </div>
          </div>
        `
          )
          .join("")}
      </div>
    `;

    container.querySelectorAll("[data-of]").forEach((b) => {
      b.addEventListener("click", () => {
        this.offFilter = b.dataset.of;
        this.renderAll();
      });
    });

    const searchInp = document.getElementById("off-search-input");
    searchInp.addEventListener("input", (e) => {
      this.offQuery = e.target.value.trim();
      this.renderActiveTabContent();
      const reInp = document.getElementById("off-search-input");
      if (reInp) {
        reInp.focus();
        reInp.setSelectionRange(reInp.value.length, reInp.value.length);
      }
    });

    document.getElementById("off-sort-select").addEventListener("change", (e) => {
      this.offSort = e.target.value;
      this.renderAll();
    });

    container.querySelectorAll("[data-jump-pid]").forEach((el) => {
      el.addEventListener("click", () => {
        s.selectedPid = Number(el.dataset.jumpPid);
        this.focusCameraOnProvince(s.selectedPid, Math.max(1.75, this.mapCam.zoom));
        this.activeTab = "map";
        this.renderAll();
      });
    });
  }

  // ----------------------------------------------------------
  // タブ4: 政策・威信・全23勢力番付
  // ----------------------------------------------------------
  renderFactionsTab(container) {
    const s = this.state;
    const facMap = {};
    for (const p of Object.values(s.provinces)) {
      if (!facMap[p.owner]) {
        facMap[p.owner] = {
          owner: p.owner,
          daimyo: p.daimyo,
          lands: 0,
          pop: 0,
          koku: 0,
          soldiers: 0,
          officers: 0,
        };
      }
      facMap[p.owner].lands += 1;
      facMap[p.owner].pop += p.pop;
      facMap[p.owner].koku += p.kokudaka;
      facMap[p.owner].soldiers += getTotalSoldiers(p);
      facMap[p.owner].officers += p.officers.length;
    }

    const ranked = Object.values(facMap).sort((a, b) => b.soldiers - a.soldiers);
    const maxSoldiers = Math.max(1, ranked[0]?.soldiers || 1);
    const rData = getCurrentRankData(s);
    const activePolicies = SHINSEI_POLICIES.filter((pol) => getPolicyLv(s, pol.id) > 0);

    container.innerHTML = `
      <div class="scroll-list">
        <div class="info-banner-card">
          <div><b>織田家 威信:</b> <span class="eff-buyu">${calcOdaPrestige(s)}</span> | <b>官位:</b>【${rData.title}】</div>
          <div class="small-note">発令中政策 (${activePolicies.length}件 / 維持費 -${getTotalPolicyUpkeep(s)}金/月): ${
      activePolicies.length
        ? activePolicies.map((pol) => `${pol.name}Lv${getPolicyLv(s, pol.id)}`).join("・")
        : "なし"
    }</div>
          <div class="inline-row mt-6">
            <button class="btn-primary half-col" id="btn-open-pol-from-tab">📜 政策評定</button>
            <button class="btn-secondary half-col" id="btn-open-dip-from-tab">👑 朝廷・外交</button>
          </div>
        </div>

        <h3 class="section-heading">天下大名 勢力番付（全${ranked.length}勢力・${Object.keys(s.provinces).length}か国）</h3>
        ${ranked
          .map((f, idx) => {
            const pct = Math.max(5, Math.round((f.soldiers / maxSoldiers) * 100));
            const isAlly = s.alliances.includes(f.owner);
            return `
            <div class="list-card">
              <div class="list-card-top">
                <div>
                  <span class="rank-num">${idx + 1}</span>
                  <span class="prov-badge" style="background:${COLOR_MAP[f.owner] || "#ccc"}">${f.owner}</span>
                  <strong>${f.daimyo}</strong>
                  ${isAlly ? `<span class="badge badge-ally">同盟</span>` : ""}
                </div>
                <b>兵 ${f.soldiers.toLocaleString()}</b>
              </div>
              <div class="power-bar-bg"><div class="power-bar-fill" style="width:${pct}%;background:${
              COLOR_MAP[f.owner] || "#90CAF9"
            }"></div></div>
              <div class="list-card-bot">
                <span>領国:${f.lands}国 | 石高:${f.koku.toLocaleString()}</span>
                <span>人口:${f.pop.toLocaleString()} | 武将:${f.officers}名</span>
              </div>
            </div>
          `;
          })
          .join("")}
      </div>
    `;

    document.getElementById("btn-open-pol-from-tab").addEventListener("click", () => {
      this.openPolicySheet();
    });
    document.getElementById("btn-open-dip-from-tab").addEventListener("click", () => {
      this.openDiplomacySheet();
    });
  }

  // ----------------------------------------------------------
  // タブ5: 月次進行・戦国史ログ
  // ----------------------------------------------------------
  renderTurnTab(container) {
    const s = this.state;
    const est = calcOdaMonthlyEstimates(s);

    container.innerHTML = `
      <div class="turn-panel">
        <button class="btn-next-month" id="btn-advance-month">
          ▶ 翌月へ進める（${s.year}年${s.month}月 終了）
          <small>城下町自動増員・城主自主内政・全23勢力富国強兵・具申更新</small>
        </button>

        <div class="ap-breakdown">
          <b>今月の労力: ${s.ap}/${s.maxAp || s.ap} | 予測月次純金収: ${
      est.netGold >= 0 ? "+" : ""
    }${est.netGold}金</b>
          <div class="small-note">政策維持費: -${est.policyUpkeep}金/月 | 月次兵糧消費: -${
      est.monthlyRiceEat
    }石 | 予測秋収: +${est.estAutumnHarvest.toLocaleString()}石</div>
        </div>

        <h3 class="section-heading">戦国史・月次報告ログ</h3>
        <div class="log-list">
          ${s.logs.map((l) => `<div class="log-item">${this.escapeHtml(l)}</div>`).join("")}
        </div>
      </div>
    `;

    document.getElementById("btn-advance-month").addEventListener("click", () => {
      this.triggerNextTurn();
    });
  }

  triggerNextTurn() {
    const res = beginNextTurn(this.state);
    this.handleTurnStepResult(res);
  }

  handleTurnStepResult(res) {
    if (res.status === "DEFENSE_REQUIRED") {
      this.openDefenseFormationSheet(res.defenseEvent);
      return;
    }

    saveGameSlot("auto", this.state);
    this.renderAll();

    const messages = [];
    if (res.aiReports.length > 0) {
      messages.push("【月次戦国情勢報告】\n" + res.aiReports.join("\n"));
    }
    if (res.promoMsg) messages.push(res.promoMsg);
    if (res.deathNoticias.length > 0) {
      messages.push("【諸行無常・訃報】\n" + res.deathNoticias.join("\n"));
    }
    if (res.monthlyReports.length > 0) {
      messages.push(`【${this.state.year}年 月次報告】\n` + res.monthlyReports.slice(0, 12).join("\n"));
    }

    if (this.state.gameOver === "victory") {
      const title = getCurrentRankData(this.state).title;
      this.showAlertModal(
        "★★★★★ 天下統一 ★★★★★",
        `天下静謐！\n【${title}】織田信長は日ノ本全28か国統一を成し遂げました！`,
        () => {
          this.state = createInitialState();
          saveGameSlot("auto", this.state);
          this.renderAll();
        }
      );
      return;
    }

    if (this.state.gameOver === "defeat") {
      this.showAlertModal(
        "織田家滅亡",
        "無念… すべての織田領国が陥落し、織田家は滅亡しました。",
        () => {
          this.state = createInitialState();
          saveGameSlot("auto", this.state);
          this.renderAll();
        }
      );
      return;
    }

    if (messages.length > 0) {
      this.showAlertModal(`${this.state.year}年${this.state.month}月 情勢報告`, messages.join("\n\n"));
    } else {
      this.showToast(`${this.state.year}年${this.state.month}月：城下増員＆新しい具申が到着！`);
    }
  }

  // ----------------------------------------------------------
  // システムメニュー
  // ----------------------------------------------------------
  openSystemSheet() {
    const slots = getAllSaveSlots();
    this.openSheet(
      "⚙ セーブ・ロード・設定",
      `
      <div class="slot-list">
        ${slots
          .map(
            (sl) => `
          <div class="slot-card">
            <div>
              <strong>${sl.label}</strong>
              <div class="small-note">${
                sl.meta
                  ? `${sl.meta.year}年${sl.meta.month}月 | 織田領${sl.meta.landsCount}国 (${sl.meta.savedAt})`
                  : "データなし"
              }</div>
            </div>
            <div class="slot-btns">
              ${
                sl.id !== "auto"
                  ? `<button class="btn-sm btn-save" data-save-slot="${sl.id}">保存</button>`
                  : ""
              }
              <button class="btn-sm btn-load" data-load-slot="${sl.id}" ${!sl.meta ? "disabled" : ""}>読込</button>
            </div>
          </div>
        `
          )
          .join("")}
      </div>
      <div class="sys-actions">
        <button class="btn-secondary full-w" id="btn-export-json">📥 セーブデータをJSONファイル出力</button>
        <label class="btn-secondary full-w mt-6 file-import-lbl">
          📤 JSONファイルからセーブデータ復元
          <input type="file" id="inp-import-json" accept=".json,application/json" style="display:none;"/>
        </label>
        <button class="btn-danger full-w mt-6" id="btn-new-game">🔄 1551年1月から新しく始める</button>
      </div>
      `
    );

    document.querySelectorAll("[data-save-slot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        saveGameSlot(btn.dataset.saveSlot, this.state);
        this.showToast(`セーブデータ ${btn.dataset.saveSlot} に保存しました`);
        this.openSystemSheet();
      });
    });

    document.querySelectorAll("[data-load-slot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const loaded = loadGameSlot(btn.dataset.loadSlot);
        if (loaded && loaded.state) {
          this.state = this.migrateSaveState(loaded.state);
          this.closeSheet(true);
          this.renderAll();
          this.showToast("セーブデータを読み込みました");
        }
      });
    });

    document.getElementById("btn-export-json").addEventListener("click", () => {
      exportSaveJson(this.state);
    });

    document.getElementById("inp-import-json").addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (parsed && parsed.provinces && parsed.officers) {
            this.state = this.migrateSaveState(parsed);
            saveGameSlot("auto", this.state);
            this.closeSheet(true);
            this.renderAll();
            this.showToast("JSONセーブデータを復元しました！");
          } else {
            this.showToast("無効なセーブデータ形式です。", true);
          }
        } catch {
          this.showToast("JSONファイルの読み込みに失敗しました。", true);
        }
      };
      reader.readAsText(file);
    });

    document.getElementById("btn-new-game").addEventListener("click", () => {
      this.state = createInitialState();
      saveGameSlot("auto", this.state);
      this.closeSheet(true);
      this.renderAll();
      this.showToast("1551年1月より新規開始しました");
    });
  }

  buildResourceHeroHtml(title, rowsHtml) {
    return `
      <div class="resource-hero-box">
        <div class="res-hero-title">⚡ ${title}</div>
        <div class="res-hero-grid">${rowsHtml}</div>
      </div>
    `;
  }

  buildResCell(label, beforeVal, afterVal, diffStr, isWarn = false) {
    return `
      <div class="res-cell ${isWarn ? "res-warn" : ""}">
        <span class="res-lbl">${label}</span>
        <div class="res-val">${beforeVal} <span class="res-arrow">➔</span> <b>${afterVal}</b></div>
        <span class="res-diff">${diffStr}</span>
      </div>
    `;
  }

  checkApOrWarn() {
    if (this.state.ap <= 0) {
      this.showToast("今月の労力を使い果たしました！左上の「» 翌月」を押してください。", true);
      return false;
    }
    return true;
  }
}

window.addEventListener("DOMContentLoaded", () => {
  new NobunagaMobileApp();
});
