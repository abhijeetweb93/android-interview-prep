import { getManifest, getTopicChunk, progress, setTopicConf, setNote } from '../store.js';
import { escapeHtml, renderMarkdown, attachMarkdownHandlers } from '../markdown.js';

export async function renderTopics(main, sidebar, routeParam, query) {
  const manifest = await getManifest();
  const tracks = manifest.topicTracks;
  const activeTrack = routeParam && tracks.some((t) => t.track === routeParam)
    ? routeParam
    : tracks[0].track;
  const activeDocId = query.get('id');

  sidebar.innerHTML = `
    <input type="text" class="side-search" id="topic-side-filter" placeholder="Filter topic banks..." />
    <div class="side-group">
      <div class="side-group-title">Mobile &amp; Engineering (${tracks.length})</div>
      ${tracks.map((t) => `
        <a class="side-link ${t.track === activeTrack ? 'active' : ''}" href="#/topics/${encodeURIComponent(t.track)}" data-side-item>
          <span>${t.icon} ${escapeHtml(t.label)}</span>
          <span class="count">${t.count}</span>
        </a>
      `).join('')}
    </div>
  `;

  sidebar.querySelector('#topic-side-filter')?.addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase();
    sidebar.querySelectorAll('[data-side-item]').forEach((el) => {
      el.style.display = el.textContent.toLowerCase().includes(q) ? '' : 'none';
    });
  });

  const chunk = await getTopicChunk(activeTrack);
  const trackMeta = tracks.find((t) => t.track === activeTrack);

  if (activeDocId) {
    const doc = chunk.items.find((d) => d.id === activeDocId);
    if (doc) {
      renderTopicReader(main, doc, trackMeta, chunk.items);
      return;
    }
  }

  // Group files by subtrack
  const groups = new Map();
  for (const it of chunk.items) {
    if (!groups.has(it.subtrackLabel)) groups.set(it.subtrackLabel, []);
    groups.get(it.subtrackLabel).push(it);
  }

  let filterText = '';
  const renderGroups = () => {
    const bodyEl = main.querySelector('#topic-groups');
    let html = '';
    for (const [subLabel, docs] of groups.entries()) {
      const matched = docs.filter((d) =>
        !filterText || `${d.title} ${d.sourcePath}`.toLowerCase().includes(filterText.toLowerCase())
      );
      if (!matched.length) continue;
      html += `
        <div style="margin-bottom:24px;">
          <h2 style="font-size:1.08rem;margin:0 0 10px;color:var(--accent-ink);">${escapeHtml(subLabel)} (${matched.length})</h2>
          <div class="grid-3">
            ${matched.map((d) => {
              const conf = progress.topicConf[d.id];
              const confIcon = { known: '🔵 Known', fuzzy: '🟡 Fuzzy', unknown: '❓ Unknown' }[conf] || '';
              return `
                <div class="card interactive" onclick="location.hash='#/topics/${encodeURIComponent(activeTrack)}?id=${encodeURIComponent(d.id)}'">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:6px;">
                    <span class="badge badge-neutral">${d.lines} lines</span>
                    ${d.questionCount ? `<span class="badge badge-indigo">${d.questionCount} Qs</span>` : ''}
                  </div>
                  <strong style="display:block;margin-bottom:4px;">${escapeHtml(d.title)}</strong>
                  <div class="muted small" style="display:flex;justify-content:space-between;">
                    <span>${escapeHtml(d.sourcePath.split('/').pop())}</span>
                    <span>${confIcon}</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }
    bodyEl.innerHTML = html || '<p class="muted">No topic documents match your filter.</p>';
  };

  main.innerHTML = `
    <div class="container">
      <div class="toolbar">
        <div>
          <h1 style="margin:0;font-size:1.5rem;">${trackMeta.icon} ${escapeHtml(trackMeta.label)}</h1>
          <p class="muted small" style="margin:4px 0 0;">${escapeHtml(trackMeta.description)} · ${chunk.items.length} guides${trackMeta.questionCount ? ` · ${trackMeta.questionCount} structured Q&amp;As` : ''}</p>
        </div>
        <input id="topic-search" type="text" class="side-search" style="width:240px;margin:0;" placeholder="Filter ${escapeHtml(trackMeta.label)} guides..." />
      </div>
      <div id="topic-groups"></div>
    </div>
  `;

  renderGroups();
  main.querySelector('#topic-search')?.addEventListener('input', (e) => {
    filterText = e.target.value;
    renderGroups();
  });
}

function renderTopicReader(main, doc, trackMeta, siblings) {
  const idx = siblings.findIndex((s) => s.id === doc.id);
  const prev = idx > 0 ? siblings[idx - 1] : null;
  const next = idx >= 0 && idx < siblings.length - 1 ? siblings[idx + 1] : null;

  let recallMode = doc.questionCount > 0;
  let showNotes = false;

  const renderDoc = () => {
    const fileConf = progress.topicConf[doc.id] || '';
    const tocHtml = doc.headings?.length > 2
      ? `<details class="hint-item" style="margin-bottom:14px;"><summary>📑 Table of Contents (${doc.headings.length} sections)</summary><ul style="margin:8px 0 0;">${doc.headings.slice(0, 30).map((h) => {
          const slug = h.text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
          return `<li style="margin-left:${(h.level - 1) * 14}px;"><a href="#${slug}" data-toc-scroll="${slug}">${escapeHtml(h.text)}</a></li>`;
        }).join('')}</ul></details>`
      : '';

    main.innerHTML = `
      <div class="prose-container">
        <div class="toolbar" style="margin-bottom:10px;">
          <a href="#/topics/${encodeURIComponent(doc.track)}" class="btn btn-secondary btn-sm">← ${escapeHtml(trackMeta.label)}</a>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${prev ? `<a href="#/topics/${encodeURIComponent(doc.track)}?id=${encodeURIComponent(prev.id)}" class="btn btn-secondary btn-sm">← Prev</a>` : ''}
            ${next ? `<a href="#/topics/${encodeURIComponent(doc.track)}?id=${encodeURIComponent(next.id)}" class="btn btn-secondary btn-sm">Next →</a>` : ''}
          </div>
        </div>

        <div class="problem-header">
          <div>
            <h1 style="margin:0;font-size:1.55rem;">${escapeHtml(doc.title)}</h1>
            <div class="problem-meta">
              <span class="badge badge-accent">${escapeHtml(trackMeta.label)}</span>
              <span class="badge badge-indigo">${escapeHtml(doc.subtrackLabel)}</span>
              <span class="badge badge-neutral">${doc.lines} lines</span>
              ${doc.questionCount ? `<span class="badge badge-neutral">${doc.questionCount} Q&amp;As</span>` : ''}
              <code class="small muted">${escapeHtml(doc.sourcePath)}</code>
            </div>
          </div>
          <div class="status-group" id="file-conf-group">
            <button class="status-btn ${fileConf === 'known' ? 'active' : ''}" data-fconf="known">🔵 Known</button>
            <button class="status-btn ${fileConf === 'fuzzy' ? 'active' : ''}" data-fconf="fuzzy">🟡 Fuzzy</button>
            <button class="status-btn ${fileConf === 'unknown' ? 'active' : ''}" data-fconf="unknown">❓ Unknown</button>
          </div>
        </div>

        <div class="toolbar">
          <div class="tabs">
            ${doc.questionCount > 0 ? `
              <button class="tab-btn ${recallMode && !showNotes ? 'active' : ''}" id="mode-recall">🧠 Active Recall (${doc.questionCount} Qs)</button>
            ` : ''}
            <button class="tab-btn ${!recallMode && !showNotes ? 'active' : ''}" id="mode-read">📖 Full Reading</button>
            <button class="tab-btn ${showNotes ? 'active' : ''}" id="mode-notes">📝 My Summary</button>
          </div>
          ${recallMode && !showNotes && doc.questionCount > 0 ? `
            <div style="display:flex;gap:6px;">
              <button class="btn btn-secondary btn-sm" id="reveal-all-btn">Reveal All</button>
              <button class="btn btn-secondary btn-sm" id="hide-all-btn">Hide All</button>
            </div>
          ` : ''}
        </div>

        ${showNotes ? `
          <div class="card">
            <div class="pane-header">
              <strong>📝 3-Line Summary &amp; Personal Notes</strong>
              <span class="muted small" id="topic-note-state">Auto-saved locally</span>
            </div>
            <textarea id="topic-notes-box" rows="10" style="width:100%;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:10px;padding:12px;font-family:inherit;font-size:0.94rem;" placeholder="Write your 3-line summary in your own words (per the 24-week Retention System)...">${escapeHtml(progress.notes[doc.id] || '')}</textarea>
          </div>
        ` : `
          ${tocHtml}
          <div class="card">
            ${renderMarkdown(doc.md, { contextPath: doc.sourcePath, recallMode, docId: doc.id })}
          </div>
        `}
      </div>
    `;

    attachMarkdownHandlers(main);

    main.querySelectorAll('[data-toc-scroll]').forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const target = document.getElementById(a.dataset.tocScroll);
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    main.querySelector('#mode-recall')?.addEventListener('click', () => {
      recallMode = true; showNotes = false; renderDoc();
    });
    main.querySelector('#mode-read')?.addEventListener('click', () => {
      recallMode = false; showNotes = false; renderDoc();
    });
    main.querySelector('#mode-notes')?.addEventListener('click', () => {
      showNotes = true; renderDoc();
    });

    main.querySelector('#reveal-all-btn')?.addEventListener('click', () => {
      main.querySelectorAll('.recall-body').forEach((b) => b.classList.remove('hidden-answer'));
      main.querySelectorAll('[data-toggle-answer]').forEach((b) => { b.textContent = 'Hide Answer'; });
    });
    main.querySelector('#hide-all-btn')?.addEventListener('click', () => {
      main.querySelectorAll('.recall-body').forEach((b) => b.classList.add('hidden-answer'));
      main.querySelectorAll('[data-toggle-answer]').forEach((b) => { b.textContent = 'Reveal Answer'; });
    });

    main.querySelectorAll('[data-fconf]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setTopicConf(doc.id, btn.dataset.fconf);
        const cur = progress.topicConf[doc.id] || '';
        main.querySelectorAll('[data-fconf]').forEach((b) => b.classList.toggle('active', b.dataset.fconf === cur));
      });
    });

    main.querySelector('#topic-notes-box')?.addEventListener('input', (e) => {
      setNote(doc.id, e.target.value);
      const st = main.querySelector('#topic-note-state');
      if (st) st.textContent = 'Saved ✓';
    });
  };

  renderDoc();
}
