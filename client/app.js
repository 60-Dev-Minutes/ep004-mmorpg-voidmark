const WORLD_VIEW = {
  width: 640,
  height: 380
};

const NODE_HIT_RADIUS = 14;
const DOUBLE_TAP_WINDOW_MS = 360;
const OFFLINE_SNAPSHOT_KEY = 'voidmark_offline_snapshot_v1';
const OFFLINE_SNAPSHOT_PERSIST_MS = 2500;

const JOYSTICK_RADIUS = 52;
const PILOT_SEND_INTERVAL_MS = 120;
const KEYBOARD_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright']);
const SOCKET_ERROR_LOG_COOLDOWN_MS = 1800;
const WS_RETRY_BASE_MS = 1200;
const WS_RETRY_MAX_MS = 10000;
const RENDER_STIFFNESS = 12;
const RENDER_EXTRAPOLATION_MAX_SECONDS = 0.22;
const RENDER_HUD_INTERVAL_MS = 120;
const TICK_CHARACTER_RENDER_INTERVAL_MS = 220;
const TICK_CONTROL_UPDATE_INTERVAL_MS = 140;
const MINING_EFFECT_DURATION_MS = 620;
const SHOT_EFFECT_DURATION_MS = 220;
const IMPACT_EFFECT_DURATION_MS = 420;
const SELECT_INTERACTION_GRACE_MS = 850;

const RESOURCE_BASE_PRICES = {
  iron_ore: 7,
  copper_ore: 9,
  silica: 6,
  water_ice: 8,
  titanium_ore: 16,
  uranium_ore: 24,
  xenon_gas: 20,
  cobalt_ore: 18
};

const state = {
  token: localStorage.getItem('voidmark_token') || null,
  account: null,
  characters: [],
  selectedCharacterId: null,
  selectedCharacterState: null,
  authView: 'login',
  selectedNodeCode: null,
  selectedTargetCode: null,
  selectedSectorCode: null,
  selectedWeaponCode: null,
  sectorSelectFocused: false,
  weaponSelectFocused: false,
  lastSectorSelectInteractionAt: 0,
  lastWeaponSelectInteractionAt: 0,
  lastNodeTapAt: 0,
  lastTappedNodeCode: null,
  world: null,
  availableQuests: [],
  activeQuests: [],
  dailyMissions: [],
  dailyLoginReward: null,
  dailyNextResetAt: null,
  dailyResetTimerHandle: null,
  onboarding: null,
  achievements: null,
  factionReputation: null,
  leaderboard: null,
  marketListings: [],
  questFilter: 'ALL',
  chatMessages: [],
  ws: null,
  realtimeConnected: false,
  wsReconnectTimer: null,
  wsReconnectAttempt: 0,
  lastSocketErrorLogAt: 0,
  offlineFallbackInUse: false,
  lastSnapshotPersistAt: 0,
  keysDown: new Set(),
  pilot: {
    lastSentAt: 0,
    lastX: 0,
    lastY: 0
  },
  joystick: {
    active: false,
    pointerId: null,
    dx: 0,
    dy: 0
  },
  effects: [],
  toasts: [],
  death: {
    active: false,
    penalty: null,
    countdownTimer: null
  },
  keyboardOverlayVisible: false,
  activeTab: 'pilot',
  _tourActive: false,
  _tourStep: 0,
  render: {
    frameHandle: null,
    lastFrameAt: 0,
    lastHudRenderAt: 0,
    lastCharacterRenderAt: 0,
    lastControlRenderAt: 0,
    characterId: null,
    lastServerStamp: '',
    lastServerAt: 0,
    serverPosition: null,
    serverVelocity: null,
    visualPosition: null,
    visualVelocity: null,
    staticCanvas: null,
    staticCtx: null,
    staticDirty: true,
    dpr: 1
  },
  shipCatalog: null
};

const els = {
  showLoginBtn: document.getElementById('show-login-btn'),
  showRegisterBtn: document.getElementById('show-register-btn'),
  loginView: document.getElementById('login-view'),
  registerView: document.getElementById('register-view'),
  registerForm: document.getElementById('register-form'),
  loginForm: document.getElementById('login-form'),
  authStatus: document.getElementById('auth-status'),
  accountSummary: document.getElementById('account-summary'),
  userPill: document.getElementById('user-pill'),
  logoutBtn: document.getElementById('logout-btn'),
  charError: document.getElementById('char-error'),
  networkStatus: document.getElementById('network-status'),
  cacheStatus: document.getElementById('cache-status'),
  characterForm: document.getElementById('character-form'),
  characterSelect: document.getElementById('character-select'),
  shipState: document.getElementById('ship-state'),
  skillMiningBtn: document.getElementById('skill-mining-btn'),
  skillEngineBtn: document.getElementById('skill-engine-btn'),
  skillFuelBtn: document.getElementById('skill-fuel-btn'),
  upgradeBtn: document.getElementById('upgrade-btn'),
  moveSelect: document.getElementById('move-select'),
  sectorSelect: document.getElementById('sector-select'),
  moveBtn: document.getElementById('move-btn'),
  jumpBtn: document.getElementById('jump-btn'),
  dockBtn: document.getElementById('dock-btn'),
  mineBtn: document.getElementById('mine-btn'),
  mineResource: document.getElementById('mine-resource'),
  weaponSelect: document.getElementById('weapon-select'),
  fireBtn: document.getElementById('fire-btn'),
  sellBtn: document.getElementById('sell-btn'),
  sellResource: document.getElementById('sell-resource'),
  sellAmount: document.getElementById('sell-amount'),
  characterState: document.getElementById('character-state'),
  skillsVisual: document.getElementById('skills-visual'),
  shipShowroom: document.getElementById('ship-showroom'),
  inventoryList: document.getElementById('inventory-list'),
  inventorySummary: document.getElementById('inventory-summary'),
  selectedNode: document.getElementById('selected-node'),
  inspectionTable: document.getElementById('inspection-table'),
  combatStatus: document.getElementById('combat-status'),
  refreshQuestsBtn: document.getElementById('refresh-quests-btn'),
  availableQuests: document.getElementById('available-quests'),
  activeQuests: document.getElementById('active-quests'),
  dailyMissionsList: document.getElementById('daily-missions-list'),
  dailyResetTimer: document.getElementById('daily-reset-timer'),
  claimLoginBtn: document.getElementById('claim-login-btn'),
  loginStreakInfo: document.getElementById('login-streak-info'),
  eventLog: document.getElementById('event-log'),
  canvas: document.getElementById('world-canvas'),
  joystickBase: document.getElementById('joystick-base'),
  joystickThumb: document.getElementById('joystick-thumb'),
  joystickStatus: document.getElementById('joystick-status'),
  mobileWarpBtn: document.getElementById('mobile-warp-btn'),
  mobileDockBtn: document.getElementById('mobile-dock-btn'),
  mobileMineBtn: document.getElementById('mobile-mine-btn'),
  mobileFireBtn: document.getElementById('mobile-fire-btn'),
  mobileSellBtn: document.getElementById('mobile-sell-btn'),
  mobileJumpBtn: document.getElementById('mobile-jump-btn'),
  tabBtns: document.querySelectorAll('.tab-btn'),
  panelPanes: document.querySelectorAll('.panel-pane'),
  onboardingStatus: document.getElementById('onboarding-status'),
  achievementsPanel: document.getElementById('achievements-panel'),
  refreshAchievementsBtn: document.getElementById('refresh-achievements-btn'),
  leaderboardPanel: document.getElementById('leaderboard-panel'),
  leaderboardCategory: document.getElementById('leaderboard-category'),
  refreshLeaderboardBtn: document.getElementById('refresh-leaderboard-btn'),
  colonyTradeStatus: document.getElementById('colony-trade-status'),
  colonyPriceList: document.getElementById('colony-price-list'),
  stationSellSection: document.getElementById('station-sell-section'),
  claimPlanetBtn: document.getElementById('claim-planet-btn'),
  upgradeColonyBtn: document.getElementById('upgrade-colony-btn'),
  crewStatus: document.getElementById('crew-status'),
  crewAmount: document.getElementById('crew-amount'),
  recruitCrewBtn: document.getElementById('recruit-crew-btn'),
  dropCrewBtn: document.getElementById('drop-crew-btn'),
  marketScope: document.getElementById('market-scope'),
  refreshMarketBtn: document.getElementById('refresh-market-btn'),
  listResource: document.getElementById('list-resource'),
  listAmount: document.getElementById('list-amount'),
  listPrice: document.getElementById('list-price'),
  createListingBtn: document.getElementById('create-listing-btn'),
  buyListingId: document.getElementById('buy-listing-id'),
  buyAmount: document.getElementById('buy-amount'),
  buyListingBtn: document.getElementById('buy-listing-btn'),
  cancelListingBtn: document.getElementById('cancel-listing-btn'),
  marketListings: document.getElementById('market-listings'),
  marketSummaryListings: document.getElementById('market-your-listings'),
  marketDockStatus: document.getElementById('market-dock-status'),
  marketQuickSell: document.getElementById('market-quick-sell'),
  marketCargoList: document.getElementById('market-cargo-list'),
  marketCreateForm: document.getElementById('market-create-form'),
  marketCreateTitle: document.getElementById('market-create-title'),
  marketCreateCancel: document.getElementById('market-create-cancel'),
  questFilters: document.getElementById('quest-filters'),
  chatChannel: document.getElementById('chat-channel'),
  refreshChatBtn: document.getElementById('refresh-chat-btn'),
  chatMessageInput: document.getElementById('chat-message-input'),
  chatSendBtn: document.getElementById('chat-send-btn'),
  chatLog: document.getElementById('chat-log'),
  activeEventsList: document.getElementById('active-events-list'),
  activeEventsPanel: document.getElementById('active-events-panel'),
  minimapCanvas: document.getElementById('minimap-canvas'),
  toastContainer: document.getElementById('toast-container'),
  keyboardOverlay: document.getElementById('keyboard-overlay'),
  deathOverlay: document.getElementById('death-overlay'),
  deathPenalties: document.getElementById('death-penalties'),
  deathCountdown: document.getElementById('death-countdown'),
  factionReputationPanel: document.getElementById('faction-reputation-panel'),
  factionBonusIndicator: document.getElementById('faction-bonus-indicator'),
  // HUD sidebar
  hudCoin: document.getElementById('hud-coin'),
  hudLevel: document.getElementById('hud-level'),
  hudHpFill: document.getElementById('hud-hp-fill'),
  hudHpText: document.getElementById('hud-hp-text'),
  hudShFill: document.getElementById('hud-sh-fill'),
  hudShText: document.getElementById('hud-sh-text'),
  hudFuFill: document.getElementById('hud-fu-fill'),
  hudFuText: document.getElementById('hud-fu-text'),
  hudCgFill: document.getElementById('hud-cg-fill'),
  hudCgText: document.getElementById('hud-cg-text'),
  hudSector: document.getElementById('hud-sector'),
  hudDanger: document.getElementById('hud-danger'),
  hudEventsIndicator: document.getElementById('hud-events-indicator'),
  hudDemandList: document.getElementById('hud-demand-list'),
  // UX: HUD status, quick-access, panel controls, action bar
  hudStatusText: document.getElementById('hud-status-text'),
  quickAccessBar: document.getElementById('quick-access-bar'),
  qaInventoryBtn: document.getElementById('qa-inventory-btn'),
  qaQuestBtn: document.getElementById('qa-quest-btn'),
  qaNavBtn: document.getElementById('qa-nav-btn'),
  qaHelpBtn: document.getElementById('qa-help-btn'),
  qaCargoBadge: document.getElementById('qa-cargo-badge'),
  qaQuestBadge: document.getElementById('qa-quest-badge'),
  panelCloseBtn: document.getElementById('panel-close-btn'),
  actionBar: document.getElementById('action-bar'),
  actionHintAuto: document.getElementById('action-hint-auto'),
  actionHintDock: document.getElementById('action-hint-dock'),
  actionHintMine: document.getElementById('action-hint-mine'),
  actionHintFire: document.getElementById('action-hint-fire'),
  actionHintSell: document.getElementById('action-hint-sell'),
  actionHintJump: document.getElementById('action-hint-jump'),
  // Tour modal
  tourModal: document.getElementById('tour-modal'),
  tourModalStep: document.getElementById('tour-modal-step'),
  tourModalTitle: document.getElementById('tour-modal-title'),
  tourModalBody: document.getElementById('tour-modal-body'),
  tourModalForm: document.getElementById('tour-modal-form'),
  tourCharName: document.getElementById('tour-char-name'),
  tourCharFaction: document.getElementById('tour-char-faction'),
  tourCreateBtn: document.getElementById('tour-create-btn'),
  tourCreateError: document.getElementById('tour-create-error'),
  tourModalProgress: document.getElementById('tour-modal-progress'),
  tourSkipBtn: document.getElementById('tour-skip-btn'),
  tourOkBtn: document.getElementById('tour-ok-btn')
};

const ctx = els.canvas.getContext('2d');
const minimapCtx = els.minimapCanvas ? els.minimapCanvas.getContext('2d') : null;
const MINIMAP_SIZE = 150;

function nowStamp() {
  return new Date().toLocaleTimeString();
}

function log(message, isError = false) {
  const line = `[${nowStamp()}] ${message}`;
  els.eventLog.textContent = `${line}\n${els.eventLog.textContent}`.slice(0, 9000);
  if (isError) {
    console.error(message);
  }
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function withinInteractionGrace(lastAt) {
  return Date.now() - Number(lastAt || 0) < SELECT_INTERACTION_GRACE_MS;
}

function getRenderNow() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function clearShipRenderState() {
  state.render.characterId = null;
  state.render.lastServerStamp = '';
  state.render.lastServerAt = 0;
  state.render.serverPosition = null;
  state.render.serverVelocity = null;
  state.render.visualPosition = null;
  state.render.visualVelocity = null;
  state.render.lastFrameAt = 0;
}

function pruneEffects(now = getRenderNow()) {
  state.effects = state.effects.filter((effect) => now - effect.startedAt < effect.durationMs);
}

function addEffect(effect) {
  state.effects.push({
    ...effect,
    startedAt: effect.startedAt || getRenderNow()
  });
  state.effects = state.effects.slice(-80);
}

function titleCaseResource(code) {
  return String(code || '')
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

function hexToRgbString(hex, fallback = '89,217,255') {
  const cleaned = String(hex || '').trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return fallback;
  }
  const value = Number.parseInt(cleaned, 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `${r},${g},${b}`;
}

function updateShipRenderState(nowMs = getRenderNow()) {
  const character = state.selectedCharacterState;
  const position = character?.position;
  if (!position) {
    clearShipRenderState();
    return;
  }

  const characterId = character.characterId || state.selectedCharacterId || null;
  const velocity = character.velocity || { x: 0, y: 0 };
  const stamp = [
    characterId || 0,
    Number(position.x || 0).toFixed(3),
    Number(position.y || 0).toFixed(3),
    Number(velocity.x || 0).toFixed(3),
    Number(velocity.y || 0).toFixed(3)
  ].join('|');

  if (stamp === state.render.lastServerStamp) {
    return;
  }

  const nextServerPosition = {
    x: Number(position.x) || 0,
    y: Number(position.y) || 0
  };
  const nextServerVelocity = {
    x: Number(velocity.x) || 0,
    y: Number(velocity.y) || 0
  };

  const changedCharacter = state.render.characterId !== characterId;
  const visual = state.render.visualPosition;
  const drift = visual ? Math.hypot(visual.x - nextServerPosition.x, visual.y - nextServerPosition.y) : 0;
  const shouldSnap = changedCharacter || !visual || drift > 14;

  state.render.characterId = characterId;
  state.render.lastServerStamp = stamp;
  state.render.lastServerAt = nowMs;
  state.render.serverPosition = nextServerPosition;
  state.render.serverVelocity = nextServerVelocity;

  if (shouldSnap) {
    state.render.visualPosition = {
      x: nextServerPosition.x,
      y: nextServerPosition.y
    };
    state.render.visualVelocity = {
      x: nextServerVelocity.x,
      y: nextServerVelocity.y
    };
    state.render.lastFrameAt = nowMs;
  }
}

function setToken(token) {
  if (state.token !== token) {
    localStorage.removeItem('vm-last');
    localStorage.removeItem('vm-guest');
  }
  state.token = token;
  if (token) {
    localStorage.setItem('voidmark_token', token);
  } else {
    localStorage.removeItem('voidmark_token');
  }
}

function setNetworkStatus() {
  const online = navigator.onLine;
  els.networkStatus.textContent = online ? 'Online' : 'Offline';
  els.networkStatus.classList.toggle('online', online);
  els.networkStatus.classList.toggle('offline', !online);
}

function setCacheStatus(message) {
  els.cacheStatus.textContent = message;
}

function setAuthView(view) {
  const next = view === 'register' ? 'register' : 'login';
  state.authView = next;

  const showLogin = next === 'login';
  els.loginView.classList.toggle('hidden', !showLogin);
  els.registerView.classList.toggle('hidden', showLogin);
  els.showLoginBtn.classList.toggle('active', showLogin);
  els.showRegisterBtn.classList.toggle('active', !showLogin);
  els.authStatus.textContent = '';
  els.authStatus.classList.remove('error');
}

function showPage(page) {
  document.getElementById('auth-page').classList.toggle('hidden', page !== 'auth');
  document.getElementById('game-page').classList.toggle('hidden', page !== 'game');
}

function showTab(tabId, opts) {
  const panelPanesContainer = document.querySelector('.panel-panes');
  const silent = opts && opts.silent;
  // If clicking the already-active tab, collapse the drawer
  if (!silent && state.activeTab === tabId && panelPanesContainer.classList.contains('expanded')) {
    panelPanesContainer.classList.remove('expanded');
    els.tabBtns.forEach((b) => b.classList.remove('active'));
    return;
  }
  state.activeTab = tabId;
  els.tabBtns.forEach((b) => b.classList.toggle('active', b.dataset.tab === tabId));
  els.panelPanes.forEach((p) => p.classList.toggle('hidden', p.id !== `tab-${tabId}`));
  if (!silent) {
    panelPanesContainer.classList.add('expanded');
  }
}

function closeRealtimeSocket() {
  if (state.ws && (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)) {
    state.ws.close();
  }
  state.ws = null;
}

function clearWsReconnectTimer() {
  if (state.wsReconnectTimer) {
    clearTimeout(state.wsReconnectTimer);
    state.wsReconnectTimer = null;
  }
}

function updateRealtimeConnected(connected) {
  state.realtimeConnected = Boolean(connected);
  updateControlStates();
}

function handleSessionExpired(reason) {
  clearWsReconnectTimer();
  closeRealtimeSocket();
  updateRealtimeConnected(false);
  state.wsReconnectAttempt = 0;
  state.account = null;
  state.characters = [];
  state.selectedCharacterId = null;
  state.selectedCharacterState = null;
  state.world = null;
  state.onboarding = null;
  state.marketListings = [];
  state.chatMessages = [];
  state.selectedTargetCode = null;
  state.selectedSectorCode = null;
  state.selectedWeaponCode = null;
  state.sectorSelectFocused = false;
  state.weaponSelectFocused = false;
  state.lastSectorSelectInteractionAt = 0;
  state.lastWeaponSelectInteractionAt = 0;
  state.effects = [];
  state.keysDown.clear();
  resetJoystick();
  markStaticWorldDirty();
  setToken(null);
  renderAccount();
  renderCharacterSelect();
  renderCharacterState();
  renderSectorOptions();
  renderSelectedNode();
  renderOnboarding();
  renderMarketListings();
  renderChatLog();
  setAuthView('login');
  showPage('auth');
  setCacheStatus('Session expired. Please log in again.');
  log(reason || 'Session expired. Please log in again.', true);
}

function scheduleWsReconnect() {
  if (!state.token || !state.selectedCharacterId) {
    return;
  }

  if (state.wsReconnectTimer) {
    return;
  }

  const delay = Math.min(WS_RETRY_MAX_MS, WS_RETRY_BASE_MS * 2 ** state.wsReconnectAttempt);
  state.wsReconnectAttempt += 1;
  state.wsReconnectTimer = setTimeout(() => {
    state.wsReconnectTimer = null;
    connectWs();
  }, delay);
}

function configureCanvasForDpr() {
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  els.canvas.width = Math.floor(WORLD_VIEW.width * dpr);
  els.canvas.height = Math.floor(WORLD_VIEW.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = true;
  state.render.dpr = dpr;

  if (!state.render.staticCanvas) {
    state.render.staticCanvas = document.createElement('canvas');
    state.render.staticCtx = state.render.staticCanvas.getContext('2d');
  }

  state.render.staticCanvas.width = els.canvas.width;
  state.render.staticCanvas.height = els.canvas.height;
  state.render.staticDirty = true;
}

function readOfflineSnapshot() {
  try {
    const raw = localStorage.getItem(OFFLINE_SNAPSHOT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_error) {
    return null;
  }
}

function persistOfflineSnapshot({ force = false } = {}) {
  const now = Date.now();
  if (!force && now - state.lastSnapshotPersistAt < OFFLINE_SNAPSHOT_PERSIST_MS) {
    return;
  }

  const snapshot = {
    savedAt: now,
    account: state.account,
    characters: state.characters,
    selectedCharacterId: state.selectedCharacterId,
    selectedCharacterState: state.selectedCharacterState,
    world: state.world,
    availableQuests: state.availableQuests,
    activeQuests: state.activeQuests
  };

  try {
    localStorage.setItem(OFFLINE_SNAPSHOT_KEY, JSON.stringify(snapshot));
    state.lastSnapshotPersistAt = now;
  } catch (_error) {
    // Ignore localStorage quota errors.
  }
}

function hydrateFromOfflineSnapshot() {
  const snapshot = readOfflineSnapshot();
  if (!snapshot) {
    return false;
  }

  state.account = snapshot.account || state.account;
  state.characters = snapshot.characters || state.characters;
  state.selectedCharacterId = snapshot.selectedCharacterId || state.selectedCharacterId;
  state.selectedCharacterState = snapshot.selectedCharacterState || state.selectedCharacterState;
  state.world = snapshot.world || state.world;
  state.availableQuests = snapshot.availableQuests || state.availableQuests;
  state.activeQuests = snapshot.activeQuests || state.activeQuests;
  markStaticWorldDirty();

  renderAccount();
  renderCharacterSelect();
  renderMoveOptions();
  renderSectorOptions();
  renderCharacterState();
  renderSelectedNode();
  renderWorld();
  renderQuests();
  updateControlStates();

  const saved = snapshot.savedAt ? new Date(snapshot.savedAt).toLocaleString() : 'unknown time';
  setCacheStatus(`Using offline snapshot from ${saved}`);
  return true;
}

function getOfflineApiFallback(path, method) {
  if (String(method || 'GET').toUpperCase() !== 'GET') {
    return null;
  }

  const snapshot = readOfflineSnapshot();
  if (!snapshot) {
    return null;
  }

  if (path.startsWith('/api/me')) {
    if (!snapshot.account) {
      return null;
    }
    return {
      account: snapshot.account,
      characters: snapshot.characters || []
    };
  }

  if (path.startsWith('/api/world')) {
    return snapshot.world || null;
  }

  if (path.startsWith('/api/quests/available')) {
    const params = new URLSearchParams(path.split('?')[1] || '');
    const characterId = Number(params.get('characterId') || snapshot.selectedCharacterId || 0);
    return {
      characterId,
      available: snapshot.availableQuests || [],
      implementedTypes: ['MINING', 'DELIVERY']
    };
  }

  if (path.startsWith('/api/quests/active')) {
    const params = new URLSearchParams(path.split('?')[1] || '');
    const characterId = Number(params.get('characterId') || snapshot.selectedCharacterId || 0);
    return {
      characterId,
      active: snapshot.activeQuests || []
    };
  }

  return null;
}

async function api(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }

  let response;
  try {
    response = await fetch(path, {
      method: options.method || 'GET',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined
    });
  } catch (fetchError) {
    const fallback = getOfflineApiFallback(path, options.method || 'GET');
    if (fallback) {
      if (!state.offlineFallbackInUse) {
        log('Network unavailable. Falling back to local offline snapshot.');
      }
      state.offlineFallbackInUse = true;
      setCacheStatus('Offline mode: local snapshot active');
      return fallback;
    }

    throw fetchError;
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data.error || `Request failed: ${response.status}`;
    const isAuthRoute = path.startsWith('/api/login') || path.startsWith('/api/register');
    if (response.status === 401 && !isAuthRoute && state.token) {
      handleSessionExpired('Session expired. Please log in again.');
    }
    throw new Error(message);
  }

  if (state.offlineFallbackInUse) {
    state.offlineFallbackInUse = false;
    setCacheStatus('Online sync restored');
    log('Connection restored. Live sync resumed.');
  }

  return data;
}

async function registerServiceWorker() {
  // Service worker disabled — it caused stale-cache issues that broke page updates.
  // The inline unregister script in index.html cleans up any previously registered SW.
  setCacheStatus('');
  if (false) {
    // eslint-disable-next-line no-unreachable
    log(`Service worker registration failed: placeholder`, true);
  }
}

function updateControlStates() {
  state.render.lastControlRenderAt = Date.now();
  const authed = Boolean(state.token);
  const hasCharacter = Boolean(state.selectedCharacterId);
  const respawning = state.death.active;
  const canRealtime = hasCharacter && state.realtimeConnected && !respawning;
  const shipPoints = state.selectedCharacterState?.shipProgress?.skillPoints || 0;
  const canUpgradeShipSkills = authed && hasCharacter && shipPoints > 0 && !respawning;
  const canJumpSector = canRealtime && (state.world?.jumpOptions?.length || 0) > 0;
  const canFire = canRealtime && (state.world?.hostiles?.length || 0) > 0;

  els.characterForm.querySelector('button').disabled = !authed;
  els.characterSelect.disabled = !authed;
  els.upgradeBtn.disabled = !authed;
  els.sectorSelect.disabled = !canJumpSector;
  els.moveBtn.disabled = !canRealtime;
  els.jumpBtn.disabled = !canJumpSector;
  els.dockBtn.disabled = !canRealtime;
  els.mineBtn.disabled = !canRealtime;
  els.weaponSelect.disabled = !canRealtime;
  els.fireBtn.disabled = !canFire;
  els.sellBtn.disabled = !canRealtime;
  els.refreshQuestsBtn.disabled = !hasCharacter;
  els.mobileWarpBtn.disabled = !canRealtime;
  els.mobileDockBtn.disabled = !canRealtime;
  els.mobileMineBtn.disabled = !canRealtime;
  els.mobileFireBtn.disabled = !canFire;
  els.mobileSellBtn.disabled = !canRealtime;
  els.mobileJumpBtn.disabled = !canJumpSector;
  els.skillMiningBtn.disabled = !canUpgradeShipSkills;
  els.skillEngineBtn.disabled = !canUpgradeShipSkills;
  els.skillFuelBtn.disabled = !canUpgradeShipSkills;
  // Planet/crew buttons are managed contextually by renderPlanetOwnershipInfo() and renderCrewStatus()
  if (!canRealtime) {
    els.claimPlanetBtn.disabled = true;
    els.upgradeColonyBtn.disabled = true;
    els.recruitCrewBtn.disabled = true;
    els.dropCrewBtn.disabled = true;
  }
  els.refreshMarketBtn.disabled = !hasCharacter;
  els.createListingBtn.disabled = !hasCharacter;
  els.buyListingBtn.disabled = !hasCharacter;
  els.cancelListingBtn.disabled = !hasCharacter;
  els.refreshChatBtn.disabled = !hasCharacter;
  els.chatSendBtn.disabled = !canRealtime;
  els.refreshAchievementsBtn.disabled = !hasCharacter;
  els.refreshLeaderboardBtn.disabled = !hasCharacter;
  els.joystickBase.classList.toggle('disabled', !canRealtime);
}

function showDeathOverlay(penalty) {
  state.death.active = true;
  state.death.penalty = penalty;

  if (els.deathOverlay) {
    els.deathOverlay.classList.remove('hidden');
  }

  if (els.deathPenalties && penalty) {
    const lines = [];
    if (penalty.coinLost > 0) {
      lines.push(`<span class="penalty-line loss">Coin lost: -${penalty.coinLost} cr (${penalty.coinAfter} remaining)</span>`);
    }
    const cargoEntries = Object.entries(penalty.cargoLost || {}).filter(([, v]) => v > 0);
    if (cargoEntries.length > 0) {
      const cargoText = cargoEntries.map(([code, amt]) => `${code} x${amt}`).join(', ');
      lines.push(`<span class="penalty-line loss">Cargo destroyed: ${cargoText}</span>`);
    } else {
      lines.push('<span class="penalty-line">Cargo: empty (no loss)</span>');
    }
    if (penalty.crewLost > 0) {
      lines.push(`<span class="penalty-line loss">Crew lost: ${penalty.crewLost}</span>`);
    }
    lines.push(`<span class="penalty-line">Ship hull restored to 25%</span>`);
    lines.push(`<span class="penalty-line">Total deaths: ${penalty.deaths || '?'}</span>`);
    els.deathPenalties.innerHTML = lines.join('');
  }

  // Start countdown
  let remaining = 10;
  if (els.deathCountdown) {
    els.deathCountdown.textContent = remaining;
  }

  if (state.death.countdownTimer) {
    clearInterval(state.death.countdownTimer);
  }

  state.death.countdownTimer = setInterval(() => {
    remaining -= 1;
    if (els.deathCountdown) {
      els.deathCountdown.textContent = Math.max(0, remaining);
    }
    if (remaining <= 0) {
      hideDeathOverlay();
    }
  }, 1000);

  updateControlStates();
}

function hideDeathOverlay() {
  if (state.death.countdownTimer) {
    clearInterval(state.death.countdownTimer);
    state.death.countdownTimer = null;
  }

  state.death.active = false;
  state.death.penalty = null;

  if (els.deathOverlay) {
    els.deathOverlay.classList.add('hidden');
  }

  updateControlStates();
}

function renderAccount() {
  if (!state.account) {
    els.accountSummary.textContent = 'No account loaded';
    els.userPill.textContent = '';
    return;
  }

  const tier = state.account.membership?.tier || 'FREE';
  const slots = state.account.entitlements?.characterSlots || 1;
  const used = state.characters?.length || 0;
  els.userPill.textContent = `${state.account.username} · ${tier}`;

  const expiresAt = state.account.membership?.expiresAt
    ? new Date(state.account.membership.expiresAt).toLocaleString()
    : null;

  els.accountSummary.textContent = [
    `Tier: ${tier} | Characters: ${used}/${slots} | Quest limit: ${state.account.entitlements.activeQuestLimit}`,
    expiresAt ? `Membership expires: ${expiresAt}` : null
  ]
    .filter(Boolean)
    .join('\n');

  // Show why create is blocked if at limit
  if (used >= slots) {
    els.charError.textContent = `Character slot full (${used}/${slots}). Log out to register a new account.`;
    els.charError.classList.remove('hidden');
  } else {
    els.charError.classList.add('hidden');
  }
}

function findNodeByCode(code) {
  if (!code || !state.world?.nodes) {
    return null;
  }

  return state.world.nodes.find((node) => node.code === code) || null;
}

function getAuthoritativeShipPosition() {
  return state.selectedCharacterState?.position || null;
}

function getShipPosition(frameNow = getRenderNow()) {
  const position = getAuthoritativeShipPosition();
  if (!position) {
    clearShipRenderState();
    return null;
  }

  updateShipRenderState(frameNow);

  if (!state.render.visualPosition || !state.render.serverPosition) {
    return {
      x: Number(position.x) || 0,
      y: Number(position.y) || 0
    };
  }

  const frameDeltaSeconds = state.render.lastFrameAt
    ? clamp((frameNow - state.render.lastFrameAt) / 1000, 0, 0.08)
    : 0.016;
  state.render.lastFrameAt = frameNow;

  const extrapolationSeconds = clamp(
    (frameNow - state.render.lastServerAt) / 1000,
    0,
    RENDER_EXTRAPOLATION_MAX_SECONDS
  );

  const targetX = state.render.serverPosition.x + state.render.serverVelocity.x * extrapolationSeconds;
  const targetY = state.render.serverPosition.y + state.render.serverVelocity.y * extrapolationSeconds;
  const smoothing = 1 - Math.exp(-RENDER_STIFFNESS * frameDeltaSeconds);

  state.render.visualPosition.x += (targetX - state.render.visualPosition.x) * smoothing;
  state.render.visualPosition.y += (targetY - state.render.visualPosition.y) * smoothing;
  state.render.visualPosition.x = clamp(state.render.visualPosition.x, 0, 100);
  state.render.visualPosition.y = clamp(state.render.visualPosition.y, 0, 100);

  if (!state.render.visualVelocity) {
    state.render.visualVelocity = {
      x: state.render.serverVelocity.x,
      y: state.render.serverVelocity.y
    };
  } else {
    state.render.visualVelocity.x += (state.render.serverVelocity.x - state.render.visualVelocity.x) * smoothing;
    state.render.visualVelocity.y += (state.render.serverVelocity.y - state.render.visualVelocity.y) * smoothing;
  }

  return state.render.visualPosition;
}

function getShipVelocity() {
  if (state.render.visualVelocity) {
    const x = Number(state.render.visualVelocity.x) || 0;
    const y = Number(state.render.visualVelocity.y) || 0;
    return {
      x,
      y,
      speed: Math.hypot(x, y)
    };
  }
  return state.selectedCharacterState?.velocity || { x: 0, y: 0, speed: 0 };
}

function renderCharacterSelect() {
  els.characterSelect.innerHTML = '';

  if (!state.characters.length) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'No characters yet';
    els.characterSelect.appendChild(option);
    state.selectedCharacterId = null;
    state.selectedCharacterState = null;
    updateControlStates();
    return;
  }

  for (const character of state.characters) {
    const option = document.createElement('option');
    option.value = String(character.characterId);
    option.textContent = `${character.name} (${character.faction})`;
    els.characterSelect.appendChild(option);
  }

  if (!state.selectedCharacterId || !state.characters.find((c) => c.characterId === state.selectedCharacterId)) {
    state.selectedCharacterId = state.characters[0].characterId;
  }

  els.characterSelect.value = String(state.selectedCharacterId);
  updateControlStates();
}

function setSelectedNode(code, { silent = false, rerender = true } = {}) {
  const node = findNodeByCode(code);
  if (!node) {
    return;
  }

  state.selectedNodeCode = node.code;
  if (els.moveSelect.value !== node.code) {
    els.moveSelect.value = node.code;
  }

  renderSelectedNode();
  if (rerender) {
    renderWorld();
  }

  if (!silent) {
    log(`Selected destination: ${node.name}.`);
  }
}

function ensureSelectedNode() {
  const locationNode = state.selectedCharacterState?.locationNode;
  const fallback = state.world?.nodes?.[0]?.code || null;
  const candidates = [state.selectedNodeCode, locationNode, fallback].filter(Boolean);
  for (const candidate of candidates) {
    if (findNodeByCode(candidate)) {
      setSelectedNode(candidate, { silent: true, rerender: false });
      return;
    }
  }
  state.selectedNodeCode = null;
  renderSelectedNode();
}

function renderMoveOptions() {
  els.moveSelect.innerHTML = '';

  if (!state.world?.nodes) {
    renderSelectedNode();
    return;
  }

  for (const node of state.world.nodes) {
    const option = document.createElement('option');
    option.value = node.code;
    option.textContent = `${node.name} (${node.type})`;
    els.moveSelect.appendChild(option);
  }

  ensureSelectedNode();
}

function renderSectorOptions() {
  const jumpOptions = state.world?.jumpOptions || [];
  if (!jumpOptions.length) {
    els.sectorSelect.innerHTML = '';
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'Dock at relay to jump';
    els.sectorSelect.appendChild(option);
    state.selectedSectorCode = null;
    return;
  }

  const sectors = state.world?.sectors || [];
  const sectorByCode = new Map(sectors.map((sector) => [sector.code, sector]));
  const uniqueTargets = [];
  const seen = new Set();
  for (const option of jumpOptions) {
    const code = String(option.toSectorCode || '').trim().toUpperCase();
    if (!code || seen.has(code)) {
      continue;
    }
    seen.add(code);
    uniqueTargets.push({
      code,
      danger: Number(sectorByCode.get(code)?.dangerLevel || 1),
      name: option.toSectorName || sectorByCode.get(code)?.name || code,
      toNodeCode: option.toNodeCode || '',
      fuelCost: Math.max(0, Number(option.fuelCost || 0))
    });
  }

  if (!uniqueTargets.length) {
    els.sectorSelect.innerHTML = '';
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'No jump route available';
    els.sectorSelect.appendChild(option);
    state.selectedSectorCode = null;
    return;
  }

  const interacting = state.sectorSelectFocused || withinInteractionGrace(state.lastSectorSelectInteractionAt);
  const nextSectorsSignature = uniqueTargets.map((target) => target.code).join('|');
  const prevSectorsSignature = Array.from(els.sectorSelect.options)
    .map((option) => option.value)
    .join('|');
  const needsRebuild = nextSectorsSignature !== prevSectorsSignature;

  if (interacting && needsRebuild) {
    return;
  }

  if (needsRebuild) {
    els.sectorSelect.innerHTML = '';
    for (const target of uniqueTargets) {
      const option = document.createElement('option');
      option.value = target.code;
      els.sectorSelect.appendChild(option);
    }
  }

  for (const target of uniqueTargets) {
    let option = Array.from(els.sectorSelect.options).find((item) => item.value === target.code) || null;
    if (!option) {
      option = document.createElement('option');
      option.value = target.code;
      els.sectorSelect.appendChild(option);
    }
    option.textContent = `${target.name} [Danger ${target.danger}] | Fuel ${target.fuelCost}`;
    option.dataset.targetNode = target.toNodeCode;
  }

  const preferred = state.selectedSectorCode || els.sectorSelect.value;
  const selected = uniqueTargets.some((target) => target.code === preferred) ? preferred : uniqueTargets[0].code;
  if (!interacting && els.sectorSelect.value !== selected) {
    els.sectorSelect.value = selected;
  }
  state.selectedSectorCode = els.sectorSelect.value || selected || null;
}

function renderWeaponOptions() {
  const weapons = state.selectedCharacterState?.combat?.weapons || [];
  if (!weapons.length) {
    els.weaponSelect.innerHTML = '';
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'No weapons';
    els.weaponSelect.appendChild(option);
    state.selectedWeaponCode = null;
    return;
  }

  const interacting = state.weaponSelectFocused || withinInteractionGrace(state.lastWeaponSelectInteractionAt);
  const nextCodes = weapons.map((weapon) => weapon.code);
  const prevCodes = Array.from(els.weaponSelect.options).map((option) => option.value);
  const needsRebuild = nextCodes.join('|') !== prevCodes.join('|');
  if (interacting && needsRebuild) {
    return;
  }
  if (needsRebuild) {
    els.weaponSelect.innerHTML = '';
    for (const weapon of weapons) {
      const option = document.createElement('option');
      option.value = weapon.code;
      els.weaponSelect.appendChild(option);
    }
  }

  if (!interacting) {
    for (const weapon of weapons) {
      const option = Array.from(els.weaponSelect.options).find((item) => item.value === weapon.code);
      if (!option) {
        continue;
      }
      const readyText = weapon.readyInMs > 0 ? `CD ${Math.ceil(weapon.readyInMs / 100) / 10}s` : 'Ready';
      option.textContent = `${weapon.name} (${weapon.damage} dmg, ${weapon.range}r, ${readyText})`;
    }
  }

  const preferred = state.selectedWeaponCode || els.weaponSelect.value || state.selectedCharacterState?.combat?.selectedWeaponCode;
  const selectedWeapon = weapons.some((weapon) => weapon.code === preferred) ? preferred : weapons[0].code;
  if (!interacting && els.weaponSelect.value !== selectedWeapon) {
    els.weaponSelect.value = selectedWeapon;
  }
  state.selectedWeaponCode = els.weaponSelect.value || selectedWeapon;
}

function applyWorldSnapshot(world, { forceSelectors = false } = {}) {
  if (!world) {
    return;
  }

  const prevSector = state.world?.sectorCode || null;
  const prevNodeCount = state.world?.nodes?.length || 0;
  const prevJumpSignature = (state.world?.jumpOptions || [])
    .map((item) => `${item.toSectorCode}:${item.toNodeCode}:${item.fuelCost}`)
    .join('|');
  const prevSectorListSignature = (state.world?.sectors || []).map((item) => `${item.code}:${item.dangerLevel}`).join('|');
  state.world = world;

  const sectorChanged = prevSector !== world.sectorCode;
  const nodeCountChanged = prevNodeCount !== (world.nodes?.length || 0);
  const jumpChanged =
    prevJumpSignature !==
    (world.jumpOptions || []).map((item) => `${item.toSectorCode}:${item.toNodeCode}:${item.fuelCost}`).join('|');
  const sectorListChanged =
    prevSectorListSignature !== (world.sectors || []).map((item) => `${item.code}:${item.dangerLevel}`).join('|');
  if (forceSelectors || sectorChanged || nodeCountChanged || sectorListChanged) {
    markStaticWorldDirty();
  }
  if (forceSelectors || sectorChanged || nodeCountChanged) {
    renderMoveOptions();
  }
  if (forceSelectors || sectorChanged || jumpChanged || sectorListChanged) {
    renderSectorOptions();
  }
  if (sectorChanged) {
    ensureSelectedNode();
  }

  const targetAlive =
    (state.world?.hostiles || []).some((item) => item.code === state.selectedTargetCode) ||
    (state.world?.players || []).some((item) => item.code === state.selectedTargetCode);
  if (!targetAlive) {
    state.selectedTargetCode = null;
  }
}

function applyWorldDelta(worldDelta) {
  if (!worldDelta || !state.world) {
    return;
  }

  const prevSectorCode = state.world.sectorCode || null;
  const prevJumpSignature = (state.world.jumpOptions || [])
    .map((item) => `${item.toSectorCode}:${item.toNodeCode}:${item.fuelCost}`)
    .join('|');

  if (worldDelta.sectorCode) {
    state.world.sectorCode = worldDelta.sectorCode;
  }
  if (worldDelta.sectorName) {
    state.world.sectorName = worldDelta.sectorName;
  }
  if (Number.isFinite(worldDelta.dangerLevel)) {
    state.world.dangerLevel = worldDelta.dangerLevel;
  }
  if (Array.isArray(worldDelta.hostiles)) {
    state.world.hostiles = worldDelta.hostiles;
  }
  if (Array.isArray(worldDelta.jumpOptions)) {
    state.world.jumpOptions = worldDelta.jumpOptions;
  }
  if (Array.isArray(worldDelta.activeEvents)) {
    state.world.activeEvents = worldDelta.activeEvents;
  }

  if (prevSectorCode !== state.world.sectorCode) {
    markStaticWorldDirty();
  }

  const nextJumpSignature = (state.world.jumpOptions || [])
    .map((item) => `${item.toSectorCode}:${item.toNodeCode}:${item.fuelCost}`)
    .join('|');
  if (prevJumpSignature !== nextJumpSignature) {
    renderSectorOptions();
  }

  const targetAlive = (state.world.hostiles || []).some((item) => item.code === state.selectedTargetCode);
  if (!targetAlive) {
    state.selectedTargetCode = null;
  }
}

function nodeColor(type) {
  const map = {
    station: '#ffb23f',
    planet: '#5ec4ff',
    moon: '#9be7cf',
    asteroid: '#df9bff',
    relay: '#f7ff86'
  };
  return map[type] || '#ffffff';
}

function worldToCanvas(x, y) {
  return {
    x: (x / 100) * WORLD_VIEW.width,
    y: (y / 100) * WORLD_VIEW.height
  };
}

function drawShip(frameNow = getRenderNow()) {
  const position = getShipPosition(frameNow);
  if (!position) {
    return;
  }

  const point = worldToCanvas(position.x, position.y);
  const velocity = getShipVelocity();
  const thrust = state.selectedCharacterState?.navigation || { thrustX: 0, thrustY: 0 };

  let headingX = velocity.x;
  let headingY = velocity.y;

  if (Math.hypot(headingX, headingY) < 0.05) {
    headingX = thrust.thrustX || 0;
    headingY = thrust.thrustY || -1;
  }

  const headingMagnitude = Math.hypot(headingX, headingY) || 1;
  const ux = headingX / headingMagnitude;
  const uy = headingY / headingMagnitude;

  const perpX = -uy;
  const perpY = ux;

  const nose = {
    x: point.x + ux * 12,
    y: point.y + uy * 12
  };
  const left = {
    x: point.x - ux * 8 + perpX * 6,
    y: point.y - uy * 8 + perpY * 6
  };
  const right = {
    x: point.x - ux * 8 - perpX * 6,
    y: point.y - uy * 8 - perpY * 6
  };

  ctx.beginPath();
  ctx.moveTo(nose.x, nose.y);
  ctx.lineTo(left.x, left.y);
  ctx.lineTo(right.x, right.y);
  ctx.closePath();
  ctx.fillStyle = '#c3fff0';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(point.x, point.y, 9.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(81, 215, 167, 0.65)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawAutopilotRoute(frameNow = getRenderNow()) {
  const nav = state.selectedCharacterState?.navigation;
  const position = getShipPosition(frameNow);
  if (!nav?.autopilotNodeCode || !position) {
    return;
  }

  const target = findNodeByCode(nav.autopilotNodeCode);
  if (!target) {
    return;
  }

  const p1 = worldToCanvas(position.x, position.y);
  const p2 = worldToCanvas(target.x, target.y);

  ctx.save();
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.strokeStyle = 'rgba(81, 215, 167, 0.75)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
}

function drawHostiles() {
  const hostiles = state.world?.hostiles || [];
  if (!hostiles.length) {
    return;
  }

  const compactMode = hostiles.length >= 28;
  for (const hostile of hostiles) {
    const point = worldToCanvas(hostile.x, hostile.y);
    const isTarget = state.selectedTargetCode === hostile.code;
    const showDetails = !compactMode || isTarget;

    ctx.beginPath();
    ctx.arc(point.x, point.y, isTarget ? 9 : 7.2, 0, Math.PI * 2);
    ctx.fillStyle = isTarget ? '#ff7d7d' : '#ff5f6d';
    ctx.fill();

    if (!showDetails) {
      continue;
    }

    ctx.beginPath();
    ctx.arc(point.x, point.y, isTarget ? 12.2 : 10.5, 0, Math.PI * 2);
    ctx.strokeStyle = isTarget ? 'rgba(255, 199, 199, 0.95)' : 'rgba(255, 120, 130, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const hpRatio = hostile.maxHp > 0 ? clamp(hostile.hp / hostile.maxHp, 0, 1) : 0;
    const barX = point.x - 15;
    const barY = point.y - 14;
    ctx.fillStyle = 'rgba(16, 24, 38, 0.85)';
    ctx.fillRect(barX, barY, 30, 4);
    ctx.fillStyle = hpRatio > 0.45 ? '#52de97' : hpRatio > 0.2 ? '#ffcc66' : '#ff6b6b';
    ctx.fillRect(barX, barY, 30 * hpRatio, 4);
  }
}

function drawPlayers() {
  const players = state.world?.players || [];
  if (!players.length) {
    return;
  }

  for (const player of players) {
    const point = worldToCanvas(player.x, player.y);
    const isTarget = state.selectedTargetCode === player.code;

    ctx.beginPath();
    ctx.arc(point.x, point.y, isTarget ? 9 : 7.2, 0, Math.PI * 2);
    ctx.fillStyle = isTarget ? '#7dafff' : '#5d8fdf';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(point.x, point.y, isTarget ? 12.2 : 10.5, 0, Math.PI * 2);
    ctx.strokeStyle = isTarget ? 'rgba(125, 175, 255, 0.95)' : 'rgba(93, 143, 223, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const hpRatio = player.maxHp > 0 ? clamp(player.hp / player.maxHp, 0, 1) : 0;
    const barX = point.x - 15;
    const barY = point.y - 14;
    ctx.fillStyle = 'rgba(16, 24, 38, 0.85)';
    ctx.fillRect(barX, barY, 30, 4);
    ctx.fillStyle = hpRatio > 0.45 ? '#52de97' : hpRatio > 0.2 ? '#ffcc66' : '#ff6b6b';
    ctx.fillRect(barX, barY, 30 * hpRatio, 4);

    ctx.font = '9px monospace';
    ctx.fillStyle = '#c8dfff';
    ctx.textAlign = 'center';
    ctx.fillText(player.name, point.x, point.y + 20);
  }
}

function drawEffects(frameNow = getRenderNow()) {
  pruneEffects(frameNow);

  for (const effect of state.effects) {
    const elapsed = frameNow - effect.startedAt;
    const progress = clamp(elapsed / effect.durationMs, 0, 1);
    const alpha = 1 - progress;

    if (effect.type === 'mining') {
      const point = worldToCanvas(effect.x, effect.y);
      const radius = 4 + progress * 24;
      ctx.beginPath();
      ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(94, 196, 255, ${0.7 * alpha})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    if (effect.type === 'shot') {
      const origin = worldToCanvas(effect.fromX, effect.fromY);
      const target = worldToCanvas(effect.toX, effect.toY);
      ctx.beginPath();
      ctx.moveTo(origin.x, origin.y);
      ctx.lineTo(target.x, target.y);
      ctx.strokeStyle = `rgba(${effect.colorRgb || '89,217,255'}, ${0.95 * alpha})`;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    if (effect.type === 'impact') {
      const point = worldToCanvas(effect.x, effect.y);
      const radius = 3 + progress * 18;
      ctx.beginPath();
      ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 223, 160, ${0.9 * alpha})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
}

function drawEventMarkers(frameNow) {
  const events = state.world?.activeEvents || [];
  for (const event of events) {
    if (event.type === 'DISTRESS_SIGNAL' && !event.claimedByCharacterId && event.signalX != null && event.signalY != null) {
      const point = worldToCanvas(event.signalX, event.signalY);
      const pulse = 0.5 + 0.5 * Math.sin((frameNow || 0) / 300);

      // Pulsing ring
      ctx.beginPath();
      ctx.arc(point.x, point.y, 8 + pulse * 4, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 100, 100, ' + (0.6 + pulse * 0.4) + ')';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Inner dot
      ctx.beginPath();
      ctx.arc(point.x, point.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#ff6464';
      ctx.fill();

      // Label
      ctx.font = '10px IBM Plex Mono, monospace';
      ctx.fillStyle = '#ff6464';
      ctx.fillText('SOS', point.x + 10, point.y + 3);
    }
  }
}

function markStaticWorldDirty() {
  state.render.staticDirty = true;
}

function rebuildStaticWorldLayer() {
  const staticCanvas = state.render.staticCanvas;
  const staticCtx = state.render.staticCtx;
  if (!staticCanvas || !staticCtx) {
    return;
  }

  const dpr = state.render.dpr || 1;
  staticCtx.setTransform(1, 0, 0, 1, 0, 0);
  staticCtx.clearRect(0, 0, staticCanvas.width, staticCanvas.height);
  staticCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  staticCtx.fillStyle = '#09182a';
  staticCtx.fillRect(0, 0, WORLD_VIEW.width, WORLD_VIEW.height);

  if (!state.world?.nodes) {
    staticCtx.fillStyle = '#9eb9d0';
    staticCtx.font = '14px "IBM Plex Mono"';
    staticCtx.fillText('No world data loaded', 18, 22);
    state.render.staticDirty = false;
    return;
  }

  for (const node of state.world.nodes) {
    const px = (node.x / 100) * WORLD_VIEW.width;
    const py = (node.y / 100) * WORLD_VIEW.height;

    staticCtx.beginPath();
    staticCtx.arc(px, py, 8, 0, Math.PI * 2);
    staticCtx.fillStyle = nodeColor(node.type);
    staticCtx.fill();

    staticCtx.font = '12px "IBM Plex Mono"';
    staticCtx.fillStyle = '#d8e8ff';
    staticCtx.fillText(node.name, px + 13, py + 3);
  }

  state.render.staticDirty = false;
}

function drawStatusBar(barCtx, x, y, w, h, ratio, color, label) {
  ratio = Math.max(0, Math.min(1, ratio || 0));
  barCtx.save();
  barCtx.font = '9px IBM Plex Mono, monospace';
  barCtx.fillStyle = 'rgba(180,210,255,0.75)';
  barCtx.textAlign = 'left';
  barCtx.fillText(label, x, y - 2);
  barCtx.fillStyle = 'rgba(16,24,38,0.75)';
  barCtx.beginPath();
  barCtx.roundRect(x + 14, y, w, h, 3);
  barCtx.fill();
  barCtx.fillStyle = color;
  barCtx.globalAlpha = 0.88;
  barCtx.beginPath();
  barCtx.roundRect(x + 14, y, w * ratio, h, 3);
  barCtx.fill();
  barCtx.restore();
}

function hpBarColor(ratio) {
  if (ratio > 0.6) return '#52de97';
  if (ratio > 0.3) return '#ffcc66';
  return '#ff6b6b';
}

function drawHUD(hudCtx, cW, cH) {
  const ch = state.selectedCharacterState;
  if (!ch) return;
  const { hp = 0, maxHp = 100, shield = 0, maxShield = 0 } = ch.combat || {};
  const { fuel = 0, fuelMax = 100 } = ch.navigation || {};
  const cargo = ch.cargoUsed || 0;
  const cargoCapacity = ch.cargoLimit || 1;
  const coin = Number(ch.coin || 0);
  const level = ch.level || 1;

  const barW = 90, barH = 6, padX = 10, padY = 10, gap = 17;
  const y4 = cH - padY - barH;
  const y3 = y4 - gap;
  const y2 = y3 - gap;
  const y1 = y2 - gap;

  const hpRatio = hp / (maxHp || 1);
  const shieldRatio = shield / (maxShield || 1);
  const fuelRatio = fuel / (fuelMax || 1);
  const cargoRatio = cargo / (cargoCapacity || 1);

  drawStatusBar(hudCtx, padX, y1, barW, barH, hpRatio, hpBarColor(hpRatio), 'HP');
  drawStatusBar(hudCtx, padX, y2, barW, barH, shieldRatio, '#3ec6ff', 'SH');
  drawStatusBar(hudCtx, padX, y3, barW, barH, fuelRatio, '#ffcc66', 'FU');
  drawStatusBar(hudCtx, padX, y4, barW, barH, cargoRatio, '#a78bfa', 'CG');

  // Numeric values next to bars
  hudCtx.save();
  hudCtx.font = '8px IBM Plex Mono, monospace';
  hudCtx.fillStyle = 'rgba(200,220,255,0.7)';
  hudCtx.textAlign = 'left';
  hudCtx.fillText(`${Math.ceil(hp)}/${maxHp}`, padX + 14 + barW + 4, y1 + barH - 1);
  hudCtx.fillText(`${Math.ceil(shield)}/${maxShield}`, padX + 14 + barW + 4, y2 + barH - 1);
  hudCtx.fillText(`${Math.ceil(fuel)}/${fuelMax}`, padX + 14 + barW + 4, y3 + barH - 1);
  hudCtx.fillText(`${cargo}/${cargoCapacity}`, padX + 14 + barW + 4, y4 + barH - 1);
  hudCtx.restore();

  // Coin + Level display (top-left)
  hudCtx.save();
  hudCtx.font = 'bold 10px IBM Plex Mono, monospace';
  hudCtx.fillStyle = '#ffd866';
  hudCtx.textAlign = 'left';
  hudCtx.fillText(`${coin.toLocaleString()} cr`, padX, 14);
  hudCtx.fillStyle = 'rgba(200,220,255,0.75)';
  hudCtx.font = '9px IBM Plex Mono, monospace';
  hudCtx.fillText(`Lv ${level}`, padX, 26);
  hudCtx.restore();

  // Active event indicator (pulsing dot, top-right area but left of minimap)
  const sectorEvents = (state.world?.activeEvents || []).filter(
    (e) => e.sectorCode === state.world?.sectorCode || !e.sectorCode
  );
  if (sectorEvents.length > 0) {
    const pulse = 0.5 + 0.5 * Math.sin(Date.now() / 400);
    const indicatorX = cW - 170;
    const indicatorY = 16;
    hudCtx.save();
    hudCtx.beginPath();
    hudCtx.arc(indicatorX, indicatorY, 4 + pulse * 2, 0, Math.PI * 2);
    hudCtx.fillStyle = `rgba(94, 196, 255, ${0.5 + pulse * 0.5})`;
    hudCtx.fill();
    hudCtx.font = '9px IBM Plex Mono, monospace';
    hudCtx.fillStyle = '#b8dfff';
    hudCtx.textAlign = 'left';
    hudCtx.fillText(`${sectorEvents.length} event${sectorEvents.length > 1 ? 's' : ''}`, indicatorX + 10, indicatorY + 3);
    hudCtx.restore();
  }
}

/* ─── HUD Sidebar (DOM-based) ─── */
function updateHudSidebar() {
  const ch = state.selectedCharacterState;
  if (!ch) return;

  const { hp = 0, maxHp = 100, shield = 0, maxShield = 0 } = ch.combat || {};
  const { fuel = 0, fuelMax = 100 } = ch.navigation || {};
  const cargo = ch.cargoUsed || 0;
  const cargoCapacity = ch.cargoLimit || 1;
  const coin = Number(ch.coin || 0);
  const level = ch.level || 1;

  els.hudCoin.textContent = `${coin.toLocaleString()} cr`;
  els.hudLevel.textContent = `Lv ${level}`;

  const hpRatio = hp / (maxHp || 1);
  els.hudHpFill.style.width = `${Math.round(hpRatio * 100)}%`;
  els.hudHpFill.className = `hud-bar-fill hud-hp${hpRatio <= 0.3 ? ' critical' : hpRatio <= 0.6 ? ' warning' : ''}`;
  els.hudHpText.textContent = `${Math.ceil(hp)}/${maxHp}`;

  els.hudShFill.style.width = `${Math.round((shield / (maxShield || 1)) * 100)}%`;
  els.hudShText.textContent = `${Math.ceil(shield)}/${maxShield}`;

  els.hudFuFill.style.width = `${Math.round((fuel / (fuelMax || 1)) * 100)}%`;
  els.hudFuText.textContent = `${Math.ceil(fuel)}/${fuelMax}`;

  els.hudCgFill.style.width = `${Math.round((cargo / (cargoCapacity || 1)) * 100)}%`;
  els.hudCgText.textContent = `${cargo}/${cargoCapacity}`;

  // Sector info
  const sectorCode = state.world?.sectorCode || '--';
  const dangerLevel = state.world?.dangerLevel || 0;
  els.hudSector.textContent = sectorCode;
  const dangerColors = ['#52de97', '#52de97', '#b8dfff', '#ffcc66', '#ff9d4d', '#ff6b6b'];
  els.hudDanger.textContent = `Danger ${dangerLevel}`;
  els.hudDanger.style.color = dangerColors[Math.min(dangerLevel, 5)];

  // Events indicator
  const sectorEvents = (state.world?.activeEvents || []).filter(
    (e) => e.sectorCode === state.world?.sectorCode || !e.sectorCode
  );
  if (sectorEvents.length > 0) {
    els.hudEventsIndicator.textContent = `${sectorEvents.length} event${sectorEvents.length > 1 ? 's' : ''} active`;
    els.hudEventsIndicator.classList.remove('hidden');
  } else {
    els.hudEventsIndicator.classList.add('hidden');
  }

  // Planet demand overview
  updateHudDemand();

  // Advance guided tour if condition met
  advanceTourIfReady();
}

/* ─── Guided Tour (modal step-by-step) ─── */
const TOUR_STEPS = [
  {
    id: 'create_character',
    mandatory: true,
    title: 'Create Your Pilot',
    body: '<p>Welcome to <span class="tour-hl">Voidmark</span>. Before anything else, you need a pilot.</p><p>Choose a <span class="tour-hl">faction</span> — at Allied reputation you earn a +15% bonus:</p><p><span class="tour-hl">Aurora League</span>: +15% mining yield<br><span class="tour-hl">Iron Syndicate</span> — +15% combat damage<br><span class="tour-hl">Outland Collective</span>: +15% colony trade prices</p>',
    showForm: true,
    check: () => state.characters.length > 0 && state.selectedCharacterId
  },
  {
    id: 'fly_controls',
    title: 'Flying Your Ship',
    body: '<p>You start at <span class="tour-hl">New Horizon Station</span> with a <span class="tour-hl">Scout Mk I</span>.</p><p>Use <span class="tour-key">W A S D</span> or arrow keys to fly. On mobile, use the on-screen joystick.</p><p><span class="tour-key">Click</span> a node on the map to inspect it. <span class="tour-key">Double-click</span> to autopilot there.</p><p>Your ship burns fuel while thrusting. Land on a planet to refuel.</p>',
    check: () => true
  },
  {
    id: 'mining_intro',
    title: 'Mining Resources',
    body: '<p>First land on a <span class="tour-hl">planet</span> to unlock its deposits. Press <span class="tour-key">M</span> or tap <span class="tour-hl">Mine</span> to extract ore.</p><p>Mine 30 units in total. Your Scout holds 28. Sell when full, then mine the remainder. Check Quests for your progress.</p>',
    check: () => true
  },
  {
    id: 'selling_trading',
    title: 'Selling & Trading',
    body: '<p>Dock at a planet (press <span class="tour-key">E</span>) and open the <span class="tour-hl">Actions</span> tab. Under <span class="tour-hl">Colony Trade</span>, you\'ll see demand-based prices — green = premium, yellow = fair, grey = cheap.</p><p>Sell 15 units in total to colonies or stations, even before you finish mining. The player marketplace opens at level 4.</p><p>Higher demand = higher price. Selling lowers demand over time, so spread your sales across planets!</p>',
    check: () => true
  },
  {
    id: 'quests_progression',
    title: 'Quests & Progression',
    body: '<p>After training, open the <span class="tour-hl">Quests</span> tab to accept missions: Mining, Delivery, Bounty, Scan, and Escort. Completing quests earns XP and credits.</p><p><span class="tour-hl">Daily missions</span> give 2x rewards and reset at midnight UTC. Claim your login reward for a streak bonus!</p><p>Level up to unlock better ships in the <span class="tour-hl">Ship Showroom</span>. At <span class="tour-hl">level 9</span>, you can claim your own planet!</p>',
    check: () => true
  },
  {
    id: 'combat_danger',
    title: 'Combat & Danger',
    body: '<p>Hostile NPCs patrol sectors. Click a hostile to target it, then press <span class="tour-key">F</span> or <span class="tour-hl">Fire</span>.</p><p>Higher-danger sectors have tougher enemies but better resources. Sectors at danger 4+ are <span class="tour-hl">PvP zones</span>.</p><p>If destroyed: lose 15% credits, all cargo, all crew. Respawn after 10 seconds.</p>',
    check: () => true
  },
  {
    id: 'ready',
    title: 'Ready to Launch!',
    body: '<p>The core loop:</p><p><span class="tour-hl">Travel</span> → <span class="tour-hl">Mine</span> → <span class="tour-hl">Sell</span> → <span class="tour-hl">Upgrade</span> → <span class="tour-hl">Expand</span></p><p>Use <span class="tour-hl">Relay</span> nodes to jump between sectors. Check the <span class="tour-hl">Guide</span> tab any time for detailed help.</p><p>Good luck out there, pilot.</p>',
    check: () => true
  }
];

function advanceTourIfReady() {
  if (!state._tourActive) return;
  const step = state._tourStep || 0;
  if (step >= TOUR_STEPS.length) return;
  const current = TOUR_STEPS[step];
  // Only auto-advance mandatory steps (form-based) — others use "Got it" button
  if (current.mandatory && current.check()) {
    state._tourStep = step + 1;
    renderTourModal();
  }
}

function renderTourModal() {
  if (!els.tourModal || !state._tourActive) return;
  const step = state._tourStep || 0;
  if (step >= TOUR_STEPS.length) {
    dismissTour();
    return;
  }
  const s = TOUR_STEPS[step];
  const total = TOUR_STEPS.length;

  els.tourModalStep.textContent = step + 1;
  els.tourModalTitle.textContent = s.title;
  els.tourModalBody.innerHTML = s.body;
  els.tourModalProgress.textContent = `Step ${step + 1} of ${total}`;

  // Show/hide character creation form
  if (s.showForm) {
    els.tourModalForm.classList.remove('hidden');
    els.tourCreateError.classList.add('hidden');
    els.tourOkBtn.classList.add('hidden');
    els.tourSkipBtn.classList.add('hidden');
  } else {
    els.tourModalForm.classList.add('hidden');
    els.tourOkBtn.classList.remove('hidden');
    els.tourOkBtn.textContent = step === total - 1 ? 'Start Playing' : 'Got it — Next';
    // Show skip button on non-mandatory steps (but not the last one)
    if (!s.mandatory && step < total - 1) {
      els.tourSkipBtn.classList.remove('hidden');
    } else {
      els.tourSkipBtn.classList.add('hidden');
    }
  }

  els.tourModal.classList.remove('hidden');
}

function showWalkthrough() {
  state._tourActive = true;
  state._tourStep = 0;
  renderTourModal();
}

function dismissTour() {
  state._tourActive = false;
  if (els.tourModal) els.tourModal.classList.add('hidden');
  localStorage.setItem('voidmark_walkthrough_done', '1');
}

function initWalkthrough() {
  if (!els.tourModal) return;

  // "Got it" advances to next step
  els.tourOkBtn.addEventListener('click', () => {
    const step = state._tourStep || 0;
    if (step >= TOUR_STEPS.length - 1) {
      dismissTour();
    } else {
      state._tourStep = step + 1;
      renderTourModal();
    }
  });

  // Skipping this tour does not change server-side training.
  els.tourSkipBtn.addEventListener('click', dismissTour);

  // Character creation within the tour
  els.tourCreateBtn.addEventListener('click', async () => {
    const name = els.tourCharName.value.trim();
    const faction = els.tourCharFaction.value;
    if (!name) {
      els.tourCreateError.textContent = 'Please enter a pilot name.';
      els.tourCreateError.classList.remove('hidden');
      return;
    }
    els.tourCreateBtn.disabled = true;
    els.tourCreateError.classList.add('hidden');
    try {
      await api('/api/characters', {
        method: 'POST',
        body: { name, faction }
      });
      await refreshAccountData();
      await refreshWorld();
      await refreshQuests();
      await refreshDailies();
      await refreshOnboarding();
      await refreshFactionReputation();
      await refreshMarketListings();
      await refreshChatHistory();
      connectWs();
      updateControlStates();
      persistOfflineSnapshot({ force: true });
      log('Character created.');
      // Advance tour past the mandatory step
      state._tourStep = 1;
      renderTourModal();
    } catch (error) {
      els.tourCreateError.textContent = error.message;
      els.tourCreateError.classList.remove('hidden');
    } finally {
      els.tourCreateBtn.disabled = false;
    }
  });
}

/* ─── HUD: Planet Demand Overview ─── */
function updateHudDemand() {
  if (!els.hudDemandList) return;
  const nodes = state.world?.nodes || [];
  const planets = nodes.filter((n) => n.type === 'planet' && n.economy);

  if (!planets.length) {
    els.hudDemandList.innerHTML = '<span class="hud-demand-tag low">No planet data</span>';
    return;
  }

  // Build a cache key to avoid unnecessary DOM rebuilds
  const key = planets.map((p) => {
    const d = p.economy.demand;
    return `${p.code}:${d.sustenance}:${d.construction}:${d.energy}:${d.advanced}`;
  }).join('|');
  if (els.hudDemandList._cacheKey === key) return;
  els.hudDemandList._cacheKey = key;

  const CATEGORY_LABELS = {
    sustenance: 'Water',
    construction: 'Metals',
    energy: 'Energy',
    advanced: 'Titanium'
  };

  els.hudDemandList.innerHTML = '';
  for (const planet of planets) {
    const div = document.createElement('div');
    div.className = 'hud-demand-planet';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'hud-demand-planet-name';
    nameSpan.textContent = planet.name;
    div.appendChild(nameSpan);

    const needsDiv = document.createElement('div');
    needsDiv.className = 'hud-demand-needs';

    const demand = planet.economy.demand;
    // Sort categories by demand (highest first)
    const sorted = Object.entries(demand).sort((a, b) => b[1] - a[1]);
    for (const [cat, val] of sorted) {
      const pct = Math.round(val * 100);
      const tag = document.createElement('span');
      if (pct >= 70) {
        tag.className = 'hud-demand-tag high';
      } else if (pct >= 30) {
        tag.className = 'hud-demand-tag med';
      } else {
        tag.className = 'hud-demand-tag low';
      }
      tag.textContent = `${CATEGORY_LABELS[cat] || cat} ${pct}%`;
      needsDiv.appendChild(tag);
    }
    div.appendChild(needsDiv);
    els.hudDemandList.appendChild(div);
  }
}

/* ─── Minimap ─── */
function minimapNodeColor(type) {
  const map = {
    planet: '#42d68e',
    asteroid: '#9a9ab0',
    station: '#5eaaff',
    relay: '#e8d44d',
    moon: '#7dd4b8'
  };
  return map[type] || '#cccccc';
}

function drawMinimap(frameNow) {
  if (!minimapCtx || !els.minimapCanvas) return;

  const dpr = window.devicePixelRatio || 1;
  const cssSize = els.minimapCanvas.getBoundingClientRect();
  const drawW = cssSize.width;
  const drawH = cssSize.height;

  // Resize backing buffer for DPR if needed
  const bufW = Math.floor(drawW * dpr);
  const bufH = Math.floor(drawH * dpr);
  if (els.minimapCanvas.width !== bufW || els.minimapCanvas.height !== bufH) {
    els.minimapCanvas.width = bufW;
    els.minimapCanvas.height = bufH;
  }

  minimapCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  minimapCtx.clearRect(0, 0, drawW, drawH);

  // Background
  minimapCtx.fillStyle = 'rgba(6, 12, 22, 0.85)';
  minimapCtx.beginPath();
  minimapCtx.roundRect(0, 0, drawW, drawH, 5);
  minimapCtx.fill();

  if (!state.world?.nodes) return;

  // Border glow
  minimapCtx.strokeStyle = 'rgba(120, 195, 255, 0.2)';
  minimapCtx.lineWidth = 0.5;
  minimapCtx.beginPath();
  minimapCtx.roundRect(0.5, 0.5, drawW - 1, drawH - 1, 5);
  minimapCtx.stroke();

  const pad = 8;
  const innerW = drawW - pad * 2;
  const innerH = drawH - pad * 2;

  // Draw nodes
  for (const node of state.world.nodes) {
    const nx = pad + (node.x / 100) * innerW;
    const ny = pad + (node.y / 100) * innerH;
    minimapCtx.beginPath();
    minimapCtx.arc(nx, ny, 3, 0, Math.PI * 2);
    minimapCtx.fillStyle = minimapNodeColor(node.type);
    minimapCtx.fill();
  }

  // Draw hostiles as red dots
  const hostiles = state.world.hostiles || [];
  for (const hostile of hostiles) {
    const hx = pad + (hostile.x / 100) * innerW;
    const hy = pad + (hostile.y / 100) * innerH;
    minimapCtx.beginPath();
    minimapCtx.arc(hx, hy, 1.8, 0, Math.PI * 2);
    minimapCtx.fillStyle = '#ff5f5f';
    minimapCtx.fill();
  }

  // Draw other players as white dots
  const players = state.world.players || [];
  for (const player of players) {
    const px = pad + (player.x / 100) * innerW;
    const py = pad + (player.y / 100) * innerH;
    minimapCtx.beginPath();
    minimapCtx.arc(px, py, 2, 0, Math.PI * 2);
    minimapCtx.fillStyle = '#ffffff';
    minimapCtx.fill();
  }

  // Draw player position as bright dot
  const position = getShipPosition(frameNow);
  if (position) {
    const shipX = pad + (position.x / 100) * innerW;
    const shipY = pad + (position.y / 100) * innerH;

    // Glow
    minimapCtx.beginPath();
    minimapCtx.arc(shipX, shipY, 5, 0, Math.PI * 2);
    minimapCtx.fillStyle = 'rgba(81, 215, 167, 0.25)';
    minimapCtx.fill();

    // Core dot
    minimapCtx.beginPath();
    minimapCtx.arc(shipX, shipY, 2.8, 0, Math.PI * 2);
    minimapCtx.fillStyle = '#7dffcf';
    minimapCtx.fill();
  }

  // Sector label
  minimapCtx.font = '8px IBM Plex Mono, monospace';
  minimapCtx.fillStyle = 'rgba(200, 220, 255, 0.55)';
  minimapCtx.textAlign = 'left';
  minimapCtx.fillText(state.world.sectorName || state.world.sectorCode || '', pad, drawH - 3);
}

function onMinimapClick(event) {
  if (!state.world?.nodes?.length || !state.selectedCharacterId) return;

  const rect = els.minimapCanvas.getBoundingClientRect();
  const pad = 8;
  const innerW = rect.width - pad * 2;
  const innerH = rect.height - pad * 2;

  const clickX = event.clientX - rect.left;
  const clickY = event.clientY - rect.top;

  // Convert to world coordinates (0-100)
  const worldX = ((clickX - pad) / innerW) * 100;
  const worldY = ((clickY - pad) / innerH) * 100;

  // Find nearest node
  let closest = null;
  let closestDist = Infinity;
  for (const node of state.world.nodes) {
    const dist = Math.hypot(node.x - worldX, node.y - worldY);
    if (dist < closestDist) {
      closestDist = dist;
      closest = node;
    }
  }

  if (closest && closestDist < 20) {
    setSelectedNode(closest.code);
    sendMove(closest.code);
  }
}

/* ─── Toast Notification System ─── */
const TOAST_DURATION_MS = 4000;
const TOAST_FADE_MS = 360;
const TOAST_MAX = 3;

function showToast(message, category = 'default') {
  if (!els.toastContainer) return;

  // Dismiss oldest if at max
  while (state.toasts.length >= TOAST_MAX) {
    dismissToast(state.toasts[0]);
  }

  const toast = document.createElement('div');
  toast.className = `toast toast-${category}`;
  toast.textContent = message;
  toast.setAttribute('role', 'status');
  els.toastContainer.appendChild(toast);

  const entry = { el: toast, timer: null };
  state.toasts.push(entry);

  entry.timer = setTimeout(() => {
    dismissToast(entry);
  }, TOAST_DURATION_MS);

  // Allow click to dismiss
  toast.addEventListener('click', () => {
    dismissToast(entry);
  });
}

function dismissToast(entry) {
  if (!entry || !entry.el) return;

  if (entry.timer) {
    clearTimeout(entry.timer);
    entry.timer = null;
  }

  entry.el.classList.add('toast-out');

  setTimeout(() => {
    if (entry.el.parentNode) {
      entry.el.parentNode.removeChild(entry.el);
    }
    const idx = state.toasts.indexOf(entry);
    if (idx !== -1) {
      state.toasts.splice(idx, 1);
    }
  }, TOAST_FADE_MS);
}

/* ─── Keyboard Shortcuts Overlay ─── */
function toggleKeyboardOverlay() {
  state.keyboardOverlayVisible = !state.keyboardOverlayVisible;
  if (els.keyboardOverlay) {
    els.keyboardOverlay.classList.toggle('hidden', !state.keyboardOverlayVisible);
  }
}

function hideKeyboardOverlay() {
  state.keyboardOverlayVisible = false;
  if (els.keyboardOverlay) {
    els.keyboardOverlay.classList.add('hidden');
  }
}

/* ─── HUD Status Text ─── */
function updateStatusText(text) {
  if (els.hudStatusText) {
    els.hudStatusText.textContent = text || 'Ready';
  }
}

/* ─── Context-Sensitive Action Bar ─── */
function updateActionBarContext() {
  const ch = state.selectedCharacterState;
  const nav = ch?.navigation;
  const position = getAuthoritativeShipPosition();
  const nodes = state.world?.nodes || [];
  const hostiles = state.world?.hostiles || [];
  const players = state.world?.players || [];

  // Reset all highlights
  els.mobileWarpBtn.classList.remove('action-highlight', 'action-highlight-fire');
  els.mobileDockBtn.classList.remove('action-highlight', 'action-highlight-fire');
  els.mobileMineBtn.classList.remove('action-highlight', 'action-highlight-fire');
  els.mobileFireBtn.classList.remove('action-highlight', 'action-highlight-fire');
  els.mobileSellBtn.classList.remove('action-highlight', 'action-highlight-fire');
  els.mobileJumpBtn.classList.remove('action-highlight', 'action-highlight-fire');

  // Clear hints
  if (els.actionHintAuto) els.actionHintAuto.textContent = '';
  if (els.actionHintDock) els.actionHintDock.textContent = '';
  if (els.actionHintMine) els.actionHintMine.textContent = '';
  if (els.actionHintFire) els.actionHintFire.textContent = '';
  if (els.actionHintSell) els.actionHintSell.textContent = '';
  if (els.actionHintJump) els.actionHintJump.textContent = '';

  if (!ch || !position) return;

  // Find nearest node and its distance
  let nearestNode = null;
  let nearestDist = Infinity;
  for (const node of nodes) {
    const dist = Math.hypot(node.x - position.x, node.y - position.y);
    if (dist < nearestDist) {
      nearestDist = dist;
      nearestNode = node;
    }
  }

  const isDocked = nav?.docked;
  const dockedType = nav?.dockedNodeType;
  const isNearNode = nearestDist < 8;

  // Near an asteroid/moon/planet with resources -- highlight Mine
  if (isNearNode && nearestNode && !isDocked) {
    const nodeType = nearestNode.type;
    if (nodeType === 'asteroid' || nodeType === 'moon' || nodeType === 'planet') {
      const resources = Object.keys(nearestNode.resources || {});
      if (resources.length > 0) {
        els.mobileMineBtn.classList.add('action-highlight');
        const firstRes = titleCaseResource(resources[0]);
        if (els.actionHintMine) els.actionHintMine.textContent = firstRes;
      }
    }
    // Near a station or planet -- highlight Dock
    if (nodeType === 'station' || nodeType === 'planet') {
      els.mobileDockBtn.classList.add('action-highlight');
      if (els.actionHintDock) els.actionHintDock.textContent = nearestNode.name;
    }
    // Near a relay -- highlight Jump
    if (nodeType === 'relay' && (state.world?.jumpOptions?.length || 0) > 0) {
      els.mobileJumpBtn.classList.add('action-highlight');
      if (els.actionHintJump) els.actionHintJump.textContent = 'Relay';
    }
  }

  // When docked
  if (isDocked) {
    // Dock button shows "Undock"
    if (els.actionHintDock) els.actionHintDock.textContent = 'Undock';
    els.mobileDockBtn.classList.add('action-highlight');

    if (dockedType === 'station') {
      els.mobileSellBtn.classList.add('action-highlight');
      if (els.actionHintSell) els.actionHintSell.textContent = 'Station';
    }
    if (dockedType === 'planet') {
      els.mobileSellBtn.classList.add('action-highlight');
      if (els.actionHintSell) els.actionHintSell.textContent = 'Colony';
      // Can also mine while docked at planet
      const dockNode = nearestNode;
      if (dockNode && Object.keys(dockNode.resources || {}).length > 0) {
        els.mobileMineBtn.classList.add('action-highlight');
      }
    }

    // Jump available while docked at relay
    if (dockedType === 'relay' || (state.world?.jumpOptions?.length || 0) > 0) {
      els.mobileJumpBtn.classList.add('action-highlight');
    }
  }

  // Hostile nearby -- highlight Fire
  if (hostiles.length > 0 || players.length > 0) {
    let closestThreatDist = Infinity;
    let closestThreatName = '';
    for (const h of hostiles) {
      const dist = Math.hypot(h.x - position.x, h.y - position.y);
      if (dist < closestThreatDist) {
        closestThreatDist = dist;
        closestThreatName = h.name;
      }
    }
    for (const p of players) {
      const dist = Math.hypot(p.x - position.x, p.y - position.y);
      if (dist < closestThreatDist) {
        closestThreatDist = dist;
        closestThreatName = p.name;
      }
    }
    if (closestThreatDist < 28) {
      els.mobileFireBtn.classList.add('action-highlight-fire');
      if (els.actionHintFire) {
        els.actionHintFire.textContent = closestThreatName || 'Hostile';
      }
    }
  }

  // Autopilot hint -- show selected node
  if (state.selectedNodeCode) {
    const selNode = findNodeByCode(state.selectedNodeCode);
    if (selNode) {
      if (els.actionHintAuto) els.actionHintAuto.textContent = selNode.name;
    }
  }

  // Update quick-access badges
  updateQuickAccessBadges();
}

/* ─── Quick-Access Badge Updates ─── */
function updateQuickAccessBadges() {
  const ch = state.selectedCharacterState;
  const cargoUsed = ch?.cargoUsed || 0;
  const activeQuestCount = (state.activeQuests || []).length;

  if (els.qaCargoBadge) {
    els.qaCargoBadge.textContent = cargoUsed > 0 ? String(cargoUsed) : '';
    els.qaCargoBadge.setAttribute('data-count', String(cargoUsed));
  }
  if (els.qaQuestBadge) {
    els.qaQuestBadge.textContent = activeQuestCount > 0 ? String(activeQuestCount) : '';
    els.qaQuestBadge.setAttribute('data-count', String(activeQuestCount));
  }
}

/* ─── Close Panel Drawer ─── */
function closePanelDrawer() {
  const panelPanesContainer = document.querySelector('.panel-panes');
  if (panelPanesContainer) {
    panelPanesContainer.classList.remove('expanded');
  }
  els.tabBtns.forEach((b) => b.classList.remove('active'));
}

/* ─── Derive HUD Status from Game State ─── */
function deriveStatusText() {
  const ch = state.selectedCharacterState;
  if (!ch) return;
  const nav = ch.navigation;

  if (state.death.active) {
    updateStatusText('Ship Destroyed -- Respawning...');
    return;
  }

  if (nav?.docked) {
    const dockedNode = findNodeByCode(nav.dockedNodeCode || state.selectedCharacterState?.locationNode);
    const nodeName = dockedNode?.name || nav.dockedNodeType || 'Unknown';
    updateStatusText('Docked at ' + nodeName);
    return;
  }

  if (nav?.autopilotNodeCode) {
    const target = findNodeByCode(nav.autopilotNodeCode);
    if (target) {
      updateStatusText('Autopilot to ' + target.name);
      return;
    }
  }

  const vel = getShipVelocity();
  if (vel.speed > 1) {
    updateStatusText('In Flight');
    return;
  }

  updateStatusText('Ready');
}

function renderWorld({ frameNow = null } = {}) {
  const renderNow = frameNow || getRenderNow();
  const canvasWidth = WORLD_VIEW.width;
  const canvasHeight = WORLD_VIEW.height;

  if (state.render.staticDirty) {
    rebuildStaticWorldLayer();
  }

  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  if (state.render.staticCanvas) {
    ctx.drawImage(
      state.render.staticCanvas,
      0,
      0,
      state.render.staticCanvas.width,
      state.render.staticCanvas.height,
      0,
      0,
      canvasWidth,
      canvasHeight
    );
  } else {
    ctx.fillStyle = '#09182a';
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  }

  if (!state.world?.nodes) {
    return;
  }

  ctx.fillStyle = 'rgba(216, 232, 255, 0.85)';
  ctx.font = '12px "IBM Plex Mono"';
  const sectorEvents = (state.world.activeEvents || []).filter((e) => e.sectorCode === state.world.sectorCode || !e.sectorCode);
  const eventTag = sectorEvents.length ? ` | Events: ${sectorEvents.length}` : '';
  const header = `${state.world.sectorName || state.world.sectorCode || 'Sector'} | Hostiles: ${(state.world.hostiles || []).length}${eventTag}`;
  ctx.fillText(header, 12, 18);

  const currentNodeCode = state.selectedCharacterState?.locationNode;
  const currentNode = currentNodeCode ? findNodeByCode(currentNodeCode) : null;
  const selectedNode = state.selectedNodeCode ? findNodeByCode(state.selectedNodeCode) : null;

  if (selectedNode) {
    const point = worldToCanvas(selectedNode.x, selectedNode.y);
    ctx.beginPath();
    ctx.arc(point.x, point.y, 14, 0, Math.PI * 2);
    ctx.strokeStyle = '#51d7a7';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  if (currentNode) {
    const point = worldToCanvas(currentNode.x, currentNode.y);
    ctx.beginPath();
    ctx.arc(point.x, point.y, 12.5, 0, Math.PI * 2);
    ctx.strokeStyle = '#f7fbff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(point.x, point.y, 10, 0, Math.PI * 2);
    ctx.fillStyle = nodeColor(currentNode.type);
    ctx.fill();
  }

  drawHostiles();
  drawPlayers();
  drawAutopilotRoute(renderNow);
  drawShip(renderNow);
  drawEffects(renderNow);
  drawEventMarkers(renderNow);
  updateHudSidebar();

  // Dim canvas during respawn
  if (state.death.active) {
    ctx.fillStyle = 'rgba(10, 2, 2, 0.55)';
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  }

  drawMinimap(renderNow);
}

function startRenderLoop() {
  if (state.render.frameHandle) {
    return;
  }

  const frame = (frameNow) => {
    state.render.frameHandle = window.requestAnimationFrame(frame);
    renderWorld({ frameNow });

    if (frameNow - state.render.lastHudRenderAt >= RENDER_HUD_INTERVAL_MS) {
      renderSelectedNode();
      renderActiveEvents();
      updateActionBarContext();
      deriveStatusText();
      state.render.lastHudRenderAt = frameNow;
    }
  };

  state.render.lastFrameAt = 0;
  state.render.lastHudRenderAt = 0;
  state.render.frameHandle = window.requestAnimationFrame(frame);
}

function renderInspectionTable(node, { distance, docked, fuel, fuelMax } = {}) {
  if (!els.inspectionTable) {
    return;
  }

  const body = els.inspectionTable.querySelector('tbody');
  if (!body) {
    return;
  }

  body.innerHTML = '';

  if (!node) {
    const row = document.createElement('tr');
    row.innerHTML = '<th>Inspection</th><td>Select a node on the map</td>';
    body.appendChild(row);
    return;
  }

  const resources = Object.entries(node.resources || {});
  const jumpLines = (node.jumpLinks || [])
    .map((link) => `${String(link.toSectorCode || '').toUpperCase()} (${Math.max(0, Number(link.fuelCost || 0))} fuel)`)
    .join(', ');
  const ownership = node.ownership || null;
  const ownershipText = ownership
    ? `Owner #${ownership.ownerCharacterId} | Colony L${ownership.colonyLevel} | Tax ${Math.round(
        Number(ownership.taxRate || 0) * 100
      )}%`
    : 'Unclaimed';

  // Build human-readable type description
  const typeDescriptions = {
    planet: 'Planet — Mine resources, sell to colony, claim & colonize',
    station: 'Station — Dock to trade and recruit crew',
    moon: 'Moon — Secondary mining site',
    asteroid: 'Asteroid — Rich mining deposits',
    relay: 'Relay — Jump gate to other sectors'
  };

  const rows = [
    ['Node', node.name],
    ['Type', typeDescriptions[node.type] || node.type],
    ['Sector', state.world?.sectorName || state.world?.sectorCode || 'n/a'],
    ['Coordinates', `${Number(node.x || 0).toFixed(1)}, ${Number(node.y || 0).toFixed(1)}`],
    ['Distance', Number.isFinite(distance) ? distance.toFixed(2) : 'n/a'],
    ['Docked', docked ? 'Yes' : 'No'],
    [
      'Fuel',
      Number.isFinite(fuel) && Number.isFinite(fuelMax)
        ? `${Number(fuel).toFixed(1)} / ${Number(fuelMax).toFixed(1)}`
        : 'n/a'
    ],
    ['Jump Routes', jumpLines || 'None'],
    ...(node.type === 'planet'
      ? [['Refuel Rate', 'Planets refuel at 7.5/s when docked']]
      : node.type === 'station'
        ? [['Refuel Rate', 'Stations refuel at 3/s when docked']]
        : []),
    ['Intel', node.intelLocked ? 'Unknown (dock to scan)' : 'Mapped']
  ];

  // Planet-specific ownership & economy section
  if (node.type === 'planet') {
    rows.push(['--- OWNERSHIP ---', '']);
    rows.push(['Status', ownershipText]);

    if (ownership) {
      const taxPct = Math.round(Number(ownership.taxRate || 0) * 100);
      rows.push(['Mining Tax', `${taxPct}% of mining value goes to owner`]);
      rows.push(['Trade Tax', `${taxPct}% of colony sales goes to owner`]);
      const nextLevel = (ownership.colonyLevel || 1) + 1;
      if (nextLevel <= 5) {
        const thresholds = [10, 30, 75, 150];
        const popNeeded = thresholds[nextLevel - 2] || '?';
        rows.push(['Next Upgrade', `Colony L${nextLevel} at ${popNeeded} population`]);
      } else {
        rows.push(['Colony', 'Max level (L5)']);
      }
    } else {
      rows.push(['Claim Cost', '2,200 coin (requires pilot level 9)']);
      rows.push(['Why Claim?', 'Earn tax from all mining & trade at this planet']);
    }

    if (node.economy) {
      const pop = node.economy.population || 0;
      rows.push(['--- COLONY ECONOMY ---', '']);
      rows.push(['Population', `${pop} colonists`]);
      rows.push(['How to Grow', 'Recruit crew at stations, drop them here as colonists']);

      const demandEntries = Object.entries(node.economy.demand || {});
      for (const [category, value] of demandEntries) {
        const pct = Math.round(value * 100);
        const label = pct >= 70 ? 'HIGH - premium prices' : pct >= 30 ? 'MODERATE' : 'LOW - discounted prices';
        rows.push([`Demand: ${category.charAt(0).toUpperCase() + category.slice(1)}`, `${pct}% (${label})`]);
      }

      if (pop === 0 && !ownership) {
        rows.push(['Tip', 'Claim this planet, drop crew, and sell resources to build a colony']);
      }
    }
  }

  // Resources section
  if (node.type === 'planet' || node.type === 'asteroid' || node.type === 'moon') {
    rows.push(['--- RESOURCES ---', '']);
  }

  if (!resources.length) {
    rows.push(['Resources', 'No mineable resources']);
  } else {
    for (const [resourceCode, resource] of resources) {
      rows.push([
        `Resource ${resourceCode}`,
        `${Math.round(Number(resource.current || 0))}/${Math.round(Number(resource.max || 0))} (regen ${Number(
          resource.regenPerTick || 0
        )}/tick)`
      ]);
    }
  }

  for (const [label, value] of rows) {
    const row = document.createElement('tr');
    // Section headers (--- TITLE ---) get special styling
    if (label.startsWith('---') && label.endsWith('---')) {
      const th = document.createElement('th');
      th.colSpan = 2;
      th.textContent = label.replace(/^-+\s*|\s*-+$/g, '');
      th.style.color = '#5ec4ff';
      th.style.paddingTop = '0.5rem';
      th.style.fontSize = '0.78rem';
      th.style.letterSpacing = '0.05em';
      row.appendChild(th);
    } else {
      const th = document.createElement('th');
      th.textContent = label;
      const td = document.createElement('td');
      td.textContent = value;
      row.appendChild(th);
      row.appendChild(td);
    }
    body.appendChild(row);
  }
}

function renderSelectedNode() {
  const node = findNodeByCode(state.selectedNodeCode);
  if (!node) {
    els.selectedNode.textContent = 'No node selected';
    els.combatStatus.textContent = 'No target selected';
    renderInspectionTable(null);
    return;
  }

  const resources = Object.entries(node.resources || {});
  const resourceText = resources.length
    ? resources.map(([code, value]) => `${code}: ${value.current}/${value.max}`).join(', ')
    : 'No mineable resources';

  const position = getAuthoritativeShipPosition();
  const distance = position ? Math.hypot(node.x - position.x, node.y - position.y) : null;
  const distanceText = distance !== null ? `Distance: ${distance.toFixed(2)}` : 'Distance: n/a';
  const dockedText = state.selectedCharacterState?.navigation?.docked ? 'Docked' : 'In flight';
  const fuel = state.selectedCharacterState?.navigation?.fuel;
  const fuelMax = state.selectedCharacterState?.navigation?.fuelMax;
  const fuelText =
    Number.isFinite(fuel) && Number.isFinite(fuelMax)
      ? `Fuel: ${fuel.toFixed(1)}/${fuelMax.toFixed(1)}`
      : 'Fuel: n/a';
  const regenHint = node.type === 'planet' ? 'Planet can refuel when docked' : 'No planet refuel here';
  const sectorLine = `Sector: ${state.world?.sectorName || state.world?.sectorCode || 'n/a'}`;
  const jumpLine = state.world?.jumpOptions?.length
    ? `Relay jumps: ${state.world.jumpOptions.map((option) => option.toSectorCode).join(', ')}`
    : 'Relay jumps: none from current dock';

  els.selectedNode.textContent = [
    `Selected: ${node.name} (${node.type})`,
    sectorLine,
    `${distanceText} | Status: ${dockedText} | ${fuelText}`,
    `Resources: ${resourceText}`,
    jumpLine,
    regenHint
  ].join('\n');

  renderInspectionTable(node, {
    distance,
    docked: Boolean(state.selectedCharacterState?.navigation?.docked),
    fuel,
    fuelMax
  });

  const selectedTarget =
    (state.world?.hostiles || []).find((item) => item.code === state.selectedTargetCode) ||
    (state.world?.players || []).find((item) => item.code === state.selectedTargetCode) ||
    null;
  const combat = state.selectedCharacterState?.combat;
  if (!combat) {
    els.combatStatus.textContent = 'Combat systems offline';
    return;
  }

  const activeWeaponCode = state.selectedWeaponCode || combat.selectedWeaponCode;
  const cooldown = combat.weapons?.find((weapon) => weapon.code === activeWeaponCode)?.readyInMs || 0;
  const targetText = selectedTarget
    ? `Target: ${selectedTarget.name} (${selectedTarget.hp}/${selectedTarget.maxHp} HP)${selectedTarget.isPlayer ? ' [PvP]' : ''}`
    : 'Target: nearest hostile';
  const readyText = cooldown > 0 ? `Cooldown: ${(cooldown / 1000).toFixed(1)}s` : 'Weapon ready';
  const hostileCount = state.world?.hostiles?.length || 0;
  const pvpText = state.world?.pvpEnabled ? ' | PvP Zone' : '';
  els.combatStatus.textContent = `${targetText} | ${readyText} | Hostiles in sector: ${hostileCount}${pvpText}`;
}

function renderCharacterState() {
  state.render.lastCharacterRenderAt = Date.now();
  if (!state.selectedCharacterState) {
    els.characterState.textContent = 'No character selected';
    els.inventoryList.innerHTML = '<li class="inventory-empty">No cargo</li>';
    els.inventorySummary.textContent = 'Cargo: 0/0';
    state.onboarding = null;
    renderOnboarding();
    renderShipState();
    renderWeaponOptions();
    return;
  }

  els.characterState.textContent = JSON.stringify(state.selectedCharacterState, null, 2);
  renderShipState();
  renderWeaponOptions();
  renderInventory();
  renderCrewStatus();
  renderColonyTradePanel();
  renderPlanetOwnershipInfo();
  renderOnboarding();
  renderAchievements();
  renderLeaderboard();
}

function applyRealtimeCharacter(realtimeCharacter) {
  if (!realtimeCharacter) {
    return;
  }

  const existing = state.selectedCharacterState;
  if (!existing || existing.characterId !== realtimeCharacter.characterId) {
    state.selectedCharacterState = realtimeCharacter;
    return;
  }

  state.selectedCharacterState = {
    ...existing,
    ...realtimeCharacter,
    position: realtimeCharacter.position ?? existing.position,
    velocity: realtimeCharacter.velocity ?? existing.velocity,
    navigation: realtimeCharacter.navigation ?? existing.navigation,
    combat: realtimeCharacter.combat ?? existing.combat
  };
}

function renderShipState() {
  const character = state.selectedCharacterState;
  if (!character || !character.shipProgress) {
    els.shipState.innerHTML = '<div class="ship-state-empty">No ship selected</div>';
    els.skillsVisual.innerHTML = '';
    els.skillMiningBtn.disabled = true;
    els.skillEngineBtn.disabled = true;
    els.skillFuelBtn.disabled = true;
    renderShipShowroom();
    return;
  }

  const progress = character.shipProgress;
  const skills = progress.skills || {};
  const ship = character.activeShip;
  const fuel = character.navigation?.fuel ?? 0;
  const fuelMax = character.navigation?.fuelMax ?? 0;
  const cargoUsed = Number(character.cargoUsed || 0);
  const cargoLimit = Number(character.cargoLimit || 0);

  const shipName = ship ? ship.displayName : 'Unknown Ship';
  const shipClass = ship ? ship.class : '???';
  const hullCur = ship ? ship.hull : 0;
  const hullMax = ship ? ship.hullMax : 1;
  const shieldCur = ship ? ship.shield : 0;
  const shieldMax = ship ? ship.shieldMax : 1;
  const xpCur = progress.xp || 0;
  const xpNext = progress.nextLevelXp || 1;
  const sp = progress.skillPoints || 0;

  function barHtml(label, current, max, barClass) {
    const pct = max > 0 ? clamp((current / max) * 100, 0, 100) : 0;
    return `<div class="ship-bar-row">
      <span class="ship-bar-label">${label}</span>
      <div class="ship-bar-track"><div class="ship-bar-fill ${barClass}" style="width:${pct.toFixed(1)}%"></div></div>
      <span class="ship-bar-value">${Math.round(current)}/${Math.round(max)}</span>
    </div>`;
  }

  els.shipState.innerHTML = `
    <div class="ship-card-header">
      <span class="ship-card-name">${shipName}</span>
      <span class="ship-card-class">${shipClass}</span>
    </div>
    <div class="ship-card-bars">
      ${barHtml('Hull', hullCur, hullMax, 'bar-hull')}
      ${barHtml('Shield', shieldCur, shieldMax, 'bar-shield')}
      ${barHtml('Cargo', cargoUsed, cargoLimit, 'bar-cargo')}
      ${barHtml('Fuel', fuel, fuelMax, 'bar-fuel')}
    </div>
    <div class="ship-card-xp">
      <span class="ship-card-xp-label">Lv ${progress.level}</span>
      <div class="ship-card-xp-track"><div class="ship-card-xp-fill" style="width:${clamp((xpCur / xpNext) * 100, 0, 100).toFixed(1)}%"></div></div>
      <span class="ship-card-xp-text">${Math.round(xpCur)}/${Math.round(xpNext)} XP</span>
    </div>
    <span class="ship-card-sp ${sp > 0 ? 'has-points' : ''}">Skill Points: ${sp}</span>
  `;

  renderSkillVisual(progress);
  renderShipShowroom();

  const canUpgrade = Boolean(state.token) && Boolean(state.selectedCharacterId) && sp > 0;
  const maxSkillLevel = progress.maxSkillLevel || 10;
  els.skillMiningBtn.disabled = !canUpgrade || (skills.mining || 0) >= maxSkillLevel;
  els.skillEngineBtn.disabled = !canUpgrade || (skills.engine || 0) >= maxSkillLevel;
  els.skillFuelBtn.disabled = !canUpgrade || (skills.fuel || 0) >= maxSkillLevel;
}

function renderSkillVisual(progress) {
  const skills = progress.skills || {};
  const maxSkill = progress.maxSkillLevel || 10;
  const skillDefs = [
    { key: 'Mining', value: skills.mining || 0, bonusFn: (v) => `+${v * 8}%` },
    { key: 'Engine', value: skills.engine || 0, bonusFn: (v) => `+${v * 6}%` },
    { key: 'Fuel', value: skills.fuel || 0, bonusFn: (v) => `+${v * 8}%` }
  ];

  els.skillsVisual.innerHTML = '';
  for (const skill of skillDefs) {
    const meter = document.createElement('div');
    meter.className = 'skill-meter';

    const head = document.createElement('div');
    head.className = 'skill-meter-head';
    const bonusText = skill.value > 0 ? ` (${skill.bonusFn(skill.value)})` : '';
    head.innerHTML = `<span>${skill.key}</span><span>${skill.value}/${maxSkill}${bonusText}</span>`;

    const track = document.createElement('div');
    track.className = 'skill-meter-track';

    const fill = document.createElement('div');
    fill.className = 'skill-meter-fill';
    fill.style.width = `${clamp((skill.value / maxSkill) * 100, 0, 100)}%`;

    track.appendChild(fill);
    meter.appendChild(head);
    meter.appendChild(track);

    els.skillsVisual.appendChild(meter);
  }
}

const SHIP_ROLES = {
  SCOUT_MK1: 'Balanced explorer. Fast and versatile.',
  MINER_MK1: 'Built for extraction. Best mining rate and good cargo.',
  INTERCEPTOR_MK1: 'Combat specialist. Highest hull, fastest weapons.',
  HAULER_MK1: 'Freight runner. Massive cargo hold for bulk trading.',
  CRUISER_MK1: 'Endgame powerhouse. Superior in all categories.'
};

async function fetchShipCatalog() {
  if (state.shipCatalog) return;
  try {
    const result = await api('/api/ships/catalog');
    state.shipCatalog = result.ships || [];
    renderShipShowroom();
  } catch (err) {
    // Catalog fetch is best-effort; showroom will show fallback text
  }
}

function renderShipShowroom() {
  if (!els.shipShowroom) return;
  const catalog = state.shipCatalog;
  if (!catalog || !catalog.length) {
    els.shipShowroom.innerHTML = '<p class="status">Ship catalog unavailable. Connect to load.</p>';
    return;
  }

  const character = state.selectedCharacterState;
  const coin = Number(character?.coin || 0);
  const activeShipCode = character?.activeShip?.shipCode || null;

  // Skip rebuild if nothing relevant changed (avoids DOM churn on 220ms ticks)
  const cacheKey = `${activeShipCode}|${coin}`;
  if (els.shipShowroom._showroomKey === cacheKey) return;
  els.shipShowroom._showroomKey = cacheKey;

  // Build a set of ship codes the character owns
  // The server only exposes activeShip; we treat the active ship as owned
  const ownedCodes = new Set();
  if (activeShipCode) ownedCodes.add(activeShipCode);

  els.shipShowroom.innerHTML = '';

  for (const ship of catalog) {
    const isActive = ship.code === activeShipCode;
    const isOwned = ownedCodes.has(ship.code);
    const canAfford = ship.price > 0 && coin >= ship.price && !isOwned;
    const isFree = ship.price === 0;

    const card = document.createElement('div');
    card.className = 'showroom-card' + (isActive ? ' showroom-active' : '') + (isOwned && !isActive ? ' showroom-owned' : '');

    // Header with name and badges
    let badgesHtml = '';
    if (isActive) badgesHtml += '<span class="showroom-badge badge-active">Active</span>';
    else if (isOwned) badgesHtml += '<span class="showroom-badge badge-owned">Owned</span>';

    // Price display
    let priceHtml;
    if (isFree) {
      priceHtml = '<span class="showroom-price price-free">Starter Ship</span>';
    } else if (isOwned) {
      priceHtml = `<span class="showroom-price price-afford">${ship.price.toLocaleString()} cr</span>`;
    } else if (canAfford) {
      priceHtml = `<span class="showroom-price price-afford">${ship.price.toLocaleString()} cr</span>`;
    } else {
      priceHtml = `<span class="showroom-price price-expensive">${ship.price.toLocaleString()} cr</span>`;
    }

    // Buy button
    let actionHtml = '';
    if (isActive) {
      actionHtml = '';
    } else if (isOwned) {
      actionHtml = '';
    } else if (isFree) {
      actionHtml = '';
    } else if (canAfford) {
      actionHtml = `<button class="showroom-buy-btn" data-ship="${ship.code}">Buy Ship</button>`;
    } else {
      actionHtml = `<button class="showroom-buy-btn" disabled>Need ${(ship.price - coin).toLocaleString()} more cr</button>`;
    }

    card.innerHTML = `
      <div class="showroom-header">
        <span class="showroom-name">${ship.displayName}</span>
        <div class="showroom-badges">${badgesHtml}</div>
      </div>
      <div class="showroom-role">${SHIP_ROLES[ship.code] || ship.class}</div>
      <div class="showroom-stats">
        <div class="showroom-stat"><span class="showroom-stat-value">${ship.hull}</span><span class="showroom-stat-label">Hull</span></div>
        <div class="showroom-stat"><span class="showroom-stat-value">${ship.shield}</span><span class="showroom-stat-label">Shield</span></div>
        <div class="showroom-stat"><span class="showroom-stat-value">${ship.cargoCapacity}</span><span class="showroom-stat-label">Cargo</span></div>
        <div class="showroom-stat"><span class="showroom-stat-value">${ship.miningRate}</span><span class="showroom-stat-label">Mining</span></div>
        <div class="showroom-stat"><span class="showroom-stat-value">${ship.warpSpeed}</span><span class="showroom-stat-label">Warp</span></div>
        <div class="showroom-stat"><span class="showroom-stat-value">${ship.moduleSlots}</span><span class="showroom-stat-label">Slots</span></div>
        <div class="showroom-stat"><span class="showroom-stat-value">${ship.crewCapacity}</span><span class="showroom-stat-label">Crew</span></div>
        <div class="showroom-stat"><span class="showroom-stat-value">T${ship.tier}</span><span class="showroom-stat-label">Tier</span></div>
      </div>
      <div class="showroom-footer">
        ${priceHtml}
        ${actionHtml}
      </div>
    `;

    // Attach buy handler
    const buyBtn = card.querySelector('.showroom-buy-btn:not([disabled])');
    if (buyBtn) {
      buyBtn.addEventListener('click', () => attemptBuyShip(ship.code, ship.displayName));
    }

    els.shipShowroom.appendChild(card);
  }
}

async function attemptBuyShip(shipCode, shipName) {
  if (!state.selectedCharacterId) {
    log('Select a character first.', true);
    return;
  }
  try {
    const result = await api('/api/ships/buy', {
      method: 'POST',
      body: {
        characterId: state.selectedCharacterId,
        shipCode
      }
    });
    if (result.character) {
      state.selectedCharacterState = result.character;
      const idx = state.characters.findIndex((item) => item.characterId === result.character.characterId);
      if (idx >= 0) {
        state.characters[idx] = result.character;
      }
    }
    // Invalidate showroom cache so it rebuilds with new ship/coin state
    if (els.shipShowroom) els.shipShowroom._showroomKey = null;
    renderCharacterState();
    persistOfflineSnapshot();
    log(`Purchased ${shipName}!`);
  } catch (error) {
    log(error.message || 'Ship purchase not yet available on this server.', true);
  }
}

function renderInventory() {
  const character = state.selectedCharacterState;
  const entries = character?.inventoryEntries || [];
  els.inventoryList.innerHTML = '';

  if (!entries.length) {
    els.inventoryList.innerHTML = '<li class="inventory-empty">Cargo hold empty</li>';
  } else {
    for (const entry of entries) {
      const item = document.createElement('li');
      item.className = 'inventory-item';
      item.innerHTML = `<span>${titleCaseResource(entry.resourceCode)}</span><strong>${entry.amount}</strong>`;
      els.inventoryList.appendChild(item);
    }
  }

  const used = Number(character?.cargoUsed || 0);
  const limit = Number(character?.cargoLimit || 0);
  els.inventorySummary.textContent = `Cargo: ${used}/${limit}`;

  // Populate resource dropdowns
  updateResourceDropdowns(entries);
}

function updateResourceDropdowns(inventoryEntries) {
  // Mine dropdown: resources available at nearby node
  const mineSelect = els.mineResource;
  if (mineSelect && mineSelect.tagName === 'SELECT') {
    // Skip rebuild if user has the dropdown open
    if (document.activeElement !== mineSelect) {
      const nodes = state.world?.nodes || [];
      const locationNode = state.selectedCharacterState?.locationNode;
      const nearNode = nodes.find((n) => n.code === locationNode);
      const newCodes = nearNode?.resources ? Object.keys(nearNode.resources).sort().join(',') : '';
      if (mineSelect._cacheKey !== newCodes) {
        const prevMine = mineSelect.value;
        mineSelect.innerHTML = '<option value="">Any resource</option>';
        if (nearNode?.resources) {
          for (const code of Object.keys(nearNode.resources)) {
            const opt = document.createElement('option');
            opt.value = code;
            opt.textContent = titleCaseResource(code);
            mineSelect.appendChild(opt);
          }
        }
        mineSelect.value = prevMine || '';
        mineSelect._cacheKey = newCodes;
      }
    }
    mineSelect.disabled = !state.selectedCharacterId;
  }

  // Sell dropdown: resources in cargo
  const sellSelect = els.sellResource;
  if (sellSelect && sellSelect.tagName === 'SELECT') {
    // Skip rebuild if user has the dropdown open
    if (document.activeElement !== sellSelect) {
      const newKey = inventoryEntries.map((e) => `${e.resourceCode}:${e.amount}`).join(',');
      if (sellSelect._cacheKey !== newKey) {
        const prevSell = sellSelect.value;
        sellSelect.innerHTML = '<option value="">Select resource...</option>';
        for (const entry of inventoryEntries) {
          const opt = document.createElement('option');
          opt.value = entry.resourceCode;
          opt.textContent = `${titleCaseResource(entry.resourceCode)} (${entry.amount})`;
          sellSelect.appendChild(opt);
        }
        sellSelect.value = prevSell || '';
        sellSelect._cacheKey = newKey;
      }
    }
    sellSelect.disabled = !state.selectedCharacterId;

    // Auto-set sell amount to max when resource is selected
    if (!sellSelect._changeWired) {
      sellSelect.addEventListener('change', () => {
        const selected = sellSelect.value;
        const entry = (state.selectedCharacterState?.inventoryEntries || []).find((e) => e.resourceCode === selected);
        if (entry && els.sellAmount) {
          els.sellAmount.value = entry.amount;
        }
      });
      sellSelect._changeWired = true;
    }
  }
}

function renderActiveEvents() {
  if (!els.activeEventsList) return;

  const events = state.world?.activeEvents || [];
  if (!events.length) {
    els.activeEventsList.innerHTML = '<li class="event-none">No active events</li>';
    return;
  }

  const now = Date.now();
  els.activeEventsList.innerHTML = events.map((event) => {
    const remaining = Math.max(0, Math.ceil((event.expiresAt - now) / 1000));
    const minutes = Math.floor(remaining / 60);
    const seconds = remaining % 60;
    const timeStr = minutes + ':' + String(seconds).padStart(2, '0');

    let icon = '';
    let cssClass = '';
    switch (event.type) {
      case 'ASTEROID_STORM':
        icon = 'STORM';
        cssClass = 'event-storm';
        break;
      case 'PIRATE_RAID':
        icon = 'RAID';
        cssClass = event.raidComplete ? 'event-raid-done' : 'event-raid';
        break;
      case 'TRADE_BOOM':
        icon = 'BOOM';
        cssClass = 'event-boom';
        break;
      case 'DISTRESS_SIGNAL':
        icon = 'SOS';
        cssClass = event.claimedByCharacterId ? 'event-sos-claimed' : 'event-sos';
        break;
      default:
        icon = 'EVT';
        cssClass = 'event-generic';
    }

    return '<li class="event-item ' + cssClass + '"><span class="event-badge">[' + icon + ']</span> ' + event.description + ' <span class="event-timer">(' + timeStr + ')</span></li>';
  }).join('');
}


function renderFactionReputation() {
  const panel = els.factionReputationPanel;
  const indicator = els.factionBonusIndicator;
  if (!panel) return;

  if (!state.factionReputation || !state.factionReputation.factions) {
    panel.innerHTML = '<div class="status">No faction data loaded</div>';
    if (indicator) indicator.textContent = '';
    return;
  }

  const rep = state.factionReputation;
  const factionColors = {
    AURORA_LEAGUE: '#4fc3f7',
    IRON_SYNDICATE: '#ef5350',
    OUTLAND_COLLECTIVE: '#ffd54f'
  };

  const levelColors = {
    HOSTILE: '#d32f2f',
    UNFRIENDLY: '#ff7043',
    NEUTRAL: '#9e9e9e',
    FRIENDLY: '#66bb6a',
    ALLIED: '#42a5f5'
  };

  const bars = rep.factions.map((f) => {
    const pct = Math.max(0, Math.min(100, ((f.value + 1000) / 2000) * 100));
    const color = factionColors[f.faction] || '#888';
    const levelColor = levelColors[f.level] || '#888';
    const ownTag = f.isOwn ? ' <span class="faction-own-tag">(Your Faction)</span>' : '';
    return `<div class="faction-rep-row">
      <div class="faction-rep-header">
        <span class="faction-rep-name" style="color:${color}">${f.displayName}${ownTag}</span>
        <span class="faction-rep-level" style="color:${levelColor}">${f.level}</span>
      </div>
      <div class="faction-rep-bar-track">
        <div class="faction-rep-bar-fill" style="width:${pct}%;background:${color}"></div>
        <div class="faction-rep-bar-marker" style="left:50%"></div>
      </div>
      <div class="faction-rep-value">${f.value} rep</div>
    </div>`;
  }).join('');

  panel.innerHTML = bars;

  // Show active bonus near ship state
  if (indicator) {
    const bonuses = rep.bonuses || {};
    const parts = [];
    if (bonuses.mining > 1) parts.push(`Mining +${Math.round((bonuses.mining - 1) * 100)}%`);
    if (bonuses.damage > 1) parts.push(`Damage +${Math.round((bonuses.damage - 1) * 100)}%`);
    if (bonuses.trade > 1) parts.push(`Trade +${Math.round((bonuses.trade - 1) * 100)}%`);
    indicator.textContent = parts.length ? `Faction Bonus: ${parts.join(', ')}` : '';
  }
}

function renderOnboarding() {
  if (!state.selectedCharacterId) {
    els.onboardingStatus.textContent = 'Onboarding unavailable';
    return;
  }

  const onboarding = state.onboarding;
  if (!onboarding) {
    els.onboardingStatus.textContent = 'Onboarding loading...';
    return;
  }

  const milestoneLines = (onboarding.milestones || []).map(
    (milestone) =>
      `L${milestone.level}: ${milestone.objective} (${milestone.current}/${milestone.required}) ${milestone.complete ? 'DONE' : '...'}`
  );

  els.onboardingStatus.textContent = [
    `Tutorial: ${onboarding.tutorialCompleted ? 'Complete' : `Stage ${onboarding.tutorialStage}`}`,
    `Objective: ${onboarding.objective}`,
    milestoneLines.length ? milestoneLines.join('\n') : 'No milestones'
  ].join('\n');
}

function renderAchievements() {
  if (!state.selectedCharacterId) {
    els.achievementsPanel.textContent = 'No character selected';
    return;
  }

  const data = state.achievements;
  if (!data) {
    els.achievementsPanel.textContent = 'Achievements loading...';
    return;
  }

  const lines = [];

  if (data.earned && data.earned.length) {
    lines.push('-- Earned --');
    for (const a of data.earned) {
      lines.push(`[*] ${a.name}: ${a.description} (+${a.rewardXp} XP, +${a.rewardCoin} cr)`);
    }
  }

  if (data.progress && data.progress.length) {
    lines.push('');
    lines.push('-- In Progress --');
    for (const a of data.progress) {
      const bar = `[${'#'.repeat(Math.round(a.percent / 10))}${'.'.repeat(10 - Math.round(a.percent / 10))}]`;
      lines.push(`${bar} ${a.name}: ${a.description} (${a.current}/${a.threshold} - ${a.percent}%)`);
    }
  }

  if (!lines.length) {
    lines.push('No achievements available.');
  }

  els.achievementsPanel.textContent = lines.join('\n');
}

function renderLeaderboard() {
  const data = state.leaderboard;
  if (!data) {
    els.leaderboardPanel.textContent = 'No leaderboard loaded';
    return;
  }

  const header = `Leaderboard: ${data.category}`;
  const lines = (data.entries || []).map((entry, index) => {
    return `${String(index + 1).padStart(2, ' ')}. ${entry.name} [${entry.faction}] Lv${entry.level} - ${entry.value}`;
  });

  els.leaderboardPanel.textContent = lines.length
    ? `${header}\n${lines.join('\n')}`
    : `${header}\nNo entries`;
}

function logNewAchievements(newAchievements) {
  if (!newAchievements || !newAchievements.length) {
    return;
  }
  for (const a of newAchievements) {
    log(`Achievement Unlocked: ${a.name} - ${a.description} (+${a.rewardXp} XP, +${a.rewardCoin} cr)`);
    showToast(`Achievement: ${a.name} (+${a.rewardXp} XP, +${a.rewardCoin} cr)`, 'achievement');
  }
  refreshAchievements();
}

function renderMarketSummary() {
  const character = state.selectedCharacterState;
  const nav = character?.navigation;
  const isDocked = nav?.docked && nav?.dockedNodeType === 'station';
  const isDockedPlanet = nav?.docked && nav?.dockedNodeType === 'planet';

  if (els.marketDockStatus) {
    if (isDocked) {
      els.marketDockStatus.textContent = 'Docked at station';
      els.marketDockStatus.className = 'market-dock-badge docked';
    } else if (isDockedPlanet) {
      els.marketDockStatus.textContent = 'At planet — use Colony Trade in Actions tab';
      els.marketDockStatus.className = 'market-dock-badge undocked';
    } else {
      els.marketDockStatus.textContent = 'Not docked — dock at a station to trade';
      els.marketDockStatus.className = 'market-dock-badge undocked';
    }
  }

  if (els.marketSummaryListings) {
    const ownListings = state.marketListings.filter(
      (l) => l.sellerCharacterId === state.selectedCharacterId
    ).length;
    const limit = state.account?.entitlements?.marketListingLimit || 10;
    els.marketSummaryListings.textContent = 'Your Listings: ' + ownListings + '/' + limit;
  }
}

function renderMarketCargo() {
  if (!els.marketCargoList) return;
  els.marketCargoList.innerHTML = '';

  const character = state.selectedCharacterState;
  const entries = character?.inventoryEntries || [];

  if (!entries.length) {
    const empty = document.createElement('li');
    empty.className = 'market-cargo-empty';
    empty.textContent = 'Cargo hold empty - mine resources first';
    els.marketCargoList.appendChild(empty);
    return;
  }

  for (const entry of entries) {
    const li = document.createElement('li');
    li.className = 'market-cargo-item';

    const nameEl = document.createElement('span');
    nameEl.className = 'market-cargo-name';
    nameEl.textContent = titleCaseResource(entry.resourceCode);

    const amountEl = document.createElement('span');
    amountEl.className = 'market-cargo-amount';
    amountEl.textContent = 'x' + entry.amount;

    const sellBtn = document.createElement('button');
    sellBtn.className = 'market-cargo-sell-btn';
    sellBtn.textContent = 'List on Market';
    sellBtn.setAttribute('data-resource', entry.resourceCode);
    sellBtn.setAttribute('data-amount', String(entry.amount));
    sellBtn.addEventListener('click', function() {
      openMarketCreateForm(this.getAttribute('data-resource'), Number(this.getAttribute('data-amount')));
    });

    li.appendChild(nameEl);
    li.appendChild(amountEl);
    li.appendChild(sellBtn);
    els.marketCargoList.appendChild(li);
  }
}

function openMarketCreateForm(resourceCode, amount) {
  if (!els.marketCreateForm) return;
  els.marketCreateForm.classList.remove('hidden');
  els.listResource.value = resourceCode || '';
  els.listAmount.value = amount || 10;
  const basePrice = RESOURCE_BASE_PRICES[resourceCode] || 10;
  els.listPrice.value = basePrice;
  if (els.marketCreateTitle) {
    els.marketCreateTitle.textContent = resourceCode
      ? 'List ' + titleCaseResource(resourceCode)
      : 'Create Listing';
  }
  els.listResource.focus();
}

function closeMarketCreateForm() {
  if (els.marketCreateForm) {
    els.marketCreateForm.classList.add('hidden');
  }
}

function renderMarketListings() {
  renderMarketSummary();
  renderMarketCargo();

  if (!els.marketListings) return;
  els.marketListings.innerHTML = '';

  if (!state.selectedCharacterId) {
    const msg = document.createElement('div');
    msg.className = 'market-empty-msg';
    msg.textContent = 'Select a character to view marketplace.';
    els.marketListings.appendChild(msg);
    return;
  }

  if (!state.marketListings.length) {
    const emptyMsg = document.createElement('div');
    emptyMsg.className = 'market-empty-msg';
    emptyMsg.textContent = 'No open listings. Be the first to sell!';
    els.marketListings.appendChild(emptyMsg);
    return;
  }

  for (const listing of state.marketListings) {
    const card = document.createElement('div');
    const isOwn = listing.sellerCharacterId === state.selectedCharacterId;
    const basePrice = RESOURCE_BASE_PRICES[listing.resourceCode] || 0;
    const isGoodDeal = basePrice > 0 && listing.unitPrice < basePrice;
    const isExpensive = basePrice > 0 && listing.unitPrice > basePrice * 1.5;

    let cardClass = 'market-listing-card';
    if (isOwn) cardClass += ' listing-own';
    else if (isGoodDeal) cardClass += ' listing-good-deal';
    else if (isExpensive) cardClass += ' listing-expensive';
    card.className = cardClass;

    const topRow = document.createElement('div');
    topRow.className = 'market-listing-top';
    const resName = document.createElement('span');
    resName.className = 'market-listing-resource';
    resName.textContent = titleCaseResource(listing.resourceCode);
    const listIdSpan = document.createElement('span');
    listIdSpan.className = 'market-listing-id';
    listIdSpan.textContent = '#' + listing.listingId + (isOwn ? ' (yours)' : '');
    topRow.appendChild(resName);
    topRow.appendChild(listIdSpan);
    card.appendChild(topRow);

    const detailsRow = document.createElement('div');
    detailsRow.className = 'market-listing-details';

    const qtySpan = document.createElement('span');
    qtySpan.textContent = 'Qty: ' + (listing.amountRemaining || 0);
    detailsRow.appendChild(qtySpan);

    const priceSpan = document.createElement('span');
    priceSpan.className = 'market-listing-price';
    if (isGoodDeal) priceSpan.classList.add('price-good');
    else if (isExpensive) priceSpan.classList.add('price-high');
    else priceSpan.classList.add('price-fair');
    priceSpan.textContent = 'Price: ' + listing.unitPrice + ' cr';
    detailsRow.appendChild(priceSpan);

    const totalSpan = document.createElement('span');
    totalSpan.className = 'market-listing-total';
    totalSpan.textContent = 'Total: ' + (listing.unitPrice * (listing.amountRemaining || 0)) + ' cr';
    detailsRow.appendChild(totalSpan);

    const sectorSpan = document.createElement('span');
    sectorSpan.className = 'market-listing-seller';
    sectorSpan.textContent = 'Sector: ' + (listing.sectorCode || '?');
    detailsRow.appendChild(sectorSpan);

    card.appendChild(detailsRow);

    const actionsDiv = document.createElement('div');
    actionsDiv.className = 'market-listing-actions';

    if (isOwn) {
      const cancelBtn = document.createElement('button');
      cancelBtn.className = 'market-cancel-btn';
      cancelBtn.textContent = 'Cancel Listing';
      cancelBtn.setAttribute('data-listing-id', String(listing.listingId));
      cancelBtn.addEventListener('click', function() {
        els.buyListingId.value = this.getAttribute('data-listing-id');
        cancelMarketListing();
      });
      actionsDiv.appendChild(cancelBtn);
    } else {
      const buyInput = document.createElement('input');
      buyInput.type = 'number';
      buyInput.min = '1';
      buyInput.max = String(listing.amountRemaining || 1);
      buyInput.value = String(listing.amountRemaining || 1);
      buyInput.className = 'market-buy-input';
      buyInput.setAttribute('aria-label', 'Buy amount');

      const buyBtn = document.createElement('button');
      buyBtn.className = 'market-buy-btn';
      buyBtn.textContent = 'Buy';
      buyBtn.setAttribute('data-listing-id', String(listing.listingId));
      buyBtn.addEventListener('click', function() {
        els.buyListingId.value = this.getAttribute('data-listing-id');
        const inp = this.previousElementSibling;
        els.buyAmount.value = inp ? inp.value : '1';
        buyMarketListing();
      });

      actionsDiv.appendChild(buyInput);
      actionsDiv.appendChild(buyBtn);
    }

    card.appendChild(actionsDiv);
    els.marketListings.appendChild(card);
  }
}

function renderChatLog() {
  if (!state.selectedCharacterId) {
    els.chatLog.textContent = 'Select a character to use chat.';
    return;
  }

  if (!state.chatMessages.length) {
    els.chatLog.textContent = 'No chat yet';
    return;
  }

  const lines = state.chatMessages.map((message) => {
    const at = new Date(message.createdAt || Date.now()).toLocaleTimeString();
    return `[${at}] [${message.channel}] ${message.fromPilot}: ${message.text}`;
  });
  els.chatLog.textContent = lines.join('\n');
}

function getQuestObjectiveLabel(objective) {
  if (!objective) return '';
  switch (objective.kind) {
    case 'mine': return 'Mine ' + titleCaseResource(objective.resource);
    case 'deliver': return 'Deliver ' + titleCaseResource(objective.resource) + (objective.destination ? ' to ' + objective.destination : '');
    case 'defeat': return 'Defeat ' + titleCaseResource(objective.target || 'hostiles');
    case 'scan': return 'Scan ' + titleCaseResource(objective.target || 'anomalies');
    case 'escort': return 'Escort ' + titleCaseResource(objective.target || 'convoy');
    default: return objective.kind || 'Unknown';
  }
}

function createQuestCard(quest, type) {
  const li = document.createElement('li');
  li.className = 'quest-card';

  // Header with title and type badge
  const header = document.createElement('div');
  header.className = 'quest-card-header';

  const badge = document.createElement('span');
  badge.className = 'quest-type-badge quest-type-' + (quest.questType || 'MINING');
  badge.textContent = quest.questType || 'QUEST';

  const titleSpan = document.createElement('span');
  titleSpan.className = 'quest-card-title';
  titleSpan.textContent = quest.displayName;

  header.appendChild(badge);
  header.appendChild(titleSpan);
  li.appendChild(header);

  // Description
  const desc = document.createElement('div');
  desc.className = 'quest-card-desc';
  desc.textContent = quest.description;
  li.appendChild(desc);

  // Objectives detail
  const objectives = quest.objectives || [];
  for (const obj of objectives) {
    if (type === 'active') {
      // Progress bar for active quests
      const current = obj.current || 0;
      const required = obj.amount || 0;
      const pct = required > 0 ? Math.min(100, Math.round((current / required) * 100)) : 0;
      const isComplete = current >= required;

      const objLabel = document.createElement('div');
      objLabel.className = 'quest-objective-detail';
      objLabel.textContent = getQuestObjectiveLabel(obj);
      li.appendChild(objLabel);

      const progressWrap = document.createElement('div');
      progressWrap.className = 'quest-progress-wrap';

      const progressHeader = document.createElement('div');
      progressHeader.className = 'quest-progress-header';
      progressHeader.innerHTML = '<span>' + current + '/' + required + '</span><span>' + pct + '%</span>';

      const track = document.createElement('div');
      track.className = 'quest-progress-track';

      const fill = document.createElement('div');
      fill.className = 'quest-progress-fill' + (isComplete ? ' quest-complete' : '');
      fill.style.width = pct + '%';

      track.appendChild(fill);
      progressWrap.appendChild(progressHeader);
      progressWrap.appendChild(track);
      li.appendChild(progressWrap);

      // Location hint for delivery quests
      if (obj.kind === 'deliver' && obj.destination && !isComplete) {
        const hint = document.createElement('div');
        hint.className = 'quest-location-hint';
        hint.textContent = 'Destination: ' + obj.destination;
        li.appendChild(hint);
      }
    } else {
      // Available quest: show objective text
      const objLabel = document.createElement('div');
      objLabel.className = 'quest-objective-detail';
      objLabel.textContent = getQuestObjectiveLabel(obj) + ': ' + (obj.amount || 0);
      li.appendChild(objLabel);
    }
  }

  // Rewards and meta
  const meta = document.createElement('div');
  meta.className = 'quest-card-meta';

  const coinReward = document.createElement('span');
  coinReward.className = 'quest-reward';
  coinReward.textContent = (quest.rewards?.coin ?? 0) + ' cr';
  meta.appendChild(coinReward);

  const xpReward = document.createElement('span');
  xpReward.className = 'quest-xp-reward';
  xpReward.textContent = (quest.rewards?.xp ?? 0) + ' XP';
  meta.appendChild(xpReward);

  if (type === 'available') {
    const levelReq = document.createElement('span');
    levelReq.className = 'quest-level-req';
    levelReq.textContent = 'Lv ' + (quest.minLevel || 1) + '-' + (quest.maxLevel || 10);
    meta.appendChild(levelReq);

    const tierInfo = document.createElement('span');
    tierInfo.className = 'quest-level-req';
    tierInfo.textContent = 'T' + (quest.tier || 1);
    meta.appendChild(tierInfo);
  }

  li.appendChild(meta);

  // Action button
  if (type === 'available') {
    const btn = document.createElement('button');
    btn.textContent = 'Accept Quest';
    btn.addEventListener('click', () => acceptQuest(quest.templateCode));
    li.appendChild(btn);
  } else {
    const allComplete = objectives.every((o) => (o.current || 0) >= (o.amount || 0));
    const btn = document.createElement('button');
    btn.textContent = allComplete ? 'Turn In' : 'Turn In';
    if (allComplete) {
      btn.className = 'quest-turnin-ready';
    }
    btn.addEventListener('click', () => completeQuest(quest.questInstanceId));
    li.appendChild(btn);
  }

  return li;
}

function renderQuests() {
  els.availableQuests.innerHTML = '';
  els.activeQuests.innerHTML = '';

  const filter = state.questFilter || 'ALL';

  for (const quest of state.availableQuests) {
    if (filter !== 'ALL' && quest.questType !== filter) continue;
    els.availableQuests.appendChild(createQuestCard(quest, 'available'));
  }

  if (filter !== 'ALL' && els.availableQuests.children.length === 0) {
    const emptyLi = document.createElement('li');
    emptyLi.className = 'quest-card-desc';
    emptyLi.textContent = 'No ' + filter.toLowerCase() + ' quests available at your level.';
    els.availableQuests.appendChild(emptyLi);
  }

  for (const quest of state.activeQuests) {
    els.activeQuests.appendChild(createQuestCard(quest, 'active'));
  }
}

function formatCountdown(ms) {
  if (ms <= 0) return '00:00:00';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

function startDailyResetTimer() {
  if (state.dailyResetTimerHandle) {
    clearInterval(state.dailyResetTimerHandle);
  }
  function tick() {
    if (!state.dailyNextResetAt) {
      els.dailyResetTimer.textContent = '';
      return;
    }
    const remaining = state.dailyNextResetAt - Date.now();
    if (remaining <= 0) {
      els.dailyResetTimer.textContent = 'Resetting...';
      refreshDailies();
      return;
    }
    els.dailyResetTimer.textContent = 'Resets in ' + formatCountdown(remaining);
  }
  tick();
  state.dailyResetTimerHandle = setInterval(tick, 1000);
}

function renderDailies() {
  els.dailyMissionsList.innerHTML = '';
  for (const mission of state.dailyMissions) {
    const li = document.createElement('li');
    li.className = 'daily-card' + (mission.completed ? ' daily-completed' : '');
    const title = document.createElement('strong');
    const checkMark = mission.completed ? '<span class="daily-check">[DONE]</span>' : '';
    title.innerHTML = checkMark + mission.displayName + ' [' + mission.questType + ']';
    const desc = document.createElement('div');
    desc.textContent = mission.description;
    const meta = document.createElement('small');
    const obj = (mission.objectives || [])[0] || {};
    const activeObj = mission.activeQuest ? (mission.activeQuest.objectives || [])[0] : null;
    const current = activeObj ? (activeObj.current || 0) : 0;
    const required = obj.amount || 0;
    if (mission.completed) {
      meta.textContent = 'Completed | Reward: ' + (mission.rewards && mission.rewards.coin || 0) + ' cr';
    } else if (mission.accepted && mission.activeQuest) {
      meta.textContent = 'Progress: ' + current + '/' + required + ' | Reward: ' + (mission.rewards && mission.rewards.coin || 0) + ' cr';
    } else {
      meta.textContent = 'Tier ' + mission.tier + ' | Reward: ' + (mission.rewards && mission.rewards.coin || 0) + ' cr (2x daily bonus)';
    }
    li.appendChild(title);
    li.appendChild(desc);
    li.appendChild(meta);
    if (!mission.completed && !mission.accepted) {
      const btn = document.createElement('button');
      btn.textContent = 'Accept Daily';
      btn.setAttribute('data-daily-index', mission.dailyIndex);
      btn.addEventListener('click', function() { acceptDailyMission(Number(this.getAttribute('data-daily-index'))); });
      li.appendChild(btn);
    } else if (mission.accepted && mission.activeQuest && !mission.completed) {
      const btn = document.createElement('button');
      btn.textContent = 'Turn In Daily';
      btn.setAttribute('data-quest-id', mission.activeQuest.questInstanceId);
      btn.addEventListener('click', function() { completeDailyMission(Number(this.getAttribute('data-quest-id'))); });
      li.appendChild(btn);
    }
    els.dailyMissionsList.appendChild(li);
  }
  const loginInfo = state.dailyLoginReward;
  if (loginInfo) {
    els.claimLoginBtn.disabled = loginInfo.claimedToday || !state.selectedCharacterId;
    const streakText = loginInfo.streak > 0
      ? 'Streak: ' + loginInfo.streak + ' day' + (loginInfo.streak !== 1 ? 's' : '') + ' (+' + loginInfo.streakBonusPercent + '% bonus)'
      : 'No streak';
    els.loginStreakInfo.textContent = streakText;
  } else {
    els.claimLoginBtn.disabled = true;
    els.loginStreakInfo.textContent = '';
  }
  startDailyResetTimer();
}

async function refreshDailies() {
  if (!state.selectedCharacterId) {
    state.dailyMissions = [];
    state.dailyLoginReward = null;
    state.dailyNextResetAt = null;
    renderDailies();
    return;
  }
  try {
    const data = await api('/api/dailies?characterId=' + state.selectedCharacterId);
    state.dailyMissions = data.missions || [];
    state.dailyLoginReward = data.loginReward || null;
    state.dailyNextResetAt = data.nextResetAt || null;
    renderDailies();
  } catch (error) {
    log(error.message, true);
  }
}

async function acceptDailyMission(dailyIndex) {
  try {
    await api('/api/dailies/accept', {
      method: 'POST',
      body: { characterId: state.selectedCharacterId, dailyIndex: dailyIndex }
    });
    await refreshDailies();
    await refreshQuests();
    log('Accepted daily mission.');
  } catch (error) {
    log(error.message, true);
  }
}

async function completeDailyMission(questInstanceId) {
  try {
    const result = await api('/api/dailies/complete', {
      method: 'POST',
      body: { characterId: state.selectedCharacterId, questInstanceId: questInstanceId }
    });
    if (result.character) {
      state.selectedCharacterState = result.character;
      renderCharacterState();
    }
    await refreshDailies();
    await refreshQuests();
    log('Daily completed. +' + result.rewardsGranted.coin + ' coin, +' + result.rewardsGranted.xp + ' XP.');
  } catch (error) {
    log(error.message, true);
  }
}

async function claimLoginReward() {
  try {
    const result = await api('/api/dailies/login-reward', {
      method: 'POST',
      body: { characterId: state.selectedCharacterId }
    });
    if (result.character) {
      state.selectedCharacterState = result.character;
      renderCharacterState();
    }
    await refreshDailies();
    log('Login reward claimed! +' + result.coin + ' coin, +' + result.xp + ' XP. Streak: ' + result.streak + ' days.');
  } catch (error) {
    log(error.message, true);
  }
}

function worldPointFromClient(clientX, clientY) {
  const rect = els.canvas.getBoundingClientRect();
  const x = ((clientX - rect.left) / rect.width) * WORLD_VIEW.width;
  const y = ((clientY - rect.top) / rect.height) * WORLD_VIEW.height;
  return { x, y };
}

function findNodeAtWorldPoint(x, y) {
  if (!state.world?.nodes) {
    return null;
  }

  for (const node of state.world.nodes) {
    const px = (node.x / 100) * WORLD_VIEW.width;
    const py = (node.y / 100) * WORLD_VIEW.height;
    const distance = Math.hypot(px - x, py - y);
    if (distance <= NODE_HIT_RADIUS) {
      return node;
    }
  }

  return null;
}

function findHostileAtWorldPoint(x, y) {
  const hostiles = state.world?.hostiles || [];
  for (const hostile of hostiles) {
    const point = worldToCanvas(hostile.x, hostile.y);
    const distance = Math.hypot(point.x - x, point.y - y);
    if (distance <= 13) {
      return hostile;
    }
  }
  const players = state.world?.players || [];
  for (const player of players) {
    const point = worldToCanvas(player.x, player.y);
    const distance = Math.hypot(point.x - x, point.y - y);
    if (distance <= 13) {
      return player;
    }
  }
  return null;
}

function ensureRealtimeSocket({ quiet = false } = {}) {
  if (state.ws && state.ws.readyState === WebSocket.OPEN && state.realtimeConnected) {
    return true;
  }

  updateRealtimeConnected(false);
  scheduleWsReconnect();

  if (!quiet) {
    const now = Date.now();
    if (now - state.lastSocketErrorLogAt >= SOCKET_ERROR_LOG_COOLDOWN_MS) {
      state.lastSocketErrorLogAt = now;
      log('Realtime socket is not connected. Reconnecting...', true);
    }
  }

  return false;
}

function sendMove(nodeCode) {
  const target = nodeCode || els.moveSelect.value || state.selectedNodeCode;
  if (!target) {
    log('Select a destination node first.', true);
    return;
  }

  if (!ensureRealtimeSocket()) {
    return;
  }

  state.ws.send(JSON.stringify({ type: 'move', nodeCode: target }));
}

function sendDock() {
  if (!ensureRealtimeSocket()) {
    return;
  }

  state.ws.send(JSON.stringify({ type: 'dock' }));
}

function sendMine() {
  if (!ensureRealtimeSocket()) {
    return;
  }

  state.ws.send(
    JSON.stringify({
      type: 'mine',
      resourceCode: els.mineResource.value.trim() || undefined
    })
  );
}

function sendJumpSector() {
  const targetSectorCode = state.selectedSectorCode || els.sectorSelect.value;
  if (!targetSectorCode) {
    log('Select a destination sector first.', true);
    return;
  }

  if (!ensureRealtimeSocket()) {
    return;
  }

  state.ws.send(
    JSON.stringify({
      type: 'jump',
      sectorCode: targetSectorCode
    })
  );
}

function sendSelectWeapon(weaponCode) {
  const normalized = String(weaponCode || '').trim().toUpperCase();
  if (!normalized) {
    return;
  }

  if (!ensureRealtimeSocket({ quiet: true })) {
    return;
  }

  state.ws.send(
    JSON.stringify({
      type: 'selectweapon',
      weaponCode: normalized
    })
  );
}

function sendFire() {
  const hasTargets = (state.world?.hostiles || []).length || (state.world?.players || []).length;
  if (!hasTargets) {
    log('No targets in this sector.', true);
    return;
  }

  if (!ensureRealtimeSocket()) {
    return;
  }

  const weaponCode = state.selectedWeaponCode || els.weaponSelect.value || undefined;
  state.ws.send(
    JSON.stringify({
      type: 'fire',
      weaponCode,
      targetCode: state.selectedTargetCode || undefined
    })
  );
}

function normalizePilotVector(x, y) {
  const magnitude = Math.hypot(x, y);
  if (magnitude <= 0.0001) {
    return { x: 0, y: 0 };
  }

  if (magnitude <= 1) {
    return {
      x: clamp(x, -1, 1),
      y: clamp(y, -1, 1)
    };
  }

  return {
    x: x / magnitude,
    y: y / magnitude
  };
}

function sendPilotVector(x, y, { force = false } = {}) {
  if (!ensureRealtimeSocket()) {
    return;
  }

  const vector = normalizePilotVector(x, y);
  const now = Date.now();
  const intervalOk = now - state.pilot.lastSentAt >= PILOT_SEND_INTERVAL_MS;
  const delta = Math.hypot(vector.x - state.pilot.lastX, vector.y - state.pilot.lastY);

  if (!force && !intervalOk && delta < 0.08) {
    return;
  }

  state.pilot.lastSentAt = now;
  state.pilot.lastX = vector.x;
  state.pilot.lastY = vector.y;

  state.ws.send(
    JSON.stringify({
      type: 'pilot',
      x: Number(vector.x.toFixed(3)),
      y: Number(vector.y.toFixed(3))
    })
  );
}

function sendStopPilot({ force = false } = {}) {
  if (!ensureRealtimeSocket({ quiet: true })) {
    return;
  }

  if (!force && Math.hypot(state.pilot.lastX, state.pilot.lastY) < 0.0001) {
    return;
  }

  state.ws.send(JSON.stringify({ type: 'stoppilot' }));
  state.pilot.lastX = 0;
  state.pilot.lastY = 0;
  state.pilot.lastSentAt = Date.now();
}

function resetJoystick() {
  state.joystick.active = false;
  state.joystick.pointerId = null;
  state.joystick.dx = 0;
  state.joystick.dy = 0;
  els.joystickThumb.style.setProperty('--x', '0px');
  els.joystickThumb.style.setProperty('--y', '0px');
  els.joystickStatus.textContent = 'Joystick idle';
}

function updateJoystickFromClient(clientX, clientY) {
  const rect = els.joystickBase.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;

  let dx = clientX - cx;
  let dy = clientY - cy;
  const distance = Math.hypot(dx, dy);

  if (distance > JOYSTICK_RADIUS) {
    dx = (dx / distance) * JOYSTICK_RADIUS;
    dy = (dy / distance) * JOYSTICK_RADIUS;
  }

  state.joystick.dx = dx;
  state.joystick.dy = dy;

  els.joystickThumb.style.setProperty('--x', `${dx.toFixed(1)}px`);
  els.joystickThumb.style.setProperty('--y', `${dy.toFixed(1)}px`);

  const nx = dx / JOYSTICK_RADIUS;
  const ny = dy / JOYSTICK_RADIUS;

  const magnitude = Math.hypot(nx, ny);
  if (magnitude < 0.14) {
    els.joystickStatus.textContent = 'Joystick idle';
    sendStopPilot();
    return;
  }

  els.joystickStatus.textContent = `Thrust: ${Math.round(magnitude * 100)}%`;
  sendPilotVector(nx, ny);
}

function onJoystickPointerDown(event) {
  if (!state.selectedCharacterId || els.joystickBase.classList.contains('disabled')) {
    return;
  }

  event.preventDefault();
  state.joystick.active = true;
  state.joystick.pointerId = event.pointerId;
  els.joystickBase.setPointerCapture(event.pointerId);
  updateJoystickFromClient(event.clientX, event.clientY);
}

function onJoystickPointerMove(event) {
  if (!state.joystick.active || state.joystick.pointerId !== event.pointerId) {
    return;
  }

  event.preventDefault();
  updateJoystickFromClient(event.clientX, event.clientY);
}

function onJoystickPointerUp(event) {
  if (state.joystick.pointerId !== event.pointerId) {
    return;
  }

  if (els.joystickBase.hasPointerCapture(event.pointerId)) {
    els.joystickBase.releasePointerCapture(event.pointerId);
  }

  sendStopPilot({ force: true });
  resetJoystick();
}

function computeKeyboardPilotVector() {
  let x = 0;
  let y = 0;

  if (state.keysDown.has('a') || state.keysDown.has('arrowleft')) {
    x -= 1;
  }
  if (state.keysDown.has('d') || state.keysDown.has('arrowright')) {
    x += 1;
  }
  if (state.keysDown.has('w') || state.keysDown.has('arrowup')) {
    y -= 1;
  }
  if (state.keysDown.has('s') || state.keysDown.has('arrowdown')) {
    y += 1;
  }

  return normalizePilotVector(x, y);
}

function updateKeyboardPilot() {
  if (state.joystick.active) {
    return;
  }

  const vector = computeKeyboardPilotVector();
  if (Math.hypot(vector.x, vector.y) < 0.01) {
    sendStopPilot();
    return;
  }

  sendPilotVector(vector.x, vector.y);
}

function onKeyDown(event) {
  const tag = document.activeElement?.tagName?.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') {
    return;
  }

  const key = String(event.key || '').toLowerCase();

  // Toggle keyboard overlay with ? key
  if (key === '?' || (event.shiftKey && key === '/')) {
    event.preventDefault();
    toggleKeyboardOverlay();
    return;
  }

  // Escape: close overlay, or close panel drawer
  if (key === 'escape') {
    event.preventDefault();
    if (state.keyboardOverlayVisible) {
      hideKeyboardOverlay();
    } else {
      closePanelDrawer();
    }
    return;
  }

  if (key === 'f' || key === ' ') {
    event.preventDefault();
    sendFire();
    return;
  }

  // Mine shortcut (M key is now reserved for mine action, not panel)
  if (key === 'm') {
    event.preventDefault();
    sendMine();
    return;
  }

  // Dock/Undock shortcut
  if (key === 'e') {
    event.preventDefault();
    sendDock();
    return;
  }

  // Autopilot to selected node
  if (key === 'q') {
    event.preventDefault();
    sendMove();
    return;
  }

  // Jump sector
  if (key === 'j') {
    event.preventDefault();
    sendJumpSector();
    return;
  }

  // Panel shortcuts: I = Inventory/Actions, N = Nav/Sector, T = Trade/Market, C = Chat, H = Help
  const panelShortcuts = {
    i: 'combat',
    n: 'sector',
    t: 'market',
    c: 'chat',
    h: 'guide'
  };
  if (panelShortcuts[key]) {
    event.preventDefault();
    showTab(panelShortcuts[key]);
    return;
  }

  // Number keys 1-8 open panel tabs
  const tabOrder = ['pilot', 'status', 'sector', 'combat', 'market', 'quests', 'chat', 'guide'];
  const numIdx = Number(key) - 1;
  if (numIdx >= 0 && numIdx < tabOrder.length) {
    event.preventDefault();
    showTab(tabOrder[numIdx]);
    return;
  }

  // Cycle tabs
  if (key === 'tab') {
    event.preventDefault();
    const currentIdx = tabOrder.indexOf(state.activeTab);
    const nextIdx = (currentIdx + 1) % tabOrder.length;
    showTab(tabOrder[nextIdx]);
    return;
  }

  if (!KEYBOARD_KEYS.has(key)) {
    return;
  }

  if (!state.selectedCharacterId) {
    return;
  }

  event.preventDefault();
  state.keysDown.add(key);
  updateKeyboardPilot();
}

function onKeyUp(event) {
  const tag = document.activeElement?.tagName?.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') {
    return;
  }

  const key = String(event.key || '').toLowerCase();
  if (!KEYBOARD_KEYS.has(key)) {
    return;
  }

  event.preventDefault();
  state.keysDown.delete(key);
  updateKeyboardPilot();
}

function renderCrewStatus() {
  const character = state.selectedCharacterState;
  const crew = character?.crew;
  const nav = character?.navigation;
  const dockedAtStation = nav?.docked && nav?.dockedNodeType === 'station';
  const dockedAtPlanet = nav?.docked && nav?.dockedNodeType === 'planet';

  if (els.crewStatus) {
    const current = crew?.current || 0;
    const capacity = crew?.capacity || 0;
    let statusText = `Crew: ${current}/${capacity}`;
    if (dockedAtStation) {
      statusText += ' — Recruit crew here';
    } else if (dockedAtPlanet && current > 0) {
      statusText += ' — Drop crew as colonists here';
    }
    els.crewStatus.textContent = statusText;
  }

  // Contextual button states
  if (els.recruitCrewBtn) {
    els.recruitCrewBtn.disabled = !dockedAtStation;
  }
  if (els.dropCrewBtn) {
    els.dropCrewBtn.disabled = !dockedAtPlanet || !(crew?.current > 0);
  }
}

function renderPlanetOwnershipInfo() {
  const infoEl = document.getElementById('planet-ownership-info');
  if (!infoEl) return;

  const character = state.selectedCharacterState;
  const nav = character?.navigation;
  const dockedAtPlanet = nav?.docked && nav?.dockedNodeType === 'planet';

  if (!dockedAtPlanet) {
    infoEl.textContent = 'Dock at a planet to see ownership options';
    els.claimPlanetBtn.disabled = true;
    els.upgradeColonyBtn.disabled = true;
    return;
  }

  const locationNode = character?.locationNode;
  const nodes = state.world?.nodes || [];
  const planetNode = nodes.find((n) => n.code === locationNode && n.type === 'planet');

  if (!planetNode) {
    infoEl.textContent = 'Planet data unavailable';
    return;
  }

  const ownership = planetNode.ownership;
  const level = character?.level || 1;

  if (!ownership) {
    // Unclaimed planet
    if (level >= 9) {
      infoEl.textContent = `${planetNode.name} is unclaimed. Claim it for 2,200 cr to earn tax from all mining and trade here.`;
      els.claimPlanetBtn.disabled = false;
    } else {
      infoEl.textContent = `${planetNode.name} is unclaimed. Reach pilot level 9 to claim it (you are level ${level}).`;
      els.claimPlanetBtn.disabled = true;
    }
    els.upgradeColonyBtn.disabled = true;
  } else {
    const taxPct = Math.round((ownership.taxRate || 0) * 100);
    const isOwner = ownership.ownerCharacterId === state.selectedCharacterId;
    if (isOwner) {
      const pop = planetNode.economy?.population || 0;
      const colonyLvl = ownership.colonyLevel || 1;
      const thresholds = [10, 30, 75, 150];
      let nextInfo = 'Max level reached';
      if (colonyLvl < 5) {
        const nextPop = thresholds[colonyLvl - 1] || '?';
        nextInfo = `Next level at ${nextPop} pop (current: ${pop})`;
      }
      infoEl.textContent = `Your colony: L${colonyLvl} | Tax ${taxPct}% | ${nextInfo}. Drop crew to grow population.`;
      els.claimPlanetBtn.disabled = true;
      els.upgradeColonyBtn.disabled = colonyLvl >= 5;
    } else {
      infoEl.textContent = `Owned by pilot #${ownership.ownerCharacterId} | Colony L${ownership.colonyLevel} | ${taxPct}% tax on your mining and sales here.`;
      els.claimPlanetBtn.disabled = true;
      els.upgradeColonyBtn.disabled = true;
    }
  }
}

function renderStationSellSection() {
  const nav = state.selectedCharacterState?.navigation;
  const dockedAtStation = nav?.docked && nav?.dockedNodeType === 'station';
  const stationSellSection = document.getElementById('station-sell-section');
  const stationSellHint = document.getElementById('station-sell-hint');
  const stationSellControls = document.getElementById('station-sell-controls');
  if (!stationSellSection) return;

  if (dockedAtStation) {
    stationSellSection.classList.remove('hidden');
    if (stationSellHint) stationSellHint.classList.add('hidden');
    if (stationSellControls) stationSellControls.classList.remove('hidden');
  } else {
    // Hide entire section when docked at planet (colony trade takes over)
    const dockedAtPlanet = nav?.docked && nav?.dockedNodeType === 'planet';
    if (dockedAtPlanet) {
      stationSellSection.classList.add('hidden');
    } else {
      stationSellSection.classList.remove('hidden');
      if (stationSellHint) {
        stationSellHint.textContent = 'Dock at a station for flat-price sales, or at a planet for demand-based colony trade';
        stationSellHint.classList.remove('hidden');
      }
      if (stationSellControls) stationSellControls.classList.add('hidden');
    }
  }
}

function renderColonyTradePanel() {
  const nav = state.selectedCharacterState?.navigation;
  const dockedAtPlanet = nav?.docked && nav?.dockedNodeType === 'planet';
  const colonyTradeHint = document.getElementById('colony-trade-hint');
  const colonyTradeSummary = document.getElementById('colony-trade-summary');

  // Also update station sell section visibility
  renderStationSellSection();

  if (!dockedAtPlanet || !state.selectedCharacterId) {
    els.colonyTradeStatus.textContent = 'Dock at a planet to trade with its colony';
    els.colonyPriceList.innerHTML = '';
    if (colonyTradeHint) colonyTradeHint.classList.add('hidden');
    if (colonyTradeSummary) colonyTradeSummary.classList.add('hidden');
    return;
  }

  // Find the planet node we're docked at
  const locationNode = state.selectedCharacterState?.locationNode;
  const nodes = state.world?.nodes || [];
  const planetNode = nodes.find((n) => n.code === locationNode && n.type === 'planet');

  if (!planetNode || !planetNode.economy) {
    els.colonyTradeStatus.textContent = 'This planet has no active colony economy yet';
    els.colonyPriceList.innerHTML = '';
    if (colonyTradeHint) colonyTradeHint.classList.add('hidden');
    return;
  }

  const priceList = planetNode.economy.priceList || [];
  const inventory = state.selectedCharacterState?.inventory || {};
  const pop = planetNode.economy.population || 0;
  const ownership = planetNode.ownership;
  const taxPct = ownership ? Math.round((ownership.taxRate || 0) * 100) : 0;

  // Header with planet name, population, and tax info
  const ownerLine = ownership ? ` | Tax: ${taxPct}%` : ' | Unclaimed';
  els.colonyTradeStatus.textContent = `${planetNode.name} | Pop: ${pop}${ownerLine}`;

  // Show the explanatory hint
  if (colonyTradeHint) colonyTradeHint.classList.remove('hidden');

  els.colonyPriceList.innerHTML = '';

  let totalSellableValue = 0;
  let totalSellableItems = 0;

  for (const item of priceList) {
    const inCargo = inventory[item.resourceCode] || 0;
    const li = document.createElement('li');
    li.className = 'colony-price-item';

    const demandLabel = item.demand >= 70 ? 'HIGH' : item.demand >= 30 ? 'MED' : 'LOW';
    const demandColor = item.demand >= 70 ? '#52de97' : item.demand >= 30 ? '#ffcc66' : '#ff6b6b';
    const demandTip = item.demand >= 70
      ? 'Colony urgently needs this — premium price!'
      : item.demand >= 30
        ? 'Moderate demand — fair price'
        : 'Well-supplied — discounted price';

    li.innerHTML = `
      <span class="colony-res-name">${item.displayName}</span>
      <span class="colony-res-demand" style="color:${demandColor}" title="${demandTip}">${demandLabel} ${item.demand}%</span>
      <span class="colony-res-price">${item.unitPrice} cr/ea</span>
      <span class="colony-res-cargo">${inCargo > 0 ? inCargo + ' in cargo' : '-'}</span>
    `;

    if (inCargo > 0) {
      const totalValue = inCargo * item.unitPrice;
      const taxCut = ownership ? Math.floor(totalValue * (ownership.taxRate || 0)) : 0;
      const netValue = totalValue - taxCut;
      totalSellableValue += netValue;
      totalSellableItems += inCargo;

      const sellAllBtn = document.createElement('button');
      sellAllBtn.className = 'colony-sell-btn';
      sellAllBtn.textContent = `Sell ${inCargo} → ${netValue} cr`;
      if (taxCut > 0) {
        sellAllBtn.title = `Total: ${totalValue} cr minus ${taxPct}% tax (${taxCut} cr) = ${netValue} cr net`;
      }
      sellAllBtn.addEventListener('click', () => {
        colonySellResource(item.resourceCode, inCargo);
      });
      li.appendChild(sellAllBtn);
    }

    els.colonyPriceList.appendChild(li);
  }

  // Show sell summary if player has sellable cargo
  if (colonyTradeSummary) {
    if (totalSellableItems > 0) {
      colonyTradeSummary.classList.remove('hidden');
      colonyTradeSummary.textContent = `You can sell ${totalSellableItems} items for ~${totalSellableValue} cr net`;
    } else {
      colonyTradeSummary.classList.remove('hidden');
      colonyTradeSummary.textContent = 'No matching cargo to sell. Mine nearby resources first!';
    }
  }
}

async function colonySellResource(resourceCode, amount) {
  try {
    const result = await api('/api/colony/sell', {
      method: 'POST',
      body: {
        characterId: state.selectedCharacterId,
        resourceCode,
        amount
      }
    });

    state.selectedCharacterState = result.character;
    renderCharacterState();
    renderWorld();
    renderSelectedNode();
    renderColonyTradePanel();
    persistOfflineSnapshot();
    const s = result.sold;
    const taxNote = s.taxCoin > 0 ? ` (${s.taxCoin} cr tax to planet owner)` : '';
    log(`Sold ${s.amount} ${s.resourceCode} for ${s.totalCoin} coin at ${s.unitPrice} cr/ea. Demand now ${s.demandAfter * 100 | 0}%.${taxNote}`);
  } catch (error) {
    log(error.message, true);
  }
}

async function recruitCrew() {
  try {
    const amount = Number(els.crewAmount?.value || 1);
    const result = await api('/api/crew/recruit', {
      method: 'POST',
      body: { characterId: state.selectedCharacterId, amount }
    });
    state.selectedCharacterState = result.character;
    renderCharacterState();
    log(`Recruited ${result.recruited} crew for ${result.cost} coin.`);
  } catch (error) {
    log(error.message, true);
  }
}

async function dropCrew() {
  try {
    const amount = Number(els.crewAmount?.value || 1);
    const result = await api('/api/crew/drop', {
      method: 'POST',
      body: { characterId: state.selectedCharacterId, amount }
    });
    state.selectedCharacterState = result.character;
    renderCharacterState();
    renderWorld();
    renderSelectedNode();
    log(`Dropped ${result.dropped} crew as colonists. Planet population: ${result.planetPopulation}.`);
  } catch (error) {
    log(error.message, true);
  }
}

async function sellResources() {
  try {
    const result = await api('/api/market/sell', {
      method: 'POST',
      body: {
        characterId: state.selectedCharacterId,
        resourceCode: els.sellResource.value.trim(),
        amount: Number(els.sellAmount.value)
      }
    });

    state.selectedCharacterState = result.character;
    renderCharacterState();
    renderWorld();
    renderSelectedNode();
    persistOfflineSnapshot();
    log(`Sold ${result.sold.amount} ${result.sold.resourceCode} for ${result.sold.coin} coin.`);
    logNewAchievements(result.newAchievements);
  } catch (error) {
    log(error.message, true);
  }
}

async function upgradeShipSkill(skillKey) {
  if (!state.selectedCharacterId) {
    log('Select a character first.', true);
    return;
  }

  try {
    const result = await api('/api/ships/upgrade-skill', {
      method: 'POST',
      body: {
        characterId: state.selectedCharacterId,
        skillKey
      }
    });

    if (result.character) {
      state.selectedCharacterState = result.character;
      const idx = state.characters.findIndex((item) => item.characterId === result.character.characterId);
      if (idx >= 0) {
        state.characters[idx] = result.character;
      }
    }

    renderCharacterState();
    renderSelectedNode();
    renderWorld();
    persistOfflineSnapshot();
    log(`Ship skill upgraded: ${result.skillKey}.`);
  } catch (error) {
    log(error.message, true);
  }
}

function focusQuestPanel() {
  showTab('quests');
}

async function refreshAccountData() {
  if (!state.token) {
    state.account = null;
    state.characters = [];
    state.selectedCharacterId = null;
    state.selectedCharacterState = null;
    state.world = null;
    state.onboarding = null;
    state.marketListings = [];
    state.chatMessages = [];
    markStaticWorldDirty();
    renderAccount();
    renderCharacterSelect();
    renderCharacterState();
    renderSectorOptions();
    renderSelectedNode();
    renderOnboarding();
    renderMarketListings();
    renderChatLog();
    return;
  }

  const payload = await api('/api/me');
  state.account = payload.account;
  state.characters = payload.characters || [];

  if (state.selectedCharacterId) {
    const match = state.characters.find((c) => c.characterId === state.selectedCharacterId);
    state.selectedCharacterState = match || null;
  } else {
    state.selectedCharacterState = state.characters[0] || null;
    state.selectedCharacterId = state.selectedCharacterState?.characterId || null;
  }

  renderAccount();
  renderCharacterSelect();
  ensureSelectedNode();
  renderCharacterState();
  renderSectorOptions();
  renderSelectedNode();
  renderMarketListings();
  renderChatLog();
  updateControlStates();
  persistOfflineSnapshot();
  fetchShipCatalog();
}

async function refreshWorld() {
  if (!state.token) {
    return;
  }

  const suffix = state.selectedCharacterId ? `?characterId=${state.selectedCharacterId}` : '';
  const world = await api(`/api/world${suffix}`);
  applyWorldSnapshot(world, { forceSelectors: true });
  ensureSelectedNode();
  renderWeaponOptions();
  renderSelectedNode();
  renderWorld();
  updateControlStates();
  persistOfflineSnapshot();
}

async function refreshQuests() {
  if (!state.selectedCharacterId) {
    state.availableQuests = [];
    state.activeQuests = [];
    renderQuests();
    return;
  }

  const [available, active] = await Promise.all([
    api(`/api/quests/available?characterId=${state.selectedCharacterId}`),
    api(`/api/quests/active?characterId=${state.selectedCharacterId}`)
  ]);

  state.availableQuests = available.available || [];
  state.activeQuests = active.active || [];
  renderQuests();
  persistOfflineSnapshot();
}

async function refreshOnboarding() {
  if (!state.selectedCharacterId) {
    state.onboarding = null;
    renderOnboarding();
    return;
  }

  try {
    const result = await api(`/api/onboarding?characterId=${state.selectedCharacterId}`);
    state.onboarding = result.onboarding || null;
    renderOnboarding();
  } catch (error) {
    state.onboarding = null;
    renderOnboarding();
    log(error.message, true);
  }
}

async function refreshFactionReputation() {
  if (!state.selectedCharacterId) {
    state.factionReputation = null;
    renderFactionReputation();
    return;
  }

  try {
    const result = await api(`/api/faction/reputation?characterId=${state.selectedCharacterId}`);
    state.factionReputation = result || null;
    renderFactionReputation();
  } catch (error) {
    state.factionReputation = null;
    renderFactionReputation();
    log(error.message, true);
  }
}

async function refreshAchievements() {
  if (!state.selectedCharacterId) {
    state.achievements = null;
    renderAchievements();
    return;
  }

  try {
    const result = await api(`/api/achievements?characterId=${state.selectedCharacterId}`);
    state.achievements = { earned: result.earned || [], progress: result.progress || [] };
    if (result.newAchievements) {
      logNewAchievements(result.newAchievements);
    }
    renderAchievements();
  } catch (error) {
    state.achievements = null;
    renderAchievements();
    log(error.message, true);
  }
}

async function refreshLeaderboard() {
  try {
    const category = els.leaderboardCategory.value || 'XP';
    const result = await api(`/api/leaderboard?category=${category}&limit=10`);
    state.leaderboard = result;
    renderLeaderboard();
  } catch (error) {
    state.leaderboard = null;
    renderLeaderboard();
    log(error.message, true);
  }
}

async function refreshMarketListings() {
  if (!state.selectedCharacterId) {
    state.marketListings = [];
    renderMarketListings();
    return;
  }

  try {
    const scope = String(els.marketScope.value || 'global').toLowerCase();
    const result = await api(`/api/market/listings?characterId=${state.selectedCharacterId}&scope=${scope}`);
    state.marketListings = result.listings || [];
    renderMarketListings();
  } catch (error) {
    log(error.message, true);
  }
}

async function createMarketListing() {
  if (!state.selectedCharacterId) {
    return;
  }
  try {
    const result = await api('/api/market/listings/create', {
      method: 'POST',
      body: {
        characterId: state.selectedCharacterId,
        resourceCode: els.listResource.value.trim(),
        amount: Number(els.listAmount.value || 0),
        unitPrice: Number(els.listPrice.value || 0)
      }
    });
    if (result.character) {
      state.selectedCharacterState = result.character;
      renderCharacterState();
    }
    await refreshMarketListings();
    await refreshOnboarding();
    persistOfflineSnapshot();
    log(`Listing #${result.listing?.listingId} created.`);
  } catch (error) {
    log(error.message, true);
  }
}

async function buyMarketListing() {
  if (!state.selectedCharacterId) {
    return;
  }
  try {
    const listingId = Number(els.buyListingId.value || 0);
    const amount = Number(els.buyAmount.value || 0);
    const result = await api('/api/market/listings/buy', {
      method: 'POST',
      body: {
        characterId: state.selectedCharacterId,
        listingId,
        amount
      }
    });
    if (result.character) {
      state.selectedCharacterState = result.character;
      renderCharacterState();
    }
    await refreshMarketListings();
    persistOfflineSnapshot();
    log(`Bought ${result.purchase?.buyAmount || amount} units from listing ${listingId}.`);
  } catch (error) {
    log(error.message, true);
  }
}

async function cancelMarketListing() {
  if (!state.selectedCharacterId) {
    return;
  }
  try {
    const listingId = Number(els.buyListingId.value || 0);
    const result = await api('/api/market/listings/cancel', {
      method: 'POST',
      body: {
        characterId: state.selectedCharacterId,
        listingId
      }
    });
    if (result.character) {
      state.selectedCharacterState = result.character;
      renderCharacterState();
    }
    await refreshMarketListings();
    persistOfflineSnapshot();
    log(`Cancelled listing ${result.listing?.listingId || listingId}.`);
  } catch (error) {
    log(error.message, true);
  }
}

async function claimPlanet() {
  if (!state.selectedCharacterId) {
    return;
  }
  try {
    const result = await api('/api/planets/claim', {
      method: 'POST',
      body: { characterId: state.selectedCharacterId }
    });
    if (result.character) {
      state.selectedCharacterState = result.character;
      renderCharacterState();
    }
    await refreshWorld();
    await refreshOnboarding();
    persistOfflineSnapshot();
    log(`Planet claimed. Colony level ${result.ownership?.colonyLevel || 1}.`);
  } catch (error) {
    log(error.message, true);
  }
}

async function upgradeColony() {
  if (!state.selectedCharacterId) {
    return;
  }
  try {
    const result = await api('/api/planets/upgrade-colony', {
      method: 'POST',
      body: { characterId: state.selectedCharacterId }
    });
    if (result.character) {
      state.selectedCharacterState = result.character;
      renderCharacterState();
    }
    await refreshWorld();
    await refreshOnboarding();
    persistOfflineSnapshot();
    log(`Colony upgraded to level ${result.ownership?.colonyLevel || '?'}.`);
  } catch (error) {
    log(error.message, true);
  }
}

async function refreshChatHistory() {
  if (!state.selectedCharacterId) {
    state.chatMessages = [];
    renderChatLog();
    return;
  }

  if (ensureRealtimeSocket({ quiet: true })) {
    state.ws.send(
      JSON.stringify({
        type: 'chathistory',
        channel: els.chatChannel.value
      })
    );
    return;
  }

  try {
    const channel = String(els.chatChannel.value || '');
    const result = await api(
      `/api/chat/history?characterId=${state.selectedCharacterId}&channel=${encodeURIComponent(channel)}&limit=80`
    );
    state.chatMessages = result.messages || [];
    renderChatLog();
  } catch (error) {
    log(error.message, true);
  }
}

function sendChatMessage() {
  const text = String(els.chatMessageInput.value || '').trim();
  if (!text) {
    return;
  }
  if (!ensureRealtimeSocket()) {
    return;
  }

  state.ws.send(
    JSON.stringify({
      type: 'chat',
      channel: els.chatChannel.value,
      text
    })
  );
  els.chatMessageInput.value = '';
}

function connectWs({ force = false } = {}) {
  if (!state.token || !state.selectedCharacterId) {
    return;
  }

  if (
    !force &&
    state.ws &&
    (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)
  ) {
    return;
  }

  clearWsReconnectTimer();
  closeRealtimeSocket();
  updateRealtimeConnected(false);
  setCacheStatus('Connecting realtime...');

  const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
  const socket = new WebSocket(`${protocol}://${location.host}/ws`);
  state.ws = socket;

  socket.addEventListener('open', () => {
    state.wsReconnectAttempt = 0;
    updateRealtimeConnected(true);
    setCacheStatus('Realtime connected');
    socket.send(
      JSON.stringify({
        type: 'auth',
        token: state.token,
        characterId: state.selectedCharacterId
      })
    );
    log('Realtime connection established.');
  });

  socket.addEventListener('message', async (event) => {
    const msg = JSON.parse(event.data);

    if (msg.type === 'error') {
      const message = msg.payload?.message || 'Realtime error';
      if (message.toLowerCase().includes('invalid session token') || message.toLowerCase().includes('not authenticated')) {
        handleSessionExpired('Session expired on realtime connection. Please log in again.');
        return;
      }
      log(message, true);
      return;
    }

    if (msg.type === 'snapshot') {
      if (msg.payload.world) {
        applyWorldSnapshot(msg.payload.world, { forceSelectors: true });
      }
      if (msg.payload.character) {
        state.selectedCharacterState = msg.payload.character;
        ensureSelectedNode();
        renderCharacterState();
      }
      if (msg.payload.activeQuests) {
        state.activeQuests = msg.payload.activeQuests;
        renderQuests();
      }

      renderSelectedNode();
      renderWorld();
      updateControlStates();
      persistOfflineSnapshot({ force: true });
      return;
    }

    if (msg.type === 'tick') {
      const previousSectorCode = state.world?.sectorCode || null;
      if (msg.payload.world) {
        applyWorldSnapshot(msg.payload.world);
      }
      if (msg.payload.worldDelta) {
        applyWorldDelta(msg.payload.worldDelta);
      }
      if (msg.payload.character) {
        state.selectedCharacterState = msg.payload.character;
      }
      if (msg.payload.characterRealtime) {
        applyRealtimeCharacter(msg.payload.characterRealtime);
        // Check server-side respawn state
        if (msg.payload.characterRealtime.isRespawning && !state.death.active) {
          showDeathOverlay(null);
        } else if (!msg.payload.characterRealtime.isRespawning && state.death.active) {
          hideDeathOverlay();
        }
        // Process server-pushed action events (e.g. respawn notification)
        const recentActions = msg.payload.characterRealtime.recentActions;
        if (Array.isArray(recentActions)) {
          for (const action of recentActions) {
            if (action.action === 'hostile_downed_ship' || action.action === 'pvp_downed_by') {
              const penalty = action.penalty || null;
              const source = action.action === 'pvp_downed_by' ? 'another player' : `a hostile in ${action.sectorCode}`;
              log(`[!] Your ship was destroyed by ${source}. Respawning at nearest station...`);
              showDeathOverlay(penalty);
              renderCharacterState();
              state.render.lastCharacterRenderAt = Date.now();
            }
          }
        }
      }
      if (msg.payload.character || msg.payload.characterRealtime) {
        const now = Date.now();
        if (now - state.render.lastCharacterRenderAt >= TICK_CHARACTER_RENDER_INTERVAL_MS) {
          renderCharacterState();
          state.render.lastCharacterRenderAt = now;
        }
        if (now - state.render.lastControlRenderAt >= TICK_CONTROL_UPDATE_INTERVAL_MS) {
          updateControlStates();
          state.render.lastControlRenderAt = now;
        }
        persistOfflineSnapshot();
      }

      // Render NPC weapon shots from this tick
      const events = msg.payload.worldDelta?.events || msg.payload.world?.events;
      if (Array.isArray(events)) {
        for (const ev of events) {
          if (ev.type === 'npcShot') {
            addEffect({
              type: 'shot',
              fromX: ev.fromX,
              fromY: ev.fromY,
              toX: ev.toX,
              toY: ev.toY,
              colorRgb: hexToRgbString(ev.color),
              durationMs: SHOT_EFFECT_DURATION_MS
            });
            if (ev.hit) {
              addEffect({
                type: 'impact',
                x: ev.toX,
                y: ev.toY,
                durationMs: IMPACT_EFFECT_DURATION_MS
              });
            }
          }
        }
      }

      const nextSectorCode = state.world?.sectorCode || null;
      if (previousSectorCode && nextSectorCode && previousSectorCode !== nextSectorCode) {
        state.selectedTargetCode = null;
        ensureSelectedNode();
        log(`Entered sector ${state.world?.sectorName || nextSectorCode}.`);
        showToast(`Entered ${state.world?.sectorName || nextSectorCode}`, 'event');
        updateStatusText('Entered ' + (state.world?.sectorName || nextSectorCode));
      }
      return;
    }

    if (msg.type === 'moveResult') {
      if (msg.payload.world) {
        applyWorldSnapshot(msg.payload.world);
      }
      state.selectedCharacterState = msg.payload.character;
      setSelectedNode(msg.payload.autopilotTo, { silent: true, rerender: false });
      renderCharacterState();
      renderSelectedNode();
      updateControlStates();
      persistOfflineSnapshot();
      log(
        `Autopilot engaged to ${msg.payload.autopilotTo} in ${msg.payload.sectorCode || state.world?.sectorCode} (ETA ~${msg.payload.etaSeconds}s).`
      );
      const apNode = findNodeByCode(msg.payload.autopilotTo);
      updateStatusText('Autopilot to ' + (apNode?.name || msg.payload.autopilotTo));
      return;
    }

    if (msg.type === 'dockResult') {
      if (msg.payload.world) {
        applyWorldSnapshot(msg.payload.world);
      }
      state.selectedCharacterState = msg.payload.character;
      setSelectedNode(msg.payload.dockedAt, { silent: true, rerender: false });
      renderCharacterState();
      renderSelectedNode();
      updateControlStates();
      persistOfflineSnapshot();
      const dockedType = msg.payload.character?.navigation?.dockedNodeType;
      if (dockedType === 'planet') {
        showTab('combat');
        log(`Docked at ${msg.payload.dockedAt}. Colony trade available — sell resources below.`);
        updateStatusText('Docked at Planet');
      } else if (dockedType === 'station') {
        log(`Docked at ${msg.payload.dockedAt}. Station services available.`);
        updateStatusText('Docked at Station');
      } else if (msg.payload.dockedAt) {
        log(`Docked at ${msg.payload.dockedAt}.`);
        updateStatusText('Docked');
      } else {
        // Undocked
        log('Undocked.');
        updateStatusText('Undocked');
      }
      return;
    }

    if (msg.type === 'mineResult') {
      if (msg.payload.world) {
        applyWorldSnapshot(msg.payload.world);
      }
      state.selectedCharacterState = msg.payload.character;
      const node = findNodeByCode(msg.payload.mining?.nodeCode);
      if (node) {
        addEffect({
          type: 'mining',
          x: node.x,
          y: node.y,
          durationMs: MINING_EFFECT_DURATION_MS
        });
      }
      renderCharacterState();
      renderSelectedNode();
      updateControlStates();
      persistOfflineSnapshot();
      log(`Mined ${msg.payload.mining.amount} ${msg.payload.mining.resourceCode}.`);
      updateStatusText(`Mining ${titleCaseResource(msg.payload.mining.resourceCode)}...`);
      await refreshQuests();
      await refreshDailies();
      return;
    }

    if (msg.type === 'jumpResult') {
      if (msg.payload.world) {
        applyWorldSnapshot(msg.payload.world, { forceSelectors: true });
      }
      state.selectedCharacterState = msg.payload.character;
      state.selectedTargetCode = null;
      setSelectedNode(msg.payload.jump?.node?.code, { silent: true, rerender: false });
      ensureSelectedNode();
      renderCharacterState();
      renderSelectedNode();
      updateControlStates();
      persistOfflineSnapshot();
      log(
        `Jumped ${msg.payload.jump?.fromSectorCode} -> ${msg.payload.jump?.toSectorCode} (fuel -${msg.payload.jump?.fuelCost ?? 0}).`
      );
      updateStatusText('Jumped to ' + (msg.payload.jump?.toSectorCode || 'new sector'));
      return;
    }

    if (msg.type === 'fireResult') {
      if (msg.payload.world) {
        applyWorldSnapshot(msg.payload.world);
      }
      state.selectedCharacterState = msg.payload.character;
      const fire = msg.payload.fire;
      if (fire?.origin && fire?.target) {
        addEffect({
          type: 'shot',
          fromX: fire.origin.x,
          fromY: fire.origin.y,
          toX: fire.target.x,
          toY: fire.target.y,
          colorRgb: hexToRgbString(fire.weapon?.color),
          durationMs: SHOT_EFFECT_DURATION_MS
        });
        addEffect({
          type: 'impact',
          x: fire.target.x,
          y: fire.target.y,
          durationMs: IMPACT_EFFECT_DURATION_MS
        });
      }

      renderCharacterState();
      renderSelectedNode();
      updateControlStates();
      persistOfflineSnapshot();

      const hitText = fire?.hit ? `hit for ${fire.damage}` : 'missed';
      const rewardText = fire?.rewards ? ` +${fire.rewards.coin}cr` : '';
      log(`${fire?.weapon?.name || 'Weapon'} ${hitText} on ${fire?.target?.name || 'target'}.${rewardText}`);
      updateStatusText('In Combat!');

      if (fire?.destroyed) {
        showToast(`Destroyed ${fire?.target?.name || 'target'}!${rewardText}`, 'pvp');
        await refreshQuests();
        await refreshDailies();
      }
      return;
    }

    if (msg.type === 'selectWeaponResult') {
      if (msg.payload?.characterRealtime) {
        applyRealtimeCharacter(msg.payload.characterRealtime);
      }
      if (msg.payload?.combat && state.selectedCharacterState) {
        state.selectedCharacterState.combat = msg.payload.combat;
      }
      renderWeaponOptions();
      renderSelectedNode();
      persistOfflineSnapshot();
      return;
    }

    if (msg.type === 'chatMessage') {
      const next = msg.payload?.message;
      if (next) {
        state.chatMessages.push(next);
        state.chatMessages = state.chatMessages.slice(-120);
        renderChatLog();
      }
      return;
    }

    if (msg.type === 'chatHistory') {
      state.chatMessages = msg.payload?.messages || [];
      renderChatLog();
      return;
    }

    if (msg.type === 'pilotResult' || msg.type === 'pilotStopResult') {
      if (msg.payload?.character) {
        state.selectedCharacterState = msg.payload.character;
      }
    }
  });

  socket.addEventListener('close', (event) => {
    if (state.ws === socket) {
      state.ws = null;
    }

    updateRealtimeConnected(false);
    if (event.code === 4002) return handleSessionExpired('Session expired. Please log in again.');
    if (event.code === 4001 || event.code === 4003) {
      setCacheStatus(event.code === 4003 ? 'Pilot server full. Reload later.' : 'Connected in another tab.');
      return;
    }
    if (state.token && state.selectedCharacterId) {
      setCacheStatus('Realtime disconnected. Reconnecting...');
      scheduleWsReconnect();
    }
    log('Realtime connection closed.');
  });

  socket.addEventListener('error', () => {
    updateRealtimeConnected(false);
  });
}

function onCanvasPointerDown(event) {
  if (!state.world?.nodes?.length) {
    return;
  }

  event.preventDefault();

  const point = worldPointFromClient(event.clientX, event.clientY);
  const hostile = findHostileAtWorldPoint(point.x, point.y);
  if (hostile) {
    state.selectedTargetCode = hostile.code;
    renderSelectedNode();
    renderWorld();
    log(`Target locked: ${hostile.name}.`);
    return;
  }

  const node = findNodeAtWorldPoint(point.x, point.y);
  if (!node) {
    if (state.selectedTargetCode) {
      state.selectedTargetCode = null;
      renderSelectedNode();
      renderWorld();
      log('Target cleared.');
    }
    return;
  }

  const now = Date.now();
  const isDoubleTap = state.lastTappedNodeCode === node.code && now - state.lastNodeTapAt <= DOUBLE_TAP_WINDOW_MS;

  state.lastTappedNodeCode = node.code;
  state.lastNodeTapAt = now;

  setSelectedNode(node.code);

  if (isDoubleTap) {
    sendMove(node.code);
  }
}

async function acceptQuest(templateCode) {
  try {
    await api('/api/quests/accept', {
      method: 'POST',
      body: {
        characterId: state.selectedCharacterId,
        templateCode
      }
    });
    await refreshQuests();
    log(`Accepted quest ${templateCode}.`);
  } catch (error) {
    log(error.message, true);
  }
}

async function completeQuest(questInstanceId) {
  try {
    const result = await api('/api/quests/complete', {
      method: 'POST',
      body: {
        characterId: state.selectedCharacterId,
        questInstanceId
      }
    });

    state.selectedCharacterState = result.character;
    renderCharacterState();
    renderSelectedNode();
    renderWorld();
    persistOfflineSnapshot();
    await refreshQuests();
    log(`Quest completed. +${result.rewardsGranted.coin} coin, +${result.rewardsGranted.xp} XP.`);
    showToast(`Quest Complete! +${result.rewardsGranted.coin} coin, +${result.rewardsGranted.xp} XP`, 'quest');
    logNewAchievements(result.newAchievements);
  } catch (error) {
    log(error.message, true);
  }
}

async function bootstrap() {
  api('/api/health').then(({inviteOnly, subscriberUrl}) => {
    if (inviteOnly) {
      const note = document.getElementById('subscriber-note');
      note.hidden = false;
      if (subscriberUrl) note.querySelector('a').href = subscriberUrl;
      const invite = document.getElementById('reg-invite');
      invite.hidden = false;
      invite.required = true;
      els.upgradeBtn.classList.add('hidden');
    }
  }).catch(() => {});
  setAuthView(state.authView);
  showTab('pilot', { silent: true });
  configureCanvasForDpr();
  initWalkthrough();
  startRenderLoop();
  renderWorld();
  renderSectorOptions();
  renderWeaponOptions();
  renderSelectedNode();
  renderOnboarding();
  renderMarketListings();
  renderChatLog();
  updateRealtimeConnected(false);
  updateControlStates();
  setNetworkStatus();
  registerServiceWorker();

  if (!state.token) {
    showPage('auth');
    const hydrated = hydrateFromOfflineSnapshot();
    if (hydrated) {
      log('Loaded cached world snapshot for offline browsing.');
    }
    return;
  }

  showPage('game');

  try {
    await refreshAccountData();
    await refreshWorld();
    await refreshQuests();
    await refreshDailies();
    await refreshOnboarding();
    await refreshFactionReputation();
    await refreshAchievements();
    await refreshLeaderboard();
    await refreshMarketListings();
    await refreshChatHistory();
    if (state.selectedCharacterId) {
      connectWs();
    }
    setCacheStatus('Offline cache ready');
  } catch (error) {
    log(error.message, true);

    if (String(error.message || '').toLowerCase().includes('unauthorized')) {
      showPage('auth');
      return;
    }

    const hydrated = hydrateFromOfflineSnapshot();
    if (hydrated) {
      log('Live sync failed. Using cached snapshot until connection returns.');
      scheduleWsReconnect();
      return;
    }

    setToken(null);
    closeRealtimeSocket();
    updateRealtimeConnected(false);
    updateControlStates();
    showPage('auth');
  }
}

window.addEventListener('resize', () => {
  configureCanvasForDpr();
  renderWorld();
});

window.addEventListener('online', () => {
  setNetworkStatus();
  log('Network connected.');
  setCacheStatus('Online sync available');
  if (state.token && state.selectedCharacterId) {
    connectWs({ force: true });
  }
});

window.addEventListener('offline', () => {
  setNetworkStatus();
  log('Network disconnected. Running in offline mode where possible.');
  setCacheStatus('Offline mode');
  updateRealtimeConnected(false);
});

window.addEventListener('keydown', onKeyDown);
window.addEventListener('keyup', onKeyUp);

els.showLoginBtn.addEventListener('click', () => setAuthView('login'));
els.showRegisterBtn.addEventListener('click', () => setAuthView('register'));

els.logoutBtn.addEventListener('click', () => {
  handleSessionExpired('Logged out.');
});

els.registerForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const submitBtn = els.registerForm.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  els.authStatus.textContent = 'Creating account…';
  els.authStatus.classList.remove('error');
  try {
    const payload = await api('/api/register', {
      method: 'POST',
      body: {
        email: document.getElementById('reg-email').value,
        username: document.getElementById('reg-username').value,
        invite: document.getElementById('reg-invite').value,
        password: document.getElementById('reg-password').value
      }
    });

    setToken(payload.token);
    await refreshAccountData();
    await refreshWorld();
    await refreshQuests();
    await refreshDailies();
    await refreshOnboarding();
    await refreshFactionReputation();
    await refreshMarketListings();
    await refreshChatHistory();
    connectWs();
    updateControlStates();
    persistOfflineSnapshot({ force: true });
    showPage('game');
    log('Account created and logged in.');
    // Show walkthrough for new accounts
    showWalkthrough();
  } catch (error) {
    els.authStatus.textContent = error.message;
    els.authStatus.classList.add('error');
    log(error.message, true);
  } finally {
    submitBtn.disabled = false;
  }
});

els.loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const submitBtn = els.loginForm.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  els.authStatus.textContent = 'Logging in…';
  els.authStatus.classList.remove('error');
  try {
    const payload = await api('/api/login', {
      method: 'POST',
      body: {
        identity: document.getElementById('login-identity').value,
        password: document.getElementById('login-password').value
      }
    });

    setToken(payload.token);
    await refreshAccountData();
    await refreshWorld();
    await refreshQuests();
    await refreshDailies();
    await refreshOnboarding();
    await refreshFactionReputation();
    await refreshMarketListings();
    await refreshChatHistory();
    connectWs();
    updateControlStates();
    persistOfflineSnapshot({ force: true });
    showPage('game');
    log('Logged in.');
  } catch (error) {
    els.authStatus.textContent = error.message;
    els.authStatus.classList.add('error');
    log(error.message, true);
  } finally {
    submitBtn.disabled = false;
  }
});

els.characterForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  els.charError.classList.add('hidden');
  const submitBtn = els.characterForm.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  try {
    await api('/api/characters', {
      method: 'POST',
      body: {
        name: document.getElementById('char-name').value,
        faction: document.getElementById('char-faction').value
      }
    });

    await refreshAccountData();
    await refreshWorld();
    await refreshQuests();
    await refreshDailies();
    await refreshOnboarding();
    await refreshFactionReputation();
    await refreshMarketListings();
    await refreshChatHistory();
    connectWs();
    updateControlStates();
    persistOfflineSnapshot({ force: true });
    log('Character created.');
  } catch (error) {
    els.charError.textContent = error.message;
    els.charError.classList.remove('hidden');
    log(error.message, true);
  } finally {
    submitBtn.disabled = !Boolean(state.token);
  }
});

els.characterSelect.addEventListener('change', async () => {
  state.selectedCharacterId = Number(els.characterSelect.value) || null;
  state.selectedCharacterState =
    state.characters.find((character) => character.characterId === state.selectedCharacterId) || null;
  state.selectedTargetCode = null;
  state.selectedSectorCode = null;
  state.selectedWeaponCode = null;
  state.onboarding = null;
  state.factionReputation = null;
  state.chatMessages = [];
  state.marketListings = [];

  ensureSelectedNode();
  renderCharacterState();
  renderSectorOptions();
  renderSelectedNode();
  renderWorld();
  renderOnboarding();
  renderFactionReputation();
  renderMarketListings();
  renderChatLog();

  try {
    await refreshWorld();
    await refreshQuests();
    await refreshDailies();
    await refreshOnboarding();
    await refreshFactionReputation();
    await refreshMarketListings();
    await refreshChatHistory();
    connectWs();
  } catch (error) {
    log(error.message, true);
  }

  persistOfflineSnapshot();
  updateControlStates();
});

els.upgradeBtn.addEventListener('click', async () => {
  try {
    await api('/api/membership/upgrade', { method: 'POST' });
    await refreshAccountData();
    persistOfflineSnapshot();
    log('Enhanced membership activated.');
  } catch (error) {
    log(error.message, true);
  }
});

els.skillMiningBtn.addEventListener('click', () => upgradeShipSkill('mining'));
els.skillEngineBtn.addEventListener('click', () => upgradeShipSkill('engine'));
els.skillFuelBtn.addEventListener('click', () => upgradeShipSkill('fuel'));

els.moveSelect.addEventListener('change', () => {
  setSelectedNode(els.moveSelect.value, { silent: true });
});

els.sectorSelect.addEventListener('focus', () => {
  state.sectorSelectFocused = true;
  state.lastSectorSelectInteractionAt = Date.now();
});

els.sectorSelect.addEventListener('blur', () => {
  state.sectorSelectFocused = false;
  state.lastSectorSelectInteractionAt = Date.now();
});

els.sectorSelect.addEventListener('pointerdown', () => {
  state.lastSectorSelectInteractionAt = Date.now();
});

els.sectorSelect.addEventListener('change', () => {
  const target = els.sectorSelect.value;
  state.lastSectorSelectInteractionAt = Date.now();
  state.selectedSectorCode = target || null;
  if (target) {
    log(`Selected sector jump target: ${target}.`);
  }
});

els.weaponSelect.addEventListener('focus', () => {
  state.weaponSelectFocused = true;
  state.lastWeaponSelectInteractionAt = Date.now();
});

els.weaponSelect.addEventListener('blur', () => {
  state.weaponSelectFocused = false;
  state.lastWeaponSelectInteractionAt = Date.now();
});

els.weaponSelect.addEventListener('pointerdown', () => {
  state.lastWeaponSelectInteractionAt = Date.now();
});

els.weaponSelect.addEventListener('change', () => {
  const weaponCode = String(els.weaponSelect.value || '').trim().toUpperCase();
  state.lastWeaponSelectInteractionAt = Date.now();
  state.selectedWeaponCode = weaponCode || null;
  if (state.selectedCharacterState?.combat) {
    state.selectedCharacterState.combat.selectedWeaponCode = weaponCode || state.selectedCharacterState.combat.selectedWeaponCode;
  }
  sendSelectWeapon(weaponCode);
  renderSelectedNode();
});

els.moveBtn.addEventListener('click', () => sendMove());
els.jumpBtn.addEventListener('click', () => sendJumpSector());
els.dockBtn.addEventListener('click', () => sendDock());
els.mineBtn.addEventListener('click', () => sendMine());
els.fireBtn.addEventListener('click', () => sendFire());
els.sellBtn.addEventListener('click', sellResources);
els.mobileWarpBtn.addEventListener('click', () => sendMove());
els.mobileDockBtn.addEventListener('click', () => sendDock());
els.mobileMineBtn.addEventListener('click', () => sendMine());
els.mobileFireBtn.addEventListener('click', () => sendFire());
els.mobileSellBtn.addEventListener('click', sellResources);
els.mobileJumpBtn.addEventListener('click', () => els.jumpBtn.click());
els.tabBtns.forEach((btn) => btn.addEventListener('click', () => showTab(btn.dataset.tab)));

els.refreshQuestsBtn.addEventListener('click', async () => {
  try {
    await refreshQuests();
    await refreshDailies();
    log('Quest board refreshed.');
  } catch (error) {
    log(error.message, true);
  }
});

els.claimLoginBtn.addEventListener('click', claimLoginReward);

els.claimPlanetBtn.addEventListener('click', claimPlanet);
els.upgradeColonyBtn.addEventListener('click', upgradeColony);
els.recruitCrewBtn.addEventListener('click', recruitCrew);
els.dropCrewBtn.addEventListener('click', dropCrew);
els.refreshMarketBtn.addEventListener('click', refreshMarketListings);
els.createListingBtn.addEventListener('click', async () => {
  await createMarketListing();
  closeMarketCreateForm();
});
els.buyListingBtn.addEventListener('click', buyMarketListing);
els.cancelListingBtn.addEventListener('click', cancelMarketListing);
els.marketScope.addEventListener('change', () => {
  void refreshMarketListings();
});
if (els.marketCreateCancel) {
  els.marketCreateCancel.addEventListener('click', closeMarketCreateForm);
}

// Quest filter buttons
if (els.questFilters) {
  els.questFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('.quest-filter-btn');
    if (!btn) return;
    const filter = btn.getAttribute('data-filter') || 'ALL';
    state.questFilter = filter;
    els.questFilters.querySelectorAll('.quest-filter-btn').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-filter') === filter);
    });
    renderQuests();
  });
}

els.refreshAchievementsBtn.addEventListener('click', refreshAchievements);
els.refreshLeaderboardBtn.addEventListener('click', refreshLeaderboard);
els.leaderboardCategory.addEventListener('change', () => {
  void refreshLeaderboard();
});

els.refreshChatBtn.addEventListener('click', refreshChatHistory);
els.chatSendBtn.addEventListener('click', sendChatMessage);
els.chatMessageInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    sendChatMessage();
  }
});
els.chatChannel.addEventListener('change', () => {
  void refreshChatHistory();
});

els.canvas.addEventListener('pointerdown', onCanvasPointerDown);
els.joystickBase.addEventListener('pointerdown', onJoystickPointerDown);
els.joystickBase.addEventListener('pointermove', onJoystickPointerMove);
els.joystickBase.addEventListener('pointerup', onJoystickPointerUp);
els.joystickBase.addEventListener('pointercancel', onJoystickPointerUp);
els.joystickBase.addEventListener('lostpointercapture', () => {
  sendStopPilot();
  resetJoystick();
});

if (els.minimapCanvas) {
  els.minimapCanvas.addEventListener('click', onMinimapClick);
}

if (els.keyboardOverlay) {
  els.keyboardOverlay.addEventListener('click', (event) => {
    if (event.target === els.keyboardOverlay || event.target.closest('.keyboard-overlay-inner')) {
      hideKeyboardOverlay();
    }
  });
}

/* ─── Quick-Access Buttons ─── */
if (els.qaInventoryBtn) {
  els.qaInventoryBtn.addEventListener('click', () => showTab('combat'));
}
if (els.qaQuestBtn) {
  els.qaQuestBtn.addEventListener('click', () => showTab('quests'));
}
if (els.qaNavBtn) {
  els.qaNavBtn.addEventListener('click', () => showTab('sector'));
}
if (els.qaHelpBtn) {
  els.qaHelpBtn.addEventListener('click', () => showTab('guide'));
}

/* ─── Panel Close Button ─── */
if (els.panelCloseBtn) {
  els.panelCloseBtn.addEventListener('click', closePanelDrawer);
}

/* ─── Mobile Swipe Gesture for Panel Drawer ─── */
(function initPanelSwipeGesture() {
  const panelArea = document.querySelector('.panel-area-wrapper');
  if (!panelArea) return;

  let touchStartY = 0;
  let touchStartX = 0;
  let isSwiping = false;

  panelArea.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    touchStartY = e.touches[0].clientY;
    touchStartX = e.touches[0].clientX;
    isSwiping = true;
  }, { passive: true });

  panelArea.addEventListener('touchend', (e) => {
    if (!isSwiping) return;
    isSwiping = false;
    if (e.changedTouches.length !== 1) return;
    const deltaY = e.changedTouches[0].clientY - touchStartY;
    const deltaX = Math.abs(e.changedTouches[0].clientX - touchStartX);
    // Only vertical swipes (not horizontal scrolling)
    if (deltaX > Math.abs(deltaY)) return;
    const panelPanesContainer = document.querySelector('.panel-panes');
    if (!panelPanesContainer) return;
    // Swipe up to open (delta negative)
    if (deltaY < -40 && !panelPanesContainer.classList.contains('expanded')) {
      showTab(state.activeTab || 'combat');
    }
    // Swipe down to close (delta positive)
    if (deltaY > 40 && panelPanesContainer.classList.contains('expanded')) {
      closePanelDrawer();
    }
  }, { passive: true });
})();

resetJoystick();
bootstrap();
