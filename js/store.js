const STORAGE_KEY = 'androidprep_studio_v1';

const defaultProgress = () => ({
  dsaStatus: {},       // { [id]: 'solo' | 'hint' | 'reviewed' | 'mastered' }
  topicConf: {},       // { [key]: 'known' | 'fuzzy' | 'unknown' }
  checklist: {},       // { [key]: boolean }
  notes: {},           // { [id]: string }
  mockLogs: [],        // [{ id, date, title, score, maxScore, minutes, notes }]
  activePlan: '24w',   // '24w' | '12w'
  activeWeek: 1,
  theme: 'dark',
});

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultProgress();
    return { ...defaultProgress(), ...JSON.parse(raw) };
  } catch {
    return defaultProgress();
  }
}

export const progress = loadProgress();

export function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch (e) {
    console.warn('Unable to save progress:', e);
  }
}

export function setDsaStatus(id, status) {
  if (!status || progress.dsaStatus[id] === status) {
    delete progress.dsaStatus[id];
  } else {
    progress.dsaStatus[id] = status;
  }
  saveProgress();
}

export function setTopicConf(key, conf) {
  if (!conf || progress.topicConf[key] === conf) {
    delete progress.topicConf[key];
  } else {
    progress.topicConf[key] = conf;
  }
  saveProgress();
}

export function toggleChecklist(key, checked) {
  if (checked) {
    progress.checklist[key] = true;
  } else {
    delete progress.checklist[key];
  }
  saveProgress();
}

export function setNote(id, text) {
  if (!text || !text.trim()) {
    delete progress.notes[id];
  } else {
    progress.notes[id] = text;
  }
  saveProgress();
}

export function addMockLog(entry) {
  progress.mockLogs.unshift({
    id: `mock-${Date.now()}`,
    date: new Date().toISOString().slice(0, 10),
    ...entry,
  });
  saveProgress();
}

export function exportProgressJson() {
  return JSON.stringify(progress, null, 2);
}

export function importProgressJson(raw) {
  const parsed = JSON.parse(raw);
  Object.assign(progress, defaultProgress(), parsed);
  saveProgress();
}

export function resetAllProgress() {
  const theme = progress.theme;
  Object.assign(progress, defaultProgress(), { theme });
  saveProgress();
}

// Data Cache & Fetchers
const cache = {
  manifest: null,
  searchIndex: null,
  plans: null,
  dsaChunks: new Map(),
  topicChunks: new Map(),
};

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url} (${res.status})`);
  return res.json();
}

export async function getManifest() {
  if (!cache.manifest) {
    cache.manifest = await fetchJson('data/manifest.json');
  }
  return cache.manifest;
}

export async function getSearchIndex() {
  if (!cache.searchIndex) {
    cache.searchIndex = await fetchJson('data/search-index.json');
  }
  return cache.searchIndex;
}

export async function getPlans() {
  if (!cache.plans) {
    cache.plans = await fetchJson('data/plans.json');
  }
  return cache.plans;
}

export async function getDsaChunk(category) {
  if (!cache.dsaChunks.has(category)) {
    const data = await fetchJson(`data/dsa/${encodeURIComponent(category)}.json`);
    cache.dsaChunks.set(category, data);
  }
  return cache.dsaChunks.get(category);
}

export async function getTopicChunk(track) {
  if (!cache.topicChunks.has(track)) {
    const data = await fetchJson(`data/topics/${encodeURIComponent(track)}.json`);
    cache.topicChunks.set(track, data);
  }
  return cache.topicChunks.get(track);
}
