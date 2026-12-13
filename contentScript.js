(() => {
  'use strict';

  // Swallow extension reload invalidation rejections from older contexts.
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason;
    const message = String(reason?.message || reason || '');
    if (message.includes('Extension context invalidated')) {
      event.preventDefault();
    }
  });

  // ===== Structure =====
  // 1) Settings & constants
  // 2) State
  // 3) Utilities
  // 4) Notion (contentNotion.js)
  // 5) Theme / header / right rail
  // 6) Parsing & index
  // 7) Search
  // 8) Dock UI
  // 9) Observers & init

  // ===== Settings =====
  const HOST = location.hostname || '';
  const IS_CHATGPT_HOST =
    HOST === 'chatgpt.com' ||
    HOST.endsWith('.chatgpt.com') ||
    HOST === 'chat.openai.com';
  const IS_GEMINI_HOST = HOST === 'gemini.google.com' || HOST === 'bard.google.com';
  const IS_CLAUDE_HOST = HOST === 'claude.ai' || HOST.endsWith('.claude.ai');
  const SITE = IS_CHATGPT_HOST
    ? 'chatgpt'
    : (IS_GEMINI_HOST ? 'gemini' : (IS_CLAUDE_HOST ? 'claude' : 'unknown'));
  try { document.documentElement.dataset.ciSite = SITE; } catch {}

  const CHATGPT_ROLE_SELECTOR = '[data-message-author-role], [data-message-role]';
  const CHATGPT_ROLE_HEADING = '[data-conversation-role="user"], [data-conversation-role="assistant"]';
  const GEMINI_MESSAGE_SELECTORS = [
    'user-query',
    'user-query-content',
    '.user-query-bubble-with-background',
    '.query-text',
    'model-response',
    'response-container',
    '.response-container',
    'structured-content-container',
    'message-content',
    '.model-response-text',
    '.markdown-main-panel',
    '.conversation-container',
    '[data-message-author-role]',
    '[data-message-author]',
    '[data-message-role]',
    '[data-message-id]',
    '[data-turn-id]',
    '[data-conversation-turn-id]',
    '[data-testid*="message" i]',
    '[data-test-id*="message" i]',
    '[data-testid*="response" i]',
    '[data-test-id*="response" i]',
    '[data-testid*="conversation" i]',
    '[data-test-id*="conversation" i]',
    'article',
    '[role="article"]',
    '[role="listitem"]'
  ];
  const GEMINI_MESSAGE_SELECTOR = GEMINI_MESSAGE_SELECTORS.join(', ');
  const GEMINI_CONVERSATION_SELECTOR = '.conversation-container.message-actions-hover-boundary, .conversation-container';
  const GEMINI_USER_NODE_SELECTOR = 'user-query, user-query-content, .user-query-bubble-with-background, .query-text';
  const GEMINI_ASSISTANT_NODE_SELECTOR = 'model-response, response-container, .response-container, structured-content-container, message-content, .model-response-text, .markdown-main-panel';
  const GEMINI_ROLE_HINT_SELECTOR = [
    '[data-message-author]',
    '[data-message-role]',
    '[data-author]',
    '[data-role]',
    '[data-source]',
    '[data-testid*="user" i]',
    '[data-test-id*="user" i]',
    '[data-testid*="assistant" i]',
    '[data-test-id*="assistant" i]',
    '[data-testid*="model" i]',
    '[data-test-id*="model" i]',
    '[data-testid*="gemini" i]',
    '[data-test-id*="gemini" i]',
    '[data-testid*="bard" i]',
    '[data-test-id*="bard" i]',
    '[aria-label*="You" i]',
    '[aria-label*="Assistant" i]',
    '[aria-label*="Model" i]',
    '[aria-label*="Gemini" i]',
    '[aria-label*="Bard" i]',
    '[title*="You" i]',
    '[title*="Assistant" i]',
    '[title*="Model" i]',
    '[title*="Gemini" i]',
    '[title*="Bard" i]',
    'img[alt*="You" i]',
    'img[alt*="Gemini" i]',
    'img[alt*="Bard" i]'
  ].join(', ');
  const CLAUDE_MESSAGE_SELECTORS = [
    '[data-test-render-count]',
    '[data-message-author-role]',
    '[data-message-author]',
    '[data-message-role]',
    '[data-message-id]',
    '[data-turn-id]',
    '[data-conversation-turn-id]',
    '[data-testid*="message" i]',
    '[data-test-id*="message" i]',
    '[data-testid*="chat-message" i]',
    '[data-test-id*="chat-message" i]',
    '[data-testid="user-message"]',
    '.font-claude-response',
    '.standard-markdown',
    '[data-is-streaming]',
    '[data-testid*="conversation" i]',
    '[data-test-id*="conversation" i]',
    'article',
    '[role="article"]',
    '[role="listitem"]'
  ];
  const CLAUDE_MESSAGE_SELECTOR = CLAUDE_MESSAGE_SELECTORS.join(', ');
  const CLAUDE_ROLE_HINT_SELECTOR = [
    '[data-message-author]',
    '[data-message-role]',
    '[data-author]',
    '[data-role]',
    '[data-source]',
    '[data-testid*="user" i]',
    '[data-test-id*="user" i]',
    '[data-testid*="assistant" i]',
    '[data-test-id*="assistant" i]',
    '[data-testid*="claude" i]',
    '[data-test-id*="claude" i]',
    '[aria-label*="You" i]',
    '[aria-label*="Assistant" i]',
    '[aria-label*="Model" i]',
    '[aria-label*="Claude" i]',
    '[title*="You" i]',
    '[title*="Assistant" i]',
    '[title*="Model" i]',
    '[title*="Claude" i]',
    'img[alt*="You" i]',
    'img[alt*="Claude" i]'
  ].join(', ');
  const ROLE_ATTRS = [
    'data-message-author',
    'data-message-role',
    'data-author',
    'data-role',
    'data-source',
    'data-testid',
    'data-test-id',
    'data-qa',
    'data-qa-id',
    'aria-label',
    'title',
    'alt'
  ];
  const USER_ROLE_REGEX = /\b(user|you|human)\b/i;
  const ASSISTANT_ROLE_REGEX = /\b(assistant|model|gemini|bard|claude|anthropic)\b/i;
  const LS_PREFIX = 'ci_v4_event_retry';
  const DOCK_STATE_KEY = `${LS_PREFIX}:dock_state`;
  const DEFAULT_SETTINGS = globalThis.CISettings?.DEFAULTS || {
    edgeWidthMult: 3,
    edgeVerticalPad: 10,
    enabled: true,
    showStatus: false,
    notionToken: '',
    notionDatabaseId: '',
    notionProfiles: [],
    notionActiveProfileId: ''
  };
  const Notion = globalThis.CINotion || {
    setConfig: () => {},
    saveGroupCard: async () => {}
  };

  // ヘッダー下余白
  const EXTRA_TOP_GAP_PX = 8;

  // スクロール着地補正
  const SETTLE_PASSES = [0, 180]; // ms

  // 装飾（たたむ/開く）まとめ
  const DECORATE_DEBOUNCE_MS = 200;

  // ドック再描画まとめ
  const DOCK_REFRESH_DEBOUNCE_MS = 200;

  // ルート移動後の最初の自動生成は遅延
  const ROUTE_AUTO_REFRESH_DELAY_MS = 700;

  // 失敗時の再試行
  const RETRY_INTERVAL_MS = 1000;
  const MAX_RETRY_ATTEMPTS = 30; // 無限ループ防止（=最大30秒）

  // 1回の試行でDOMを待つ最大（短め。失敗したらリトライ）
  const WAIT_MESSAGES_MAX_MS = 1200;
  const WAIT_MESSAGES_INTERVAL_MS = 120;
  const QUIET_WAIT_MS = 240;
  const QUIET_WAIT_MAX_MS = 1800;
  const LIVE_REFRESH_INTERVAL_MS = 800;

  const DOCK_WIDTH_VAR = '--ci-dock-width';
  const DOCK_SHIFT_DURATION_MS = 400;

  const i18n = (key, substitutions) => {
    try {
      if (chrome?.i18n?.getMessage) {
        const msg = chrome.i18n.getMessage(key, substitutions);
        if (msg) return msg;
      }
    } catch {}
    return key;
  };
  const getUiLang = () => {
    try {
      return chrome?.i18n?.getUILanguage?.() || '';
    } catch {
      return '';
    }
  };
  const getUiDir = () => {
    try {
      return chrome?.i18n?.getMessage?.('@@bidi_dir') || '';
    } catch {
      return '';
    }
  };

  // ===== State =====
  // Settings & feature flags
  let isEnabled = DEFAULT_SETTINGS.enabled;
  let animateCards = true;
  let showStatusEnabled = DEFAULT_SETTINGS.showStatus;

  // UI feedback (toast + settings)
  let toastTimer = null;
  let toastAnchor = null;
  let lastToast = null;
  let toastRepositionTimer = null;
  let toastFollowToken = 0;
  let toastShowToken = 0;
  let toastSnapTimer = null;
  let dockMotionUntil = 0;
  let autoSettingsOpen = false;

  // Dock UI state
  let dockPinned = false;
  let searchExpanded = false;
  let dockScrollbarRaf = null;
  let geminiHeaderEl = null;
  let geminiHeaderUpdateBusy = false;
  let geminiHeaderEls = [];
  let geminiShiftScanTimer = null;
  let lastGeminiShiftScanAt = 0;

  // Right rail handling
  let rightRailTimer = null;
  let rightRailEl = null;

  // Highlight / flash
  let flashScopeEls = [];
  let activeFlashEls = new Set();
  let pendingHeadingHighlight = null;
  let headingHighlightToken = 0;

  // Decoration
  let decorating = false;
  let decorateTimer = null;

  // Search
  let searchMatches = [];
  let searchIndex = -1;
  let searchTimer = null;
  let searchRestoreToken = 0;

  // Dock lifecycle & rendering
  let dock = null;
  let dockEls = null;
  let dockTimer = null;
  let rightRailPoller = null;
  let generatingPoller = null;
  let lastGenerating = false;
  let handleIntroPlayed = false;
  let canAnimateCards = true;
  let generationAnimatePending = false;
  // Tokens start at 1: routeAnimateToken === 0 means "no warmup pending", so a
  // routeToken of 0 would make every refresh look like a post-navigation warmup
  // (waiting for a quiet DOM, which never happens while an answer streams).
  let routeToken = 1;
  let routeAnimateToken = 1;
  let lastConversationMutationAt = 0;
  let routeRefreshInFlight = false;
  let dockListQuery = '';
  let liveRefreshTimer = null;
  let liveRefreshInFlight = false;
  let pinned = false;
  let groupByMsgId = new Map();
  let lastFocusedGroupId = '';
  let sectionTargets = [];
  let dockAnimateTimer = null;
  let closeTimer = null;
  let dockGroupCache = new Map();
  // Per-message index item cache (reused while a message's DOM is unchanged)
  let indexItemCache = new WeakMap();
  let dirtyMsgNodes = new Set();
  // Refresh coalescing
  let refreshInFlight = null;
  let refreshQueuedReason = null;
  // Right-rail polling backoff while no rail is present
  let rightRailMissTicks = 0;

  // Retry flow
  let retryInterval = null;
  let retryAttempt = 0;
  let retryToken = 0;
  let firstTimer = null;

  // Observers
  let convObserver = null;
  let convObservedRoot = null;
  let nextMsgIdSeq = 1;
  let settleScrollTimers = [];

  // Routing
  let lastHref = location.href;

  // Status
  let statusHoldUntil = 0;
  let statusKind = 'none'; // none | generating | updating | retry | giveup

  // ===== Utilities =====
  function normalizeText(s) {
    return (s || '').replace(/\s+/g, ' ').trim();
  }
  function safeSnippet(text, n = 70) {
    const t = normalizeText(text);
    return t.length > n ? t.slice(0, n) + '…' : t;
  }
  function matchRoleToken(value) {
    if (!value) return null;
    const v = String(value);
    if (ASSISTANT_ROLE_REGEX.test(v)) return 'assistant';
    if (USER_ROLE_REGEX.test(v)) return 'user';
    return null;
  }
  function matchRoleFromAttributes(el) {
    if (!el?.getAttribute) return null;
    for (const attr of ROLE_ATTRS) {
      const val = el.getAttribute(attr);
      if (!val) continue;
      if ((attr === 'aria-label' || attr === 'title') && val.length > 48) continue;
      const role = matchRoleToken(val);
      if (role) return role;
    }
    return null;
  }
  function matchRoleFromText(text) {
    const t = normalizeText(text || '').toLowerCase();
    if (!t || t.length > 48) return null;
    if (t === 'you' || t === 'user' || t === 'human') return 'user';
    if (
      t === 'assistant' ||
      t === 'model' ||
      t.includes('gemini') ||
      t.includes('bard') ||
      t.includes('claude') ||
      t.includes('anthropic')
    ) {
      return 'assistant';
    }
    return null;
  }
  function inferRoleFromHints(node, hintSelector) {
    const direct = matchRoleFromAttributes(node);
    if (direct) return direct;

    const hint = node?.querySelector?.(hintSelector);
    if (hint) {
      const hintAttr = matchRoleFromAttributes(hint);
      if (hintAttr) return hintAttr;
      const hintText = matchRoleFromText(hint.textContent || '');
      if (hintText) return hintText;
    }

    const header = node?.querySelector?.('header, [role="heading"], h1, h2, h3');
    if (header) {
      const headerRole = matchRoleFromText(header.textContent || '');
      if (headerRole) return headerRole;
    }

    return null;
  }
  function inferGeminiRole(node) {
    if (!node) return null;
    const tag = node.tagName?.toLowerCase?.() || '';
    if (tag === 'user-query' || tag === 'user-query-content') return 'user';
    if (
      tag === 'model-response' ||
      tag === 'response-container' ||
      tag === 'structured-content-container' ||
      tag === 'message-content'
    ) {
      return 'assistant';
    }
    if (node.closest?.(GEMINI_USER_NODE_SELECTOR)) return 'user';
    if (node.closest?.(GEMINI_ASSISTANT_NODE_SELECTOR)) return 'assistant';
    return inferRoleFromHints(node, GEMINI_ROLE_HINT_SELECTOR);
  }
  function inferClaudeRole(node) {
    if (!node) return null;
    if (node.matches?.('[data-testid="user-message"]') || node.querySelector?.('[data-testid="user-message"]')) {
      return 'user';
    }
    if (
      node.matches?.('.font-claude-response') ||
      node.querySelector?.('.font-claude-response') ||
      node.querySelector?.('.standard-markdown')
    ) {
      return 'assistant';
    }
    if (node.matches?.('[data-is-streaming]') || node.querySelector?.('[data-is-streaming]')) {
      return 'assistant';
    }
    return inferRoleFromHints(node, CLAUDE_ROLE_HINT_SELECTOR);
  }
  function dedupeNodes(nodes) {
    const seen = new Set();
    const out = [];
    for (const n of nodes || []) {
      if (!n || seen.has(n)) continue;
      seen.add(n);
      out.push(n);
    }
    return out;
  }
  function filterMessageNodes(nodes) {
    return dedupeNodes(nodes).filter((node) => {
      const role = extractRole(node);
      return role === 'user' || role === 'assistant';
    });
  }
  function isLikelyMessageNode(node) {
    if (!(node instanceof HTMLElement)) return false;
    if (node.querySelector?.('textarea, [contenteditable="true"], [role="textbox"]')) return false;
    const text = normalizeText(node.textContent || '');
    return text.length > 0;
  }
  function filterClaudeMessageNodes(nodes) {
    const items = dedupeNodes(nodes)
      .map((node) => ({ node, role: extractRole(node) }));

    const known = items.filter(i => i.role === 'user' || i.role === 'assistant');
    const hasAssistant = known.some(i => i.role === 'assistant');
    const hasUser = known.some(i => i.role === 'user');

    if (hasAssistant) {
      for (const it of known) {
        if (it.node?.dataset) delete it.node.dataset.ciRoleOverride;
      }
      return known.map(i => i.node);
    }

    const candidates = items.filter(i => i.role !== 'unknown' || isLikelyMessageNode(i.node));
    if (!candidates.length) return [];

    if (!hasUser && !hasAssistant) {
      let nextRole = 'user';
      return candidates.map((it) => {
        if (it.node?.dataset) it.node.dataset.ciRoleOverride = nextRole;
        nextRole = nextRole === 'user' ? 'assistant' : 'user';
        return it.node;
      });
    }

    let lastRole = null;
    const out = [];
    for (const it of candidates) {
      if (it.role === 'user' || it.role === 'assistant') {
        if (it.node?.dataset) delete it.node.dataset.ciRoleOverride;
        out.push(it.node);
        lastRole = it.role;
        continue;
      }
      const inferred = lastRole === 'user' ? 'assistant' : (lastRole === 'assistant' ? 'user' : 'assistant');
      if (it.node?.dataset) it.node.dataset.ciRoleOverride = inferred;
      out.push(it.node);
      lastRole = inferred;
    }
    return out;
  }
  function loadSettings() {
    if (globalThis.CISettings?.load) return globalThis.CISettings.load();
    return Promise.resolve({ ...DEFAULT_SETTINGS });
  }
  function t(key, substitutions) {
    return i18n(key, substitutions);
  }
  const REASON_MESSAGE_KEYS = {
    dock_not_ready: 'reason_dock_not_ready',
    dock_closed: 'reason_dock_closed',
    dom_timeout: 'reason_dom_timeout',
    no_messages: 'reason_no_messages',
    no_index: 'reason_no_index'
  };
  function formatReason(reason) {
    const key = REASON_MESSAGE_KEYS[reason];
    return key ? t(key) : reason;
  }
  function applyDockLocale() {
    if (!dock) return;
    const lang = getUiLang();
    const dir = getUiDir();
    if (lang) dock.setAttribute('lang', lang);
    if (dir) dock.setAttribute('dir', dir);
  }
  function updateDockText() {
    if (!dockEls) return;
    applyDockLocale();
    if (dockEls.handleLabel) dockEls.handleLabel.textContent = t('tab_label');
    if (dockEls.handle) {
      const label = t('title');
      dockEls.handle.title = label;
      dockEls.handle.setAttribute('aria-label', label);
    }
    if (dockEls.settingsBtn) {
      const label = t('settings');
      dockEls.settingsBtn.title = label;
      dockEls.settingsBtn.setAttribute('aria-label', label);
    }
    if (dock) {
      const saveTip = t('save_notion_tip');
      dock.querySelectorAll('.ci-group-save').forEach((btn) => {
        btn.dataset.toast = saveTip;
      });
    }
    if (dockEls.titleRefresh) {
      const label = t('refresh');
      dockEls.titleRefresh.title = label;
      dockEls.titleRefresh.setAttribute('aria-label', label);
    }
    if (dockEls.pinToggle) {
      const label = pinned ? t('unpin') : t('pin');
      dockEls.pinToggle.title = label;
      dockEls.pinToggle.setAttribute('aria-label', label);
      dockEls.pinToggle.setAttribute('aria-pressed', pinned ? 'true' : 'false');
    }
    if (dockEls.searchToggle) {
      const label = t('search');
      dockEls.searchToggle.title = label;
      dockEls.searchToggle.setAttribute('aria-label', label);
    }
    if (dockEls.q) {
      const label = t('search');
      dockEls.q.placeholder = '';
      dockEls.q.setAttribute('aria-label', label);
    }
    if (dockEls.prev) {
      const label = t('prev');
      dockEls.prev.title = label;
      dockEls.prev.setAttribute('aria-label', label);
    }
    if (dockEls.next) {
      const label = t('next');
      dockEls.next.title = label;
      dockEls.next.setAttribute('aria-label', label);
    }
    if (dockEls.prevSection) {
      const label = t('section_prev');
      dockEls.prevSection.dataset.ciLongLabel = label;
      dockEls.prevSection.setAttribute('aria-label', label);
      dockEls.prevSection.title = label;
    }
    if (dockEls.nextSection) {
      const label = t('section_next');
      dockEls.nextSection.dataset.ciLongLabel = label;
      dockEls.nextSection.setAttribute('aria-label', label);
      dockEls.nextSection.title = label;
    }
    if (dockEls.sectionSearch) {
      const label = t('search');
      dockEls.sectionSearch.title = label;
      dockEls.sectionSearch.setAttribute('aria-label', label);
    }
    updateToggleCollapseLabel();
    updateSectionButtons();
    updateSectionButtonLabels();
  }

  function scheduleGeminiShiftScan() {
    if (SITE !== 'gemini') return;
    if (geminiShiftScanTimer) return;
    const now = Date.now();
    if (now - lastGeminiShiftScanAt < 300) return;
    geminiShiftScanTimer = setTimeout(() => {
      geminiShiftScanTimer = null;
      lastGeminiShiftScanAt = Date.now();
      setupGeminiShiftTargets();
    }, 120);
  }
  function setupGeminiShiftTargets() {
    if (SITE !== 'gemini') return;
    const walkComposedParents = (start, limit = 12) => {
      const out = [];
      let cur = start;
      for (let i = 0; i < limit && cur; i += 1) {
        out.push(cur);
        if (cur.parentElement) {
          cur = cur.parentElement;
          continue;
        }
        const rootNode = cur.getRootNode?.();
        cur = rootNode?.host || null;
      }
      return out;
    };

    const content = document.querySelector('bard-sidenav-content');
    let root = content;
    for (let i = 0; i < 6 && root?.parentElement; i += 1) {
      root = root.parentElement;
      if (root.tagName && String(root.tagName).toLowerCase().includes('bard')) break;
    }
    const rootCandidate =
      document.querySelector('bard-sidenav') ||
      document.querySelector('bard-sidenav-container') ||
      root ||
      content;
    const currentRoot = document.querySelector('.ci-gemini-shift-root');
    if (currentRoot && currentRoot !== rootCandidate) currentRoot.classList.remove('ci-gemini-shift-root');
    if (rootCandidate?.classList) rootCandidate.classList.add('ci-gemini-shift-root');

    const selector = [
      'header',
      '[role="banner"]',
      '[data-test-id*="header" i]',
      '[data-test-id*="top" i]',
      '[data-test-id*="app-bar" i]',
      '[data-test-id*="appbar" i]',
      '[data-testid*="header" i]',
      '[data-testid*="top" i]',
      '[data-testid*="app-bar" i]',
      '[data-testid*="appbar" i]',
      '[data-node-type*="app-bar" i]',
      '[data-node-type*="top-bar" i]',
      '[data-node-type*="header" i]',
      '[class*="header" i]',
      '[class*="top-bar" i]',
      '[class*="app-bar" i]',
      '[class*="appbar" i]',
      'top-bar',
      'top-bar-actions',
      'top-bar-container',
      'top-bar-wrapper',
      'top-bar-row',
      'top-bar-header',
      'top-bar-layout',
      'top-bar-shell',
      'app-bar',
      'app-bar-container',
      'app-bar-wrapper',
      'app-bar-row',
      'app-header',
      'appbar',
      'appbar-container',
      'appbar-row',
      'bard-app-bar',
      'bard-top-bar',
      'bard-app-header',
      'bard-header'
    ].join(', ');
    const buffer = document.querySelector('.desktop-ogb-buffer');
    const bufferHeight = buffer?.getBoundingClientRect?.().height || 0;
    const viewportWidth = window.innerWidth || 0;
    const widthScore = (rect) => {
      if (!rect || !viewportWidth) return 0;
      const ratio = rect.width / viewportWidth;
      if (ratio >= 0.85) return 6;
      if (ratio >= 0.75) return 5;
      if (ratio >= 0.65) return 4;
      if (ratio >= 0.55) return 3;
      if (ratio >= 0.45) return 2;
      if (ratio >= 0.35) return 1;
      return 0;
    };
    const isHeaderRect = (rect) => {
      if (!rect) return false;
      if (rect.top > 28 || rect.bottom <= 0) return false;
      if (rect.width < 200 || rect.height < 24 || rect.height > 240) return false;
      return true;
    };
    const findHeaderContainer = (node) => {
      if (!node) return null;
      const viewportHeight = window.innerHeight || 0;
      const chain = walkComposedParents(node, 12);
      let pick = node;
      let pickScore = -1;
      let widest = null;
      let widestScore = -1;
      for (const cur of chain) {
        if (!(cur instanceof HTMLElement) || isDockEl(cur)) continue;
        const rect = cur.getBoundingClientRect?.();
        if (!rect) continue;
        if (rect.top > 40 || rect.bottom <= 0) continue;
        if (rect.height < 24 || rect.height > 240) continue;
        if (viewportHeight && rect.height > viewportHeight * 0.4) continue;
        if (rect.width < 200) continue;
        const style = window.getComputedStyle?.(cur);
        const pos = style?.position;
        let score = 0;
        score += widthScore(rect);
        if (pos === 'fixed' || pos === 'sticky') score += 2;
        if (bufferHeight > 0 && Math.abs(rect.height - bufferHeight) <= 18) score += 1;
        if (score > widestScore) {
          widest = cur;
          widestScore = score;
        }
        if (score > pickScore) {
          pick = cur;
          pickScore = score;
        }
      }
      if (widest && widestScore >= 3) return widest;
      return pick || node;
    };
    const hasBrandText = (el) => {
      const txt = normalizeText(el.textContent || '');
      const aria = normalizeText(el.getAttribute?.('aria-label') || '');
      const title = normalizeText(el.getAttribute?.('title') || '');
      const combined = `${txt} ${aria} ${title}`.trim();
      return (
        combined.includes('Gemini') ||
        combined.includes('ジェミニ') ||
        combined.includes('Bard') ||
        combined.includes('バード')
      );
    };
    const scoreCandidate = (el, rect) => {
      let score = 0;
      if (hasBrandText(el)) score += 4;
      const style = window.getComputedStyle?.(el);
      const pos = style?.position;
      if (pos === 'fixed' || pos === 'sticky') score += 2;
      if (bufferHeight > 0 && Math.abs(rect.height - bufferHeight) <= 18) score += 2;
      score += widthScore(rect);
      return score;
    };
    const candidates = Array.from(document.querySelectorAll(selector))
      .map((el) => ({ el, rect: el.getBoundingClientRect?.() }))
      .filter(({ el, rect }) => !isDockEl(el) && isHeaderRect(rect));
    const candidateSet = new Set(candidates.map((c) => c.el));
    const pushCandidate = (el) => {
      if (!el || candidateSet.has(el)) return;
      candidateSet.add(el);
      candidates.push({ el, rect: el.getBoundingClientRect?.() });
    };
    const topAnchors = [];
    const pushAnchor = (el) => {
      if (!el || topAnchors.includes(el)) return;
      topAnchors.push(el);
    };
    const rightAnchors = [];
    const rightAnchorSet = new Set();
    const pushRightAnchor = (el) => {
      if (!el || rightAnchorSet.has(el)) return;
      rightAnchorSet.add(el);
      rightAnchors.push(el);
    };
    const isHeaderishElement = (el) => {
      if (!el || !(el instanceof HTMLElement)) return false;
      const rect = el.getBoundingClientRect?.();
      if (isHeaderRect(rect)) return true;
      const tag = (el.tagName || '').toLowerCase();
      if (tag.includes('top-bar') || tag.includes('app-bar') || tag.includes('appbar')) return true;
      if (tag.includes('header') || tag.includes('banner')) return true;
      const cls = String(el.className || '').toLowerCase();
      if (cls.includes('top-bar') || cls.includes('app-bar') || cls.includes('appbar')) return true;
      if (cls.includes('header') || cls.includes('banner')) return true;
      return false;
    };
    const isTopBarSegment = (el) => {
      if (!el || !(el instanceof HTMLElement) || isDockEl(el)) return false;
      const rect = el.getBoundingClientRect?.();
      if (!rect) return false;
      if (rect.top > 60 || rect.bottom <= 0) return false;
      if (rect.height < 24 || rect.height > 120) return false;
      if (rect.width < 120) return false;
      const style = window.getComputedStyle?.(el);
      const pos = style?.position;
      if (pos === 'fixed' || pos === 'sticky') return true;
      return isHeaderishElement(el);
    };
    const isRightAnchorRect = (rect) => {
      if (!rect || !viewportWidth) return false;
      if (rect.top > 64 || rect.bottom <= 0) return false;
      if (rect.height < 24 || rect.height > 120) return false;
      if (rect.width < 32 || rect.width > viewportWidth * 0.6) return false;
      return rect.right >= viewportWidth - 4;
    };
    const findRightAnchorContainer = (node) => {
      if (!node) return null;
      const chain = walkComposedParents(node, 10);
      let fallback = null;
      for (const cur of chain) {
        if (!(cur instanceof HTMLElement) || isDockEl(cur)) continue;
        const rect = cur.getBoundingClientRect?.();
        if (!isRightAnchorRect(rect)) continue;
        if (!fallback) fallback = cur;
        const pos = window.getComputedStyle?.(cur)?.position;
        if (pos === 'fixed' || pos === 'sticky' || pos === 'absolute') return cur;
      }
      return fallback;
    };
    const addPointCandidates = (x, y) => {
      if (!document.elementsFromPoint) return;
      const stack = document.elementsFromPoint(x, y);
      const anchor = stack.find((el) => isHeaderishElement(el) && !isDockEl(el))
        || stack.find((el) => el instanceof HTMLElement && !isDockEl(el));
      if (anchor) pushAnchor(anchor);
      const rightAnchorSeed = stack.find((el) => {
        if (!(el instanceof HTMLElement) || isDockEl(el)) return false;
        const rect = el.getBoundingClientRect?.();
        return isRightAnchorRect(rect);
      });
      if (rightAnchorSeed) {
        const rightContainer = findRightAnchorContainer(rightAnchorSeed);
        if (rightContainer) pushRightAnchor(rightContainer);
      }
      for (const el of stack) {
        const chain = walkComposedParents(el, 12);
        for (const cur of chain) {
          if (!(cur instanceof HTMLElement) || isDockEl(cur)) continue;
          const rect = cur.getBoundingClientRect?.();
          if (isHeaderRect(rect)) pushCandidate(cur);
        }
      }
    };
    const points = [
      { x: Math.min(40, Math.max(10, Math.round(viewportWidth * 0.05) || 12)), y: 12 },
      { x: Math.round(viewportWidth * 0.5), y: 12 },
      { x: Math.round(viewportWidth * 0.9), y: 12 }
    ].filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && p.x > 0);
    points.forEach((p) => addPointCandidates(p.x, p.y));
    const scanRightAnchors = () => {
      if (!document.body) return;
      const all = Array.from(document.body.querySelectorAll('*'));
      for (const el of all) {
        if (!(el instanceof HTMLElement) || isDockEl(el)) continue;
        const rect = el.getBoundingClientRect?.();
        if (!isRightAnchorRect(rect)) continue;
        const pos = window.getComputedStyle?.(el)?.position;
        if (pos !== 'fixed' && pos !== 'sticky' && pos !== 'absolute') continue;
        pushRightAnchor(el);
      }
    };
    if (!rightAnchors.length) scanRightAnchors();

    const findCommonHeader = (anchors) => {
      if (!anchors || anchors.length < 2) return null;
      const filtered = anchors.filter((el) => isHeaderishElement(el));
      if (filtered.length < 2) return null;
      const chains = filtered.map((el) => walkComposedParents(el, 16));
      const sets = chains.map((list) => new Set(list));
      const first = chains[0] || [];
      let best = null;
      let bestScore = -1;
      for (const el of first) {
        if (!(el instanceof HTMLElement) || isDockEl(el)) continue;
        if (!sets.every((s) => s.has(el))) continue;
        const rect = el.getBoundingClientRect?.();
        if (!isHeaderRect(rect)) continue;
        let score = widthScore(rect);
        const pos = window.getComputedStyle?.(el)?.position;
        if (pos === 'fixed' || pos === 'sticky') score += 2;
        if (score > bestScore) {
          best = el;
          bestScore = score;
        }
      }
      return bestScore >= 3 ? best : null;
    };

    const currentHeader = (geminiHeaderEl && geminiHeaderEl.isConnected)
      ? geminiHeaderEl
      : document.querySelector('.ci-gemini-shift-header');
    let header = null;
    let bestScore = -1;
    if (currentHeader && !isDockEl(currentHeader)) {
      const rect = currentHeader.getBoundingClientRect?.();
      if (isHeaderRect(rect)) {
        header = currentHeader;
        bestScore = scoreCandidate(currentHeader, rect);
      } else {
        currentHeader.classList.remove('ci-gemini-shift-header');
        delete currentHeader.dataset.ciGeminiDetached;
        restoreGeminiHeaderStyle(currentHeader);
      }
    }
    for (const { el, rect } of candidates) {
      if (!el || !rect) continue;
      const score = scoreCandidate(el, rect);
      if (score > bestScore) {
        header = el;
        bestScore = score;
      }
    }
    if (header) {
      const containerHeader = findHeaderContainer(header);
      header = containerHeader || header;
    }
    const commonHeader = findCommonHeader(topAnchors);
    if (commonHeader) {
      const commonRect = commonHeader.getBoundingClientRect?.();
      const headerRect = header?.getBoundingClientRect?.();
      const commonScore = commonRect ? widthScore(commonRect) : 0;
      const headerScore = headerRect ? widthScore(headerRect) : 0;
      if (!header || commonScore > headerScore) header = commonHeader;
    }
    if (currentHeader && currentHeader !== header) {
      currentHeader.classList.remove('ci-gemini-shift-header');
      delete currentHeader.dataset.ciGeminiDetached;
      restoreGeminiHeaderStyle(currentHeader);
    }
    const headerSet = new Set();
    if (header) headerSet.add(header);
    const headerRect = header?.getBoundingClientRect?.();
    const headerRatio = (headerRect && viewportWidth) ? (headerRect.width / viewportWidth) : 0;
    if (headerRatio > 0 && headerRatio < 0.7 && topAnchors.length) {
      for (const anchor of topAnchors) {
        const container = findHeaderContainer(anchor) || anchor;
        if (container) headerSet.add(container);
      }
    }
    for (const anchor of topAnchors) {
      const chain = walkComposedParents(anchor, 12);
      for (const cur of chain) {
        if (isTopBarSegment(cur)) headerSet.add(cur);
      }
    }
    const maxRatio = (() => {
      let max = 0;
      for (const el of headerSet) {
        const rect = el?.getBoundingClientRect?.();
        if (!rect || !viewportWidth) continue;
        const r = rect.width / viewportWidth;
        if (r > max) max = r;
      }
      return max;
    })();
    const shouldScanFixedTop = headerSet.size < 2 || maxRatio < 0.7;
    if (shouldScanFixedTop && document.body) {
      const fixedCandidates = [];
      const all = Array.from(document.body.querySelectorAll('*'));
      for (const el of all) {
        if (!(el instanceof HTMLElement) || isDockEl(el)) continue;
        const rect = el.getBoundingClientRect?.();
        if (!rect) continue;
        if (rect.top > 64 || rect.bottom <= 0) continue;
        if (rect.height < 24 || rect.height > 120) continue;
        const style = window.getComputedStyle?.(el);
        const pos = style?.position;
        const isFixedLike = pos === 'fixed' || pos === 'sticky';
        if (isRightAnchorRect(rect) && (pos === 'fixed' || pos === 'sticky' || pos === 'absolute')) {
          pushRightAnchor(el);
        }
        if (rect.width < 200) continue;
        if (!isFixedLike) continue;
        fixedCandidates.push(el);
      }
      const fixedSet = fixedCandidates.filter((el) =>
        !fixedCandidates.some((other) => other !== el && other.contains(el))
      );
      fixedSet.forEach((el) => headerSet.add(el));
    }
    const originalHeaderSet = new Set(headerSet);
    let headerList = Array.from(headerSet).filter((el) => el instanceof HTMLElement);
    const isHeaderTag = (el) => {
      if (!el) return false;
      const tag = String(el.tagName || '').toLowerCase();
      const cls = String(el.className || '').toLowerCase();
      return tag.includes('top-bar') || tag.includes('app-bar') || tag.includes('appbar') ||
        tag.includes('header') || tag.includes('banner') ||
        cls.includes('top-bar') || cls.includes('app-bar') || cls.includes('appbar') ||
        cls.includes('header') || cls.includes('banner');
    };
    const isRightPinned = (el) => rightAnchorSet.has(el);
    const rightPinnedList = headerList.filter((el) => rightAnchorSet.has(el));
    const taggedList = headerList.filter((el) => isHeaderTag(el));
    if (taggedList.length) headerList = taggedList;
    if (rightPinnedList.length) headerList = Array.from(new Set([...headerList, ...rightPinnedList]));
    headerList = headerList.filter((el) =>
      rightAnchorSet.has(el) ||
      !headerList.some((other) => other !== el && other.contains(el) && !isHeaderTag(el))
    );
    const wideList = headerList.filter((el) => {
      const rect = el.getBoundingClientRect?.();
      if (!rect || !viewportWidth) return false;
      const ratio = rect.width / viewportWidth;
      if (ratio >= 0.5) return true;
      if (ratio >= 0.35 && isHeaderTag(el)) return true;
      if (rightAnchorSet.has(el)) return true;
      return false;
    });
    if (wideList.length) headerList = wideList;
    if (!headerList.length) headerList = Array.from(originalHeaderSet);
    headerList.sort((a, b) => {
      const aw = a.getBoundingClientRect?.()?.width || 0;
      const bw = b.getBoundingClientRect?.()?.width || 0;
      return bw - aw;
    });
    const filteredHeaderSet = new Set(headerList);
    for (const el of rightAnchors) filteredHeaderSet.add(el);

    for (const prev of geminiHeaderEls) {
      if (!filteredHeaderSet.has(prev)) {
        prev.classList.remove('ci-gemini-shift-header');
        delete prev.dataset.ciGeminiDetached;
        delete prev.dataset.ciGeminiRightAnchor;
        restoreGeminiHeaderStyle(prev);
      }
    }
    for (const el of filteredHeaderSet) {
      if (!el?.classList) continue;
      el.classList.add('ci-gemini-shift-header');
      if (rightAnchorSet.has(el)) {
        el.dataset.ciGeminiRightAnchor = '1';
      } else {
        delete el.dataset.ciGeminiRightAnchor;
      }
      const headerRoot = el.getRootNode?.();
      const headerHost = headerRoot?.host || null;
      const insideRoot = !!(
        rootCandidate &&
        (rootCandidate.contains(el) || (headerHost && rootCandidate.contains(headerHost)))
      );
      if (!insideRoot) {
        el.dataset.ciGeminiDetached = '1';
      } else {
        delete el.dataset.ciGeminiDetached;
      }
    }
    geminiHeaderEls = Array.from(filteredHeaderSet);
    geminiHeaderEl = header || geminiHeaderEls[0] || null;
    updateGeminiHeaderShift();
  }

  function getActiveNotionConfig(settings) {
    const profiles = Array.isArray(settings.notionProfiles) ? settings.notionProfiles : [];
    const activeId = settings.notionActiveProfileId || '';
    const hasConfig = (profile) =>
      !!(String(profile?.token || '').trim() && String(profile?.databaseId || '').trim());
    let active = profiles.find(p => p.id === activeId) || profiles[0] || null;
    if (active && !hasConfig(active)) {
      active = profiles.find(hasConfig) || active;
    }
    if (!active) {
      return {
        token: (settings.notionToken || '').trim(),
        databaseId: (settings.notionDatabaseId || '').trim()
      };
    }
    return {
      token: (active.token || settings.notionToken || '').trim(),
      databaseId: (active.databaseId || settings.notionDatabaseId || '').trim()
    };
  }

  function applySettings(settings) {
    try {
      const edgeWidth = Number(settings.edgeWidthMult);
      const edgePad = Number(settings.edgeVerticalPad);
      const widthMult = Number.isFinite(edgeWidth) ? Math.min(Math.max(edgeWidth, 1), 6) : DEFAULT_SETTINGS.edgeWidthMult;
      const pad = Number.isFinite(edgePad) ? Math.min(Math.max(edgePad, 0), 40) : DEFAULT_SETTINGS.edgeVerticalPad;
      const top = `${pad}vh`;
      const height = `${Math.max(0, 100 - pad * 2)}vh`;
      const root = document.documentElement;
      root.style.setProperty('--ci-edge-width-mult', String(widthMult));
      root.style.setProperty('--ci-edge-top', top);
      root.style.setProperty('--ci-edge-height', height);
      syncDockModeForPin();
      const wasEnabled = isEnabled;
      isEnabled = settings.enabled !== false;
      root.dataset.ciDisabled = isEnabled ? '' : '1';
      root.dataset.ciAnimateExpand = '1';
      animateCards = true;
      root.dataset.ciAnimateCards = '1';
      showStatusEnabled = settings.showStatus === true;
      const notionConfig = getActiveNotionConfig(settings);
      Notion.setConfig(notionConfig);
      if (!showStatusEnabled) {
        clearStatus();
      }
      if (!isEnabled) {
        cancelClose();
        if (dock) dock.classList.remove('ci-open');
        try { delete root.dataset.ciDockOpen; } catch {}
        setSearchExpanded(false);
        hideToast();
        updateRightRailShift();
        stopIndexRetryFlow();
        clearStatus();
      } else if (!wasEnabled && pinned && dock) {
        openDock('re_enabled');
      }
      updateDockText();
      syncDockPollers();
    } catch {}
  }
  // ===== Conversation parsing =====
  function getConversationRoot() {
    // Claude can mount a separate main for the sidebar before the transcript.
    if (SITE === 'claude') {
      const message = document.querySelector('main [data-testid="user-message"], main .font-claude-response, main [data-is-streaming]');
      return message?.closest('main') || document.body;
    }
    return document.querySelector('main') || document.querySelector('[role="main"]') || document.body;
  }
  function getMessageNodes() {
    const root = getConversationRoot();
    if (!root) return [];
    if (SITE === 'chatgpt') {
      // The role heading and message body are siblings in the current ChatGPT UI.
      const headings = root.querySelectorAll(CHATGPT_ROLE_HEADING);
      if (headings.length) return Array.from(headings, heading => heading.parentElement);
      const rawNodes = Array.from(root.querySelectorAll(CHATGPT_ROLE_SELECTOR));
      return rawNodes.filter(n => !n.parentElement?.closest?.(CHATGPT_ROLE_SELECTOR));
    }
    if (SITE === 'gemini') {
      const containers = Array.from(root.querySelectorAll(GEMINI_CONVERSATION_SELECTOR));
      if (containers.length) {
        const nodes = [];
        containers.forEach((c) => {
          const user =
            c.querySelector('user-query') ||
            c.querySelector('user-query-content') ||
            c.querySelector('.user-query-bubble-with-background') ||
            c.querySelector('.query-text');
          if (user) nodes.push(user);
          const assistant =
            c.querySelector('model-response') ||
            c.querySelector('response-container') ||
            c.querySelector('.response-container');
          if (assistant) nodes.push(assistant);
        });
        const filtered = filterMessageNodes(nodes);
        if (filtered.length > 0) return filtered;
      }
      const nodes = Array.from(root.querySelectorAll(GEMINI_MESSAGE_SELECTOR));
      const filtered = filterMessageNodes(nodes);
      if (filtered.length > 0) return filtered;
      return filterMessageNodes(Array.from(root.querySelectorAll('article, [role="article"], [role="listitem"]')));
    }
    if (SITE === 'claude') {
      const wrappedAll = Array.from(root.querySelectorAll('[data-test-render-count]'));
      const wrapped = wrappedAll.filter((n) => !n.parentElement?.closest?.('[data-test-render-count]'));
      const seed = wrapped.length ? wrapped : Array.from(root.querySelectorAll(CLAUDE_MESSAGE_SELECTOR));
      const nodes = seed.map((n) =>
        n.closest?.('[data-test-render-count]') ||
        n.closest?.('article, [role="article"], [role="listitem"]') ||
        n
      );
      const filtered = filterClaudeMessageNodes(nodes);
      if (filtered.length > 0) return filtered;
      return filterClaudeMessageNodes(Array.from(root.querySelectorAll('article, [role="article"], [role="listitem"]')));
    }
    const nodes = Array.from(root.querySelectorAll(CHATGPT_ROLE_SELECTOR));
    if (nodes.length > 0) return nodes;
    return filterMessageNodes(Array.from(root.querySelectorAll('article, [role="article"]')));
  }
  function extractRole(node) {
    if (!node) return 'unknown';
    const forced = node?.dataset?.ciRoleOverride;
    if (forced === 'user' || forced === 'assistant') return forced;
    const r = node.getAttribute?.('data-message-author-role') || node.getAttribute?.('data-message-role');
    if (r === 'user' || r === 'assistant') return r;
    if (SITE === 'chatgpt') {
      const role = node.querySelector?.(':scope > [data-conversation-role]')?.dataset.conversationRole;
      if (role === 'user' || role === 'assistant') return role;
    }
    const nested = node.querySelector?.(CHATGPT_ROLE_SELECTOR);
    if (nested) {
      const nr = nested.getAttribute('data-message-author-role') || nested.getAttribute('data-message-role');
      if (nr === 'user' || nr === 'assistant') return nr;
    }
    if (SITE === 'gemini') {
      const gr = inferGeminiRole(node);
      if (gr === 'user' || gr === 'assistant') return gr;
    }
    if (SITE === 'claude') {
      const cr = inferClaudeRole(node);
      if (cr === 'user' || cr === 'assistant') return cr;
    }
    return 'unknown';
  }
  function findRoleInTree(node) {
    if (!(node instanceof HTMLElement)) return 'unknown';
    const direct = extractRole(node);
    if (direct !== 'unknown') return direct;
    if (SITE === 'chatgpt') {
      const heading = node.matches(CHATGPT_ROLE_HEADING) ? node : node.querySelector(CHATGPT_ROLE_HEADING);
      if (heading) return heading.dataset.conversationRole;
    }
    const chatNode = node.querySelector?.(CHATGPT_ROLE_SELECTOR);
    if (chatNode) {
      const chatRole = extractRole(chatNode);
      if (chatRole !== 'unknown') return chatRole;
    }
    if (SITE === 'gemini') {
      const hintRole = inferGeminiRole(node);
      if (hintRole) return hintRole;
    }
    if (SITE === 'claude') {
      const hintRole = inferClaudeRole(node);
      if (hintRole) return hintRole;
    }
    return 'unknown';
  }
  function getMessageBody(node, role) {
    if (!node) return null;
    const r = role || extractRole(node);
    if (r === 'assistant') {
      if (SITE === 'gemini') {
        return (
          node.querySelector('.model-response-text .markdown-main-panel') ||
          node.querySelector('structured-content-container .markdown-main-panel') ||
          node.querySelector('message-content .markdown-main-panel') ||
          node.querySelector('.markdown-main-panel') ||
          node.querySelector('.model-response-text') ||
          node.querySelector('message-content') ||
          node.querySelector('structured-content-container') ||
          node.querySelector('[data-testid*="response" i]') ||
          node.querySelector('[data-test-id*="response" i]') ||
          node.querySelector('[data-testid*="message-content" i]') ||
          node.querySelector('[data-test-id*="message-content" i]') ||
          node.querySelector('[data-testid*="model" i]') ||
          node.querySelector('[data-test-id*="model" i]') ||
          node.querySelector('.markdown') ||
          node.querySelector('.prose') ||
          node
        );
      }
      if (SITE === 'claude') {
        return (
          getClaudeAssistantContent(node) ||
          node.querySelector('[data-testid*="assistant" i]') ||
          node.querySelector('[data-test-id*="assistant" i]') ||
          node.querySelector('[data-testid*="message-content" i]') ||
          node.querySelector('[data-test-id*="message-content" i]') ||
          node.querySelector('[data-testid*="response" i]') ||
          node.querySelector('[data-test-id*="response" i]') ||
          node.querySelector('.markdown') ||
          node.querySelector('.prose') ||
          node
        );
      }
      return (
        node.querySelector?.('[data-assistant-markdown-root]') ||
        node.querySelector?.('[data-assistant-markdown]') ||
        node.querySelector?.('section[aria-label="DIL content"]') ||
        node.querySelector?.('.markdown') ||
        node.querySelector?.('.prose') ||
        node.querySelector?.('.ci-body') ||
        node
      );
    }
    if (r === 'user') {
      if (SITE === 'gemini') {
        return (
          node.querySelector('.query-text') ||
          node.querySelector('.user-query-bubble-with-background') ||
          node.querySelector('user-query-content .query-text') ||
          node.querySelector('user-query') ||
          node.querySelector('[data-testid*="user" i]') ||
          node.querySelector('[data-test-id*="user" i]') ||
          node.querySelector('[data-testid*="prompt" i]') ||
          node.querySelector('[data-test-id*="prompt" i]') ||
          node.querySelector('.whitespace-pre-wrap') ||
          node
        );
      }
      if (SITE === 'claude') {
        return (
          node.querySelector('[data-testid="user-message"]') ||
          node.querySelector('[data-testid*="user" i]') ||
          node.querySelector('[data-test-id*="user" i]') ||
          node.querySelector('[data-testid*="prompt" i]') ||
          node.querySelector('[data-test-id*="prompt" i]') ||
          node.querySelector('[data-testid*="message-content" i]') ||
          node.querySelector('[data-test-id*="message-content" i]') ||
          node.querySelector('.whitespace-pre-wrap') ||
          node
        );
      }
      return (
        node.querySelector?.('[data-user-message-copy]') ||
        node.querySelector?.('[data-user-message-bubble]') ||
        node.querySelector?.('.user-message-bubble-color') ||
        node.querySelector?.('[data-message-author-role="user"] .user-message-bubble-color') ||
        node.querySelector?.('.whitespace-pre-wrap') ||
        node
      );
    }
    return node;
  }
  function getMessageTextRoot(node, role) {
    return getMessageBody(node, role) || node;
  }
  function getGeminiUserHighlightTarget(node) {
    if (!node) return null;
    return (
      node.querySelector?.('.user-query-bubble-with-background') ||
      node.closest?.('.user-query-bubble-with-background') ||
      node.querySelector?.('.query-text') ||
      node
    );
  }
  function getClaudeUserHighlightTarget(node) {
    if (!node) return null;
    const user = node.querySelector?.('[data-testid="user-message"]') || node;
    let cur = user;
    for (let i = 0; i < 7 && cur; i += 1) {
      if (cur.classList) {
        const hasBg =
          cur.classList.contains('bg-bg-300') ||
          cur.classList.contains('bg-bg-200') ||
          cur.classList.contains('bg-bg-100');
        const hasRounded =
          cur.classList.contains('rounded-xl') ||
          cur.classList.contains('rounded-2xl') ||
          cur.classList.contains('rounded-lg');
        if (hasBg && hasRounded) return cur;
      }
      cur = cur.parentElement;
    }
    return user.closest?.('[data-test-render-count]') || user;
  }
  function isClaudeStepsContent(el) {
    let cur = el;
    for (let i = 0; i < 6 && cur; i += 1) {
      if (cur.querySelector?.(':scope > button[class*="collapse-indicator"]')) {
        return true;
      }
      cur = cur.parentElement;
    }
    return false;
  }
  function getClaudeAssistantContent(node) {
    if (!node) return null;
    const candidates = Array.from(node.querySelectorAll('.standard-markdown, .progressive-markdown'));
    const filtered = candidates.filter(el => !isClaudeStepsContent(el));
    const pick = filtered.length ? filtered[filtered.length - 1] : candidates[candidates.length - 1];
    if (pick) return pick;
    return node.querySelector('.font-claude-response') || node.querySelector('.standard-markdown') || node;
  }
  function ensureMessageIds(nodes) {
    nodes.forEach((node) => {
      if (!node.dataset.ciMsgId) node.dataset.ciMsgId = `m${nextMsgIdSeq++}`;
    });
  }

  // ===== Theme (light/dark) =====
  function parseRgb(color) {
    const m = String(color || '').match(/rgba?\(([^)]+)\)/i);
    if (!m) return null;
    const parts = m[1].split('/');
    const channels = parts[0].trim().split(/[ ,]+/).filter(Boolean);
    if (channels.length < 3) return null;
    const r = Number(channels[0]);
    const g = Number(channels[1]);
    const b = Number(channels[2]);
    const a = parts[1] ? Number(parts[1].trim()) : (channels[3] != null ? Number(channels[3]) : 1);
    if ([r, g, b, a].some(n => Number.isNaN(n))) return null;
    return { r, g, b, a };
  }
  function themeFromBg(el) {
    if (!el || !window.getComputedStyle) return null;
    const color = getComputedStyle(el).backgroundColor;
    if (!color || color === 'transparent') return null;
    const rgba = parseRgb(color);
    if (!rgba || rgba.a <= 0.05) return null;
    const luma = 0.2126 * rgba.r + 0.7152 * rgba.g + 0.0722 * rgba.b;
    return luma < 128 ? 'dark' : 'light';
  }
  function detectTheme() {
    const root = document.documentElement;
    const body = document.body;

    if (root?.classList?.contains('dark') || body?.classList?.contains('dark')) return 'dark';
    if (root?.classList?.contains('light') || body?.classList?.contains('light')) return 'light';

    const dtRoot = String(root?.getAttribute?.('data-theme') || '').toLowerCase();
    const dtBody = String(body?.getAttribute?.('data-theme') || '').toLowerCase();
    if (dtRoot.includes('dark') || dtBody.includes('dark')) return 'dark';
    if (dtRoot.includes('light') || dtBody.includes('light')) return 'light';

    const candidates = [
      body,
      root,
      document.getElementById('__next'),
      document.getElementById('root'),
      document.getElementById('app'),
      document.querySelector('main')
    ];
    for (const el of candidates) {
      const theme = themeFromBg(el);
      if (theme) return theme;
    }

    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
    return 'light';
  }
  function applyTheme() {
    const theme = detectTheme();
    try { document.documentElement.dataset.ciTheme = theme; } catch {}
    return theme;
  }
  function setupThemeTracking() {
    applyTheme();
    try {
      const obs = new MutationObserver(() => applyTheme());
      obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
      if (document.body) obs.observe(document.body, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    } catch {}
  }

  // ===== Header bottom → CSS vars =====
  function findHeaderEl() {
    if (SITE === 'gemini') {
      const primary = (geminiHeaderEl && geminiHeaderEl.isConnected) ? geminiHeaderEl : null;
      if (primary) return primary;
      const list = geminiHeaderEls.filter((el) => el && el.isConnected);
      if (list.length) return list[0];
      const geminiHeader = document.querySelector('.ci-gemini-shift-header');
      if (geminiHeader) return geminiHeader;
    }
    return document.querySelector('header') || document.querySelector('[role="banner"]');
  }
  function updateHeaderVars() {
    const root = document.documentElement;
    let bottom = 0;
    try {
      const h = findHeaderEl();
      if (h) {
        const r = h.getBoundingClientRect();
        if (r.height > 24 && r.bottom > 0 && r.bottom < 360) bottom = Math.round(r.bottom);
      }
    } catch {}
    try {
      root.style.setProperty('--ci-header-bottom', `${bottom}px`);
      root.style.setProperty('--ci-top-offset', `${bottom + EXTRA_TOP_GAP_PX}px`);
    } catch {}
  }
  function setupHeaderTracking() {
    updateHeaderVars();
    window.addEventListener('resize', () => updateHeaderVars(), { passive: true });
    try {
      const h = findHeaderEl();
      if (h && window.ResizeObserver) {
        const ro = new ResizeObserver(() => updateHeaderVars());
        ro.observe(h);
      }
    } catch {}
  }

  const RIGHT_RAIL_SHIFT_DURATION_MS = DOCK_SHIFT_DURATION_MS;
  const RIGHT_RAIL_SHIFT_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
  const RIGHT_RAIL_SHIFT_TRANSITION = `transform ${RIGHT_RAIL_SHIFT_DURATION_MS}ms ${RIGHT_RAIL_SHIFT_EASE}, translate ${RIGHT_RAIL_SHIFT_DURATION_MS}ms ${RIGHT_RAIL_SHIFT_EASE}, right ${RIGHT_RAIL_SHIFT_DURATION_MS}ms ${RIGHT_RAIL_SHIFT_EASE}`;

  function isDockEl(el) {
    return !!el?.closest?.('#ci-dock, #ci-dock-edge-trigger');
  }

  function ensureRightRailMotion(el) {
    if (!el || el.dataset.ciRightRailMotion === '1') return;
    const prevTransition = el.style.transition || '';
    const prevWillChange = el.style.willChange || '';
    el.dataset.ciRightRailPrevTransition = prevTransition;
    el.dataset.ciRightRailPrevWillChange = prevWillChange;
    el.style.transition = prevTransition ? `${prevTransition}, ${RIGHT_RAIL_SHIFT_TRANSITION}` : RIGHT_RAIL_SHIFT_TRANSITION;
    const nextWillChange = prevWillChange
      ? `${prevWillChange}, transform, translate, right`
      : 'transform, translate, right';
    el.style.willChange = nextWillChange;
    el.dataset.ciRightRailMotion = '1';
  }

  function restoreRightRailMotion(el) {
    if (!el || el.dataset.ciRightRailMotion !== '1') return;
    try {
      el.style.transition = el.dataset.ciRightRailPrevTransition || '';
      el.style.willChange = el.dataset.ciRightRailPrevWillChange || '';
    } catch {}
    delete el.dataset.ciRightRailPrevTransition;
    delete el.dataset.ciRightRailPrevWillChange;
    delete el.dataset.ciRightRailMotion;
  }

  function getRightRailWidth(el, allowShifted = false, allowShortHeight = false) {
    if (!el || isDockEl(el)) return 0;
    const rect = el.getBoundingClientRect?.();
    if (!rect) return 0;
    if (!Number.isFinite(rect.width) || !Number.isFinite(rect.height)) return 0;
    if (rect.width < 24 || rect.width > 520) return 0;
    if (!allowShortHeight && rect.height < window.innerHeight * 0.3) return 0;
    if (!allowShifted) {
      const nearRight = window.innerWidth - Math.min(420, Math.floor(window.innerWidth * 0.6));
      if (rect.left < Math.max(0, nearRight)) return 0;
    }
    return Math.round(rect.width);
  }

  function findRightRailByLabel() {
    const selectors = [
      '[aria-label*="Activity" i]',
      '[aria-label*="アクティビティ"]',
      '[aria-label*="活動"]',
      '[aria-label*="활동"]',
      '[data-testid*="activity" i]'
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (!el) continue;
      let host = el.closest('nav, aside, [role="navigation"], [role="complementary"]') || el;
      for (let i = 0; i < 6 && host; i += 1) {
        const w = getRightRailWidth(host);
        if (w) return host;
        host = host.parentElement;
      }
    }
    return 0;
  }

  function findRightRailByGeometry() {
    const candidates = Array.from(
      document.querySelectorAll('nav, aside, [role="navigation"], [role="complementary"]')
    );
    for (const el of candidates) {
      const w = getRightRailWidth(el);
      if (w) return el;
    }
    const bodyKids = Array.from(document.body?.children || []);
    for (const el of bodyKids) {
      const w = getRightRailWidth(el);
      if (w) return el;
    }
    return 0;
  }

  function findRightRailByActivityFlyout() {
    const flyout = document.querySelector('[data-testid="screen-threadFlyOut"]');
    if (!flyout) return 0;
    const seed =
      flyout.closest('.bg-token-sidebar-surface-primary') ||
      flyout.closest('div[style*="width"]') ||
      flyout.parentElement;
    let host = seed;
    for (let i = 0; i < 8 && host; i += 1) {
      const w = getRightRailWidth(host, true, true);
      if (w) {
        host.dataset.ciRightRailAllowShort = '1';
        return host;
      }
      host = host.parentElement;
    }
    if (seed && seed !== flyout) {
      seed.dataset.ciRightRailAllowShort = '1';
      return seed;
    }
    flyout.dataset.ciRightRailAllowShort = '1';
    return flyout;
  }

  function findRightRailByPoint() {
    try {
      const x = Math.max(0, window.innerWidth - 2);
      const y = Math.max(0, Math.round(window.innerHeight * 0.5));
      const stack = document.elementsFromPoint(x, y);
      for (const el of stack) {
        if (isDockEl(el)) continue;
        let cur = el;
        for (let i = 0; i < 6 && cur; i += 1) {
          const w = getRightRailWidth(cur);
          if (w) return cur;
          cur = cur.parentElement;
        }
      }
    } catch {}
    return 0;
  }

  function getDockWidthPx() {
    try {
      const raw = getComputedStyle(document.documentElement).getPropertyValue(DOCK_WIDTH_VAR).trim();
      const n = parseFloat(raw.replace('px', ''));
      return Number.isFinite(n) ? n : 360;
    } catch {
      return 360;
    }
  }

  function getRightOffsetPx() {
    try {
      const raw = getComputedStyle(document.documentElement).getPropertyValue('--ci-right-offset').trim();
      const n = parseFloat(raw.replace('px', ''));
      return Number.isFinite(n) ? n : 0;
    } catch {
      return 0;
    }
  }

  function getDockShiftPx() {
    return getDockWidthPx() + getRightOffsetPx();
  }

  function stashStyleProp(el, prop, key) {
    const val = el.style.getPropertyValue(prop) || '';
    const prio = el.style.getPropertyPriority(prop) || '';
    el.dataset[key] = val;
    el.dataset[`${key}Priority`] = prio;
  }

  function restoreStyleProp(el, prop, key) {
    const hasKey = Object.prototype.hasOwnProperty.call(el.dataset, key);
    if (!hasKey) return;
    const val = el.dataset[key] || '';
    const prio = el.dataset[`${key}Priority`] || '';
    if (val) el.style.setProperty(prop, val, prio);
    else el.style.removeProperty(prop);
    delete el.dataset[key];
    delete el.dataset[`${key}Priority`];
  }

  function setStyleProp(el, prop, value, important = false) {
    if (important) el.style.setProperty(prop, value, 'important');
    else el.style.setProperty(prop, value);
  }

  function applyStashedProp(el, prop, key) {
    if (!el) return;
    if (!Object.prototype.hasOwnProperty.call(el.dataset, key)) return;
    const val = el.dataset[key] || '';
    const prio = el.dataset[`${key}Priority`] || '';
    if (val) el.style.setProperty(prop, val, prio);
    else el.style.removeProperty(prop);
  }

  function stashGeminiHeaderStyle(el) {
    if (!el || el.dataset.ciGeminiHeaderStashed === '1') return;
    el.dataset.ciGeminiHeaderStashed = '1';
    stashStyleProp(el, 'margin-right', 'ciGeminiHeaderPrevMarginRight');
    stashStyleProp(el, 'padding-right', 'ciGeminiHeaderPrevPaddingRight');
    stashStyleProp(el, 'right', 'ciGeminiHeaderPrevRight');
    stashStyleProp(el, 'width', 'ciGeminiHeaderPrevWidth');
    stashStyleProp(el, 'max-width', 'ciGeminiHeaderPrevMaxWidth');
    stashStyleProp(el, 'box-sizing', 'ciGeminiHeaderPrevBoxSizing');
    stashStyleProp(el, 'transform', 'ciGeminiHeaderPrevTransform');
    stashStyleProp(el, 'translate', 'ciGeminiHeaderPrevTranslate');
    stashStyleProp(el, 'transition', 'ciGeminiHeaderPrevTransition');
    stashStyleProp(el, 'will-change', 'ciGeminiHeaderPrevWillChange');
    stashStyleProp(el, '--ci-gemini-shift-left', 'ciGeminiHeaderPrevShiftLeft');
  }

  function restoreGeminiHeaderStyle(el) {
    if (!el || el.dataset.ciGeminiHeaderStashed !== '1') return;
    restoreStyleProp(el, 'margin-right', 'ciGeminiHeaderPrevMarginRight');
    restoreStyleProp(el, 'padding-right', 'ciGeminiHeaderPrevPaddingRight');
    restoreStyleProp(el, 'right', 'ciGeminiHeaderPrevRight');
    restoreStyleProp(el, 'width', 'ciGeminiHeaderPrevWidth');
    restoreStyleProp(el, 'max-width', 'ciGeminiHeaderPrevMaxWidth');
    restoreStyleProp(el, 'box-sizing', 'ciGeminiHeaderPrevBoxSizing');
    restoreStyleProp(el, 'transform', 'ciGeminiHeaderPrevTransform');
    restoreStyleProp(el, 'translate', 'ciGeminiHeaderPrevTranslate');
    restoreStyleProp(el, 'transition', 'ciGeminiHeaderPrevTransition');
    restoreStyleProp(el, 'will-change', 'ciGeminiHeaderPrevWillChange');
    restoreStyleProp(el, '--ci-gemini-shift-left', 'ciGeminiHeaderPrevShiftLeft');
    delete el.dataset.ciGeminiHeaderStashed;
    delete el.dataset.ciGeminiHeaderShiftMode;
    delete el.dataset.ciGeminiHeaderShiftX;
    delete el.dataset.ciGeminiHeaderBaseWidth;
  }

  function applyGeminiHeaderShift(el, shiftPx) {
    if (!el) return;
    const px = Number.isFinite(shiftPx) ? Math.max(0, shiftPx) : 0;
    if (px <= 0) {
      restoreGeminiHeaderStyle(el);
      return;
    }
    stashGeminiHeaderStyle(el);
    const rect = el.getBoundingClientRect?.();
    const vw = window.innerWidth || 0;
    const ratio = (rect && vw) ? (rect.width / vw) : 0;
    const isSegment = rect && vw
      ? (rect.left > 1 || rect.right < vw - 1)
      : (ratio > 0 && ratio < 0.75);
    const duration = Number.isFinite(DOCK_SHIFT_DURATION_MS) ? DOCK_SHIFT_DURATION_MS : 400;
    const ease = RIGHT_RAIL_SHIFT_EASE || 'cubic-bezier(0.22, 1, 0.36, 1)';
    setStyleProp(
      el,
      'transition',
      `margin-right ${duration}ms ${ease}, ` +
      `padding-right ${duration}ms ${ease}, ` +
      `right ${duration}ms ${ease}, ` +
      `width ${duration}ms ${ease}, ` +
      `max-width ${duration}ms ${ease}, ` +
      `transform ${duration}ms ${ease}, ` +
      `translate ${duration}ms ${ease}`
    );
    setStyleProp(el, 'will-change', 'margin-right, padding-right, right, width, max-width, transform, translate');
    if (rect) {
      setStyleProp(el, '--ci-gemini-shift-left', `${Math.max(0, Math.round(rect.left))}px`, true);
    }

    if (el.dataset.ciGeminiRightAnchor === '1') {
      const style = rect ? window.getComputedStyle?.(el) : null;
      const pos = style?.position;
      const canRightInset = pos === 'fixed' || pos === 'sticky' || pos === 'absolute';
      applyStashedProp(el, 'width', 'ciGeminiHeaderPrevWidth');
      applyStashedProp(el, 'max-width', 'ciGeminiHeaderPrevMaxWidth');
      applyStashedProp(el, 'box-sizing', 'ciGeminiHeaderPrevBoxSizing');
      applyStashedProp(el, 'translate', 'ciGeminiHeaderPrevTranslate');
      applyStashedProp(el, 'transform', 'ciGeminiHeaderPrevTransform');
      if (canRightInset) {
        setStyleProp(el, 'right', `${px}px`, true);
        el.dataset.ciGeminiHeaderShiftMode = 'right';
      } else if ('translate' in el.style) {
        setStyleProp(el, 'translate', `-${px}px 0`, true);
        el.dataset.ciGeminiHeaderShiftMode = 'translate';
      } else {
        setStyleProp(el, 'transform', `translateX(-${px}px)`, true);
        el.dataset.ciGeminiHeaderShiftMode = 'transform';
      }
      delete el.dataset.ciGeminiHeaderShiftX;
      return;
    }

    if (isSegment) {
      applyStashedProp(el, 'width', 'ciGeminiHeaderPrevWidth');
      applyStashedProp(el, 'max-width', 'ciGeminiHeaderPrevMaxWidth');
      applyStashedProp(el, 'box-sizing', 'ciGeminiHeaderPrevBoxSizing');
      applyStashedProp(el, 'translate', 'ciGeminiHeaderPrevTranslate');
      applyStashedProp(el, 'transform', 'ciGeminiHeaderPrevTransform');
      delete el.dataset.ciGeminiHeaderShiftMode;
      delete el.dataset.ciGeminiHeaderShiftX;
      delete el.dataset.ciGeminiHeaderBaseWidth;
      return;
    }

    if (el.dataset.ciGeminiHeaderShiftMode === 'translate') {
      applyStashedProp(el, 'translate', 'ciGeminiHeaderPrevTranslate');
    } else if (el.dataset.ciGeminiHeaderShiftMode === 'transform') {
      applyStashedProp(el, 'transform', 'ciGeminiHeaderPrevTransform');
    }
    delete el.dataset.ciGeminiHeaderShiftMode;
    delete el.dataset.ciGeminiHeaderShiftX;
    setStyleProp(el, 'box-sizing', 'border-box', true);
    applyStashedProp(el, 'margin-right', 'ciGeminiHeaderPrevMarginRight');
    applyStashedProp(el, 'padding-right', 'ciGeminiHeaderPrevPaddingRight');
    applyStashedProp(el, 'right', 'ciGeminiHeaderPrevRight');
    applyStashedProp(el, 'width', 'ciGeminiHeaderPrevWidth');
    applyStashedProp(el, 'max-width', 'ciGeminiHeaderPrevMaxWidth');
    delete el.dataset.ciGeminiHeaderBaseWidth;
  }

  function isVisibleTopBarEl(el) {
    if (!el || !(el instanceof HTMLElement)) return false;
    const rect = el.getBoundingClientRect?.();
    if (!rect || rect.width < 120 || rect.height < 24) return false;
    if (rect.bottom <= 0 || rect.top > 120) return false;
    const style = window.getComputedStyle?.(el);
    if (style?.display === 'none' || style?.visibility === 'hidden') return false;
    if (style?.opacity === '0') return false;
    return true;
  }

  function updateGeminiHeaderShift() {
    if (SITE !== 'gemini') return;
    if (geminiHeaderUpdateBusy) return;
    if (!geminiHeaderEls.length && geminiHeaderEl) {
      geminiHeaderEls = [geminiHeaderEl];
    }
    if (!geminiHeaderEls.length) {
      geminiHeaderUpdateBusy = true;
      setupGeminiShiftTargets();
      geminiHeaderUpdateBusy = false;
      if (geminiHeaderEl) updateGeminiHeaderShift();
      return;
    }
    const dockEl = document.getElementById('ci-dock');
    const pinned = dockEl?.classList?.contains('ci-pinned');
    const isShrink = document.documentElement.dataset.ciDockMode === 'shrink' || pinned;
    const shiftPx = (isDockOpen() && isShrink) ? getDockShiftPx() : 0;
    const alive = [];
    let sawVisible = false;
    for (const el of geminiHeaderEls) {
      if (!el) continue;
      if (!el.isConnected) {
        restoreGeminiHeaderStyle(el);
        continue;
      }
      if (isVisibleTopBarEl(el)) sawVisible = true;
      applyGeminiHeaderShift(el, shiftPx);
      alive.push(el);
    }
    geminiHeaderEls = alive;
    if (!geminiHeaderEls.length) geminiHeaderEl = null;
    if (shiftPx > 0 && !sawVisible) scheduleGeminiShiftScan();
  }

  function clearRightRailShift(el) {
    if (!el) return;
    try {
      if (el.dataset.ciRightRailShiftMode === 'right') {
        el.style.right = '';
      } else if (el.dataset.ciRightRailShiftMode === 'translate') {
        el.style.translate = '';
      } else {
        el.style.translate = '';
        el.style.transform = '';
      }
      delete el.dataset.ciRightRailShifted;
      delete el.dataset.ciRightRailShiftMode;
      restoreRightRailMotion(el);
    } catch {}
  }

  function applyRightRailShift(el, shiftPx) {
    if (!el) return;
    const px = Number.isFinite(shiftPx) ? Math.max(0, shiftPx) : 0;
    try {
      ensureRightRailMotion(el);
      const style = getComputedStyle(el);
      const pos = style?.position;
      const canRight = style?.right && style.right !== 'auto';
      if ('translate' in el.style) {
        el.style.translate = `-${px}px 0`;
        el.dataset.ciRightRailShiftMode = 'translate';
      } else if ('transform' in el.style) {
        el.style.transform = `translateX(-${px}px)`;
        el.dataset.ciRightRailShiftMode = 'transform';
      } else if (canRight && (pos === 'fixed' || pos === 'sticky' || pos === 'absolute')) {
        el.style.right = `${px}px`;
        el.dataset.ciRightRailShiftMode = 'right';
      } else {
        el.style.transform = `translateX(-${px}px)`;
        el.dataset.ciRightRailShiftMode = 'transform';
      }
      el.dataset.ciRightRailShifted = px > 0 ? '1' : '0';
    } catch {}
  }

  function updateRightRailShift() {
    if (rightRailEl && document.body?.contains(rightRailEl)) {
      const allowShort = rightRailEl.dataset?.ciRightRailAllowShort === '1';
      const w = getRightRailWidth(rightRailEl, true, allowShort);
      if (w) {
        const shiftPx = isDockOpen() ? getDockWidthPx() : 0;
        applyRightRailShift(rightRailEl, shiftPx);
        updateGeminiHeaderShift();
        return;
      }
      clearRightRailShift(rightRailEl);
      rightRailEl = null;
    }
    const found =
      findRightRailByActivityFlyout() ||
      findRightRailByLabel() ||
      findRightRailByPoint() ||
      findRightRailByGeometry() ||
      null;
    if (found !== rightRailEl) {
      clearRightRailShift(rightRailEl);
      rightRailEl = found;
    }
    if (!rightRailEl) {
      updateGeminiHeaderShift();
      return;
    }
    const shiftPx = isDockOpen() ? getDockWidthPx() : 0;
    applyRightRailShift(rightRailEl, shiftPx);
    updateGeminiHeaderShift();
  }

  // While no right rail exists, rescan only every 3rd tick: the full scan reads
  // layout of many elements. Resize and dock open/close still update at once.
  function pollRightRail() {
    if (!rightRailEl) {
      rightRailMissTicks += 1;
      if (rightRailMissTicks % 3 !== 0) return;
    } else {
      rightRailMissTicks = 0;
    }
    updateRightRailShift();
  }

  function scheduleRightRailUpdate() {
    if (rightRailTimer) clearTimeout(rightRailTimer);
    rightRailTimer = setTimeout(updateRightRailShift, 120);
  }
  function getTopOffsetPx() {
    try {
      const v = getComputedStyle(document.documentElement).getPropertyValue('--ci-top-offset').trim();
      const n = parseFloat(v.replace('px', ''));
      return Number.isFinite(n) ? n : 8;
    } catch {
      return 8;
    }
  }

  // ===== Persistence =====
  function loadDockState() {
    try {
      const raw = localStorage.getItem(DOCK_STATE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }
  function saveDockState(obj) {
    try { localStorage.setItem(DOCK_STATE_KEY, JSON.stringify(obj)); } catch {}
  }

  // ===== Highlight =====
  const flashTimers = new WeakMap();

  function clearFlashNow() {
    try {
      for (const old of activeFlashEls) {
        const timer = flashTimers.get(old);
        if (timer) clearTimeout(timer);
        old.classList.remove('ci-flash');
        flashTimers.delete(old);
      }
      activeFlashEls.clear();
    } catch {}
  }

  function cancelPendingHeadingHighlight() {
    if (pendingHeadingHighlight) clearTimeout(pendingHeadingHighlight);
    pendingHeadingHighlight = null;
    headingHighlightToken += 1;
  }

  function flashElement(el, ms = 1400) {
    try {
      if (!el?.classList) return;
      clearFlashNow();
      try {
        for (const old of flashScopeEls) old.classList.remove('ci-flash-scope');
      } catch {}
      flashScopeEls = [];
      el.classList.add('ci-flash');
      activeFlashEls.add(el);
      const t = setTimeout(() => {
        try { el.classList.remove('ci-flash'); } catch {}
        activeFlashEls.delete(el);
      }, ms);
      flashTimers.set(el, t);
    } catch {}
  }

  function flashElements(els, ms = 1400) {
    try {
      if (!Array.isArray(els) || els.length === 0) return;
      clearFlashNow();
      for (const old of flashScopeEls) old.classList.remove('ci-flash-scope');
      flashScopeEls = els.filter(Boolean);
      for (const el of flashScopeEls) el.classList.add('ci-flash-scope');
      setTimeout(() => {
        for (const el of flashScopeEls) el.classList.remove('ci-flash-scope');
        flashScopeEls = [];
      }, ms);
    } catch {}
  }

  // ===== Scroll (nested containers) =====
  function isScrollable(el) {
    try {
      const style = getComputedStyle(el);
      const oy = style.overflowY;
      if (!(oy === 'auto' || oy === 'scroll' || oy === 'overlay')) return false;
      return el.scrollHeight > el.clientHeight + 2;
    } catch {
      return false;
    }
  }
  function getScrollContainer(el) {
    let p = el?.parentElement || null;
    while (p) {
      if (isScrollable(p)) return p;
      p = p.parentElement;
    }
    return document.scrollingElement || document.documentElement;
  }
  function scrollElementToTopOnce(target) {
    const isRange = typeof Range !== 'undefined' && target instanceof Range;
    const anchorEl = isRange
      ? (target.startContainer?.nodeType === 1 ? target.startContainer : target.startContainer?.parentElement)
      : target;
    if (!anchorEl) return;
    const scroller = getScrollContainer(anchorEl);
    const offsetPx = getTopOffsetPx();
    const isDoc =
      scroller === document.scrollingElement ||
      scroller === document.documentElement ||
      scroller === document.body;

    let elRect = target.getBoundingClientRect();
    if (isRange && elRect.width === 0 && elRect.height === 0) {
      elRect = anchorEl.getBoundingClientRect();
    }

    if (isDoc) {
      const y = elRect.top + window.scrollY - offsetPx;
      window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
      return;
    }

    const scRect = scroller.getBoundingClientRect();
    const delta = elRect.top - scRect.top;
    const targetTop = scroller.scrollTop + delta - offsetPx;
    try {
      scroller.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    } catch {
      scroller.scrollTop = Math.max(0, targetTop);
    }
  }
  function cancelSettleScroll() {
    for (const id of settleScrollTimers) clearTimeout(id);
    settleScrollTimers = [];
  }
  function settleScrollTo(el) {
    cancelSettleScroll();
    updateHeaderVars();
    for (const delay of SETTLE_PASSES) {
      const id = setTimeout(() => {
        try {
          updateHeaderVars();
          scrollElementToTopOnce(el);
        } catch {}
      }, delay);
      settleScrollTimers.push(id);
    }
  }

  // ===== Decoration =====
  async function decorateOnce() {
    if (decorating) return;
    decorating = true;
    try {
      const nodes = getMessageNodes();
      ensureMessageIds(nodes);
    } finally {
      decorating = false;
    }
  }

  function scheduleDecorate() {
    if (decorateTimer) clearTimeout(decorateTimer);
    decorateTimer = setTimeout(() => { void decorateOnce(); }, DECORATE_DEBOUNCE_MS);
  }

  // ===== Heading anchors =====
  function decorateHeadingAnchorsForAssistant(node) {
    const msgId = node.dataset.ciMsgId;
    const body = getMessageBody(node, 'assistant') || node;
    const hs = Array.from(body.querySelectorAll('h1, h2, h3'));
    const items = [];
    hs.forEach((h, i) => {
      const text = normalizeText(h.textContent || '');
      if (!text) return;
      const hid = `${msgId}::h${i + 1}`;
      h.dataset.ciHeadingId = hid;
      items.push({ hid, text });
    });
    return items;
  }

  function scrollToMessage(id) {
    const el = document.querySelector(`[data-ci-msg-id="${CSS.escape(id)}"]`);
    if (!el) return false;
    cancelPendingHeadingHighlight();
    settleScrollTo(el);
    const group = groupByMsgId?.get?.(id);
    const gid = group?.dataset?.ciGroupId;
    if (gid) {
      lastFocusedGroupId = gid;
      applyCurrentGroupClass();
    }
    const role = extractRole(el);
    const body = getMessageBody(el, role) || el;
    let target = body;
    if (role === 'assistant') {
      target =
        body.querySelector('p, ul, ol, pre, blockquote, table') ||
        body.querySelector('.markdown') ||
        body.querySelector('.prose') ||
        body;
    } else if (SITE === 'gemini' && role === 'user') {
      target = getGeminiUserHighlightTarget(el) || body;
    } else if (SITE === 'claude' && role === 'user') {
      target = getClaudeUserHighlightTarget(el) || body;
    }
    flashElement(target);
    return true;
  }

  async function scrollToHeading(hid) {
    const h = document.querySelector(`[data-ci-heading-id="${CSS.escape(hid)}"]`);
    if (!h) return false;
    cancelPendingHeadingHighlight();
    settleScrollTo(h);
    const token = headingHighlightToken;
    const runHighlight = () => {
      if (headingHighlightToken !== token) return;
      const blocks = [];
      let n = h.nextElementSibling;
      while (n) {
        if (n.matches?.('h1, h2, h3')) break;
        if (n.matches?.('p, ul, ol, pre, blockquote, table')) blocks.push(n);
        n = n.nextElementSibling;
      }
      flashElement(h);
    };
    // Wait for settleScrollTo to finish to avoid highlight offset.
    pendingHeadingHighlight = setTimeout(runHighlight, Math.max(...SETTLE_PASSES) + 40);
    return true;
  }

  // ===== Index build =====
  const SR_HIDDEN_SELECTOR = '.cdk-visually-hidden, .sr-only, .visually-hidden, [class*="screen-reader"]';

  function extractVisibleText(target, maxRawChars) {
    if (!target) return '';
    if (!target.querySelector?.(SR_HIDDEN_SELECTOR)) {
      const raw = String(target.textContent || '');
      return raw.length > maxRawChars ? raw.slice(0, maxRawChars) : raw;
    }
    const parts = [];
    let len = 0;
    const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const p = n.parentElement;
        if (!p) return NodeFilter.FILTER_REJECT;
        if (p.closest(SR_HIDDEN_SELECTOR)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    let n;
    while ((n = walker.nextNode())) {
      const val = n.nodeValue || '';
      if (!val) continue;
      parts.push(val);
      len += val.length;
      if (len >= maxRawChars) break;
    }
    return parts.join(' ');
  }

  function extractTextFast(node, role, limitChars = 8000) {
    const target = getMessageTextRoot(node, role);
    // Trim the raw text before the whitespace regex so very long answers stay cheap.
    const bounded = extractVisibleText(target, limitChars * 2);
    const t = normalizeText(bounded);
    return t.length > limitChars ? t.slice(0, limitChars) : t;
  }

  function extractTimestampMs(node) {
    try {
      const t = node.querySelector?.('time[datetime]');
      if (t) {
        const dt = t.getAttribute('datetime');
        const ms = Date.parse(dt);
        return Number.isFinite(ms) ? ms : null;
      }
      return null;
    } catch {
      return null;
    }
  }

  function findVariantCountIn(el) {
    if (!el) return 1;
    const preferred = el.querySelectorAll('.tabular-nums');
    const candidates = preferred.length ? preferred : el.querySelectorAll('button, span, div');
    let max = 0;
    for (const c of candidates) {
      // A "2/3" branch counter is a short leaf; reading textContent of large
      // containers here was the most expensive part of building the index.
      if (!preferred.length && c.childElementCount > 1) continue;
      const raw = c.textContent || '';
      if (raw.length > 24) continue;
      const txt = normalizeText(raw);
      const m = txt.match(/^(\d+)\s*\/\s*(\d+)$/);
      if (!m) continue;
      const total = Number(m[2]);
      if (Number.isFinite(total) && total > max) max = total;
    }
    return max || 1;
  }

  function extractVariantCount(node) {
    try {
      const turn =
        node.closest?.('[data-testid^="conversation-turn"]') ||
        node.closest?.('article') ||
        node;
      const direct = findVariantCountIn(turn);
      if (direct > 1) return direct;

      const prev = turn?.previousElementSibling;
      const next = turn?.nextElementSibling;
      return Math.max(findVariantCountIn(prev), findVariantCountIn(next), 1);
    } catch {
      return 1;
    }
  }

  // Always rebuild the tail of the conversation: streamed text can change via
  // characterData updates that the childList observer does not report.
  const INDEX_ALWAYS_FRESH_TAIL = 2;

  function buildIndex(nodes, options = {}) {
    const { reuse = false } = options;
    const filtered = nodes
      .map((node) => ({ node, role: extractRole(node) }))
      .filter(({ role }) => role === 'user' || role === 'assistant');

    const freshFrom = filtered.length - INDEX_ALWAYS_FRESH_TAIL;
    const items = filtered.map(({ node, role }, idx) => {
      const id = node.dataset.ciMsgId || `m${idx + 1}`;
      if (reuse && idx < freshFrom && !dirtyMsgNodes.has(node)) {
        const cached = indexItemCache.get(node);
        if (cached && cached.id === id && cached.role === role) return cached;
      }
      const text = extractTextFast(node, role);
      const ts = extractTimestampMs(node);
      const branchCount = role === 'assistant' ? extractVariantCount(node) : 1;

      let headingItems = [];
      if (role === 'assistant') headingItems = decorateHeadingAnchorsForAssistant(node);

      const item = { id, role, snippet: safeSnippet(text, 70), text, ts, headingItems, branchCount };
      indexItemCache.set(node, item);
      return item;
    });
    dirtyMsgNodes.clear();

    const fallbackTitle = SITE === 'gemini' ? 'gemini' : (SITE === 'claude' ? 'claude' : 'chatgpt');
    return { url: location.href, title: document.title || fallbackTitle, updatedAt: Date.now(), items };
  }

  // ===== In-page search (highlight + navigation) =====
  const SUPPORTS_CSS_HIGHLIGHT =
    typeof CSS !== 'undefined' && !!CSS.highlights && typeof Highlight === 'function';

  function escapeRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function isNodeInsideDock(node) {
    const el = node.nodeType === 1 ? node : node.parentElement;
    return !!el?.closest?.('#ci-dock, #ci-dock-edge-trigger');
  }

  function clearSearchHighlights() {
    if (SUPPORTS_CSS_HIGHLIGHT) {
      try {
        CSS.highlights.delete('ci-search-hit');
        CSS.highlights.delete('ci-search-current');
      } catch {}
    }
    const hits = document.querySelectorAll('.ci-search-hit, .ci-search-current');
    hits.forEach(span => {
      const parent = span.parentNode;
      if (!parent) return;
      parent.replaceChild(document.createTextNode(span.textContent || ''), span);
      parent.normalize();
    });
    if (dockEls?.list) {
      dockEls.list.querySelectorAll('.ci-group-search-current').forEach(el => {
        el.classList.remove('ci-group-search-current');
      });
    }
    searchMatches = [];
    searchIndex = -1;
  }

  function highlightTextNode(textNode, regex) {
    const text = textNode.nodeValue || '';
    regex.lastIndex = 0;

    if (SUPPORTS_CSS_HIGHLIGHT) {
      let match;
      while ((match = regex.exec(text)) !== null) {
        if (!match[0].length) break;
        try {
          const range = document.createRange();
          range.setStart(textNode, match.index);
          range.setEnd(textNode, match.index + match[0].length);
          searchMatches.push(range);
        } catch {}
      }
      return;
    }

    const frag = document.createDocumentFragment();
    let lastIndex = 0;
    let match;

    while ((match = regex.exec(text)) !== null) {
      if (!match[0].length) break;
      const start = match.index;
      const end = start + match[0].length;
      if (start > lastIndex) {
        frag.appendChild(document.createTextNode(text.slice(lastIndex, start)));
      }
      const span = document.createElement('span');
      span.className = 'ci-search-hit';
      span.textContent = text.slice(start, end);
      frag.appendChild(span);
      searchMatches.push(span);
      lastIndex = end;
    }

    if (lastIndex < text.length) {
      frag.appendChild(document.createTextNode(text.slice(lastIndex)));
    }

    if (frag.childNodes.length && lastIndex > 0) {
      textNode.parentNode.replaceChild(frag, textNode);
    }
  }

  function applySearchHighlight(q, shouldScroll = true) {
    const query = normalizeText(q);
    if (!query) {
      clearSearchHighlights();
      updateSearchNav();
      return;
    }

    clearSearchHighlights();
    const regex = new RegExp(escapeRegExp(query), 'gi');
    const nodes = getMessageNodes();

    nodes.forEach(node => {
      const role = extractRole(node);
      const body = getMessageBody(node, role) || node;
      const root = body;
      if (!root || isNodeInsideDock(root)) return;

      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(n) {
          if (!n?.nodeValue || !n.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          if (isNodeInsideDock(n)) return NodeFilter.FILTER_REJECT;
          const p = n.parentElement;
          if (!p) return NodeFilter.FILTER_REJECT;
          if (p.closest('script, style, textarea, input, select, button')) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });

      const textNodes = [];
      let t;
      while ((t = walker.nextNode())) textNodes.push(t);
      textNodes.forEach(tn => highlightTextNode(tn, regex));
    });

    if (SUPPORTS_CSS_HIGHLIGHT && searchMatches.length) {
      try {
        CSS.highlights.set('ci-search-hit', new Highlight(...searchMatches));
      } catch {}
    }

    if (searchMatches.length) {
      setSearchIndex(0, shouldScroll);
    } else {
      updateSearchNav();
    }
  }

  function updateSearchNav() {
    if (!dockEls?.searchCount) return;
    const total = searchMatches.length;
    const current = total ? searchIndex + 1 : 0;
    dockEls.searchCount.textContent = total ? `${current}/${total}` : '0/0';
  }

  async function setSearchIndex(nextIndex, shouldScroll) {
    if (!searchMatches.length) {
      searchIndex = -1;
      if (SUPPORTS_CSS_HIGHLIGHT) {
        try { CSS.highlights.delete('ci-search-current'); } catch {}
      }
      updateSearchNav();
      return;
    }
    const total = searchMatches.length;
    searchIndex = ((nextIndex % total) + total) % total;

    const cur = searchMatches[searchIndex];
    if (SUPPORTS_CSS_HIGHLIGHT) {
      try {
        if (cur) CSS.highlights.set('ci-search-current', new Highlight(cur));
        else CSS.highlights.delete('ci-search-current');
      } catch {}
    } else {
      searchMatches.forEach(el => el.classList.remove('ci-search-current'));
      if (cur) cur.classList.add('ci-search-current');
    }

    updateSearchNav();

    if (cur) {
      const curEl = (typeof Range !== 'undefined' && cur instanceof Range)
        ? (cur.startContainer?.nodeType === 1 ? cur.startContainer : cur.startContainer?.parentElement)
        : cur;
      highlightDockGroupForMessage(curEl);
      if (shouldScroll) settleScrollTo(cur);
    }
  }

  function gotoNextMatch() {
    if (!searchMatches.length) return;
    void setSearchIndex(searchIndex + 1, true);
  }

  function gotoPrevMatch() {
    if (!searchMatches.length) return;
    void setSearchIndex(searchIndex - 1, true);
  }

  function scheduleSearch(q) {
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => applySearchHighlight(q), 120);
  }

  // ===== Dock =====
  // Icons: Material Symbols Rounded (weight 400, 24px grid), Apache License 2.0.
  // https://github.com/google/material-design-icons — see THIRD_PARTY_NOTICES.txt
  const MS_ICONS = {
    push_pin: 'M640-760v280l68 68q6 6 9 13.5t3 15.5v23q0 17-11.5 28.5T680-320H520v234q0 17-11.5 28.5T480-46q-17 0-28.5-11.5T440-86v-234H280q-17 0-28.5-11.5T240-360v-23q0-8 3-15.5t9-13.5l68-68v-280q-17 0-28.5-11.5T280-800q0-17 11.5-28.5T320-840h320q17 0 28.5 11.5T680-800q0 17-11.5 28.5T640-760ZM354-400h252l-46-46v-314H400v314l-46 46Zm126 0Z',
    push_pin_fill: 'M640-760v280l68 68q6 6 9 13.5t3 15.5v23q0 17-11.5 28.5T680-320H520v234q0 17-11.5 28.5T480-46q-17 0-28.5-11.5T440-86v-234H280q-17 0-28.5-11.5T240-360v-23q0-8 3-15.5t9-13.5l68-68v-280q-17 0-28.5-11.5T280-800q0-17 11.5-28.5T320-840h320q17 0 28.5 11.5T680-800q0 17-11.5 28.5T640-760Z',
    unfold_more: 'm480-236 93-93q12-12 29-12t29 12q12 12 12 29t-12 29L508-148q-6 6-13 8.5t-15 2.5q-8 0-15-2.5t-13-8.5L329-271q-12-12-12-29t12-29q12-12 29-12t29 12l93 93Zm0-484-93 93q-12 12-29 12t-29-12q-12-12-12-29t12-29l123-123q6-6 13-8.5t15-2.5q8 0 15 2.5t13 8.5l123 123q12 12 12 29t-12 29q-12 12-29 12t-29-12l-93-93Z',
    unfold_less: 'm480-284-96 96q-11 11-28 11t-28-11q-11-11-11-28t11-28l124-124q6-6 13-8.5t15-2.5q8 0 15 2.5t13 8.5l124 124q11 11 11 28t-11 28q-11 11-28 11t-28-11l-96-96Zm0-392 96-96q11-11 28-11t28 11q11 11 11 28t-11 28L508-592q-6 6-13 8.5t-15 2.5q-8 0-15-2.5t-13-8.5L328-716q-11-11-11-28t11-28q11-11 28-11t28 11l96 96Z',
    refresh: 'M480-160q-134 0-227-93t-93-227q0-134 93-227t227-93q69 0 132 28.5T720-690v-70q0-17 11.5-28.5T760-800q17 0 28.5 11.5T800-760v200q0 17-11.5 28.5T760-520H560q-17 0-28.5-11.5T520-560q0-17 11.5-28.5T560-600h128q-32-56-87.5-88T480-720q-100 0-170 70t-70 170q0 100 70 170t170 70q68 0 124.5-34.5T692-367q8-14 22.5-19.5t29.5-.5q16 5 23 21t-1 30q-41 80-117 128t-169 48Z',
    settings: 'M433-80q-27 0-46.5-18T363-142l-9-66q-13-5-24.5-12T307-235l-62 26q-25 11-50 2t-39-32l-47-82q-14-23-8-49t27-43l53-40q-1-7-1-13.5v-27q0-6.5 1-13.5l-53-40q-21-17-27-43t8-49l47-82q14-23 39-32t50 2l62 26q11-8 23-15t24-12l9-66q4-26 23.5-44t46.5-18h94q27 0 46.5 18t23.5 44l9 66q13 5 24.5 12t22.5 15l62-26q25-11 50-2t39 32l47 82q14 23 8 49t-27 43l-53 40q1 7 1 13.5v27q0 6.5-2 13.5l53 40q21 17 27 43t-8 49l-48 82q-14 23-39 32t-50-2l-60-26q-11 8-23 15t-24 12l-9 66q-4 26-23.5 44T527-80h-94Zm7-80h79l14-106q31-8 57.5-23.5T639-327l99 41 39-68-86-65q5-14 7-29.5t2-31.5q0-16-2-31.5t-7-29.5l86-65-39-68-99 42q-22-23-48.5-38.5T533-694l-13-106h-79l-14 106q-31 8-57.5 23.5T321-633l-99-41-39 68 86 64q-5 15-7 30t-2 32q0 16 2 31t7 30l-86 65 39 68 99-42q22 23 48.5 38.5T427-266l13 106Zm42-180q58 0 99-41t41-99q0-58-41-99t-99-41q-59 0-99.5 41T342-480q0 58 40.5 99t99.5 41Zm-2-140Z',
    keyboard_arrow_up: 'M480-528 324-372q-11 11-28 11t-28-11q-11-11-11-28t11-28l184-184q12-12 28-12t28 12l184 184q11 11 11 28t-11 28q-11 11-28 11t-28-11L480-528Z',
    keyboard_arrow_down: 'M480-361q-8 0-15-2.5t-13-8.5L268-556q-11-11-11-28t11-28q11-11 28-11t28 11l156 156 156-156q11-11 28-11t28 11q11 11 11 28t-11 28L508-372q-6 6-13 8.5t-15 2.5Z',
    search: 'M380-320q-109 0-184.5-75.5T120-580q0-109 75.5-184.5T380-840q109 0 184.5 75.5T640-580q0 44-14 83t-38 69l224 224q11 11 11 28t-11 28q-11 11-28 11t-28-11L532-372q-30 24-69 38t-83 14Zm0-80q75 0 127.5-52.5T560-580q0-75-52.5-127.5T380-760q-75 0-127.5 52.5T200-580q0 75 52.5 127.5T380-400Z',
    download: 'M480-337q-8 0-15-2.5t-13-8.5L308-492q-12-12-11.5-28t11.5-28q12-12 28.5-12.5T365-549l75 75v-286q0-17 11.5-28.5T480-800q17 0 28.5 11.5T520-760v286l75-75q12-12 28.5-11.5T652-548q11 12 11.5 28T652-492L508-348q-6 6-13 8.5t-15 2.5ZM240-160q-33 0-56.5-23.5T160-240v-80q0-17 11.5-28.5T200-360q17 0 28.5 11.5T240-320v80h480v-80q0-17 11.5-28.5T760-360q17 0 28.5 11.5T800-320v80q0 33-23.5 56.5T720-160H240Z'
  };
  const msIcon = (name, cls = '') =>
    `<svg class="ci-ms ${cls}" viewBox="0 -960 960 960" aria-hidden="true" focusable="false"><path d="${MS_ICONS[name]}"/></svg>`;

  const DOCK_MARKUP = `
    <div id="ci-dock-handle" title="">
      <div class="ci-handle-label"></div>
      <svg id="ci-pin-icon" viewBox="0 -960 960 960" aria-hidden="true"><path d="${MS_ICONS.push_pin_fill}"/></svg>
    </div>
    <div id="ci-dock-body">
      <div id="ci-dock-title">
        <div class="ci-dock-title-left">
          <span class="ci-index-label">Index</span>
          <span id="ci-index-count"></span>
          <button id="ci-dock-pin-toggle" class="ci-icon-btn ci-icon-toggle" type="button" title="" aria-label="">
            ${msIcon('push_pin', 'ci-ms-off')}${msIcon('push_pin_fill', 'ci-ms-on')}
          </button>
          <button class="ci-icon-btn ci-collapse-toggle" id="ci-dock-toggleCollapse" type="button" title="" aria-label="">
            ${msIcon('unfold_more', 'ci-ms-expand')}${msIcon('unfold_less', 'ci-ms-collapse')}
          </button>
        </div>
        <div class="ci-title-actions">
          <button id="ci-dock-title-refresh" class="ci-icon-btn ci-title-icon-btn" type="button" title="" aria-label="">
            ${msIcon('refresh', 'ci-title-refresh-icon')}
          </button>
          <button id="ci-dock-settings" class="ci-icon-btn" type="button" title="" aria-label="">
            ${msIcon('settings', 'ci-settings-svg')}
          </button>
        </div>
      </div>

      <div class="ci-dock-switcher">
        <div class="ci-dock-row ci-dock-toolbar ci-dock-toolbar--section">
          <button class="ci-dock-btn ci-section-btn" id="ci-dock-prevSection" type="button">
            ${msIcon('keyboard_arrow_up', 'ci-section-arrow')}
          </button>
          <button class="ci-dock-btn ci-section-btn" id="ci-dock-nextSection" type="button">
            ${msIcon('keyboard_arrow_down', 'ci-section-arrow')}
          </button>
          <button class="ci-dock-btn ci-section-search" id="ci-dock-search-section" type="button" title="" aria-label="">
            ${msIcon('search', 'ci-section-search-icon')}
          </button>
        </div>

        <div class="ci-dock-row ci-dock-search-row">
          <button id="ci-dock-search-toggle" class="ci-search-toggle" type="button" title="" aria-label="">
            ${msIcon('search', 'ci-search-icon')}
          </button>
          <input id="ci-dock-q" type="search" placeholder="" />
          <div class="ci-search-nav">
            <div class="ci-search-count" id="ci-dock-count">0/0</div>
            <button class="ci-icon-btn ci-search-btn" id="ci-dock-prev" type="button" title="">
              ${msIcon('keyboard_arrow_up')}
            </button>
            <button class="ci-icon-btn ci-search-btn" id="ci-dock-next" type="button" title="">
              ${msIcon('keyboard_arrow_down')}
            </button>
          </div>
        </div>
      </div>

      <div id="ci-dock-list"></div>
      <div id="ci-dock-meta" class="ci-meta-hidden"></div>
    </div>
  `;

  const createDockShell = () => {
    const dockEl = document.createElement('div');
    dockEl.id = 'ci-dock';
    dockEl.innerHTML = DOCK_MARKUP;
    document.body.appendChild(dockEl);
    return dockEl;
  };

  const createDockEdgeTrigger = () => {
    const edgeTrigger = document.createElement('div');
    edgeTrigger.id = 'ci-dock-edge-trigger';
    document.body.appendChild(edgeTrigger);
    return edgeTrigger;
  };

  const cacheDockElements = (dockEl, edgeTrigger) => ({
    edgeTrigger: edgeTrigger,
    handle: dockEl.querySelector('#ci-dock-handle'),
    handleLabel: dockEl.querySelector('.ci-handle-label'),
    body: dockEl.querySelector('#ci-dock-body'),
    searchToggle: dockEl.querySelector('#ci-dock-search-toggle'),
    searchRow: dockEl.querySelector('.ci-dock-search-row'),
    q: dockEl.querySelector('#ci-dock-q'),
    prev: dockEl.querySelector('#ci-dock-prev'),
    next: dockEl.querySelector('#ci-dock-next'),
    prevSection: dockEl.querySelector('#ci-dock-prevSection'),
    nextSection: dockEl.querySelector('#ci-dock-nextSection'),
    sectionSearch: dockEl.querySelector('#ci-dock-search-section'),
    searchCount: dockEl.querySelector('#ci-dock-count'),
    meta: dockEl.querySelector('#ci-dock-meta'),
    list: dockEl.querySelector('#ci-dock-list'),
    toggleCollapse: dockEl.querySelector('#ci-dock-toggleCollapse'),
    settingsBtn: dockEl.querySelector('#ci-dock-settings'),
    pinToggle: dockEl.querySelector('#ci-dock-pin-toggle'),
    titleRefresh: dockEl.querySelector('#ci-dock-title-refresh')
  });

  const createDockToast = () => {
    const existing = document.getElementById('ci-toast');
    if (existing) return existing;
    const toast = document.createElement('div');
    toast.id = 'ci-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    document.body.appendChild(toast);
    return toast;
  };

  const createDockScrollbar = (dockBody) => {
    const scrollbar = document.createElement('div');
    scrollbar.id = 'ci-dock-scrollbar';
    const scrollbarThumb = document.createElement('div');
    scrollbarThumb.id = 'ci-dock-scrollbar-thumb';
    scrollbar.appendChild(scrollbarThumb);
    dockBody.appendChild(scrollbar);
    return { scrollbar, scrollbarThumb };
  };

  function persistDockState() {
    if (!dockEls?.q) return;
    saveDockState({
      pinned,
      query: dockEls.q.value
    });
  }

  function setSearchExpanded(expanded, options = {}) {
    const { focus = false } = options;
    searchExpanded = !!expanded;
    if (dock?.dataset) dock.dataset.ciSearchExpanded = searchExpanded ? '1' : '0';
    if (dockEls?.searchToggle) {
      dockEls.searchToggle.setAttribute('aria-expanded', searchExpanded ? 'true' : 'false');
    }
    if (dockEls?.sectionSearch) {
      dockEls.sectionSearch.setAttribute('aria-expanded', searchExpanded ? 'true' : 'false');
    }
    updateSectionButtonLabels();
    if (!searchExpanded && dockEls?.q && document.activeElement === dockEls.q) {
      dockEls.q.blur();
    }
    if (focus && searchExpanded && dockEls?.q) {
      requestAnimationFrame(() => {
        dockEls.q.focus();
      });
    }
  }

  function updateSearchEmptyState() {
    if (!dockEls?.q) return;
    const empty = !(dockEls.q.value || '').trim();
    dockEls.q.classList.toggle('ci-search-empty', empty);
  }

  function applySearchInputValue(value, options = {}) {
    if (!dockEls?.q) return;
    dockEls.q.value = value;
    updateSearchEmptyState();
    persistDockState();
    dockRefreshDebounced(true, 'search');
    scheduleSearch(value || '');
    if (options.focus && dockEls.q) dockEls.q.focus();
  }

  function handleSearchEscape(options = {}) {
    if (!dockEls?.q) return false;
    const qValue = (dockEls.q.value || '').trim();
    if (qValue) {
      applySearchInputValue('', { focus: !!options.keepFocus });
      if (options.collapseAfterClear) {
        setSearchExpanded(false);
        if (options.focusTarget?.focus) options.focusTarget.focus();
      }
      return true;
    }
    if (searchExpanded) {
      setSearchExpanded(false);
      if (options.focusTarget?.focus) options.focusTarget.focus();
      return true;
    }
    return false;
  }

  function handleSearchToggleClick(focusTarget) {
    if (!searchExpanded) {
      setSearchExpanded(true, { focus: true });
      return;
    }
    const qValue = (dockEls?.q?.value || '').trim();
    if (!qValue) {
      setSearchExpanded(false);
      if (focusTarget?.focus) focusTarget.focus();
      return;
    }
    if (dockEls?.q) dockEls.q.focus();
  }

  function triggerDockExpandAnimation() {
    try { document.documentElement.dataset.ciDockAnimate = '1'; } catch {}
    if (dockAnimateTimer) clearTimeout(dockAnimateTimer);
    dockAnimateTimer = setTimeout(() => {
      try { delete document.documentElement.dataset.ciDockAnimate; } catch {}
      dockAnimateTimer = null;
    }, DOCK_SHIFT_DURATION_MS + 80);
  }

  function markDockMotion() {
    dockMotionUntil = performance.now() + DOCK_SHIFT_DURATION_MS + 120;
  }

  function cancelClose() {
    if (closeTimer) clearTimeout(closeTimer);
    closeTimer = null;
  }

  function openDock(reason) {
    if (!isEnabled) return;
    cancelClose();
    const wasOpen = dock.classList.contains('ci-open');
    if (!wasOpen) {
      dock.classList.add('ci-open');
      canAnimateCards = true;
    }
    markDockMotion();
    try { document.documentElement.dataset.ciDockOpen = '1'; } catch {}
    persistDockState();
    updateRightRailShift();
    scheduleToastReposition();
    scheduleGeminiShiftScan();
    syncDockPollers();
    if (wasOpen) return;
    scheduleDecorate();

    // 開いたらIndex生成（失敗時リトライは既存ロジックに任せる）
    startIndexRetryFlow(reason || 'dock_open', 0);
  }

  function closeDock() {
    if (pinned) return;
    cancelClose();
    dock.classList.remove('ci-open');
    markDockMotion();
    if (!(dockEls?.q?.value || '').trim()) setSearchExpanded(false);
    try { delete document.documentElement.dataset.ciDockOpen; } catch {}
    persistDockState();
    updateRightRailShift();
    scheduleToastReposition();
    stopIndexRetryFlow();
    syncDockPollers();
    canAnimateCards = false;
  }

  function scheduleClose() {
    if (pinned) return;
    cancelClose();
    closeTimer = setTimeout(() => {
      // ほんの少し遅延して、ハンドル⇄ボディ移動を許容
      closeDock();
    }, 120);
  }

  function isEditableTarget(target) {
    const el = target instanceof HTMLElement ? target : null;
    if (!el) return false;
    if (el.isContentEditable) return true;
    const tag = el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    const role = el.getAttribute?.('role');
    if (role === 'textbox') return true;
    const ce = el.getAttribute?.('contenteditable');
    if (ce === '' || ce === 'true') return true;
    return false;
  }

  function togglePin(reason) {
    const wasPinned = pinned;
    pinned = !pinned;
    dockPinned = pinned;
    dock.classList.toggle('ci-pinned', pinned);
    markDockMotion();
    if (wasPinned && !pinned) triggerDockExpandAnimation();
    syncDockModeForPin();
    updateDockText();

    if (pinned) {
      openDock(reason || 'dock_pin');
    } else {
      // 固定解除：ホバー外で閉じる挙動に戻す（今マウスが離れていれば閉じる）
      // クリック直後は通常ハンドル上にいるので即閉じはしない
      try {
        if (!dock.classList.contains('ci-open')) delete document.documentElement.dataset.ciDockOpen;
      } catch {}
      persistDockState();
    }
  }

  function applyDockStateFromStorage(st) {
    pinned = !!st.pinned;
    dockPinned = pinned;
    dock.classList.toggle('ci-pinned', pinned);
    dock.classList.toggle('ci-open', pinned);
    if (pinned) {
      try { document.documentElement.dataset.ciDockOpen = '1'; } catch {}
    }
    syncDockModeForPin();
    syncDockPollers();

    if (typeof st.query === 'string') dockEls.q.value = st.query;
    updateSearchEmptyState();
    setSearchExpanded(!!(dockEls.q.value || '').trim());
  }

  function setupDockIntroAnimation() {
    if (handleIntroPlayed || !dockEls?.handle) return;
    handleIntroPlayed = true;
    const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;
    dockEls.handle.classList.add('ci-handle-enter');
    dockEls.handle.addEventListener('animationend', () => {
      dockEls.handle.classList.remove('ci-handle-enter');
    }, { once: true });
  }

  function setupDockHoverHandlers() {
    if (!dockEls?.handle || !dockEls?.edgeTrigger || !dockEls?.body) return;
    dockEls.handle.addEventListener('mouseenter', () => openDock('dock_hover_open'));
    dockEls.handle.addEventListener('mouseleave', () => scheduleClose());
    dockEls.edgeTrigger.addEventListener('mouseenter', () => openDock('edge_hover_open'));
    dockEls.edgeTrigger.addEventListener('mouseleave', () => scheduleClose());
    dockEls.body.addEventListener('mouseenter', () => cancelClose());
    dockEls.body.addEventListener('mouseleave', () => scheduleClose());
  }

  function setupDockScrollHandlers() {
    if (dockEls?.list) dockEls.list.addEventListener('scroll', scheduleOverlayScrollbarUpdate, { passive: true });
    window.addEventListener('resize', scheduleOverlayScrollbarUpdate, { passive: true });
  }

  function setupDockGlowTracking() {
    if (!dockEls?.body) return;
    const glowState = {
      raf: null,
      target: null,
      x: 50,
      size: 160
    };
    const updateGlowSize = () => {
      const raw = getComputedStyle(document.documentElement).getPropertyValue('--ci-glow-size').trim();
      const parsed = parseFloat(raw);
      if (Number.isFinite(parsed) && parsed > 0) glowState.size = parsed;
    };
    updateGlowSize();

    const scheduleGlowUpdate = () => {
      if (!glowState.target || !glowState.target.isConnected) return;
      glowState.target.style.setProperty('--ci-glow-x', `${glowState.x.toFixed(2)}px`);
      glowState.raf = null;
    };

    const handleGlowMove = (event) => {
      const source = event.target;
      if (!source || !source.closest) return;
      const target = source.closest('.ci-group, .ci-dock-toolbar--section');
      if (!target) return;
      const rect = target.getBoundingClientRect();
      if (!rect.width) return;
      glowState.target = target;
      const px = event.clientX - rect.left;
      const half = glowState.size / 2;
      const minX = half;
      const maxX = rect.width - half;
      if (maxX <= minX) {
        glowState.x = rect.width / 2;
      } else {
        glowState.x = Math.max(minX, Math.min(maxX, px));
      }
      if (!glowState.raf) glowState.raf = requestAnimationFrame(scheduleGlowUpdate);
    };

    dockEls.body.addEventListener('mousemove', handleGlowMove, { passive: true });
  }

  function setupDockHotkeys() {
    const isAltKey = (e, letter, code) =>
      e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey &&
      (e.key === letter || e.key === letter.toUpperCase() || e.code === code);

    window.addEventListener('keydown', (e) => {
      if (isAltKey(e, 'i', 'KeyI')) {
        if (!isEnabled) return;
        e.preventDefault();
        togglePin('dock_pin_hotkey');
        return;
      }
      if (isAltKey(e, 'j', 'KeyJ')) {
        if (!isEnabled) return;
        if (isEditableTarget(e.target)) return;
        e.preventDefault();
        openDock('group_nav_next');
        gotoGroupByDelta(1);
        return;
      }
      if (isAltKey(e, 'k', 'KeyK')) {
        if (!isEnabled) return;
        if (isEditableTarget(e.target)) return;
        e.preventDefault();
        openDock('group_nav_prev');
        gotoGroupByDelta(-1);
        return;
      }
      if (isAltKey(e, 'o', 'KeyO')) {
        if (!isEnabled) return;
        if (isEditableTarget(e.target)) return;
        e.preventDefault();
        openDock('toggle_all_groups_hotkey');
        toggleAllGroupsOpenState();
        return;
      }
      if (e.defaultPrevented) return;
      if (isEditableTarget(e.target)) return;
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && e.key === '/') {
        if (!isEnabled || !dockEls?.q) return;
        e.preventDefault();
        openDock('search_hotkey');
        setSearchExpanded(true, { focus: true });
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key === 'Escape') {
        if (!dockEls?.q) return;
        if (!searchExpanded && !(dockEls.q.value || '').trim()) return;
        e.preventDefault();
        handleSearchEscape({ collapseAfterClear: true, focusTarget: dockEls.searchToggle });
      }
    });
  }

  function setupDockSearchHandlers() {
    if (dockEls?.searchToggle) {
      dockEls.searchToggle.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        handleSearchToggleClick(dockEls.searchToggle);
      });
    }

    if (dockEls?.sectionSearch) {
      dockEls.sectionSearch.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        handleSearchToggleClick(dockEls.sectionSearch);
      });
    }

    document.addEventListener('mousedown', (e) => {
      if (!searchExpanded) return;
      const target = e.target;
      if (dockEls?.searchRow && dockEls.searchRow.contains(target)) return;
      if (dockEls?.sectionSearch && dockEls.sectionSearch.contains(target)) return;
      if ((dockEls?.q?.value || '').trim()) return;
      setSearchExpanded(false);
    });

    if (!dockEls?.q) return;
    dockEls.q.addEventListener('input', updateSearchEmptyState);
    dockEls.q.addEventListener('input', () => { persistDockState(); dockRefreshDebounced(true, 'search'); });
    dockEls.q.addEventListener('input', () => { scheduleSearch(dockEls.q.value || ''); });
    dockEls.q.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        handleSearchEscape({ keepFocus: true, focusTarget: dockEls.searchToggle });
        return;
      }
      if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (e.shiftKey) gotoPrevMatch();
        else gotoNextMatch();
      }
    });
  }

  function setupDockButtonHandlers() {
    if (!dockEls) return;
    if (dockEls.handle) {
      dockEls.handle.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        togglePin('dock_pin');
      });
    }
    dockEls.prev?.addEventListener('click', () => gotoPrevMatch());
    dockEls.next?.addEventListener('click', () => gotoNextMatch());
    dockEls.prevSection?.addEventListener('click', () => gotoSection(-1));
    dockEls.nextSection?.addEventListener('click', () => gotoSection(1));
    dockEls.toggleCollapse?.addEventListener('click', () => {
      toggleAllGroupsOpenState();
    });

    if (dockEls.pinToggle) {
      dockEls.pinToggle.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        togglePin('dock_pin_button');
      });
    }

    if (dockEls.titleRefresh) {
      dockEls.titleRefresh.addEventListener('click', () => {
        // One turn of the icon as feedback (restartable).
        dockEls.titleRefresh.classList.remove('ci-spinning');
        void dockEls.titleRefresh.offsetWidth;
        dockEls.titleRefresh.classList.add('ci-spinning');
        persistDockState();
        canAnimateCards = true;
        startIndexRetryFlow('manual_refresh', 0);
      });
      dockEls.titleRefresh.addEventListener('animationend', () => {
        dockEls.titleRefresh.classList.remove('ci-spinning');
      });
    }

    if (dockEls.settingsBtn) {
      dockEls.settingsBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        autoSettingsOpen = false;
        openSettingsPanel();
      });
    }
  }

  // -- Toasts & settings

  function hideToast(options = {}) {
    const { source = null, anchorEl = null } = options;
    if (!dockEls?.toast) return;
    if (source && dockEls.toast.dataset.source !== source) return;
    if (toastTimer) clearTimeout(toastTimer);
    if (toastSnapTimer) clearTimeout(toastSnapTimer);
    dockEls.toast.dataset.show = '';
    dockEls.toast.dataset.source = '';
    toastShowToken += 1;
    if (toastAnchor && (!anchorEl || toastAnchor === anchorEl)) {
      toastAnchor.classList.remove('ci-toast-anchor');
      toastAnchor = null;
    }
    lastToast = null;
    toastFollowToken += 1;
  }

  function positionToast(options = {}) {
    const { anchorEl = null, offset = 8, position = 'auto', onReady = null } = options;
    if (!dockEls?.toast) return;
    if (!anchorEl?.getBoundingClientRect || !anchorEl.isConnected) {
      dockEls.toast.style.left = '';
      dockEls.toast.style.top = '';
      dockEls.toast.dataset.anchor = '';
      dockEls.toast.dataset.position = '';
      dockEls.toast.style.removeProperty('--ci-toast-arrow-x');
      if (typeof onReady === 'function') onReady();
      return;
    }
    const rect = anchorEl.getBoundingClientRect();
    const anchorX = rect.left + rect.width / 2;
    const isDownloadToast = !!anchorEl?.classList?.contains?.('ci-group-save');
    const forceAbove = position === 'above' || isDownloadToast;
    const forceBelow = position === 'below' && !forceAbove;
    dockEls.toast.dataset.anchor = '1';
    dockEls.toast.dataset.position = forceBelow ? 'below' : 'above';
    dockEls.toast.style.left = '0px';
    dockEls.toast.style.top = '0px';

    requestAnimationFrame(() => {
      const toastRect = dockEls.toast.getBoundingClientRect();
      const width = toastRect.width || 0;
      const height = toastRect.height || 0;
      const margin = 4;
      let left = anchorX - width / 2;
      if (left < margin) left = margin;
      if (left + width > window.innerWidth - margin) {
        left = Math.max(margin, window.innerWidth - margin - width);
      }

      let nextPosition = forceBelow ? 'below' : 'above';
      if (!forceAbove && !forceBelow) {
        const aboveTop = rect.top - offset - height;
        if (aboveTop < margin) nextPosition = 'below';
      }
      dockEls.toast.dataset.position = nextPosition;

      const vMargin = 4;
      let top = nextPosition === 'below'
        ? rect.bottom + offset
        : rect.top - offset - height;
      if (nextPosition === 'above') {
        if (top < vMargin) top = vMargin;
      } else if (nextPosition === 'below') {
        const maxY = window.innerHeight - vMargin - height;
        if (top > maxY) top = maxY;
      }

      dockEls.toast.style.left = `${Math.round(left)}px`;
      dockEls.toast.style.top = `${Math.round(top)}px`;

      const padding = 4;
      let arrowX = anchorX - left;
      const minX = padding;
      const maxX = Math.max(padding, width - padding);
      if (Number.isFinite(arrowX)) {
        if (arrowX < minX) arrowX = minX;
        if (arrowX > maxX) arrowX = maxX;
        dockEls.toast.style.setProperty('--ci-toast-arrow-x', `${Math.round(arrowX)}px`);
      }
      if (typeof onReady === 'function') onReady();
    });
  }

  function repositionToast() {
    if (!dockEls?.toast || dockEls.toast.dataset.show !== '1') return;
    if (!lastToast?.anchorEl) return;
    if (lastToast?.source === 'hover') return;
    positionToast(lastToast);
  }

  function startToastFollow(durationMs = DOCK_SHIFT_DURATION_MS + 120) {
    if (!dockEls?.toast || dockEls.toast.dataset.show !== '1') return;
    if (!lastToast?.anchorEl) return;
    const token = ++toastFollowToken;
    const start = performance.now();
    const step = (now) => {
      if (token !== toastFollowToken) return;
      if (!dockEls?.toast || dockEls.toast.dataset.show !== '1') return;
      positionToast(lastToast);
      if (now - start < durationMs) {
        requestAnimationFrame(step);
      }
    };
    requestAnimationFrame(step);
  }

  function scheduleToastReposition() {
    if (toastRepositionTimer) clearTimeout(toastRepositionTimer);
    if (!lastToast?.anchorEl) return;
    requestAnimationFrame(repositionToast);
    toastRepositionTimer = setTimeout(repositionToast, 120);
  }

  function showToast(text, options = {}) {
    const {
      kind = 'info',
      duration = 3000,
      anchorEl = null,
      offset = 8,
      position = 'auto',
      source = 'action'
    } = options;
    if (!text) return;
    if (toastTimer) clearTimeout(toastTimer);
    if (toastAnchor && toastAnchor !== anchorEl) {
      toastAnchor.classList.remove('ci-toast-anchor');
    }
    toastAnchor = anchorEl || null;
    if (toastAnchor) toastAnchor.classList.add('ci-toast-anchor');

    if (!dockEls?.toast) {
      const toast = document.createElement('div');
      toast.id = 'ci-toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
      dockEls.toast = toast;
    }
    dockEls.toast.textContent = text;
    dockEls.toast.dataset.kind = kind;
    dockEls.toast.dataset.source = source;

    lastToast = { text, kind, duration, anchorEl, offset, position, source };
    const updateInPlace =
      dockEls.toast.dataset.show === '1' &&
      toastAnchor &&
      anchorEl &&
      toastAnchor === anchorEl;
    if (updateInPlace) {
      positionToast({ anchorEl, offset, position });
      toastTimer = setTimeout(() => {
        hideToast({ source });
      }, Math.max(500, duration));
      return;
    }
    const showToken = ++toastShowToken;
    const showNow = () => {
      if (!dockEls?.toast) return;
      if (showToken !== toastShowToken) return;
      dockEls.toast.dataset.show = '1';
    };
    const hasAnchor = !!(anchorEl && anchorEl.getBoundingClientRect && anchorEl.isConnected);
    if (hasAnchor) {
      dockEls.toast.dataset.show = '';
      positionToast({ anchorEl, offset, position, onReady: showNow });
      if (toastSnapTimer) clearTimeout(toastSnapTimer);
      toastSnapTimer = setTimeout(() => {
        if (!dockEls?.toast || dockEls.toast.dataset.show !== '1') return;
        if (showToken !== toastShowToken) return;
        positionToast({ anchorEl, offset, position });
      }, DOCK_SHIFT_DURATION_MS + 120);
    } else {
      positionToast({ anchorEl, offset, position });
      showNow();
    }
    toastTimer = setTimeout(() => {
      hideToast({ source });
    }, Math.max(500, duration));
  }


  function openSettingsPanel(options = {}) {
    const { mode = 'auto', auto = false } = options;
    try {
      if (!chrome?.runtime?.sendMessage) return false;
      chrome.runtime.sendMessage({ type: 'ci_open_settings', mode }, (res) => {
        void chrome.runtime?.lastError;
        void res;
      });
      if (auto) autoSettingsOpen = true;
      return true;
    } catch {
      return false;
    }
  }
  function closeSettingsPanel() {
    try {
      if (!chrome?.runtime?.sendMessage) return false;
      chrome.runtime.sendMessage({ type: 'ci_close_settings' }, (res) => {
        void chrome.runtime?.lastError;
        void res;
      });
      autoSettingsOpen = false;
      return true;
    } catch {
      return false;
    }
  }

  function bindNotionHooks() {
    if (!Notion?.setHooks) return;
    Notion.setHooks({
      t,
      safeSnippet,
      showStatus,
      showToast,
      openSettingsPanel,
      closeSettingsPanel,
      refreshConfig: async () => {
        try {
          const settings = await loadSettings();
          applySettings(settings);
          return settings;
        } catch {
          return null;
        }
      },
      getAutoSettingsOpen: () => autoSettingsOpen
    });
  }

  // -- Scrollbar + dock mode
  function syncDockModeForPin() {
    try {
      document.documentElement.dataset.ciDockMode = dockPinned ? 'shrink' : 'overlay';
    } catch {}
  }


  function scheduleOverlayScrollbarUpdate() {
    if (!dockEls?.scrollbar || !dockEls?.list) return;
    if (dockScrollbarRaf) return;
    dockScrollbarRaf = requestAnimationFrame(() => {
      dockScrollbarRaf = null;
      updateOverlayScrollbar();
    });
  }

  function updateOverlayScrollbar() {
    if (!dockEls?.scrollbar || !dockEls?.scrollbarThumb || !dockEls?.list || !dockEls?.body) return;
    const list = dockEls.list;
    const body = dockEls.body;
    const listRect = list.getBoundingClientRect();
    const bodyRect = body.getBoundingClientRect();

    const height = Math.max(0, Math.round(listRect.height));
    const top = Math.round(listRect.top - bodyRect.top);
    const rightInset = Math.max(2, Math.round(bodyRect.right - listRect.right + 2));

    dockEls.scrollbar.style.top = `${top}px`;
    dockEls.scrollbar.style.height = `${height}px`;
    dockEls.scrollbar.style.right = `${rightInset}px`;

    const scrollHeight = list.scrollHeight;
    const clientHeight = list.clientHeight;
    if (height <= 0 || scrollHeight <= clientHeight + 1) {
      dockEls.scrollbar.style.display = 'none';
      return;
    }

    dockEls.scrollbar.style.display = 'block';

    const maxScroll = Math.max(1, scrollHeight - clientHeight);
    const scrollTop = Math.min(Math.max(0, list.scrollTop), maxScroll);
    const ratio = clientHeight / scrollHeight;
    const minThumb = 24;
    const thumbHeight = Math.max(minThumb, Math.round(height * ratio));
    const maxThumbTop = Math.max(0, height - thumbHeight);
    const thumbTop = Math.round(maxThumbTop * (scrollTop / maxScroll));

    dockEls.scrollbarThumb.style.height = `${thumbHeight}px`;
    dockEls.scrollbarThumb.style.transform = `translateY(${thumbTop}px)`;
  }

  // -- Collapse helpers
  function updateToggleCollapseLabel() {
    if (!dockEls?.toggleCollapse) return;
    const shouldExpand = hasClosedGroup();
    const label = shouldExpand ? t('expand') : t('collapse');
    dockEls.toggleCollapse.dataset.ciCollapseMode = shouldExpand ? 'expand' : 'collapse';
    dockEls.toggleCollapse.title = label;
    dockEls.toggleCollapse.setAttribute('aria-label', label);
  }

  function toggleAllGroupsOpenState() {
    const shouldExpand = hasClosedGroup();
    const groups = getIndexGroups();
    groups.forEach(g => g.classList.toggle('ci-open', shouldExpand));
    scheduleOverlayScrollbarUpdate();
    updateToggleCollapseLabel();
  }

  function getIndexGroups() {
    if (!dockEls?.list) return [];
    return Array.from(dockEls.list.querySelectorAll('.ci-group'));
  }

  function hasClosedGroup() {
    return getIndexGroups().some(el => !el.classList.contains('ci-open'));
  }

  function getCurrentGroupIndex(groups) {
    if (!groups.length) return -1;
    if (lastFocusedGroupId) {
      const idx = groups.findIndex(g => g.dataset?.ciGroupId === lastFocusedGroupId);
      if (idx >= 0) return idx;
    }
    const y = getTopOffsetPx() + 8;
    let bestIdx = 0;
    for (let i = 0; i < groups.length; i++) {
      const gid = groups[i].dataset?.ciGroupId;
      if (!gid) continue;
      const el = document.querySelector(`[data-ci-msg-id="${CSS.escape(gid)}"]`);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (rect.top <= y) bestIdx = i;
      else break;
    }
    return bestIdx;
  }

  function gotoGroupByDelta(delta) {
    const groups = getIndexGroups();
    if (!groups.length) return false;
    const cur = getCurrentGroupIndex(groups);
    const next = Math.min(Math.max(cur + delta, 0), groups.length - 1);
    const group = groups[next];
    const gid = group?.dataset?.ciGroupId;
    if (!gid) return false;
    lastFocusedGroupId = gid;
    scrollToMessage(gid);
    return true;
  }



  // -- Section navigation
  function updateSectionButtons() {
    if (!dockEls?.prevSection || !dockEls?.nextSection) return;
    const disabled = sectionTargets.length === 0;
    dockEls.prevSection.disabled = disabled;
    dockEls.nextSection.disabled = disabled;
  }

  function updateSectionButtonLabels() {
    if (!dockEls?.prevSection || !dockEls?.nextSection) return;
    const prevLabel = dockEls.prevSection.dataset.ciLongLabel || t('section_prev');
    const nextLabel = dockEls.nextSection.dataset.ciLongLabel || t('section_next');
    if (!dockEls.prevSection.querySelector('.ci-section-arrow')) {
      dockEls.prevSection.textContent = prevLabel;
    }
    if (!dockEls.nextSection.querySelector('.ci-section-arrow')) {
      dockEls.nextSection.textContent = nextLabel;
    }
  }

  function getCurrentSectionIndex() {
    if (!sectionTargets.length) return -1;
    const firstTarget = sectionTargets.map(t => getTargetElement(t)).find(Boolean) || document.body;
    const scroller = getScrollContainer(firstTarget);
    const isDoc =
      scroller === document.scrollingElement ||
      scroller === document.documentElement ||
      scroller === document.body;
    const scRect = !isDoc ? scroller.getBoundingClientRect() : null;
    const y = (isDoc ? window.scrollY : scroller.scrollTop) + getTopOffsetPx() + 8;
    let bestIdx = 0;
    for (let i = 0; i < sectionTargets.length; i++) {
      const el = getTargetElement(sectionTargets[i]);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      const top = isDoc ? rect.top + window.scrollY : (rect.top - scRect.top + scroller.scrollTop);
      if (top <= y) bestIdx = i;
      else break;
    }
    return bestIdx;
  }

  function getAssistantEndElement(msgId) {
    const el = document.querySelector(`[data-ci-msg-id="${CSS.escape(msgId)}"]`);
    if (!el) return null;
    const body = getMessageBody(el, 'assistant') || el;
    const blocks = Array.from(body.querySelectorAll('p, ul, ol, pre, blockquote, table'));
    if (blocks.length) return blocks[blocks.length - 1];
    return body.lastElementChild || body;
  }

  function getTargetElement(t) {
    if (!t) return null;
    if (t.kind === 'heading') {
      return document.querySelector(`[data-ci-heading-id="${CSS.escape(t.id)}"]`);
    }
    if (t.kind === 'end') {
      return getAssistantEndElement(t.id);
    }
    return document.querySelector(`[data-ci-msg-id="${CSS.escape(t.id)}"]`);
  }

  function gotoSection(dir) {
    if (!sectionTargets.length) return;
    cancelPendingHeadingHighlight();
    const cur = getCurrentSectionIndex();
    const next = Math.min(Math.max(cur + dir, 0), sectionTargets.length - 1);
    const t = sectionTargets[next];
    if (!t) return;
    if (t.kind === 'heading') {
      void scrollToHeading(t.id);
      return;
    }
    if (t.kind === 'end') {
      const endEl = getAssistantEndElement(t.id);
      if (endEl) {
        settleScrollTo(endEl);
        flashElement(endEl);
      }
      return;
    }
    scrollToMessage(t.id);
  }

  function buildGroups(items) {
    const groups = [];
    let cur = null;
    for (const it of items) {
      if (it.role === 'user') {
        cur = { userItem: it, assistants: [] };
        groups.push(cur);
      } else if (cur) {
        cur.assistants.push(it);
      } else {
        cur = { userItem: { id: it.id, role: 'user', snippet: t('first_message_snippet'), text: '', ts: it.ts ?? null }, assistants: [it] };
        groups.push(cur);
      }
    }
    return groups;
  }

  function isDockOpen() {
    return !!dock && dock.classList.contains('ci-open');
  }

  function hasMessageRoleNodes() {
    try {
      if (SITE === 'chatgpt') return !!document.querySelector(`${CHATGPT_ROLE_SELECTOR}, ${CHATGPT_ROLE_HEADING}`);
      if (SITE === 'claude' && (location.pathname === '/new' || location.pathname === '/')) return false;
      return getMessageNodes().length > 0;
    } catch {
      return false;
    }
  }

  function isLikelyConversationPath() {
    if (SITE === 'gemini') return true;
    if (SITE === 'claude') {
      const path = location.pathname || '';
      if (path === '/new' || path === '/') return false;
      if (path.startsWith('/chat/')) return true;
      return hasMessageRoleNodes();
    }
    const path = location.pathname || '';
    return path.startsWith('/c/') || path.startsWith('/uc/') || path.startsWith('/g/') || path.startsWith('/share/');
  }

  function initDockOnce() {
    if (document.getElementById('ci-dock')) return;

    dock = createDockShell();
    const edgeTrigger = createDockEdgeTrigger();
    dockEls = cacheDockElements(dock, edgeTrigger);

    dockEls.toast = createDockToast();
    bindNotionHooks();

    const { scrollbar, scrollbarThumb } = createDockScrollbar(dockEls.body);
    dockEls.scrollbar = scrollbar;
    dockEls.scrollbarThumb = scrollbarThumb;
    setupDockIntroAnimation();
    const st = loadDockState();
    applyDockStateFromStorage(st);

    setupDockHoverHandlers();
    setupDockScrollHandlers();
    setupDockGlowTracking();
    setupDockHotkeys();
    setupDockButtonHandlers();
    setupDockSearchHandlers();

    // 初期生成は設定適用後に行う
  }


  function getDockSearchQuery() {
    return (dockEls?.q?.value || '').trim().toLowerCase();
  }

  function collectPrevGroupState() {
    const prevGroups = getIndexGroups();
    const prevOpenGroups = new Set();
    const prevGroupIds = new Set();
    for (const g of prevGroups) {
      const gid = g.dataset?.ciGroupId;
      if (gid) prevGroupIds.add(gid);
      if (g.classList.contains('ci-open') && gid) prevOpenGroups.add(gid);
    }
    return { prevOpenGroups, prevGroupIds };
  }

  function collectListScrollState() {
    const prevList = dockEls?.list;
    const prevScrollTop = prevList ? prevList.scrollTop : 0;
    const prevNearBottom = prevList
      ? (prevList.scrollTop + prevList.clientHeight >= prevList.scrollHeight - 24)
      : true;
    return { prevScrollTop, prevNearBottom };
  }

  function filterGroupsByQuery(groups, q) {
    if (!q) return groups;
    return groups.filter(g => {
      const hitUser = ([g.userItem.snippet, g.userItem.text].join(' ')).toLowerCase().includes(q);
      const hitAssist = g.assistants.some(a => {
        const htxt = (a.headingItems || []).map(x => x.text).join(' ');
        return ([a.snippet, a.text, htxt].join(' ')).toLowerCase().includes(q);
      });
      return hitUser || hitAssist;
    });
  }

  function updateDockMeta(index, filteredCount, groupCount) {
    const count = dock?.querySelector('#ci-index-count');
    const label = filteredCount === groupCount ? String(groupCount) : `${filteredCount}/${groupCount}`;
    if (count && count.textContent !== label) count.textContent = label;
    if (!dockEls?.meta) return;
    const updatedAt = new Date(index.updatedAt).toLocaleString();
    const metaLine1 = t('meta_updated', [updatedAt]);
    const metaLine2 = t('meta_groups', [String(filteredCount), String(groupCount), String(index.items.length)]);
    const metaLine3 = t('meta_path', [location.pathname]);
    dockEls.meta.textContent = `${metaLine1}\n${metaLine2}\n${metaLine3}`;
  }

  function ensureDockListRoot() {
    if (!dockEls?.list) return null;
    return dockEls.list;
  }

  function resetDockList() {
    const list = ensureDockListRoot();
    if (!list) return;
    list.innerHTML = '';
  }

  // Marks the question the user last jumped to, so the list shows "where am I".
  function applyCurrentGroupClass() {
    const list = dockEls?.list;
    if (!list) return;
    list.querySelectorAll('.ci-group-current').forEach((el) => {
      if (el.dataset.ciGroupId !== lastFocusedGroupId) el.classList.remove('ci-group-current');
    });
    if (!lastFocusedGroupId) return;
    const el = list.querySelector(`.ci-group[data-ci-group-id="${CSS.escape(lastFocusedGroupId)}"]`);
    if (el) el.classList.add('ci-group-current');
  }

  function finalizeDockListUpdate(list, listFrag, prevScrollTop, prevNearBottom, hasNewGroup) {
    if (!list) return;
    list.appendChild(listFrag);
    applyCurrentGroupClass();
    restoreListScroll(list, prevScrollTop, prevNearBottom, hasNewGroup);
    scheduleOverlayScrollbarUpdate();
  }

  function restoreListScroll(list, prevScrollTop, prevNearBottom, hasNewGroup) {
    if (!list) return;
    if (hasNewGroup && prevNearBottom) {
      list.scrollTop = list.scrollHeight;
    } else {
      list.scrollTop = prevScrollTop;
    }
  }

  function buildHeadingList(headings = []) {
    const hs = Array.isArray(headings) ? headings : [];
    if (!hs.length) return null;
    const list = document.createElement('div');
    list.className = 'ci-heading-list';
    hs.slice(0, 16).forEach(h => {
      const li = document.createElement('button');
      li.type = 'button';
      li.className = 'ci-heading-item';
      li.textContent = h.text;
      li.title = h.text;
      li.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        await scrollToHeading(h.hid);
      });
      list.appendChild(li);
    });
    return list;
  }

  function bindElementClick(el, prop, handler) {
    if (!el || typeof handler !== 'function') return;
    const prev = el[prop];
    if (prev) el.removeEventListener('click', prev);
    el[prop] = handler;
    el.addEventListener('click', handler);
  }

  function ensureChildElement(parent, selector, create) {
    const existing = parent.querySelector(selector);
    if (existing) return existing;
    const el = create();
    parent.appendChild(el);
    return el;
  }

  function hashString(input) {
    const str = String(input || '');
    let hash = 0;
    for (let i = 0; i < str.length; i += 1) {
      hash = ((hash << 5) - hash) + str.charCodeAt(i);
      hash |= 0;
    }
    return hash >>> 0;
  }

  function computeHeadingKey(headings = []) {
    const hs = Array.isArray(headings) ? headings : [];
    if (!hs.length) return '';
    return hs.map(h => String(h.text || '')).join('|');
  }

  function computeAssistantRenderKey(item) {
    const snippet = String(item.snippet || '');
    const bodyHash = hashString(item.text || '');
    const branch = Number.isFinite(item.branchCount) ? item.branchCount : 1;
    const headingKey = computeHeadingKey(item.headingItems || []);
    const headingHash = hashString(headingKey);
    return [item.id, snippet, bodyHash, branch, headingHash].join('::');
  }

  function computeGroupRenderKey(group, groupNo) {
    const userSnippet = String(group.userItem.snippet || '');
    const userHash = hashString(group.userItem.text || '');
    const assistants = group.assistants.filter(x => x.role === 'assistant');
    const assistantKey = assistants.map(computeAssistantRenderKey).join('||');
    return [groupNo, group.userItem.id, userSnippet, userHash, assistantKey].join('##');
  }

  function getAssistantCount(group) {
    const assistantCount = group.assistants.filter(x => x.role === 'assistant').length;
    const branchMax = group.assistants.reduce((max, x) => {
      if (x.role !== 'assistant') return max;
      const n = Number.isFinite(x.branchCount) ? x.branchCount : 1;
      return Math.max(max, n);
    }, 1);
    return Math.max(assistantCount, branchMax);
  }

  function createBranchBadge(aCount) {
    if (aCount <= 1) return null;
    const badge = document.createElement('span');
    badge.className = 'ci-branch-badge';
    badge.textContent = `A:${aCount}`;
    const tip = t('branch_tip', [String(aCount)]);
    badge.setAttribute('data-tooltip', tip);
    return badge;
  }

  function createSaveButton(group, groupNo, index) {
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'ci-group-save';
    saveBtn.setAttribute('aria-label', t('save_card'));
    saveBtn.dataset.toast = t('save_notion_tip');
    saveBtn.dataset.toastMode = 'js';
    saveBtn.innerHTML = msIcon('download');
    bindSaveButton(saveBtn, group, groupNo, index);
    return saveBtn;
  }

  function bindSaveButton(saveBtn, group, groupNo, index) {
    if (!saveBtn) return;
    const prev = saveBtn._ciSaveHandler;
    if (prev) saveBtn.removeEventListener('click', prev);
    const handler = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      void Notion.saveGroupCard(group, groupNo, { url: index.url, title: index.title }, { anchorEl: saveBtn });
    };
    saveBtn._ciSaveHandler = handler;
    saveBtn.addEventListener('click', handler);

    const prevEnter = saveBtn._ciHoverHandler;
    if (prevEnter) saveBtn.removeEventListener('mouseenter', prevEnter);
    const prevLeave = saveBtn._ciLeaveHandler;
    if (prevLeave) saveBtn.removeEventListener('mouseleave', prevLeave);
    const hoverIn = () => {
      if (dockEls?.toast?.dataset?.show === '1' && dockEls.toast.dataset.source === 'action') return;
      const delay = Math.max(0, dockMotionUntil - performance.now());
      const run = () => {
        showToast(t('save_notion_tip'), {
          kind: 'info',
          duration: 8000,
          anchorEl: saveBtn,
          position: 'above',
          source: 'hover'
        });
      };
      if (saveBtn._ciHoverTimer) clearTimeout(saveBtn._ciHoverTimer);
      if (delay > 10) {
        saveBtn._ciHoverTimer = setTimeout(run, delay);
      } else {
        run();
      }
    };
    const hoverOut = () => {
      if (saveBtn._ciHoverTimer) {
        clearTimeout(saveBtn._ciHoverTimer);
        saveBtn._ciHoverTimer = null;
      }
      hideToast({ source: 'hover', anchorEl: saveBtn });
    };
    saveBtn._ciHoverHandler = hoverIn;
    saveBtn._ciLeaveHandler = hoverOut;
    saveBtn.addEventListener('mouseenter', hoverIn);
    saveBtn.addEventListener('mouseleave', hoverOut);
  }

  // Title = small number column + question text (clamped in CSS).
  function setGroupTitle(titleEl, groupNo, snippet) {
    const num = ensureChildElement(titleEl, '.ci-group-num', () => {
      const el = document.createElement('span');
      el.className = 'ci-group-num';
      el.setAttribute('aria-hidden', 'true');
      return el;
    });
    const text = ensureChildElement(titleEl, '.ci-group-text', () => {
      const el = document.createElement('span');
      el.className = 'ci-group-text';
      return el;
    });
    const nextNum = String(groupNo);
    const nextText = snippet || '(no text)';
    if (num.textContent !== nextNum) num.textContent = nextNum;
    if (text.textContent !== nextText) text.textContent = nextText;
    const label = `Q${groupNo}. ${nextText}`;
    if (titleEl.getAttribute('aria-label') !== label) titleEl.setAttribute('aria-label', label);
    // Drop text nodes left over from the old "Qn. text" markup.
    titleEl.childNodes.forEach((n) => { if (n.nodeType === 3) n.remove(); });
  }

  function createGroupHeader(group, groupNo, aCount, index) {
    const header = document.createElement('div');
    header.className = 'ci-group-header';

    const title = document.createElement('div');
    title.className = 'ci-group-title';
    setGroupTitle(title, groupNo, group.userItem.snippet);

    const meta = document.createElement('div');
    meta.className = 'ci-group-meta';
    const badge = createBranchBadge(aCount);
    if (badge) meta.appendChild(badge);

    const actions = document.createElement('div');
    actions.className = 'ci-group-actions';
    actions.appendChild(meta);
    actions.appendChild(createSaveButton(group, groupNo, index));

    header.appendChild(title);
    header.appendChild(actions);
    return header;
  }

  function updateBranchBadge(metaEl, aCount) {
    const existing = metaEl.querySelector('.ci-branch-badge');
    if (aCount <= 1) {
      if (existing) existing.remove();
      return;
    }
    const badge = existing || (() => {
      const el = document.createElement('span');
      el.className = 'ci-branch-badge';
      metaEl.appendChild(el);
      return el;
    })();
    const nextText = `A:${aCount}`;
    if (badge.textContent !== nextText) badge.textContent = nextText;
    const tip = t('branch_tip', [String(aCount)]);
    if (badge.getAttribute('data-tooltip') !== tip) {
      badge.setAttribute('data-tooltip', tip);
    }
  }

  function updateGroupHeader(headerEl, { group, groupNo, aCount, index, cachedSaveButton }) {
    const title = ensureChildElement(headerEl, '.ci-group-title', () => {
      const el = document.createElement('div');
      el.className = 'ci-group-title';
      return el;
    });
    setGroupTitle(title, groupNo, group.userItem.snippet);

    const actions = ensureChildElement(headerEl, '.ci-group-actions', () => {
      const el = document.createElement('div');
      el.className = 'ci-group-actions';
      return el;
    });
    let meta = actions.querySelector('.ci-group-meta');
    if (!meta) {
      meta = document.createElement('div');
      meta.className = 'ci-group-meta';
      actions.prepend(meta);
    }
    updateBranchBadge(meta, aCount);

    const saveBtn = cachedSaveButton || actions.querySelector('.ci-group-save') || createSaveButton(group, groupNo, index);
    if (!saveBtn.isConnected) actions.appendChild(saveBtn);
    bindSaveButton(saveBtn, group, groupNo, index);
    if (saveBtn.dataset) {
      saveBtn.dataset.toast = t('save_notion_tip');
      saveBtn.dataset.toastMode = 'js';
    }
    saveBtn.removeAttribute('title');
    saveBtn.setAttribute('aria-label', t('save_card'));
  }

  function createGroupSummary(summarySource) {
    if (!summarySource) return null;
    const summary = document.createElement('div');
    summary.className = 'ci-group-summary';
    const summaryText = document.createElement('div');
    summaryText.className = 'ci-group-summary-text';
    summaryText.textContent = summarySource.snippet || '(no text)';
    summary.appendChild(summaryText);
    const summaryList = buildHeadingList(summarySource.headingItems || []);
    if (summaryList) summary.appendChild(summaryList);
    bindElementClick(summary, '_ciSummaryHandler', () => scrollToMessage(summarySource.id));
    return summary;
  }

  function updateGroupSummary(summaryEl, summarySource) {
    if (!summarySource || !summaryEl) return;
    const summaryText = ensureChildElement(summaryEl, '.ci-group-summary-text', () => {
      const el = document.createElement('div');
      el.className = 'ci-group-summary-text';
      return el;
    });
    summaryText.textContent = summarySource.snippet || '(no text)';
    summaryEl.querySelectorAll('.ci-heading-list').forEach(el => el.remove());
    const summaryList = buildHeadingList(summarySource.headingItems || []);
    if (summaryList) summaryEl.appendChild(summaryList);
    bindElementClick(summaryEl, '_ciSummaryHandler', () => scrollToMessage(summarySource.id));
  }

  function createGroupSubItem(item) {
    const sub = document.createElement('div');
    sub.className = 'ci-sub';

    const role = document.createElement('div');
    role.className = 'ci-sub-role';
    role.textContent = t('assistant_label');

    const txt = document.createElement('div');
    txt.className = 'ci-sub-text';
    txt.textContent = item.snippet || '(no text)';

    sub.appendChild(role);
    sub.appendChild(txt);
    bindElementClick(sub, '_ciSubHandler', () => scrollToMessage(item.id));

    const list = buildHeadingList(item.headingItems || []);
    if (list) sub.appendChild(list);
    return sub;
  }

  function updateGroupSubItem(subEl, item) {
    const role = ensureChildElement(subEl, '.ci-sub-role', () => {
      const el = document.createElement('div');
      el.className = 'ci-sub-role';
      return el;
    });
    role.textContent = t('assistant_label');
    const txt = ensureChildElement(subEl, '.ci-sub-text', () => {
      const el = document.createElement('div');
      el.className = 'ci-sub-text';
      return el;
    });
    txt.textContent = item.snippet || '(no text)';

    subEl.querySelectorAll('.ci-heading-list').forEach(el => el.remove());
    const list = buildHeadingList(item.headingItems || []);
    if (list) subEl.appendChild(list);
    bindElementClick(subEl, '_ciSubHandler', () => scrollToMessage(item.id));
  }

  function buildGroupContent({ group, groupNo, index, groupEl }) {
    const aCount = getAssistantCount(group);
    const header = createGroupHeader(group, groupNo, aCount, index);
    bindElementClick(header, '_ciHeaderHandler', (ev) => {
      scrollToMessage(group.userItem.id);
      if (ev.shiftKey) {
        getIndexGroups().forEach(el => el.classList.toggle('ci-open', el === groupEl));
      } else {
        groupEl.classList.toggle('ci-open');
      }
      scheduleOverlayScrollbarUpdate();
      updateToggleCollapseLabel();
    });

    const body = document.createElement('div');
    body.className = 'ci-group-body';
    const bodyInner = document.createElement('div');
    bodyInner.className = 'ci-group-body-inner';

    const assistantsToShow = group.assistants.filter(x => x.role === 'assistant');
    const summarySource = assistantsToShow.find(a => (a.snippet || '').trim()) || null;
    const summary = createGroupSummary(summarySource);
    if (summary) bodyInner.appendChild(summary);

    const subItems = summarySource
      ? assistantsToShow.filter(a => a !== summarySource)
      : assistantsToShow;

    subItems.forEach(a => {
      bodyInner.appendChild(createGroupSubItem(a));
    });

    body.appendChild(bodyInner);
    return { header, body };
  }

  function updateGroupContent({ group, groupNo, index, groupEl }) {
    const aCount = getAssistantCount(group);
    const headerEl = ensureChildElement(groupEl, '.ci-group-header', () => {
      const el = document.createElement('div');
      el.className = 'ci-group-header';
      return el;
    });
    const cachedEntry = dockGroupCache.get(group.userItem.id);
    updateGroupHeader(headerEl, {
      group,
      groupNo,
      aCount,
      index,
      cachedSaveButton: cachedEntry?.element?.querySelector('.ci-group-save') || null
    });
    bindElementClick(headerEl, '_ciHeaderHandler', (ev) => {
      scrollToMessage(group.userItem.id);
      if (ev.shiftKey) {
        getIndexGroups().forEach(el => el.classList.toggle('ci-open', el === groupEl));
      } else {
        groupEl.classList.toggle('ci-open');
      }
      scheduleOverlayScrollbarUpdate();
      updateToggleCollapseLabel();
    });

    const bodyEl = ensureChildElement(groupEl, '.ci-group-body', () => {
      const el = document.createElement('div');
      el.className = 'ci-group-body';
      return el;
    });
    const bodyInner = ensureChildElement(bodyEl, '.ci-group-body-inner', () => {
      const el = document.createElement('div');
      el.className = 'ci-group-body-inner';
      return el;
    });

    const assistantsToShow = group.assistants.filter(x => x.role === 'assistant');
    const summarySource = assistantsToShow.find(a => (a.snippet || '').trim()) || null;

    let summaryEl = bodyInner.querySelector('.ci-group-summary');
    if (summarySource) {
      if (!summaryEl) {
        summaryEl = createGroupSummary(summarySource);
        bodyInner.prepend(summaryEl);
      } else {
        updateGroupSummary(summaryEl, summarySource);
        if (summaryEl !== bodyInner.firstChild) {
          bodyInner.prepend(summaryEl);
        }
      }
    } else if (summaryEl) {
      summaryEl.remove();
    }

    const subItems = summarySource
      ? assistantsToShow.filter(a => a !== summarySource)
      : assistantsToShow;

    const existingSubs = Array.from(bodyInner.querySelectorAll('.ci-sub'));
    const neededCount = subItems.length;
    for (let i = existingSubs.length - 1; i >= neededCount; i -= 1) {
      existingSubs[i].remove();
    }
    for (let i = 0; i < subItems.length; i += 1) {
      const item = subItems[i];
      let subEl = existingSubs[i];
      if (!subEl) {
        subEl = createGroupSubItem(item);
        bodyInner.appendChild(subEl);
      } else {
        updateGroupSubItem(subEl, item);
      }
    }
  }

  function applyGroupEnterAnimation(groupEl, position) {
    const delayMs = Math.min(position * 45, 360);
    groupEl.style.setProperty('--ci-enter-delay', `${delayMs}ms`);
    groupEl.classList.add('ci-group-enter');
    groupEl.addEventListener('animationend', () => {
      groupEl.classList.remove('ci-group-enter');
      groupEl.style.removeProperty('--ci-enter-delay');
    }, { once: true });
  }

  function buildGroupElement({ group, groupNo, index, isNewGroup, shouldAnimateCards, position }) {
    const groupEl = document.createElement('div');
    groupEl.className = 'ci-group';
    if (shouldAnimateCards && isNewGroup) applyGroupEnterAnimation(groupEl, position);

    const { header, body } = buildGroupContent({ group, groupNo, index, groupEl });
    groupEl.appendChild(header);
    groupEl.appendChild(body);

    return { element: groupEl, isNewGroup };
  }

  function updateGroupElement(groupEl, { group, groupNo, index, position }) {
    if (!groupEl) return { element: groupEl, isNewGroup: false };
    updateGroupContent({ group, groupNo, index, groupEl });
    return { element: groupEl, isNewGroup: false, position };
  }

  function cacheGroupEntry({ group, element, renderKey, nextCache }) {
    const assistantIds = group.assistants
      .filter(x => x.role === 'assistant')
      .map(a => a.id);
    const entry = {
      key: renderKey,
      element,
      userId: group.userItem.id,
      assistantIds
    };
    nextCache.set(group.userItem.id, entry);
    element.dataset.ciGroupId = group.userItem.id;
    groupByMsgId.set(group.userItem.id, element);
    assistantIds.forEach(id => groupByMsgId.set(id, element));
  }

  function syncGroupOpenState(groupEl, groupId, prevOpenGroups) {
    groupEl.classList.toggle('ci-open', prevOpenGroups.has(groupId));
  }

  function renderDockList(index, options = {}) {
    const {
      animateCards: shouldAnimateCards = false,
      groups: preGroups = null,
      query: preQuery = null
    } = options;
    if (!dockEls) return;

    const q = preQuery ?? getDockSearchQuery();

    groupByMsgId = new Map();

    const groups = preGroups || buildGroups(index.items);

    const { prevOpenGroups, prevGroupIds } = collectPrevGroupState();
    const { prevScrollTop, prevNearBottom } = collectListScrollState();

    const filtered = filterGroupsByQuery(groups, q);
    const groupNoById = new Map();
    groups.forEach((g, idx) => groupNoById.set(g.userItem.id, idx + 1));
    dockListQuery = q;
    updateDockMeta(index, filtered.length, groups.length);

    const list = ensureDockListRoot();
    if (!list) return;
    const listGroupEls = Array.from(list.querySelectorAll('.ci-group'));
    const targetIds = filtered.map(g => g.userItem.id);
    const listIds = listGroupEls.map(el => el.dataset?.ciGroupId || '');
    const sameOrder =
      listIds.length === targetIds.length &&
      listIds.every((id, idx) => id === targetIds[idx]);
    const canReuseInPlace =
      sameOrder &&
      listGroupEls.length === dockGroupCache.size &&
      listGroupEls.length > 0;
    const isFiltering = !!q;
    const nextCache = isFiltering ? new Map(dockGroupCache) : new Map();

    if (canReuseInPlace) {
      let hasNewGroup = false;
      filtered.forEach((g, i) => {
        const groupNo = groupNoById.get(g.userItem.id) ?? (i + 1);
        const isNewGroup = !prevGroupIds.has(g.userItem.id);
        const renderKey = computeGroupRenderKey(g, groupNo);
        const cached = dockGroupCache.get(g.userItem.id);
        const existingEl = listGroupEls[i];
        if (!cached || cached.key !== renderKey) {
          updateGroupElement(existingEl, { group: g, groupNo, index, position: i });
        }
        if (isNewGroup) hasNewGroup = true;
        syncGroupOpenState(existingEl, g.userItem.id, prevOpenGroups);
        cacheGroupEntry({ group: g, element: existingEl, renderKey, nextCache });
      });
      dockGroupCache = nextCache;
      applyCurrentGroupClass();
      restoreListScroll(list, prevScrollTop, prevNearBottom, hasNewGroup);
      scheduleOverlayScrollbarUpdate();
      return;
    }

    resetDockList();
    const listFrag = document.createDocumentFragment();
    let hasNewGroup = false;
    filtered.forEach((g, i) => {
      const groupNo = groupNoById.get(g.userItem.id) ?? (i + 1);
      const isNewGroup = !prevGroupIds.has(g.userItem.id);
      const renderKey = computeGroupRenderKey(g, groupNo);
      const cached = dockGroupCache.get(g.userItem.id);
      let built;
      if (cached && cached.key === renderKey) {
        built = { element: cached.element, isNewGroup: false };
      } else if (cached) {
        built = updateGroupElement(cached.element, { group: g, groupNo, index, position: i });
      } else {
        built = buildGroupElement({
          group: g,
          groupNo,
          index,
          isNewGroup,
          shouldAnimateCards,
          position: i
        });
      }
      if (isNewGroup) hasNewGroup = true;
      syncGroupOpenState(built.element, g.userItem.id, prevOpenGroups);
      cacheGroupEntry({ group: g, element: built.element, renderKey, nextCache });
      listFrag.appendChild(built.element);
    });
    finalizeDockListUpdate(list, listFrag, prevScrollTop, prevNearBottom, hasNewGroup);
    dockGroupCache = nextCache;
  }

  function shouldSkipListRender(groups, q) {
    if (!dockEls) return false;
    if (q) return false;
    if (dockListQuery) return false;
    if (!dockGroupCache.size) return false;
    if (dockGroupCache.size !== groups.length) return false;
    for (let i = 0; i < groups.length; i += 1) {
      const g = groups[i];
      const cached = dockGroupCache.get(g.userItem.id);
      if (!cached) return false;
      const renderKey = computeGroupRenderKey(g, i + 1);
      if (cached.key !== renderKey) return false;
    }
    return true;
  }

  function renderDock(index, options = {}) {
    const q = getDockSearchQuery();
    const groups = buildGroups(index.items);
    if (shouldSkipListRender(groups, q)) {
      updateDockMeta(index, groups.length, groups.length);
      return;
    }
    renderDockList(index, { ...options, groups, query: q });
  }

  function highlightDockGroupForMessage(msgEl) {
    if (!dockEls?.list) return;
    dockEls.list.querySelectorAll('.ci-group-search-current').forEach(el => {
      el.classList.remove('ci-group-search-current');
    });
    const msgId = msgEl?.closest?.('[data-ci-msg-id]')?.dataset?.ciMsgId;
    if (!msgId) return;
    const group = groupByMsgId.get(msgId);
    if (group) {
      group.classList.add('ci-group-search-current');
      try {
        group.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
      } catch {}
    }
  }

  // ===== DOM waiting =====
  async function waitForMessages(maxMs = WAIT_MESSAGES_MAX_MS) {
    const start = Date.now();
    while (Date.now() - start < maxMs) {
      const nodes = getMessageNodes();
      if (nodes && nodes.length > 0) return true;
      await new Promise(r => setTimeout(r, WAIT_MESSAGES_INTERVAL_MS));
    }
    return false;
  }
  async function waitForConversationQuiet(maxMs = QUIET_WAIT_MAX_MS, quietMs = QUIET_WAIT_MS) {
    if (!quietMs || quietMs <= 0) return true;
    const start = Date.now();
    while (Date.now() - start < maxMs) {
      const last = lastConversationMutationAt || 0;
      const delta = last ? (Date.now() - last) : quietMs;
      if (delta >= quietMs) return true;
      const wait = Math.min(WAIT_MESSAGES_INTERVAL_MS, Math.max(40, quietMs - delta));
      await new Promise(r => setTimeout(r, wait));
    }
    return false;
  }

  function isRefreshStale(token) {
    return token !== routeToken;
  }

  function getRefreshContext(reason) {
    const r = String(reason || '');
    return {
      isSubmit: r.startsWith('user_submit'),
      isLiveRefresh: r.includes('generation_live') || r.includes('message_updated') || r.includes('stream_update'),
      isImmediateMessage: r.includes('message_added'),
      isSearchRender: r.includes('search')
    };
  }

  function updateStatusForRefresh(reason, ctx, generatingNow) {
    if (!dockEls?.meta || ctx.isLiveRefresh) return;
    if (generatingNow && !ctx.isSubmit) {
      showGeneratingStatus();
      return;
    }
    showStatus(
      ctx.isSubmit
        ? `${t('status_generating')}\n${t('path')}: ${location.pathname}\n${t('status_wait_dom')}`
        : `${t('status_updating')} (${reason})\n${t('path')}: ${location.pathname}\n${t('status_wait_dom')}`,
      0,
      ctx.isSubmit ? 'generating' : 'updating'
    );
  }

  function applySectionTargets(items) {
    const targets = [];
    for (const item of items) {
      if (item.role === 'user') {
        targets.push({ kind: 'msg', id: item.id });
        continue;
      }
      if (item.role === 'assistant') {
        targets.push({ kind: 'msg', id: item.id });
        const hs = Array.isArray(item.headingItems) ? item.headingItems : [];
        for (const h of hs) targets.push({ kind: 'heading', id: h.hid });
        targets.push({ kind: 'end', id: item.id });
      }
    }
    sectionTargets = targets;
  }

  function shouldAnimateDockCards(token, ctx) {
    const hasRoutePending = routeAnimateToken === token;
    const shouldAnimateCards = animateCards && !ctx.isSearchRender && (canAnimateCards || hasRoutePending);
    if (!ctx.isSearchRender) canAnimateCards = false;
    if (hasRoutePending) routeAnimateToken = 0;
    return shouldAnimateCards;
  }

  function maybeClearStatusAfterRefresh(ctx) {
    const canAutoClear = !ctx.isLiveRefresh && !(lastGenerating || isGenerating());
    if (dockEls?.meta && canAutoClear) {
      dockEls.meta.classList.add('ci-meta-collapsing');
      setTimeout(() => {
        clearStatus();
      }, 260);
    }
  }

  // ===== Core refresh =====
  // Serialise refreshes: live polling, observers and retries can all fire at
  // once. A caller that arrives mid-refresh shares the running result and
  // queues one follow-up so the final state is never missed.
  async function refreshIndexOnce(reason) {
    while (refreshInFlight && refreshInFlight.token !== routeToken) {
      try { await refreshInFlight.promise; } catch {}
    }
    if (refreshInFlight) {
      refreshQueuedReason = reason;
      return refreshInFlight.promise;
    }
    const entry = { token: routeToken, promise: null };
    refreshInFlight = entry;
    entry.promise = refreshIndexCore(reason);
    try {
      return await entry.promise;
    } finally {
      if (refreshInFlight === entry) refreshInFlight = null;
      if (refreshQueuedReason && !refreshInFlight) {
        const next = refreshQueuedReason;
        refreshQueuedReason = null;
        setTimeout(() => { void refreshIndexOnce(next); }, 0);
      }
    }
  }

  async function refreshIndexCore(reason) {
    const token = routeToken;
    const isRouteWarmup = routeAnimateToken === token;
    if (isRouteWarmup) {
      if (routeRefreshInFlight) return { ok: false, why: 'stale', stale: true };
      routeRefreshInFlight = true;
    }

    const ctx = getRefreshContext(reason);

    try {
      if (!dockEls) return { ok: false, why: 'dock_not_ready' };
      if (!isDockOpen()) return { ok: false, why: 'dock_closed' };

      const generatingNow = lastGenerating || isGenerating();
      updateStatusForRefresh(reason, ctx, generatingNow);
      updateGeneratingStatus();

      await decorateOnce();
      if (isRefreshStale(token)) return { ok: false, why: 'stale', stale: true };

      const domOk = await waitForMessages();
      if (isRefreshStale(token)) return { ok: false, why: 'stale', stale: true };
      if (!domOk) return { ok: false, why: 'dom_timeout' };

      const shouldWaitQuiet = isRouteWarmup && !generatingNow && !ctx.isSubmit && !ctx.isLiveRefresh && !ctx.isImmediateMessage;
      if (shouldWaitQuiet) {
        const quietOk = await waitForConversationQuiet();
        if (isRefreshStale(token)) return { ok: false, why: 'stale', stale: true };
        if (!quietOk) return { ok: false, why: 'dom_timeout' };
      }

      await decorateOnce();
      if (isRefreshStale(token)) return { ok: false, why: 'stale', stale: true };

      const nodes = getMessageNodes();
      if (isRefreshStale(token)) return { ok: false, why: 'stale', stale: true };
      if (!nodes || nodes.length === 0) return { ok: false, why: 'no_messages' };

      ensureMessageIds(nodes);

      const reuse = ctx.isLiveRefresh || /stream_update|message_added|message_updated/.test(String(reason || ''));
      const idx = buildIndex(nodes, { reuse });
      if (isRefreshStale(token)) return { ok: false, why: 'stale', stale: true };
      if (!idx.items || idx.items.length === 0) return { ok: false, why: 'no_index' };

      const shouldAnimateCards = shouldAnimateDockCards(token, ctx);
      renderDock(idx, { animateCards: shouldAnimateCards });
      // Restore saved search results only once, after the conversation is available.
      if (searchRestoreToken !== token) {
        searchRestoreToken = token;
        if (getDockSearchQuery()) applySearchHighlight(dockEls.q.value, false);
      }
      applySectionTargets(idx.items);
      updateSectionButtons();
      updateToggleCollapseLabel();
      maybeClearStatusAfterRefresh(ctx);
      return { ok: true, why: 'ok' };
    } finally {
      if (isRouteWarmup) routeRefreshInFlight = false;
    }
  }

  function dockRefreshDebounced(force, reason) {
    if (!dockEls) return;
    if (!isDockOpen() && !force) return;

    if (dockTimer) clearTimeout(dockTimer);
    dockTimer = setTimeout(() => {
      void refreshIndexOnce(reason || 'debounced');
    }, DOCK_REFRESH_DEBOUNCE_MS);
  }

  // ===== Retry flow (important) =====
  function clearRetryTimers() {
    if (firstTimer) clearTimeout(firstTimer);
    firstTimer = null;

    if (retryInterval) clearInterval(retryInterval);
    retryInterval = null;
  }

  function stopIndexRetryFlow() {
    clearRetryTimers();
    retryAttempt = 0;
  }

  function isRetryAllowed(reason = '') {
    if (!isDockOpen()) return false;
    const r = String(reason || '');
    if (r.startsWith('user_submit') || r.startsWith('manual_refresh') || r.startsWith('stream_update')) return true;
    if (!isLikelyConversationPath() && !hasMessageRoleNodes()) return false;
    return true;
  }

  function buildRetryTag(reason, isFirst) {
    return isFirst ? `${reason}/first` : `${reason}/retry`;
  }

  function updateRetryStatus(res) {
    if (!dockEls?.meta) return;
    showStatus(
      `${t('status_fail')} (${formatReason(res.why)})\n` +
      `${t('path')}: ${location.pathname}\n` +
      t('status_retrying', [String(RETRY_INTERVAL_MS), String(retryAttempt)]),
      RETRY_INTERVAL_MS,
      'retry'
    );
  }

  function showRetryGiveupStatus() {
    if (!dockEls?.meta) return;
    showStatus(
      `${t('status_giveup', [String(MAX_RETRY_ATTEMPTS)])}\n` +
      `${t('path')}: ${location.pathname}\n` +
      `${t('status_need_refresh')}`,
      0,
      'giveup'
    );
  }

  function ensureRetryInterval(runAttempt) {
    if (retryInterval) return;
    retryInterval = setInterval(() => {
      void runAttempt(false);
    }, RETRY_INTERVAL_MS);
  }

  function startIndexRetryFlow(reason, firstDelayMs) {
    if (!isRetryAllowed(reason)) {
      stopIndexRetryFlow();
      clearStatus();
      return;
    }

    // 別チャット移動や別トリガでの重複を防ぐ
    retryToken += 1;
    const myToken = retryToken;

    stopIndexRetryFlow();
    retryAttempt = 0;

    const runAttempt = async (isFirst) => {
      if (myToken !== retryToken) return;
      if (!isDockOpen()) { stopIndexRetryFlow(); return; }

      retryAttempt += 1;
      const tag = buildRetryTag(reason, isFirst);

      const res = await refreshIndexOnce(tag);
      if (res?.stale) return;

      if (res.ok) {
        stopIndexRetryFlow();
        return;
      }

      updateRetryStatus(res);

      if (retryAttempt >= MAX_RETRY_ATTEMPTS) {
        showRetryGiveupStatus();
        stopIndexRetryFlow();
        return;
      }

      ensureRetryInterval(runAttempt);
    };

    firstTimer = setTimeout(() => { void runAttempt(true); }, Math.max(0, firstDelayMs || 0));
  }

  function detectConversationChange(mutations) {
    for (const m of mutations) {
      if (isDockEl(m.target)) continue;
      if ((m.addedNodes && m.addedNodes.length) || (m.removedNodes && m.removedNodes.length)) {
        return true;
      }
    }
    return false;
  }

  // Nodes appended inside an already-indexed message (e.g. streamed tokens) or
  // inside the dock can never be a new message, so skip the role inference.
  function isInsideKnownMessage(target) {
    const el = target instanceof Element ? target : target?.parentElement;
    if (!el) return false;
    if (isNodeInsideDock(el)) return true;
    return !!el.closest('[data-ci-msg-id]');
  }

  // Track which indexed messages changed since the last index build.
  function markDirtyMessages(mutations) {
    let marked = false;
    for (const m of mutations) {
      const el = m.target instanceof Element ? m.target : m.target?.parentElement;
      if (!el || isNodeInsideDock(el)) continue;
      const msg = el.closest?.('[data-ci-msg-id]');
      if (msg) {
        dirtyMsgNodes.add(msg);
        marked = true;
      }
    }
    return marked;
  }

  function detectNewMessages(mutations) {
    let sawUserMessage = false;
    let sawAssistantMessage = false;
    for (const m of mutations) {
      if (!m.addedNodes?.length) continue;
      if (isInsideKnownMessage(m.target)) continue;
      for (const n of m.addedNodes || []) {
        if (!(n instanceof HTMLElement)) continue;
        const role = findRoleInTree(n);
        if (role === 'user') {
          sawUserMessage = true;
          break;
        }
        if (role === 'assistant') {
          sawAssistantMessage = true;
        }
      }
      if (sawUserMessage) break;
    }
    return { sawUserMessage, sawAssistantMessage };
  }

  function handleConversationMutations(mutations) {
    // ここでは装飾だけ。Index自動生成はしない（要望）
    scheduleDecorate();
    const hadDirtyMessage = markDirtyMessages(mutations);
    if (detectConversationChange(mutations)) {
      lastConversationMutationAt = Date.now();
    }

    if (!isEnabled) return;
    if (!isDockOpen()) return;
    updateGeneratingStatus();

    const { sawUserMessage, sawAssistantMessage } = detectNewMessages(mutations);
    if (sawUserMessage) generationAnimatePending = true;
    if (sawUserMessage || sawAssistantMessage) {
      void refreshIndexOnce(sawUserMessage ? 'user_message_added/immediate' : 'assistant_message_added/immediate');
      startIndexRetryFlow('stream_update', 200);
      return;
    }
    if (hadDirtyMessage) {
      dockRefreshDebounced(false, 'message_updated');
    }
  }

  // ===== Conversation observer (decorate only) =====
  function attachConversationObserver() {
    const root = getConversationRoot();
    if (convObservedRoot === root && convObservedRoot?.isConnected && convObserver) return;

    try { convObserver?.disconnect(); } catch {}
    convObserver = null;
    convObservedRoot = root;

    try {
      convObserver = new MutationObserver(handleConversationMutations);
      convObserver.observe(root, { childList: true, subtree: true, characterData: true });
    } catch {}
  }

  function isConversationRoute() {
    if (SITE === 'gemini' || SITE === 'claude') return true;
    const path = location.pathname || '';
    return path.startsWith('/c/') || path.startsWith('/uc/') || path.startsWith('/g/') || path.startsWith('/share/');
  }

  function shouldAutoRefreshOnRoute() {
    return isConversationRoute();
  }

  function resetRouteState() {
    const count = dock?.querySelector('#ci-index-count');
    if (count) count.textContent = '';
    stopIndexRetryFlow();
    cancelSettleScroll();
    clearSearchHighlights();
    routeToken += 1;
    routeAnimateToken = routeToken;
    indexItemCache = new WeakMap();
    dirtyMsgNodes.clear();
    groupByMsgId = new Map();
    lastFocusedGroupId = '';
    sectionTargets = [];
    updateSectionButtons();
    lastGenerating = false;
    generationAnimatePending = false;
    lastConversationMutationAt = Date.now();
  }

  function refreshRouteContext() {
    updateHeaderVars();
    setupGeminiShiftTargets();
    attachConversationObserver();
    scheduleDecorate();
  }

  function clearDockForRouteChange() {
    try {
      if (dockEls?.list) dockEls.list.innerHTML = '';
      dockGroupCache = new Map();
      dockListQuery = '';
      if (dockEls?.q && dockEls.q.value) {
        dockEls.q.value = '';
        updateSearchEmptyState();
        setSearchExpanded(false);
        persistDockState();
      }
      updateSearchNav();
      updateSectionButtons();
      updateToggleCollapseLabel();
      canAnimateCards = true;

      if (dockEls?.meta) {
        if (isConversationRoute() && showStatusEnabled) {
          dockEls.meta.classList.remove('ci-meta-hidden');
          dockEls.meta.classList.remove('ci-meta-collapsing');
          dockEls.meta.textContent =
            `${t('status_route_conv')}: ${location.pathname}\n${t('status_route_wait')}`;
        } else {
          clearStatus();
        }
      }
    } catch {}
  }

  // ===== Route change detection (past chat navigation) =====
  function onRouteChanged() {
    resetRouteState();
    refreshRouteContext();
    clearDockForRouteChange();

    // /c/（過去チャット）への移動時だけ、ドックが開いていれば自動生成 + 失敗時リトライ
    if (shouldAutoRefreshOnRoute() && isDockOpen()) {
      startIndexRetryFlow('route_change', ROUTE_AUTO_REFRESH_DELAY_MS);
    }
  }


  function checkRoute() {
    if (location.href !== lastHref) {
      lastHref = location.href;
      onRouteChanged();
    }
  }

  function startRouteWatchers() {
    setInterval(checkRoute, 250);

    try {
      const titleEl = document.querySelector('title');
      if (titleEl) {
        const mo = new MutationObserver(() => checkRoute());
        mo.observe(titleEl, { childList: true, subtree: true });
      }
    } catch {}

    window.addEventListener('popstate', () => setTimeout(checkRoute, 0), { passive: true });
  }

  // ===== Submit detection (user asked) =====
  function isTextArea(el) {
    if (!el) return false;
    if (el.tagName === 'TEXTAREA') return true;
    const role = el.getAttribute?.('role');
    if (role === 'textbox') return true;
    const ce = el.getAttribute?.('contenteditable');
    if (ce === '' || ce === 'true' || el.isContentEditable) return true;
    return false;
  }

  function showGeneratingStatus() {
    if (!dockEls?.meta) return;
    if (!showStatusEnabled) return;
    dockEls.meta.classList.remove('ci-meta-hidden');
    dockEls.meta.classList.remove('ci-meta-collapsing');
    dockEls.meta.textContent =
      `${t('status_generating')}\n${t('path')}: ${location.pathname}\n${t('status_wait_dom')}`;
    statusKind = 'generating';
  }

  function clearStatus() {
    if (!dockEls?.meta) return;
    dockEls.meta.textContent = '';
    dockEls.meta.classList.add('ci-meta-hidden');
    statusKind = 'none';
  }
  function showStatus(text, holdMs = 0, kind = 'updating') {
    if (!dockEls?.meta) return;
    if (!showStatusEnabled) return;
    dockEls.meta.classList.remove('ci-meta-hidden');
    dockEls.meta.classList.remove('ci-meta-collapsing');
    dockEls.meta.textContent = text;
    statusHoldUntil = Math.max(statusHoldUntil, Date.now() + holdMs);
    statusKind = kind;
  }

  // isGenerating() is called from pollers, observers and refreshes in quick
  // succession; a short memo avoids repeating the same document-wide queries.
  const GENERATING_MEMO_MS = 120;
  let generatingMemo = { at: 0, value: false };

  function detectGenerating() {
    // Cheap, explicit markers first.
    if (document.querySelector('[data-is-streaming="true"], [data-is-streaming="1"], [data-testid="stop-button"]')) return true;
    if (document.querySelector(
      'button[aria-label="Stop"], button[aria-label="停止"], ' +
      'button[aria-label*="Stop generating" i], button[aria-label*="Stop streaming" i], button[aria-label*="Stop response" i], ' +
      'button[aria-label*="生成を停止"], button[aria-label*="回答を停止"], button[aria-label*="応答を停止"]'
    )) return true;
    // aria-busy is used by many unrelated widgets: only trust it inside the conversation.
    const root = getConversationRoot();
    if (root && root !== document.body && root.querySelector('[aria-busy="true"]')) return true;
    if (SITE === 'chatgpt') {
      // ChatGPT Octane/new transcript: assistant turns carry data-message-complete once finished.
      if (document.querySelector('[data-conversation-transcript] [data-message-role="assistant"]:not([data-message-complete])')) return true;
      // ChatGPT-specific "thinking" UI (canvas writing, shimmer, reasoning summary on the latest turn).
      if (document.querySelector('[data-writing-block], .loading-shimmer')) return true;
      const turns = root?.querySelectorAll?.('article, [data-message-author-role], [data-message-role]');
      const lastTurn = turns && turns.length ? turns[turns.length - 1] : null;
      if (lastTurn?.querySelector?.('.line-clamp-3.cursor-pointer')) return true;
      if (lastTurn?.querySelector?.('button:has(.underline.decoration-dotted)')) return true;
    }
    return false;
  }

  function isGenerating() {
    const now = Date.now();
    if (now - generatingMemo.at < GENERATING_MEMO_MS) return generatingMemo.value;
    let value = false;
    try {
      value = detectGenerating();
    } catch {
      value = false;
    }
    generatingMemo = { at: now, value };
    return value;
  }

  function updateGeneratingStatus() {
    if (!isEnabled) return;
    if (!isDockOpen()) return;
    if (Date.now() < statusHoldUntil) return;
    if (statusKind === 'retry' || statusKind === 'giveup') return;
    if (isGenerating()) showGeneratingStatus();
    else if (statusKind === 'generating') clearStatus();
  }

  function hookSubmitEvents() {
    // Enter送信（Shift+Enterは改行）
    document.addEventListener('keydown', (e) => {
      const t = e.target;
      if (!isTextArea(t)) return;

      if (e.key === 'Enter' && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) {
        // IME変換中は無視
        if (e.isComposing) return;

        // 送信トリガ：少し待ってからIndex生成（失敗ならリトライ）
        attachConversationObserver();
        if (isDockOpen()) {
          generationAnimatePending = true;
          showGeneratingStatus();
          void refreshIndexOnce('user_submit_enter/immediate');
          startIndexRetryFlow('user_submit_enter', 500);
        }
      }
    }, true);

    // 送信ボタン（クリック）
    document.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('button,[role="button"]');
      if (!btn) return;

      const aria = String(btn.getAttribute('aria-label') || '');
      const testid = String(btn.getAttribute('data-testid') || '');
      const txt = normalizeText(btn.textContent || '');

      const looksLikeSend =
        testid.toLowerCase().includes('send') ||
        aria.toLowerCase().includes('send') ||
        aria.includes('送信') ||
        txt === '送信' ||
        txt.toLowerCase() === 'send';

      if (!looksLikeSend) return;

      attachConversationObserver();
      if (isDockOpen()) {
        generationAnimatePending = true;
        showGeneratingStatus();
        void refreshIndexOnce('user_submit_click/immediate');
        startIndexRetryFlow('user_submit_click', 500);
      }
    }, true);
  }

  function startLiveRefresh() {
    if (liveRefreshTimer) return;
    liveRefreshTimer = setInterval(() => {
      if (!isDockOpen() || document.hidden) return;
      if (!isGenerating()) return;
      if (liveRefreshInFlight) return;
      liveRefreshInFlight = true;
      Promise.resolve(refreshIndexOnce('generation_live'))
        .catch(() => {})
        .finally(() => { liveRefreshInFlight = false; });
    }, LIVE_REFRESH_INTERVAL_MS);
  }

  function stopLiveRefresh() {
    if (liveRefreshTimer) clearInterval(liveRefreshTimer);
    liveRefreshTimer = null;
    liveRefreshInFlight = false;
  }

  function checkGeneratingPoll() {
    if (!convObservedRoot?.isConnected) attachConversationObserver();
    if (!isDockOpen() || document.hidden) {
      lastGenerating = false;
      if (liveRefreshTimer) stopLiveRefresh();
      return;
    }
    const now = isGenerating();
    if (now === lastGenerating) return;
    lastGenerating = now;
    if (now) {
      showGeneratingStatus();
      startLiveRefresh();
    } else {
      stopLiveRefresh();
      clearStatus();
      if (generationAnimatePending) {
        canAnimateCards = true;
        generationAnimatePending = false;
      }
      void refreshIndexOnce('generation_done');
    }
  }

  function startDockPollers() {
    if (!rightRailPoller) rightRailPoller = setInterval(pollRightRail, 1200);
    if (!generatingPoller) generatingPoller = setInterval(checkGeneratingPoll, 400);
  }

  function stopDockPollers() {
    if (rightRailPoller) clearInterval(rightRailPoller);
    rightRailPoller = null;
    if (generatingPoller) clearInterval(generatingPoller);
    generatingPoller = null;
    lastGenerating = false;
    stopLiveRefresh();
  }

  function syncDockPollers() {
    if (isEnabled && isDockOpen() && !document.hidden) startDockPollers();
    else stopDockPollers();
  }

  // ===== Init =====
  function init() {
    setupThemeTracking();
    setupHeaderTracking();
    initDockOnce();
    setupGeminiShiftTargets();
    setTimeout(setupGeminiShiftTargets, 600);

    loadSettings()
      .then((settings) => {
        applySettings(settings);
        if (isDockOpen()) startIndexRetryFlow('init_open', 0);
      })
      .catch(() => {});

    scheduleDecorate();
    attachConversationObserver();

    startRouteWatchers();
    hookSubmitEvents();

    updateRightRailShift();
    const handleResize = () => {
      scheduleRightRailUpdate();
      scheduleGeminiShiftScan();
      scheduleToastReposition();
    };
    window.addEventListener('resize', handleResize, { passive: true });
    document.addEventListener('visibilitychange', syncDockPollers);
    syncDockPollers();

    // 初期生成は設定適用後に行う
  }

  try {
    chrome?.runtime?.onMessage?.addListener((msg, _sender, sendResponse) => {
      if (msg?.type === 'ci_update_settings') {
        applySettings(msg.settings || {});
        sendResponse?.({ ok: true });
        return true;
      }
      if (msg?.type === 'ci_get_theme') {
        const theme = detectTheme();
        sendResponse?.({ ok: true, theme });
        return true;
      }
      return false;
    });
  } catch {}

  Promise.resolve().then(init).catch(() => {});
})();
