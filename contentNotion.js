(() => {
  'use strict';

  // Suppress extension reload invalidation noise for this content script.
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason;
    const message = String(reason?.message || reason || '');
    if (message.includes('Extension context invalidated')) {
      event.preventDefault();
    }
  });

  if (globalThis.CINotion) return;

  const NOTION_TEXT_LIMIT = 1800;
  const NOTION_BLOCK_LIMIT = 80;
  const NOTION_TITLE_PROP_DEFAULT = 'Name';

  const state = {
    token: '',
    databaseInput: '',
    titlePropCache: '',
    answerPropCache: '',
    answerPropKnown: false,
    titlePropPending: null,
    databaseCache: '',
    hooks: {
      t: (key) => key,
      safeSnippet: (text, limit) => String(text || '').slice(0, Number(limit) || 0),
      showStatus: null,
      showToast: null,
      openSettingsPanel: null,
      closeSettingsPanel: null,
      refreshConfig: null,
      getAutoSettingsOpen: () => false
    }
  };

  const setHooks = (hooks = {}) => {
    if (typeof hooks.t === 'function') state.hooks.t = hooks.t;
    if (typeof hooks.safeSnippet === 'function') state.hooks.safeSnippet = hooks.safeSnippet;
    if (typeof hooks.showStatus === 'function') state.hooks.showStatus = hooks.showStatus;
    if (typeof hooks.showToast === 'function') state.hooks.showToast = hooks.showToast;
    if (typeof hooks.openSettingsPanel === 'function') state.hooks.openSettingsPanel = hooks.openSettingsPanel;
    if (typeof hooks.closeSettingsPanel === 'function') state.hooks.closeSettingsPanel = hooks.closeSettingsPanel;
    if (typeof hooks.refreshConfig === 'function') state.hooks.refreshConfig = hooks.refreshConfig;
    if (typeof hooks.getAutoSettingsOpen === 'function') state.hooks.getAutoSettingsOpen = hooks.getAutoSettingsOpen;
  };

  const t = (key, substitutions) => {
    try {
      return state.hooks.t ? state.hooks.t(key, substitutions) : key;
    } catch {
      return key;
    }
  };

  const safeSnippet = (text, limit) => {
    try {
      return state.hooks.safeSnippet ? state.hooks.safeSnippet(text, limit) : String(text || '').slice(0, limit);
    } catch {
      return String(text || '').slice(0, limit);
    }
  };

  const callHook = (fn, ...args) => {
    if (typeof fn === 'function') return fn(...args);
    return undefined;
  };

  const setConfig = ({ token = '', databaseId = '' } = {}) => {
    state.token = String(token || '').trim();
    state.databaseInput = String(databaseId || '').trim();
    resetNotionCache();
  };

  const resetNotionCache = () => {
    state.titlePropCache = '';
    state.answerPropCache = '';
    state.answerPropKnown = false;
    state.titlePropPending = null;
    state.databaseCache = '';
  };

  const normalizeNotionDatabaseId = (input) => {
    const raw = String(input || '').trim();
    if (!raw) return '';
    const dashed = raw.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    if (dashed) return dashed[0].replace(/-/g, '').toLowerCase();
    const hex = raw.match(/[0-9a-f]{32}/i);
    if (hex) return hex[0].toLowerCase();
    return '';
  };

  const loadSettings = () => {
    if (globalThis.CISettings?.load) return globalThis.CISettings.load();
    return Promise.resolve(null);
  };

  const hasConfig = (profile) =>
    !!(String(profile?.token || '').trim() && String(profile?.databaseId || '').trim());

  const resolveNotionConfigFromSettings = (settings) => {
    if (!settings) return { token: '', databaseId: '' };
    const profiles = Array.isArray(settings.notionProfiles) ? settings.notionProfiles : [];
    const activeId = settings.notionActiveProfileId || '';
    let active = profiles.find((p) => p.id === activeId) || profiles[0] || null;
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
  };

  const refreshConfigFromStorage = async () => {
    try {
      const settings = await loadSettings();
      if (!settings) return null;
      const config = resolveNotionConfigFromSettings(settings);
      setConfig(config);
      return config;
    } catch {
      return null;
    }
  };

  const buildSaveTitle = (groupNo, questionText) => {
    const snippet = safeSnippet(questionText || '', 80) || '(no text)';
    return `Q${groupNo}. ${snippet}`;
  };

  const makeNotionText = (content) => ({ type: 'text', text: { content } });
  const makeNotionParagraph = (content) => ({
    object: 'block',
    type: 'paragraph',
    paragraph: { rich_text: [makeNotionText(content)] }
  });
  const makeNotionHeadingLevel = (level, content) => {
    const key = level === 1 ? 'heading_1' : (level === 2 ? 'heading_2' : 'heading_3');
    return {
      object: 'block',
      type: key,
      [key]: { rich_text: [makeNotionText(content)] }
    };
  };
  const makeNotionHeading = (content) => makeNotionHeadingLevel(2, content);
  const makeNotionBullet = (content) => ({
    object: 'block',
    type: 'bulleted_list_item',
    bulleted_list_item: { rich_text: [makeNotionText(content)] }
  });
  const makeNotionNumbered = (content) => ({
    object: 'block',
    type: 'numbered_list_item',
    numbered_list_item: { rich_text: [makeNotionText(content)] }
  });
  const makeNotionQuote = (content) => ({
    object: 'block',
    type: 'quote',
    quote: { rich_text: [makeNotionText(content)] }
  });
  const makeNotionCode = (content) => ({
    object: 'block',
    type: 'code',
    code: { rich_text: [makeNotionText(content)], language: 'plain text' }
  });

  const pushNotionTextBlocks = (text, blocks, limit) => {
    if (!text || blocks.length >= limit) return;
    const parts = String(text).split(/\n{2,}/).map(s => s.trim()).filter(Boolean);
    for (const part of parts) {
      let remaining = part;
      while (remaining.length) {
        if (blocks.length >= limit) return;
        const chunk = remaining.slice(0, NOTION_TEXT_LIMIT);
        blocks.push(makeNotionParagraph(chunk));
        remaining = remaining.slice(NOTION_TEXT_LIMIT);
      }
    }
  };

  const pushNotionInlineBlocks = (text, makeBlock, blocks, limit) => {
    if (!text || blocks.length >= limit) return;
    let remaining = String(text || '').trim();
    if (!remaining) return;
    while (remaining.length) {
      if (blocks.length >= limit) return;
      const chunk = remaining.slice(0, NOTION_TEXT_LIMIT);
      blocks.push(makeBlock(chunk));
      remaining = remaining.slice(NOTION_TEXT_LIMIT);
    }
  };

  const escapeSelector = (id) => {
    try {
      if (globalThis.CSS?.escape) return CSS.escape(id);
      return String(id || '').replace(/["\\]/g, '');
    } catch {
      return String(id || '');
    }
  };

  const findMessageRoot = (msgEl) => {
    if (!msgEl?.querySelector) return msgEl;
    return msgEl.querySelector(
      '[data-assistant-markdown-root], [data-assistant-markdown], [data-user-message-copy], [data-user-message-bubble], section[aria-label="DIL content"], .markdown, .prose, .message-content, .markdown-main-panel, .standard-markdown, .response-container'
    ) || msgEl;
  };

  const extractListItemOwnText = (li) => {
    const parts = [];
    const walk = (node) => {
      for (const child of node.childNodes || []) {
        if (child.nodeType === 3) {
          parts.push(child.nodeValue || '');
        } else if (child.nodeType === 1) {
          const tag = child.tagName.toUpperCase();
          if (tag === 'UL' || tag === 'OL' || tag === 'PRE' || tag === 'BLOCKQUOTE') continue;
          walk(child);
        }
      }
    };
    walk(li);
    return parts.join('').replace(/\s+/g, ' ').trim();
  };

  const buildBlocksFromDom = (messageId, blocks, limit) => {
    if (!messageId || !document?.querySelector) return false;
    const msgEl = document.querySelector(`[data-ci-msg-id="${escapeSelector(messageId)}"]`);
    if (!msgEl) return false;
    const root = findMessageRoot(msgEl);
    if (!root) return false;
    const nodes = Array.from(root.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,pre,blockquote'));
    let added = false;
    for (const node of nodes) {
      if (blocks.length >= limit) break;
      if (!node?.textContent) continue;
      if (node.parentElement?.closest('blockquote, pre')) continue;
      const tag = node.tagName.toUpperCase();
      if (tag === 'P' && node.closest('li')) continue;
      const text = tag === 'LI' ? extractListItemOwnText(node) : node.textContent.trim();
      if (!text) continue;
      if (tag === 'H1' || tag === 'H2' || tag === 'H3' || tag === 'H4' || tag === 'H5' || tag === 'H6') {
        const level = tag === 'H1' ? 1 : (tag === 'H2' ? 2 : 3);
        pushNotionInlineBlocks(text, (c) => makeNotionHeadingLevel(level, c), blocks, limit);
        added = true;
        continue;
      }
      if (tag === 'LI') {
        const listParent = node.parentElement;
        const isNumbered = listParent ? listParent.tagName.toUpperCase() === 'OL' : !!node.closest('ol');
        pushNotionInlineBlocks(text, isNumbered ? makeNotionNumbered : makeNotionBullet, blocks, limit);
        added = true;
        continue;
      }
      if (tag === 'PRE') {
        pushNotionInlineBlocks(text, makeNotionCode, blocks, limit);
        added = true;
        continue;
      }
      if (tag === 'BLOCKQUOTE') {
        pushNotionInlineBlocks(text, makeNotionQuote, blocks, limit);
        added = true;
        continue;
      }
      pushNotionInlineBlocks(text, makeNotionParagraph, blocks, limit);
      added = true;
    }
    return added;
  };

  const pushMarkdownBlocks = (text, blocks, limit) => {
    if (!text || blocks.length >= limit) return;
    const lines = String(text).split(/\r?\n/);
    let buffer = [];
    let inCode = false;
    let codeBuffer = [];
    const flush = () => {
      const content = buffer.join('\n').trim();
      buffer = [];
      if (!content) return;
      pushNotionInlineBlocks(content, makeNotionParagraph, blocks, limit);
    };
    const flushCode = () => {
      const content = codeBuffer.join('\n');
      codeBuffer = [];
      if (!content.trim()) return;
      pushNotionInlineBlocks(content, makeNotionCode, blocks, limit);
    };
    for (const line of lines) {
      const fence = line.trim().match(/^```/);
      if (fence) {
        if (inCode) {
          inCode = false;
          flushCode();
        } else {
          flush();
          inCode = true;
        }
        continue;
      }
      if (inCode) {
        codeBuffer.push(line);
        continue;
      }
      const headingMatch = line.match(/^(#{1,6})\s+(.*)$/);
      if (headingMatch) {
        flush();
        const level = headingMatch[1].length;
        const label = headingMatch[2].trim();
        if (label) {
          pushNotionInlineBlocks(
            label,
            (c) => makeNotionHeadingLevel(level === 1 ? 1 : (level === 2 ? 2 : 3), c),
            blocks,
            limit
          );
        }
        continue;
      }
      const bulletMatch = line.match(/^\s*[-*•]\s+(.*)$/);
      if (bulletMatch) {
        flush();
        const label = bulletMatch[1].trim();
        if (label) pushNotionInlineBlocks(label, makeNotionBullet, blocks, limit);
        continue;
      }
      const numberMatch = line.match(/^\s*\d+\.\s+(.*)$/);
      if (numberMatch) {
        flush();
        const label = numberMatch[1].trim();
        if (label) pushNotionInlineBlocks(label, makeNotionNumbered, blocks, limit);
        continue;
      }
      const quoteMatch = line.match(/^\s*>\s+(.*)$/);
      if (quoteMatch) {
        flush();
        const label = quoteMatch[1].trim();
        if (label) pushNotionInlineBlocks(label, makeNotionQuote, blocks, limit);
        continue;
      }
      if (!line.trim()) {
        flush();
        continue;
      }
      buffer.push(line);
    }
    if (inCode) flushCode();
    flush();
  };

  const buildNotionAnswerText = (assistantTexts) => {
    const parts = assistantTexts.filter(Boolean);
    if (!parts.length) return '';
    const joined = parts.length === 1
      ? parts[0]
      : parts.map((text, idx) => `Answer ${idx + 1}\n${text}`).join('\n\n');
    return joined.length > NOTION_TEXT_LIMIT ? joined.slice(0, NOTION_TEXT_LIMIT) : joined;
  };

  const buildNotionBlocks = (questionText, assistantTexts, context) => {
    const blocks = [];
    const pushBlock = (block) => {
      if (blocks.length >= NOTION_BLOCK_LIMIT) return false;
      blocks.push(block);
      return true;
    };
    if (context?.url) pushBlock(makeNotionParagraph(`URL: ${context.url}`));
    if (context?.title) pushBlock(makeNotionParagraph(`Conversation: ${context.title}`));
    if (pushBlock(makeNotionHeading('Question'))) {
      if (!buildBlocksFromDom(context?.questionId, blocks, NOTION_BLOCK_LIMIT)) {
        pushMarkdownBlocks(questionText || '(no text)', blocks, NOTION_BLOCK_LIMIT);
      }
    }
    assistantTexts.forEach((text, idx) => {
      if (!pushBlock(makeNotionHeading(`Answer ${idx + 1}`))) return;
      const assistantId = context?.assistantIds?.[idx];
      if (!buildBlocksFromDom(assistantId, blocks, NOTION_BLOCK_LIMIT)) {
        pushMarkdownBlocks(text || '(no text)', blocks, NOTION_BLOCK_LIMIT);
      }
    });
    return blocks;
  };

  const safeSendMessage = (payload) => {
    let runtimeId = '';
    try {
      runtimeId = chrome?.runtime?.id || '';
    } catch {
      runtimeId = '';
    }
    if (!chrome?.runtime?.sendMessage) return Promise.resolve({ ok: false, reason: 'no_runtime' });
    if (!runtimeId) return Promise.resolve({ ok: false, reason: 'context_invalidated' });
    try {
      const promise = chrome.runtime.sendMessage(payload);
      if (promise && typeof promise.then === 'function') {
        return promise
          .then((res) => res || { ok: false, reason: 'no_response' })
          .catch((err) => {
            const msg = String(err?.message || err || '').toLowerCase();
            if (msg.includes('context invalidated')) return { ok: false, reason: 'context_invalidated' };
            if (msg.includes('message port closed')) return { ok: false, reason: 'port_closed' };
            return { ok: false, reason: 'exception', error: msg };
          });
      }
    } catch (err) {
      const msg = String(err?.message || err || '').toLowerCase();
      if (msg.includes('context invalidated')) {
        return Promise.resolve({ ok: false, reason: 'context_invalidated' });
      }
      if (msg.includes('message port closed')) {
        return Promise.resolve({ ok: false, reason: 'port_closed' });
      }
      return Promise.resolve({ ok: false, reason: 'exception', error: msg });
    }
    return new Promise((resolve) => {
      try {
        const maybePromise = chrome.runtime.sendMessage(payload, (res) => {
          const err = chrome.runtime?.lastError?.message || '';
          if (err) {
            const msg = err.toLowerCase();
            if (msg.includes('context invalidated')) {
              resolve({ ok: false, reason: 'context_invalidated' });
              return;
            }
            if (msg.includes('message port closed')) {
              resolve({ ok: false, reason: 'port_closed' });
              return;
            }
          }
          resolve(res || { ok: false, reason: 'no_response' });
        });
        if (maybePromise && typeof maybePromise.catch === 'function') {
          maybePromise.catch(() => {
            resolve({ ok: false, reason: 'context_invalidated' });
          });
        }
      } catch (err) {
        const msg = String(err?.message || err || '').toLowerCase();
        if (msg.includes('context invalidated')) {
          resolve({ ok: false, reason: 'context_invalidated' });
          return;
        }
        if (msg.includes('message port closed')) {
          resolve({ ok: false, reason: 'port_closed' });
          return;
        }
        resolve({ ok: false, reason: 'exception', error: msg });
      }
    });
  };

  const sendNotionGetDatabase = (databaseId) => {
    return safeSendMessage({
      type: 'ci_notion_get_database',
      token: state.token,
      databaseId
    });
  };

  const extractNotionTitleProp = (database) => {
    const props = database?.properties;
    if (!props || typeof props !== 'object') return '';
    for (const [name, prop] of Object.entries(props)) {
      if (prop?.type === 'title') return name;
    }
    return '';
  };

  const extractNotionAnswerProp = (database) => {
    const props = database?.properties;
    if (!props || typeof props !== 'object') return '';
    const preferred = [
      'Answer',
      'AI Answer',
      'AI回答',
      '回答',
      'Response',
      'Assistant',
      '回答（AI）',
      '回答 (AI)'
    ];
    for (const name of preferred) {
      if (props[name]?.type === 'rich_text') return name;
    }
    for (const [name, prop] of Object.entries(props)) {
      if (prop?.type === 'rich_text') return name;
    }
    return '';
  };

  const resolveNotionTitleProp = async (databaseId) => {
    if (!databaseId || !state.token) return '';
    if (state.databaseCache === databaseId && state.titlePropCache && state.answerPropKnown) {
      return state.titlePropCache;
    }
    if (state.titlePropPending && state.databaseCache === databaseId) return state.titlePropPending;
    state.databaseCache = databaseId;
    state.titlePropPending = (async () => {
    const res = await sendNotionGetDatabase(databaseId);
      if (!res?.ok) {
        if (res?.reason === 'context_invalidated' || res?.reason === 'port_closed') return null;
        return '';
      }
      const titleProp = extractNotionTitleProp(res.database) || '';
      const answerProp = extractNotionAnswerProp(res.database) || '';
      state.answerPropCache = answerProp;
      state.answerPropKnown = true;
      return titleProp;
    })();
    const resolved = await state.titlePropPending;
    state.titlePropPending = null;
    if (resolved) state.titlePropCache = resolved;
    return resolved;
  };

  const sendNotionSave = (databaseId, titleProp, payload) => {
    return safeSendMessage({
      type: 'ci_notion_save',
      token: state.token,
      databaseId,
      titleProp,
      payload
    });
  };

  const saveGroupCard = async (group, groupNo, context, options = {}) => {
    const { anchorEl = null } = options;
    const questionText = group.userItem.text || group.userItem.snippet || '';
    const assistants = group.assistants
      .filter((item) => item.role === 'assistant')
      .map((item) => ({ id: item.id, text: item.text || item.snippet || '' }));
    const assistantTexts = assistants.map((item) => item.text);
    const title = buildSaveTitle(groupNo, questionText);
    let databaseId = normalizeNotionDatabaseId(state.databaseInput);
    if (!state.token || !databaseId) {
      const refreshed = callHook(state.hooks.refreshConfig);
      if (refreshed && typeof refreshed.then === 'function') {
        try { await refreshed; } catch {}
      }
      databaseId = normalizeNotionDatabaseId(state.databaseInput);
      if (!state.token || !databaseId) {
        await refreshConfigFromStorage();
        databaseId = normalizeNotionDatabaseId(state.databaseInput);
      }
    }
    const missingToken = !state.token;
    const missingDb = !databaseId;
    if (missingToken || missingDb) {
      const missingMsg = missingToken && missingDb
        ? t('status_notion_missing')
        : (missingToken ? t('status_notion_token_missing') : t('status_notion_db_missing'));
      callHook(state.hooks.showStatus, missingMsg, 2000, 'updating');
      callHook(state.hooks.showToast, missingMsg, { kind: 'warn', anchorEl });
      callHook(state.hooks.openSettingsPanel, { mode: 'popup', auto: true });
      return;
    }
    const resolvedTitleProp = await resolveNotionTitleProp(databaseId);
    if (resolvedTitleProp === null) {
      callHook(state.hooks.showToast, t('status_extension_reload'), { kind: 'warn', anchorEl });
      return;
    }
    const titleProp = resolvedTitleProp || NOTION_TITLE_PROP_DEFAULT;
    const answerProp = state.answerPropCache;
    const answerText = answerProp ? buildNotionAnswerText(assistantTexts) : '';
    if (state.answerPropKnown && !answerProp) {
      callHook(state.hooks.showToast, t('status_notion_answer_missing'), { kind: 'warn', anchorEl });
    }
    const blocks = buildNotionBlocks(questionText, assistantTexts, {
      ...context,
      questionId: group.userItem.id,
      assistantIds: assistants.map(item => item.id)
    });
    const res = await sendNotionSave(databaseId, titleProp, { title, blocks, answerProp, answerText });
    if (res?.reason === 'context_invalidated' || res?.reason === 'port_closed') {
      callHook(state.hooks.showToast, t('status_extension_reload'), { kind: 'warn', anchorEl });
      return;
    }
    if (res?.ok) {
      callHook(state.hooks.showStatus, t('status_saved_notion'), 1600, 'updating');
      callHook(state.hooks.showToast, t('status_saved_notion'), { kind: 'success', anchorEl });
      if (state.hooks.getAutoSettingsOpen?.()) {
        callHook(state.hooks.closeSettingsPanel);
      }
      return;
    }
    const errorSuffix = res?.status ? ` (HTTP ${res.status})` : '';
    callHook(state.hooks.showStatus, `${t('status_notion_failed')}${errorSuffix}`, 2000, 'updating');
    callHook(state.hooks.showToast, `${t('status_notion_failed')}${errorSuffix}`, { kind: 'error', anchorEl });
    const status = Number(res?.status);
    const shouldOpen = Number.isFinite(status) ? (status >= 400 && status < 500) : (res?.reason === 'missing_config');
    if (shouldOpen) {
      callHook(state.hooks.openSettingsPanel, { mode: 'popup', auto: true });
    }
  };

  globalThis.CINotion = {
    setHooks,
    setConfig,
    saveGroupCard
  };
})();
