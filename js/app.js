import {
  getManifest, progress, saveProgress,
  exportProgressJson, importProgressJson, resetAllProgress
} from './store.js';
import { initSearch, navigateToDocId } from './search.js';
import { renderDashboard } from './views/dashboard.js';
import { renderDsa } from './views/dsa.js';
import { renderTopics } from './views/topics.js';
import { renderPlans } from './views/plans.js';
import { renderPractice } from './views/practice.js';

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const icon = document.getElementById('theme-icon');
  if (icon) icon.textContent = theme === 'light' ? '🌙' : '☀️';
}

function parseRoute() {
  const raw = location.hash.replace(/^#\/?/, '') || 'dashboard';
  const [pathPart, queryPart] = raw.split('?');
  const parts = pathPart.split('/').filter(Boolean);
  return {
    section: parts[0] || 'dashboard',
    param: parts[1] ? decodeURIComponent(parts[1]) : '',
    query: new URLSearchParams(queryPart || ''),
  };
}

async function resolveRepoPath(query) {
  let target = (query.get('path') || '').split('#')[0].replace(/\/$/, '').replace(/^\/+/, '');
  const ctx = (query.get('ctx') || '').replace(/^\/+/, '');
  const manifest = await getManifest();

  const knownRoots = new Set(['DSA', ...manifest.topicTracks.map((t) => t.track)]);
  const firstSeg = target.split('/')[0];
  if (ctx && !knownRoots.has(firstSeg)) {
    try {
      const u = new URL(target, `https://repo.local/${ctx}`);
      target = u.pathname.replace(/^\/+/, '').replace(/\/$/, '');
    } catch {
      const ctxDir = ctx.includes('/') ? ctx.slice(0, ctx.lastIndexOf('/')) : '';
      if (ctxDir) target = `${ctxDir}/${target}`;
    }
  }

  // Check DSA sourcePath lookup
  if (manifest.dsaLookupByPath[target]) {
    navigateToDocId(manifest.dsaLookupByPath[target].id);
    return;
  }
  const byEnd = Object.entries(manifest.dsaLookupByPath).find(([k]) => k.endsWith(target));
  if (byEnd) {
    navigateToDocId(byEnd[1].id);
    return;
  }

  // Check Topic tracks
  for (const t of manifest.topicTracks) {
    if (target === t.track || target.startsWith(`${t.track}/`)) {
      if (target === t.track) {
        location.hash = `#/topics/${encodeURIComponent(t.track)}`;
        return;
      }
      const noExt = target.replace(/\.md$/i, '');
      const hit = t.items.find((i) => i.id === `topic/${noExt}` || i.id.endsWith(`/${noExt}`) || i.id.endsWith(noExt));
      if (hit) {
        navigateToDocId(hit.id);
        return;
      }
      location.hash = `#/topics/${encodeURIComponent(t.track)}`;
      return;
    }
  }

  // Also check if target matches any topic item filename/subpath regardless of prefix
  const noExt = target.replace(/\.md$/i, '');
  for (const t of manifest.topicTracks) {
    const hit = t.items.find((i) => i.id.endsWith(`/${noExt}`));
    if (hit) {
      navigateToDocId(hit.id);
      return;
    }
  }

  // Fallback to plans
  if (target.includes('Week') || target.includes('MASTER_PLAN')) {
    location.hash = '#/plans';
    return;
  }
  location.hash = '#/dashboard';
}

async function route() {
  const { section, param, query } = parseRoute();

  if (section === 'resolve-path') {
    await resolveRepoPath(query);
    return;
  }

  // Update active nav pills
  document.querySelectorAll('.nav-pill').forEach((a) => {
    a.classList.toggle('active', a.dataset.nav === section);
  });

  const main = document.getElementById('main-content');
  const sidebar = document.getElementById('sidebar-content');

  // Close mobile sidebar drawer on navigation
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('sidebar-backdrop')?.classList.remove('open');

  try {
    if (section === 'dsa') {
      await renderDsa(main, sidebar, param, query);
    } else if (section === 'topics') {
      await renderTopics(main, sidebar, param, query);
    } else if (section === 'oops') {
      await renderTopics(main, sidebar, 'oops', query);
    } else if (section === 'plans') {
      await renderPlans(main, sidebar, param, query);
    } else if (section === 'practice') {
      await renderPractice(main, sidebar, param, query);
    } else {
      await renderDashboard(main, sidebar);
    }
    if (!query.get('id')) {
      main.scrollTop = 0;
      window.scrollTo({ top: 0 });
    }
  } catch (err) {
    main.innerHTML = `
      <div class="container">
        <div class="card">
          <h2>Unable to Load View</h2>
          <p class="muted">${err.message}</p>
          <p class="small muted">Make sure you are serving this folder over HTTP (for example <code>python3 -m http.server 8080</code>).</p>
          <a href="#/dashboard" class="btn btn-primary btn-sm">Back to Dashboard</a>
        </div>
      </div>
    `;
    console.error(err);
  }
}

function initBackupModal() {
  const modal = document.getElementById('backup-modal');
  const statusEl = document.getElementById('backup-status');

  document.getElementById('backup-btn').addEventListener('click', () => {
    statusEl.textContent = '';
    modal.classList.remove('hidden');
  });
  document.getElementById('close-backup').addEventListener('click', () => modal.classList.add('hidden'));
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.add('hidden');
  });

  document.getElementById('export-progress').addEventListener('click', () => {
    const blob = new Blob([exportProgressJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `androidprep-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    statusEl.textContent = 'Downloaded JSON backup.';
  });

  document.getElementById('import-progress').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      importProgressJson(text);
      applyTheme(progress.theme || 'dark');
      statusEl.textContent = 'Progress imported! Refreshing view...';
      setTimeout(() => {
        modal.classList.add('hidden');
        route();
      }, 600);
    } catch {
      statusEl.textContent = 'Invalid JSON backup file.';
    }
  });

  document.getElementById('reset-progress').addEventListener('click', () => {
    if (confirm('Clear all solved statuses, notes, checklists, and mock logs?')) {
      resetAllProgress();
      statusEl.textContent = 'All progress reset.';
      route();
    }
  });
}

function initMobileDrawer() {
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  document.getElementById('sidebar-toggle')?.addEventListener('click', () => {
    sidebar.classList.toggle('open');
    backdrop.classList.toggle('open');
  });
  backdrop?.addEventListener('click', () => {
    sidebar.classList.remove('open');
    backdrop.classList.remove('open');
  });
}

function init() {
  applyTheme(progress.theme || 'dark');
  document.getElementById('theme-toggle').addEventListener('click', () => {
    progress.theme = progress.theme === 'dark' ? 'light' : 'dark';
    saveProgress();
    applyTheme(progress.theme);
  });

  initSearch();
  initBackupModal();
  initMobileDrawer();

  window.addEventListener('hashchange', route);
  route();
}

init();
