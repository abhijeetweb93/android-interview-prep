import { getManifest, getDsaChunk, progress, setDsaStatus, setNote } from '../store.js';
import { escapeHtml, highlightCode, renderMarkdown, attachMarkdownHandlers } from '../markdown.js';

const STATUS_OPTS = [
  { key: 'solo', label: '🧠 Solved Solo' },
  { key: 'hint', label: '💡 w/ Hint' },
  { key: 'reviewed', label: '📖 Reviewed' },
  { key: 'mastered', label: '🏆 Mastered' },
];

export async function renderDsa(main, sidebar, routeParam, query) {
  const manifest = await getManifest();
  const categories = manifest.dsaCategories;
  const activeCat = routeParam && categories.some((c) => c.category === routeParam)
    ? routeParam
    : categories[0].category;
  const activeProblemId = query.get('id');

  // Render Sidebar
  sidebar.innerHTML = `
    <input type="text" class="side-search" id="dsa-side-filter" placeholder="Filter categories..." />
    <div class="side-group">
      <div class="side-group-title">DSA Categories (${manifest.stats.dsaProblems})</div>
      ${categories.map((c) => {
        const solved = c.items.filter((i) => progress.dsaStatus[i.id]).length;
        const badgeText = c.category === 'theory' ? c.count : `${solved}/${c.count}`;
        return `
          <a class="side-link ${c.category === activeCat ? 'active' : ''}" href="#/dsa/${encodeURIComponent(c.category)}" data-side-item>
            <span>${c.icon} ${escapeHtml(c.label)}</span>
            <span class="count">${badgeText}</span>
          </a>
        `;
      }).join('')}
    </div>
  `;

  sidebar.querySelector('#dsa-side-filter')?.addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase();
    sidebar.querySelectorAll('[data-side-item]').forEach((el) => {
      el.style.display = el.textContent.toLowerCase().includes(q) ? '' : 'none';
    });
  });

  const chunk = await getDsaChunk(activeCat);
  const catMeta = categories.find((c) => c.category === activeCat);

  if (activeProblemId) {
    const item = chunk.items.find((i) => i.id === activeProblemId);
    if (item) {
      renderProblemWorkspace(main, item, catMeta, chunk.items);
      return;
    }
  }

  // Category Browser View
  const patterns = Array.from(new Set(chunk.items.map((i) => i.patternLabel))).sort();
  let filterDiff = 'ALL';
  let filterPattern = 'ALL';
  let filterText = '';

  const renderList = () => {
    const filtered = chunk.items.filter((it) => {
      if (filterDiff !== 'ALL' && it.difficulty !== filterDiff) return false;
      if (filterPattern !== 'ALL' && it.patternLabel !== filterPattern) return false;
      if (filterText) {
        const hay = `${it.title} ${it.lc || ''} ${it.patternLabel} ${it.sourcePath}`.toLowerCase();
        if (!hay.includes(filterText.toLowerCase())) return false;
      }
      return true;
    });

    const listEl = main.querySelector('#dsa-list-body');
    if (!filtered.length) {
      listEl.innerHTML = '<tr><td colspan="6" class="muted" style="text-align:center;padding:24px;">No problems match the selected filters.</td></tr>';
      return;
    }

    listEl.innerHTML = filtered.map((it) => {
      if (it.kind === 'theory') {
        return `
          <tr class="clickable" data-open-id="${escapeHtml(it.id)}">
            <td><strong>${escapeHtml(it.title)}</strong><div class="muted small">${escapeHtml(it.sourcePath)}</div></td>
            <td><span class="badge badge-indigo">Theory / Guide</span></td>
            <td class="muted small">${it.lines} lines</td>
            <td>—</td>
            <td>→</td>
          </tr>
        `;
      }
      const st = progress.dsaStatus[it.id];
      const stBadge = st
        ? `<span class="badge badge-accent">${STATUS_OPTS.find((x) => x.key === st)?.label || st}</span>`
        : '<span class="muted small">Todo</span>';
      const diffCls = (it.difficulty || 'Medium').toLowerCase();
      return `
        <tr class="clickable" data-open-id="${escapeHtml(it.id)}">
          <td>
            <strong>${escapeHtml(it.title)}</strong>
            <div class="muted small">${escapeHtml(it.patternLabel)}${it.hasHints ? ' · 💡 Hints' : ''}</div>
          </td>
          <td>${it.lc ? `<span class="badge badge-neutral">LC #${it.lc}</span>` : '—'}</td>
          <td><span class="badge badge-${diffCls}">${escapeHtml(it.difficulty)}</span></td>
          <td class="small muted">${escapeHtml(it.time || '—')}</td>
          <td>${stBadge}</td>
        </tr>
      `;
    }).join('');

    listEl.querySelectorAll('[data-open-id]').forEach((row) => {
      row.addEventListener('click', () => {
        const id = row.dataset.openId;
        location.hash = `#/dsa/${encodeURIComponent(activeCat)}?id=${encodeURIComponent(id)}`;
      });
    });
  };

  main.innerHTML = `
    <div class="container">
      <div class="toolbar">
        <div>
          <h1 style="margin:0;font-size:1.5rem;">${catMeta.icon} ${escapeHtml(catMeta.label)}</h1>
          <p class="muted small" style="margin:4px 0 0;">${chunk.items.length} ${activeCat === 'theory' ? 'theory & reference guides' : 'problems with Brute Force → Optimal Kotlin solutions'}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <input id="cat-search" type="text" class="side-search" style="width:210px;margin:0;" placeholder="Filter in ${escapeHtml(catMeta.label)}..." />
          ${patterns.length > 1 ? `
            <select id="cat-pattern" class="chip" style="padding:6px 10px;">
              <option value="ALL">All Patterns (${patterns.length})</option>
              ${patterns.map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join('')}
            </select>
          ` : ''}
        </div>
      </div>

      ${activeCat !== 'theory' ? `
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;">
          ${['ALL', 'Easy', 'Medium', 'Hard'].map((d) => `<button class="chip ${d === 'ALL' ? 'active' : ''}" data-diff="${d}">${d === 'ALL' ? 'All Difficulties' : d}</button>`).join('')}
        </div>
      ` : ''}

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>${activeCat === 'theory' ? 'Guide' : 'Problem'}</th>
              <th>${activeCat === 'theory' ? 'Type' : 'LeetCode'}</th>
              <th>${activeCat === 'theory' ? 'Size' : 'Difficulty'}</th>
              <th>${activeCat === 'theory' ? '' : 'Time'}</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody id="dsa-list-body"></tbody>
        </table>
      </div>
    </div>
  `;

  renderList();

  main.querySelector('#cat-search')?.addEventListener('input', (e) => {
    filterText = e.target.value;
    renderList();
  });
  main.querySelector('#cat-pattern')?.addEventListener('change', (e) => {
    filterPattern = e.target.value;
    renderList();
  });
  main.querySelectorAll('[data-diff]').forEach((btn) => {
    btn.addEventListener('click', () => {
      filterDiff = btn.dataset.diff;
      main.querySelectorAll('[data-diff]').forEach((b) => b.classList.toggle('active', b === btn));
      renderList();
    });
  });
}

function renderProblemWorkspace(main, item, catMeta, siblings) {
  const idx = siblings.findIndex((s) => s.id === item.id);
  const prev = idx > 0 ? siblings[idx - 1] : null;
  const next = idx >= 0 && idx < siblings.length - 1 ? siblings[idx + 1] : null;

  if (item.kind === 'theory') {
    main.innerHTML = `
      <div class="prose-container">
        <div class="toolbar">
          <a href="#/dsa/theory" class="btn btn-secondary btn-sm">← All DSA Theory Guides</a>
          <div style="display:flex;gap:8px;">
            ${prev ? `<a href="#/dsa/theory?id=${encodeURIComponent(prev.id)}" class="btn btn-secondary btn-sm">← Prev</a>` : ''}
            ${next ? `<a href="#/dsa/theory?id=${encodeURIComponent(next.id)}" class="btn btn-secondary btn-sm">Next →</a>` : ''}
          </div>
        </div>
        <div class="card">
          ${renderMarkdown(item.md, { contextPath: item.sourcePath })}
        </div>
      </div>
    `;
    attachMarkdownHandlers(main);
    return;
  }

  let viewMode = 'split'; // 'split' | 'explain' | 'code' | 'notes'
  const currentStatus = progress.dsaStatus[item.id] || '';
  const diffCls = (item.difficulty || 'Medium').toLowerCase();

  const hintsHtml = item.hints?.length
    ? `
      <div class="hints-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <strong>💡 Progressive Hints (Try 10–25 min before peeking!)</strong>
          ${item.hintSummary ? `<span class="muted small">${escapeHtml(item.hintSummary)}</span>` : ''}
        </div>
        ${item.hints.map((h) => `
          <details class="hint-item">
            <summary>${escapeHtml(h.label)}</summary>
            <div>${renderMarkdown(h.body, { contextPath: item.sourcePath })}</div>
          </details>
        `).join('')}
        ${item.starter ? `
          <details class="hint-item">
            <summary>🧩 Starter Kotlin Signature</summary>
            <div class="code-block-wrap"><button class="copy-code-btn" data-copy>Copy</button><pre><code>${highlightCode(item.starter, 'kotlin')}</code></pre></div>
          </details>
        ` : ''}
      </div>
    `
    : '';

  main.innerHTML = `
    <div class="container">
      <div class="toolbar" style="margin-bottom:10px;">
        <a href="#/dsa/${encodeURIComponent(item.category)}" class="btn btn-secondary btn-sm">← ${escapeHtml(catMeta.label)}</a>
        <div style="display:flex;gap:8px;">
          ${prev ? `<a href="#/dsa/${encodeURIComponent(item.category)}?id=${encodeURIComponent(prev.id)}" class="btn btn-secondary btn-sm">← ${escapeHtml(prev.title)}</a>` : ''}
          ${next ? `<a href="#/dsa/${encodeURIComponent(item.category)}?id=${encodeURIComponent(next.id)}" class="btn btn-secondary btn-sm">${escapeHtml(next.title)} →</a>` : ''}
        </div>
      </div>

      <div class="problem-header">
        <div>
          <h1 style="margin:0;font-size:1.55rem;">${escapeHtml(item.title)}</h1>
          <div class="problem-meta">
            <span class="badge badge-${diffCls}">${escapeHtml(item.difficulty)}</span>
            <span class="badge badge-indigo">${escapeHtml(item.patternLabel)}</span>
            ${item.lc ? `<a class="badge badge-neutral" href="${escapeHtml(item.lcUrl || `https://leetcode.com/problems/`)}" target="_blank" rel="noopener">LC #${item.lc} ↗</a>` : ''}
            ${item.faang ? `<span class="badge badge-neutral">${'⭐'.repeat(Math.min(5, item.faang))}</span>` : ''}
            ${item.time ? `<span class="badge badge-neutral">Time: ${escapeHtml(item.time)}</span>` : ''}
            ${item.space ? `<span class="badge badge-neutral">Space: ${escapeHtml(item.space)}</span>` : ''}
            ${item.weeks24?.length ? `<span class="badge badge-accent">24W: Wk ${item.weeks24.join(', ')}</span>` : ''}
          </div>
        </div>

        <div class="status-group" id="problem-status-group">
          ${STATUS_OPTS.map((s) => `
            <button class="status-btn ${currentStatus === s.key ? 'active' : ''}" data-status="${s.key}">${s.label}</button>
          `).join('')}
        </div>
      </div>

      ${hintsHtml}

      <div class="toolbar">
        <div class="tabs" id="dsa-view-tabs">
          <button class="tab-btn active" data-mode="split">Split View</button>
          <button class="tab-btn" data-mode="explain">Explanation (.md)</button>
          <button class="tab-btn" data-mode="code">${item.lang === 'java' ? 'Java' : 'Kotlin'} Solution</button>
          <button class="tab-btn" data-mode="notes">My Notes</button>
        </div>
        <span class="muted small"><code>${escapeHtml(item.sourcePath)}</code></span>
      </div>

      <div id="problem-body"></div>
    </div>
  `;

  const renderBody = () => {
    const bodyEl = main.querySelector('#problem-body');
    const explainCard = `
      <div class="pane-card">
        <div class="pane-header">
          <strong>📖 Brute Force → Optimal Explanation</strong>
        </div>
        ${renderMarkdown(item.md, { contextPath: item.sourcePath })}
      </div>
    `;
    const codeCard = `
      <div class="pane-card">
        <div class="pane-header">
          <strong>⚡ ${item.lang === 'java' ? 'Java' : 'Kotlin'} Implementation</strong>
          <button class="btn btn-secondary btn-sm" id="copy-full-kt">Copy Full File</button>
        </div>
        ${item.kt
          ? `<div class="code-block-wrap"><pre style="margin:0;background:var(--bg-code);border:1px solid var(--border);border-radius:10px;padding:14px;overflow-x:auto;font-size:0.84rem;line-height:1.55;"><code>${highlightCode(item.kt, item.lang || 'kotlin')}</code></pre></div>`
          : '<p class="muted">No source file attached.</p>'}
      </div>
    `;
    const notesCard = `
      <div class="pane-card">
        <div class="pane-header">
          <strong>📝 Personal Interview Notes</strong>
          <span class="muted small" id="note-save-state">Auto-saved locally</span>
        </div>
        <textarea id="problem-notes" rows="10" style="width:100%;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:10px;padding:12px;font-family:inherit;font-size:0.92rem;" placeholder="Write your key insight, edge cases, or dry-run reminder...">${escapeHtml(progress.notes[item.id] || '')}</textarea>
      </div>
    `;

    if (viewMode === 'split') {
      bodyEl.innerHTML = `<div class="split-pane">${explainCard}${codeCard}</div>`;
    } else if (viewMode === 'explain') {
      bodyEl.innerHTML = explainCard;
    } else if (viewMode === 'code') {
      bodyEl.innerHTML = codeCard;
    } else {
      bodyEl.innerHTML = notesCard;
    }

    attachMarkdownHandlers(bodyEl);
    bodyEl.querySelector('#copy-full-kt')?.addEventListener('click', async (e) => {
      await navigator.clipboard.writeText(item.kt || '');
      e.target.textContent = 'Copied!';
      setTimeout(() => { e.target.textContent = 'Copy Full File'; }, 1400);
    });
    bodyEl.querySelector('#problem-notes')?.addEventListener('input', (e) => {
      setNote(item.id, e.target.value);
      const st = bodyEl.querySelector('#note-save-state');
      if (st) st.textContent = 'Saved ✓';
    });
  };

  renderBody();
  attachMarkdownHandlers(main);

  main.querySelectorAll('#dsa-view-tabs .tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewMode = btn.dataset.mode;
      main.querySelectorAll('#dsa-view-tabs .tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
      renderBody();
    });
  });

  main.querySelectorAll('#problem-status-group .status-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      setDsaStatus(item.id, btn.dataset.status);
      const cur = progress.dsaStatus[item.id] || '';
      main.querySelectorAll('#problem-status-group .status-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.status === cur);
      });
    });
  });
}
