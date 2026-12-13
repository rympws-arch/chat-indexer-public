const DEFAULT_SETTINGS = globalThis.CISettings.DEFAULTS;

function el(id) { return document.getElementById(id); }

const ui = {
  edgeWidth: el('edgeWidth'),
  edgeWidthVal: el('edgeWidthVal'),
  edgePad: el('edgePad'),
  edgePadVal: el('edgePadVal'),
  enabled: el('enabled'),
  showStatus: el('showStatus'),
  notionProfiles: el('notionProfiles'),
  notionAdd: el('notionAdd'),
  notionStatus: el('notionStatus'),
  reset: el('reset')
};

const t = (key, substitutions) => {
  try {
    if (chrome?.i18n?.getMessage) {
      const msg = chrome.i18n.getMessage(key, substitutions);
      if (msg) return msg;
    }
  } catch {}
  return key;
};

function applyI18n() {
  const uiLang = chrome?.i18n?.getUILanguage?.();
  if (uiLang) {
    document.documentElement.lang = uiLang;
  }
  const uiDir = chrome?.i18n?.getMessage?.('@@bidi_dir');
  if (uiDir) {
    document.documentElement.dir = uiDir;
  }
  document.title = t('panel_title');
  const setText = (id, key) => {
    const el = document.getElementById(id);
    if (el) el.textContent = t(key);
  };
  const setTextOptional = (id, key) => {
    const el = document.getElementById(id);
    if (!el) return;
    const msg = t(key);
    if (!msg || msg === key) {
      el.textContent = '';
      el.style.display = 'none';
      return;
    }
    el.style.display = '';
    el.textContent = msg;
  };
  setText('title', 'panel_title');
  setText('labelDisplayGroup', 'panel_display_group');
  setText('labelEdgeWidth', 'panel_edge_width');
  setText('labelEdgePad', 'panel_edge_pad');
  setText('labelEnabled', 'panel_enabled');
  setText('labelShowStatus', 'panel_show_status');
  setText('labelNotion', 'panel_notion_title');
  setText('labelNotionProfiles', 'panel_notion_profiles');
  setTextOptional('notionHelp', 'panel_notion_help');
  setText('notionAdd', 'panel_notion_add_profile');
  setText('notionGuideTitle', 'panel_notion_guide_title');
  setText('notionGuideStep1', 'panel_notion_guide_step1');
  setText('notionGuideStep2Link', 'panel_notion_guide_step2');
  setText('notionGuideStep3', 'panel_notion_guide_step3');
  setText('notionGuideStep4', 'panel_notion_guide_step4');
  setText('notionGuideAlt', 'panel_notion_guide_alt');
  setText('notionGuideHelp', 'panel_notion_guide_help');
  setText('reset', 'panel_reset');
  if (ui.reset) ui.reset.title = ui.reset.textContent;
  setText('donate', 'panel_donate');
}

function setNotionStatus(text, kind = '') {
  if (!ui.notionStatus) return;
  ui.notionStatus.textContent = text || '';
  if (kind) ui.notionStatus.dataset.kind = kind;
  else delete ui.notionStatus.dataset.kind;
}

// M3 slider: paint the active part of the track up to the thumb.
function paintRange(input) {
  if (!input) return;
  const min = Number(input.min) || 0;
  const max = Number(input.max) || 100;
  const pct = max > min ? ((Number(input.value) - min) / (max - min)) * 100 : 0;
  input.style.setProperty('--p', `${pct}%`);
}

let notionCheckTimer = null;
let notionCheckSeq = 0;
let notionCheckActiveSeq = 0;

function clearNotionCheckTimer() {
  if (notionCheckTimer) {
    clearTimeout(notionCheckTimer);
    notionCheckTimer = null;
  }
}

function createProfileId() {
  return `p_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
}

function normalizeProfiles(settings) {
  const profiles = Array.isArray(settings.notionProfiles) ? settings.notionProfiles : [];
  const activeId = settings.notionActiveProfileId || '';
  if (profiles.length) {
    const resolvedActive = profiles.find(p => p.id === activeId) ? activeId : profiles[0].id;
    return { profiles, activeId: resolvedActive };
  }
  const legacyToken = settings.notionToken || '';
  const legacyDb = settings.notionDatabaseId || '';
  const profile = {
    id: createProfileId(),
    name: t('panel_notion_profile_default'),
    token: legacyToken,
    databaseId: legacyDb,
    databaseTitle: settings.notionDatabaseTitle || ''
  };
  return { profiles: [profile], activeId: profile.id };
}

function getActiveProfile(profiles, activeId) {
  if (!Array.isArray(profiles) || profiles.length === 0) return null;
  return profiles.find(p => p.id === activeId) || profiles[0] || null;
}

function hasProfileConfig(profile) {
  if (!profile) return false;
  return !!(String(profile.token || '').trim() && String(profile.databaseId || '').trim());
}

function resolveActiveProfile(profiles, activeId) {
  const active = getActiveProfile(profiles, activeId);
  if (hasProfileConfig(active)) return active;
  const filled = Array.isArray(profiles) ? profiles.find(hasProfileConfig) : null;
  return filled || active || (profiles && profiles[0]) || null;
}

function shouldAutoCheck(profiles, activeId) {
  const active = resolveActiveProfile(profiles, activeId);
  if (!active) return false;
  return !!(String(active.token || '').trim() && String(active.databaseId || '').trim());
}

function scheduleNotionCheck(profiles, activeId) {
  clearNotionCheckTimer();
  if (!shouldAutoCheck(profiles, activeId)) {
    setNotionStatus('');
    return;
  }
  const seq = ++notionCheckSeq;
  notionCheckTimer = setTimeout(() => {
    notionCheckActiveSeq = seq;
    checkNotionConnection(seq);
  }, 600);
}

function updateActiveProfileUI(activeId) {
  if (!ui.notionProfiles) return;
  const cards = Array.from(ui.notionProfiles.querySelectorAll('.profile-card'));
  cards.forEach((card) => {
    const isActive = card.dataset.profileId === activeId;
    card.classList.toggle('is-active', isActive);
    const radio = card.querySelector('.profile-radio');
    if (radio) radio.checked = isActive;
    const activeLabel = card.querySelector('.profile-active');
    if (activeLabel) activeLabel.textContent = isActive ? t('panel_notion_active') : '';
  });
}

function setProfileTitle(card, title) {
  if (!card) return;
  const text = title ? t('panel_notion_db_title', [title]) : t('panel_notion_db_title_empty');
  const label = card.querySelector('.profile-title');
  if (label) label.textContent = text;
  card.dataset.notionTitle = title || '';
}

function captureEditState() {
  if (!ui.notionProfiles) return new Map();
  const map = new Map();
  ui.notionProfiles.querySelectorAll('.profile-card').forEach((card) => {
    map.set(card.dataset.profileId || '', card.classList.contains('is-editing'));
  });
  return map;
}

function formatTokenSummary(token) {
  const raw = String(token || '').trim();
  if (!raw) return '—';
  const tail = raw.slice(-4);
  return `••••${tail}`;
}

function formatDbSummary(db, title) {
  const raw = String(db || '').trim();
  const id = normalizeNotionDatabaseId(raw) || (raw.length > 14 ? `${raw.slice(0, 6)}…${raw.slice(-4)}` : raw);
  const label = title ? `${title} (${id || '—'})` : (id || '—');
  return label;
}

function setCardEditing(card, editing) {
  if (!card) return;
  card.classList.toggle('is-editing', !!editing);
  const disabled = !editing;
  card.querySelectorAll('.profile-name, .profile-token, .profile-db').forEach((el) => {
    if (el) el.disabled = disabled;
  });
}

function updateProfileSummary(card, { token, databaseId, databaseTitle }) {
  if (!card) return;
  const tokenEl = card.querySelector('.profile-summary-token');
  const dbEl = card.querySelector('.profile-summary-db');
  if (tokenEl) tokenEl.textContent = formatTokenSummary(token);
  if (dbEl) dbEl.textContent = formatDbSummary(databaseId, databaseTitle || card.dataset.notionTitle || '');
}

function readProfilesFromUI() {
  if (!ui.notionProfiles) return { profiles: [], activeId: '' };
  const cards = Array.from(ui.notionProfiles.querySelectorAll('.profile-card'));
  const profiles = cards.map((card) => ({
    id: card.dataset.profileId || createProfileId(),
    name: card.querySelector('.profile-name')?.value || '',
    token: card.querySelector('.profile-token')?.value || '',
    databaseId: card.querySelector('.profile-db')?.value || '',
    databaseTitle: card.dataset.notionTitle || ''
  }));
  const activeCard = cards.find(card => card.querySelector('.profile-radio')?.checked)
    || cards.find(card => card.classList.contains('is-active'));
  const activeId = activeCard?.dataset?.profileId || profiles[0]?.id || '';
  return { profiles, activeId };
}

function sanitizeProfiles(profiles) {
  if (!Array.isArray(profiles)) return [];
  const seen = new Set();
  const sanitized = [];
  profiles.forEach((p) => {
    const token = String(p?.token || '').trim();
    const databaseId = String(p?.databaseId || '').trim();
    if (!token && !databaseId) return;
    const id = String(p?.id || '').trim() || createProfileId();
    if (seen.has(id)) return;
    seen.add(id);
    sanitized.push({
      id,
      name: String(p?.name || '').trim(),
      token,
      databaseId,
      databaseTitle: String(p?.databaseTitle || '').trim()
    });
  });
  return sanitized;
}

function renderProfiles(profiles, activeId) {
  if (!ui.notionProfiles) return;
  const editState = captureEditState();
  ui.notionProfiles.innerHTML = '';
  profiles.forEach((profile) => {
    const card = document.createElement('div');
    card.className = 'profile-card';
    card.dataset.profileId = profile.id;
    if (profile.id === activeId) card.classList.add('is-active');
    const isFilled = !!(String(profile.token || '').trim() && String(profile.databaseId || '').trim());
    const editing = editState.has(profile.id) ? editState.get(profile.id) : !isFilled;

    const head = document.createElement('div');
    head.className = 'row profile-head';

    const left = document.createElement('div');
    left.className = 'row profile-left';

    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'ci-notion-active';
    radio.className = 'profile-radio';
    radio.checked = profile.id === activeId;
    radio.setAttribute('aria-label', t('panel_notion_use'));
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      const tokenVal = tokenInput.value.trim();
      const dbVal = dbInput.value.trim();
      if (!tokenVal || !dbVal) {
        setCardEditing(card, true);
        editBtn.textContent = t('panel_notion_done');
        setNotionStatus(t('panel_notion_check_missing'));
      }
      updateActiveProfileUI(profile.id);
      applyAndSave({ renderProfiles: false });
      const { profiles: current, activeId: currentActive } = readProfilesFromUI();
      scheduleNotionCheck(current, currentActive);
    });

    const nameInput = document.createElement('input');
    nameInput.className = 'profile-name';
    nameInput.type = 'text';
    nameInput.placeholder = t('panel_notion_profile_placeholder');
    nameInput.value = profile.name || '';
    const handleProfileChange = (e) => {
      applyAndSave({ renderProfiles: false, debounceSave: e?.type === 'input' });
    };
    nameInput.addEventListener('input', handleProfileChange);
    nameInput.addEventListener('change', handleProfileChange);

    const nameText = document.createElement('div');
    nameText.className = 'profile-name-text';
    nameText.textContent = profile.name || t('panel_notion_profile_default');

    const actions = document.createElement('div');
    actions.className = 'profile-actions';

    const activeLabel = document.createElement('span');
    activeLabel.className = 'profile-active with-icon';
    activeLabel.textContent = profile.id === activeId ? t('panel_notion_active') : '';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'profile-edit';
    editBtn.textContent = editing ? t('panel_notion_done') : t('panel_notion_edit');
    editBtn.addEventListener('click', () => {
      const nextEditing = !card.classList.contains('is-editing');
      setCardEditing(card, nextEditing);
      editBtn.textContent = nextEditing ? t('panel_notion_done') : t('panel_notion_edit');
      nameText.textContent = nameInput.value || t('panel_notion_profile_default');
      updateProfileSummary(card, {
        token: tokenInput.value,
        databaseId: dbInput.value,
        databaseTitle: card.dataset.notionTitle || ''
      });
      if (!nextEditing) {
        applyAndSave({ renderProfiles: false });
        const { profiles: current, activeId: currentActive } = readProfilesFromUI();
        scheduleNotionCheck(current, currentActive);
      }
    });

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'profile-remove';
    removeBtn.textContent = t('panel_notion_remove');
    removeBtn.addEventListener('click', () => {
      const { profiles: current, activeId: currentActive } = readProfilesFromUI();
      const next = current.filter(p => p.id !== profile.id);
      const fallback = next[0] || {
        id: createProfileId(),
        name: '',
        token: '',
        databaseId: '',
        databaseTitle: ''
      };
      const nextProfiles = next.length ? next : [fallback];
      const nextActive = profile.id === currentActive ? nextProfiles[0].id : currentActive;
      renderProfiles(nextProfiles, nextActive);
      applyAndSave({ renderProfiles: false });
      scheduleNotionCheck(nextProfiles, nextActive);
    });

    actions.appendChild(activeLabel);
    actions.appendChild(editBtn);
    actions.appendChild(removeBtn);
    left.appendChild(radio);
    left.appendChild(nameInput);
    left.appendChild(nameText);
    head.appendChild(left);
    head.appendChild(actions);

    const stack = document.createElement('div');
    stack.className = 'input-stack profile-fields';

    const tokenLabel = document.createElement('div');
    tokenLabel.className = 'label';
    tokenLabel.textContent = t('panel_notion_token');
    const tokenInput = document.createElement('input');
    tokenInput.className = 'profile-token';
    tokenInput.type = 'password';
    tokenInput.autocomplete = 'off';
    tokenInput.value = profile.token || '';
    const handleTokenChange = (e) => {
      setProfileTitle(card, '');
      updateActiveProfileUI(profile.id);
      applyAndSave({ renderProfiles: false, debounceSave: e?.type === 'input' });
      const { profiles: current, activeId: currentActive } = readProfilesFromUI();
      scheduleNotionCheck(current, currentActive);
    };
    tokenInput.addEventListener('input', handleTokenChange);
    tokenInput.addEventListener('change', handleTokenChange);

    const dbLabel = document.createElement('div');
    dbLabel.className = 'label';
    dbLabel.textContent = t('panel_notion_database');
    const dbInput = document.createElement('input');
    dbInput.className = 'profile-db';
    dbInput.type = 'text';
    dbInput.autocomplete = 'off';
    dbInput.value = profile.databaseId || '';
    const handleDbChange = (e) => {
      setProfileTitle(card, '');
      updateActiveProfileUI(profile.id);
      applyAndSave({ renderProfiles: false, debounceSave: e?.type === 'input' });
      const { profiles: current, activeId: currentActive } = readProfilesFromUI();
      scheduleNotionCheck(current, currentActive);
    };
    dbInput.addEventListener('input', handleDbChange);
    dbInput.addEventListener('change', handleDbChange);

    const titleLabel = document.createElement('div');
    titleLabel.className = 'help profile-title';
    setProfileTitle(card, profile.databaseTitle || '');

    stack.appendChild(tokenLabel);
    stack.appendChild(tokenInput);
    stack.appendChild(dbLabel);
    stack.appendChild(dbInput);
    stack.appendChild(titleLabel);

    const summary = document.createElement('div');
    summary.className = 'profile-summary';
    const summaryToken = document.createElement('div');
    summaryToken.className = 'profile-summary-token';
    const summaryDb = document.createElement('div');
    summaryDb.className = 'profile-summary-db';
    summary.appendChild(summaryToken);
    summary.appendChild(summaryDb);

    card.appendChild(head);
    card.appendChild(summary);
    card.appendChild(stack);
    ui.notionProfiles.appendChild(card);

    setCardEditing(card, editing);
    updateProfileSummary(card, {
      token: profile.token,
      databaseId: profile.databaseId,
      databaseTitle: profile.databaseTitle
    });
    editBtn.textContent = card.classList.contains('is-editing')
      ? t('panel_notion_done')
      : t('panel_notion_edit');
  });
}

function normalizeNotionDatabaseId(input) {
  const raw = (input || '').trim();
  if (!raw) return '';
  const dashed = raw.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  if (dashed) return dashed[0].replace(/-/g, '').toLowerCase();
  const idMatch = raw.match(/[0-9a-fA-F]{32}/);
  if (idMatch) return idMatch[0].toLowerCase();
  return '';
}

function extractNotionTitle(database) {
  const title = Array.isArray(database?.title) ? database.title : [];
  const text = title.map(t => t?.plain_text || '').join('').trim();
  return text;
}

async function checkNotionConnection(seq = 0) {
  const { profiles, activeId } = readProfilesFromUI();
  const active = resolveActiveProfile(profiles, activeId);
  const effectiveActiveId = active?.id || activeId;
  const token = (active?.token || '').trim();
  const input = (active?.databaseId || '').trim();
  if (!token || !input) {
    setNotionStatus(t('panel_notion_check_missing'));
    return;
  }
  const databaseId = normalizeNotionDatabaseId(input);
  if (!databaseId) {
    setNotionStatus(t('panel_notion_check_invalid'), 'error');
    return;
  }
  setNotionStatus(t('panel_notion_checking'));
  if (!chrome?.runtime?.sendMessage) {
    setNotionStatus(t('panel_notion_check_failed'), 'error');
    return;
  }
  chrome.runtime.sendMessage({
    type: 'ci_notion_get_database',
    token,
    databaseId
  }, (res) => {
    const runtimeErr = chrome.runtime?.lastError?.message || '';
    if (seq && seq !== notionCheckActiveSeq) return;
    if (runtimeErr || !res?.ok) {
      setNotionStatus(t('panel_notion_check_failed'), 'error');
      return;
    }
    const title = extractNotionTitle(res.database) || databaseId.slice(0, 8);
    const escapedId = globalThis.CSS?.escape ? CSS.escape(effectiveActiveId) : String(effectiveActiveId).replace(/["\\]/g, '');
    const card = ui.notionProfiles?.querySelector(`.profile-card[data-profile-id="${escapedId}"]`);
    if (card) {
      setProfileTitle(card, title);
      updateProfileSummary(card, {
        token: card.querySelector('.profile-token')?.value || '',
        databaseId: card.querySelector('.profile-db')?.value || '',
        databaseTitle: title
      });
      applyAndSave({ renderProfiles: false });
    }
    updateActiveProfileUI(effectiveActiveId);
    // Set after applyAndSave(), which clears the status line synchronously.
    setNotionStatus(t('panel_notion_check_ok', [title]), 'ok');
  });
}

function loadSettings() {
  return globalThis.CISettings.load();
}

// storage.sync allows only ~120 writes/minute, so slider drags must not write on every tick.
const SAVE_DEBOUNCE_MS = 400;
let saveTimer = null;
let pendingSave = null;

function flushPendingSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  const next = pendingSave;
  pendingSave = null;
  return next ? globalThis.CISettings.save(next) : Promise.resolve();
}

function saveSettings(settings, { immediate = true } = {}) {
  pendingSave = settings;
  if (immediate) return flushPendingSave();
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { void flushPendingSave(); }, SAVE_DEBOUNCE_MS);
  return Promise.resolve();
}

const CHAT_URLS = [
  'https://chatgpt.com/*',
  'https://chat.openai.com/*',
  'https://gemini.google.com/*',
  'https://bard.google.com/*',
  'https://claude.ai/*'
];

async function queryTabs(query) {
  if (!chrome?.tabs?.query) return [];
  try {
    return await chrome.tabs.query(query);
  } catch {
    return [];
  }
}

async function findBestTab() {
  const isChatTab = (url) =>
    typeof url === 'string' &&
    (url.includes('chatgpt.com') ||
      url.includes('chat.openai.com') ||
      url.includes('gemini.google.com') ||
      url.includes('bard.google.com') ||
      url.includes('claude.ai'));
  const [active] = await queryTabs({ active: true, currentWindow: true });
  if (active?.id && isChatTab(active.url)) return active;
  const chatTabs = await queryTabs({ url: CHAT_URLS });
  if (active?.id) {
    const match = chatTabs.find((tab) => tab.id === active.id);
    if (match) return match;
  }
  if (active?.windowId) {
    const sameWindow = chatTabs.find((tab) => tab.windowId === active.windowId);
    if (sameWindow) return sameWindow;
  }
  if (chatTabs.length) return chatTabs[0];
  return active || null;
}

async function sendSettingsToTab(settings) {
  const chatTabs = await queryTabs({ url: CHAT_URLS });
  const targets = chatTabs.length ? chatTabs : await queryTabs({ active: true, currentWindow: true });
  const seen = new Set();
  for (const tab of targets) {
    if (!tab?.id || seen.has(tab.id)) continue;
    seen.add(tab.id);
    try {
      await chrome.tabs.sendMessage(tab.id, { type: 'ci_update_settings', settings });
    } catch {}
  }
}

async function applyThemeFromTab() {
  const tab = await findBestTab();
  if (!tab?.id) return;
  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: 'ci_get_theme' });
    if (res?.ok && (res.theme === 'dark' || res.theme === 'light')) {
      document.documentElement.dataset.ciTheme = res.theme;
    }
  } catch {}
}

function applyThemeFallback() {
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.ciTheme = prefersDark ? 'dark' : 'light';
}

function reflectUI(settings) {
  const { profiles, activeId } = normalizeProfiles(settings);
  const effective = resolveActiveProfile(profiles, activeId);
  const effectiveId = effective?.id || activeId;
  ui.edgeWidth.value = settings.edgeWidthMult;
  ui.edgeWidthVal.textContent = settings.edgeWidthMult.toFixed(1) + 'x';
  ui.edgePad.value = settings.edgeVerticalPad;
  ui.edgePadVal.textContent = settings.edgeVerticalPad + '%';
  paintRange(ui.edgeWidth);
  paintRange(ui.edgePad);
  ui.enabled.checked = settings.enabled !== false;
  ui.showStatus.checked = settings.showStatus === true;
  renderProfiles(profiles, effectiveId);
}

function readUI() {
  const { profiles, activeId } = readProfilesFromUI();
  const trimmedProfiles = sanitizeProfiles(profiles);
  const active = resolveActiveProfile(trimmedProfiles, activeId);
  const effectiveActiveId = active?.id || activeId;
  return {
    edgeWidthMult: Number(ui.edgeWidth.value),
    edgeVerticalPad: Number(ui.edgePad.value),
    enabled: ui.enabled.checked,
    showStatus: ui.showStatus.checked,
    notionToken: (active?.token || '').trim(),
    notionDatabaseId: (active?.databaseId || '').trim(),
    notionProfiles: trimmedProfiles,
    notionActiveProfileId: effectiveActiveId
  };
}

async function applyAndSave(options = {}) {
  const { renderProfiles = true, debounceSave = false, clearStatus = true } = options;
  const settings = readUI();
  if (renderProfiles) reflectUI(settings);
  else updateActiveProfileUI(settings.notionActiveProfileId);
  if (clearStatus) setNotionStatus('');
  await saveSettings(settings, { immediate: !debounceSave });
  await sendSettingsToTab(settings);
}

async function init() {
  applyThemeFallback();
  await applyThemeFromTab();

  const settings = await loadSettings();
  reflectUI(settings);
  applyI18n();
  {
    const { profiles, activeId } = readProfilesFromUI();
    scheduleNotionCheck(profiles, activeId);
  }

  // Sliders preview live in open tabs; the storage write is debounced.
  const syncSliderDisplay = (target) => {
    paintRange(target);
    if (target === ui.edgeWidth) ui.edgeWidthVal.textContent = Number(ui.edgeWidth.value).toFixed(1) + 'x';
    if (target === ui.edgePad) ui.edgePadVal.textContent = ui.edgePad.value + '%';
  };
  const onSliderInput = (e) => {
    syncSliderDisplay(e?.target);
    void applyAndSave({ renderProfiles: false, debounceSave: true, clearStatus: false });
  };
  const onSliderChange = (e) => {
    syncSliderDisplay(e?.target);
    void applyAndSave({ renderProfiles: false, clearStatus: false });
  };
  ui.edgeWidth.addEventListener('input', onSliderInput);
  ui.edgePad.addEventListener('input', onSliderInput);
  ui.edgeWidth.addEventListener('change', onSliderChange);
  ui.edgePad.addEventListener('change', onSliderChange);
  ui.enabled.addEventListener('change', () => { void applyAndSave({ renderProfiles: false, clearStatus: false }); });
  ui.showStatus.addEventListener('change', () => { void applyAndSave({ renderProfiles: false, clearStatus: false }); });
  if (ui.notionAdd) {
    ui.notionAdd.addEventListener('click', () => {
      const { profiles, activeId } = readProfilesFromUI();
      const next = profiles.concat({
        id: createProfileId(),
        name: '',
        token: '',
        databaseId: '',
        databaseTitle: ''
      });
      renderProfiles(next, activeId || next[0].id);
      void applyAndSave({ renderProfiles: false });
      scheduleNotionCheck(next, activeId || next[0].id);
    });
  }
  ui.reset.addEventListener('click', async () => {
    const next = { ...DEFAULT_SETTINGS };
    reflectUI(next);
    setNotionStatus('');
    await saveSettings(next);
    await sendSettingsToTab(next);
  });

  const flushOnHide = () => {
    if (document.visibilityState !== 'hidden') return;
    void applyAndSave({ renderProfiles: false });
  };
  document.addEventListener('visibilitychange', flushOnHide);
  window.addEventListener('pagehide', () => {
    void applyAndSave({ renderProfiles: false });
  });

  await sendSettingsToTab(settings);
}

init().catch(() => {});
