import { getSearchIndex } from './store.js';
import { escapeHtml } from './markdown.js';

let modal, input, resultsEl, filtersEl;
let activeKind = 'all';
let selectedIdx = 0;
let currentMatches = [];

export function navigateToDocId(id) {
  if (id.startsWith('dsa/')) {
    const rest = id.slice(4);
    const cat = rest.split('/')[0];
    location.hash = `#/dsa/${encodeURIComponent(cat)}?id=${encodeURIComponent(id)}`;
  } else if (id.startsWith('dsa-theory/')) {
    location.hash = `#/dsa/theory?id=${encodeURIComponent(id)}`;
  } else if (id.startsWith('topic/')) {
    const parts = id.split('/');
    const track = parts[1];
    location.hash = `#/topics/${encodeURIComponent(track)}?id=${encodeURIComponent(id)}`;
  }
}

function scoreEntry(entry, tokens) {
  const title = entry.title.toLowerCase();
  const sub = (entry.sub || '').toLowerCase();
  const tags = (entry.tags || []).join(' ').toLowerCase();
  const lcStr = entry.lc ? String(entry.lc) : '';
  let score = 0;
  for (const t of tokens) {
    if (lcStr && (t === lcStr || t === `#${lcStr}`)) {
      score += 120;
    } else if (title === t) {
      score += 100;
    } else if (title.startsWith(t)) {
      score += 50;
    } else if (title.includes(t)) {
      score += 30;
    } else if (sub.includes(t)) {
      score += 15;
    } else if (tags.includes(t)) {
      score += 8;
    } else {
      return 0;
    }
  }
  return score;
}

async function runSearch() {
  const index = await getSearchIndex();
  const q = input.value.trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

  let pool = index;
  if (activeKind !== 'all') {
    pool = pool.filter((e) => e.kind === activeKind);
  }

  if (!tokens.length) {
    currentMatches = pool.slice(0, 25);
  } else {
    const scored = [];
    for (const e of pool) {
      const s = scoreEntry(e, tokens);
      if (s > 0) scored.push({ e, s });
    }
    scored.sort((a, b) => b.s - a.s);
    currentMatches = scored.slice(0, 35).map((x) => x.e);
  }
  selectedIdx = 0;
  renderResults();
}

function renderResults() {
  if (!currentMatches.length) {
    resultsEl.innerHTML = '<div style="padding:24px;text-align:center;" class="muted">No matching problems or guides found.</div>';
    return;
  }
  resultsEl.innerHTML = currentMatches.map((m, idx) => {
    const diffBadge = m.diff
      ? `<span class="badge badge-${m.diff.toLowerCase()}">${m.diff}</span>`
      : `<span class="badge badge-neutral">${m.kind}</span>`;
    const lc = m.lc ? `<span class="badge badge-indigo">LC #${m.lc}</span>` : '';
    return `
      <div class="search-item ${idx === selectedIdx ? 'selected' : ''}" data-idx="${idx}">
        <div>
          <div class="search-item-title">${escapeHtml(m.title)}</div>
          <div class="search-item-sub">${escapeHtml(m.sub || '')}</div>
        </div>
        <div style="display:flex;gap:6px;align-items:center;">${lc}${diffBadge}</div>
      </div>
    `;
  }).join('');

  resultsEl.querySelectorAll('.search-item').forEach((el) => {
    el.addEventListener('click', () => {
      const m = currentMatches[Number(el.dataset.idx)];
      closeSearch();
      navigateToDocId(m.id);
    });
  });
}

export function openSearch() {
  modal.classList.remove('hidden');
  input.focus();
  input.select();
  runSearch();
}

export function closeSearch() {
  modal.classList.add('hidden');
}

export function initSearch() {
  modal = document.getElementById('search-modal');
  input = document.getElementById('search-input');
  resultsEl = document.getElementById('search-results');
  filtersEl = document.getElementById('search-filters');

  document.getElementById('open-search').addEventListener('click', openSearch);
  document.getElementById('close-search').addEventListener('click', closeSearch);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeSearch();
  });

  filtersEl.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      activeKind = chip.dataset.kind;
      filtersEl.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === chip));
      runSearch();
    });
  });

  input.addEventListener('input', runSearch);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (currentMatches.length) {
        selectedIdx = (selectedIdx + 1) % currentMatches.length;
        renderResults();
        resultsEl.querySelector('.selected')?.scrollIntoView({ block: 'nearest' });
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (currentMatches.length) {
        selectedIdx = (selectedIdx - 1 + currentMatches.length) % currentMatches.length;
        renderResults();
        resultsEl.querySelector('.selected')?.scrollIntoView({ block: 'nearest' });
      }
    } else if (e.key === 'Enter' && currentMatches[selectedIdx]) {
      e.preventDefault();
      const target = currentMatches[selectedIdx];
      closeSearch();
      navigateToDocId(target.id);
    }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (modal.classList.contains('hidden')) openSearch();
      else closeSearch();
    } else if (e.key === '/' && modal.classList.contains('hidden') && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
      e.preventDefault();
      openSearch();
    } else if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
      closeSearch();
    }
  });
}
