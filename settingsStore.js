// Shared settings storage for the panel and content scripts.
// Non-secret settings live in chrome.storage.sync (synced across devices).
// Notion tokens live in chrome.storage.local only, so secrets never leave this device.
(() => {
  'use strict';
  if (globalThis.CISettings) return;

  const SETTINGS_KEY = 'ci_settings';
  const SECRETS_KEY = 'ci_secrets';

  const DEFAULTS = Object.freeze({
    edgeWidthMult: 3,
    edgeVerticalPad: 10,
    enabled: true,
    showStatus: false,
    notionToken: '',
    notionDatabaseId: '',
    notionProfiles: [],
    notionActiveProfileId: ''
  });

  const syncArea = () => chrome?.storage?.sync || chrome?.storage?.local || null;
  const localArea = () => chrome?.storage?.local || chrome?.storage?.sync || null;

  const areaGet = (area, keys) => new Promise((resolve) => {
    if (!area?.get) return resolve({});
    try {
      area.get(keys, (res) => {
        if (chrome.runtime?.lastError) return resolve({});
        resolve(res || {});
      });
    } catch {
      resolve({});
    }
  });

  const areaSet = (area, items) => new Promise((resolve) => {
    if (!area?.set) return resolve(false);
    try {
      area.set(items, () => resolve(!chrome.runtime?.lastError));
    } catch {
      resolve(false);
    }
  });

  const hasLegacySecrets = (saved) => {
    if (String(saved?.notionToken || '').trim()) return true;
    const profiles = Array.isArray(saved?.notionProfiles) ? saved.notionProfiles : [];
    return profiles.some((p) => String(p?.token || '').trim());
  };

  // Split a full settings object into { publicSettings, secrets }.
  const split = (settings) => {
    const profiles = Array.isArray(settings?.notionProfiles) ? settings.notionProfiles : [];
    const profileTokens = {};
    const publicProfiles = profiles.map((p) => {
      const { token, ...rest } = p || {};
      if (rest.id && String(token || '').trim()) profileTokens[rest.id] = String(token).trim();
      return rest;
    });
    const { notionToken, ...rest } = settings || {};
    return {
      publicSettings: { ...rest, notionToken: '', notionProfiles: publicProfiles },
      secrets: { notionToken: String(notionToken || '').trim(), profileTokens }
    };
  };

  // Merge public settings and secrets back into the full shape callers expect.
  const merge = (saved, secrets) => {
    const profileTokens = secrets?.profileTokens || {};
    const profiles = (Array.isArray(saved?.notionProfiles) ? saved.notionProfiles : []).map((p) => ({
      ...p,
      token: profileTokens[p?.id] || String(p?.token || '')
    }));
    return {
      ...DEFAULTS,
      ...saved,
      notionToken: String(secrets?.notionToken || saved?.notionToken || ''),
      notionProfiles: profiles
    };
  };

  async function load() {
    const sync = syncArea();
    const local = localArea();
    const [syncRes, localRes] = await Promise.all([
      areaGet(sync, [SETTINGS_KEY]),
      sync === local ? Promise.resolve(null) : areaGet(local, [SECRETS_KEY])
    ]);
    const saved = syncRes?.[SETTINGS_KEY] || {};
    const secrets = (localRes || syncRes)?.[SECRETS_KEY] || {};
    const full = merge(saved, secrets);
    // One-time migration: tokens saved by older versions sit in sync storage.
    if (sync !== local && hasLegacySecrets(saved)) {
      void save(full);
    }
    return full;
  }

  async function save(settings) {
    const { publicSettings, secrets } = split({ ...DEFAULTS, ...settings });
    const sync = syncArea();
    const local = localArea();
    if (sync === local) {
      // Only one area exists: keep the previous single-object behaviour.
      return areaSet(sync, { [SETTINGS_KEY]: { ...DEFAULTS, ...settings } });
    }
    // Write secrets first so a failed sync write can never drop a token.
    const okLocal = await areaSet(local, { [SECRETS_KEY]: secrets });
    const okSync = await areaSet(sync, { [SETTINGS_KEY]: publicSettings });
    return okLocal && okSync;
  }

  globalThis.CISettings = Object.freeze({ DEFAULTS, load, save });
})();
