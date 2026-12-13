'use strict';

const OPEN_COOLDOWN_MS = 800;
const POPUP_SUPPRESS_MS = 2000;

const state = {
  inFlight: false,
  lastOpenAttemptAt: 0,
  lastActionPopupSuccessAt: 0,
  lastPanelWindowId: null,
  lastPanelTabId: null
};

function isAlreadyOpenError(message) {
  if (!message) return false;
  const s = String(message).toLowerCase();
  if (s.includes('already') && s.includes('open')) return true;
  if (s.includes('既') && s.includes('開')) return true;
  if (s.includes('이미') && s.includes('열')) return true;
  if (s.includes('已') && (s.includes('打开') || s.includes('開啟') || s.includes('开启'))) return true;
  if (s.includes('déjà') && s.includes('ouvert')) return true;
  if (s.includes('ya') && s.includes('abiert')) return true;
  if (s.includes('bereits') && s.includes('geöffnet')) return true;
  return false;
}

function openActionPopup(windowId) {
  return new Promise((resolve) => {
    if (!chrome?.action?.openPopup) return resolve({ ok: false, reason: 'unsupported' });
    try {
      const hasWindowId = Number.isFinite(windowId);
      const done = () => {
        const err = chrome.runtime.lastError?.message || '';
        if (!err) return resolve({ ok: true });
        if (isAlreadyOpenError(err)) return resolve({ ok: true, reason: 'already_open' });
        return resolve({ ok: false, reason: err });
      };
      if (hasWindowId) chrome.action.openPopup({ windowId }, done);
      else chrome.action.openPopup(done);
    } catch {
      resolve({ ok: false, reason: 'exception' });
    }
  });
}

function openPanelWindow() {
  return new Promise((resolve) => {
    if (!chrome?.windows?.create) return resolve(false);
    try {
      const url = chrome.runtime.getURL('panel.html');
      chrome.windows.create(
        { url, type: 'popup', width: 404, height: 540 },
        (win) => {
          if (chrome.runtime.lastError || !win?.id) return resolve(false);
          return resolve({ ok: true, windowId: win.id });
        }
      );
    } catch {
      resolve(false);
    }
  });
}

function openPanelTab() {
  return new Promise((resolve) => {
    if (!chrome?.tabs?.create) return resolve(false);
    try {
      const url = chrome.runtime.getURL('panel.html');
      chrome.tabs.create({ url }, (tab) => {
        if (chrome.runtime.lastError || !tab?.id) return resolve(false);
        return resolve({ ok: true, tabId: tab.id, windowId: tab.windowId });
      });
    } catch {
      resolve(false);
    }
  });
}

function closePanelWindow(windowId) {
  return new Promise((resolve) => {
    if (!chrome?.windows?.remove) return resolve(false);
    try {
      chrome.windows.remove(windowId, () => {
        resolve(!chrome.runtime.lastError);
      });
    } catch {
      resolve(false);
    }
  });
}

function closePanelTab(tabId) {
  return new Promise((resolve) => {
    if (!chrome?.tabs?.remove) return resolve(false);
    try {
      chrome.tabs.remove(tabId, () => {
        resolve(!chrome.runtime.lastError);
      });
    } catch {
      resolve(false);
    }
  });
}

function focusWindow(windowId) {
  return new Promise((resolve) => {
    if (!chrome?.windows?.get || !chrome?.windows?.update) return resolve(false);
    try {
      chrome.windows.get(windowId, (win) => {
        if (chrome.runtime.lastError || !win?.id) return resolve(false);
        chrome.windows.update(windowId, { focused: true }, () => {
          resolve(!chrome.runtime.lastError);
        });
      });
    } catch {
      resolve(false);
    }
  });
}

function focusTab(tabId) {
  return new Promise((resolve) => {
    if (!chrome?.tabs?.get || !chrome?.tabs?.update || !chrome?.windows?.update) return resolve(false);
    try {
      chrome.tabs.get(tabId, (tab) => {
        if (chrome.runtime.lastError || !tab?.id) return resolve(false);
        chrome.tabs.update(tabId, { active: true }, () => {
          if (chrome.runtime.lastError) return resolve(false);
          chrome.windows.update(tab.windowId, { focused: true }, () => {
            resolve(!chrome.runtime.lastError);
          });
        });
      });
    } catch {
      resolve(false);
    }
  });
}

async function focusExistingSettings() {
  if (Number.isFinite(state.lastPanelWindowId)) {
    const ok = await focusWindow(state.lastPanelWindowId);
    if (ok) return true;
    state.lastPanelWindowId = null;
  }
  if (Number.isFinite(state.lastPanelTabId)) {
    const ok = await focusTab(state.lastPanelTabId);
    if (ok) return true;
    state.lastPanelTabId = null;
  }
  return false;
}

function makeNotionHeaders(token) {
  return {
    'Authorization': `Bearer ${token}`,
    'Notion-Version': '2022-06-28',
    'Content-Type': 'application/json'
  };
}

async function notionFetchJSON(url, options) {
  try {
    const res = await fetch(url, options);
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return { ok: false, reason: 'exception', error: String(err?.message || err) };
  }
}

function handleCloseSettings(_msg, _sender, sendResponse) {
  (async () => {
    let closed = false;
    if (Number.isFinite(state.lastPanelTabId)) {
      closed = await closePanelTab(state.lastPanelTabId);
      state.lastPanelTabId = null;
      if (closed) {
        sendResponse({ ok: true, via: 'tab' });
        return;
      }
    }
    if (Number.isFinite(state.lastPanelWindowId)) {
      closed = await closePanelWindow(state.lastPanelWindowId);
      state.lastPanelWindowId = null;
      if (closed) {
        sendResponse({ ok: true, via: 'window' });
        return;
      }
    }
    sendResponse({ ok: false });
  })();
  return true;
}

function handleNotionGetDatabase(msg, _sender, sendResponse) {
  const token = (msg?.token || '').trim();
  const databaseId = (msg?.databaseId || '').trim();
  if (!token || !databaseId) {
    sendResponse({ ok: false, reason: 'missing_config' });
    return true;
  }
  (async () => {
    const url = `https://api.notion.com/v1/databases/${encodeURIComponent(databaseId)}`;
    const res = await notionFetchJSON(url, {
      method: 'GET',
      headers: makeNotionHeaders(token)
    });
    if (!res.ok) {
      sendResponse({ ok: false, status: res.status, error: res.data ?? res.error, reason: res.reason });
      return;
    }
    sendResponse({ ok: true, database: res.data });
  })();
  return true;
}

function handleNotionSave(msg, _sender, sendResponse) {
  const token = (msg?.token || '').trim();
  const databaseId = (msg?.databaseId || '').trim();
  const titleProp = (msg?.titleProp || 'Name').trim() || 'Name';
  const payload = msg?.payload || {};
  const answerProp = (payload?.answerProp || '').trim();
  const answerText = (payload?.answerText || '').trim();
  if (!token || !databaseId || !payload?.title) {
    sendResponse({ ok: false, reason: 'missing_config' });
    return true;
  }
  (async () => {
    const body = {
      parent: { database_id: databaseId },
      properties: {},
      children: Array.isArray(payload.blocks) ? payload.blocks : []
    };
    body.properties[titleProp] = {
      title: [{ text: { content: payload.title } }]
    };
    if (answerProp && answerText) {
      body.properties[answerProp] = {
        rich_text: [{ text: { content: answerText } }]
      };
    }
    const res = await notionFetchJSON('https://api.notion.com/v1/pages', {
      method: 'POST',
      headers: makeNotionHeaders(token),
      body: JSON.stringify(body)
    });
    if (!res.ok) {
      sendResponse({ ok: false, status: res.status, error: res.data ?? res.error, reason: res.reason });
      return;
    }
    sendResponse({ ok: true, id: res.data?.id || null });
  })();
  return true;
}

function handleOpenSettings(msg, sender, sendResponse) {
  const mode = (msg?.mode || 'auto').toLowerCase();
  const windowId = sender?.tab?.windowId;
  const now = Date.now();
  if (state.inFlight || (now - state.lastOpenAttemptAt) < OPEN_COOLDOWN_MS) {
    sendResponse({ ok: true, via: 'cooldown' });
    return true;
  }
  state.inFlight = true;
  state.lastOpenAttemptAt = now;
  (async () => {
    try {
      if (mode === 'window') {
        if (await focusExistingSettings()) {
          sendResponse({ ok: true, via: 'focus' });
          return;
        }
        const winRes = await openPanelWindow();
        if (winRes?.ok) {
          state.lastPanelWindowId = winRes.windowId;
          state.lastPanelTabId = null;
          sendResponse({ ok: true, via: 'window' });
          return;
        }
        const tabRes = await openPanelTab();
        if (tabRes?.ok) {
          state.lastPanelTabId = tabRes.tabId;
          state.lastPanelWindowId = tabRes.windowId ?? null;
          sendResponse({ ok: true, via: 'tab' });
          return;
        }
        sendResponse({ ok: false });
        return;
      }

      const popupRes = await openActionPopup(windowId);
      if (popupRes?.ok) {
        state.lastActionPopupSuccessAt = Date.now();
        sendResponse({ ok: true, via: popupRes.reason === 'already_open' ? 'action_existing' : 'action' });
        return;
      }
      if ((Date.now() - state.lastActionPopupSuccessAt) < POPUP_SUPPRESS_MS) {
        sendResponse({ ok: true, via: 'action_recent' });
        return;
      }
      if (await focusExistingSettings()) {
        sendResponse({ ok: true, via: 'focus' });
        return;
      }
      const winRes = await openPanelWindow();
      if (winRes?.ok) {
        state.lastPanelWindowId = winRes.windowId;
        state.lastPanelTabId = null;
        sendResponse({ ok: true, via: 'window_fallback' });
        return;
      }
      const tabRes = await openPanelTab();
      if (tabRes?.ok) {
        state.lastPanelTabId = tabRes.tabId;
        state.lastPanelWindowId = tabRes.windowId ?? null;
        sendResponse({ ok: true, via: 'tab_fallback' });
        return;
      }
      sendResponse({ ok: false, via: 'action_failed' });
    } finally {
      setTimeout(() => { state.inFlight = false; }, OPEN_COOLDOWN_MS);
    }
  })();
  return true;
}

const handlers = {
  ci_close_settings: handleCloseSettings,
  ci_notion_get_database: handleNotionGetDatabase,
  ci_notion_save: handleNotionSave,
  ci_open_settings: handleOpenSettings
};

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const handler = msg?.type ? handlers[msg.type] : null;
  if (!handler) return undefined;
  return handler(msg, sender, sendResponse);
});

if (chrome?.tabs?.onRemoved) {
  chrome.tabs.onRemoved.addListener((tabId) => {
    if (tabId === state.lastPanelTabId) state.lastPanelTabId = null;
  });
}

if (chrome?.windows?.onRemoved) {
  chrome.windows.onRemoved.addListener((windowId) => {
    if (windowId === state.lastPanelWindowId) state.lastPanelWindowId = null;
  });
}
