// ============================================================
// 信長の野望 - 戦国群雄伝 スマホ縦画面UIコントローラ
// 3層レイアウト + 5タブ切替 + ボトムシート + 8x8合戦画面
// ============================================================

import {
  MAX_CASTLE,
  MAX_FORT,
  BATTLE_SIZE,
  MAX_ROUNDS,
  COURT_RANKS,
  COLOR_MAP,
} from "./data.js";

import {
  createInitialState,
  appendLog,
  getOffStat,
  getEffectiveBuyu,
  getMaxMineLv,
  getMaxPortLv,
  getMaxKokudaka,
  getMaxTown,
  getMaxCulture,
  getMaxPopCap,
  getTotalSoldiers,
  getBestPolOfficer,
  getAttackDirection,
  getCastleGradeInfo,
  getCurrentRankData,
  cmdRecruit,
  cmdTrain,
  cmdArms,
  cmdInvestLandTown,
  cmdInvestCulture,
  cmdFloodAndAlms,
  cmdRepairCastle,
  cmdExpandCastle,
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
  createBattleState,
  getBattleCurrentUnit,
  findBattleUnitAt,
  getValidTargetsForAction,
  battleSelectDeployUnit,
  battleCycleDeployFormation,
  battleStartFromDeployment,
  battleClickCell,
  battleCycleFormation,
  battleUnitWait,
  battleRetreat,
  battleStepAiTurn,
  applyBattleOutcomeToWorld,
  beginNextTurn,
  continueAiTurnLoop,
  finalizeNextTurn,
} from "./engine.js";

import {
  saveGameSlot,
  loadGameSlot,
  getAllSaveSlots,
  exportSaveJson,
} from "./storage.js";

class NobunagaMobileApp {
  constructor() {
    this.state = this.loadInitialOrAutosave();
    this.activeTab = "map"; // map | provinces | officers | factions | turn
    this.provFilter = "oda"; // oda | front | all
    this.offFilter = "oda"; // oda | ronin | all
    this.offSort = "統率";
    this.offQuery = "";
    this.battle = null;
    this.aiTimer = null;

    this.bindGlobalEvents();
    this.renderAll();
  }

  loadInitialOrAutosave() {
    const auto = loadGameSlot("auto");
    if (auto && auto.state && auto.state.provinces) {
      return auto.state;
    }
    const init = createInitialState();
    saveGameSlot("auto", init);
    return init;
  }

  bindGlobalEvents() {
    // 下部タブ切替
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.activeTab = btn.dataset.tab;
        this.renderAll();
      });
    });

    // ヘッダーのセーブ・ロードボタン
    document.getElementById("btn-system-menu").addEventListener("click", () => {
      this.openSystemSheet();
    });

    // ボトムシート背景タップで閉じる
    document.getElementById("sheet-backdrop").addEventListener("click", () => {
      if (!this.sheetLocked) {
        this.closeSheet();
      }
    });

    document.getElementById("sheet-close-btn").addEventListener("click", () => {
      if (!this.sheetLocked) {
        this.closeSheet();
      }
    });
  }

  // ----------------------------------------------------------
  // トースト・通知モーダル
  // ----------------------------------------------------------
  showToast(msg, isWarn = false) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.className = isWarn ? "toast show warn" : "toast show";
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      el.className = "toast";
    }, 3200);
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

  // ----------------------------------------------------------
  // 全体再描画
  // ----------------------------------------------------------
  renderAll() {
    this.renderHeader();
    this.renderTabs();

    if (this.battle) {
      document.getElementById("strategy-view").style.display = "none";
      document.getElementById("bottom-tab-bar").style.display = "none";
      document.getElementById("battle-view").style.display = "flex";
      this.renderBattleView();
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
    const rData = getCurrentRankData(s);
    const age = getOffStat(s, st.名前).age;

    document.getElementById("hdr-date").textContent = `${s.year}年${s.month}月`;
    document.getElementById("hdr-merchant").textContent = s.merchantPresent
      ? `商人来訪(米${s.riceRate.toFixed(1)}金)`
      : "商人不在";
    document.getElementById("hdr-merchant").className = s.merchantPresent
      ? "badge badge-gold"
      : "badge badge-muted";
    document.getElementById("hdr-ap").textContent = `AP ${s.ap}`;
    document.getElementById(
      "hdr-daimyo"
    ).textContent = `【${rData.title}】${st.名前}(${age}歳/Lv.${st.Lv}) 統${st.統率} 武${st.武勇} 政${st.政道}`;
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
    } else if (this.activeTab === "provinces") {
      this.renderProvincesTab(container);
    } else if (this.activeTab === "officers") {
      this.renderOfficersTab(container);
    } else if (this.activeTab === "factions") {
      this.renderFactionsTab(container);
    } else if (this.activeTab === "turn") {
      this.renderTurnTab(container);
    }
  }

  // ----------------------------------------------------------
  // タブ1: 戦略マップ + 選択領国カード & コマンドデッキ
  // ----------------------------------------------------------
  renderMapTab(container) {
    const s = this.state;
    const p = s.provinces[s.selectedPid];
    const isOda = p.owner === "織田";
    const cInfo = getCastleGradeInfo(p.defense, p.fort);
    const maxK = getMaxKokudaka(p);
    const maxT = getMaxTown(p);
    const maxC = getMaxCulture(p);
    const maxM = getMaxMineLv(p);
    const maxP = getMaxPortLv(p);
    const facList = [
      ...(p.mine > 0 ? [`金山Lv${p.mine}/${maxM}`] : []),
      ...(p.port > 0 ? [`港湾Lv${p.port}/${maxP}`] : []),
    ];

    container.innerHTML = `
      <div class="map-toolbar">
        <div class="seg-group">
          <button class="seg-btn ${s.mapViewMode === "military" ? "active" : ""}" data-mmode="military">勢力図</button>
          <button class="seg-btn ${s.mapViewMode === "economy" ? "active" : ""}" data-mmode="economy">経済・人口</button>
          <button class="seg-btn ${s.mapViewMode === "defense" ? "active" : ""}" data-mmode="defense">防備・文化</button>
        </div>
        <div class="ally-pill">同盟: ${s.alliances.length ? s.alliances.join("・") : "なし"}</div>
      </div>

      <div class="map-card">
        ${this.buildJapanSvgMap()}
      </div>

      <div class="prov-detail-card">
        <div class="prov-header-row">
          <div>
            <span class="prov-badge" style="background:${COLOR_MAP[p.owner] || "#ccc"}">${p.owner}家</span>
            <strong class="prov-title">${s.selectedPid}.${p.name}</strong>
            <span class="prov-daimyo">大名:${p.daimyo}</span>
          </div>
          <div class="prov-nav-btns">
            <button class="mini-nav-btn" id="btn-prev-prov">◀前国</button>
            <button class="mini-nav-btn" id="btn-next-prov">次国▶</button>
          </div>
        </div>

        <div class="stat-grid-3">
          <div class="stat-cell"><span>人口</span><b>${p.pop.toLocaleString()}</b><small>上限${getMaxPopCap(p).toLocaleString()}</small></div>
          <div class="stat-cell"><span>石高</span><b>${p.kokudaka}</b><small>上限${maxK}</small></div>
          <div class="stat-cell"><span>商業</span><b>${p.town}</b><small>上限${maxT}</small></div>
          <div class="stat-cell"><span>国庫金</span><b>${p.gold.toLocaleString()}</b><small>特産:${facList.join("/") || "なし"}</small></div>
          <div class="stat-cell"><span>兵糧</span><b>${p.rice.toLocaleString()}</b><small>治水${p.flood} / 民忠${p.loyalty}</small></div>
          <div class="stat-cell"><span>城塞/文化</span><b>${cInfo.tileLabel}${p.defense}</b><small>砦${p.fort}基 / 文${p.culture}/${maxC}</small></div>
        </div>

        <div class="troop-bar">
          <span><b>総兵力 ${getTotalSoldiers(p).toLocaleString()}名</b> (足${p.ash} 騎${p.cav} 鉄${p.gun} 鉄騎${p.drg})</span>
          <span>練${p.tr} / 武${p.ar}</span>
        </div>

        <div class="officer-strip">
          <div><b>家臣(${p.officers.length}):</b> ${p.officers.join("、") || "なし"}</div>
          <div><b>浪人(${p.ronin.length}):</b> ${p.ronin.join("、") || "なし"} | <b>街道:</b> ${p.adj.map((a) => s.provinces[a].name).join("・")}</div>
        </div>

        <div class="cmd-grid">
          <button class="cmd-btn cmd-war" id="cmd-march" ${!isOda ? "disabled" : ""}>⚔ 出陣・合戦</button>
          <button class="cmd-btn cmd-mil" id="cmd-mil" ${!isOda ? "disabled" : ""}>🛡 軍備・徴兵</button>
          <button class="cmd-btn cmd-dom" id="cmd-dom" ${!isOda ? "disabled" : ""}>🌾 開墾・商文</button>
          <button class="cmd-btn cmd-dom" id="cmd-flood" ${!isOda ? "disabled" : ""}>💧 治水・施し</button>
          <button class="cmd-btn cmd-bld" id="cmd-castle" ${!isOda ? "disabled" : ""}>🏯 城郭・砦</button>
          <button class="cmd-btn cmd-bld" id="cmd-res" ${!isOda || (p.mine === 0 && p.port === 0) ? "disabled" : ""}>⛏ 金山・港湾</button>
          <button class="cmd-btn cmd-hr" id="cmd-ronin" ${!isOda || p.ronin.length === 0 ? "disabled" : ""}>📜 浪人登用</button>
          <button class="cmd-btn cmd-hr" id="cmd-trans-off" ${!isOda || p.officers.length <= 1 ? "disabled" : ""}>🐎 武将異動</button>
          <button class="cmd-btn cmd-dip" id="cmd-dip">👑 外交・朝廷</button>
          <button class="cmd-btn cmd-nin" id="cmd-nin" ${isOda ? "disabled" : ""}>🥷 諜報調略</button>
          <button class="cmd-btn cmd-mer" id="cmd-mer" ${!isOda || !s.merchantPresent ? "disabled" : ""}>⚖ 商人取引</button>
          <button class="cmd-btn cmd-trn" id="cmd-trn" ${!isOda ? "disabled" : ""}>📦 物資輸送</button>
        </div>
      </div>
    `;

    // マップモード切替
    container.querySelectorAll("[data-mmode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        s.mapViewMode = btn.dataset.mmode;
        this.renderAll();
      });
    });

    // マップの領国タップ
    container.querySelectorAll("[data-pid]").forEach((el) => {
      el.addEventListener("click", () => {
        s.selectedPid = Number(el.dataset.pid);
        this.renderAll();
      });
    });

    // 前国・次国巡回
    document.getElementById("btn-prev-prov").addEventListener("click", () => {
      s.selectedPid = s.selectedPid <= 1 ? 20 : s.selectedPid - 1;
      this.renderAll();
    });
    document.getElementById("btn-next-prov").addEventListener("click", () => {
      s.selectedPid = s.selectedPid >= 20 ? 1 : s.selectedPid + 1;
      this.renderAll();
    });

    // コマンドボタン接続
    document.getElementById("cmd-march").addEventListener("click", () => this.openMarchSheet());
    document.getElementById("cmd-mil").addEventListener("click", () => this.openMilitarySheet());
    document.getElementById("cmd-dom").addEventListener("click", () => this.openCultivateSheet());
    document.getElementById("cmd-flood").addEventListener("click", () => this.openFloodSheet());
    document.getElementById("cmd-castle").addEventListener("click", () => this.openCastleSheet());
    document.getElementById("cmd-res").addEventListener("click", () => this.openResourceSheet());
    document.getElementById("cmd-ronin").addEventListener("click", () => this.openRoninSheet());
    document.getElementById("cmd-trans-off").addEventListener("click", () => this.openTransferOfficerSheet());
    document.getElementById("cmd-dip").addEventListener("click", () => this.openDiplomacySheet());
    document.getElementById("cmd-nin").addEventListener("click", () => this.openNinjaSheet());
    document.getElementById("cmd-mer").addEventListener("click", () => this.openMerchantSheet());
    document.getElementById("cmd-trn").addEventListener("click", () => this.openTransportSheet());
  }

  buildJapanSvgMap() {
    const s = this.state;
    const provs = s.provinces;
    let svg = `<svg viewBox="0 0 680 520" class="japan-svg" xmlns="http://www.w3.org/2000/svg">`;

    // 背景海域・周辺陸地シルエット（NobunagaB.py 忠実再現）
    svg += `<rect x="0" y="0" width="680" height="520" fill="#0D1F2D"/>`;
    svg += `<polygon points="0,200 72,212 62,265 15,275 0,275" fill="#1E2B33" stroke="#37474F" stroke-width="2"/>`;
    svg += `<polygon points="35,425 84,448 102,402 150,404 142,458 184,482 132,515 45,505" fill="#1E2B38" stroke="#37474F" stroke-width="2"/>`;
    svg += `<polygon points="8,358 26,350 22,385 5,380" fill="#1E2B33" stroke="#37474F" stroke-width="1"/>`;
    svg += `<polygon points="0,400 24,410 30,485 0,500" fill="#1E2B33" stroke="#37474F" stroke-width="2"/>`;
    svg += `<polygon points="574,14 680,0 680,275 638,228 592,136 592,80" fill="#1E2B33" stroke="#37474F" stroke-width="2"/>`;
    svg += `<polygon points="405,15 448,8 438,34 400,32" fill="#263840" stroke="#455A64" stroke-width="2"/>`;
    svg += `<text x="424" y="24" text-anchor="middle" font-size="11" font-weight="bold" fill="#90A4AE">佐渡</text>`;

    // 各国ポリゴン
    for (const [pidStr, p] of Object.entries(provs)) {
      const pid = Number(pidStr);
      const bgCol = COLOR_MAP[p.owner] || "#ECEFF1";
      const isSel = pid === s.selectedPid;
      const pts = p.poly.map((pt) => pt.join(",")).join(" ");
      svg += `<polygon points="${pts}" fill="${bgCol}" stroke="${isSel ? "#FFD600" : "#263238"}" stroke-width="${
        isSel ? 3.5 : 1.2
      }" data-pid="${pid}" class="map-poly"/>`;
    }

    // 琵琶湖・浜名湖・大河・山脈・富士山
    svg += `<polygon points="138,242 152,238 155,268 142,290 134,272" fill="#0B1924" stroke="#29B6F6" stroke-width="1"/>`;
    svg += `<ellipse cx="358" cy="373" rx="6" ry="7" fill="#0B1924" stroke="#29B6F6" stroke-width="1"/>`;
    svg += `<path d="M 375 170 Q 398 114 474 52" fill="none" stroke="#29B6F6" stroke-width="2"/>`;
    svg += `<path d="M 492 146 Q 554 214 615 246" fill="none" stroke="#29B6F6" stroke-width="2"/>`;
    svg += `<path d="M 322 228 Q 270 270 232 328" fill="none" stroke="#29B6F6" stroke-width="2"/>`;

    for (const [mx, my] of [
      [318, 166],
      [324, 190],
      [394, 190],
      [400, 224],
      [402, 262],
    ]) {
      svg += `<polygon points="${mx - 6},${my + 5} ${mx},${my - 5} ${mx + 6},${my + 5}" fill="#5D4037" stroke="#3E2723"/>`;
    }
    svg += `<polygon points="456,302 468,282 480,302" fill="#FFFFFF" stroke="#37474F" stroke-width="1"/>`;
    svg += `<text x="468" y="312" text-anchor="middle" font-size="9" font-weight="bold" fill="#1A237E">富士山</text>`;
    svg += `<text x="132" y="70" text-anchor="middle" font-size="14" font-weight="bold" fill="#375A7F">【 日 本 海 】</text>`;
    svg += `<text x="336" y="485" text-anchor="middle" font-size="14" font-weight="bold" fill="#375A7F">【 太 平 洋 】</text>`;

    // 隣接街道破線
    for (const [pidStr, p] of Object.entries(provs)) {
      const pid = Number(pidStr);
      const [cx1, cy1] = p.center;
      for (const adjId of p.adj) {
        if (adjId > pid) {
          const [cx2, cy2] = provs[adjId].center;
          svg += `<line x1="${cx1}" y1="${cy1}" x2="${cx2}" y2="${cy2}" stroke="#4E342E" stroke-width="1.2" stroke-dasharray="4,3"/>`;
        }
      }
    }

    // 領国ラベルボックス
    for (const [pidStr, p] of Object.entries(provs)) {
      const pid = Number(pidStr);
      const [cx, cy] = p.center;
      const isSel = pid === s.selectedPid;
      const facSym = (p.mine > 0 ? `金${p.mine}` : "") + (p.port > 0 ? `港${p.port}` : "");
      let subTxt, subCol;
      if (s.mapViewMode === "military") {
        subTxt = `兵${getTotalSoldiers(p)} 武${p.officers.length}`;
        subCol = "#80D8FF";
      } else if (s.mapViewMode === "economy") {
        subTxt = `石${p.kokudaka} 人${Math.floor(p.pop / 10000)}万`;
        subCol = "#FFD54F";
      } else {
        subTxt = `城${p.defense} 文${p.culture}`;
        subCol = "#A5D6A7";
      }

      svg += `<g data-pid="${pid}" class="map-node">`;
      svg += `<rect x="${cx - 38}" y="${cy - 21}" width="76" height="42" rx="4" fill="${
        isSel ? "#263238" : "#111A22"
      }" fill-opacity="0.92" stroke="${isSel ? "#FFD600" : "#546E7A"}" stroke-width="${
        isSel ? 2.5 : 1.2
      }"/>`;
      svg += `<text x="${cx}" y="${cy - 8}" text-anchor="middle" font-size="10.5" font-weight="bold" fill="#FFFFFF">${pid}.${p.name}</text>`;
      svg += `<text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="9" fill="#B0BEC5">${p.daimyo.slice(
        0,
        4
      )} ${facSym}</text>`;
      svg += `<text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="9.5" font-weight="bold" fill="${subCol}">${subTxt}</text>`;
      svg += `</g>`;
    }

    svg += `</svg>`;
    return svg;
  }

  // ----------------------------------------------------------
  // タブ2: 領国一覧
  // ----------------------------------------------------------
  renderProvincesTab(container) {
    const s = this.state;
    const allList = Object.entries(s.provinces).map(([id, p]) => ({ id: Number(id), ...p }));
    const filtered = allList.filter((p) => {
      if (this.provFilter === "oda") return p.owner === "織田";
      if (this.provFilter === "front") {
        return p.owner === "織田" && p.adj.some((a) => s.provinces[a].owner !== "織田");
      }
      return true;
    });

    container.innerHTML = `
      <div class="list-toolbar">
        <div class="seg-group">
          <button class="seg-btn ${this.provFilter === "oda" ? "active" : ""}" data-pf="oda">織田領 (${
      allList.filter((p) => p.owner === "織田").length
    })</button>
          <button class="seg-btn ${this.provFilter === "front" ? "active" : ""}" data-pf="front">前線拠点</button>
          <button class="seg-btn ${this.provFilter === "all" ? "active" : ""}" data-pf="all">全20か国</button>
        </div>
      </div>
      <div class="scroll-list">
        ${filtered
          .map((p) => {
            const cInfo = getCastleGradeInfo(p.defense, p.fort);
            return `
            <div class="list-card ${p.id === s.selectedPid ? "selected-card" : ""}" data-select-pid="${p.id}">
              <div class="list-card-top">
                <div>
                  <span class="prov-badge" style="background:${COLOR_MAP[p.owner] || "#ccc"}">${p.owner}</span>
                  <strong>${p.id}.${p.name}</strong> <small>(${p.daimyo})</small>
                </div>
                <span class="pill-stat">兵 ${getTotalSoldiers(p).toLocaleString()}</span>
              </div>
              <div class="list-card-mid">
                <span>石高:${p.kokudaka}/${getMaxKokudaka(p)}</span>
                <span>商業:${p.town}/${getMaxTown(p)}</span>
                <span>文化:${p.culture}/${getMaxCulture(p)}</span>
                <span>${cInfo.tileLabel}:${p.defense} 砦${p.fort}</span>
              </div>
              <div class="list-card-bot">
                <span>金:${p.gold.toLocaleString()} / 糧:${p.rice.toLocaleString()} / 民忠:${p.loyalty}</span>
                <span>武将:${p.officers.length}名</span>
              </div>
            </div>
          `;
          })
          .join("")}
      </div>
    `;

    container.querySelectorAll("[data-pf]").forEach((b) => {
      b.addEventListener("click", () => {
        this.provFilter = b.dataset.pf;
        this.renderAll();
      });
    });

    container.querySelectorAll("[data-select-pid]").forEach((card) => {
      card.addEventListener("click", () => {
        s.selectedPid = Number(card.dataset.selectPid);
        this.activeTab = "map";
        this.renderAll();
      });
    });
  }

  // ----------------------------------------------------------
  // タブ3: 武将名鑑 (全186名検索・ソート)
  // ----------------------------------------------------------
  renderOfficersTab(container) {
    const s = this.state;
    const rows = [];
    for (const [pidStr, p] of Object.entries(s.provinces)) {
      const pid = Number(pidStr);
      for (const off of p.officers) {
        rows.push({ name: off, pid, provName: p.name, owner: p.owner, status: "現役", stat: getOffStat(s, off) });
      }
      for (const ron of p.ronin) {
        rows.push({ name: ron, pid, provName: p.name, owner: p.owner, status: "浪人", stat: getOffStat(s, ron) });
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
        return b.stat[this.offSort] - a.stat[this.offSort];
      });

    container.innerHTML = `
      <div class="list-toolbar col-toolbar">
        <div class="seg-group">
          <button class="seg-btn ${this.offFilter === "oda" ? "active" : ""}" data-of="oda">織田家臣</button>
          <button class="seg-btn ${this.offFilter === "ronin" ? "active" : ""}" data-of="ronin">在野浪人</button>
          <button class="seg-btn ${this.offFilter === "all" ? "active" : ""}" data-of="all">全国現役</button>
        </div>
        <div class="filter-row">
          <input type="search" id="off-search-input" class="search-input" placeholder="武将名・国名で検索..." value="${this.escapeHtml(
            this.offQuery
          )}"/>
          <select id="off-sort-select" class="sort-select">
            <option value="統率" ${this.offSort === "統率" ? "selected" : ""}>統率順</option>
            <option value="武勇" ${this.offSort === "武勇" ? "selected" : ""}>武勇順</option>
            <option value="知略" ${this.offSort === "知略" ? "selected" : ""}>知略順</option>
            <option value="政道" ${this.offSort === "政道" ? "selected" : ""}>政道順</option>
            <option value="蛮勇" ${this.offSort === "蛮勇" ? "selected" : ""}>蛮勇順</option>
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
                  r.status === "浪人" ? "#CFD8DC" : COLOR_MAP[r.owner] || "#ccc"
                }">${r.status === "浪人" ? "浪人" : r.owner}</span>
                <strong>${r.name}</strong> <small>(${r.stat.age}歳 / ${r.provName})</small>
              </div>
              <small class="eff-buyu">実効武:${getEffectiveBuyu(s, r.name)}</small>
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
        this.activeTab = "map";
        this.renderAll();
      });
    });
  }

  // ----------------------------------------------------------
  // タブ4: 天下情勢・朝廷官位・外交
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

    container.innerHTML = `
      <div class="scroll-list">
        <div class="info-banner-card">
          <div><b>現在官位:</b> 【${rData.title}】 (Lv.${rData.lv}/7)</div>
          <div class="small-note">内政・訓練効率 +${Math.round(
            (rData.eff_bonus - 1.0) * 100
          )}% | 外交・敵将仕官率 +${Math.round(rData.dip_bonus * 100)}%</div>
          <div class="small-note">同盟国: ${s.alliances.length ? s.alliances.join("・") : "なし"}</div>
          <button class="btn-primary full-w mt-6" id="btn-open-dip-from-tab">👑 朝廷叙任・同盟・降伏勧告を開く</button>
        </div>

        <h3 class="section-heading">天下大名 勢力番付</h3>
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

    document.getElementById("btn-open-dip-from-tab").addEventListener("click", () => {
      this.openDiplomacySheet();
    });
  }

  // ----------------------------------------------------------
  // タブ5: 月次進行・戦国史ログ
  // ----------------------------------------------------------
  renderTurnTab(container) {
    const s = this.state;
    const odaLands = Object.entries(s.provinces)
      .map(([id, p]) => ({ id: Number(id), ...p }))
      .filter((p) => p.owner === "織田");

    container.innerHTML = `
      <div class="turn-panel">
        <button class="btn-next-month" id="btn-advance-month">
          ▶ 翌月へ進める（${s.year}年${s.month}月 終了）
          <small>敵大名軍大攻勢・月次収支・収穫・朝廷叙任判定</small>
        </button>

        <div class="ap-breakdown">
          <b>今月の行動力(AP): 残り ${s.ap} 回</b>
          <div class="small-note">織田領 ${odaLands.length}か国 / 現役家臣計 ${odaLands.reduce(
      (a, p) => a + p.officers.length,
      0
    )}名</div>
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

  // ----------------------------------------------------------
  // 翌月進行フロー（防衛迎撃戦の割り込み対応）
  // ----------------------------------------------------------
  triggerNextTurn() {
    const res = beginNextTurn(this.state);
    this.handleTurnStepResult(res);
  }

  handleTurnStepResult(res) {
    if (res.status === "DEFENSE_REQUIRED") {
      const ev = res.defenseEvent;
      this.openDefenseFormationSheet(ev);
      return;
    }

    // TURN_COMPLETE
    saveGameSlot("auto", this.state);
    this.renderAll();

    const messages = [];
    if (res.aiReports.length > 0) {
      messages.push("【月次戦国情勢報告】\n" + res.aiReports.join("\n"));
    }
    if (res.promoMsg) {
      messages.push(res.promoMsg);
    }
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
        `天下静謐！\n【${title}】織田信長は日ノ本全土統一を成し遂げました！`,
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
      this.showToast(`${this.state.year}年${this.state.month}月になりました（AP:${this.state.ap}）`);
    }
  }

  // ----------------------------------------------------------
  // システムメニュー（セーブ・ロード・JSON出力・新規開始）
  // ----------------------------------------------------------
  openSystemSheet() {
    const slots = getAllSaveSlots();
    this.openSheet(
      "💾 セーブ・ロード・設定",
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
          this.state = loaded.state;
          this.closeSheet(true);
          this.renderAll();
          this.showToast("セーブデータを読み込みました");
        }
      });
    });

    document.getElementById("btn-export-json").addEventListener("click", () => {
      exportSaveJson(this.state);
    });

    document.getElementById("btn-new-game").addEventListener("click", () => {
      this.state = createInitialState();
      saveGameSlot("auto", this.state);
      this.closeSheet(true);
      this.renderAll();
      this.showToast("1551年1月より新規開始しました");
    });
  }

  // ----------------------------------------------------------
  // 各コマンド用 ボトムシートUI
  // ----------------------------------------------------------
  checkApOrWarn() {
    if (this.state.ap <= 0) {
      this.showToast("今月の行動力(AP)を使い果たしました！「翌月へ進める」を実行してください。", true);
      return false;
    }
    return true;
  }

  openMilitarySheet() {
    if (!this.checkApOrWarn()) return;
    const s = this.state;
    const p = s.provinces[s.selectedPid];
    const gunGc = p.culture >= 70 ? 3 : 4;
    const drgGc = p.culture >= 70 ? 5 : 6;
    const popLimit = Math.max(0, Math.min(p.pop - 15000, Math.floor(p.pop / 8), 500 * s.ap));

    const maxAsh = Math.min(p.gold, p.rice, popLimit);
    const maxCav = Math.min(Math.floor(p.gold / 3), Math.floor(p.rice / 2), popLimit);
    const maxGun = Math.min(Math.floor(p.gold / gunGc), p.rice, popLimit);
    const maxDrg = Math.min(Math.floor(p.gold / drgGc), Math.floor(p.rice / 2), popLimit);
    const maxTrR = Math.min(300 * s.ap, p.rice);
    const maxArG = Math.min(300 * s.ap, p.gold);

    this.openSheet(
      `🛡 ${p.name} - 軍備・一括徴兵 (残りAP:${s.ap})`,
      `
      <div class="sheet-note">
        金:${p.gold.toLocaleString()} | 糧:${p.rice.toLocaleString()} | 練度:${p.tr} | 武装:${p.ar} | 民忠:${p.loyalty}<br>
        ${p.culture >= 70 ? "★文化70以上: 鉄砲・鉄騎割引適用中" : `文化${p.culture}/70で鉄砲・鉄騎割引`}
      </div>

      <div class="form-block">
        <label><b>一括徴兵</b> (500名ごとに1AP消費 / 徴兵可能上限:${popLimit}名)</label>
        <div class="inline-row">
          <select id="mil-utype" class="form-select">
            <option value="足軽" data-max="${maxAsh}">足軽 (金1/糧1 | 最大${maxAsh})</option>
            <option value="騎馬" data-max="${maxCav}">騎馬 (金3/糧2 | 最大${maxCav})</option>
            <option value="鉄砲" data-max="${maxGun}">鉄砲 (金${gunGc}/糧1 | 最大${maxGun})</option>
            <option value="鉄騎" data-max="${maxDrg}">★鉄騎 (金${drgGc}/糧2 | 最大${maxDrg})</option>
          </select>
          <input type="number" id="mil-cnt" class="form-input" min="1" max="${maxAsh}" value="${Math.min(200, maxAsh)}"/>
        </div>
        <button class="btn-primary full-w mt-6" id="btn-exec-recruit" ${popLimit <= 0 ? "disabled" : ""}>徴兵を実行</button>
      </div>

      <div class="form-block">
        <label><b>一括軍事教練</b> (兵糧300毎に1AP / 練度 ${p.tr}/100)</label>
        <div class="inline-row">
          <input type="number" id="mil-train-r" class="form-input" min="20" max="${maxTrR}" value="${Math.min(300, maxTrR)}"/>
          <button class="btn-secondary" id="btn-exec-train" ${p.tr >= 100 || maxTrR < 20 ? "disabled" : ""}>教練実行</button>
        </div>
      </div>

      <div class="form-block">
        <label><b>一括武具調達</b> (金300毎に1AP / 武装 ${p.ar}/100)</label>
        <div class="inline-row">
          <input type="number" id="mil-arms-g" class="form-input" min="20" max="${maxArG}" value="${Math.min(300, maxArG)}"/>
          <button class="btn-secondary" id="btn-exec-arms" ${p.ar >= 100 || maxArG < 20 ? "disabled" : ""}>調達実行</button>
        </div>
      </div>
      `
    );

    const selType = document.getElementById("mil-utype");
    const inpCnt = document.getElementById("mil-cnt");
    selType.addEventListener("change", () => {
      const m = Number(selType.selectedOptions[0].dataset.max);
      inpCnt.max = m;
      inpCnt.value = Math.min(200, m);
    });

    document.getElementById("btn-exec-recruit").addEventListener("click", () => {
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

  openCultivateSheet() {
    if (!this.checkApOrWarn()) return;
    const s = this.state;
    const p = s.provinces[s.selectedPid];
    const [bestOff, polVal] = getBestPolOfficer(s, p);
    const maxInv = Math.min(300 * s.ap, p.gold);

    this.openSheet(
      `🌾 ${p.name} - 開墾・商業・文化振興`,
      `
      <div class="sheet-note">
        奉行:【${bestOff}】(政道:${polVal}) | 残りAP:${s.ap} | 金:${p.gold.toLocaleString()}<br>
        石高:${p.kokudaka}/${getMaxKokudaka(p)} | 商業:${p.town}/${getMaxTown(p)} | 文化:${p.culture}/${getMaxCulture(p)}
      </div>

      <div class="form-block">
        <label><b>開墾・楽市一括投資</b> (金300毎1AP → 石高・商業・人口UP)</label>
        <div class="inline-row">
          <input type="number" id="dom-land-inv" class="form-input" min="20" max="${maxInv}" value="${Math.min(300, maxInv)}"/>
          <button class="btn-primary" id="btn-exec-land" ${maxInv < 20 ? "disabled" : ""}>投資実行</button>
        </div>
      </div>

      <div class="form-block">
        <label><b>文化・茶の湯一括振興</b> (金300毎1AP → 文化&各上限拡張)</label>
        <div class="inline-row">
          <input type="number" id="dom-cul-inv" class="form-input" min="50" max="${maxInv}" value="${Math.min(300, maxInv)}"/>
          <button class="btn-secondary" id="btn-exec-cul" ${maxInv < 50 ? "disabled" : ""}>振興実行</button>
        </div>
      </div>
      `
    );

    document.getElementById("btn-exec-land").addEventListener("click", () => {
      const res = cmdInvestLandTown(s, s.selectedPid, Number(document.getElementById("dom-land-inv").value));
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showToast(res.msg);
    });

    document.getElementById("btn-exec-cul").addEventListener("click", () => {
      const res = cmdInvestCulture(s, s.selectedPid, Number(document.getElementById("dom-cul-inv").value));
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
      `💧 ${p.name} - 治水・施し (残りAP:${s.ap})`,
      `
      <div class="sheet-note">治水:${p.flood}/100 | 民忠:${p.loyalty}/100 | 金:${p.gold.toLocaleString()}</div>
      <div class="form-block">
        <label>投入金 (金250毎に1AP消費 / 治水・民忠・人口向上)</label>
        <div class="inline-row">
          <input type="number" id="flood-inv" class="form-input" min="20" max="${maxInv}" value="${Math.min(250, maxInv)}"/>
          <button class="btn-primary" id="btn-exec-flood" ${maxInv < 20 ? "disabled" : ""}>実行</button>
        </div>
      </div>
      `
    );

    document.getElementById("btn-exec-flood").addEventListener("click", () => {
      const res = cmdFloodAndAlms(s, s.selectedPid, Number(document.getElementById("flood-inv").value));
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showToast(res.msg);
    });
  }

  openCastleSheet() {
    if (!this.checkApOrWarn()) return;
    const s = this.state;
    const p = s.provinces[s.selectedPid];
    const cInfo = getCastleGradeInfo(p.defense, p.fort);
    const maxG = Math.min(300 * s.ap, p.gold);
    const maxF = Math.min(MAX_FORT - p.fort, s.ap, Math.floor(p.gold / 350), Math.floor(p.rice / 200));

    this.openSheet(
      `🏯 ${p.name} - 城郭・砦普請 (残りAP:${s.ap})`,
      `
      <div class="sheet-note">
        ${cInfo.gradeName} (城壁:${p.defense}/${p.max_def} | 砦:${p.fort}/${MAX_FORT}基)<br>
        戦場被害軽減: -${cInfo.cutPct}% | 接敵迎撃: 約${cInfo.barrage}
      </div>

      <div class="form-block">
        <label><b>一括城壁修復</b> (金300毎に1AP消費)</label>
        <div class="inline-row">
          <input type="number" id="cas-rep-inv" class="form-input" min="20" max="${maxG}" value="${Math.min(300, maxG)}"/>
          <button class="btn-secondary" id="btn-exec-rep" ${p.defense >= p.max_def || maxG < 20 ? "disabled" : ""}>修復</button>
        </div>
      </div>

      <div class="form-block">
        <label><b>一括巨城拡張</b> (金300毎に1AP消費 / 上限${MAX_CASTLE})</label>
        <div class="inline-row">
          <input type="number" id="cas-exp-inv" class="form-input" min="50" max="${maxG}" value="${Math.min(300, maxG)}"/>
          <button class="btn-secondary" id="btn-exec-exp" ${p.max_def >= MAX_CASTLE || maxG < 50 ? "disabled" : ""}>拡張</button>
        </div>
      </div>

      <div class="form-block">
        <label><b>出丸砦一括築造</b> (1基:金350/糧200/1AP [最大${maxF}基])</label>
        <div class="inline-row">
          <input type="number" id="cas-fort-cnt" class="form-input" min="1" max="${Math.max(1, maxF)}" value="1"/>
          <button class="btn-primary" id="btn-exec-fort" ${maxF <= 0 ? "disabled" : ""}>築造</button>
        </div>
      </div>
      `
    );

    document.getElementById("btn-exec-rep").addEventListener("click", () => {
      const res = cmdRepairCastle(s, s.selectedPid, Number(document.getElementById("cas-rep-inv").value));
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showToast(res.msg);
    });

    document.getElementById("btn-exec-exp").addEventListener("click", () => {
      const res = cmdExpandCastle(s, s.selectedPid, Number(document.getElementById("cas-exp-inv").value));
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showToast(res.msg);
    });

    document.getElementById("btn-exec-fort").addEventListener("click", () => {
      const res = cmdBuildFort(s, s.selectedPid, Number(document.getElementById("cas-fort-cnt").value));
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
      `⛏ ${p.name} - 金山・港湾開発 (残りAP:${s.ap})`,
      `
      <div class="sheet-note">金山:Lv${p.mine}/${maxM} | 港湾:Lv${p.port}/${maxP} (文化上昇で最大Lv50まで拡張)</div>
      <div class="form-block">
        <label><b>金山一括開発</b> (1Lv:金300 / 2Lv毎1AP [最大+${maxUpM}Lv])</label>
        <div class="inline-row">
          <input type="number" id="res-mine-cnt" class="form-input" min="1" max="${Math.max(1, maxUpM)}" value="1"/>
          <button class="btn-primary" id="btn-exec-mine" ${maxUpM <= 0 ? "disabled" : ""}>金山開発</button>
        </div>
      </div>
      <div class="form-block">
        <label><b>港湾一括拡張</b> (1Lv:金250 / 2Lv毎1AP [最大+${maxUpP}Lv])</label>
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

  openRoninSheet() {
    if (!this.checkApOrWarn()) return;
    const s = this.state;
    const p = s.provinces[s.selectedPid];
    this.openSheet(
      `📜 ${p.name} - 浪人登用 (支度金150 / 1AP)`,
      `
      <div class="sheet-note">国庫金: ${p.gold.toLocaleString()} | 残りAP: ${s.ap}</div>
      ${p.ronin
        .map((r) => {
          const st = getOffStat(s, r);
          return `
          <div class="slot-card">
            <div>
              <strong>${r}</strong> <small>(${st.age}歳)</small>
              <div class="small-note">統${st.統率} 武${st.武勇} 知${st.知略} 政${st.政道} 蛮${st.蛮勇}</div>
            </div>
            <button class="btn-sm btn-save" data-hire-ronin="${this.escapeHtml(r)}" ${
            p.gold < 150 ? "disabled" : ""
          }>登用</button>
          </div>
        `;
        })
        .join("")}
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
  }

  openTransferOfficerSheet() {
    if (!this.checkApOrWarn()) return;
    const s = this.state;
    const src = s.provinces[s.selectedPid];
    const myLands = Object.entries(s.provinces)
      .map(([id, p]) => ({ id: Number(id), name: p.name }))
      .filter((v) => s.provinces[v.id].owner === "織田" && v.id !== s.selectedPid);

    if (myLands.length === 0) {
      this.showToast("異動先となる他の織田領国がまだありません。", true);
      return;
    }

    this.openSheet(
      `🐎 ${src.name} - 武将異動 (1AP消費)`,
      `
      <div class="form-block">
        <label>異動させる武将（最低1名は残留）</label>
        <select id="tr-off-name" class="form-select full-w">
          ${src.officers
            .map((o) => {
              const st = getOffStat(s, o);
              return `<option value="${this.escapeHtml(o)}">${o} (${st.age}歳) 統${st.統率}/武${st.武勇}/知${st.知略}/政${st.政道}</option>`;
            })
            .join("")}
        </select>
      </div>
      <div class="form-block">
        <label>異動先の自領</label>
        <select id="tr-off-dst" class="form-select full-w">
          ${myLands.map((l) => `<option value="${l.id}">${l.id}.${l.name}</option>`).join("")}
        </select>
      </div>
      <button class="btn-primary full-w" id="btn-exec-tr-off">異動発令</button>
      `
    );

    document.getElementById("btn-exec-tr-off").addEventListener("click", () => {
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

  openDiplomacySheet() {
    if (!this.checkApOrWarn()) return;
    const s = this.state;
    const p = s.provinces[s.selectedPid];
    const rData = getCurrentRankData(s);
    const nextRank = COURT_RANKS[Math.min(COURT_RANKS.length - 1, s.courtRankIdx + 1)];
    const reqGold = 600 + s.courtRankIdx * 300;
    const isEnemy = p.owner !== "織田";
    const isAlly = s.alliances.includes(p.owner);

    this.openSheet(
      `👑 外交・朝廷叙任 (残りAP:${s.ap})`,
      `
      <div class="sheet-note">
        現官位:【${rData.title}】<br>
        選択国: ${p.name} (${p.owner}家 / 大名:${p.daimyo})
      </div>
      <div class="stack-btns">
        <button class="btn-primary full-w" id="btn-dip-court" ${
          s.courtRankIdx >= COURT_RANKS.length - 1 ? "disabled" : ""
        }>👑 朝廷献金・叙任奏請 (金${reqGold} → ${nextRank.title})</button>
        <button class="btn-secondary full-w" id="btn-dip-ally" ${
          !isEnemy || isAlly ? "disabled" : ""
        }>🤝 同盟締結 (金600 → ${p.daimyo}と不可侵条約)</button>
        <button class="btn-secondary full-w" id="btn-dip-break" ${
          !isAlly ? "disabled" : ""
        }>📜 同盟破棄 (${p.owner}家へ手切れ状送付)</button>
        <button class="btn-danger full-w" id="btn-dip-threat" ${
          !isEnemy ? "disabled" : ""
        }>⚔ 脅迫・降伏勧告 (${p.name}の無血開城を迫る)</button>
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
    this.openSheet(
      `🥷 ${p.name} - 諜報調略 (金150 / 1AP)`,
      `
      <div class="sheet-note">対象国: ${p.name} (${p.daimyo}) | 兵糧:${p.rice} | 城壁:${p.defense} | 民忠:${p.loyalty}</div>
      <div class="stack-btns">
        <button class="btn-danger full-w" id="btn-nin-arson">🔥 放火工作 (金150 → 兵糧庫・城壁・兵力破壊)</button>
        <button class="btn-secondary full-w" id="btn-nin-rumor">🗣 流言飛語 (金150 → 民忠激減・一揆誘発)</button>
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
    const maxBuy = Math.floor(p.gold / s.riceRate);

    this.openSheet(
      `⚖ 堺・博多商人取引 (1AP消費)`,
      `
      <div class="sheet-note">現在相場: 1石 = ${s.riceRate.toFixed(2)}金 | 金:${p.gold.toLocaleString()} | 兵糧:${p.rice.toLocaleString()}</div>
      <div class="form-block">
        <label><b>兵糧を買う</b> (最大 ${maxBuy}石)</label>
        <div class="inline-row">
          <input type="number" id="mer-buy-amt" class="form-input" min="10" max="${maxBuy}" value="${Math.min(500, maxBuy)}"/>
          <button class="btn-primary" id="btn-mer-buy" ${maxBuy < 10 ? "disabled" : ""}>購入</button>
        </div>
      </div>
      <div class="form-block">
        <label><b>兵糧を売る</b> (85%換金 / 最大 ${p.rice}石)</label>
        <div class="inline-row">
          <input type="number" id="mer-sell-amt" class="form-input" min="10" max="${p.rice}" value="${Math.min(500, p.rice)}"/>
          <button class="btn-secondary" id="btn-mer-sell" ${p.rice < 10 ? "disabled" : ""}>売却</button>
        </div>
      </div>
      <button class="btn-primary full-w mt-6" id="btn-mer-tea" ${p.gold < 300 ? "disabled" : ""}>🍵 名物茶器の購入 (金300 → 文化+12 & 文化上限+8)</button>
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
      `📦 ${src.name} - 物資輸送 (1AP消費)`,
      `
      <div class="form-block">
        <label>輸送先の隣接自領</label>
        <select id="trn-dst" class="form-select full-w">
          ${adjOda.map((id) => `<option value="${id}">${id}.${s.provinces[id].name}</option>`).join("")}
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
      <button class="btn-primary full-w" id="btn-exec-trn">輸送開始</button>
      `
    );

    document.getElementById("btn-exec-trn").addEventListener("click", () => {
      const res = cmdTransport(
        s,
        s.selectedPid,
        Number(document.getElementById("trn-dst").value),
        Number(document.getElementById("trn-gold").value),
        Number(document.getElementById("trn-rice").value)
      );
      if (!res.ok) return this.showToast(res.msg, true);
      this.closeSheet(true);
      this.renderAll();
      this.showToast(res.msg);
    });
  }

  // ----------------------------------------------------------
  // 出陣・5部隊編成シート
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

    const defaultTypes = ["足軽", src.drg > 0 ? "鉄騎" : "騎馬", "騎馬", "鉄砲", "足軽"];
    const u1A = Math.floor(src.ash / 2);
    const defaultCounts = [u1A, src.drg, src.cav, src.gun, Math.max(0, src.ash - u1A)];

    this.openSheet(
      `⚔ ${src.name} - 出陣軍団編成 (最大5部隊)`,
      `
      <div class="sheet-note">
        保有兵力: 足${src.ash} / 騎${src.cav} / 鉄${src.gun} / 鉄騎${src.drg} (計${getTotalSoldiers(src)}名)
      </div>
      <div class="form-block">
        <label>進軍先（隣接国）</label>
        <select id="march-dst" class="form-select full-w">
          ${targets
            .map((id) => {
              const dp = s.provinces[id];
              const dir = getAttackDirection(src, dp);
              return `<option value="${id}">${id}.${dp.name} (${dp.owner}家 / 兵${getTotalSoldiers(dp)} / ${dir.name})</option>`;
            })
            .join("")}
        </select>
      </div>

      ${[0, 1, 2, 3, 4]
        .map(
          (i) => `
        <div class="unit-cfg-row">
          <span class="u-idx">${i === 0 ? "★本陣" : `第${i + 1}隊`}</span>
          <select id="m-lead-${i}" class="form-select sm-sel">
            ${src.officers
              .map(
                (o, idx) =>
                  `<option value="${this.escapeHtml(o)}" ${
                    idx === i % src.officers.length ? "selected" : ""
                  }>${o}</option>`
              )
              .join("")}
          </select>
          <select id="m-type-${i}" class="form-select xs-sel">
            ${["足軽", "騎馬", "鉄砲", "鉄騎"]
              .map((t) => `<option value="${t}" ${t === defaultTypes[i] ? "selected" : ""}>${t}</option>`)
              .join("")}
          </select>
          <input type="number" id="m-cnt-${i}" class="form-input xs-inp" min="0" value="${Math.max(
            0,
            defaultCounts[i]
          )}"/>
        </div>
      `
        )
        .join("")}

      <div class="inline-row mt-6">
        <div class="half-col">
          <label>携帯金 (保有:${src.gold})</label>
          <input type="number" id="march-gold" class="form-input full-w" min="0" max="${src.gold}" value="${Math.floor(
      src.gold / 2
    )}"/>
        </div>
        <div class="half-col">
          <label>携帯米 (出撃兵以上 / 保有:${src.rice})</label>
          <input type="number" id="march-rice" class="form-input full-w" min="0" max="${src.rice}" value="${Math.floor(
      src.rice / 2
    )}"/>
        </div>
      </div>

      <button class="btn-danger full-w mt-8" id="btn-confirm-march">⚔ この5部隊編成で出陣！</button>
      `
    );

    document.getElementById("btn-confirm-march").addEventListener("click", () => {
      const dstPid = Number(document.getElementById("march-dst").value);
      const cg = Number(document.getElementById("march-gold").value);
      const cr = Number(document.getElementById("march-rice").value);
      const configs = [0, 1, 2, 3, 4].map((i) => {
        const utype = document.getElementById(`m-type-${i}`).value;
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
        this.battle = createBattleState(s, {
          srcPid: res.srcPid,
          dstPid: res.targetPid,
          playerConfigs: res.unitConfigs,
          carGold: res.cg,
          carRice: res.cr,
          isPlayerDefender: false,
          marchingLeaders: res.marchingLeaders,
        });
        this.renderAll();
        this.checkBattlePopupsAndAi();
      }
    });
  }

  // ----------------------------------------------------------
  // 防衛迎撃・5部隊編成シート（敵AI来襲時）
  // ----------------------------------------------------------
  openDefenseFormationSheet(ev) {
    const s = this.state;
    const base = s.provinces[ev.basePid];
    const target = s.provinces[ev.targetPid];
    const dir = getAttackDirection(base, target);
    const totEnemy = Object.values(ev.aiTroops).reduce((a, b) => a + b, 0);
    const cInfo = getCastleGradeInfo(target.defense, target.fort);

    const da = target.ash,
      dc = target.cav,
      dg = target.gun,
      dd = target.drg;
    const defaultTypes = [
      "足軽",
      dd > 0 ? "鉄騎" : "足軽",
      dc > 0 ? "騎馬" : "足軽",
      dg > 0 ? "鉄砲" : "足軽",
      "足軽",
    ];
    const u1Def = da >= 20 ? Math.floor(da / 2) : Math.max(da, dc, dg, dd);
    const defaultCounts = [u1Def, dd, dc, dg, Math.max(0, da - u1Def)];
    const defaultForms = ["方円", "魚鱗", "魚鱗", "鶴翼", "鶴翼"];
    const choices = target.officers.length > 0 ? target.officers : ["織田守備隊長"];

    this.openSheet(
      `🚨 【防衛迎撃戦】${target.name}防衛 (${dir.name})`,
      `
      <div class="alert-banner">
        ${base.name}より ${base.owner}軍（${base.daimyo}）が侵攻！<br>
        敵軍勢: 計${totEnemy}名 (足${ev.aiTroops.ash}/騎${ev.aiTroops.cav}/鉄${ev.aiTroops.gun}/鉄騎${ev.aiTroops.drg})<br>
        🏯 ${cInfo.gradeName} (城壁${target.defense}/砦${target.fort}基 → 被害-${cInfo.cutPct}%軽減)
      </div>
      <div class="sheet-note">
        我が守備兵: 足${da} / 騎${dc} / 鉄${dg} / 鉄騎${dd}（次の画面で布陣マスを指示できます）
      </div>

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
            ${["足軽", "騎馬", "鉄砲", "鉄騎"]
              .map((t) => `<option value="${t}" ${t === defaultTypes[i] ? "selected" : ""}>${t}</option>`)
              .join("")}
          </select>
          <select id="d-form-${i}" class="form-select xs-sel">
            ${["方円", "鶴翼", "魚鱗"]
              .map((fm) => `<option value="${fm}" ${fm === defaultForms[i] ? "selected" : ""}>${fm}</option>`)
              .join("")}
          </select>
          <input type="number" id="d-cnt-${i}" class="form-input xs-inp" min="0" value="${Math.max(
            0,
            defaultCounts[i]
          )}"/>
        </div>
      `
        )
        .join("")}

      <button class="btn-primary full-w mt-8" id="btn-confirm-def">🚩 戦場マップへ進み防衛布陣を指示！</button>
      `,
      true
    );

    document.getElementById("btn-confirm-def").addEventListener("click", () => {
      let reqAsh = 0,
        reqCav = 0,
        reqGun = 0,
        reqDrg = 0;
      const configs = [0, 1, 2, 3, 4].map((i) => {
        const utype = document.getElementById(`d-type-${i}`).value;
        const cnt = Number(document.getElementById(`d-cnt-${i}`).value);
        if (utype === "足軽") reqAsh += cnt;
        else if (utype === "騎馬") reqCav += cnt;
        else if (utype === "鉄砲") reqGun += cnt;
        else if (utype === "鉄騎") reqDrg += cnt;
        return {
          name: `第${i + 1}部隊(${utype})`,
          leader: document.getElementById(`d-lead-${i}`).value,
          type: utype,
          formation: document.getElementById(`d-form-${i}`).value,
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

      this.closeSheet(true);
      this.battle = createBattleState(s, {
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

  // ----------------------------------------------------------
  // 8x8 合戦画面レンダリング & 進行制御
  // ----------------------------------------------------------
  renderBattleView() {
    const b = this.battle;
    const s = this.state;
    const dst = s.provinces[b.dstPid];
    const cInfo = getCastleGradeInfo(dst.defense, dst.fort);
    const cur = getBattleCurrentUnit(b);
    const validTargets =
      !b.deploymentPhase && cur && cur.owner === "織田" && b.selectedAction
        ? getValidTargetsForAction(b, cur, b.selectedAction)
        : new Set();

    const pTot = b.playerUnits.filter((u) => u.alive).reduce((a, u) => a + u.count, 0);
    const eTot = b.enemyUnits.filter((u) => u.alive).reduce((a, u) => a + u.count, 0);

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
        const u = findBattleUnitAt(b, y, x);
        const key = `${y},${x}`;
        const isDeployCell = b.deploymentPhase && b.deployableCells.includes(key);
        const isValidTarget = validTargets.has(key);
        const isActiveUnit = cur && u && cur.id === u.id && cur.owner === u.owner;

        let cellInner = `<span class="t-lbl">${isDeployCell ? "◎" : ""}${tInfo.label}</span>`;
        let unitCls = "";
        if (u) {
          unitCls = u.owner === "織田" ? "u-oda" : "u-enemy";
          const gen = u.is_general ? "★" : "";
          const fMark = u.confused ? "乱" : u.formation[0];
          cellInner = `
            <div class="u-name">${gen}${u.leader.slice(0, 3)}[${fMark}]</div>
            <div class="u-cnt">${u.type[0]}:${u.count}</div>
          `;
        }

        gridHtml += `
          <button class="b-cell ${tInfo.cls} ${unitCls} ${isActiveUnit ? "u-active" : ""} ${
          isValidTarget ? "target-hl" : ""
        }" data-by="${y}" data-bx="${x}">
            ${cellInner}
          </button>
        `;
      }
    }

    let statusText = "";
    if (b.deploymentPhase) {
      statusText = `【防衛布陣】「${cur ? cur.leader : ""}」を配置する◎マスをタップ`;
    } else if (b.awaitingPlayer && cur) {
      statusText = b.selectedAction
        ? `【${b.selectedAction}】光っている目標マスをタップ！`
        : `手番：${cur.leader}(${cur.type}) 指揮を下せ`;
    } else {
      statusText = `敵軍【${cur ? cur.leader : ""}】戦術行動中...`;
    }

    const activeUnitDetail = cur
      ? (() => {
          const st = getOffStat(s, cur.leader);
          return `${cur.name} <b>${cur.leader}</b>(${st.age}歳) 統${st.統率}/武${st.武勇}/知${st.知略}/蛮${st.蛮勇} | 兵:${cur.count} | 陣:${cur.formation}`;
        })()
      : "";

    const container = document.getElementById("battle-view");
    container.innerHTML = `
      <div class="battle-top-bar">
        <div>
          <strong>${b.isPlayerDefender ? "【防衛戦】" : "【攻城戦】"}${dst.name}</strong>
          <small>[${b.atkDirName} / ${b.mapTypeName}]</small>
        </div>
        <div>第${b.roundNum}/${MAX_ROUNDS}刻 | 天候:<b>${b.weather}</b></div>
      </div>

      <div class="battle-sub-bar">
        <span>🏯${cInfo.gradeName} 城壁:${dst.defense} 砦:${dst.fort} (軽減-${cInfo.cutPct}%)</span>
        <span>織田:<b>${pTot}</b> vs 敵:<b>${eTot}</b></span>
      </div>

      <div class="battle-status-banner">${statusText}</div>

      <div class="battle-grid-wrap">
        <div class="battle-grid">${gridHtml}</div>
      </div>

      <div class="battle-unit-card">${activeUnitDetail}</div>

      <div class="battle-log-strip">${this.escapeHtml(b.battleLogs[0] || "")}</div>

      ${
        b.deploymentPhase
          ? `
        <div class="battle-deck">
          <div class="deploy-unit-strip">
            ${b.playerUnits
              .map(
                (u) => `
              <button class="dep-u-btn ${u.id === b.deploySelectedUnitId ? "active" : ""}" data-dep-uid="${u.id}">
                ${u.id}:${u.leader.slice(0, 3)}(${u.formation[0]})
              </button>
            `
              )
              .join("")}
          </div>
          <div class="inline-row">
            <button class="btn-secondary half-col" id="btn-dep-form">陣形変更 (魚鱗/鶴翼/方円)</button>
            <button class="btn-primary half-col" id="btn-dep-start">⚔ 布陣完了・開戦！</button>
          </div>
        </div>
      `
          : `
        <div class="battle-deck">
          <div class="b-cmd-grid">
            <button class="b-cmd ${b.selectedAction === "移動" ? "sel" : ""}" data-bact="移動" ${
              !b.awaitingPlayer ? "disabled" : ""
            }>1:移動</button>
            <button class="b-cmd ${b.selectedAction === "攻撃" ? "sel" : ""}" data-bact="攻撃" ${
              !b.awaitingPlayer ? "disabled" : ""
            }>2:攻撃</button>
            <button class="b-cmd ${b.selectedAction === "突撃" ? "sel" : ""}" data-bact="突撃" ${
              !b.awaitingPlayer || !cur || !["騎馬", "鉄騎"].includes(cur.type) ? "disabled" : ""
            }>3:突撃</button>
            <button class="b-cmd ${b.selectedAction === "射撃" ? "sel" : ""}" data-bact="射撃" ${
              !b.awaitingPlayer || !cur || !["鉄砲", "鉄騎"].includes(cur.type) ? "disabled" : ""
            }>4:射撃</button>
            <button class="b-cmd ${b.selectedAction === "火計" ? "sel" : ""}" data-bact="火計" ${
              !b.awaitingPlayer ? "disabled" : ""
            }>5:火計</button>
            <button class="b-cmd ${b.selectedAction === "同士討" ? "sel" : ""}" data-bact="同士討" ${
              !b.awaitingPlayer ? "disabled" : ""
            }>6:同士討</button>
            <button class="b-cmd" id="btn-b-form" ${!b.awaitingPlayer ? "disabled" : ""}>7:陣形</button>
            <button class="b-cmd" id="btn-b-wait" ${!b.awaitingPlayer ? "disabled" : ""}>8:待機</button>
            <button class="b-cmd b-retreat" id="btn-b-retreat" ${!b.awaitingPlayer ? "disabled" : ""}>9:退却</button>
          </div>
        </div>
      `
      }
    `;

    // マス目タップ
    container.querySelectorAll(".b-cell").forEach((cell) => {
      cell.addEventListener("click", () => {
        const y = Number(cell.dataset.by);
        const x = Number(cell.dataset.bx);
        const res = battleClickCell(s, b, y, x);
        if (!res.ok && res.msg) {
          this.showToast(res.msg, true);
          return;
        }
        this.renderAll();
        this.checkBattlePopupsAndAi();
      });
    });

    if (b.deploymentPhase) {
      container.querySelectorAll("[data-dep-uid]").forEach((btn) => {
        btn.addEventListener("click", () => {
          battleSelectDeployUnit(b, Number(btn.dataset.depUid));
          this.renderAll();
        });
      });
      document.getElementById("btn-dep-form").addEventListener("click", () => {
        battleCycleDeployFormation(b);
        this.renderAll();
      });
      document.getElementById("btn-dep-start").addEventListener("click", () => {
        battleStartFromDeployment(s, b);
        this.renderAll();
        this.checkBattlePopupsAndAi();
      });
    } else {
      container.querySelectorAll("[data-bact]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const act = btn.dataset.bact;
          b.selectedAction = b.selectedAction === act ? null : act;
          this.renderAll();
        });
      });
      document.getElementById("btn-b-form").addEventListener("click", () => {
        battleCycleFormation(b);
        this.renderAll();
      });
      document.getElementById("btn-b-wait").addEventListener("click", () => {
        battleUnitWait(s, b);
        this.renderAll();
        this.checkBattlePopupsAndAi();
      });
      document.getElementById("btn-b-retreat").addEventListener("click", () => {
        battleRetreat(s, b);
        this.renderAll();
        this.checkBattlePopupsAndAi();
      });
    }
  }

  checkBattlePopupsAndAi() {
    const b = this.battle;
    if (!b) return;

    if (b.lastPopup) {
      const pop = b.lastPopup;
      b.lastPopup = null;
      this.showAlertModal(pop.title, pop.body, () => {
        if (b.battleEnded) {
          this.concludeBattle();
        } else {
          this.checkBattlePopupsAndAi();
        }
      });
      return;
    }

    if (b.battleEnded) {
      this.concludeBattle();
      return;
    }

    if (b.awaitingAi) {
      clearTimeout(this.aiTimer);
      this.aiTimer = setTimeout(() => {
        if (!this.battle || !this.battle.awaitingAi) return;
        battleStepAiTurn(this.state, this.battle);
        this.renderAll();
        this.checkBattlePopupsAndAi();
      }, 380);
    }
  }

  concludeBattle() {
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
}

window.addEventListener("DOMContentLoaded", () => {
  new NobunagaMobileApp();
});
