(function () {
  "use strict";

  const canvas = document.getElementById("sim-canvas");
  const sim = new window.SocietySim();
  const renderer = new window.SocietyRenderer(canvas, sim);
  const director = new window.EthosDirector(sim, renderer, setCamNote);

  const ui = {
    lens: "politics",
    showHeatmap: true,
    showGrid: false,
    showTrails: false,
    showBonds: true,
    paused: false,
    selectedId: null,
    followSelected: false,
    cardExpanded: false,
    cardTab: "profile",
    camPreset: "director",
    eventBeat: 0,
    pendingImportantKind: null,
    pendingImportantUrgent: false,
    urgentDelay: 0,
    lastSeenMaxGen: 1,
    lastLeadAlertMs: 0,
    eventCam: null,
    manualCamActive: false,
    manualCamIdleTimer: 0,
    manualCamLastSec: -1,
    chatVoices: true
  };

  // DOM refs
  const lensBtns = document.querySelectorAll("[data-lens]");
  const camPresetBtns = document.querySelectorAll("[data-cam-preset]");
  const camDropdown = document.getElementById("cam-dropdown");
  const camMenu = document.getElementById("cam-menu");
  const btnCamPreset = document.getElementById("btn-cam-preset");
  const camToastEl = document.getElementById("cam-toast");
  const camActionNote = document.getElementById("cam-action-note");
  const btnVoices = document.getElementById("btn-voices");
  const btnHeatmap = document.getElementById("toggle-heatmap");
  const btnTrails = document.getElementById("toggle-trails");
  const btnBonds = document.getElementById("toggle-bonds");
  const btnPause = document.getElementById("btn-pause");
  const btnResetSim = document.getElementById("btn-reset-sim");
  const btnResetCam = document.getElementById("btn-reset-cam");
  const shockDropdown = document.getElementById("shock-dropdown");
  const shockPillBtn = document.getElementById("shock-pill-btn");
  const shockPillLabel = document.getElementById("shock-pill-label");
  const btnRandomize = document.getElementById("btn-randomize");
  const shockMenu = document.getElementById("shock-menu");
  const btnBoom = document.getElementById("shock-boom");
  const btnFamine = document.getElementById("shock-famine");
  const btnPlague = document.getElementById("shock-plague");
  const shockStatus = document.getElementById("shock-status");
  const dramaDropdown = document.getElementById("drama-dropdown");
  const dramaPillBtn = document.getElementById("drama-pill-btn");
  const dramaPillLabel = document.getElementById("drama-pill-label");
  const dramaStatusEl = document.getElementById("drama-status");
  const dramaMenu = document.getElementById("drama-menu");
  const dramaActiveDescEl = document.getElementById("drama-active-desc");
  const dramaTabBtns = document.querySelectorAll("[data-drama-tab]");
  const fpsBadge = document.getElementById("fps-badge");
  const logo = document.querySelector(".brand-badge");
  const logoRate = document.getElementById("brand-rate");
  let logoTimer;
  logo.addEventListener("click", () => {
    clearTimeout(logoTimer);
    logoRate.textContent = fpsBadge.textContent.split(" ")[0];
    logo.classList.add("show-rate");
    logoTimer = setTimeout(() => logo.classList.remove("show-rate"), 5000);
  });

  const SCENARIO_META = {
    pluralism: { label: "Peace", short: "Peaceful", cat: "governance", desc: "Balanced mixing, open intermarriage, calm towns.", urgent: false },
    democracy: { label: "Democracy", short: "Democracy", cat: "governance", desc: "Periodic election waves rotate City Hall majorities.", urgent: false },
    monarchy: { label: "Monarchy", short: "Monarchy", cat: "governance", desc: "Hereditary Crown crowns heirs, patronizes loyalty, collects royal tithes.", urgent: false },
    theocracy: { label: "Theocracy", short: "Theocracy", cat: "governance", desc: "Sacred Synod rules by clerical decree and religious orthodoxy.", urgent: false },
    oligarchy: { label: "Oligarchy", short: "Oligarchy", cat: "governance", desc: "Wealthy enclaves lock power and steepen the wealth gap.", urgent: false },
    dictatorship: { label: "Dictatorship", short: "Dictatorship", cat: "governance", desc: "Iron Guard enforces state tribute while Liberty dissidents resist.", urgent: true },
    colonization: { label: "Colonization", short: "Colonization", cat: "governance", desc: "Central metropole siphons tribute from subject towns.", urgent: true },
    ai_governance: { label: "AI Governance", short: "AI Rule", cat: "governance", desc: "Algorithmic optimizer dampens clashes and equalizes care.", urgent: false },
    capitalism: { label: "Capitalism", short: "Capitalism", cat: "economy", desc: "High growth and compounding returns sharpen class mobility.", urgent: false },
    socialism: { label: "Socialism", short: "Socialism", cat: "economy", desc: "Progressive redistribution funds health and shared prosperity.", urgent: false },
    communism: { label: "Communism", short: "Communism", cat: "economy", desc: "Equalized communes enforce collective wealth sharing.", urgent: true },
    techno_lords: { label: "Techno Lords", short: "Techno Lords", cat: "economy", desc: "Tech barons drain outer hills with mechanized enforcers.", urgent: true },
    altruism: { label: "Altruism", short: "Altruism", cat: "ideology", desc: "Neighbors gift credits freely and heal struggling strangers.", urgent: false },
    revival: { label: "Faith Revival", short: "Revival", cat: "ideology", desc: "Solari zeal surges past normal caps and rallies believers.", urgent: false },
    secularism: { label: "Secularism", short: "Secular", cat: "ideology", desc: "Civic reason and freedom of conscience elevate social trust.", urgent: false },
    culture_war: { label: "Culture War", short: "Polarized", cat: "ideology", desc: "Rival ideological blocs segregate and clash in town squares.", urgent: false },
    bread_riot: { label: "Bread Riot", short: "Bread Riot", cat: "war", desc: "Low-wealth crowds storm uphill halls to seize hoarded gold.", urgent: true },
    city_war: { label: "City-State War", short: "City War", cat: "war", desc: "Rival hill alliances clash in streets to capture City Halls.", urgent: true },
    holy_war: { label: "Holy War", short: "Holy War", cat: "war", desc: "Sacred crusades march across hills with forced conversions.", urgent: true },
    revolution: { label: "Revolution", short: "Revolution", cat: "war", desc: "Uprising brigades topple conservative and elite strongholds.", urgent: true },
    mad_max: { label: "Mad Max", short: "Mad Max", cat: "war", desc: "Scorched wasteland scavengers raid around the lone Citadel.", urgent: true },
    full_chaos: { label: "Full Chaos", short: "Full Chaos", cat: "war", desc: "Every faction fights and loots across lawless streets.", urgent: true },
    custom: { label: "Custom", short: "Custom", cat: "governance", desc: "Custom social climate dials and faction interaction rules.", urgent: false }
  };
  let activeDramaCat = "governance";

  const sidebar = document.getElementById("sidebar");
  const sidebarToggle = document.getElementById("sidebar-toggle");
  const hudPill = document.getElementById("hud-pill");
  const hudPillText = document.getElementById("hud-pill-text");

  const kpiPop = document.getElementById("kpi-pop");
  const kpiYear = document.getElementById("kpi-year");
  const kpiGen = document.getElementById("kpi-gen");
  const kpiGini = document.getElementById("kpi-gini");
  const chartPopMeta = document.getElementById("chart-pop-meta");
  const chartPopCanvas = document.getElementById("chart-pop");
  const chartPopLegendEl = document.getElementById("chart-pop-legend");
  const matrixMeta = document.getElementById("matrix-meta");
  const demoMatrixEl = document.getElementById("demo-matrix");
  const inspectorSection = document.getElementById("inspector-section");
  const inspectorBody = document.getElementById("inspector-body");
  const lensLegend = document.getElementById("lens-legend");
  const lensDock = document.getElementById("lens-dock");
  const lensPillBtn = document.getElementById("lens-pill-btn");
  const lensPillValue = document.getElementById("lens-pill-value");
  const lensPillSwatch = document.getElementById("lens-pill-swatch");
  const lensMenu = document.getElementById("lens-menu");
  const demoPillBtn = document.getElementById("demo-pill-btn");
  const demoInviteTip = document.getElementById("demo-invite-tip");
  const demoPillIcon = document.getElementById("demo-pill-icon");
  const demoPillLabel = document.getElementById("demo-pill-label");
  const demoCursor = document.getElementById("demo-cursor");
  const demoCursorRipple = document.getElementById("demo-cursor-ripple");
  const studioTabs = document.querySelectorAll("[data-studio-tab]");
  const tabPaneStats = document.getElementById("tab-panel-stats");
  const tabPaneChats = document.getElementById("tab-panel-chats");
  const tabPaneRules = document.getElementById("tab-panel-rules");
  const tabPaneView = document.getElementById("tab-panel-view");
  const chatTabCountEl = document.getElementById("chat-tab-count");
  const rulesTabCountEl = document.getElementById("rules-tab-count");
  const mxQuickActionsEl = document.getElementById("mx-quick-actions");
  const mxQaLabelEl = document.getElementById("mx-qa-label");
  const mxQaOpenRulesBtn = document.getElementById("mx-qa-open-rules");
  const rulesDramaTabBtns = document.querySelectorAll("[data-rules-tab]");
  const rulesPresetBtns = document.querySelectorAll("[data-social-preset]");
  const rulesPresetMetaEl = document.getElementById("rules-preset-meta");
  const tensionMetaEl = document.getElementById("tension-meta");
  const trustMetaEl = document.getElementById("trust-meta");
  const rulesCountMetaEl = document.getElementById("rules-count-meta");
  const dialTribalismEl = document.getElementById("dial-tribalism");
  const dialWealthGapEl = document.getElementById("dial-wealth-gap");
  const dialVolatilityEl = document.getElementById("dial-volatility");
  const dialTribalismValEl = document.getElementById("dial-tribalism-val");
  const dialWealthGapValEl = document.getElementById("dial-wealth-gap-val");
  const dialVolatilityValEl = document.getElementById("dial-volatility-val");
  const ruleGroupAEl = document.getElementById("rule-group-a");
  const ruleActionEl = document.getElementById("rule-action");
  const ruleGroupBEl = document.getElementById("rule-group-b");
  const btnAddRuleEl = document.getElementById("btn-add-rule");
  const btnClearRulesEl = document.getElementById("btn-clear-rules");
  const activeRulesListEl = document.getElementById("active-rules-list");
  const chatSumTotal = document.getElementById("chat-sum-total");
  const chatSumEvents = document.getElementById("chat-sum-events");
  const chatSumAmbient = document.getElementById("chat-sum-ambient");
  const chatEventsMeta = document.getElementById("chat-events-meta");
  const chatAmbientMeta = document.getElementById("chat-ambient-meta");
  const chatStatsEventsEl = document.getElementById("chat-stats-events");
  const chatStatsAmbientEl = document.getElementById("chat-stats-ambient");
  const followTooltip = document.getElementById("follow-tooltip");
  const followConnector = document.getElementById("follow-connector");
  const followConnectorLine = document.getElementById("follow-connector-line");
  const followConnectorDot = document.getElementById("follow-connector-dot");
  const followConnectorTip = document.getElementById("follow-connector-tip");
  const kinLabelsEl = document.getElementById("kin-labels");
  const kinConnectorsEl = document.getElementById("kin-connectors");

  const SVG_NS = "http://www.w3.org/2000/svg";
  const kinLabelMap = new Map();
  let kinLastTextAt = 0;

  let drawerAnimateOnce = false;
  const cardDismiss = { personId: null, exitTimer: null, clearTimer: null };
  let lastInspectorStatus = { id: null, alive: false };
  const followTipState = {
    personId: null,
    lastSeq: 0,
    toasts: [],
    deathHoldUntil: 0,
    lastRenderAt: 0,
    x: 0,
    y: 0,
    posInit: false,
    lastSideX: 0,
    lastSideY: -1,
    hovered: false,
    pointerDown: false
  };

  function cancelCardDismiss() {
    if (cardDismiss.exitTimer !== null) {
      clearTimeout(cardDismiss.exitTimer);
      cardDismiss.exitTimer = null;
    }
    if (cardDismiss.clearTimer !== null) {
      clearTimeout(cardDismiss.clearTimer);
      cardDismiss.clearTimer = null;
    }
    cardDismiss.personId = null;
    inspectorSection.classList.remove("dismissing");
    followTooltip.classList.remove("fading", "deceased");
    followConnector.classList.remove("fading");
    kinLabelsEl.classList.remove("fading");
  }

  function startCardDismiss(personId) {
    if (cardDismiss.personId === personId) return;
    cancelCardDismiss();
    cardDismiss.personId = personId;
    lastInspectorStatus = { id: personId, alive: false };
    updateInspector(true);

    const card = inspectorBody.querySelector(".id-card");
    if (card) {
      card.classList.add("deceased-fade");
    }

    cardDismiss.exitTimer = setTimeout(() => {
      const currentCard = inspectorBody.querySelector(".id-card");
      if (currentCard) {
        currentCard.classList.add("exiting");
      }
      inspectorSection.classList.add("dismissing");
      followTooltip.classList.add("fading");
      followConnector.classList.add("fading");
      kinLabelsEl.classList.add("fading");
    }, 1850);

    cardDismiss.clearTimer = setTimeout(() => {
      const wasSelected = ui.selectedId === personId;
      if (wasSelected) {
        ui.selectedId = null;
        ui.followSelected = false;
        ui.cardExpanded = false;
        ui.cardTab = "profile";
      }
      cardDismiss.personId = null;
      cardDismiss.exitTimer = null;
      cardDismiss.clearTimer = null;
      inspectorSection.classList.remove("dismissing");
      followTooltip.classList.remove("fading", "deceased");
      followConnector.classList.remove("fading");
      kinLabelsEl.classList.remove("fading");
      lastInspectorStatus = { id: null, alive: false };
      updateInspector(true);
      if (wasSelected) {
        applyCameraPreset("director");
      }
    }, 2650);
  }

  function faithIconHtml(relInfo, size = 11, color = null) {
    const c = color || (relInfo && relInfo.color) || "currentColor";
    const key = (relInfo && relInfo.iconKey) || "secular";
    let inner = "";
    if (key === "solari") {
      inner = `<circle cx="8" cy="8" r="2.9" fill="${c}"/><path d="M8 1.5v2.1M8 12.4v2.1M1.5 8h2.1M12.4 8h2.1M3.4 3.4l1.5 1.5M11.1 11.1l1.5 1.5M12.6 3.4l-1.5 1.5M4.9 11.1l-1.5 1.5" stroke="${c}" stroke-width="1.5" stroke-linecap="round"/>`;
    } else if (key === "aetheri") {
      inner = `<path d="M8 1.2L9.7 6.3L14.8 8L9.7 9.7L8 14.8L6.3 9.7L1.2 8L6.3 6.3Z" fill="${c}"/>`;
    } else if (key === "verdant") {
      inner = `<path d="M13.6 2.4C7.8 2.4 3.6 6.2 3.6 12C9.4 12 13.6 8.2 13.6 2.4Z" fill="${c}"/><path d="M2.8 13.2L10.4 5.6" stroke="rgba(10,16,30,0.65)" stroke-width="1.3" stroke-linecap="round"/>`;
    } else if (key === "vesper") {
      inner = `<path d="M10.4 2.1A5.8 5.8 0 1 0 13.8 11.5A4.6 4.6 0 1 1 10.4 2.1Z" fill="${c}"/>`;
    } else {
      inner = `<circle cx="8" cy="8" r="4.9" fill="none" stroke="${c}" stroke-width="1.7"/><circle cx="8" cy="8" r="1.5" fill="${c}"/>`;
    }
    return `<svg class="cid-faith-ico" viewBox="0 0 16 16" width="${size}" height="${size}" aria-hidden="true">${inner}</svg>`;
  }

  function cityFlagHtml(spotOrId, w = 14, h = 9, useHomeFlag = false) {
    const spot = typeof spotOrId === "number"
      ? (spotOrId >= 0 ? sim.hotspots[spotOrId] : null)
      : spotOrId;
    const flag = spot ? (useHomeFlag ? (spot.homeFlag || spot.flag) : spot.flag) : null;
    if (!flag) {
      return `<svg class="cid-flag-ico" viewBox="0 0 18 12" width="${w}" height="${h}" aria-hidden="true"><rect width="18" height="12" fill="#1e293b"/><path d="M2.5 9L6.5 4.4L9.5 7.4L12.2 4.8L15.5 9" fill="none" stroke="#94a3b8" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    }
    const { pattern, c1, c2, c3 } = flag;
    let body = `<rect width="18" height="12" fill="${c1}"/>`;
    if (pattern === "bicolor-sun") {
      body = `<rect width="18" height="6" fill="${c1}"/><rect y="6" width="18" height="6" fill="${c2}"/><circle cx="9" cy="6" r="2.7" fill="${c3}"/>`;
    } else if (pattern === "triband-diamond") {
      body = `<rect width="6" height="12" fill="${c1}"/><rect x="6" width="6" height="12" fill="${c2}"/><rect x="12" width="6" height="12" fill="${c1}"/><polygon points="9,2.8 12.4,6 9,9.2 5.6,6" fill="${c3}"/>`;
    } else if (pattern === "sash-chevron") {
      body = `<rect width="18" height="12" fill="${c1}"/><polygon points="0,9.5 13.5,0 18,0 18,2.5 4.5,12 0,12" fill="${c2}"/><polygon points="2.2,3 5.6,6 2.2,9 2.2,7.3 3.7,6 2.2,4.7" fill="${c3}"/>`;
    } else if (pattern === "cross-star") {
      body = `<rect width="18" height="12" fill="${c1}"/><rect x="5.4" width="2.6" height="12" fill="${c2}"/><rect y="4.7" width="18" height="2.6" fill="${c2}"/><circle cx="6.7" cy="6" r="1.4" fill="${c3}"/>`;
    } else if (pattern === "bicolor-crescent") {
      body = `<rect width="7" height="12" fill="${c1}"/><rect x="7" width="11" height="12" fill="${c2}"/><path d="M12.9 3A3.1 3.1 0 1 0 12.9 9A2.4 2.4 0 1 1 12.9 3Z" fill="${c3}"/>`;
    } else if (pattern === "stripes-ring") {
      body = `<rect width="18" height="4" fill="${c1}"/><rect y="4" width="18" height="4" fill="${c2}"/><rect y="8" width="18" height="4" fill="${c1}"/><circle cx="9" cy="6" r="2.5" fill="none" stroke="${c3}" stroke-width="1.4"/>`;
    }
    return `<svg class="cid-flag-ico" viewBox="0 0 18 12" width="${w}" height="${h}" aria-hidden="true">${body}</svg>`;
  }

  function renderLensLegend(lens) {
    lensLegend.replaceChildren();

    const keyLabel = document.createElement("span");
    keyLabel.className = "legend-key";
    keyLabel.textContent = "Key";
    lensLegend.appendChild(keyLabel);

    if (lens === "politics" || lens === "religion" || lens === "morals") {
      const items = lens === "politics" ? sim.coalitions : lens === "religion" ? sim.religions : (sim.morals || []);
      const list = document.createElement("div");
      list.className = "legend-grid";
      for (let i = 0; i < items.length; i++) {
        const entry = items[i];
        const item = document.createElement("span");
        item.className = "legend-item";
        if (lens === "religion") {
          item.innerHTML = `${faithIconHtml(entry, 11, entry.color)}<span>${entry.name}</span>`;
        } else {
          const dot = document.createElement("span");
          dot.className = "legend-dot";
          dot.style.background = entry.color;
          const lbl = document.createElement("span");
          lbl.textContent = entry.name;
          item.append(dot, lbl);
        }
        list.appendChild(item);
      }
      lensLegend.appendChild(list);
      return;
    }

    const specs = {
      wealth: { left: "Poor", mid: "Mid", right: "Affluent", grad: "linear-gradient(90deg, #f8303e 0%, #fc801e 25%, #fad62a 50%, #2ce070 75%, #24e8e0 100%)" },
      age: { left: "Child (0)", mid: "Adult (40)", right: "Elder (82+)", grad: "linear-gradient(90deg, #24e8e0 0%, #2ce070 25%, #fad62a 50%, #fc801e 75%, #f8303e 100%)" },
      health: { left: "Critical", mid: "Fair", right: "Vital", grad: "linear-gradient(90deg, #f8303e 0%, #fc801e 25%, #fad62a 50%, #2ce070 75%, #24e8e0 100%)" }
    };
    const spec = specs[lens];
    if (!spec) return;

    const bar = document.createElement("div");
    bar.className = "legend-grad";
    bar.style.background = spec.grad;
    const scale = document.createElement("div");
    scale.className = "legend-scale";
    const lSpan = document.createElement("span");
    lSpan.textContent = spec.left;
    const mSpan = document.createElement("span");
    mSpan.textContent = spec.mid;
    const rSpan = document.createElement("span");
    rSpan.textContent = spec.right;
    scale.append(lSpan, mSpan, rSpan);
    lensLegend.append(bar, scale);
  }

  function setStudioTab(tab) {
    studioTabs.forEach((btn) => {
      const isActive = btn.dataset.studioTab === tab;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-selected", String(isActive));
    });
    tabPaneStats.classList.toggle("active", tab === "stats");
    if (tabPaneChats) tabPaneChats.classList.toggle("active", tab === "chats");
    if (tabPaneRules) tabPaneRules.classList.toggle("active", tab === "rules");
    tabPaneView.classList.toggle("active", tab === "view");
  }

  studioTabs.forEach((btn) => {
    btn.addEventListener("click", () => setStudioTab(btn.dataset.studioTab));
  });

  function setLensMenuOpen(open) {
    if (!lensMenu || !lensPillBtn) return;
    lensMenu.classList.toggle("hidden", !open);
    lensPillBtn.classList.toggle("open", open);
    lensPillBtn.setAttribute("aria-expanded", String(open));
  }

  function setLens(lens) {
    ui.lens = lens;
    lensBtns.forEach((b) => {
      const isActive = b.dataset.lens === lens;
      b.classList.toggle("active", isActive);
      b.setAttribute("aria-checked", String(isActive));
    });
    const label = lens.charAt(0).toUpperCase() + lens.slice(1);
    if (lensPillValue) {
      lensPillValue.textContent = label;
    }
    if (lensPillSwatch) {
      lensPillSwatch.className = `lens-swatch swatch-${lens}`;
    }
    renderLensLegend(lens);
  }

  if (lensPillBtn && lensMenu) {
    lensPillBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const opening = lensMenu.classList.contains("hidden");
      if (opening) {
        setCamMenuOpen(false);
        setShockMenuOpen(false);
        setDramaMenuOpen(false);
      }
      setLensMenuOpen(opening);
    });
    lensMenu.addEventListener("pointerdown", (e) => e.stopPropagation());
    document.addEventListener("pointerdown", (e) => {
      if (lensDock && !lensDock.contains(e.target) && !lensMenu.classList.contains("hidden")) {
        setLensMenuOpen(false);
      }
    });
  }

  lensBtns.forEach((b) => {
    b.addEventListener("click", () => setLens(b.dataset.lens));
  });

  document.getElementById("toggle-grid").addEventListener("click", (event) => {
    ui.showGrid = !ui.showGrid;
    event.currentTarget.classList.toggle("active", ui.showGrid);
    event.currentTarget.setAttribute("aria-pressed", String(ui.showGrid));
  });

  btnHeatmap.addEventListener("click", () => {
    ui.showHeatmap = !ui.showHeatmap;
    btnHeatmap.classList.toggle("active", ui.showHeatmap);
  });

  btnTrails.addEventListener("click", () => {
    ui.showTrails = !ui.showTrails;
    btnTrails.classList.toggle("active", ui.showTrails);
  });

  btnBonds.addEventListener("click", () => {
    ui.showBonds = !ui.showBonds;
    btnBonds.classList.toggle("active", ui.showBonds);
  });

  function togglePause() {
    ui.paused = !ui.paused;
    if (btnPause) btnPause.textContent = ui.paused ? "Play" : "Pause";
    if (ui.paused) stopCitizenVoice();
    syncCrowdAudioState();
  }

  if (btnPause) btnPause.addEventListener("click", togglePause);

  function setChatVoicesEnabled(enabled) {
    ui.chatVoices = Boolean(enabled);
    if (btnVoices) {
      btnVoices.classList.toggle("active", ui.chatVoices);
      btnVoices.setAttribute("aria-pressed", ui.chatVoices ? "true" : "false");
    }
    if (!ui.chatVoices) {
      soundPrompt.hidden=true;
      stopCitizenVoice();
      syncCrowdAudioState();
    } else {
      unlockSound();
      syncCrowdAudioState();
      lastCitizenSpeechEndedAt = -10000;
      nextCitizenSpeechAt = 0;
      tickCitizenVoices(performance.now());
    }
  }

  if (btnVoices) {
    btnVoices.addEventListener("click", () => {
      setPlaybackAudioSession();
      const willEnable = !ui.chatVoices;
      if (willEnable) primeSpeechSynthesis();
      setChatVoicesEnabled(willEnable);
    });
  }

  if (btnResetSim) btnResetSim.addEventListener("click", () => {
    cancelCardDismiss();
    resetMatrixHistory();
    stopCitizenVoice();
    pendingBulletin=null; lastBulletin="";
    sim.reset();
    pickDramaPreset();
    director.reset();
    if (renderer.resetChatStats) renderer.resetChatStats();
    renderer.resetView();
    ui.selectedId = null;
    ui.followSelected = false;
    ui.pendingImportantKind = null;
    ui.pendingImportantUrgent = false;
    ui.urgentDelay = 0;
    ui.lastSeenMaxGen = 1;
    ui.lastLeadAlertMs = 0;
    ui.eventCam = null;
    applyCameraPreset("director");
    if (typeof renderRulesUI === "function") renderRulesUI();
    updateSidebar(true);
  });

  if (btnResetCam) btnResetCam.addEventListener("click", () => {
    ui.followSelected = false;
    ui.eventCam = null;
    renderer.resetView();
    markUserCameraInput();
    updateInspector();
  });

  const MANUAL_CAM_TIMEOUT = 5.0;
  const EVENT_CAM_KINDS = new Set(["births", "souls", "bonds", "crisis", "shifts"]);

  const CAM_PRESET_ORDER = [
    "director", "atlas", "zenith", "horizon",
    "births", "bonds", "souls", "crisis", "shifts"
  ];
  const CAM_PRESET_LABELS = {
    director: "Director",
    atlas: "Atlas",
    zenith: "Zenith",
    horizon: "Horizon",
    births: "Births",
    bonds: "Bonds",
    souls: "Souls",
    crisis: "Crisis",
    shifts: "Shifts"
  };

  const directorNote = document.getElementById("director-note");
  const directorTitle = document.getElementById("director-note-title");
  const directorText = document.getElementById("director-note-text");

  let pendingBulletin = null, bulletinSource = null;
  let readingBulletin = false;
  let lastBulletin = "", lastBulletinAt = -Infinity;
  function setCamNote(text, reason) {
    pendingBulletin = reason?.text ? reason : null;
    if (reason) {
      directorNote.hidden = false;
      directorTitle.textContent = reason.title;
      directorText.textContent = reason.text;
      directorNote.classList.remove("faded");
    } else {
      directorNote.hidden = true;
    }
    if (camActionNote) {
      camActionNote.textContent = text;
    }
  }

  let camToastTimer = null;
  let camBootDone = false;

  function flashCamToast(label) {
    if (!camToastEl) return;
    camToastEl.textContent = label;
    camToastEl.classList.remove("hidden");
    if (camToastTimer !== null) clearTimeout(camToastTimer);
    camToastTimer = setTimeout(() => {
      camToastEl.classList.add("hidden");
      camToastTimer = null;
    }, 1850);
  }

  function setCamMenuOpen(open) {
    if (!camMenu || !btnCamPreset) return;
    camMenu.classList.toggle("hidden", !open);
    btnCamPreset.classList.toggle("open", open);
    btnCamPreset.setAttribute("aria-expanded", String(open));
    if (open && camToastEl) {
      camToastEl.classList.add("hidden");
    }
  }

  function setActiveCamPresetChip(id) {
    ui.camPreset = id;
    renderer.directed = id === "director";
    if (!renderer.directed) directorNote.hidden = true;
    camPresetBtns.forEach((b) => b.classList.toggle("active", b.dataset.camPreset === id));
    const label = CAM_PRESET_LABELS[id] || "Atlas";
    if (btnCamPreset) {
      btnCamPreset.setAttribute("data-tip", `Camera: ${label} · Choose preset (C)`);
      btnCamPreset.setAttribute("aria-label", `Camera: ${label}`);
    }
    if (camBootDone && !demoState.running && id !== "director") {
      flashCamToast(label);
    }
  }

  function markUserCameraInput() {
    ui.manualCamIdleTimer = 0;
    ui.manualCamLastSec = -1;
    if (!ui.followSelected) {
      ui.manualCamActive = true;
      ui.eventCam = null;
      if (ui.camPreset === "director" || EVENT_CAM_KINDS.has(ui.camPreset)) {
        setActiveCamPresetChip("atlas");
      }
      setCamNote("Manual · Director in 5s");
    }
  }

  function getBusiestSpot(offset = 0) {
    const spots = sim.hotspots;
    if (!spots || spots.length === 0) return { x: sim.worldW * 0.5, z: sim.worldD * 0.5 };
    const counts = new Int32Array(spots.length);
    for (let i = 0; i < sim.people.length; i += 2) {
      const p = sim.people[i];
      let bestH = 0;
      let bestD2 = Infinity;
      for (let h = 0; h < spots.length; h++) {
        const dx = spots[h].x - p.x;
        const dz = spots[h].z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestH = h;
        }
      }
      counts[bestH]++;
    }
    const ranked = spots.map((s, idx) => ({ spot: s, count: counts[idx] })).sort((a, b) => b.count - a.count);
    return ranked[offset % ranked.length].spot;
  }

  function startEventCamBeat(kind) {
    const focus = sim.getActionFocus(kind, ui.eventBeat++);
    ui.eventCam = {kind, timer:0, focusId:focus.personId};
    renderer.flyTo({targetX:focus.x,targetZ:focus.z,yaw:renderer.yaw+(focus.yawOffset||0.28),
      pitch:Math.min(0.19,focus.pitch||0.19),distance:focus.distance||340,duration:2.2});
    setCamNote((focus.fresh ? "Live · " : "Scanning · ") + focus.label);
  }

  function applyCameraPreset(id) {
    setCamMenuOpen(false);
    ui.manualCamActive = false;
    ui.manualCamIdleTimer = 0;
    ui.manualCamLastSec = -1;
    ui.urgentDelay = 0;
    ui.pendingImportantKind = null;
    ui.pendingImportantUrgent = false;
    if (id === "atlas") {
      ui.eventCam = null;
      ui.followSelected = false;
      renderer.flyTo({
        targetX: sim.worldW * 0.5,
        targetZ: sim.worldD * 0.5,
        yaw: renderer.yaw + 0.38,
        pitch: 0.22,
        distance: Math.max(2200, Math.hypot(sim.worldW, sim.worldD) * 0.68),
        duration: 4.8
      });
      setCamNote("Atlas overview");
    } else if (id === "zenith") {
      ui.eventCam = null;
      ui.followSelected = false;
      renderer.flyTo({
        targetX: sim.worldW * 0.5,
        targetZ: sim.worldD * 0.5,
        yaw: renderer.yaw + 0.18,
        pitch: 1.44,
        distance: Math.max(2500, Math.hypot(sim.worldW, sim.worldD) * 0.74),
        duration: 5.0
      });
      setCamNote("Top-down heatmap map");
    } else if (id === "horizon") {
      ui.eventCam = null;
      const spot = getBusiestSpot(0);
      ui.followSelected = false;
      renderer.flyTo({
        targetX: spot.x,
        targetZ: spot.z,
        yaw: renderer.yaw + 0.40,
        pitch: 0.19,
        distance: 1380,
        duration: 5.2
      });
      setCamNote(`Skyline over ${spot.name || "plaza"}`);
    } else if (EVENT_CAM_KINDS.has(id)) {
      ui.followSelected = false;
      startEventCamBeat(id);
    } else {
      ui.eventCam = null;
      ui.followSelected = false;
      director.enter(1);
    }
    setActiveCamPresetChip(id);
    updateInspector();
  }

  camPresetBtns.forEach((btn) => {
    btn.addEventListener("click", () => applyCameraPreset(btn.dataset.camPreset));
  });

  if (btnCamPreset && camMenu) {
    btnCamPreset.addEventListener("click", () => {
      const opening = camMenu.classList.contains("hidden");
      if (opening) {
        setLensMenuOpen(false);
        setShockMenuOpen(false);
        setDramaMenuOpen(false);
      }
      setCamMenuOpen(opening);
    });
    document.addEventListener("pointerdown", (e) => {
      if (camDropdown && !camDropdown.contains(e.target) && !camMenu.classList.contains("hidden")) {
        setCamMenuOpen(false);
      }
    });
  } else if (btnCamPreset) {
    btnCamPreset.addEventListener("click", () => {
      const curIdx = CAM_PRESET_ORDER.indexOf(ui.camPreset);
      const nextId = CAM_PRESET_ORDER[(curIdx + 1) % CAM_PRESET_ORDER.length];
      applyCameraPreset(nextId);
    });
  }

  function setShockMenuOpen(open) {
    if (!shockMenu || !shockPillBtn) return;
    shockMenu.classList.toggle("hidden", !open);
    shockPillBtn.classList.toggle("open", open);
    shockPillBtn.setAttribute("aria-expanded", String(open));
  }

  function setDramaTab(cat) {
    const validCat = (cat === "governance" || cat === "economy" || cat === "ideology" || cat === "war")
      ? cat
      : "governance";
    activeDramaCat = validCat;
    dramaTabBtns.forEach((t) => {
      const isAct = t.dataset.dramaTab === validCat;
      t.classList.toggle("active", isAct);
      t.setAttribute("aria-selected", String(isAct));
    });
    rulesDramaTabBtns.forEach((t) => {
      const isAct = t.dataset.rulesTab === validCat;
      t.classList.toggle("active", isAct);
      t.setAttribute("aria-selected", String(isAct));
    });
    rulesPresetBtns.forEach((btn) => {
      if (btn.dataset.socialPreset === "pluralism") {
        btn.classList.remove("tab-hidden");
        return;
      }
      const btnCat = btn.dataset.dramaCat || "governance";
      btn.classList.toggle("tab-hidden", btnCat !== validCat);
    });
  }

  function setDramaMenuOpen(open) {
    if (!dramaMenu || !dramaPillBtn) return;
    if (open) {
      const curMeta = SCENARIO_META[sim.activePreset || "pluralism"];
      setDramaTab((curMeta && curMeta.cat) || activeDramaCat || "governance");
    }
    dramaMenu.classList.toggle("hidden", !open);
    dramaPillBtn.classList.toggle("open", open);
    dramaPillBtn.setAttribute("aria-expanded", String(open));
  }

  if (shockPillBtn && shockMenu) {
    shockPillBtn.addEventListener("click", () => {
      const opening = shockMenu.classList.contains("hidden");
      if (opening) {
        setLensMenuOpen(false);
        setCamMenuOpen(false);
        setDramaMenuOpen(false);
      }
      setShockMenuOpen(opening);
    });
    document.addEventListener("pointerdown", (e) => {
      if (shockDropdown && !shockDropdown.contains(e.target) && !shockMenu.classList.contains("hidden")) {
        setShockMenuOpen(false);
      }
    });
  }

  if (dramaPillBtn && dramaMenu) {
    const toggleDramaMenu = () => {
      const opening = dramaMenu.classList.contains("hidden");
      if (opening) {
        setLensMenuOpen(false);
        setCamMenuOpen(false);
        setShockMenuOpen(false);
      }
      setDramaMenuOpen(opening);
    };
    dramaPillBtn.addEventListener("click", toggleDramaMenu);
    if (dramaStatusEl) {
      dramaStatusEl.addEventListener("click", toggleDramaMenu);
    }
    document.addEventListener("pointerdown", (e) => {
      if (dramaDropdown && !dramaDropdown.contains(e.target) && !dramaMenu.classList.contains("hidden")) {
        setDramaMenuOpen(false);
      }
    });
  }

  function triggerWorldShock(type) {
    setShockMenuOpen(false);
    sim.triggerShock(type);
    if (ui.camPreset === "director") {
      ui.pendingImportantKind = type === "boom" ? "births" : "crisis";
      ui.pendingImportantUrgent = true;
      ui.urgentDelay = 0;
    }
  }

  btnBoom.addEventListener("click", () => triggerWorldShock("boom"));
  btnFamine.addEventListener("click", () => triggerWorldShock("famine"));
  btnPlague.addEventListener("click", () => triggerWorldShock("plague"));

  function pickDramaPreset() {
    const presetKeys = Object.keys(SCENARIO_META).filter((k) => k !== "pluralism" && k !== "custom");
    const presetPool = presetKeys.filter((k) => k !== sim.activePreset);
    const pickPool = presetPool.length ? presetPool : presetKeys;
    const presetId = pickPool[(Math.random() * pickPool.length) | 0];
    sim.applySocialPreset(presetId);
    const scMeta = SCENARIO_META[presetId];
    if (scMeta && scMeta.cat) setDramaTab(scMeta.cat);
  }

  function randomizeRules() {
    setShockMenuOpen(false);
    setDramaMenuOpen(false);
    if (btnRandomize) {
      btnRandomize.classList.remove("rolling");
      void btnRandomize.offsetWidth;
      btnRandomize.classList.add("rolling");
      clearTimeout(btnRandomize._rollTid);
      btnRandomize._rollTid = setTimeout(() => {
        btnRandomize.classList.remove("rolling");
      }, 460);
    }

    pickDramaPreset();

    const clampDial = (v) => Math.max(0.12, Math.min(0.96, v));
    const curCli = sim.socialClimate || { tribalism: 0.5, wealthGap: 0.5, volatility: 0.5 };
    sim.setSocialClimate({
      tribalism: clampDial(curCli.tribalism + (Math.random() * 0.32 - 0.16)),
      wealthGap: clampDial(curCli.wealthGap + (Math.random() * 0.32 - 0.16)),
      volatility: clampDial(curCli.volatility + (Math.random() * 0.32 - 0.16))
    });

    const groupKeys = Object.keys(GROUP_CATALOG).filter((k) => k !== "others");
    const ruleActions = ["segregate", "rival", "proselytize", "favor", "tax", "rally"];
    const bonusCount = Math.random() < 0.5 ? 1 : 2;
    for (let r = 0; r < bonusCount; r++) {
      const gA = groupKeys[(Math.random() * groupKeys.length) | 0];
      let act = ruleActions[(Math.random() * ruleActions.length) | 0];
      if (act === "proselytize" && !/^(rel|pol):/.test(gA)) act = "favor";
      let gB = null;
      if (act === "segregate" || act === "rival" || act === "tax") {
        const bPool = groupKeys.filter((k) => k !== gA);
        gB = bPool[(Math.random() * bPool.length) | 0];
      }
      sim.addGroupRule(gA, act, gB);
    }
    sim.ruleError = "";



    renderRulesUI();
    updateSidebar(true);
  }

  if (btnRandomize) {
    btnRandomize.addEventListener("click", randomizeRules);
  }

  const bottomDockEl = document.querySelector(".bottom-dock");

  function setHudVisible(visible) {
    sidebar.classList.toggle("hidden", !visible);
    hudPill.classList.toggle("hidden", visible);
    sidebarToggle.setAttribute("aria-expanded", String(visible));
  }

  function getRightHudInset() {
    return !sidebar.classList.contains("hidden") ? 304 : 14;
  }

  function getHudObstacleRects() {
    const rects = [];
    const pad = 10;
    const addRect = (el) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        rects.push({ left: r.left - pad, top: r.top - pad, right: r.right + pad, bottom: r.bottom + pad });
      }
    };
    if (!sidebar.classList.contains("hidden")) {
      addRect(sidebar);
    }
    if (!hudPill.classList.contains("hidden")) {
      addRect(hudPill);
    }
    if (lensPillBtn) {
      addRect(lensPillBtn);
    }
    if (demoPillBtn) {
      addRect(demoPillBtn);
    }
    if (lensMenu && !lensMenu.classList.contains("hidden")) {
      addRect(lensMenu);
    }
    if (bottomDockEl) {
      addRect(bottomDockEl);
    }
    return rects;
  }

  // Guided UI Demo Controller (Bottom-left Demo Pill)
  const demoState = {
    running: false,
    runId: 0,
    x: 0,
    y: 0,
    rafId: null,
    timerId: null
  };

  function setDemoCursorPos(x, y) {
    demoState.x = x;
    demoState.y = y;
    if (demoCursor) {
      demoCursor.style.transform = `translate3d(${Math.round(x - 16)}px, ${Math.round(y - 4)}px, 0)`;
    }
  }

  let cachedDemoVoice = null;
  let activeDemoUtterance = null;
  let activeDemoSpeechPromise = null;
  let activeDemoSpeechResolve = null;
  let activeDemoSpeechTimer = null;
  let activeDemoSpeechEndedAt = 0;
  let activeDemoSpeechMinEndAt = 0;
  let activeDemoSpeechGen = 0;
  let speechSynthPrimed = false;
  let demoAudioEl = null;
  let demoAudioUnlocked = false;
  let demoAudioUnlocking = false;

  const SILENT_WAV_DATA_URI = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

  function setPlaybackAudioSession() {
    try {
      if (typeof navigator !== "undefined" && navigator.audioSession && navigator.audioSession.type !== "playback") {
        navigator.audioSession.type = "playback";
      }
    } catch (_) {}
  }

  function getDefaultSpeechLang() {
    if (typeof navigator !== "undefined" && navigator.language && navigator.language.toLowerCase().startsWith("en")) {
      return navigator.language;
    }
    return "en-US";
  }

  function primeSpeechSynthesis() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.getVoices();
      if (window.speechSynthesis.paused) window.speechSynthesis.resume();
      speechSynthPrimed = true;
    } catch (_) {}
  }

  function getDemoAudioEl() {
    if (!demoAudioEl && typeof document !== "undefined" && document.getElementById) {
      const domEl = document.getElementById("demo-audio");
      if (domEl) {
        domEl.playsInline = true;
        domEl.preload = "auto";
        demoAudioEl = domEl;
      }
    }
    if (!demoAudioEl && typeof Audio !== "undefined") {
      const el = new Audio();
      el.playsInline = true;
      el.preload = "auto";
      if (el.setAttribute) {
        el.setAttribute("playsinline", "");
        el.setAttribute("webkit-playsinline", "");
      }
      demoAudioEl = el;
    }
    return demoAudioEl;
  }

  function unlockDemoAudioEl() {
    if (demoAudioUnlocked || demoAudioUnlocking || demoState.running) return;
    setPlaybackAudioSession();
    const el = getDemoAudioEl();
    if (!el) return;
    try {
      demoAudioUnlocking = true;
      el.onloadedmetadata = null;
      el.onended = null;
      el.onerror = null;
      el.volume = 0;
      el.src = SILENT_WAV_DATA_URI;
      const p = el.play();
      if (p && typeof p.then === "function") {
        p.then(() => {
          demoAudioUnlocking = false;
          if (!demoState.running) {
            try { el.pause(); } catch (_) {}
          }
          el.volume = 1.0;
          demoAudioUnlocked = true;
        }).catch(() => {
          demoAudioUnlocking = false;
          el.volume = 1.0;
        });
      } else {
        demoAudioUnlocking = false;
        demoAudioUnlocked = true;
      }
    } catch (_) {
      demoAudioUnlocking = false;
      el.volume = 1.0;
    }
  }

  const MALE_VOICE_RE = /\bmale\b|ryan|guy|christopher|eric|andrew|brian|william|liam|connor|thomas|prabhat|mitchell|daniel|alex|oliver|arthur|tom|george|david|mark|gordon|aaron|rishi|malcolm|lee|evan|nathan|jamie/i;
  const FEMALE_VOICE_RE = /female|sonia|libby|aria|jenny|ava|emma|michelle|maisie|samantha|serena|martha|karen|moira|tessa|natasha|clara|neerja|molly|emily|nicky|fiona|allison|zoe|siri|stephanie|kate|google us english/i;
  const LEGACY_OR_NOVELTY_VOICE_RE = /microsoft (david|zira|mark|hazel|george|susan)\b|eloquence|espeak|\b(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|fred|ralph|kathy|junior|agnes|bruce|princess|vicki|victoria|albert|whisper|zarvox|trinoids|boing|bad news|good news|bells|bubbles|cellos|deranged|hysterical|pipe organ|bahh|wobble|superstar|jester)\b/i;

  function isMobileSpeechDevice(nav = (typeof navigator !== "undefined" ? navigator : null)) {
    if (!nav) return false;
    const ua = String(nav.userAgent || "");
    const plat = String(nav.platform || "");
    return /(iPhone|iPad|iPod|Android|Mobile|Silk)/i.test(ua) || (Number(nav.maxTouchPoints || 0) > 1 && /Mac/i.test(plat));
  }

  function isCompactOrLocalVoice(voice) {
    if (!voice) return true;
    const id = `${voice.name || ""} ${voice.voiceURI || ""}`;
    if (/online.*natural|natural.*online|neural|premium|enhanced|siri|-network\b|google (uk|us) english/i.test(id)) {
      return false;
    }
    return voice.localService !== false;
  }

  const DEMO_AUDIO_CLIPS = {
    demo_01_welcome: "audio/demo/demo_01_welcome.mp3",
    demo_02_lens_politics: "audio/demo/demo_02_lens_politics.mp3",
    demo_03_lens_religion: "audio/demo/demo_03_lens_religion.mp3",
    demo_04_lens_wealth: "audio/demo/demo_04_lens_wealth.mp3",
    demo_05_lens_age: "audio/demo/demo_05_lens_age.mp3",
    demo_06_lens_health: "audio/demo/demo_06_lens_health.mp3",
    demo_06b_lens_morals: "audio/demo/demo_06b_lens_morals.mp3",
    demo_07_ret_politics: "audio/demo/demo_07_ret_politics.mp3",
    demo_08_ret_religion: "audio/demo/demo_08_ret_religion.mp3",
    demo_09_ret_wealth: "audio/demo/demo_09_ret_wealth.mp3",
    demo_10_ret_age: "audio/demo/demo_10_ret_age.mp3",
    demo_11_ret_health: "audio/demo/demo_11_ret_health.mp3",
    demo_11b_ret_morals: "audio/demo/demo_11b_ret_morals.mp3",
    demo_12_stats_open: "audio/demo/demo_12_stats_open.mp3",
    demo_13_matrix_intro: "audio/demo/demo_13_matrix_intro.mp3",
    demo_14_matrix_row: "audio/demo/demo_14_matrix_row.mp3",
    demo_15_matrix_col: "audio/demo/demo_15_matrix_col.mp3",
    demo_16_matrix_clear: "audio/demo/demo_16_matrix_clear.mp3",
    demo_17_chats: "audio/demo/demo_17_chats.mp3",
    demo_18_rules_intro: "audio/demo/demo_18_rules_intro.mp3",
    demo_19_rules_dials: "audio/demo/demo_19_rules_dials.mp3",
    demo_20_rules_custom: "audio/demo/demo_20_rules_custom.mp3",
    demo_21_drama_intro: "audio/demo/demo_21_drama_intro.mp3",
    demo_22_drama_monarchy: "audio/demo/demo_22_drama_monarchy.mp3",
    demo_23_drama_techno: "audio/demo/demo_23_drama_techno.mp3",
    demo_24_drama_theocracy: "audio/demo/demo_24_drama_theocracy.mp3",
    demo_25_drama_war: "audio/demo/demo_25_drama_war.mp3",
    demo_25b_drama_peace: "audio/demo/demo_25b_drama_peace.mp3",
    demo_26_citizen_follow: "audio/demo/demo_26_citizen_follow.mp3",
    demo_27_tab_profile: "audio/demo/demo_27_tab_profile.mp3",
    demo_28_tab_family: "audio/demo/demo_28_tab_family.mp3",
    demo_29_tab_log: "audio/demo/demo_29_tab_log.mp3",
    demo_30_director: "audio/demo/demo_30_director.mp3",
    demo_31_shocks_intro: "audio/demo/demo_31_shocks_intro.mp3",
    demo_32_plague: "audio/demo/demo_32_plague.mp3",
    demo_33_outro: "audio/demo/demo_33_outro.mp3"
  };

  const demoAudioBlobUrlCache = new Map();
  const demoAudioFetchCache = new Map();

  function scoreDemoSpeechVoice(voice) {
    if (!voice || !voice.name) return 0;
    const n = voice.name;
    const uri = voice.voiceURI || "";
    if (LEGACY_OR_NOVELTY_VOICE_RE.test(n)) return 1;
    if (/google uk english female/i.test(n)) return 100;
    if (/\(premium\)/i.test(n)) return 96;
    const isNeural = /online.*natural|natural.*online|neural/i.test(n);
    if (isNeural && /sonia|libby|aria|jenny|ava|emma|michelle|maisie/i.test(n)) return 95;
    if (/\(enhanced\)/i.test(n)) return 92;
    if (/\bsiri\b/i.test(n)) return 91;
    if (isNeural) return 90;
    if (/-network\b/i.test(n) || /-network\b/i.test(uri)) return 88;
    if (/google us english/i.test(n)) return 85;
    if (/google uk english/i.test(n)) return 82;
    if (/google/i.test(n)) return 78;
    if (/samantha|serena|martha|karen|moira|tessa|ava|zoe|allison|nicky|fiona|daniel|arthur|oliver|aaron/i.test(n)) return 72;
    if (voice.localService === false) return 65;
    return 20;
  }

  function getDemoSpeechVoice() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
    try {
      const voices = window.speechSynthesis.getVoices();
      if (!voices || !voices.length) return cachedDemoVoice;
      const enVoices = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith("en"));
      const pool = enVoices.length ? enVoices : voices;
      let best = null;
      let bestScore = -1;
      for (let i = 0; i < pool.length; i++) {
        const s = scoreDemoSpeechVoice(pool[i]);
        if (s > bestScore) {
          bestScore = s;
          best = pool[i];
        }
      }
      cachedDemoVoice = best || null;
      return cachedDemoVoice;
    } catch (_) {
      return null;
    }
  }

  if (typeof window !== "undefined" && "speechSynthesis" in window && "onvoiceschanged" in window.speechSynthesis) {
    window.speechSynthesis.onvoiceschanged = () => {
      cachedDemoVoice = null;
      cachedCitizenVoicePools = null;
      getDemoSpeechVoice();
    };
  }

  function prefetchDemoAudio(clipId) {
    if (!clipId || !DEMO_AUDIO_CLIPS[clipId]) return;
    if (demoAudioBlobUrlCache.has(clipId) || demoAudioFetchCache.has(clipId)) return;
    if (typeof fetch !== "function" || typeof Blob === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") return;
    const p = fetch(DEMO_AUDIO_CLIPS[clipId] + "?v=1.5.0")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((buf) => {
        if (buf && buf.byteLength > 0) {
          const mp3Blob = new Blob([buf], { type: "audio/mpeg" });
          demoAudioBlobUrlCache.set(clipId, URL.createObjectURL(mp3Blob));
        }
        demoAudioFetchCache.delete(clipId);
      })
      .catch(() => {
        demoAudioFetchCache.delete(clipId);
      });
    demoAudioFetchCache.set(clipId, p);
  }

  function finishActiveDemoSpeech(markEnded = true) {
    if (activeDemoSpeechTimer !== null) {
      clearTimeout(activeDemoSpeechTimer);
      activeDemoSpeechTimer = null;
    }
    if (demoAudioEl) {
      demoAudioEl.onloadedmetadata = null;
      demoAudioEl.onended = null;
      demoAudioEl.onerror = null;
      try {
        demoAudioEl.pause();
      } catch (_) {}
    }
    if (activeDemoUtterance) {
      activeDemoUtterance.onend = null;
      activeDemoUtterance.onerror = null;
      activeDemoUtterance = null;
    }
    if (markEnded) {
      activeDemoSpeechEndedAt = performance.now();
    }
    const resolve = activeDemoSpeechResolve;
    activeDemoSpeechResolve = null;
    activeDemoSpeechPromise = null;
    if (resolve) resolve();
  }

  function stopDemoSpeech() {
    activeDemoSpeechGen++;
    finishActiveDemoSpeech(false);
    activeDemoSpeechMinEndAt = 0;
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
    } catch (_) {}
  }

  function speakDemoWithWebSpeech(spoken, myGen, reusePromise = false) {
    if (!spoken || typeof window === "undefined" || !("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
      if (reusePromise && myGen === activeDemoSpeechGen) finishActiveDemoSpeech(false);
      return;
    }
    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
      }
      const voice = getDemoSpeechVoice();
      const gentle = isMobileSpeechDevice() || isCompactOrLocalVoice(voice);
      const utter = new SpeechSynthesisUtterance(spoken);
      utter.lang = (voice && voice.lang) ? voice.lang : getDefaultSpeechLang();
      utter.rate = gentle ? 0.97 : 0.96;
      utter.pitch = gentle ? 1.02 : 1.07;
      utter.volume = 0.98;
      if (voice) utter.voice = voice;
      activeDemoUtterance = utter;
      if (!reusePromise || !activeDemoSpeechPromise) {
        activeDemoSpeechPromise = new Promise((resolve) => {
          activeDemoSpeechResolve = resolve;
        });
      }
      utter.onend = () => {
        if (myGen === activeDemoSpeechGen) finishActiveDemoSpeech(true);
      };
      utter.onerror = () => {
        if (myGen === activeDemoSpeechGen) finishActiveDemoSpeech(true);
      };
      const minSpeechMs = Math.max(1500, Math.round(spoken.length * 52) + 500);
      activeDemoSpeechMinEndAt = performance.now() + minSpeechMs;
      const maxWaitMs = Math.min(14000, Math.max(3000, Math.round(spoken.length * 105) + 2500));
      if (activeDemoSpeechTimer !== null) clearTimeout(activeDemoSpeechTimer);
      activeDemoSpeechTimer = setTimeout(() => {
        if (myGen === activeDemoSpeechGen) finishActiveDemoSpeech(true);
      }, maxWaitMs);
      window.speechSynthesis.speak(utter);
    } catch (_) {
      if (myGen === activeDemoSpeechGen) finishActiveDemoSpeech(false);
    }
  }

  function speakDemoText(text, clipId = null) {
    const myGen = ++activeDemoSpeechGen;
    finishActiveDemoSpeech(false);
    activeDemoSpeechMinEndAt = 0;
    if (!text) return;
    const spoken = String(text)
      .replace(/Coalition\s*×\s*Faith/gi, "Coalition by Faith")
      .replace(/Click\s*×/gi, "Click clear")
      .replace(/\s*—\s*/g, ", ")
      .replace(/×/g, "by")
      .replace(/&/g, "and")
      .trim();
    if (!spoken) return;

    if (clipId && DEMO_AUDIO_CLIPS[clipId]) {
      setPlaybackAudioSession();
      const el = getDemoAudioEl();
      if (el) {
        activeDemoSpeechPromise = new Promise((resolve) => {
          activeDemoSpeechResolve = resolve;
        });
        const estMinMs = Math.max(1500, Math.round(spoken.length * 52) + 450);
        activeDemoSpeechMinEndAt = performance.now() + estMinMs;
        activeDemoSpeechTimer = setTimeout(() => {
          if (myGen === activeDemoSpeechGen) finishActiveDemoSpeech(true);
        }, 15000);

        el.onloadedmetadata = () => {
          if (myGen !== activeDemoSpeechGen || !demoState.running) return;
          if (Number.isFinite(el.duration) && el.duration > 0) {
            const durMs = Math.max(800, Math.round(el.duration * 1000));
            activeDemoSpeechMinEndAt = performance.now() + durMs;
            if (activeDemoSpeechTimer !== null) clearTimeout(activeDemoSpeechTimer);
            activeDemoSpeechTimer = setTimeout(() => {
              if (myGen === activeDemoSpeechGen) finishActiveDemoSpeech(true);
            }, durMs + 1600);
          }
        };
        el.onended = () => {
          if (myGen === activeDemoSpeechGen) finishActiveDemoSpeech(true);
        };
        el.onerror = () => {
          if (myGen === activeDemoSpeechGen && demoState.running) {
            speakDemoWithWebSpeech(spoken, myGen, true);
          }
        };
        el.muted = false;
        el.volume = 1.0;
        el.src = demoAudioBlobUrlCache.get(clipId) || (DEMO_AUDIO_CLIPS[clipId] + "?v=1.5.0");
        try {
          el.load();
          const playPromise = el.play();
          if (playPromise && typeof playPromise.then === "function") {
            playPromise.then(() => {
              demoAudioUnlocked = true;
            }).catch(() => {
              if (myGen === activeDemoSpeechGen && demoState.running) {
                speakDemoWithWebSpeech(spoken, myGen, true);
              }
            });
          } else {
            demoAudioUnlocked = true;
          }
          return;
        } catch (_) {
          speakDemoWithWebSpeech(spoken, myGen, true);
          return;
        }
      }
    }

    speakDemoWithWebSpeech(spoken, myGen, false);
  }

  function narrateDemoStep(text, speak = true, clipId = null) {
    if (!text) {
      stopDemoSpeech();
      return;
    }
    if (speak && demoState.running) {
      speakDemoText(text, clipId);
    }
  }

  let cachedCitizenVoicePools = null;
  let audioReady = false;
  const soundPrompt = document.getElementById("sound-prompt");
  function refreshSoundState() {
    const ctx=crowdAudio.getContext();
    if(ctx) audioReady=ctx.state==="running";
    const waiting=ui.chatVoices && !audioReady;
    soundPrompt.hidden=!waiting;
    btnVoices?.classList.toggle("active",ui.chatVoices && audioReady);
    btnVoices?.setAttribute("aria-pressed",String(ui.chatVoices && audioReady));
    if(audioReady) syncCrowdAudioState();
  }
  function unlockSound() {
    if(!ui.chatVoices) return;
    crowdAudio.ensureStarted();
    const ctx=crowdAudio.getContext();
    if(!ctx) audioReady=true; // Speech or HTML audio only.
    else ctx.onstatechange=refreshSoundState;
    refreshSoundState();
  }
  let citizenVoiceBusy = false;
  let activeCitizenUtterance = null;
  let citizenVoiceTimer = null;
  let lastCitizenSpeechEndedAt = -10000;
  let nextCitizenSpeechAt = 0;
  let lastSpokenPersonId = null;
  let lastSpokenVoiceName = "";
  let lastSpokenPitch = 1.0;
  let lastSpokenRate = 1.0;
  const spokenBalloonKeys = [];
  const spokenBalloonSet = new Set();

  function sampleNearbyCrowdAudio() {
    if (!renderer || !sim || !sim.people) {
      return {
        density: 0,
        closeness: 0,
        femaleShare: 0.5,
        maleShare: 0.5,
        childShare: 0,
        elderShare: 0,
        activity: 0,
        sickShare: 0,
        distress: 0,
        liveliness: 0
      };
    }
    const camX = (renderer.camPos && Number.isFinite(renderer.camPos[0])) ? renderer.camPos[0] : (renderer.targetX || 0);
    const camZ = (renderer.camPos && Number.isFinite(renderer.camPos[2])) ? renderer.camPos[2] : (renderer.targetZ || 0);
    const tx = Number.isFinite(renderer.targetX) ? renderer.targetX : camX;
    const tz = Number.isFinite(renderer.targetZ) ? renderer.targetZ : camZ;
    const earX = camX * 0.45 + tx * 0.55;
    const earZ = camZ * 0.45 + tz * 0.55;
    const R = 380;
    const R2 = R * R;

    let totalW = 0;
    let femaleW = 0;
    let maleW = 0;
    let childW = 0;
    let elderW = 0;
    let movingW = 0;
    let sickW = 0;
    let fightW = 0;
    const coalW = [0, 0, 0, 0, 0];

    const people = sim.people;
    for (let i = 0; i < people.length; i++) {
      const p = people[i];
      if (!p || !p.alive) continue;
      const dx = p.x - earX;
      const dz = p.z - earZ;
      const d2 = dx * dx + dz * dz;
      if (d2 >= R2) continue;
      const wNorm = 1 - Math.sqrt(d2) / R;
      const w = wNorm * wNorm;
      totalW += w;
      if (p.sex === "M") maleW += w;
      else femaleW += w;
      if (p.age < 15) childW += w;
      else if (p.age >= 66) elderW += w;
      movingW += w * Math.min(1, p._walkAmp || 0);
      if ((p.health ?? 1) < 0.45) sickW += w;
      if (p._fightTimer > 0) fightW += w;
      const cIdx = p.coalition | 0;
      if (cIdx >= 0 && cIdx < 5) coalW[cIdx] += w;
    }

    const invW = totalW > 0.0001 ? 1 / totalW : 0;
    const femaleShare = totalW > 0.0001 ? femaleW * invW : 0.5;
    const maleShare = totalW > 0.0001 ? maleW * invW : 0.5;
    const childShare = totalW > 0.0001 ? childW * invW : 0;
    const elderShare = totalW > 0.0001 ? elderW * invW : 0;
    const activity = totalW > 0.0001 ? movingW * invW : 0;
    const sickShare = totalW > 0.0001 ? sickW * invW : 0;
    const fightShare = totalW > 0.0001 ? fightW * invW : 0;

    let coalMix = 0;
    if (totalW > 0.0001) {
      let maxShare = 0;
      for (let i = 0; i < 5; i++) {
        const s = coalW[i] * invW;
        if (s > maxShare) maxShare = s;
      }
      coalMix = Math.max(0, Math.min(1, (1 - maxShare) * 1.25));
    }

    const dist = Number.isFinite(renderer.distance) ? renderer.distance : 500;
    const closeness = Math.max(0, Math.min(1, 1 - (dist - 180) / 680));
    const density = Math.max(0, Math.min(1, Math.sqrt(totalW / 28)));
    const shockType = sim.shock && sim.shock.type ? sim.shock.type : "";
    const tension = sim.tensionLevel || 0;
    const conflict = sim.conflictIntensity || 0;
    const distress = Math.max(0, Math.min(1, sickShare * 1.25 + tension * 0.28 + fightShare * 1.4 + conflict * 0.35 + (shockType === "plague" || shockType === "famine" ? 0.35 : 0)));
    const liveliness = Math.max(0, Math.min(1, 0.35 + activity * 0.45 + childShare * 0.35 + coalMix * 0.25 + tension * 0.24 + fightShare * 0.9 + conflict * 0.35 + (shockType === "boom" ? 0.28 : 0) - sickShare * 0.25));

    return {
      density,
      closeness,
      femaleShare,
      maleShare,
      childShare,
      elderShare,
      activity,
      sickShare,
      fightShare,
      conflict,
      distress,
      liveliness
    };
  }

  function createCrowdAudioEngine(audioWindow = (typeof window !== "undefined" ? window : null)) {
    let ctx = null;
    let masterGain = null;
    let noiseBuffer = null;
    let lowBed = null;
    let midBedA = null;
    let midBedB = null;
    let highBed = null;
    let stepBed = null;
    let lastBurstsAt = 0;
    let lastClashAudioAt = 0;
    let failed = false;

    function buildNoiseBuffer(audioCtx) {
      const sampleRate = audioCtx.sampleRate || 44100;
      const len = Math.floor(sampleRate * 4);
      const buf = audioCtx.createBuffer(2, len, sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = buf.getChannelData(ch);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        let lastOut = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.09;
          b6 = white * 0.115926;
          lastOut = (lastOut + 0.025 * white) / 1.025;
          data[i] = pink * 0.72 + lastOut * 0.45;
        }
        // Smooth 64ms crossfade at buffer loop boundary
        const fade = Math.min(Math.floor(sampleRate * 0.064), Math.floor(len * 0.1));
        for (let i = 0; i < fade; i++) {
          const t = i / fade;
          data[i] = data[i] * t + data[len - fade + i] * (1 - t);
        }
      }
      return buf;
    }

    function createModulatedBed(filterType, freq, q, lfoHz, lfoDepth, panVal = 0) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = freq;
      filter.Q.value = q;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = lfoHz;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = lfoDepth;
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);

      src.connect(filter);
      if (ctx.createStereoPanner) {
        const panner = ctx.createStereoPanner();
        panner.pan.value = panVal;
        filter.connect(panner);
        panner.connect(gain);
      } else {
        filter.connect(gain);
      }
      gain.connect(masterGain);

      src.start(0, Math.random() * 2.5);
      lfo.start();
      return { filter, gain, lfo, lfoGain };
    }

    function playSilentUnlockSample(audioCtx) {
      if (!audioCtx || audioCtx.state === "closed") return;
      try {
        const sb = audioCtx.createBuffer(1, 1, 22050);
        const s = audioCtx.createBufferSource();
        s.buffer = sb;
        s.connect(audioCtx.destination);
        s.start(0);
      } catch (_) {}
    }

    function ensureStarted() {
      if (failed) return false;
      if (ctx) {
        if (ctx.state === "suspended" && ctx.resume) {
          ctx.resume().then(() => playSilentUnlockSample(ctx)).catch(() => {});
        } else {
          playSilentUnlockSample(ctx);
        }
        return true;
      }
      const AudioCtx = audioWindow && (audioWindow.AudioContext || audioWindow.webkitAudioContext);
      if (!AudioCtx) return false;
      try {
        ctx = new AudioCtx();
        masterGain = ctx.createGain();
        masterGain.gain.value = 0;
        masterGain.connect(ctx.destination);
        noiseBuffer = buildNoiseBuffer(ctx);

        lowBed = createModulatedBed("bandpass", 275, 1.8, 0.45, 0.05, -0.06);
        midBedA = createModulatedBed("bandpass", 560, 2.0, 2.7, 0.08, -0.14);
        midBedB = createModulatedBed("bandpass", 1180, 2.2, 4.1, 0.07, 0.14);
        highBed = createModulatedBed("bandpass", 1980, 2.4, 3.4, 0.05, 0.08);
        stepBed = createModulatedBed("lowpass", 170, 0.8, 1.8, 0.02, 0.0);

        if (ctx.state === "suspended" && ctx.resume) {
          ctx.resume().then(() => playSilentUnlockSample(ctx)).catch(() => {});
        } else {
          playSilentUnlockSample(ctx);
        }
        return true;
      } catch (_) {
        failed = true;
        ctx = null;
        return false;
      }
    }

    function triggerMurmurBurst(tel, nowMs) {
      if (!ctx || !noiseBuffer || !masterGain || ctx.state !== "running") return;
      try {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer;
        const offset = Math.random() * Math.max(0.5, noiseBuffer.duration - 0.8);
        const dur = 0.28 + Math.random() * 0.28;

        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        const brightBias = tel.femaleShare * 0.65 + tel.childShare * 0.9 - tel.elderShare * 0.25;
        filter.frequency.value = Math.max(260, Math.min(2100, 460 + brightBias * 440 + (Math.random() - 0.5) * 240));
        filter.Q.value = 2.6 + Math.random() * 1.4;

        const env = ctx.createGain();
        const t = ctx.currentTime;
        const peak = 0.04 + tel.density * 0.05;
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(peak, t + dur * 0.35);
        env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

        src.connect(filter);
        if (ctx.createStereoPanner) {
          const pan = ctx.createStereoPanner();
          pan.pan.value = (Math.random() * 2 - 1) * 0.65;
          filter.connect(pan);
          pan.connect(env);
        } else {
          filter.connect(env);
        }
        env.connect(masterGain);

        src.start(t, offset, dur + 0.05);
        src.stop(t + dur + 0.06);
        lastBurstsAt = nowMs;
      } catch (_) {}
    }

    function triggerClashImpact(tel, nowMs) {
      if (!ctx || !noiseBuffer || !masterGain || ctx.state !== "running") return;
      try {
        const t = ctx.currentTime;
        const intensity = Math.min(1, (tel.fightShare || 0) * 5 + (tel.conflict || 0) * 0.65);

        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(145 + Math.random() * 55, t);
        osc.frequency.exponentialRampToValueAtTime(48, t + 0.11);
        const punchEnv = ctx.createGain();
        punchEnv.gain.setValueAtTime(0.0001, t);
        punchEnv.gain.linearRampToValueAtTime(0.18 + intensity * 0.22, t + 0.01);
        punchEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
        osc.connect(punchEnv);
        punchEnv.connect(masterGain);
        osc.start(t);
        osc.stop(t + 0.15);

        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 1150 + Math.random() * 550;
        bp.Q.value = 1.8;
        const crackEnv = ctx.createGain();
        crackEnv.gain.setValueAtTime(0.0001, t);
        crackEnv.gain.linearRampToValueAtTime(0.10 + intensity * 0.14, t + 0.008);
        crackEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        src.connect(bp);
        if (ctx.createStereoPanner) {
          const pan = ctx.createStereoPanner();
          pan.pan.value = (Math.random() * 2 - 1) * 0.72;
          bp.connect(pan);
          pan.connect(crackEnv);
        } else {
          bp.connect(crackEnv);
        }
        crackEnv.connect(masterGain);
        src.start(t, Math.random() * Math.max(0.5, noiseBuffer.duration - 0.5), 0.14);
        src.stop(t + 0.15);
        lastClashAudioAt = nowMs;
      } catch (_) {}
    }

    function update(tel, state, nowMs = performance.now()) {
      if (!ctx || !masterGain) return;
      const t = ctx.currentTime || 0;
      const tau = 0.22;
      const muted = !state.enabled || state.paused || state.hidden;
      if (muted) {
        masterGain.gain.setTargetAtTime(0, t, 0.12);
        return;
      }

      const crowdLevel = tel.density * Math.pow(tel.closeness, 1.35);
      const duck = state.demoRunning ? 0.32 : (state.speaking ? 0.52 : 1.0);
      const maxMaster = 0.16 + (tel.conflict || 0) * 0.06;
      const targetMaster = Math.min(0.22, maxMaster * crowdLevel * duck);
      masterGain.gain.setTargetAtTime(targetMaster, t, tau);

      if (lowBed) {
        const lowFreq = 250 + (1 - tel.elderShare) * 45 - tel.maleShare * 20;
        lowBed.filter.frequency.setTargetAtTime(lowFreq, t, tau);
        lowBed.gain.gain.setTargetAtTime(0.24 + tel.maleShare * 0.24 + tel.elderShare * 0.18 + tel.distress * 0.10, t, tau);
      }
      if (midBedA && midBedB) {
        const shift = (tel.femaleShare - 0.5) * 140 + tel.childShare * 110 - tel.distress * 50;
        midBedA.filter.frequency.setTargetAtTime(Math.max(420, 540 + shift * 0.7), t, tau);
        midBedB.filter.frequency.setTargetAtTime(Math.max(920, 1180 + shift * 1.15), t, tau);
        const babble = (0.26 + tel.liveliness * 0.36) * (0.45 + 0.55 * tel.closeness);
        midBedA.gain.gain.setTargetAtTime(babble, t, tau);
        midBedB.gain.gain.setTargetAtTime(babble * (0.72 + tel.femaleShare * 0.35), t, tau);
      }
      if (highBed) {
        const highFreq = 1850 + tel.childShare * 420 + tel.liveliness * 180;
        highBed.filter.frequency.setTargetAtTime(highFreq, t, tau);
        highBed.gain.gain.setTargetAtTime((0.06 + tel.childShare * 0.42 + tel.liveliness * 0.16) * (1 - tel.distress * 0.45), t, tau);
      }
      if (stepBed) {
        stepBed.gain.gain.setTargetAtTime((0.08 + tel.activity * 0.28) * tel.density, t, tau);
      }

      if (!state.speaking && !state.demoRunning && tel.density > 0.14 && tel.closeness > 0.55) {
        const interval = 950 - tel.liveliness * 450;
        if (nowMs - lastBurstsAt >= interval) {
          triggerMurmurBurst(tel, nowMs);
        }
        if (((tel.fightShare || 0) > 0.015 || (tel.conflict || 0) > 0.48) && nowMs - lastClashAudioAt >= 360 + Math.random() * 290) {
          triggerClashImpact(tel, nowMs);
        }
      }
    }

    return { ensureStarted, update, sampleNearby: sampleNearbyCrowdAudio, getContext: () => ctx };
  }

  const crowdAudio = createCrowdAudioEngine();
  let lastCrowdAudioAt = 0;

  function syncCrowdAudioState(nowMs = performance.now()) {
    const tel = sampleNearbyCrowdAudio();
    crowdAudio.update(tel, {
      enabled: ui.chatVoices,
      paused: ui.paused,
      demoRunning: demoState.running,
      speaking: citizenVoiceBusy,
      hidden: typeof document !== "undefined" ? Boolean(document.hidden) : false
    }, nowMs);
    lastCrowdAudioAt = nowMs;
  }

  function tickCrowdAudio(nowMs) {
    if (!audioReady) return;
    if (nowMs - lastCrowdAudioAt < 120) return;
    syncCrowdAudioState(nowMs);
  }

  if (typeof window !== "undefined" && window.addEventListener) {
    const markVoiceInteraction = (e) => {
      if (!audioReady) {setPlaybackAudioSession(); unlockSound();}
      const tgt = e && e.target && e.target.closest ? e.target : null;
      const isDemoTrigger = Boolean(tgt && tgt.closest("#demo-pill-btn, #demo-invite-tip"));
      if (!isDemoTrigger && !demoState.running && ui.chatVoices) {
        unlockDemoAudioEl();
        if (ui.chatVoices) primeSpeechSynthesis();
      }
      const nowMs = performance.now();
      syncCrowdAudioState(nowMs);
      if (ui.chatVoices && !demoState.running && !ui.paused) {
        tickCitizenVoices(nowMs);
      }
    };
    window.addEventListener("pointerdown", markVoiceInteraction, {capture:true,passive:true});
    window.addEventListener("touchend", markVoiceInteraction, { capture: true, passive: true });
    window.addEventListener("click", markVoiceInteraction, { capture: true, passive: true });
    window.addEventListener("keydown", markVoiceInteraction, { capture: true, passive: true });
  }
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("visibilitychange", () => {
      lastNow=performance.now();
      if (document.hidden && citizenVoiceBusy) stopCitizenVoice();
      if (!document.hidden && ui.chatVoices) unlockSound();
      syncCrowdAudioState(performance.now());
    });
  }

  function getCitizenVoicePools(customVoices = null) {
    if (!customVoices && cachedCitizenVoicePools) return cachedCitizenVoicePools;
    const empty = { female: [], male: [], all: [] };
    if (!customVoices && (typeof window === "undefined" || !("speechSynthesis" in window))) return empty;
    try {
      const voices = customVoices || window.speechSynthesis.getVoices();
      if (!voices || !voices.length) return empty;
      const enVoices = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith("en"));
      const rawPool = enVoices.length ? enVoices : voices;
      const naturalPool = rawPool.filter((v) => !LEGACY_OR_NOVELTY_VOICE_RE.test(v.name || ""));
      const cleanPool = (naturalPool.length ? naturalPool : rawPool).slice().sort(
        (a, b) => scoreDemoSpeechVoice(b) - scoreDemoSpeechVoice(a)
      );
      const isTier1 = (v) => {
        const id = `${v.name || ""} ${v.voiceURI || ""}`;
        return /online.*natural|natural.*online|neural|\(premium\)|\(enhanced\)|\bsiri\b|-network\b/i.test(id);
      };
      const male = [];
      const female = [];
      for (let i = 0; i < cleanPool.length; i++) {
        const v = cleanPool[i];
        const n = v.name || "";
        if (MALE_VOICE_RE.test(n) && !/female/i.test(n)) {
          male.push(v);
        } else if (FEMALE_VOICE_RE.test(n)) {
          female.push(v);
        } else {
          female.push(v);
        }
      }
      const tier1Fem = female.filter(isTier1);
      const tier1Male = male.filter(isTier1);
      const tier1All = cleanPool.filter(isTier1);
      const result = {
        female: tier1Fem.length >= 3 ? tier1Fem : female,
        male: tier1Male.length >= 3 ? tier1Male : male,
        all: tier1All.length >= 6 ? tier1All : cleanPool
      };
      if (!customVoices) cachedCitizenVoicePools = result;
      return result;
    } catch (_) {
      return empty;
    }
  }

  function getEmotionProsody(b) {
    const key = String((b && (b.cat || b.kind)) || "").toLowerCase();
    const id = Math.abs(Math.trunc((b && b.personId) || 0));
    const txt = String((b && b.text) || "");
    let mood = "civic";
    let pitchDelta = (((id % 7) - 3) * 0.01);
    let rateDelta = 0;
    let volMult = 1.0;

    if (/birth|bond|coming_of_age|recovery|shock_boom|prosperity|gift|coronation|drama_altruism|drama_monarchy/.test(key)) {
      mood = "joyful";
      pitchDelta = 0.09;
      rateDelta = 0.08;
      volMult = 1.08;
    } else if (/outbreak|shock_plague|clash|battle|capture|flee|drama_riot|drama_war|drama_crusade|drama_revolution|drama_madmax|drama_chaos/.test(key)) {
      mood = "urgent";
      pitchDelta = 0.11;
      rateDelta = 0.13;
      volMult = 1.12;
    } else if (/debate|pol_shift|coalition|election|moral_dissent|moral_dilemma|drama_culture|drama_democracy|drama_dictatorship|drama_colonization|drama_communism/.test(key)) {
      mood = "emphatic";
      pitchDelta = (id % 2 === 0) ? 0.06 : -0.05;
      rateDelta = 0.09;
      volMult = 1.08;
    } else if (/decree|drama_revival|drama_theocracy/.test(key)) {
      mood = "fervent";
      pitchDelta = 0.07;
      rateDelta = 0.06;
      volMult = 1.07;
    } else if (/drama_gilded|drama_martial|drama_oligarchy|drama_techno|drama_capitalism/.test(key)) {
      mood = "sharp";
      pitchDelta = -0.05;
      rateDelta = 0.04;
      volMult = 1.04;
    } else if (/couple|toddler|caregiving|courting/.test(key)) {
      mood = "tender";
      pitchDelta = 0.05;
      rateDelta = -0.04;
      volMult = 0.96;
    } else if (/loss|separation|illness|shock_famine|struggle/.test(key)) {
      mood = "somber";
      pitchDelta = -0.10;
      rateDelta = -0.11;
      volMult = 0.86;
    } else if (/elder|elderhood|faith|faith_shift|secular|youth|migration|inheritance|drama_ai|drama_socialism|drama_secularism/.test(key)) {
      mood = "reflective";
      pitchDelta = -0.03;
      rateDelta = -0.06;
      volMult = 0.94;
    } else if (/merchant/.test(key)) {
      mood = "brisk";
      pitchDelta = -0.02;
      rateDelta = 0.06;
      volMult = 1.03;
    }

    if (txt.includes("!")) {
      pitchDelta += 0.04;
      rateDelta += 0.04;
      volMult *= 1.04;
    }
    if (txt.includes("?")) {
      pitchDelta += 0.05;
      rateDelta += 0.01;
    }
    if (txt.includes("...") || txt.includes("—")) {
      pitchDelta -= 0.03;
      rateDelta -= 0.05;
    }

    return { mood, pitchDelta, rateDelta, volMult };
  }

  function pickCitizenVoiceProfile(personId, sex, age, prevVoiceName = "", prevPitch = 1.0, prevRate = 1.0, prosody = null, customPools = null, forceMobile = null) {
    const pools = customPools || getCitizenVoicePools();
    const id = Math.abs(Math.trunc(personId || 0));
    const h1 = (((id * 2654435761) >>> 0) % 1000) / 1000;
    const h2 = (((id * 2246822519 + 17) >>> 0) % 1000) / 1000;
    const h3 = (((id * 3266489917 + 41) >>> 0) % 1000) / 1000;
    const genderPool = sex === "M" ? pools.male : pools.female;
    const pool = (genderPool && genderPool.length) ? genderPool : (pools.all || []);
    let voice = null;
    if (pool.length) {
      const idx = id % pool.length;
      voice = pool[idx];
      if (pool.length > 1 && voice && voice.name === prevVoiceName) {
        voice = pool[(idx + 1 + (id % Math.max(1, pool.length - 1))) % pool.length];
      }
    }
    const isMaleVoice = Boolean(voice && MALE_VOICE_RE.test(voice.name || "") && !/female/i.test(voice.name || ""));
    const gentleProsody = (typeof forceMobile === "boolean" ? forceMobile : isMobileSpeechDevice()) || isCompactOrLocalVoice(voice);
    let pitch = 1.0;
    let rate = 1.0;
    if (gentleProsody) {
      if (age < 15) {
        pitch = 1.03 + h1 * 0.02;
        rate = 1.01 + h2 * 0.04;
      } else if (age >= 64) {
        pitch = (sex === "M" ? 0.96 : 0.98) + h1 * 0.02;
        rate = 0.93 + h2 * 0.04;
      } else if (age < 32) {
        pitch = (sex === "M" ? 0.98 : 1.01) + h1 * 0.02;
        rate = 0.98 + h2 * 0.05;
      } else {
        pitch = (sex === "M" ? 0.97 : 1.00) + h1 * 0.02;
        rate = 0.95 + h2 * 0.06;
      }
      if (prosody) {
        pitch += (prosody.pitchDelta || 0) * 0.22;
        rate += (prosody.rateDelta || 0) * 0.35;
      }
      return {
        voice,
        pitch: Math.max(0.95, Math.min(1.05, pitch)),
        rate: Math.max(0.92, Math.min(1.06, rate))
      };
    }

    if (age < 15) {
      pitch = 1.14 + h1 * 0.14;
      rate = 1.03 + h2 * 0.12;
    } else if (age >= 64) {
      pitch = (sex === "M" ? 0.74 : 0.86) + h1 * 0.14;
      rate = 0.82 + h2 * 0.12;
    } else if (age < 32) {
      pitch = (sex === "M" ? (isMaleVoice ? 0.88 : 0.86) : 1.04) + h1 * 0.16;
      rate = 0.98 + h2 * 0.14;
    } else {
      pitch = (sex === "M" ? (isMaleVoice ? 0.80 : 0.78) : 0.94) + h1 * 0.18;
      rate = 0.90 + h2 * 0.17;
    }

    if (prosody) {
      pitch += prosody.pitchDelta || 0;
      rate += prosody.rateDelta || 0;
    }

    const vName = voice ? (voice.name || "") : "";
    if (vName && vName === prevVoiceName) {
      if (Math.abs(pitch - prevPitch) < 0.13) {
        const dir = prevPitch > (sex === "M" ? 0.92 : 1.06) ? -1 : 1;
        let shifted = prevPitch + dir * (0.14 + h3 * 0.05);
        if (shifted < 0.72 || shifted > 1.32) shifted = prevPitch - dir * (0.14 + h3 * 0.05);
        pitch = shifted;
      }
      if (Math.abs(rate - prevRate) < 0.07) {
        const rDir = prevRate > 1.0 ? -1 : 1;
        let rShifted = prevRate + rDir * 0.08;
        if (rShifted < 0.80 || rShifted > 1.22) rShifted = prevRate - rDir * 0.08;
        rate = rShifted;
      }
    }

    return {
      voice,
      pitch: Math.max(0.72, Math.min(1.32, pitch)),
      rate: Math.max(0.80, Math.min(1.22, rate))
    };
  }

  function finishCitizenVoice(nowMs = performance.now()) {
    readingBulletin = false;
    if (bulletinSource) {
      bulletinSource.onended = bulletinSource.onerror = null;
      if (bulletinSource.stop) { try { bulletinSource.stop(); } catch {} }
      else bulletinSource.pause();
      bulletinSource = null;
    }
    if (citizenVoiceTimer !== null) {
      clearTimeout(citizenVoiceTimer);
      citizenVoiceTimer = null;
    }
    if (activeCitizenUtterance) {
      activeCitizenUtterance.onend = null;
      activeCitizenUtterance.onerror = null;
      activeCitizenUtterance = null;
    }
    citizenVoiceBusy = false;
    lastCitizenSpeechEndedAt = nowMs;
    nextCitizenSpeechAt = nowMs + 4800 + Math.random() * 3400;
    if (renderer) renderer.speakingChatKey = null;
    syncCrowdAudioState(nowMs);
  }

  function stopCitizenVoice() {
    finishCitizenVoice(performance.now());
    if (demoState.running) return;
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
      }
    } catch (_) {}
  }

  async function playBulletinClip(clip, token) {
    const url = "audio/news/" + clip + ".wav?v=1.11.0";
    const current = () => activeCitizenUtterance === token;
    const done = () => { if (current()) finishCitizenVoice(); };
    try {
      const ctx = crowdAudio.getContext();
      if (ctx?.state==="running" && location.protocol !== "file:") {
        const response = await fetch(url);
        if (!response.ok) throw new Error("Missing news clip");
        const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
        if (!current()) return;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.onended = done;
        bulletinSource = source;
        source.start();
      } else {
        const audio = new Audio(url);
        bulletinSource = audio;
        audio.onended = audio.onerror = done;
        await audio.play();
      }
    } catch (_) { done(); }
  }

  function readBulletin(nowMs) {
    const {text, clip} = pendingBulletin;
    pendingBulletin = null;
    if (text === lastBulletin && nowMs-lastBulletinAt < 60000) return;
    if (citizenVoiceBusy) stopCitizenVoice();
    const synth = window.speechSynthesis;
    readingBulletin = citizenVoiceBusy = true;
    syncCrowdAudioState(nowMs);
    lastBulletin = text;
    lastBulletinAt = nowMs;
    const fallback = () => {
      clearTimeout(citizenVoiceTimer);
      const token = {};
      activeCitizenUtterance = token;
      citizenVoiceTimer = setTimeout(stopCitizenVoice, 12000);
      playBulletinClip(clip, token);
    };
    if (!synth || typeof SpeechSynthesisUtterance === "undefined" || !synth.getVoices().some(v=>/^en/i.test(v.lang))) return fallback();
    try {
      const utter = new SpeechSynthesisUtterance(text);
      const voice = getDemoSpeechVoice();
      if (voice?.lang?.startsWith("en")) utter.voice = voice;
      utter.lang = utter.voice?.lang || "en-US";
      utter.pitch = 0.94;
      utter.rate = 1.04;
      utter.volume = 0.95;
      activeCitizenUtterance = utter;
      utter.onstart = () => {
        if (activeCitizenUtterance !== utter) return;
        clearTimeout(citizenVoiceTimer);
        citizenVoiceTimer = setTimeout(stopCitizenVoice, 12000);
      };
      utter.onend = () => {
        if (activeCitizenUtterance === utter) finishCitizenVoice();
      };
      utter.onerror = () => {
        if (activeCitizenUtterance === utter) fallback();
      };
      // Some browsers accept speak() but never start or report an error.
      citizenVoiceTimer = setTimeout(() => {
        if (activeCitizenUtterance !== utter) return;
        fallback();
        synth.cancel();
      }, 1800);
      synth.speak(utter);
    } catch (_) { fallback(); }
  }

  function speakCitizenBalloon(b, nowMs) {
    if (!b || !b.text || typeof window === "undefined" || !("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") return;
    const spoken = String(b.text)
      .replace(/\.\.\./g, ", ")
      .replace(/\s*—\s*/g, ", ")
      .replace(/&/g, "and")
      .trim();
    if (!spoken) return;
    if (!spokenBalloonSet.has(b.key)) {
      spokenBalloonSet.add(b.key);
      spokenBalloonKeys.push(b.key);
      if (spokenBalloonKeys.length > 48) {
        const old = spokenBalloonKeys.shift();
        spokenBalloonSet.delete(old);
      }
    }
    const prosody = getEmotionProsody(b);
    const profile = pickCitizenVoiceProfile(b.personId, b.sex, b.age, lastSpokenVoiceName, lastSpokenPitch, lastSpokenRate, prosody);
    const distT = Math.max(0, Math.min(1, (b.camD - 130) / 310));
    const baseVol = 0.94 - distT * 0.62;
    const vol = Math.max(0.25, Math.min(1.0, baseVol * prosody.volMult));
    try {
      const utter = new SpeechSynthesisUtterance(spoken);
      utter.lang = (profile.voice && profile.voice.lang) ? profile.voice.lang : getDefaultSpeechLang();
      if (profile.voice) utter.voice = profile.voice;
      utter.pitch = profile.pitch;
      utter.rate = profile.rate;
      utter.volume = vol;
      citizenVoiceBusy = true;
      activeCitizenUtterance = utter;
      lastSpokenPersonId = b.personId;
      lastSpokenVoiceName = profile.voice ? profile.voice.name : "";
      lastSpokenPitch = profile.pitch;
      lastSpokenRate = profile.rate;
      if (renderer) renderer.speakingChatKey = b.key;
      syncCrowdAudioState(nowMs);
      utter.onend = () => finishCitizenVoice(performance.now());
      utter.onerror = () => finishCitizenVoice(performance.now());
      const maxMs = Math.min(7000, Math.max(2200, spoken.length * 95 + 1500));
      citizenVoiceTimer = setTimeout(() => finishCitizenVoice(performance.now()), maxMs);
      window.speechSynthesis.speak(utter);
    } catch (_) {
      finishCitizenVoice(nowMs);
    }
  }

  const CITIZEN_VOICE_MAX_CAM_DIST = 430;
  const CITIZEN_VOICE_STOP_CAM_DIST = 540;
  const CITIZEN_VOICE_MAX_SPEAKER_D = 420;

  function tickCitizenVoices(nowMs) {
    if (!ui.chatVoices || ui.paused || demoState.running || !audioReady || document.hidden) return;
    if (readingBulletin) {
      if (!renderer.directed || directorNote.hidden) stopCitizenVoice();
      return;
    }
    if (pendingBulletin && renderer.directed && !directorNote.hidden && !directorNote.classList.contains("faded")) {
      readBulletin(nowMs);
      if (readingBulletin) return;
    }
    if (citizenVoiceBusy) {
      if (renderer && renderer.distance > CITIZEN_VOICE_STOP_CAM_DIST) {
        stopCitizenVoice();
      }
      return;
    }
    if (!renderer || renderer.distance > CITIZEN_VOICE_MAX_CAM_DIST) return;
    const visible = renderer.visibleChatBalloons;
    if (!visible || !visible.length) return;
    if (typeof window !== "undefined" && "speechSynthesis" in window && window.speechSynthesis.speaking) return;

    let replyCand = null;
    if (lastSpokenPersonId !== null) {
      for (let i = 0; i < visible.length; i++) {
        const c = visible[i];
        if (c.replyToId === lastSpokenPersonId && !spokenBalloonSet.has(c.key) && c.lifeT < 0.80 && c.camD <= 460) {
          replyCand = c;
          break;
        }
      }
    }
    if (replyCand) {
      if (nowMs >= lastCitizenSpeechEndedAt + 280) {
        speakCitizenBalloon(replyCand, nowMs);
      }
      return;
    }

    if (nowMs < nextCitizenSpeechAt) return;

    // Tier 1: Always prefer unspoken ambient conversations (especially 2-person opener+reply pairs)
    let best = null;
    let bestRank = -1e9;
    for (let i = 0; i < visible.length; i++) {
      const c = visible[i];
      if (c.isAmbient && !spokenBalloonSet.has(c.key) && c.lifeT < 0.72 && c.camD <= CITIZEN_VOICE_MAX_SPEAKER_D) {
        const rank = (c.hasReply ? 1000 : 0) - c.camD * 0.5 + c.score * 0.25;
        if (rank > bestRank) {
          bestRank = rank;
          best = c;
        }
      }
    }
    // Tier 2: Fall back to closest unspoken life-event balloon if no ambient conversation is waiting
    if (!best) {
      for (let i = 0; i < visible.length; i++) {
        const c = visible[i];
        if (!spokenBalloonSet.has(c.key) && c.lifeT < 0.72 && c.camD <= CITIZEN_VOICE_MAX_SPEAKER_D) {
          if (!best || c.score > best.score) {
            best = c;
          }
        }
      }
    }
    if (best) {
      speakCitizenBalloon(best, nowMs);
    }
  }

  function stopDemo() {
    demoState.running = false;
    demoState.runId++;
    narrateDemoStep("");
    stopDemoSpeech();
    lastCitizenSpeechEndedAt = performance.now() - 400;
    nextCitizenSpeechAt = performance.now() + 1800;
    syncCrowdAudioState(performance.now());
    setCamMenuOpen(false);
    setShockMenuOpen(false);
    setDramaMenuOpen(false);
    if (demoState.rafId !== null) {
      cancelAnimationFrame(demoState.rafId);
      demoState.rafId = null;
    }
    if (demoState.timerId !== null) {
      clearTimeout(demoState.timerId);
      demoState.timerId = null;
    }
    if (demoCursor) {
      demoCursor.classList.add("hidden");
      demoCursor.classList.remove("clicking");
    }
    if (demoCursorRipple) {
      demoCursorRipple.classList.remove("pop");
    }
    if (demoMatrixEl) {
      demoMatrixEl.classList.remove("demo-highlight");
    }
    if (tabPaneChats) {
      tabPaneChats.classList.remove("demo-highlight");
    }
    if (tabPaneRules) {
      tabPaneRules.classList.remove("demo-highlight");
    }
    if (dramaPillBtn) {
      dramaPillBtn.classList.remove("demo-highlight");
    }
    if (dramaMenu) {
      dramaMenu.classList.remove("demo-highlight");
    }
    if (shockPillBtn) {
      shockPillBtn.classList.remove("demo-highlight");
    }
    if (shockMenu) {
      shockMenu.classList.remove("demo-highlight");
    }
    if (btnBoom && btnBoom.parentElement) {
      btnBoom.parentElement.classList.remove("demo-highlight");
    }
    if (demoPillBtn) demoPillBtn.classList.remove("running");
    if (demoPillIcon) demoPillIcon.innerHTML = "&#9654;";
    if (demoPillLabel) demoPillLabel.textContent = "Demo";
  }

  function demoWait(ms, runId) {
    return new Promise((resolve) => {
      if (!demoState.running || demoState.runId !== runId) {
        resolve(false);
        return;
      }
      demoState.timerId = setTimeout(() => {
        demoState.timerId = null;
        resolve(demoState.running && demoState.runId === runId);
      }, ms);
    });
  }

  async function waitForDemoSpeech(runId, tailPauseMs = 520) {
    if (!demoState.running || demoState.runId !== runId) return false;
    const hadPromise = Boolean(activeDemoSpeechPromise);
    if (activeDemoSpeechPromise) {
      await activeDemoSpeechPromise;
      if (!demoState.running || demoState.runId !== runId) return false;
    }
    if (activeDemoSpeechMinEndAt > 0) {
      const minRemaining = activeDemoSpeechMinEndAt - performance.now();
      if (minRemaining > 16) {
        if (!(await demoWait(Math.ceil(minRemaining), runId))) return false;
      }
      activeDemoSpeechMinEndAt = 0;
    }
    if (tailPauseMs > 0) {
      if (hadPromise || activeDemoSpeechEndedAt <= 0) {
        return await demoWait(tailPauseMs, runId);
      }
      const remaining = tailPauseMs - (performance.now() - activeDemoSpeechEndedAt);
      if (remaining > 16) return await demoWait(Math.ceil(remaining), runId);
    }
    return demoState.running && demoState.runId === runId;
  }

  function moveCursorTo(target, durationMs, runId, offsetX = 0, offsetY = 0) {
    return new Promise((resolve) => {
      if (!target || !demoState.running || demoState.runId !== runId) {
        resolve(false);
        return;
      }
      const startX = demoState.x;
      const startY = demoState.y;
      let lastX = startX;
      let lastY = startY;
      const startT = performance.now();

      function resolveTargetPoint() {
        const res = typeof target === "function" ? target() : target;
        if (!res) return null;
        if (typeof res.getBoundingClientRect === "function") {
          const rect = res.getBoundingClientRect();
          if (rect.width <= 0 && rect.height <= 0) return null;
          return { x: rect.left + rect.width * 0.5 + offsetX, y: rect.top + rect.height * 0.5 + offsetY };
        }
        if (typeof res.x === "number" && typeof res.y === "number") {
          return { x: res.x + offsetX, y: res.y + offsetY };
        }
        return null;
      }

      function stepMove(now) {
        if (!demoState.running || demoState.runId !== runId) {
          demoState.rafId = null;
          resolve(false);
          return;
        }
        const pt = resolveTargetPoint();
        if (pt) {
          lastX = pt.x;
          lastY = pt.y;
        }
        const rawT = Math.min(1, (now - startT) / Math.max(1, durationMs));
        const ease = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
        setDemoCursorPos(startX + (lastX - startX) * ease, startY + (lastY - startY) * ease);

        if (rawT < 1) {
          demoState.rafId = requestAnimationFrame(stepMove);
        } else {
          demoState.rafId = null;
          resolve(true);
        }
      }

      demoState.rafId = requestAnimationFrame(stepMove);
    });
  }

  async function pulseCursorClick(runId) {
    if (!demoState.running || demoState.runId !== runId) return false;
    if (demoCursor) demoCursor.classList.add("clicking");
    if (demoCursorRipple) {
      demoCursorRipple.classList.remove("pop");
      void demoCursorRipple.offsetWidth;
      demoCursorRipple.classList.add("pop");
    }
    const ok = await demoWait(200, runId);
    if (demoCursor) demoCursor.classList.remove("clicking");
    return ok;
  }

  function pickDemoCitizen() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cx = w * 0.5;
    const cy = h * 0.52;
    let best = null;
    let bestScore = -1e9;
    let fallback = null;

    for (let i = 0; i < sim.people.length; i++) {
      const p = sim.people[i];
      if (!p.alive) continue;
      const py = (sim.getTerrainHeight ? sim.getTerrainHeight(p.x, p.z) : 0) + (p.height || 22) * 0.55;
      const pt = renderer.worldToScreen(p.x, py, p.z);
      if (!pt.visible) continue;
      if (pt.x >= 60 && pt.x <= w - 60 && pt.y >= 80 && pt.y <= h - 80) {
        if (!fallback) fallback = p;
      }
      if (pt.x < 160 || pt.x > w - 160 || pt.y < 150 || pt.y > h - 150) continue;
      const distCenter = Math.hypot(pt.x - cx, pt.y - cy);
      const score =
        (p.partner && p.partner.alive ? 4 : 0) +
        Math.min(3, p.childrenIds.length) * 2 +
        p.parentIds.length * 2 +
        (p.lifeLog.length > 1 ? 2 : 0) -
        distCenter * 0.003;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best || fallback || sim.people[0] || null;
  }

  async function runDemo() {
    if (demoState.running) {
      stopDemo();
      return;
    }
    if (!demoPillBtn || !demoCursor) return;

    setPlaybackAudioSession();
    crowdAudio.ensureStarted();
    stopCitizenVoice();
    const runId = ++demoState.runId;
    demoState.running = true;
    demoPillBtn.classList.add("running");
    if (demoPillIcon) demoPillIcon.innerHTML = "&#9632;";
    if (demoPillLabel) demoPillLabel.textContent = "Stop";

    const startRect = demoPillBtn.getBoundingClientRect();
    setDemoCursorPos(startRect.left + startRect.width * 0.5, startRect.top + startRect.height * 0.5);
    demoCursor.classList.remove("hidden");

    const origLens = ui.lens;
    setLensMenuOpen(false);
    // Start clip 1 synchronously inside the user's tap/click gesture so mobile Safari/Chrome allows audio!
    narrateDemoStep("Welcome! Let's start by exploring the different lenses.", true, "demo_01_welcome");
    prefetchDemoAudio("demo_02_lens_politics");
    if (!(await demoWait(220, runId))) return;

    // 1. Move to Lens pill and open it
    if (!(await moveCursorTo(lensPillBtn, 900, runId))) return;
    if (!(await demoWait(220, runId))) return;
    if (!(await pulseCursorClick(runId))) return;
    setLensMenuOpen(true);
    if (!(await demoWait(550, runId))) return;
    if (!(await waitForDemoSpeech(runId))) return;

    // 2. Cycle through every lens option, ending back on the original lens
    const allLenses = ["politics", "religion", "wealth", "age", "health", "morals"];
    const lensCopy = {
      politics: "Here's the political landscape across the cities.",
      religion: "Now let's see how the faiths are distributed.",
      wealth: "This view highlights wealth and prosperity.",
      age: "You can also spot the generations by age.",
      health: "And check the overall health of the crowd.",
      morals: "Now let's view each citizen's moral compass—Compassion, Justice, Liberty, Order, Loyalty, and Sanctity."
    };
    const lensClipIds = {
      politics: "demo_02_lens_politics",
      religion: "demo_03_lens_religion",
      wealth: "demo_04_lens_wealth",
      age: "demo_05_lens_age",
      health: "demo_06_lens_health",
      morals: "demo_06b_lens_morals"
    };
    const lensReturnCopy = {
      politics: "Let's head back to the political view.",
      religion: "Let's return to the faith view.",
      wealth: "Let's head back to the wealth view.",
      age: "Let's return to the age view.",
      health: "Let's return to the health view.",
      morals: "Let's return to the morals view."
    };
    const lensReturnClipIds = {
      politics: "demo_07_ret_politics",
      religion: "demo_08_ret_religion",
      wealth: "demo_09_ret_wealth",
      age: "demo_10_ret_age",
      health: "demo_11_ret_health",
      morals: "demo_11b_ret_morals"
    };
    const startIdx = Math.max(0, allLenses.indexOf(origLens));
    const cycleOrder = [];
    for (let step = 1; step <= allLenses.length; step++) {
      cycleOrder.push(allLenses[(startIdx + step) % allLenses.length]);
    }
    prefetchDemoAudio("demo_12_stats_open");

    for (let i = 0; i < cycleOrder.length; i++) {
      const lensKey = cycleOrder[i];
      const isLast = i === cycleOrder.length - 1;
      const optBtn = document.querySelector(`#lens-group .lens-option[data-lens="${lensKey}"]`);
      if (optBtn) {
        const clip = isLast ? lensReturnClipIds[lensKey] : lensClipIds[lensKey];
        narrateDemoStep(isLast ? (lensReturnCopy[lensKey] || "Let's head back where we started.") : (lensCopy[lensKey] || `Taking a look at ${lensKey}.`), true, clip || null);
        if (!(await moveCursorTo(optBtn, 680, runId))) return;
        if (!(await demoWait(180, runId))) return;
        if (!(await pulseCursorClick(runId))) return;
        setLens(lensKey);
      }
      if (!(await demoWait(isLast ? 1150 : 1650, runId))) return;
      if (!(await waitForDemoSpeech(runId))) return;
    }

    // 3. Close the Lens menu
    narrateDemoStep("Closing lenses", false);
    if (!(await moveCursorTo(lensPillBtn, 620, runId))) return;
    if (!(await demoWait(160, runId))) return;
    if (!(await pulseCursorClick(runId))) return;
    setLensMenuOpen(false);
    if (!(await demoWait(450, runId))) return;

    // 4. Move to bottom-right HUD pill and open Society panel to show the matrix
    prefetchDemoAudio("demo_13_matrix_intro");
    prefetchDemoAudio("demo_14_matrix_row");
    narrateDemoStep("Next, let's open the Society Stats panel.", true, "demo_12_stats_open");
    if (sidebar.classList.contains("hidden")) {
      if (!(await moveCursorTo(hudPill, 1050, runId))) return;
      if (!(await demoWait(220, runId))) return;
      if (!(await pulseCursorClick(runId))) return;
      setHudVisible(true);
    }
    setStudioTab("stats");
    if (!matrixCache) updateSidebar(true);
    clearChartSeries();
    if (!(await demoWait(600, runId))) return;
    if (!(await waitForDemoSpeech(runId))) return;

    // 5. Move over Coalition x Faith matrix and click row/column headers to plot specific series
    if (demoMatrixEl) {
      prefetchDemoAudio("demo_15_matrix_col");
      prefetchDemoAudio("demo_16_matrix_clear");
      narrateDemoStep("Here's how political coalitions and faiths overlap.", true, "demo_13_matrix_intro");
      if (!(await moveCursorTo(demoMatrixEl, 760, runId))) return;
      demoMatrixEl.classList.add("demo-highlight");
      if (!(await demoWait(1650, runId))) return;
      if (!(await waitForDemoSpeech(runId))) return;

      if (matrixCache && matrixCache.rowHeads && matrixCache.colHeads) {
        narrateDemoStep("Tap any coalition row to track it on the graph.", true, "demo_14_matrix_row");
        if (matrixCache.rowHeads[1]) {
          if (!(await moveCursorTo(matrixCache.rowHeads[1], 640, runId))) return;
          if (!(await demoWait(180, runId))) return;
          if (!(await pulseCursorClick(runId))) return;
          toggleChartSeries("pol:1");
          if (!(await demoWait(1200, runId))) return;
        }
        if (matrixCache.rowHeads[0]) {
          if (!(await moveCursorTo(matrixCache.rowHeads[0], 640, runId))) return;
          if (!(await demoWait(180, runId))) return;
          if (!(await pulseCursorClick(runId))) return;
          toggleChartSeries("pol:0");
          if (!(await demoWait(1200, runId))) return;
        }
        if (!(await waitForDemoSpeech(runId))) return;

        narrateDemoStep("You can layer faith groups right alongside them.", true, "demo_15_matrix_col");
        if (matrixCache.colHeads[0]) {
          if (!(await moveCursorTo(matrixCache.colHeads[0], 640, runId))) return;
          if (!(await demoWait(180, runId))) return;
          if (!(await pulseCursorClick(runId))) return;
          toggleChartSeries("rel:0");
          if (!(await demoWait(1250, runId))) return;
        }
        if (matrixCache.colHeads[4]) {
          if (!(await moveCursorTo(matrixCache.colHeads[4], 640, runId))) return;
          if (!(await demoWait(180, runId))) return;
          if (!(await pulseCursorClick(runId))) return;
          toggleChartSeries("rel:4");
          if (!(await demoWait(1250, runId))) return;
        }
        if (!(await waitForDemoSpeech(runId))) return;

        if (matrixCache.corner) {
          narrateDemoStep("And hit clear anytime to reset the chart.", true, "demo_16_matrix_clear");
          if (!(await moveCursorTo(matrixCache.corner, 640, runId))) return;
          if (!(await demoWait(180, runId))) return;
          if (!(await pulseCursorClick(runId))) return;
          clearChartSeries();
          if (!(await demoWait(1100, runId))) return;
          if (!(await waitForDemoSpeech(runId))) return;
        }
      } else {
        if (!(await demoWait(1800, runId))) return;
      }

      demoMatrixEl.classList.remove("demo-highlight");
    }

    // 5b. Switch to the Chats tab and showcase live conversation counts
    prefetchDemoAudio("demo_17_chats");
    prefetchDemoAudio("demo_18_rules_intro");
    const chatsTabBtn = document.querySelector('[data-studio-tab="chats"]');
    if (chatsTabBtn && tabPaneChats) {
      narrateDemoStep("Over in Chats, you can follow live conversations across every city.", true, "demo_17_chats");
      if (!(await moveCursorTo(chatsTabBtn, 720, runId))) return;
      if (!(await demoWait(200, runId))) return;
      if (!(await pulseCursorClick(runId))) return;
      setStudioTab("chats");
      if (sidebar) sidebar.scrollTop = 0;
      if (!(await demoWait(450, runId))) return;
      if (!(await moveCursorTo(tabPaneChats, 640, runId))) return;
      tabPaneChats.classList.add("demo-highlight");
      if (!(await demoWait(1600, runId))) return;
      if (sidebar && sidebar.scrollHeight > sidebar.clientHeight + 20) {
        sidebar.scrollTo({ top: Math.min(300, sidebar.scrollHeight - sidebar.clientHeight), behavior: "smooth" });
        if (!(await demoWait(1650, runId))) return;
        sidebar.scrollTo({ top: 0, behavior: "smooth" });
        if (!(await demoWait(450, runId))) return;
      } else {
        if (!(await demoWait(1400, runId))) return;
      }
      if (!(await waitForDemoSpeech(runId))) return;
      tabPaneChats.classList.remove("demo-highlight");
    }

    // 5c. Switch to the Rules tab inside Society panel and explain Climate Dials + Group Rules
    prefetchDemoAudio("demo_19_rules_dials");
    prefetchDemoAudio("demo_20_rules_custom");
    prefetchDemoAudio("demo_21_drama_intro");
    const rulesTabBtn = document.querySelector('[data-studio-tab="rules"]');
    if (rulesTabBtn && tabPaneRules) {
      narrateDemoStep("Under Rules, you can reshape how groups treat each other.", true, "demo_18_rules_intro");
      if (!(await moveCursorTo(rulesTabBtn, 700, runId))) return;
      if (!(await demoWait(180, runId))) return;
      if (!(await pulseCursorClick(runId))) return;
      setStudioTab("rules");
      if (sidebar) sidebar.scrollTop = 0;
      tabPaneRules.classList.add("demo-highlight");
      if (!(await demoWait(700, runId))) return;
      if (!(await waitForDemoSpeech(runId))) return;

      narrateDemoStep("Dial Tribalism, Wealth Gap, and Volatility up to drive enclaves, inequality, and sharp shifts.", true, "demo_19_rules_dials");
      if (dialTribalismEl) {
        if (!(await moveCursorTo(dialTribalismEl, 760, runId))) return;
      }
      if (!(await demoWait(1100, runId))) return;
      if (!(await waitForDemoSpeech(runId))) return;

      if (sidebar && sidebar.scrollHeight > sidebar.clientHeight + 20) {
        sidebar.scrollTo({ top: Math.min(340, sidebar.scrollHeight - sidebar.clientHeight), behavior: "smooth" });
        if (!(await demoWait(650, runId))) return;
      }
      narrateDemoStep("Or build custom group rules — like forcing rival parties to clash, taxing elites, or rallying a faith.", true, "demo_20_rules_custom");
      if (btnAddRuleEl) {
        if (!(await moveCursorTo(btnAddRuleEl, 760, runId))) return;
      }
      if (!(await demoWait(1150, runId))) return;
      if (!(await waitForDemoSpeech(runId))) return;

      if (sidebar) sidebar.scrollTop = 0;
      tabPaneRules.classList.remove("demo-highlight");
    }

    // 5d. Open Drama pill menu right after Rules and walk through the 4 scenario categories
    if (dramaPillBtn && dramaMenu) {
      prefetchDemoAudio("demo_22_drama_monarchy");
      prefetchDemoAudio("demo_23_drama_techno");
      narrateDemoStep("Or jump into twenty-one ready-made scenarios across Governance, Economy, Ideology, and War.", true, "demo_21_drama_intro");
      dramaPillBtn.classList.add("demo-highlight");
      if (!(await moveCursorTo(dramaPillBtn, 920, runId))) return;
      if (!(await demoWait(200, runId))) return;
      if (!(await pulseCursorClick(runId))) return;
      dramaPillBtn.classList.remove("demo-highlight");
      setDramaMenuOpen(true);
      dramaMenu.classList.add("demo-highlight");
      if (!(await demoWait(650, runId))) return;
      if (!(await waitForDemoSpeech(runId))) return;

      const dramaTour = [
        {
          id: "monarchy",
          clip: "demo_22_drama_monarchy",
          lens: "morals",
          text: "Under Governance, Monarchy crowns a hereditary Sovereign at the Capital—loyalty rallies behind the throne while Liberty dissidents question inherited rule."
        },
        {
          id: "techno_lords",
          clip: "demo_23_drama_techno",
          lens: "wealth",
          text: "In Economy, Techno Lords turns affluent hubs into tech metropoles draining tribute from outer hills with mechanized patrols."
        },
        {
          id: "theocracy",
          clip: "demo_24_drama_theocracy",
          lens: "religion",
          text: "Or try Theocracy, where clerical decrees unify city halls under sacred law and Sanctity anchors every neighborhood."
        },
        {
          id: "city_war",
          clip: "demo_25_drama_war",
          lens: "politics",
          text: "In War and Chaos, City-State War launches rival warbands across the valley to clash in the streets and capture opposing halls."
        },
        {
          id: "pluralism",
          clip: "demo_25b_drama_peace",
          lens: "politics",
          text: "And whenever society heats up, the Peace reset button right here restores calm, open mixing from any tab."
        }
      ];
      prefetchDemoAudio("demo_24_drama_theocracy");
      prefetchDemoAudio("demo_25_drama_war");
      prefetchDemoAudio("demo_25b_drama_peace");

      for (let i = 0; i < dramaTour.length; i++) {
        const sc = dramaTour[i];
        setDramaMenuOpen(true);
        if (sc.id !== "pluralism") {
          const scCat = (SCENARIO_META[sc.id] && SCENARIO_META[sc.id].cat) || "governance";
          setDramaTab(scCat);
        }
        const btn = sc.id === "pluralism"
          ? document.getElementById("btn-drama-peace")
          : dramaMenu.querySelector(`[data-social-preset="${sc.id}"]`);
        narrateDemoStep(sc.text, true, sc.clip);
        if (btn) {
          if (!(await moveCursorTo(btn, 680, runId))) return;
          if (!(await demoWait(180, runId))) return;
          if (!(await pulseCursorClick(runId))) return;
        }
        sim.applySocialPreset(sc.id);
        renderRulesUI();
        setLens(sc.lens);
        if (!(await demoWait(1400, runId))) return;
        if (!(await waitForDemoSpeech(runId))) return;
      }

      dramaMenu.classList.remove("demo-highlight");
      setDramaMenuOpen(false);
      if (!(await demoWait(350, runId))) return;
    }

    // 6. Close the Society panel
    prefetchDemoAudio("demo_26_citizen_follow");
    prefetchDemoAudio("demo_27_tab_profile");
    if (sidebarToggle) {
      narrateDemoStep("Tucking the panel away", false);
      if (!(await moveCursorTo(sidebarToggle, 740, runId))) return;
      if (!(await demoWait(200, runId))) return;
      if (!(await pulseCursorClick(runId))) return;
      setHudVisible(false);
      if (!(await demoWait(500, runId))) return;
    }

    // 7. Select a visible individual to open their compact Citizen ID card
    const chosen = pickDemoCitizen();
    if (chosen) {
      prefetchDemoAudio("demo_28_tab_family");
      prefetchDemoAudio("demo_29_tab_log");
      prefetchDemoAudio("demo_30_director");
      narrateDemoStep(`Want a closer look? Let's follow ${chosen.name}.`, true, "demo_26_citizen_follow");
      const targetCitizenPt = () => {
        const cy = (sim.getTerrainHeight ? sim.getTerrainHeight(chosen.x, chosen.z) : 0) + (chosen.height || 22) * 0.55;
        const pt = renderer.worldToScreen(chosen.x, cy, chosen.z);
        return pt.visible ? { x: pt.x, y: pt.y } : null;
      };
      if (!(await moveCursorTo(targetCitizenPt, 1000, runId))) return;
      if (!(await demoWait(220, runId))) return;
      if (!(await pulseCursorClick(runId))) return;
      cancelCardDismiss();
      ui.selectedId = chosen.id;
      ui.followSelected = Boolean(chosen.alive);
      ui.cardExpanded = false;
      ui.cardTab = "profile";
      ui.eventCam = null;
      setActiveCamPresetChip("atlas");
      setCamNote(`Following ${chosen.name}`);
      updateInspector(true);
      if (!(await demoWait(1250, runId))) return;
      if (!(await waitForDemoSpeech(runId))) return;

      // 8. Click through Profile, Family, and Log tabs on the Citizen ID card, then close it
      const demoTabs = [
        ["profile", 1750],
        ["family", 1750],
        ["log", 1600]
      ];
      const tabCaptions = {
        profile: "Here's their personal profile and background.",
        family: "You can browse their partner, parents, and children.",
        log: "And read through the key moments of their life."
      };
      const tabClipIds = {
        profile: "demo_27_tab_profile",
        family: "demo_28_tab_family",
        log: "demo_29_tab_log"
      };
      for (let i = 0; i < demoTabs.length; i++) {
        const [tabKey, dwellMs] = demoTabs[i];
        const findTabBtn = () => inspectorBody.querySelector(`[data-cid-tab="${tabKey}"]`);
        if (findTabBtn()) {
          narrateDemoStep(tabCaptions[tabKey] || "Inspecting citizen details", true, tabClipIds[tabKey] || null);
          if (!(await moveCursorTo(findTabBtn, 680, runId))) return;
          if (!(await demoWait(180, runId))) return;
          if (!(await pulseCursorClick(runId))) return;
          drawerAnimateOnce = true;
          ui.cardExpanded = true;
          ui.cardTab = tabKey;
          updateInspector(true);
          if (!(await demoWait(dwellMs, runId))) return;
          if (!(await waitForDemoSpeech(runId))) return;
        }
      }

      narrateDemoStep("Now let's pull back out to the Director camera.", true, "demo_30_director");
      const findCloseBtn = () => inspectorBody.querySelector('[data-cid-action="close"]');
      if (findCloseBtn()) {
        if (!(await moveCursorTo(findCloseBtn, 660, runId))) return;
        if (!(await demoWait(180, runId))) return;
        if (!(await pulseCursorClick(runId))) return;
      }
      cancelCardDismiss();
      ui.selectedId = null;
      ui.followSelected = false;
      ui.cardExpanded = false;
      ui.cardTab = "profile";
      updateInspector(true);
      applyCameraPreset("director");
      if (!(await demoWait(850, runId))) return;
      if (!(await waitForDemoSpeech(runId))) return;
    }

    // 9. Open Shock pill menu and trigger a Plague shock
    prefetchDemoAudio("demo_31_shocks_intro");
    prefetchDemoAudio("demo_32_plague");
    prefetchDemoAudio("demo_33_outro");
    if (shockPillBtn && btnPlague) {
      narrateDemoStep("Finally, you can test the society with world shocks.", true, "demo_31_shocks_intro");
      shockPillBtn.classList.add("demo-highlight");
      if (!(await moveCursorTo(shockPillBtn, 950, runId))) return;
      if (!(await demoWait(220, runId))) return;
      if (!(await pulseCursorClick(runId))) return;
      shockPillBtn.classList.remove("demo-highlight");
      setShockMenuOpen(true);
      if (shockMenu) shockMenu.classList.add("demo-highlight");
      if (!(await demoWait(650, runId))) return;
      if (!(await waitForDemoSpeech(runId))) return;

      narrateDemoStep("Let's unleash a plague and see how the cities cope!", true, "demo_32_plague");
      if (!(await moveCursorTo(btnPlague, 640, runId))) return;
      if (!(await demoWait(200, runId))) return;
      if (!(await pulseCursorClick(runId))) return;
      triggerWorldShock("plague");
      if (shockMenu) shockMenu.classList.remove("demo-highlight");
      if (!(await demoWait(2200, runId))) return;
      if (!(await waitForDemoSpeech(runId))) return;
    }

    // 10. Closing commentary
    if (demoCursor) demoCursor.classList.add("hidden");
    narrateDemoStep("That wraps up the tour! Sit back, relax, and watch how the society unfolds — or jump in and steer it yourself. Good luck!", true, "demo_33_outro");
    if (!(await demoWait(1200, runId))) return;
    if (!(await waitForDemoSpeech(runId, 650))) return;

    stopDemo();
  }

  if (demoPillBtn) {
    let demoInviteTimer = null;
    const dismissDemoInvite = () => {
      if (demoInviteTimer !== null) {
        clearTimeout(demoInviteTimer);
        demoInviteTimer = null;
      }
      demoPillBtn.classList.remove("demo-invite");
      if (demoInviteTip) {
        demoInviteTip.classList.remove("showing");
        demoInviteTip.classList.add("hidden");
      }
    };

    demoPillBtn.classList.add("demo-invite");
    if (demoInviteTip) {
      demoInviteTip.classList.remove("hidden");
      demoInviteTip.classList.add("showing");
      demoInviteTip.addEventListener("pointerdown", (e) => e.stopPropagation());
      demoInviteTip.addEventListener("click", (e) => {
        e.stopPropagation();
        dismissDemoInvite();
        runDemo();
      });
      demoInviteTip.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.stopPropagation();
          dismissDemoInvite();
          runDemo();
        }
      });
    }

    demoPillBtn.addEventListener("animationend", (e) => {
      if (e.animationName === "demoPillInvite") {
        demoPillBtn.classList.remove("demo-invite");
        if (demoInviteTip) {
          demoInviteTimer = setTimeout(() => {
            demoInviteTip.classList.remove("showing");
            demoInviteTip.classList.add("hidden");
            demoInviteTimer = null;
          }, 900);
        }
      }
    });
    demoPillBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
    demoPillBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      dismissDemoInvite();
      runDemo();
    });
  }

  inspectorSection.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    followTipState.pointerDown = true;
  });
  inspectorSection.addEventListener("wheel", (e) => e.stopPropagation());
  inspectorSection.addEventListener("pointerenter", () => {
    followTipState.hovered = true;
  });
  inspectorSection.addEventListener("pointerleave", () => {
    followTipState.hovered = false;
  });
  window.addEventListener("pointerup", () => {
    followTipState.pointerDown = false;
  });
  window.addEventListener("pointercancel", () => {
    followTipState.pointerDown = false;
  });

  inspectorBody.addEventListener("click", (e) => {
    e.stopPropagation();

    const tabBtn = e.target.closest("[data-cid-tab]");
    if (tabBtn) {
      const tabKey = tabBtn.getAttribute("data-cid-tab");
      if (ui.cardExpanded && ui.cardTab === tabKey) {
        ui.cardExpanded = false;
      } else {
        drawerAnimateOnce = true;
        ui.cardExpanded = true;
        ui.cardTab = tabKey;
      }
      updateInspector(true);
      return;
    }

    const relBtn = e.target.closest("[data-cid-rel]");
    if (relBtn) {
      const relId = Number(relBtn.getAttribute("data-cid-rel"));
      const rel = sim.getPerson(relId);
      if (!rel) return;
      cancelCardDismiss();
      ui.selectedId = rel.id;
      ui.followSelected = Boolean(rel.alive);
      updateInspector(true);
      return;
    }

    const actionEl = e.target.closest("[data-cid-action]");
    if (!actionEl) return;
    const action = actionEl.getAttribute("data-cid-action");

    if (action === "follow") {
      ui.followSelected = !ui.followSelected;
      updateInspector(true);
    } else if (action === "close") {
      cancelCardDismiss();
      ui.selectedId = null;
      ui.followSelected = false;
      ui.cardExpanded = false;
      ui.cardTab = "profile";
      updateInspector(true);
      applyCameraPreset("director");
    } else if (action === "toggle") {
      if (!ui.cardExpanded) drawerAnimateOnce = true;
      ui.cardExpanded = !ui.cardExpanded;
      updateInspector(true);
    } else if (action === "basic" && !e.target.closest("button")) {
      if (!ui.cardExpanded) drawerAnimateOnce = true;
      ui.cardExpanded = !ui.cardExpanded;
      updateInspector(true);
    }
  });

  sidebarToggle.addEventListener("click", () => setHudVisible(false));
  hudPill.addEventListener("click", () => setHudVisible(true));

  // 3D Orbit / Pan / Zoom / Pick
  let dragging = false;
  let dragMode = "orbit";
  let moved = 0;
  let lastX = 0;
  let lastY = 0;

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  canvas.addEventListener("pointerdown", (e) => {
    dragging = true;
    dragMode = e.button === 2 || e.shiftKey ? "pan" : "orbit";
    moved = 0;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.classList.add("dragging");
    canvas.setPointerCapture(e.pointerId);
    renderer.setUserInteracting(true);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    moved += Math.hypot(dx, dy);
    lastX = e.clientX;
    lastY = e.clientY;
    if (moved > 3) {
      if (dragMode === "pan") {
        ui.followSelected = false;
        renderer.pan(dx, dy);
      } else {
        renderer.orbit(dx, dy);
      }
      markUserCameraInput();
    }
  });

  function endPointer(e) {
    if (!dragging) return;
    dragging = false;
    canvas.classList.remove("dragging");
    renderer.setUserInteracting(false);
    if (canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    if (moved <= 4) {
      cancelCardDismiss();
      const wasSelected = ui.selectedId !== null;
      const rect = canvas.getBoundingClientRect();
      const hit = renderer.pickAgent(e.clientX - rect.left, e.clientY - rect.top);
      ui.selectedId = hit ? hit.id : null;
      ui.followSelected = Boolean(hit && hit.alive);
      if (!hit) {
        ui.cardExpanded = false;
        ui.cardTab = "profile";
      }
      if (hit && hit.alive && (ui.camPreset === "director" || EVENT_CAM_KINDS.has(ui.camPreset))) {
        ui.eventCam = null;
        setActiveCamPresetChip("atlas");
        setCamNote(`Following ${hit.name}`);
      }
      updateInspector(true);
      if (!hit && wasSelected) {
        applyCameraPreset("director");
      }
    }
  }

  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);

  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
      renderer.zoomBy(factor);
      markUserCameraInput();
    },
    { passive: false }
  );

  canvas.addEventListener("dblclick", () => {
    ui.followSelected = false;
    ui.eventCam = null;
    renderer.resetView();
    markUserCameraInput();
    updateInspector();
  });

  window.addEventListener("resize", () => renderer.resize());

  window.addEventListener("keydown", (e) => {
    if (e.target.matches?.("input, select, textarea") || (e.target === logo && e.code === "Space")) return;
    if (e.code === "Space") {
      e.preventDefault();
      togglePause();
    } else if (e.key === "Escape") {
      if (demoState.running) {
        stopDemo();
        return;
      }
      if (lensMenu && !lensMenu.classList.contains("hidden")) {
        setLensMenuOpen(false);
        return;
      }
      if (camMenu && !camMenu.classList.contains("hidden")) {
        setCamMenuOpen(false);
        return;
      }
      if (shockMenu && !shockMenu.classList.contains("hidden")) {
        setShockMenuOpen(false);
        return;
      }
      if (dramaMenu && !dramaMenu.classList.contains("hidden")) {
        setDramaMenuOpen(false);
        return;
      }
      if (ui.selectedId !== null || ui.followSelected) {
        const wasSelected = ui.selectedId !== null;
        cancelCardDismiss();
        ui.selectedId = null;
        ui.followSelected = false;
        ui.cardExpanded = false;
        ui.cardTab = "profile";
        updateInspector(true);
        if (wasSelected) {
          applyCameraPreset("director");
        }
      }
    } else if (e.key === "h" || e.key === "H") {
      setHudVisible(sidebar.classList.contains("hidden"));
    } else if (e.key === "r" || e.key === "R") {
      ui.followSelected = false;
      ui.eventCam = null;
      renderer.resetView();
      markUserCameraInput();
      updateInspector();
    } else if ((e.key === "c" || e.key === "C") && !e.target.matches("input, textarea, select")) {
      const curIdx = CAM_PRESET_ORDER.indexOf(ui.camPreset);
      const nextId = CAM_PRESET_ORDER[(curIdx + 1) % CAM_PRESET_ORDER.length];
      applyCameraPreset(nextId);
    } else if ((e.key === "a" || e.key === "A") && !e.target.matches("input, textarea, select")) {
      applyCameraPreset("director");
    } else if ((e.key === "v" || e.key === "V") && !e.target.matches("input, textarea, select")) {
      setChatVoicesEnabled(!ui.chatVoices);
    } else if (e.key >= "1" && e.key <= "6") {
      const lenses = ["politics", "religion", "wealth", "age", "health", "morals"];
      setLens(lenses[Number(e.key) - 1]);
    }
  });

  // Mini-charts & Inspector rendering
  const POL_SHORT = ["Egal", "Lib", "Ctr", "Con", "Trad"];
  const REL_SHORT = ["Sol", "Aet", "Ver", "Ves", "Sec"];
  const activeChartSeries = new Set();

  if (chartPopLegendEl) {
    chartPopLegendEl.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-series-key]");
      if (chip) toggleChartSeries(chip.dataset.seriesKey);
    });
  }

  function getActiveSeriesList() {
    const list = [];
    for (let c = 0; c < sim.coalitions.length; c++) {
      const key = `pol:${c}`;
      if (activeChartSeries.has(key)) {
        const pol = sim.coalitions[c];
        list.push({
          key,
          kind: "pol",
          idx: c,
          label: POL_SHORT[c],
          fullName: pol.name,
          color: pol.color,
          dashed: false
        });
      }
    }
    for (let r = 0; r < sim.religions.length; r++) {
      const key = `rel:${r}`;
      if (activeChartSeries.has(key)) {
        const rel = sim.religions[r];
        list.push({
          key,
          kind: "rel",
          idx: r,
          label: REL_SHORT[r],
          fullName: rel.name,
          color: rel.color,
          relInfo: rel,
          dashed: true
        });
      }
    }
    return list;
  }

  function updatePopChartLegend(seriesList, lastPt) {
    if (!chartPopLegendEl) return;
    if (!seriesList || seriesList.length === 0) {
      chartPopLegendEl.classList.add("hidden");
      chartPopLegendEl.replaceChildren();
      return;
    }
    chartPopLegendEl.classList.remove("hidden");
    const totalVal = lastPt ? lastPt.pop.toLocaleString() : sim.people.length.toLocaleString();
    const parts = [
      `<span class="chart-legend-chip total-ref" data-tip="Total population (left axis)"><span class="chart-legend-line" style="color:#6ea4b8"></span><span>Total</span><span class="chart-legend-cnt">${totalVal}</span></span>`
    ];
    for (let i = 0; i < seriesList.length; i++) {
      const s = seriesList[i];
      let val = 0;
      if (lastPt) {
        val = s.kind === "pol"
          ? ((lastPt.polCounts && lastPt.polCounts[s.idx]) || 0)
          : ((lastPt.relCounts && lastPt.relCounts[s.idx]) || 0);
      }
      const badge = s.relInfo
        ? faithIconHtml(s.relInfo, 9, s.color)
        : `<i class="cid-dot" style="background:${s.color}"></i>`;
      parts.push(
        `<button type="button" class="chart-legend-chip" data-series-key="${s.key}" data-tip="Click to hide ${s.fullName}" data-tip-accent="${s.color}">${badge}<span class="chart-legend-line${s.dashed ? " dashed" : ""}" style="color:${s.color}"></span><span>${s.label}</span><span class="chart-legend-cnt">${val.toLocaleString()}</span></button>`
      );
    }
    chartPopLegendEl.innerHTML = parts.join("");
  }

  function syncMatrixHeaderStates() {
    if (!matrixCache) return;
    const hasSel = activeChartSeries.size > 0;
    demoMatrixEl.classList.toggle("has-chart-selection", hasSel);
    for (let c = 0; c < matrixCache.rowHeads.length; c++) {
      const on = activeChartSeries.has(`pol:${c}`);
      const rh = matrixCache.rowHeads[c];
      rh.classList.toggle("mx-head-active", on);
      rh.setAttribute("aria-pressed", on ? "true" : "false");
    }
    for (let r = 0; r < matrixCache.colHeads.length; r++) {
      const on = activeChartSeries.has(`rel:${r}`);
      const ch = matrixCache.colHeads[r];
      ch.classList.toggle("mx-head-active", on);
      ch.setAttribute("aria-pressed", on ? "true" : "false");
    }
    if (matrixCache.corner) {
      matrixCache.corner.textContent = hasSel ? "\u00d7" : "P\\F";
      matrixCache.corner.classList.toggle("mx-clear-btn", hasSel);
      if (hasSel) {
        matrixCache.corner.setAttribute("data-tip", "Clear selected graph overlays");
      } else {
        matrixCache.corner.removeAttribute("data-tip");
      }
    }
    if (typeof renderMatrixQuickActions === "function") {
      renderMatrixQuickActions();
    }
  }

  function toggleChartSeries(key) {
    if (activeChartSeries.has(key)) {
      activeChartSeries.delete(key);
    } else {
      activeChartSeries.add(key);
    }
    syncMatrixHeaderStates();
    drawPopChart(sim.history);
  }

  function clearChartSeries() {
    if (activeChartSeries.size === 0) return;
    activeChartSeries.clear();
    syncMatrixHeaderStates();
    drawPopChart(sim.history);
  }

  function drawPopChart(history) {
    const ctx = chartPopCanvas.getContext("2d");
    const dpr = 2;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = chartPopCanvas.width / dpr;
    const h = chartPopCanvas.height / dpr;
    ctx.clearRect(0, 0, w, h);

    const seriesList = getActiveSeriesList();
    const lastPt = history && history.length > 0 ? history[history.length - 1] : null;
    updatePopChartLegend(seriesList, lastPt);

    if (!history || history.length < 2) return;
    let minPop = Infinity;
    let maxPop = -Infinity;
    for (let i = 0; i < history.length; i++) {
      const pop = history[i].pop;
      if (pop < minPop) minPop = pop;
      if (pop > maxPop) maxPop = pop;
    }

    const span = Math.max(40, maxPop - minPop);
    const yMin = Math.max(0, Math.floor(minPop - span * 0.18));
    const yMax = Math.ceil(maxPop + span * 0.18);
    const yRange = Math.max(1, yMax - yMin);

    const padT = 10;
    const padB = 10;
    const padL = 4;
    const padR = 5;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    // Subtle dashed horizontal grid lines
    ctx.save();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 3]);
    for (let g = 0; g <= 3; g++) {
      const gy = padT + (plotH * g) / 3;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(w - padR, gy);
      ctx.stroke();
    }
    ctx.restore();

    const firstPop = history[0].pop;
    const lastPop = history[history.length - 1].pop;
    const shrinking = lastPop < firstPop * 0.94;
    const strokeCol = shrinking ? "#d49259" : "#6ea4b8";
    const fillAlpha = seriesList.length > 0 ? 0.10 : 0.28;
    const fillTop = shrinking ? `rgba(212, 146, 89, ${fillAlpha})` : `rgba(110, 164, 184, ${fillAlpha})`;
    const fillBot = shrinking ? "rgba(212, 146, 89, 0.0)" : "rgba(110, 164, 184, 0.0)";
    const dotCol = shrinking ? "#e4ae7d" : "#9ac4d4";

    let lastX = padL;
    let lastY = h - padB;
    ctx.save();
    if (seriesList.length > 0) ctx.globalAlpha = 0.42;
    ctx.beginPath();
    for (let i = 0; i < history.length; i++) {
      const x = padL + (i / (history.length - 1)) * plotW;
      const y = padT + (1 - (history[i].pop - yMin) / yRange) * plotH;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      lastX = x;
      lastY = y;
    }
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = seriesList.length > 0 ? 1.4 : 1.8;
    ctx.stroke();

    ctx.lineTo(lastX, h - padB);
    ctx.lineTo(padL, h - padB);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, padT, 0, h - padB);
    grad.addColorStop(0, fillTop);
    grad.addColorStop(1, fillBot);
    ctx.fillStyle = grad;
    ctx.fill();

    // Glowing tip dot
    ctx.fillStyle = dotCol;
    ctx.beginPath();
    ctx.arc(lastX, lastY, seriesList.length > 0 ? 2 : 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    let syMin = 0;
    let syMax = 0;
    if (seriesList.length > 0) {
      let sMin = Infinity;
      let sMax = -Infinity;
      for (let sIdx = 0; sIdx < seriesList.length; sIdx++) {
        const s = seriesList[sIdx];
        for (let i = 0; i < history.length; i++) {
          const pt = history[i];
          const v = s.kind === "pol"
            ? ((pt.polCounts && pt.polCounts[s.idx]) || 0)
            : ((pt.relCounts && pt.relCounts[s.idx]) || 0);
          if (v < sMin) sMin = v;
          if (v > sMax) sMax = v;
        }
      }
      const sSpan = Math.max(20, sMax - sMin);
      syMin = Math.max(0, Math.floor(sMin - sSpan * 0.16));
      syMax = Math.ceil(sMax + sSpan * 0.16);
      const syRange = Math.max(1, syMax - syMin);

      for (let sIdx = 0; sIdx < seriesList.length; sIdx++) {
        const s = seriesList[sIdx];
        ctx.save();
        ctx.strokeStyle = s.color;
        ctx.fillStyle = s.color;
        ctx.lineWidth = 1.9;
        if (s.dashed) ctx.setLineDash([5, 2.5]);
        let sx = padL;
        let sy = h - padB;
        ctx.beginPath();
        for (let i = 0; i < history.length; i++) {
          const pt = history[i];
          const v = s.kind === "pol"
            ? ((pt.polCounts && pt.polCounts[s.idx]) || 0)
            : ((pt.relCounts && pt.relCounts[s.idx]) || 0);
          sx = padL + (i / (history.length - 1)) * plotW;
          sy = padT + (1 - (v - syMin) / syRange) * plotH;
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Y-axis range labels (left: Total Pop, right: Active Group Pop)
    ctx.save();
    ctx.font = "600 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    ctx.fillStyle = seriesList.length > 0 ? "rgba(148, 163, 184, 0.48)" : "rgba(148, 163, 184, 0.68)";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(yMax.toLocaleString(), padL + 2, 2);
    ctx.textBaseline = "bottom";
    ctx.fillText(yMin.toLocaleString(), padL + 2, h - 1);

    if (seriesList.length > 0) {
      ctx.fillStyle = "#cbd5e1";
      ctx.textAlign = "right";
      ctx.textBaseline = "top";
      ctx.fillText(syMax.toLocaleString(), w - padR - 2, 2);
      ctx.textBaseline = "bottom";
      ctx.fillText(syMin.toLocaleString(), w - padR - 2, h - 1);
    }
    ctx.restore();
  }

  let matrixCache = null;

  function hexToRgba(hex, alpha) {
    const clean = hex.replace("#", "");
    const n = parseInt(clean, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha.toFixed(3)})`;
  }

  function matrixTrendBrightnessStyle(trendDir, b) {
    // Hue = recent increasing (green) / decreasing (red) / steady (slate); Brightness = table-wide gain since Yr 0
    const r = trendDir > 0 ? 34 : trendDir < 0 ? 239 : 100;
    const g = trendDir > 0 ? 197 : trendDir < 0 ? 68 : 116;
    const bl = trendDir > 0 ? 94 : trendDir < 0 ? 68 : 139;
    const alpha = 0.14 + b * 0.76;
    const lift = b * b * 0.26;
    const br = Math.round(r + (255 - r) * lift);
    const bg = Math.round(g + (255 - g) * lift);
    const bb = Math.round(bl + (255 - bl) * lift);
    const effR = br * alpha + 10 * (1 - alpha);
    const effG = bg * alpha + 16 * (1 - alpha);
    const effB = bb * alpha + 30 * (1 - alpha);
    const lum = (0.299 * effR + 0.587 * effG + 0.114 * effB) / 255;
    return {
      bg: `rgba(${br}, ${bg}, ${bb}, ${alpha.toFixed(3)})`,
      textColor: lum > 0.52 ? "#07111e" : b > 0.32 ? "#f8fafc" : "rgba(203, 213, 225, 0.80)",
      weight: b > 0.55 ? "700" : "500"
    };
  }

  function applyHeaderChipStyle(el, hex) {
    const clean = hex.replace("#", "");
    const n = parseInt(clean, 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    const alpha = 0.86;
    const effR = r * alpha + 10 * (1 - alpha);
    const effG = g * alpha + 16 * (1 - alpha);
    const effB = b * alpha + 30 * (1 - alpha);
    const lum = (0.299 * effR + 0.587 * effG + 0.114 * effB) / 255;
    el.style.background = `rgba(${r}, ${g}, ${b}, ${alpha})`;
    el.style.color = lum > 0.54 ? "#07111e" : "#f8fafc";
  }

  function ensureMatrixBuilt() {
    if (matrixCache) return matrixCache;
    demoMatrixEl.replaceChildren();

    const corner = document.createElement("div");
    corner.className = "mx-corner";
    corner.textContent = "P\\F";
    corner.addEventListener("click", () => {
      if (activeChartSeries.size > 0) clearChartSeries();
    });
    demoMatrixEl.appendChild(corner);

    const colHeads = [];
    for (let r = 0; r < sim.religions.length; r++) {
      const ch = document.createElement("div");
      ch.className = "mx-col-head";
      ch.setAttribute("role", "button");
      ch.tabIndex = 0;
      ch.setAttribute("aria-pressed", "false");
      ch.setAttribute("data-tip-title", `${sim.religions[r].name} Faith`);
      ch.setAttribute("data-tip", "Click to toggle population curve on graph");
      ch.setAttribute("data-tip-accent", sim.religions[r].color);
      ch.innerHTML = `${faithIconHtml(sim.religions[r], 9, "currentColor")}<span>${REL_SHORT[r]}</span>`;
      applyHeaderChipStyle(ch, sim.religions[r].color);
      ch.addEventListener("click", () => toggleChartSeries(`rel:${r}`));
      ch.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggleChartSeries(`rel:${r}`);
        }
      });
      demoMatrixEl.appendChild(ch);
      colHeads.push(ch);
    }

    const sumHead = document.createElement("div");
    sumHead.className = "mx-corner";
    sumHead.textContent = "Row";
    demoMatrixEl.appendChild(sumHead);

    const rowHeads = [];
    const cells = [];
    const rowTotals = [];
    for (let c = 0; c < sim.coalitions.length; c++) {
      const rh = document.createElement("div");
      rh.className = "mx-row-head";
      rh.setAttribute("role", "button");
      rh.tabIndex = 0;
      rh.setAttribute("aria-pressed", "false");
      rh.setAttribute("data-tip-title", `${sim.coalitions[c].name} Coalition`);
      rh.setAttribute("data-tip", "Click to toggle population curve on graph");
      rh.setAttribute("data-tip-accent", sim.coalitions[c].color);
      rh.textContent = POL_SHORT[c];
      applyHeaderChipStyle(rh, sim.coalitions[c].color);
      rh.addEventListener("click", () => toggleChartSeries(`pol:${c}`));
      rh.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggleChartSeries(`pol:${c}`);
        }
      });
      demoMatrixEl.appendChild(rh);
      rowHeads.push(rh);

      for (let r = 0; r < sim.religions.length; r++) {
        const cell = document.createElement("div");
        cell.className = "mx-cell";
        demoMatrixEl.appendChild(cell);
        cells.push(cell);
      }

      const rt = document.createElement("div");
      rt.className = "mx-total";
      demoMatrixEl.appendChild(rt);
      rowTotals.push(rt);
    }

    const colLabel = document.createElement("div");
    colLabel.className = "mx-corner";
    colLabel.textContent = "Col";
    demoMatrixEl.appendChild(colLabel);

    const colTotals = [];
    for (let r = 0; r < sim.religions.length; r++) {
      const ct = document.createElement("div");
      ct.className = "mx-total";
      demoMatrixEl.appendChild(ct);
      colTotals.push(ct);
    }

    const grand = document.createElement("div");
    grand.className = "mx-total mx-grand";
    grand.textContent = "0";
    demoMatrixEl.appendChild(grand);

    matrixCache = {
      corner,
      colHeads,
      rowHeads,
      cells,
      rowTotals,
      colTotals,
      grandTotal: grand,
      initialized: false,
      cellBase: new Float64Array(25),
      cellFast: new Float64Array(25),
      cellSlow: new Float64Array(25),
      cellTrend: new Int8Array(25),
      rowFast: new Float64Array(5),
      rowSlow: new Float64Array(5),
      rowTrend: new Int8Array(5),
      colFast: new Float64Array(5),
      colSlow: new Float64Array(5),
      colTrend: new Int8Array(5),
      prevLeadKey: ""
    };
    syncMatrixHeaderStates();
    return matrixCache;
  }

  function resetMatrixHistory() {
    if (!matrixCache) return;
    matrixCache.initialized = false;
    matrixCache.cellBase.fill(0);
    matrixCache.cellFast.fill(0);
    matrixCache.cellSlow.fill(0);
    matrixCache.cellTrend.fill(0);
    matrixCache.rowFast.fill(0);
    matrixCache.rowSlow.fill(0);
    matrixCache.rowTrend.fill(0);
    matrixCache.colFast.fill(0);
    matrixCache.colSlow.fill(0);
    matrixCache.colTrend.fill(0);
    matrixCache.prevLeadKey = "";
    for (let i = 0; i < matrixCache.cells.length; i++) {
      matrixCache.cells[i].classList.remove("mx-flash-up", "mx-flash-down", "mx-trend-up", "mx-trend-down");
    }
    for (let i = 0; i < matrixCache.rowTotals.length; i++) {
      matrixCache.rowTotals[i].classList.remove("mx-total-up", "mx-total-down", "mx-total-trend-up", "mx-total-trend-down");
    }
    for (let i = 0; i < matrixCache.colTotals.length; i++) {
      matrixCache.colTotals[i].classList.remove("mx-total-up", "mx-total-down", "mx-total-trend-up", "mx-total-trend-down");
    }
    if (matrixMeta) {
      matrixMeta.classList.remove("mx-lead-flash");
    }
  }

  function drawDemoMatrix(stats) {
    const cache = ensureMatrixBuilt();
    const total = Math.max(1, stats.pop);
    const mat = stats.polRelMatrix;
    const numPol = sim.coalitions.length;
    const numRel = sim.religions.length;
    if (!cache.initialized) {
      for (let i = 0; i < mat.length; i++) {
        cache.cellBase[i] = mat[i];
        cache.cellFast[i] = mat[i];
        cache.cellSlow[i] = mat[i];
      }
      for (let c = 0; c < numPol; c++) {
        cache.rowFast[c] = stats.polCounts[c];
        cache.rowSlow[c] = stats.polCounts[c];
      }
      for (let r = 0; r < numRel; r++) {
        cache.colFast[r] = stats.relCounts[r];
        cache.colSlow[r] = stats.relCounts[r];
      }
      cache.initialized = true;
    }

    const growth = new Float64Array(25);
    let minGrowth = Infinity;
    let maxGrowth = -Infinity;
    for (let i = 0; i < mat.length; i++) {
      const g = mat[i] - cache.cellBase[i];
      growth[i] = g;
      if (g < minGrowth) minGrowth = g;
      if (g > maxGrowth) maxGrowth = g;
    }
    const growthSpan = Math.max(8, maxGrowth - minGrowth);

    const pendingFlashes = [];
    for (let c = 0; c < numPol; c++) {
      const pol = sim.coalitions[c];
      for (let r = 0; r < numRel; r++) {
        const idx = c * numRel + r;
        const cnt = mat[idx];
        const pct = Math.round((cnt / total) * 100);
        const cell = cache.cells[idx];
        cell.textContent = String(cnt);

        const fast = (cache.cellFast[idx] += (cnt - cache.cellFast[idx]) * 0.18);
        const slow = (cache.cellSlow[idx] += (cnt - cache.cellSlow[idx]) * 0.032);
        const delta = fast - slow;
        const enterThr = Math.max(3.5, slow * 0.025);
        const exitThr = enterThr * 0.45;
        const prevDir = cache.cellTrend[idx];
        let nextDir = prevDir;
        if (prevDir <= 0 && delta >= enterThr) nextDir = 1;
        else if (prevDir >= 0 && delta <= -enterThr) nextDir = -1;
        else if (Math.abs(delta) < exitThr) nextDir = 0;
        cache.cellTrend[idx] = nextDir;

        const normGain = maxGrowth === minGrowth ? 0.18 : Math.max(0, Math.min(1, (growth[idx] - minGrowth) / growthSpan));
        const bright = Math.pow(normGain, 0.85);
        const bs = matrixTrendBrightnessStyle(nextDir, bright);
        cell.style.background = bs.bg;
        cell.style.color = bs.textColor;
        cell.style.fontWeight = bs.weight;

        cell.classList.toggle("mx-trend-up", nextDir > 0);
        cell.classList.toggle("mx-trend-down", nextDir < 0);
        if (nextDir !== prevDir && nextDir !== 0) {
          pendingFlashes.push({ el: cell, cls: nextDir > 0 ? "mx-flash-up" : "mx-flash-down" });
        }

        const gVal = Math.round(growth[idx]);
        const gStr = gVal >= 0 ? `+${gVal}` : String(gVal);
        const trendDelta = Math.round(delta);
        const deltaStr = nextDir > 0
          ? ` • Recent ▲+${Math.max(1, trendDelta)}`
          : nextDir < 0
            ? ` • Recent ▼${Math.min(-1, trendDelta)}`
            : " • Steady";
        cell.setAttribute("data-tip-title", `${pol.name} × ${sim.religions[r].name}`);
        cell.setAttribute("data-tip", `${cnt.toLocaleString()} citizens (${pct}%) • Since start: ${gStr}${deltaStr}`);
        cell.setAttribute("data-tip-accent", pol.color);
      }

      const rowCnt = stats.polCounts[c];
      const rt = cache.rowTotals[c];
      rt.textContent = String(rowCnt);
      const rFast = (cache.rowFast[c] += (rowCnt - cache.rowFast[c]) * 0.18);
      const rSlow = (cache.rowSlow[c] += (rowCnt - cache.rowSlow[c]) * 0.032);
      const rDelta = rFast - rSlow;
      const rEnter = Math.max(8, rSlow * 0.018);
      const rExit = rEnter * 0.45;
      const rPrev = cache.rowTrend[c];
      let rNext = rPrev;
      if (rPrev <= 0 && rDelta >= rEnter) rNext = 1;
      else if (rPrev >= 0 && rDelta <= -rEnter) rNext = -1;
      else if (Math.abs(rDelta) < rExit) rNext = 0;
      cache.rowTrend[c] = rNext;
      rt.classList.toggle("mx-total-trend-up", rNext > 0);
      rt.classList.toggle("mx-total-trend-down", rNext < 0);
    }

    for (let r = 0; r < numRel; r++) {
      const colCnt = stats.relCounts[r];
      const ct = cache.colTotals[r];
      ct.textContent = String(colCnt);
      const cFast = (cache.colFast[r] += (colCnt - cache.colFast[r]) * 0.18);
      const cSlow = (cache.colSlow[r] += (colCnt - cache.colSlow[r]) * 0.032);
      const cDelta = cFast - cSlow;
      const cEnter = Math.max(8, cSlow * 0.018);
      const cExit = cEnter * 0.45;
      const cPrev = cache.colTrend[r];
      let cNext = cPrev;
      if (cPrev <= 0 && cDelta >= cEnter) cNext = 1;
      else if (cPrev >= 0 && cDelta <= -cEnter) cNext = -1;
      else if (Math.abs(cDelta) < cExit) cNext = 0;
      cache.colTrend[r] = cNext;
      ct.classList.toggle("mx-total-trend-up", cNext > 0);
      ct.classList.toggle("mx-total-trend-down", cNext < 0);
    }

    if (cache.grandTotal) {
      cache.grandTotal.textContent = String(stats.pop);
    }

    const lb = stats.leadingBloc;
    if (matrixMeta && lb) {
      matrixMeta.textContent = `${POL_SHORT[lb.polId]}·${REL_SHORT[lb.relId]} ${lb.count} (${lb.pct}%)`;
      const leadKey = `${lb.polId}:${lb.relId}`;
      if (cache.prevLeadKey && leadKey !== cache.prevLeadKey) {
        pendingFlashes.push({ el: matrixMeta, cls: "mx-lead-flash" });
        const nowMs = performance.now();
        if (ui.camPreset === "director" && !ui.pendingImportantUrgent && nowMs - ui.lastLeadAlertMs >= 45000) {
          ui.lastLeadAlertMs = nowMs;
          ui.pendingImportantKind = "shifts";
          ui.urgentDelay = 0;
        }
      }
      cache.prevLeadKey = leadKey;
    }

    if (pendingFlashes.length > 0) {
      for (let i = 0; i < pendingFlashes.length; i++) {
        pendingFlashes[i].el.classList.remove("mx-flash-up", "mx-flash-down", "mx-total-up", "mx-total-down", "mx-lead-flash");
      }
      void demoMatrixEl.offsetWidth;
      for (let i = 0; i < pendingFlashes.length; i++) {
        pendingFlashes[i].el.classList.add(pendingFlashes[i].cls);
      }
    }
  }

  function selectRandomCenterAgent(autoFollow = true) {
    const cx = sim.worldW * 0.5;
    const cz = sim.worldD * 0.5;
    const dxMax = sim.worldW * 0.24;
    const dzMax = sim.worldD * 0.24;

    const centralPrime = [];
    const centralAll = [];
    const alive = [];

    for (let i = 0; i < sim.people.length; i++) {
      const a = sim.people[i];
      if (!a.alive) continue;
      alive.push(a);
      if (Math.abs(a.x - cx) <= dxMax && Math.abs(a.z - cz) <= dzMax) {
        centralAll.push(a);
        if (a.age >= 14 && a.age <= 55) {
          centralPrime.push(a);
        }
      }
    }

    let pool = centralPrime.length > 0 ? centralPrime : centralAll;
    if (pool.length === 0 && alive.length > 0) {
      alive.sort((a, b) => {
        const da = (a.x - cx) * (a.x - cx) + (a.z - cz) * (a.z - cz);
        const db = (b.x - cx) * (b.x - cx) + (b.z - cz) * (b.z - cz);
        return da - db;
      });
      pool = alive.slice(0, 20);
    }

    if (pool.length === 0) {
      ui.selectedId = null;
      ui.followSelected = false;
      return;
    }

    const chosen = pool[Math.floor(Math.random() * pool.length)];
    ui.selectedId = chosen.id;
    ui.followSelected = Boolean(autoFollow);
  }

  function makeRelativeChip(id, roleLabel) {
    const rel = sim.getPerson(id);
    if (!rel) return null;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `rel-chip${rel.alive ? "" : " deceased"}`;
    btn.setAttribute("data-cid-rel", String(rel.id));
    btn.textContent = `${roleLabel}: ${rel.name}${rel.alive ? "" : " †"}`;
    return btn;
  }

  function buildIdPortraitSvg(p, polColor, relColor) {
    const faded = !p.alive;
    const opacity = faded ? 0.52 : 1;
    const sexGlyph =
      p.sex === "F"
        ? `<circle cx="38" cy="46" r="3.4" fill="none" stroke="${polColor}" stroke-width="1.4" opacity="0.9"/>`
        : `<polygon points="38,42 41.5,46 38,50 34.5,46" fill="none" stroke="${polColor}" stroke-width="1.4" opacity="0.9"/>`;
    const wealthRing =
      p.wealth >= 40
        ? `<circle cx="24" cy="22" r="14.5" fill="none" stroke="#d4a259" stroke-width="1" stroke-dasharray="2.5 2" opacity="0.8"/>`
        : "";
    const deceasedMark = faded
      ? `<path d="M10,11 L15,16 M15,11 L10,16" stroke="#8b9bb4" stroke-width="1.4" stroke-linecap="round"/>`
      : "";

    return `
      <svg viewBox="0 0 48 56" width="48" height="56" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <radialGradient id="idGlow-${p.id}" cx="50%" cy="38%" r="55%">
            <stop offset="0%" stop-color="${polColor}" stop-opacity="0.34"/>
            <stop offset="100%" stop-color="#050914" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="48" height="56" fill="url(#idGlow-${p.id})"/>
        <path d="M0 14H48M0 28H48M0 42H48M12 0V56M24 0V56M36 0V56" stroke="rgba(148,163,184,0.08)" stroke-width="0.6"/>
        <g opacity="${opacity}">
          ${wealthRing}
          <circle cx="24" cy="21" r="8.2" fill="${polColor}" fill-opacity="0.88" stroke="${relColor}" stroke-width="1.4"/>
          <path d="M10.5 47 C11 36.5, 17 32.5, 24 32.5 C31 32.5, 37 36.5, 37.5 47 Z" fill="${polColor}" fill-opacity="0.72" stroke="${relColor}" stroke-width="1.2"/>
        </g>
        ${sexGlyph}
        ${deceasedMark}
      </svg>
    `;
  }

  function updateInspector(force = false) {
    if (!force && followTipState.pointerDown) {
      return;
    }
    if (!force && cardDismiss.personId !== null && ui.selectedId === cardDismiss.personId) {
      return;
    }
    if (cardDismiss.personId === null) {
      inspectorSection.classList.remove("dismissing");
    }

    const prevFights = inspectorBody.querySelector(".cid-fights")?.scrollTop || 0;
    const prevLog = inspectorBody.querySelector(".cid-timeline");
    const prevScroll = prevLog ? prevLog.scrollTop : 0;

    if (ui.selectedId === null) {
      cancelCardDismiss();
      lastInspectorStatus = { id: null, alive: false };
      inspectorSection.style.display = "none";
      inspectorBody.replaceChildren();
      return;
    }

    const p = sim.getPerson(ui.selectedId);
    if (!p) {
      cancelCardDismiss();
      lastInspectorStatus = { id: null, alive: false };
      ui.selectedId = null;
      inspectorSection.style.display = "none";
      inspectorBody.replaceChildren();
      return;
    }

    if (!force && lastInspectorStatus.id === p.id && lastInspectorStatus.alive && !p.alive && cardDismiss.personId !== p.id) {
      startCardDismiss(p.id);
      return;
    }

    lastInspectorStatus = { id: p.id, alive: p.alive };
    inspectorSection.style.display = "";
    inspectorSection.classList.toggle("is-collapsed", !ui.cardExpanded);
    inspectorBody.replaceChildren();

    const relInfo = sim.religions[p.religion] || sim.religions[4];
    const polInfo = sim.coalitions[p.politics] || sim.coalitions[2];
    const act = describeCitizenActivity(p);
    const activeToasts = followTipState.personId === p.id ? followTipState.toasts : [];

    // Shared real metrics
    const hPct = Math.round(p.health * 100);
    const isCritical = p.alive && p.health < 0.32;
    const hColor = p.infected > 0 || isCritical ? "#c9645b" : p.health > 0.6 ? "#6ca887" : "#d4a259";
    const wealthText = p.wealth >= 1000 ? `${(p.wealth / 1000).toFixed(1)}k cr` : `${p.wealth.toFixed(1)} cr`;
    const bornYr = Math.max(0, Math.floor(p.birthYear || 0));

    const hasLivingPartner = !!(p.partner && p.partner.alive);
    const maritalText = hasLivingPartner
      ? "Bonded"
      : p.widowed
        ? "Widowed"
        : p.age < 18
          ? "Youth"
          : "Single";

    let seekInfo;
    if (!p.alive) {
      seekInfo = { text: "—", cls: "muted" };
    } else if (hasLivingPartner) {
      seekInfo = { text: "Bonded", cls: "bonded" };
    } else if (p.bondCooldown > 0) {
      seekInfo = { text: "Mourning", cls: "muted" };
    } else if (p.age < 18) {
      seekInfo = { text: "Under 18", cls: "muted" };
    } else if (p.age > 54) {
      seekInfo = { text: "Settled", cls: "muted" };
    } else if (p.health <= 0.40) {
      seekInfo = { text: "Low HP", cls: "muted" };
    } else {
      seekInfo = { text: "Seeking", cls: "seeking" };
    }

    let bestSpot = null;
    let bestDist = Infinity;
    for (let i = 0; i < sim.hotspots.length; i++) {
      const s = sim.hotspots[i];
      const d = Math.hypot(p.x - s.x, p.z - s.z);
      if (d < bestDist) {
        bestDist = d;
        bestSpot = s;
      }
    }
    const locSpot = bestSpot && bestDist <= bestSpot.radius * 1.08 ? bestSpot : null;
    const locText = locSpot ? locSpot.name : "Frontier";

    let pillSpec;
    if (!p.alive) {
      pillSpec = { text: "Deceased", cls: "deceased" };
    } else if (p.infected > 0) {
      pillSpec = { text: "Infected", cls: "danger" };
    } else if (isCritical) {
      pillSpec = { text: "Critical", cls: "danger" };
    } else if (hasLivingPartner) {
      pillSpec = { text: "Bonded", cls: "bonded" };
    } else if (seekInfo.text === "Seeking") {
      pillSpec = { text: "Seeking", cls: "seeking" };
    } else if (p.widowed) {
      pillSpec = { text: "Widowed", cls: "muted" };
    } else if (p.age < 18) {
      pillSpec = { text: "Youth", cls: "muted" };
    } else {
      pillSpec = { text: "Single", cls: "muted" };
    }

    const basePolStr = typeof p.polStrength === "number" ? p.polStrength : 0.6;
    const effPol = Math.min(1, Math.max(0.12, basePolStr * 0.78 + (p.age > 35 ? 0.12 : 0) + (p.politicsCooldown > 0 ? 0.14 : 0)));
    const polPct = Math.round(effPol * 100);
    const polTier = polPct >= 80 ? "Staunch" : polPct >= 60 ? "Firm" : polPct >= 40 ? "Moderate" : "Flexible";
    const polShifts = p.polShifts || 0;

    const baseFaithStr = typeof p.faithStrength === "number" ? p.faithStrength : 0.6;
    const faithLocked = p.religionCooldown > 0 || p.conversions >= 2;
    const effFaith = faithLocked
      ? Math.max(0.88, baseFaithStr)
      : Math.min(1, Math.max(0.12, baseFaithStr * 0.76 + (p.age > 50 ? 0.20 : p.age > 32 ? 0.12 : 0) + (p.conversions > 0 ? 0.10 : 0)));
    const faithPct = Math.round(effFaith * 100);
    const faithTier = faithPct >= 80 ? "Devout" : faithPct >= 60 ? "Firm" : faithPct >= 40 ? "Moderate" : "Open";

    const card = document.createElement("div");
    card.className = `id-card${ui.cardExpanded ? " expanded" : " collapsed"}`;
    card.style.setProperty("--card-accent", polInfo.color);

    // 1) Always-visible Basic Identity Card
    const basic = document.createElement("div");
    basic.className = "cid-basic";
    basic.setAttribute("data-cid-action", "basic");

    const head = document.createElement("div");
    head.className = "cid-head";

    const idGroup = document.createElement("div");
    idGroup.className = "cid-id-group";

    const avatar = document.createElement("div");
    avatar.className = "cid-avatar";
    avatar.innerHTML = buildIdPortraitSvg(p, polInfo.color, relInfo.color);

    const titleStack = document.createElement("div");
    titleStack.className = "cid-title-stack";
    const nameEl = document.createElement("div");
    nameEl.className = "cid-name";
    nameEl.textContent = p.name;
    nameEl.setAttribute("data-tip", p.name);
    const subEl = document.createElement("div");
    subEl.className = "cid-sub";
    const sexLabel = p.sex === "F" ? "F" : "M";
    const crownBadge = p.isMonarch ? `<span class="cid-crown-pill">&#9819; Monarch</span>` : "";
    subEl.innerHTML = p.alive
      ? `${sexLabel} &middot; ${Math.floor(p.age)}y &middot; G${p.generation}${crownBadge}`
      : `${sexLabel} &middot; ${Math.floor(p.age)}y &middot; Yr ${Math.floor(p.deathYear || 0)} &dagger;`;
    titleStack.append(nameEl, subEl);
    idGroup.append(avatar, titleStack);

    const actions = document.createElement("div");
    actions.className = "cid-actions";
    if (p.alive) {
      const followBtn = document.createElement("button");
      followBtn.type = "button";
      followBtn.className = `tiny-btn${ui.followSelected ? " active" : ""}`;
      followBtn.setAttribute("data-cid-action", "follow");
      followBtn.textContent = ui.followSelected ? "Following" : "Follow";
      actions.appendChild(followBtn);
    }
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "tiny-btn";
    closeBtn.setAttribute("data-cid-action", "close");
    closeBtn.textContent = "×";
    closeBtn.setAttribute("data-tip", "Close Citizen ID");
    actions.appendChild(closeBtn);
    head.append(idGroup, actions);

    // Live activity + concise status pill
    const liveRow = document.createElement("div");
    liveRow.className = "cid-live";
    const locWrap = document.createElement("div");
    locWrap.className = "cid-live-left";
    const locIcon = document.createElement("span");
    locIcon.className = "ft-loc-icon";
    locIcon.style.setProperty("--act-color", act.color);
    locIcon.innerHTML = `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M8 1.5C5.1 1.5 2.75 3.85 2.75 6.75C2.75 10.4 8 14.75 8 14.75C8 14.75 13.25 10.4 13.25 6.75C13.25 3.85 10.9 1.5 8 1.5Z" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/><circle cx="8" cy="6.7" r="1.9" fill="currentColor"/></svg>`;
    const liveText = document.createElement("span");
    liveText.className = "cid-live-text";
    liveText.textContent = act.text;
    liveText.setAttribute("data-tip", act.text);
    locWrap.append(locIcon, liveText);

    const statusPill = document.createElement("span");
    statusPill.className = `cid-pill ${pillSpec.cls}`;
    statusPill.textContent = pillSpec.text;
    liveRow.append(locWrap, statusPill);

    // At-a-glance micro-strip (Politics · Faith · Morals · Wealth)
    const moralInfo = (sim.morals && sim.morals[p.moral | 0]) || { name: "Compassion", color: "#34d399" };
    const glance = document.createElement("div");
    glance.className = "cid-glance";
    glance.innerHTML = `
      <span class="cid-glance-item"><i class="cid-dot" style="background:${polInfo.color}"></i>${polInfo.short || polInfo.name}</span>
      <span class="cid-glance-sep">·</span>
      <span class="cid-glance-item">${faithIconHtml(relInfo, 10, relInfo.color)}${relInfo.name}</span>
      <span class="cid-glance-sep">·</span>
      <span class="cid-glance-item cid-moral-pill" style="color:${moralInfo.color}" data-tip="Moral Compass: ${moralInfo.name}">${moralInfo.name}</span>
      <span class="cid-glance-wealth">${wealthText}</span>
    `;

    // Slim health hairline
    const hpLine = document.createElement("div");
    hpLine.className = "cid-hp-line";
    const hpFill = document.createElement("div");
    hpFill.className = "cid-hp-fill";
    hpFill.style.width = `${hPct}%`;
    hpFill.style.background = hColor;
    hpLine.appendChild(hpFill);

    const mood = document.createElement("div");
    mood.className = "civic-mood";
    mood.textContent = ["Grievance", "Loyalty", "Gratitude"].map(label =>
      label + " " + Math.round(p[label.toLowerCase()] * 100) + "%").join("  /  ");
    basic.append(head, liveRow, glance, hpLine, mood);

    if (activeToasts.length > 0) {
      const nowPerf = performance.now();
      const evBox = document.createElement("div");
      evBox.className = "id-toast-strip";
      for (let i = 0; i < activeToasts.length; i++) {
        const t = activeToasts[i];
        const row = document.createElement("div");
        const isFreshToast = t.createdAt && nowPerf - t.createdAt < 260;
        row.className = `ft-event${isFreshToast ? " is-entering" : ""}`;
        row.style.setProperty("--ev-color", t.color);
        const badge = document.createElement("span");
        badge.className = "ft-badge";
        badge.textContent = `${t.badge} · Yr ${t.year}`;
        const txt = document.createElement("span");
        txt.className = "ft-ev-text";
        txt.textContent = t.text;
        row.append(badge, txt);
        evBox.appendChild(row);
      }
      basic.appendChild(evBox);
    }

    card.appendChild(basic);

    // 2) Progressive Reveal Bar
    const kinCount = p.parentIds.length + (p.partnerId !== null ? 1 : 0) + p.childrenIds.length;
    const bar = document.createElement("div");
    bar.className = "cid-bar";
    const tabGroup = document.createElement("div");
    tabGroup.className = "cid-tabs";

    const tabSpecs = [
      ["profile", "Profile", 0],
      ["family", "Family", kinCount],
      ["log", "Log", p.lifeLog.length]
    ];
    for (let i = 0; i < tabSpecs.length; i++) {
      const [tabKey, tabLabel, badgeCount] = tabSpecs[i];
      const btn = document.createElement("button");
      btn.type = "button";
      const isCurrent = ui.cardExpanded && ui.cardTab === tabKey;
      btn.className = `cid-tab-btn${isCurrent ? " active" : ""}`;
      btn.setAttribute("data-cid-tab", tabKey);
      btn.textContent = badgeCount > 0 ? `${tabLabel} ${badgeCount}` : tabLabel;
      tabGroup.appendChild(btn);
    }

    const chevBtn = document.createElement("button");
    chevBtn.type = "button";
    chevBtn.className = "cid-chev-btn";
    chevBtn.setAttribute("data-cid-action", "toggle");
    chevBtn.textContent = ui.cardExpanded ? "▴" : "▾";
    chevBtn.setAttribute("data-tip", ui.cardExpanded ? "Collapse details" : "Show more details");
    chevBtn.setAttribute("aria-expanded", String(ui.cardExpanded));
    bar.append(tabGroup, chevBtn);
    card.appendChild(bar);

    // 3) Expandable Detail Drawer (only rendered when revealed)
    if (ui.cardExpanded) {
      const drawer = document.createElement("div");
      drawer.className = `cid-drawer${drawerAnimateOnce ? " is-entering" : ""}`;
      drawerAnimateOnce = false;

      if (ui.cardTab === "profile") {
        const kv = document.createElement("div");
        kv.className = "cid-kv-grid";
        const originSpot = p.originCityId != null && p.originCityId >= 0 ? sim.hotspots[p.originCityId] : null;
        const originText = p.originName || (originSpot ? originSpot.name : "Frontier");
        const originTip = originSpot?.capturedByCityId >= 0
          ? `Origin: ${originText} (Occupied by ${originSpot.capturedByLabel || "occupier"})`
          : `Origin: ${originText}`;
        const locTip = locSpot?.capturedByCityId >= 0
          ? `Current region: ${locText} (Held by ${locSpot.capturedByLabel || "occupier"})`
          : `Current region: ${locText}`;
        const patPct = Math.round((p.patriotism ?? 0.5) * 100);
        const home=sim.hotspots[p.homeId];
        const connections=(p.ties||[]).filter(t=>Math.abs(t.score)>=0.3);
        const friends=connections.filter(t=>t.score>0);
        const rivals=connections.filter(t=>t.score<0);
        const names=ties=>ties.map(t=>sim.getPerson(t.id)?.name).filter(Boolean).join(", ");

        const kvItems = [
          ["Home",home?.name||"Frontier","Verified residence"],
          ["Work",p.job||"Pending",home?.sector||""],
          ["Friends",String(friends.length),names(friends)],
          ["Rivals",String(rivals.length),names(rivals)],
          ["Roots",sim.hotspots[p.ancestryId]?.name||"Frontier","Family origin"],
          ["Legacy",Math.round((p.inheritedStrain||0)*100)+"%","Stress inherited from family and community"],
          ["Born", `Yr ${bornYr}`, `Born in Year ${bornYr}`, "", null],
          ["Lifespan", `${Math.floor(p.lifespan)}y`, "Natural lifespan", "", null],
          ["Marital", maritalText, "", "", null],
          ["Partner", seekInfo.text, "", seekInfo.cls, null],
          ["Origin", originText, originTip, "", cityFlagHtml(originSpot, 16, 11, true)],
          ["Region", locText, locTip, "", cityFlagHtml(locSpot, 16, 11, false)],
          ["Patriotism", `${patPct}%`, "Homeland devotion & civic pride", "", null]
        ];
        for (let i = 0; i < kvItems.length; i++) {
          const [k, v, tip, cls, flagHtml] = kvItems[i];
          const cell = document.createElement("div");
          cell.className = "cid-kv-cell";
          if (tip) cell.setAttribute("data-tip", tip);
          const kl = document.createElement("span");
          kl.className = "cid-kv-k";
          kl.textContent = k;
          const vl = document.createElement("span");
          vl.className = `cid-kv-v${cls ? ` cid-seek-${cls}` : ""}${flagHtml ? " cid-kv-flag" : ""}`;
          if (flagHtml) {
            vl.innerHTML = `${flagHtml}<span class="cid-kv-txt">${v}</span>`;
          } else {
            vl.textContent = v;
          }
          cell.append(kl, vl);
          kv.appendChild(cell);
        }
        drawer.appendChild(kv);
        if(p.decisions?.length) {
          const changes=document.createElement("section");
          changes.className="cid-fights";
          const heading=document.createElement("strong");
          heading.textContent="Recent changes";
          changes.append(heading);
          for(const event of p.decisions.slice(0,3)) {
            const group=event.type==="faith"?sim.religions:event.type==="party"?sim.coalitions:sim.hotspots;
            const row=document.createElement("div");
            row.textContent="Yr "+event.year+" · "+group[event.from].name+" → "+group[event.to].name+
              (event.reason?" · "+event.reason:"");
            changes.append(row);
          }
          drawer.append(changes);
        }

        const healthRow = document.createElement("div");
        healthRow.className = "cid-health-row";
        const critHtml = isCritical ? `<span class="cid-vtag danger">✚ Critical</span>` : "";
        const infHtml = p.infected > 0 && !isCritical ? `<span class="cid-vtag danger">Infected</span>` : "";
        const immHtml = p.alive && p.immune > 0 ? `<span class="cid-vtag good">Immune</span>` : "";
        healthRow.innerHTML = `
          <div class="stat-row-head"><span>Health ${critHtml}${infHtml}${immHtml}</span><span>${hPct}%</span></div>
          <div class="progress-track"><div class="progress-fill" style="width:${hPct}%;background:${hColor}"></div></div>
        `;
        drawer.appendChild(healthRow);

        const f = p.fights;
        if (f && (f.history.length || f.grudges.length)) {
          const record = document.createElement("section");
          record.className = "cid-fights";
          const line = (text, tag = "div") => {
            const row = document.createElement(tag);
            row.textContent = text;
            record.appendChild(row);
          };
          line("Fights · " + f.wins + " won · " + f.losses + " lost · " + f.initiated + " started", "strong");
          if (p.alive) {
            const effects = [["Injury", f.injury], ["Fear", f.fear], ["Confidence", f.confidence], ["Notoriety", f.notoriety]]
              .filter(([, value]) => value > 0.005)
              .map(([label, value]) => label + " " + Math.round(value * 100) + "%");
            if (effects.length) line(effects.join(" · "));
            if (f.detained > 0) line("Detention · " + f.detained.toFixed(1) + " yr remaining");
            if (f.fear > 0 && f.distrustedFaction !== p.politics) line("Distrusts " + sim.coalitions[f.distrustedFaction].name);
            for (const g of f.grudges) {
              const rival = sim.getPerson(g.id);
              if (rival?.alive) line((g.family ? "Family grudge · " : "Grudge · ") + rival.name);
            }
          }
          for (const event of f.history) {
            const opponent = sim.getPerson(event.id);
            line("Yr " + event.year + (event.won ? " · Beat " : " · Lost to ") +
              (opponent?.name || "unknown") + " · −" + Math.round(event.damage * 100) + " HP");
          }
          drawer.appendChild(record);
        }

        const beliefs = document.createElement("div");
        beliefs.className = "cid-beliefs";
        const beliefSpecs = [
          [
            "Politics",
            polInfo.name,
            polInfo.color,
            `${polTier} · ${polPct}%`,
            polPct,
            polShifts > 0 ? `${polShifts} shift${polShifts > 1 ? "s" : ""}` : ""
          ],
          [
            "Faith",
            relInfo.name,
            relInfo.color,
            `${faithTier} · ${faithPct}%`,
            faithPct,
            p.conversions > 0 ? `${p.conversions} conv` : faithLocked ? "Locked" : ""
          ]
        ];
        for (let i = 0; i < beliefSpecs.length; i++) {
          const [bKind, bName, bColor, bMeta, bPct, bTag] = beliefSpecs[i];
          const bIcon = bKind === "Faith"
            ? faithIconHtml(relInfo, 11, bColor)
            : `<i class="cid-dot" style="background:${bColor}"></i>`;
          const bRow = document.createElement("div");
          bRow.className = "cid-belief-row";
          bRow.innerHTML = `
            <div class="cid-belief-top">
              <span class="cid-belief-name">${bIcon}<b>${bKind}:</b> ${bName}</span>
              <span class="cid-belief-meta">${bTag ? `<span class="cid-vtag">${bTag}</span> ` : ""}${bMeta}</span>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${bPct}%;background:${bColor}"></div></div>
          `;
          beliefs.appendChild(bRow);
        }
        drawer.appendChild(beliefs);
      } else if (ui.cardTab === "family") {
        // Parents
        const parentsGroup = document.createElement("div");
        parentsGroup.className = "cid-fam-group";
        const pLbl = document.createElement("div");
        pLbl.className = "cid-fam-lbl";
        pLbl.textContent = "Parents";
        parentsGroup.appendChild(pLbl);
        if (p.parentIds.length > 0) {
          const pChips = document.createElement("div");
          pChips.className = "rel-chips";
          p.parentIds.forEach((pid, idx) => {
            const chip = makeRelativeChip(pid, idx === 0 ? "Mother" : idx === 1 ? "Father" : "Parent");
            if (chip) pChips.appendChild(chip);
          });
          parentsGroup.appendChild(pChips);
        } else {
          const note = document.createElement("div");
          note.className = "cid-fam-note";
          note.textContent = `Founding Gen · Settled Yr ${sim.startYear || 0}`;
          parentsGroup.appendChild(note);
        }
        drawer.appendChild(parentsGroup);

        // Partner
        const partnerGroup = document.createElement("div");
        partnerGroup.className = "cid-fam-group";
        const prtLbl = document.createElement("div");
        prtLbl.className = "cid-fam-lbl";
        prtLbl.textContent = "Partner";
        partnerGroup.appendChild(prtLbl);
        if (p.partnerId !== null) {
          const prtChips = document.createElement("div");
          prtChips.className = "rel-chips";
          const chip = makeRelativeChip(p.partnerId, hasLivingPartner ? "Partner" : "Late Partner");
          if (chip) prtChips.appendChild(chip);
          partnerGroup.appendChild(prtChips);
        } else {
          const prtNote = document.createElement("div");
          prtNote.className = "cid-fam-note";
          prtNote.textContent = !p.alive
            ? "Unpartnered"
            : seekInfo.text === "Seeking"
              ? (p.widowed ? "Widowed · Seeking partner" : "Single · Seeking partner")
              : `${maritalText} (${seekInfo.text})`;
          partnerGroup.appendChild(prtNote);
        }
        drawer.appendChild(partnerGroup);

        // Children
        const kidsGroup = document.createElement("div");
        kidsGroup.className = "cid-fam-group";
        const kLbl = document.createElement("div");
        kLbl.className = "cid-fam-lbl";
        kLbl.textContent = `Children (${p.childrenIds.length})`;
        kidsGroup.appendChild(kLbl);
        if (p.childrenIds.length > 0) {
          const kChips = document.createElement("div");
          kChips.className = "rel-chips";
          p.childrenIds.slice(0, 6).forEach((cid) => {
            const chip = makeRelativeChip(cid, "Child");
            if (chip) kChips.appendChild(chip);
          });
          if (p.childrenIds.length > 6) {
            const more = document.createElement("span");
            more.className = "cid-fam-more";
            more.textContent = `+${p.childrenIds.length - 6} more`;
            kChips.appendChild(more);
          }
          kidsGroup.appendChild(kChips);
        } else {
          const kNote = document.createElement("div");
          kNote.className = "cid-fam-note";
          kNote.textContent = "None yet";
          kidsGroup.appendChild(kNote);
        }
        drawer.appendChild(kidsGroup);
      } else {
        // Log tab
        const timeline = document.createElement("div");
        timeline.className = "cid-timeline";
        for (let i = 0; i < p.lifeLog.length; i++) {
          const entry = document.createElement("div");
          entry.className = "cid-tl-item";
          const dot = document.createElement("span");
          dot.className = "cid-tl-dot";
          const txt = document.createElement("span");
          txt.textContent = p.lifeLog[i];
          entry.append(dot, txt);
          timeline.appendChild(entry);
        }
        const foot = document.createElement("div");
        foot.className = "cid-log-foot";
        foot.textContent = `Citizen #${String(p.id).padStart(4, "0")} · Generation ${p.generation}`;
        drawer.append(timeline, foot);
      }

      card.appendChild(drawer);
    }

    inspectorBody.appendChild(card);
    const nextFights = inspectorBody.querySelector(".cid-fights");
    if (nextFights) nextFights.scrollTop = prevFights;
    if (prevScroll > 0) {
      const nextLog = inspectorBody.querySelector(".cid-timeline");
      if (nextLog) nextLog.scrollTop = prevScroll;
    }
  }

  function describeCitizenActivity(p) {
    let bestSpot = null;
    let bestDist = Infinity;
    for (let i = 0; i < sim.hotspots.length; i++) {
      const s = sim.hotspots[i];
      const d = Math.hypot(p.x - s.x, p.z - s.z);
      if (d < bestDist) {
        bestDist = d;
        bestSpot = s;
      }
    }
    const inSpot = bestSpot && bestDist <= bestSpot.radius * 0.9;

    let nearbyCount = 0;
    for (let i = 0; i < sim.people.length; i++) {
      const other = sim.people[i];
      if (other.id === p.id || !other.alive) continue;
      const dx = other.x - p.x;
      const dz = other.z - p.z;
      if (dx * dx + dz * dz <= 5625) {
        nearbyCount++;
      }
    }

    if (!p.alive) {
      return { text: `Passed away at age ${Math.floor(p.age)}`, color: "#8b9bb4", tag: "Deceased" };
    }
    if (p.infected > 0) {
      return {
        text: `Fighting illness · ${inSpot ? bestSpot.name : "Frontier"}`,
        color: "#c9645b",
        tag: "Infected"
      };
    }
    if (p.partner && p.partner.alive) {
      const distPrt = Math.hypot(p.partner.x - p.x, p.partner.z - p.z);
      const tag = p.childrenIds.length
        ? `${p.childrenIds.length} child${p.childrenIds.length > 1 ? "ren" : ""}`
        : "Partnered";
      if (distPrt < 95) {
        return {
          text: `With ${p.partner.name} · ${inSpot ? bestSpot.name : "Roaming"}`,
          color: "#d4a259",
          tag
        };
      }
      return {
        text: `Moving to ${p.partner.name}`,
        color: "#d4a259",
        tag
      };
    }
    if (p.age < 17 && p.primaryParent && p.primaryParent.alive) {
      return {
        text: `With parent ${p.primaryParent.name}`,
        color: "#6ea4b8",
        tag: "Youth"
      };
    }
    if (p.health < 0.38) {
      return {
        text: `Low health · heading to ${bestSpot ? bestSpot.name : "shelter"}`,
        color: "#c9645b",
        tag: "Fragile"
      };
    }
    if (p.age >= 19 && p.age <= 48 && !p.partner) {
      return {
        text: `Seeking partner · ${nearbyCount} nearby · ${inSpot ? bestSpot.name : "Roaming"}`,
        color: "#6ea4b8",
        tag: "Single"
      };
    }
    return {
      text: inSpot ? `Foraging in ${bestSpot.name}` : `Wandering near ${bestSpot ? bestSpot.name : "frontier"}`,
      color: "#6ca887",
      tag: p.age >= 60 ? "Elder" : "Single"
    };
  }

  function clearKinLabels() {
    if (kinLabelMap.size > 0) {
      kinLabelMap.clear();
      kinLabelsEl.replaceChildren();
      kinConnectorsEl.replaceChildren();
    }
    kinLabelsEl.classList.add("hidden");
  }

  function rectsOverlapArea(a, b) {
    const pad = 6;
    const ix = Math.max(0, Math.min(a.right + pad, b.right + pad) - Math.max(a.left - pad, b.left - pad));
    const iy = Math.max(0, Math.min(a.bottom + pad, b.bottom + pad) - Math.max(a.top - pad, b.top - pad));
    return ix * iy;
  }

  function updateKinLabels(p, mainPt, mainRect, now, hudRects = []) {
    const kinList = [];
    if (p.partner && p.partner.alive) {
      kinList.push({ person: p.partner, role: "partner" });
    }
    for (let i = 0; i < p.childrenIds.length && kinList.length < 7; i++) {
      const child = sim.getPerson(p.childrenIds[i]);
      if (child && child.alive) {
        kinList.push({ person: child, role: "child" });
      }
    }

    if (kinList.length === 0) {
      clearKinLabels();
      return false;
    }

    kinLabelsEl.classList.remove("hidden");

    const activeIds = new Set();
    for (let i = 0; i < kinList.length; i++) {
      activeIds.add(kinList[i].person.id);
    }

    for (const [id, entry] of kinLabelMap.entries()) {
      if (!activeIds.has(id)) {
        entry.el.remove();
        entry.lineEl.remove();
        entry.dotEl.remove();
        kinLabelMap.delete(id);
      }
    }

    const refreshText = now - kinLastTextAt >= 350;
    if (refreshText) {
      kinLastTextAt = now;
    }

    const placedRects = mainRect ? [mainRect, ...hudRects] : [...hudRects];
    const minLeft = 14;
    const maxY = Math.max(20, window.innerHeight - 64);

    for (let i = 0; i < kinList.length; i++) {
      const { person: kp, role } = kinList[i];
      let entry = kinLabelMap.get(kp.id);
      let isNew = false;

      if (!entry) {
        isNew = true;
        const kinId = kp.id;
        const el = document.createElement("button");
        el.type = "button";
        el.className = `kin-label kin-${role}`;
        el.addEventListener("pointerdown", (e) => e.stopPropagation());
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          const target = sim.getPerson(kinId);
          if (!target) return;
          cancelCardDismiss();
          ui.selectedId = kinId;
          ui.followSelected = Boolean(target.alive);
          updateInspector(true);
        });

        const roleEl = document.createElement("span");
        roleEl.className = "kin-role";
        roleEl.textContent = role === "partner" ? "Partner" : "Child";

        const dotElDom = document.createElement("span");
        dotElDom.className = "kin-dot";

        const nameEl = document.createElement("span");
        nameEl.className = "kin-name";

        const ageEl = document.createElement("span");
        ageEl.className = "kin-age";

        el.append(roleEl, dotElDom, nameEl, ageEl);
        kinLabelsEl.appendChild(el);

        const lineEl = document.createElementNS(SVG_NS, "path");
        lineEl.setAttribute("class", "fc-kin-line");
        lineEl.style.stroke = role === "partner" ? "#d4a259" : "#6ea4b8";

        const dotEl = document.createElementNS(SVG_NS, "circle");
        dotEl.setAttribute("class", "fc-kin-dot");
        dotEl.setAttribute("r", "2");

        kinConnectorsEl.append(lineEl, dotEl);

        entry = { el, roleEl, dotElDom, nameEl, ageEl, lineEl, dotEl, role };
        kinLabelMap.set(kp.id, entry);
      } else if (entry.role !== role) {
        entry.role = role;
        entry.el.className = `kin-label kin-${role}`;
        entry.roleEl.textContent = role === "partner" ? "Partner" : "Child";
        entry.lineEl.style.stroke = role === "partner" ? "#d4a259" : "#6ea4b8";
      }

      if (isNew || refreshText) {
        const kPol = sim.coalitions[kp.politics] || sim.coalitions[2];
        entry.dotElDom.style.background = kPol.color;
        entry.nameEl.textContent = kp.name;
        entry.ageEl.textContent = `Age ${Math.floor(kp.age)}`;
        entry.dotEl.style.fill = kPol.color;
      }

      const kHeadY = (sim.getTerrainHeight ? sim.getTerrainHeight(kp.x, kp.z) : 0) + (kp.height || 22) * 0.85;
      const kpt = renderer.worldToScreen(kp.x, kHeadY, kp.z);
      const kOrbPx = renderer.worldRadiusToScreen(kp.x, kHeadY, kp.z, kp.r || 6.5);
      if (!kpt.visible || kpt.x < -60 || kpt.x > window.innerWidth + 60 || kpt.y < -60 || kpt.y > window.innerHeight + 60) {
        entry.el.style.display = "none";
        entry.lineEl.style.display = "none";
        entry.dotEl.style.display = "none";
        continue;
      }

      entry.el.style.display = "";
      entry.lineEl.style.display = "";
      entry.dotEl.style.display = "";

      const w = entry.el.offsetWidth || 145;
      const h = entry.el.offsetHeight || 28;
      const maxRight = Math.max(minLeft, window.innerWidth - w - 14);

      let vx = kpt.x - mainPt.x;
      let vy = kpt.y - mainPt.y;
      if (Math.hypot(vx, vy) < 8) {
        const ang = (i * 1.9) + 0.6;
        vx = Math.cos(ang);
        vy = Math.sin(ang);
      }
      const baseSx = vx >= 0 ? 1 : -1;
      const baseSy = vy >= 0 ? 1 : -1;

      const candidates = [
        [baseSx, baseSy, 26, 30],
        [baseSx, -baseSy, 26, 30],
        [-baseSx, baseSy, 26, 30],
        [-baseSx, -baseSy, 26, 30],
        [baseSx, baseSy, 52, 54],
        [baseSx, -baseSy, 52, 54],
        [0, 1, 0, 34],
        [-1, 1, 60, 62]
      ];

      let bestRect = null;
      let bestCost = Infinity;
      for (let c = 0; c < candidates.length; c++) {
        const [sxSign, sySign, ox, oy] = candidates[c];
        const rawX = sxSign === 0 ? kpt.x - w * 0.5 : (sxSign > 0 ? kpt.x + ox : kpt.x - ox - w);
        const rawY = sySign > 0 ? kpt.y + kOrbPx + oy : kpt.y - kOrbPx - h - oy;
        const cx = Math.max(minLeft, Math.min(maxRight, rawX));
        const cy = Math.max(14, Math.min(maxY - h, rawY));
        const rect = { left: cx, top: cy, right: cx + w, bottom: cy + h };

        let cost = Math.abs(cx - rawX) * 20 + Math.abs(cy - rawY) * 20;
        for (let j = 0; j < placedRects.length; j++) {
          cost += rectsOverlapArea(rect, placedRects[j]) * 10;
        }
        if (cost < bestCost) {
          bestCost = cost;
          bestRect = rect;
          if (cost === 0) break;
        }
      }

      placedRects.push(bestRect);
      entry.el.style.transform = `translate3d(${Math.round(bestRect.left)}px, ${Math.round(bestRect.top)}px, 0)`;

      // Connector line from outside kin orb to closest card edge
      const cardSideRight = bestRect.left >= kpt.x;
      const onHoriz = kpt.x >= bestRect.left - 2 && kpt.x <= bestRect.right + 2;
      let ax, ay, elbowX;
      if (onHoriz) {
        ax = Math.max(bestRect.left + 12, Math.min(bestRect.right - 12, kpt.x));
        ay = bestRect.top >= kpt.y ? bestRect.top : bestRect.bottom;
      } else {
        ax = cardSideRight ? bestRect.left : bestRect.right;
        ay = Math.max(bestRect.top + 8, Math.min(bestRect.bottom - 8, bestRect.top + h * 0.5));
        elbowX = cardSideRight ? ax - 10 : ax + 10;
      }

      const targetX = elbowX !== undefined ? elbowX : ax;
      const dx = targetX - kpt.x;
      const dy = ay - kpt.y;
      const dist = Math.hypot(dx, dy) || 1;
      const startGap = Math.min(dist * 0.45, kOrbPx + 4);
      const sx = kpt.x + (dx / dist) * startGap;
      const sy = kpt.y + (dy / dist) * startGap;

      const d =
        elbowX !== undefined && Math.abs(ax - sx) > 14
          ? `M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${elbowX.toFixed(1)} ${ay.toFixed(1)} L ${ax.toFixed(1)} ${ay.toFixed(1)}`
          : `M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${ax.toFixed(1)} ${ay.toFixed(1)}`;

      entry.lineEl.setAttribute("d", d);
      entry.dotEl.setAttribute("cx", sx.toFixed(1));
      entry.dotEl.setAttribute("cy", sy.toFixed(1));
    }
    return true;
  }

  function updateFollowTooltip(now) {
    // Unified floating Citizen ID card (#inspector-section); keep duplicate #follow-tooltip hidden
    followTooltip.classList.add("hidden");

    const clearMainConnector = () => {
      followConnectorLine.setAttribute("d", "");
      followConnectorDot.style.display = "none";
      followConnectorTip.style.display = "none";
    };

    if (ui.selectedId === null) {
      clearMainConnector();
      followConnector.classList.add("hidden");
      clearKinLabels();
      followTipState.personId = null;
      followTipState.toasts = [];
      followTipState.posInit = false;
      followTipState.hovered = false;
      return;
    }

    const p = sim.getPerson(ui.selectedId);
    if (!p) {
      clearMainConnector();
      followConnector.classList.add("hidden");
      clearKinLabels();
      followTipState.personId = null;
      followTipState.toasts = [];
      followTipState.posInit = false;
      followTipState.hovered = false;
      return;
    }

    let dirty = false;
    if (followTipState.personId !== p.id) {
      followTipState.personId = p.id;
      followTipState.toasts = [];
      followTipState.deathHoldUntil = 0;
      followTipState.lastSeq = p.events && p.events.length > 0 ? p.events[0].seq : 0;
      followTipState.posInit = false;
      followTipState.hovered = false;
      dirty = true;
    }

    if (p.events && p.events.length > 0) {
      const fresh = [];
      for (let i = 0; i < p.events.length; i++) {
        if (p.events[i].seq > followTipState.lastSeq) {
          fresh.push(p.events[i]);
        } else {
          break;
        }
      }
      if (fresh.length > 0) {
        followTipState.lastSeq = fresh[0].seq;
        for (let i = fresh.length - 1; i >= 0; i--) {
          const ev = fresh[i];
          followTipState.toasts.unshift({
            badge: ev.badge,
            text: ev.text,
            color: ev.color,
            year: ev.year,
            createdAt: now,
            expiresAt: now + 7500
          });
        }
        if (followTipState.toasts.length > 3) {
          followTipState.toasts.length = 3;
        }
        dirty = true;
      }
    }

    const beforeLen = followTipState.toasts.length;
    if (beforeLen > 0) {
      followTipState.toasts = followTipState.toasts.filter((t) => t.expiresAt > now);
      if (followTipState.toasts.length !== beforeLen) {
        dirty = true;
      }
    }

    if (dirty || now - followTipState.lastRenderAt >= 320) {
      followTipState.lastRenderAt = now;
      updateInspector();
    }

    const headY = (sim.getTerrainHeight ? sim.getTerrainHeight(p.x, p.z) : 0) + (p.height || 22) * 0.85;
    const pt = renderer.worldToScreen(p.x, headY, p.z);
    const cardW = inspectorSection.offsetWidth || (ui.cardExpanded ? 292 : 254);
    const cardH = inspectorSection.offsetHeight || (ui.cardExpanded ? 310 : 124);
    const hudRects = getHudObstacleRects();
    const minLeft = 14;
    const maxRight = Math.max(minLeft, window.innerWidth - cardW - 14);
    const minTop = 14;
    const maxTop = Math.max(minTop, window.innerHeight - cardH - 68);

    if (!pt.visible) {
      const rightInset = !sidebar.classList.contains("hidden") ? 302 : 14;
      const parkX = Math.max(minLeft, window.innerWidth - cardW - rightInset);
      const parkY = !sidebar.classList.contains("hidden") ? 14 : 52;
      followTipState.x = parkX;
      followTipState.y = parkY;
      followTipState.posInit = false;
      inspectorSection.style.transform = `translate3d(${Math.round(parkX)}px, ${Math.round(parkY)}px, 0)`;
      clearMainConnector();
      followConnector.classList.add("hidden");
      clearKinLabels();
      return;
    }

    const orbPx = renderer.worldRadiusToScreen(p.x, headY, p.z, p.r || 6.5);
    if (!followTipState.hovered || !followTipState.posInit) {
      const offsetX = 36;
      const offsetY = 34;
      const personGuard = {
        left: pt.x - Math.max(28, orbPx + 14),
        top: pt.y - Math.max(28, orbPx + 14),
        right: pt.x + Math.max(28, orbPx + 14),
        bottom: pt.y + Math.max(28, orbPx + 14)
      };

      const preferAbove = window.innerWidth > 900;
      const candidates = preferAbove
        ? [
            [pt.x - cardW * 0.5, pt.y - orbPx - cardH - offsetY, 0, -1],
            [pt.x - offsetX - cardW, pt.y - orbPx - cardH - offsetY, -1, -1],
            [pt.x + offsetX, pt.y - orbPx - cardH - offsetY, 1, -1],
            [pt.x - offsetX - cardW, pt.y - cardH * 0.5, -1, 0],
            [pt.x + offsetX, pt.y - cardH * 0.5, 1, 0],
            [pt.x - cardW * 0.5, pt.y + orbPx + offsetY, 0, 1],
            [pt.x - offsetX - cardW, pt.y + orbPx + offsetY, -1, 1],
            [pt.x + offsetX, pt.y + orbPx + offsetY, 1, 1]
          ]
        : [
            [pt.x - cardW * 0.5, pt.y - orbPx - cardH - offsetY, 0, -1],
            [pt.x - cardW * 0.5, pt.y + orbPx + offsetY, 0, 1],
            [pt.x - offsetX - cardW, pt.y - orbPx - cardH - offsetY, -1, -1],
            [pt.x + offsetX, pt.y - orbPx - cardH - offsetY, 1, -1],
            [pt.x - offsetX - cardW, pt.y - cardH * 0.5, -1, 0],
            [pt.x + offsetX, pt.y - cardH * 0.5, 1, 0],
            [pt.x - offsetX - cardW, pt.y + orbPx + offsetY, -1, 1],
            [pt.x + offsetX, pt.y + orbPx + offsetY, 1, 1]
          ];

      let targetX = minLeft;
      let targetY = minTop;
      let chosenSx = 0;
      let chosenSy = -1;
      let bestScore = Infinity;

      for (let idx = 0; idx < candidates.length; idx++) {
        const [rawX, rawY, sxSign, sySign] = candidates[idx];
        const cx = Math.max(minLeft, Math.min(maxRight, rawX));
        const cy = Math.max(minTop, Math.min(maxTop, rawY));
        const candRect = { left: cx, top: cy, right: cx + cardW, bottom: cy + cardH };

        let hudOverlap = 0;
        for (let k = 0; k < hudRects.length; k++) {
          hudOverlap += rectsOverlapArea(candRect, hudRects[k]);
        }
        const personOverlap = rectsOverlapArea(candRect, personGuard);

        let score =
          hudOverlap * 600 +
          personOverlap * 400 +
          (Math.abs(cx - rawX) + Math.abs(cy - rawY)) * 8 +
          idx * 24;

        if (followTipState.posInit) {
          if (sySign === followTipState.lastSideY) score -= 90;
          if (sxSign === followTipState.lastSideX) score -= 60;
        }

        if (score < bestScore) {
          bestScore = score;
          targetX = cx;
          targetY = cy;
          chosenSx = sxSign;
          chosenSy = sySign;
        }
      }

      followTipState.lastSideX = chosenSx;
      followTipState.lastSideY = chosenSy;
      if (!followTipState.posInit) {
        followTipState.x = targetX;
        followTipState.y = targetY;
        followTipState.posInit = true;
      } else {
        followTipState.x += (targetX - followTipState.x) * 0.22;
        followTipState.y += (targetY - followTipState.y) * 0.22;
      }
    }

    const left = Math.max(minLeft, Math.min(maxRight, followTipState.x));
    const top = Math.max(minTop, Math.min(maxTop, followTipState.y));
    inspectorSection.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;

    // Draw SVG elbow leader-line connector from outside citizen orb to closest card edge
    let ax, ay, elbowX;
    const attachedHorizEdge = pt.x >= left - 4 && pt.x <= left + cardW + 4;
    if (attachedHorizEdge) {
      ax = Math.max(left + 16, Math.min(left + cardW - 16, pt.x));
      ay = top >= pt.y ? top : top + cardH;
    } else {
      const cardOnRight = left >= pt.x;
      ax = cardOnRight ? left : left + cardW;
      ay = Math.max(top + 18, Math.min(top + cardH - 18, pt.y));
      elbowX = cardOnRight ? ax - 14 : ax + 14;
    }

    const dirTargetX = elbowX !== undefined ? elbowX : ax;
    const dx = dirTargetX - pt.x;
    const dy = ay - pt.y;
    const dist = Math.hypot(dx, dy) || 1;
    const startGap = Math.min(dist * 0.45, orbPx + 5);
    const sx = pt.x + (dx / dist) * startGap;
    const sy = pt.y + (dy / dist) * startGap;

    const pathD =
      elbowX !== undefined && Math.abs(ax - sx) > 18
        ? `M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${elbowX.toFixed(1)} ${ay.toFixed(1)} L ${ax.toFixed(1)} ${ay.toFixed(1)}`
        : `M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${ax.toFixed(1)} ${ay.toFixed(1)}`;

    const polInfo = sim.coalitions[p.politics] || sim.coalitions[2];
    followConnector.classList.remove("hidden");
    followConnectorLine.setAttribute("d", pathD);
    followConnectorDot.style.display = "";
    followConnectorTip.style.display = "";
    followConnectorDot.setAttribute("cx", sx.toFixed(1));
    followConnectorDot.setAttribute("cy", sy.toFixed(1));
    followConnectorDot.style.fill = polInfo.color;
    followConnectorTip.setAttribute("cx", ax.toFixed(1));
    followConnectorTip.setAttribute("cy", ay.toFixed(1));

    const showKin =
      ui.followSelected || (followTipState.personId === ui.selectedId && followTipState.deathHoldUntil > now);
    if (showKin) {
      updateKinLabels(p, pt, { left, top, right: left + cardW, bottom: top + cardH }, now, hudRects);
    } else {
      clearKinLabels();
    }
  }

  const CHAT_EVENT_DEFS = [
    { key: "bond", label: "Bonding", icon: "♥", color: "#f4b860" },
    { key: "birth", label: "Birth", icon: "✦", color: "#fde047" },
    { key: "politics", label: "Political Shift", icon: "▲", color: "#38bdf8" },
    { key: "faith", label: "Faith Conversion", icon: "✧", color: "#c084fc" },
    { key: "secular", label: "Secularization", icon: "✧", color: "#94a3b8" },
    { key: "divorce", label: "Separation", icon: "✕", color: "#e07a72" },
    { key: "migration", label: "City Migration", icon: "➤", color: "#2dd4bf" },
    { key: "coming_of_age", label: "Coming of Age", icon: "★", color: "#a78bfa" },
    { key: "elderhood", label: "Elderhood", icon: "✦", color: "#e2e8f0" },
    { key: "illness", label: "Illness", icon: "✚", color: "#f87171" },
    { key: "outbreak", label: "Outbreak Alert", icon: "!", color: "#fb7185" },
    { key: "caregiving", label: "Caregiving", icon: "♥", color: "#67e8f9" },
    { key: "recovery", label: "Recovery", icon: "✚", color: "#4ade80" },
    { key: "inherit", label: "Inheritance", icon: "◈", color: "#f59e0b" },
    { key: "clash", label: "Faction Clash", icon: "⚡", color: "#fb7185" },
    { key: "battle", label: "Street Fight", icon: "⚔", color: "#fb923c" },
    { key: "capture", label: "Hall Capture", icon: "⚑", color: "#fde047" },
    { key: "flee", label: "Civilian Flight", icon: "!", color: "#fbbf24" },
    { key: "election", label: "Election Wave", icon: "⚑", color: "#38bdf8" },
    { key: "coronation", label: "Royal Coronation", icon: "♛", color: "#f59e0b" },
    { key: "decree", label: "Clerical Decree", icon: "✧", color: "#c084fc" },
    { key: "moral_dissent", label: "Moral Dissent", icon: "⚖", color: "#38bdf8" },
    { key: "gift", label: "Mutual Aid Gift", icon: "✦", color: "#4ade80" },
    { key: "loss", label: "Bereavement / Loss", icon: "†", color: "#94a3b8" }
  ];

  const CHAT_AMBIENT_DEFS = [
    { key: "couple", label: "Bonded Couples", icon: "♥", color: "#f4b860" },
    { key: "toddler", label: "Parent & Toddler", icon: "✦", color: "#fde047" },
    { key: "youth", label: "Parent & Youth", icon: "✦", color: "#facc15" },
    { key: "courting", label: "Courting Singles", icon: "♥", color: "#38bdf8" },
    { key: "debate", label: "Cross-Coalition Debate", icon: "▲", color: "#60a5fa" },
    { key: "coalition", label: "Shared-Coalition Banter", icon: "▲", color: "#818cf8" },
    { key: "interfaith", label: "Cross-Faith Curiosity", icon: "✧", color: "#c084fc" },
    { key: "moral_dilemma", label: "Moral Debate", icon: "⚖", color: "#34d399" },
    { key: "elder", label: "Elder Reflections", icon: "•", color: "#cbd5e1" },
    { key: "struggle", label: "Low-Wealth Struggle", icon: "•", color: "#fbbf24" },
    { key: "affluent", label: "Affluent / Merchant", icon: "✦", color: "#34d399" },
    { key: "civic", label: "Civic & Local Life", icon: "•", color: "#93c5d8" },
    { key: "shock_boom", label: "Shock: Boom", icon: "✦", color: "#4ade80" },
    { key: "shock_famine", label: "Shock: Famine", icon: "•", color: "#fb923c" },
    { key: "shock_plague", label: "Shock: Plague", icon: "✚", color: "#f87171" },
    { key: "drama_democracy", label: "Drama: Democracy", icon: "⚑", color: "#38bdf8" },
    { key: "drama_monarchy", label: "Drama: Monarchy", icon: "♛", color: "#f59e0b" },
    { key: "drama_theocracy", label: "Drama: Theocracy", icon: "✧", color: "#c084fc" },
    { key: "drama_oligarchy", label: "Drama: Oligarchy", icon: "◈", color: "#fbbf24" },
    { key: "drama_dictatorship", label: "Drama: Dictatorship", icon: "★", color: "#a855f7" },
    { key: "drama_colonization", label: "Drama: Colonization", icon: "➤", color: "#eab308" },
    { key: "drama_ai", label: "Drama: AI Governance", icon: "◎", color: "#22d3ee" },
    { key: "drama_capitalism", label: "Drama: Capitalism", icon: "◈", color: "#4ade80" },
    { key: "drama_socialism", label: "Drama: Socialism", icon: "✦", color: "#34d399" },
    { key: "drama_communism", label: "Drama: Communism", icon: "★", color: "#f43f5e" },
    { key: "drama_techno", label: "Drama: Techno Lords", icon: "⚡", color: "#38bdf8" },
    { key: "drama_altruism", label: "Drama: Altruism", icon: "♥", color: "#6ee7b7" },
    { key: "drama_revival", label: "Drama: Faith Revival", icon: "✧", color: "#c084fc" },
    { key: "drama_secularism", label: "Drama: Secularism", icon: "◎", color: "#38bdf8" },
    { key: "drama_culture", label: "Drama: Culture War", icon: "⚡", color: "#fb7185" },
    { key: "drama_crusade", label: "Drama: Holy War", icon: "✦", color: "#fbbf24" },
    { key: "drama_riot", label: "Drama: Bread Riot", icon: "🔥", color: "#f97316" },
    { key: "drama_war", label: "Drama: City-State War", icon: "⚔", color: "#38bdf8" },
    { key: "drama_revolution", label: "Drama: Revolution", icon: "⚑", color: "#f43f5e" },
    { key: "drama_madmax", label: "Drama: Mad Max", icon: "🔥", color: "#f97316" },
    { key: "drama_chaos", label: "Drama: Full Chaos", icon: "⚔", color: "#fb7185" }
  ];

  const CHAT_ROW_PITCH = 23;

  function initChatStatRows(container, defs) {
    const map = {};
    if (!container) return map;
    container.textContent = "";
    container.style.height = `${Math.max(0, defs.length * CHAT_ROW_PITCH - 4)}px`;
    for (let i = 0; i < defs.length; i++) {
      const def = defs[i];
      const row = document.createElement("div");
      row.className = "chat-stat-row is-zero";
      row.style.transform = `translate3d(0, ${i * CHAT_ROW_PITCH}px, 0)`;

      const top = document.createElement("div");
      top.className = "chat-stat-top";

      const left = document.createElement("span");
      left.className = "chat-stat-left";
      const ic = document.createElement("span");
      ic.className = "chat-stat-icon";
      ic.style.color = def.color;
      ic.textContent = def.icon;
      const nm = document.createElement("span");
      nm.className = "chat-stat-name";
      nm.textContent = def.label;
      left.append(ic, nm);

      const right = document.createElement("span");
      right.className = "chat-stat-right";
      const pct = document.createElement("span");
      pct.className = "chat-stat-pct";
      pct.textContent = "0%";
      const cnt = document.createElement("span");
      cnt.className = "chat-stat-cnt";
      cnt.textContent = "0";
      right.append(pct, cnt);

      top.append(left, right);

      const track = document.createElement("div");
      track.className = "chat-stat-bar-track";
      const bar = document.createElement("div");
      bar.className = "chat-stat-bar-fill";
      bar.style.background = def.color;
      track.append(bar);

      row.append(top, track);
      container.append(row);
      map[def.key] = { row, cnt, pct, bar };
    }
    return map;
  }

  const chatEventRows = initChatStatRows(chatStatsEventsEl, CHAT_EVENT_DEFS);
  const chatAmbientRows = initChatStatRows(chatStatsAmbientEl, CHAT_AMBIENT_DEFS);

  function updateChatStats(stats) {
    const evCounts = (stats && stats.chatCounts) || {};
    const evTotal = (stats && stats.chatTotal) || 0;
    const ambCounts=stats.ambientChatCounts || {};
    const ambTotal=stats.ambientChatTotal || 0;
    const grandTotal = evTotal + ambTotal;

    if (chatTabCountEl) {
      chatTabCountEl.textContent = grandTotal < 1000 ? String(grandTotal) : `${(grandTotal / 1000).toFixed(1)}k`;
    }
    if (chatSumTotal) chatSumTotal.textContent = grandTotal.toLocaleString();
    if (chatSumEvents) chatSumEvents.textContent = evTotal.toLocaleString();
    if (chatSumAmbient) chatSumAmbient.textContent = ambTotal.toLocaleString();
    if (chatEventsMeta) chatEventsMeta.textContent = evTotal.toLocaleString();
    if (chatAmbientMeta) chatAmbientMeta.textContent = ambTotal.toLocaleString();

    const applyGroup = (defs, rows, counts, total) => {
      const sorted = defs.map((d, idx) => ({ key: d.key, idx, val: counts[d.key] || 0 }));
      sorted.sort((a, b) => (b.val - a.val) || (a.idx - b.idx));
      const maxVal = Math.max(1, sorted[0] ? sorted[0].val : 1);
      for (let rank = 0; rank < sorted.length; rank++) {
        const item = sorted[rank];
        const r = rows[item.key];
        if (!r) continue;
        const v = item.val;
        r.row.style.transform = `translate3d(0, ${rank * CHAT_ROW_PITCH}px, 0)`;
        r.row.classList.toggle("is-zero", v === 0);
        r.cnt.textContent = v.toLocaleString();
        r.pct.textContent = total > 0 ? `${Math.round((v / total) * 100)}%` : "0%";
        r.bar.style.width = `${(v / maxVal) * 100}%`;
      }
    };

    applyGroup(CHAT_EVENT_DEFS, chatEventRows, evCounts, evTotal);
    applyGroup(CHAT_AMBIENT_DEFS, chatAmbientRows, ambCounts, ambTotal);
  }

  function updateSidebar(force = false) {
    const stats = sim.getStats();
    if (stats.maxGen > ui.lastSeenMaxGen) {
      ui.lastSeenMaxGen = stats.maxGen;
      if (ui.camPreset === "director" && !ui.pendingImportantUrgent) {
        ui.pendingImportantKind = "births";
        ui.urgentDelay = 0;
      }
    }
    kpiPop.textContent = stats.pop.toLocaleString();
    kpiYear.textContent = String(Math.floor(stats.year));
    kpiGen.textContent = String(stats.maxGen);
    kpiGini.textContent = stats.gini.toFixed(2);
    hudPillText.textContent = `${stats.pop.toLocaleString()} · Yr ${Math.floor(stats.year)}`;
    chartPopMeta.innerHTML = `<span class="birth-stat">&uarr;${stats.births.toLocaleString()}</span> <span class="death-stat">&darr;${stats.deaths.toLocaleString()}</span>`;

    if (shockStatus) {
      shockStatus.style.display = "none";
    }
    if (stats.shock) {
      const labels = { boom: "Boom", famine: "Famine", plague: "Plague" };
      const shockLabel = `${labels[stats.shock.type]} ${Math.ceil(stats.shock.remaining)}s`;
      if (shockPillLabel) shockPillLabel.textContent = shockLabel;
      if (shockPillBtn) {
        shockPillBtn.classList.add("has-shock");
        shockPillBtn.setAttribute("data-tip", `Active shock: ${shockLabel} · Tap to trigger another`);
      }
      btnBoom.classList.toggle("active", stats.shock.type === "boom");
      btnFamine.classList.toggle("active", stats.shock.type === "famine");
      btnPlague.classList.toggle("active", stats.shock.type === "plague");
    } else {
      if (shockPillLabel) shockPillLabel.textContent = "Shock";
      if (shockPillBtn) {
        shockPillBtn.classList.remove("has-shock");
        shockPillBtn.setAttribute("data-tip", "Trigger a world shock");
      }
      btnBoom.classList.remove("active");
      btnFamine.classList.remove("active");
      btnPlague.classList.remove("active");
    }

    drawPopChart(stats.history);
    drawDemoMatrix(stats);
    updateChatStats(stats);

    if (force) {
      updateInspector();
    }
  }

  // Main Animation Loop
  let lastNow = performance.now();
  let uiAccum = 0;
  let fpsFrames = 0;
  let fpsLastNow = lastNow;

  function frame(now) {
    const elapsed = Math.max(0,(now-lastNow)/1000);
    const rawDt = Math.min(0.1,elapsed);
    lastNow = now;

    fpsFrames++;
    const fpsElapsed = (now - fpsLastNow) / 1000;
    if (fpsElapsed >= 0.4) {
      const fps = Math.round(fpsFrames / fpsElapsed);
      renderer.adaptResolution(fps);
      fpsBadge.textContent = `${fps} FPS`;
      if (logo.classList.contains("show-rate")) logoRate.textContent = fps;
      fpsBadge.className = `fps-badge ${fps >= 50 ? "fps-good" : fps >= 30 ? "fps-mid" : "fps-low"}`;
      fpsFrames = 0;
      fpsLastNow = now;
    }

    if (!ui.paused) {
      if (!document.hidden) sim.advance(elapsed);
    }

    if (ui.selectedId !== null) {
      const target = sim.getPerson(ui.selectedId);
      if (target && !target.alive && lastInspectorStatus.id === target.id && lastInspectorStatus.alive && cardDismiss.personId !== target.id) {
        startCardDismiss(target.id);
      }
      if (ui.followSelected) {
        if (target && target.alive) {
          renderer.followAgent(target, rawDt);
        } else {
          followTipState.deathHoldUntil = now + 2650;
          ui.followSelected = false;
        }
      }
    }

    if (!ui.paused && ui.eventCam && EVENT_CAM_KINDS.has(ui.camPreset)) {
      const ec = ui.eventCam;
      if (!renderer.camAnim) {
        ec.timer += rawDt;
        if (ec.kind !== "souls" && ec.focusId !== null && ec.focusId !== undefined) {
          const fp = sim.getPerson(ec.focusId);
          if (fp && fp.alive) {
            renderer.trackTarget(fp.x, fp.z, rawDt, 3.5);
          }
        }
        if (ec.timer >= 5.0) {
          startEventCamBeat(ec.kind);
        }
      }
    }

    if (ui.manualCamActive) {
      if (ui.followSelected) {
        ui.manualCamActive = false;
        ui.manualCamIdleTimer = 0;
        ui.manualCamLastSec = -1;
      } else if (dragging) {
        ui.manualCamIdleTimer = 0;
      } else if (!ui.paused) {
        ui.manualCamIdleTimer += rawDt;
        const rem = Math.max(1, Math.ceil(MANUAL_CAM_TIMEOUT - ui.manualCamIdleTimer));
        if (rem !== ui.manualCamLastSec) {
          ui.manualCamLastSec = rem;
          setCamNote(`Manual · Director in ${rem}s`);
        }
        if (ui.manualCamIdleTimer >= MANUAL_CAM_TIMEOUT) {
          ui.manualCamActive = false;
          ui.manualCamIdleTimer = 0;
          ui.manualCamLastSec = -1;
          applyCameraPreset("director");
        }
      }
    }

    if (!ui.paused && ui.camPreset === "director" && !ui.followSelected) {
      if (ui.pendingImportantKind) ui.urgentDelay += rawDt;
      const due = ui.pendingImportantUrgent ? ui.urgentDelay >= 1.0 : director.elapsed >= 4;
      const request = due ? ui.pendingImportantKind : null;
      const changed = director.update(rawDt, 1, request);
      // Keep the note through the flight and the first five seconds on target.
      if (director.elapsed >= 5 && !directorNote.classList.contains("faded")) {
        directorNote.classList.add("faded");
      }
      if (request && (changed || ui.urgentDelay > 5)) {
        ui.pendingImportantKind = null;
        ui.pendingImportantUrgent = false;
        ui.urgentDelay = 0;
      }
    }

    if (!ui.paused || !renderer.directed) renderer.updateCameraMotion(rawDt);

    renderer.render({
      lens: ui.lens,
      showHeatmap: ui.showHeatmap,
      showGrid: ui.showGrid,
      showTrails: ui.showTrails,
      showBonds: ui.showBonds,
      selectedId: ui.selectedId,
      nowSec: now * 0.001
    });

    tickCitizenVoices(now);
    tickCrowdAudio(now);
    updateFollowTooltip(now);

    uiAccum += rawDt;
    if (uiAccum >= 0.35) {
      uiAccum = 0;
      updateSidebar(false);
      if (tensionMetaEl) {
        tensionMetaEl.textContent = `Unrest ${Math.round((sim.tensionLevel || 0) * 100)}%`;
      }
      if (tabPaneRules.classList.contains("active") && tabPaneRules.offsetWidth) updateDramaLab();
      refreshAppTooltip();
    }

    requestAnimationFrame(frame);
  }

  let refreshAppTooltip = () => {};
  function initAppTooltips() {
    const tipEl = document.getElementById("app-tooltip");
    if (!tipEl) return;
    const headEl = tipEl.querySelector(".app-tip-head");
    const dotEl = tipEl.querySelector(".app-tip-dot");
    const titleEl = tipEl.querySelector(".app-tip-title");
    const bodyEl = tipEl.querySelector(".app-tip-body");

    let activeTarget = null;
    let showTimer = 0;
    let lastHideAt = 0;
    let pointerType = "mouse";

    const findTipTarget = (startNode) => {
      let node = startNode && startNode.nodeType === 1 ? startNode : (startNode && startNode.parentElement);
      while (node && node !== document.body && node !== document.documentElement) {
        if (node.hasAttribute("title")) {
          const nativeTitle = node.getAttribute("title");
          if (nativeTitle && !node.hasAttribute("data-tip")) {
            node.setAttribute("data-tip", nativeTitle);
          }
          node.removeAttribute("title");
        }
        if (node.hasAttribute("data-tip") || node.hasAttribute("data-tip-title")) {
          return node;
        }
        node = node.parentElement;
      }
      return null;
    };

    const renderAndPosition = (el) => {
      if (!el || !el.isConnected) {
        hideTooltip();
        return;
      }
      const tipTitle = el.getAttribute("data-tip-title") || "";
      const tipBody = el.getAttribute("data-tip") || "";
      const tipAccent = el.getAttribute("data-tip-accent") || "";
      if (!tipTitle && !tipBody) {
        hideTooltip();
        return;
      }
      if (tipTitle) {
        headEl.classList.remove("hidden");
        titleEl.textContent = tipTitle;
        if (tipAccent) {
          dotEl.classList.remove("hidden");
          dotEl.style.background = tipAccent;
          dotEl.style.color = tipAccent;
        } else {
          dotEl.classList.add("hidden");
        }
      } else {
        headEl.classList.add("hidden");
      }
      if (tipBody) {
        bodyEl.classList.remove("hidden");
        bodyEl.textContent = tipBody;
      } else {
        bodyEl.classList.add("hidden");
      }

      tipEl.classList.remove("hidden");
      tipEl.setAttribute("aria-hidden", "false");

      const rect = el.getBoundingClientRect();
      const tw = tipEl.offsetWidth || 160;
      const th = tipEl.offsetHeight || 32;
      let left = rect.left + rect.width * 0.5 - tw * 0.5;
      left = Math.max(10, Math.min(window.innerWidth - tw - 10, left));
      let top = rect.top - th - 8;
      if (top < 10) {
        top = rect.bottom + 8;
      }
      top = Math.max(10, Math.min(window.innerHeight - th - 10, top));
      tipEl.style.left = `${Math.round(left)}px`;
      tipEl.style.top = `${Math.round(top)}px`;
    };

    const hideTooltip = () => {
      clearTimeout(showTimer);
      showTimer = 0;
      if (activeTarget) {
        lastHideAt = performance.now();
        activeTarget = null;
      }
      tipEl.classList.add("hidden");
      tipEl.setAttribute("aria-hidden", "true");
    };

    const scheduleShow = (el) => {
      clearTimeout(showTimer);
      activeTarget = el;
      const recentSwitch = performance.now() - lastHideAt < 260;
      if (recentSwitch || !tipEl.classList.contains("hidden")) {
        renderAndPosition(el);
      } else {
        showTimer = window.setTimeout(() => {
          if (activeTarget === el) renderAndPosition(el);
        }, 170);
      }
    };

    refreshAppTooltip = () => {
      if (activeTarget && !tipEl.classList.contains("hidden")) {
        renderAndPosition(activeTarget);
      }
    };

    document.addEventListener("pointerover", (e) => {
      pointerType = e.pointerType || "mouse";
      if (pointerType === "touch") return;
      const target = findTipTarget(e.target);
      if (!target) {
        hideTooltip();
        return;
      }
      if (target !== activeTarget) {
        scheduleShow(target);
      }
    });

    document.addEventListener("pointerout", (e) => {
      if (!activeTarget) return;
      const rel = findTipTarget(e.relatedTarget);
      if (rel === activeTarget) return;
      if (!e.relatedTarget || !activeTarget.contains(e.relatedTarget)) {
        hideTooltip();
      }
    });

    document.addEventListener("pointerdown", hideTooltip);
    document.addEventListener("focusin", (e) => {
      if (pointerType === "touch") return;
      const target = findTipTarget(e.target);
      if (target) scheduleShow(target);
    });
    document.addEventListener("focusout", hideTooltip);
    document.addEventListener("scroll", hideTooltip, true);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") hideTooltip();
    });
  }

  const GROUP_CATALOG = {
    "wealth:rich": { label: "Rich (Top 25%)", short: "Rich", color: "#fbbf24", opposite: "wealth:poor" },
    "wealth:mid": { label: "Middle Class", short: "Mid", color: "#94a3b8", opposite: "others" },
    "wealth:poor": { label: "Poor (Bottom 25%)", short: "Poor", color: "#f87171", opposite: "wealth:rich" },
    "rel:0": { label: "Solari", short: "SOL", color: "#e5b244", opposite: "rel:4" },
    "rel:1": { label: "Aetheri", short: "AET", color: "#4298c9", opposite: "rel:3" },
    "rel:2": { label: "Verdant", short: "VER", color: "#47ab6c", opposite: "rel:4" },
    "rel:3": { label: "Vesper", short: "VES", color: "#c45c8a", opposite: "rel:1" },
    "rel:4": { label: "Secular", short: "SEC", color: "#8d99a6", opposite: "rel:0" },
    "pol:0": { label: "Egalitarian", short: "Egal", color: "#d94e4e", opposite: "pol:3" },
    "pol:1": { label: "Liberal", short: "Lib", color: "#e6a73c", opposite: "pol:4" },
    "pol:2": { label: "Centrist", short: "Ctr", color: "#ece9df", opposite: "others" },
    "pol:3": { label: "Conservative", short: "Con", color: "#3b82c4", opposite: "pol:0" },
    "pol:4": { label: "Traditionalist", short: "Trad", color: "#a35bb5", opposite: "pol:1" },
    "moral:0": { label: "Compassion", short: "Care", color: "#34d399", opposite: "others" },
    "moral:1": { label: "Justice", short: "Just", color: "#f59e0b", opposite: "wealth:rich" },
    "moral:2": { label: "Liberty", short: "Libty", color: "#38bdf8", opposite: "pol:4" },
    "moral:3": { label: "Order", short: "Order", color: "#818cf8", opposite: "moral:2" },
    "moral:4": { label: "Loyalty", short: "Loyal", color: "#fb7185", opposite: "others" },
    "moral:5": { label: "Sanctity", short: "Sanc", color: "#c084fc", opposite: "rel:4" },
    others: { label: "All Others", short: "Others", color: "#64748b", opposite: "others" }
  };

  const RULE_ACTION_TEXT = {
    segregate: "segregates from",
    rival: "clashes with",
    proselytize: "recruits & spreads",
    favor: "is favored (+income)",
    tax: "taxed → transfers to",
    rally: "rallies to hall"
  };

  function populateGroupSelect(selEl, includeOthers) {
    if (!selEl) return;
    selEl.replaceChildren();
    if (includeOthers) {
      const opt = document.createElement("option");
      opt.value = "others";
      opt.textContent = "All Other Groups";
      selEl.appendChild(opt);
    }
    const groups = [
      ["Wealth Tiers", ["wealth:rich", "wealth:mid", "wealth:poor"]],
      ["Faiths", ["rel:0", "rel:1", "rel:2", "rel:3", "rel:4"]],
      ["Political Coalitions", ["pol:0", "pol:1", "pol:2", "pol:3", "pol:4"]],
      ["Moral Foundations", ["moral:0", "moral:1", "moral:2", "moral:3", "moral:4", "moral:5"]]
    ];
    for (let g = 0; g < groups.length; g++) {
      const [gLabel, keys] = groups[g];
      const og = document.createElement("optgroup");
      og.label = gLabel;
      for (let k = 0; k < keys.length; k++) {
        const key = keys[k];
        const info = GROUP_CATALOG[key];
        const opt = document.createElement("option");
        opt.value = key;
        opt.textContent = info.label;
        og.appendChild(opt);
      }
      selEl.appendChild(og);
    }
  }

  function syncRuleBuilderVisibility() {
    if (!ruleActionEl || !ruleGroupBEl) return;
    const act = ruleActionEl.value;
    const needsB = act === "segregate" || act === "rival" || act === "tax";
    ruleGroupBEl.classList.toggle("hidden", !needsB);
    for (const option of ruleGroupAEl.options) {
      option.disabled = act === "proselytize" && !/^(rel|pol):/.test(option.value);
    }
    if (ruleGroupAEl.selectedOptions[0]?.disabled) ruleGroupAEl.value = "pol:0";
  }

  function findRuleId(groupA, action, groupB = null) {
    const rules = sim.groupRules || [];
    for (let i = 0; i < rules.length; i++) {
      const r = rules[i];
      if (r.action === action && ((r.groupA === groupA && r.groupB === groupB) ||
          (["rival","segregate"].includes(action) && r.groupA === groupB && r.groupB === groupA))) {
        return r.id;
      }
    }
    return -1;
  }

  function renderMatrixQuickActions() {
    if (!mxQuickActionsEl) return;
    const keys = Array.from(activeChartSeries);
    if (keys.length === 0 || demoState.running) {
      mxQuickActionsEl.classList.add("hidden");
      return;
    }
    mxQuickActionsEl.classList.remove("hidden");
    const selA = keys.length >= 2 ? keys[keys.length - 2] : keys[0];
    const selB = keys.length >= 2 ? keys[keys.length - 1] : null;
    const infoA = GROUP_CATALOG[selA] || { label: selA, short: selA, opposite: "others" };
    const infoB = selB ? (GROUP_CATALOG[selB] || { label: selB, short: selB }) : null;

    if (mxQaLabelEl) {
      mxQaLabelEl.textContent = infoB
        ? `${infoA.short} × ${infoB.short} (Quick Rule)`
        : `${infoA.label} (Quick Rule)`;
    }

    const oppKey = infoB ? selB : (infoA.opposite || "others");
    const oppShort = (GROUP_CATALOG[oppKey] && GROUP_CATALOG[oppKey].short) || "Others";
    const qaBtns = mxQuickActionsEl.querySelectorAll("[data-mx-action]");
    qaBtns.forEach((btn) => {
      const act = btn.dataset.mxAction;
      let targetA = selA;
      let targetB = null;
      if (act === "segregate") {
        targetB = infoB ? selB : "others";
        btn.textContent = infoB ? `Split` : `Segregate`;
      } else if (act === "rival") {
        targetB = oppKey;
        btn.textContent = `Rival ${oppShort}`;
      } else if (act === "rally") {
        targetA = infoB ? selB : selA;
        btn.textContent = `Rally`;
      } else if (act === "proselytize") {
        targetA = infoB ? selB : selA;
        btn.textContent = `Recruit`;
      } else if (act === "favor") {
        targetA = infoB ? selB : selA;
        btn.textContent = `Favor`;
      }
      const existingId = findRuleId(targetA, act, targetB);
      btn.disabled = (act === "proselytize" && !/^(pol|rel):/.test(targetA)) ||
        (existingId < 0 && sim.groupRules.length >= 8);
      btn.classList.toggle("active", existingId >= 0);
    });
  }

  const labEl = id => document.getElementById(id);
  const primarySelect = labEl("primary-scenario");
  const compareSelect = labEl("compare-scenario");
  const metricSelect = labEl("chart-metric");
  const snapshotKey = "ethos.drama.v1";
  const metrics = {
    unrest:"Unrest", pressure:"Pressure", trust:"Trust", grievance:"Grievance", loyalty:"Loyalty",
    gratitude:"Gratitude", health:"Health", wealth:"Mean wealth", treasury:"Treasuries", population:"Population"
  };
  const optionalMetrics={employment:"Employment",production:"Goods made / s",consumption:"Goods used / s"};
  const snapshots = [];
  const refreshReplay=window.EthosReplay.install(()=>{
    const a=snapshots[primarySelect.value], b=snapshots[compareSelect.value];
    return [{name:a?.name||"Live",rows:a?.history||sim.dramaHistory},
      {name:b?.name||"Saved",rows:b?.history||[]}];
  });
  const labMessage = text => { labEl("scenario-message").textContent = text; };

  function refreshSnapshots(index = -1) {
    primarySelect.replaceChildren(new Option("Live", "-1"));
    compareSelect.replaceChildren(new Option("None", "-1"));
    snapshots.forEach((item,i) => {
      primarySelect.add(new Option(item.name, i));
      compareSelect.add(new Option(item.name, i));
    });
    compareSelect.value = String(index);
    labEl("load-scenario").disabled = labEl("delete-scenario").disabled = index < 0;
  }

  function persistSnapshots(next, index, message) {
    try {
      localStorage.setItem(snapshotKey, JSON.stringify(next));
    } catch {
      labMessage("Could not save to this browser. Check storage permissions or available space.");
      return;
    }
    snapshots.splice(0,snapshots.length,...next);
    refreshSnapshots(index);
    refreshReplay();
    labMessage(message);
    updateDramaLab();
  }

  function initDramaLab() {
    for (const [key,label] of Object.entries({...metrics,...optionalMetrics})) metricSelect.add(new Option(label,key));
    try {
      const saved = JSON.parse(localStorage.getItem(snapshotKey) || "[]");
      for (const item of saved) {
        if (item?.config && Array.isArray(item.history) && item.history.length <= 180 && Array.isArray(item.config.rules) && item.history.every(row => row && Number.isFinite(row.time) && Object.keys(metrics).every(k => Number.isFinite(row[k])))) snapshots.push(item);
      }
    } catch { labMessage("Saved scenarios could not be read."); }
    refreshSnapshots();
    labEl("city-ledger").parentElement.ontoggle = updateDramaLab;
    for (const key of ["government","economy"]) {
      labEl(key).onchange = () => {
        sim.setLayers(labEl("government").value,labEl("economy").value);
        renderRulesUI();
      };
    }
    labEl("save-scenario").onclick = () => {
      const name = labEl("scenario-name").value.trim();
      if (!name || snapshots.some(s => s.name === name)) return labMessage("Enter a unique scenario name.");
      const entry = {name, config:sim.dramaConfig(), history:sim.dramaHistory};
      const note = entry.history.length ? "Saved " + name : "Settings saved. Run the simulation to collect history.";
      persistSnapshots([...snapshots, JSON.parse(JSON.stringify(entry))], snapshots.length, note);
    };
    labEl("load-scenario").onclick = () => {
      const item = snapshots[compareSelect.value];
      if (!item || !sim.loadDramaConfig(item.config)) return labMessage("Cannot load these settings.");
      primarySelect.value = "-1";
      renderRulesUI();
      labMessage("Applied " + item.name + " to the current population.");
    };
    labEl("delete-scenario").onclick = () => {
      const index = Number(compareSelect.value);
      if (index >= 0) persistSnapshots(snapshots.filter((_,i) => i !== index), -1, "Snapshot removed.");
    };
    primarySelect.onchange = ()=>{refreshReplay();updateDramaLab();};
    metricSelect.onchange = updateDramaLab;
    compareSelect.onchange = () => {
      refreshReplay();
      labMessage("");
      labEl("load-scenario").disabled = labEl("delete-scenario").disabled = compareSelect.value === "-1";
      updateDramaLab();
    };
  }

  function labRow(container, label, live, saved) {
    const row = document.createElement("div");
    row.className = "civic-line";
    row.textContent = label;
    for (const value of [live,saved]) {
      const cell = document.createElement("span");
      cell.textContent = value;
      row.append(cell);
    }
    container.append(row);
  }

  function updateDramaLab() {
    const pct = value => Math.round(value * 100) + "%";
    const plain = ["population","treasury","wealth","production","consumption"];
    const format = (key,value) => !Number.isFinite(value) ? "-" :
      plain.includes(key) ? value.toLocaleString(undefined,{maximumFractionDigits:key === "wealth" ? 1 : 0}) : pct(value);
    trustMetaEl.textContent = "Trust " + pct(sim.socialTrust);
    labEl("pressure-reading").textContent = "Configured pressure " + pct(sim.pressure) + " / Measured unrest " + pct(sim.tensionLevel);
    for (const rule of sim.groupRules) {
      const node = labEl("impact-" + rule.id);
      if (!node) continue;
      const count = Math.round(rule.impact).toLocaleString();
      node.textContent = {
        favor:count + " cr bonus income", rival:count + " rival contacts", segregate:count + " avoidance responses",
        rally:count + " person-seconds gathered", proselytize:count + " switches into group",
        tax:count + " cr paid / " + rule.recipients + " recipients / " + rule._taxAccum.toFixed(1) + " held"
      }[rule.action];
    }
    const a = snapshots[primarySelect.value];
    const b = snapshots[compareSelect.value];
    const live = a?.history || sim.dramaHistory;
    const saved = b?.history || [];
    const key = metricSelect.value;
    const peak = plain.includes(key) ? Math.max(1,...live.map(r => r[key]??0),...saved.map(r => r[key]??0)) : 1;
    const canvas = labEl("drama-chart"), ctx = canvas.getContext("2d");
    ctx.clearRect(0,0,540,142);
    ctx.fillStyle = "#334155";
    for (let y = 7; y <= 135; y += 32) ctx.fillRect(0,y,540,1);
    const duration = rows => rows.length ? rows.at(-1).time - rows[0].time : 0;
    const span = Math.max(duration(live),duration(saved),1);
    function line(rows,color) {
      ctx.beginPath();
      rows.forEach((row,i) => {
        if(!Number.isFinite(row[key])) return;
        const x = 534 - (rows.at(-1).time-row.time)*528/span, y = 135 - row[key]*128/peak;
        ctx.lineTo(x,y);
        if (i === rows.length-1) {
          ctx.fillStyle = color;
          ctx.fillRect(x-4,y-4,8,8);
        }
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.setLineDash([8,6]);
    line(saved,"#fbbf24");
    ctx.setLineDash([]);
    line(live,"#5eead4");
    labEl("chart-range").textContent = !live.length && !saved.length ? "Run the simulation to start recording." : "0 to " + format(key,peak) + " / last ~" + Math.round(span) + " sim seconds / latest at right";
    const results = labEl("scenario-results");
    results.replaceChildren();
    labRow(results,"Latest",a?.name || "Live",b?.name || "-");
    const configA = a?.config || sim.dramaConfig();
    const label = value => SCENARIO_META[value]?.short || value || "-";
    labRow(results,"Government",label(configA.government),label(b?.config.government));
    labRow(results,"Economy",label(configA.economy),label(b?.config.economy));
    labRow(results,"Policies",configA.rules.length,b?.config.rules?.length ?? "-");
    labRow(results,"Samples",live.length,b ? saved.length : "-");
    for (const [k,label] of Object.entries({...metrics,...optionalMetrics})) labRow(results,label,format(k,live.at(-1)?.[k]),format(k,saved.at(-1)?.[k]));
    const ledger = labEl("city-ledger");
    if (!ledger.parentElement.open) return;
    ledger.replaceChildren();
    labRow(ledger,"City","Reserves","Net tribute");
    for (const city of sim.hotspots) {
      labRow(ledger,city.name,Math.round(city.treasury),Math.round(city.tributeBalance));
      labRow(ledger,city.sector,city.workers+" working",city.eligible-city.workers+" seeking");
      labRow(ledger,"Goods",Math.round(city.output)+" made",Math.round(city.consumed)+" used");
      labRow(ledger,"Supply",Math.round(city.stock)+" stored",pct(city.shortage)+" unmet");
      labRow(ledger,"Trade",Math.round(city.netTrade)+" net imports",city.populationHome+" residents");
      if(city.memories.length) labRow(ledger,"Memory",city.memories[0].kind,pct(city.trauma)+" strain");
      if (city.siegeProgress > 0 && city.attackers > 0) labRow(ledger,"Siege " + pct(city.siegeProgress),city.attackers + " attack",city.defenders + " defend");
      for (const m of sim.mobs) if (m.targetSpotId === city.id) labRow(ledger,m.label,m.memberCount,"nearby");
    }
  }

  function renderRulesUI() {
    labEl("government").value = sim.government;
    labEl("economy").value = sim.economy;
    labEl("rule-feedback").textContent = sim.ruleError;
    const climate = sim.socialClimate || { tribalism: 0.25, wealthGap: 0.35, volatility: 0.30 };
    const tPct = Math.round(climate.tribalism * 100);
    const wPct = Math.round(climate.wealthGap * 100);
    const vPct = Math.round(climate.volatility * 100);
    if (dialTribalismEl && Number(dialTribalismEl.value) !== tPct) dialTribalismEl.value = String(tPct);
    if (dialWealthGapEl && Number(dialWealthGapEl.value) !== wPct) dialWealthGapEl.value = String(wPct);
    if (dialVolatilityEl && Number(dialVolatilityEl.value) !== vPct) dialVolatilityEl.value = String(vPct);
    if (dialTribalismValEl) dialTribalismValEl.textContent = `${tPct}%`;
    if (dialWealthGapValEl) dialWealthGapValEl.textContent = `${wPct}%`;
    if (dialVolatilityValEl) dialVolatilityValEl.textContent = `${vPct}%`;
    if (tensionMetaEl) tensionMetaEl.textContent = `Unrest ${Math.round((sim.tensionLevel || 0) * 100)}%`;
    if (trustMetaEl) trustMetaEl.textContent = `Trust ${Math.round((sim.socialTrust !== undefined ? sim.socialTrust : 0.68) * 100)}%`;

    const preset = sim.edited ? "custom" : sim.activePreset || "custom";
    const meta = SCENARIO_META[preset] || SCENARIO_META.custom;
    if (rulesPresetMetaEl) rulesPresetMetaEl.textContent = sim.edited ? "Custom / " + (SCENARIO_META[sim.scenario]?.short || sim.government) : meta.short;
    rulesPresetBtns.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.socialPreset === preset);
    });
    if (dramaActiveDescEl) {
      dramaActiveDescEl.textContent = meta.desc;
    }

    const rules = sim.groupRules || [];
    if (dramaPillLabel && dramaPillBtn) {
      const isActiveDrama = preset !== "pluralism" || rules.length > 0;
      dramaPillLabel.textContent = isActiveDrama ? meta.label : "Drama";
      dramaPillBtn.classList.toggle("has-drama", isActiveDrama);
      dramaPillBtn.setAttribute(
        "data-tip",
        isActiveDrama
          ? `Active: ${meta.label} · Tap to switch`
          : "Switch society drama scenario"
      );
      if (dramaStatusEl) {
        dramaStatusEl.style.display = "none";
      }
    }
    if (rulesTabCountEl) {
      rulesTabCountEl.textContent = String(rules.length);
      rulesTabCountEl.classList.toggle("hidden", rules.length === 0);
    }
    if (rulesCountMetaEl) {
      rulesCountMetaEl.textContent = `${rules.length} active`;
    }

    if (activeRulesListEl) {
      activeRulesListEl.replaceChildren();
      if (rules.length === 0) {
        const hint = document.createElement("div");
        hint.className = "rule-empty-hint";
        hint.textContent = "No group rules active — pick a preset or add one above.";
        activeRulesListEl.appendChild(hint);
      } else {
        for (let i = 0; i < rules.length; i++) {
          const r = rules[i];
          const infoA = GROUP_CATALOG[r.groupA] || { short: r.groupA, color: "#94a3b8" };
          const infoB = r.groupB ? (GROUP_CATALOG[r.groupB] || { short: r.groupB, color: "#94a3b8" }) : null;
          const pill = document.createElement("div");
          pill.className = "rule-pill";
          const txt = document.createElement("span");
          txt.className = "rule-pill-text";
          const bHtml = infoB
            ? ` <i class="rule-dot" style="background:${infoB.color}"></i><b>${infoB.short}</b>`
            : "";
          txt.innerHTML = `<i class="rule-dot" style="background:${infoA.color}"></i><b>${infoA.short}</b> <span>${RULE_ACTION_TEXT[r.action] || r.action}</span>${bHtml}`;
          const impact = document.createElement("small");
          impact.id = "impact-" + r.id;
          impact.className = "rule-impact";
          txt.append(impact);
          const del = document.createElement("button");
          del.type = "button";
          del.className = "rule-del-btn";
          del.textContent = "×";
          del.setAttribute("aria-label", "Remove rule");
          del.addEventListener("click", () => {
            sim.removeGroupRule(r.id);
            renderRulesUI();
          });
          pill.append(txt, del);
          activeRulesListEl.appendChild(pill);
        }
      }
    }
    updateDramaLab();
    renderMatrixQuickActions();
  }

  function initRulesUI() {
    initDramaLab();
    populateGroupSelect(ruleGroupAEl, false);
    populateGroupSelect(ruleGroupBEl, true);
    if (ruleGroupAEl) ruleGroupAEl.value = "pol:3";
    if (ruleGroupBEl) ruleGroupBEl.value = "pol:0";
    syncRuleBuilderVisibility();

    if (ruleActionEl) {
      ruleActionEl.addEventListener("change", syncRuleBuilderVisibility);
    }

    dramaTabBtns.forEach((tab) => {
      tab.addEventListener("click", () => {
        setDramaTab(tab.dataset.dramaTab || "governance");
      });
    });

    rulesDramaTabBtns.forEach((tab) => {
      tab.addEventListener("click", () => {
        setDramaTab(tab.dataset.rulesTab || "governance");
      });
    });

    rulesPresetBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        setDramaMenuOpen(false);
        const pId = btn.dataset.socialPreset;
        sim.applySocialPreset(pId);
        const scMeta = SCENARIO_META[pId];
        if (scMeta && scMeta.cat) setDramaTab(scMeta.cat);
        renderRulesUI();
        if (ui.camPreset === "director" && scMeta && scMeta.urgent) {
          ui.pendingImportantKind = "crisis";
          ui.pendingImportantUrgent = true;
          ui.urgentDelay = 0.6;
        }
      });
    });

    const onDialInput = () => {
      sim.setSocialClimate({
        tribalism: dialTribalismEl ? Number(dialTribalismEl.value) / 100 : undefined,
        wealthGap: dialWealthGapEl ? Number(dialWealthGapEl.value) / 100 : undefined,
        volatility: dialVolatilityEl ? Number(dialVolatilityEl.value) / 100 : undefined
      });
      renderRulesUI();
    };
    if (dialTribalismEl) dialTribalismEl.addEventListener("input", onDialInput);
    if (dialWealthGapEl) dialWealthGapEl.addEventListener("input", onDialInput);
    if (dialVolatilityEl) dialVolatilityEl.addEventListener("input", onDialInput);

    if (btnAddRuleEl) {
      btnAddRuleEl.addEventListener("click", () => {
        const gA = ruleGroupAEl ? ruleGroupAEl.value : "pol:3";
        const act = ruleActionEl ? ruleActionEl.value : "segregate";
        const needsB = act === "segregate" || act === "rival" || act === "tax";
        const gB = needsB && ruleGroupBEl ? ruleGroupBEl.value : null;
        sim.addGroupRule(gA, act, gB);
        renderRulesUI();
      });
    }

    if (btnClearRulesEl) {
      btnClearRulesEl.addEventListener("click", () => {
        sim.clearGroupRules();
        renderRulesUI();
      });
    }

    if (mxQaOpenRulesBtn) {
      mxQaOpenRulesBtn.addEventListener("click", () => setStudioTab("rules"));
    }

    if (mxQuickActionsEl) {
      mxQuickActionsEl.querySelectorAll("[data-mx-action]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const keys = Array.from(activeChartSeries);
          if (!keys.length) return;
          const selA = keys.length >= 2 ? keys[keys.length - 2] : keys[0];
          const selB = keys.length >= 2 ? keys[keys.length - 1] : null;
          const infoA = GROUP_CATALOG[selA] || { opposite: "others" };
          const act = btn.dataset.mxAction;
          let targetA = selA;
          let targetB = null;
          if (act === "segregate") targetB = selB || "others";
          else if (act === "rival") targetB = selB || infoA.opposite || "others";
          else targetA = selB || selA;

          const existingId = findRuleId(targetA, act, targetB);
          if (existingId >= 0) sim.removeGroupRule(existingId);
          else sim.addGroupRule(targetA, act, targetB);
          renderRulesUI();
        });
      });
    }

    renderRulesUI();
  }

  pickDramaPreset();
  initRulesUI();
  initAppTooltips();
  renderLensLegend(ui.lens);
  applyCameraPreset("director");
  camBootDone = true;
  updateSidebar(true);
  if(window.AudioContext || window.webkitAudioContext) unlockSound();
  else refreshSoundState();
  requestAnimationFrame(frame);
})();
