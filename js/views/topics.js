import { getManifest, getTopicChunk, progress, setTopicConf, setNote } from '../store.js';
import { escapeHtml, renderMarkdown, attachMarkdownHandlers } from '../markdown.js';

export async function renderTopics(main, sidebar, routeParam, query) {
  const manifest = await getManifest();
  const tracks = manifest.topicTracks;
  const activeTrack = routeParam && tracks.some((t) => t.track === routeParam)
    ? routeParam
    : tracks[0].track;
  const activeDocId = query.get('id');

  const nestedCfg = NESTED_TAB_TRACK_CONFIG[activeTrack];
  const resolvedNestedId = nestedCfg
    ? (activeDocId && nestedCfg.groups.some((g) => g.items.some((x) => x.id === activeDocId))
        ? activeDocId
        : nestedCfg.groups[0].items[0].id)
    : activeDocId;

  sidebar.innerHTML = `
    <input type="text" class="side-search" id="topic-side-filter" placeholder="Filter topic banks..." />
    <div class="side-group">
      <div class="side-group-title">Mobile &amp; Engineering (${tracks.length})</div>
      ${tracks.map((t) => {
        const isCurrent = t.track === activeTrack;
        let nestedHtml = '';
        if (isCurrent && nestedCfg) {
          nestedHtml = `
            <div class="side-nested" id="side-nested-tree">
              ${nestedCfg.groups.map((g) => {
                const hasActive = g.items.some((it) => it.id === resolvedNestedId);
                return `
                  <details class="side-nested-group" ${hasActive ? 'open' : ''} data-nested-grp>
                    <summary>
                      <span>${escapeHtml(g.label)}</span>
                      <span class="count">${g.items.length}</span>
                    </summary>
                    <div class="side-nested-items">
                      ${g.items.map((it) => `
                        <a class="side-sublink ${it.id === resolvedNestedId ? 'active' : ''}" href="#/topics/${encodeURIComponent(t.track)}?id=${encodeURIComponent(it.id)}" data-side-subitem title="${escapeHtml(it.label)}">
                          ${escapeHtml(it.label)}
                        </a>
                      `).join('')}
                    </div>
                  </details>
                `;
              }).join('')}
            </div>
          `;
        }
        return `
          <a class="side-link ${isCurrent ? 'active' : ''}" href="#/topics/${encodeURIComponent(t.track)}" data-side-item>
            <span>${t.icon} ${escapeHtml(t.label)}</span>
            <span class="count">${t.count}</span>
          </a>
          ${nestedHtml}
        `;
      }).join('')}
    </div>
  `;

  sidebar.querySelector('#topic-side-filter')?.addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase();
    sidebar.querySelectorAll('[data-side-item]').forEach((el) => {
      el.style.display = el.textContent.toLowerCase().includes(q) ? '' : 'none';
    });
    sidebar.querySelectorAll('[data-nested-grp]').forEach((grp) => {
      let anyVisible = false;
      grp.querySelectorAll('[data-side-subitem]').forEach((sub) => {
        const ok = !q || sub.textContent.toLowerCase().includes(q);
        sub.style.display = ok ? '' : 'none';
        if (ok) anyVisible = true;
      });
      grp.style.display = anyVisible ? '' : 'none';
      if (q && anyVisible) grp.open = true;
    });
  });

  const chunk = await getTopicChunk(activeTrack);
  const trackMeta = tracks.find((t) => t.track === activeTrack);

  if (nestedCfg) {
    renderNestedTabbedTrack(main, chunk, trackMeta, resolvedNestedId, nestedCfg);
    return;
  }

  if (UNIFIED_TRACK_CONFIG[activeTrack]) {
    renderUnifiedTrack(main, chunk, trackMeta, activeDocId, UNIFIED_TRACK_CONFIG[activeTrack]);
    return;
  }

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

function renderTopicReader(main, doc, trackMeta, siblings, nestedHeaderHtml = '', onNestedEvents = null) {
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

    const navToolbarHtml = nestedHeaderHtml
      ? nestedHeaderHtml
      : `
        <div class="toolbar" style="margin-bottom:10px;">
          <a href="#/topics/${encodeURIComponent(doc.track)}" class="btn btn-secondary btn-sm">← ${escapeHtml(trackMeta.label)}</a>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${prev ? `<a href="#/topics/${encodeURIComponent(doc.track)}?id=${encodeURIComponent(prev.id)}" class="btn btn-secondary btn-sm">← Prev</a>` : ''}
            ${next ? `<a href="#/topics/${encodeURIComponent(doc.track)}?id=${encodeURIComponent(next.id)}" class="btn btn-secondary btn-sm">Next →</a>` : ''}
          </div>
        </div>
      `;

    main.innerHTML = `
      <div class="prose-container">
        ${navToolbarHtml}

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
    if (onNestedEvents) onNestedEvents();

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

const UNIFIED_TRACK_CONFIG = {
  solid: {
    heading: '🧱 SOLID Principles — Complete Guide (S · O · L · I · D)',
    subtitle: 'All 5 Principles in Sequence',
    noteKey: 'topic/solid/all',
    noteTitle: '📝 SOLID Personal Notes',
    notePlaceholder: 'Summarize key SOLID takeaways and Android/Kotlin examples...',
    order: [
      { id: 'topic/solid/README', short: 'Overview', pill: 'Overview', category: '' },
      { id: 'topic/solid/S', short: 'S', pill: '1 · S (SRP)', category: '1. Single Responsibility' },
      { id: 'topic/solid/O', short: 'O', pill: '2 · O (OCP)', category: '2. Open / Closed' },
      { id: 'topic/solid/L', short: 'L', pill: '3 · L (LSP)', category: '3. Liskov Substitution' },
      { id: 'topic/solid/I', short: 'I', pill: '4 · I (ISP)', category: '4. Interface Segregation' },
      { id: 'topic/solid/D', short: 'D', pill: '5 · D (DIP)', category: '5. Dependency Inversion' },
    ],
  },
  design_patterns: {
    heading: '🧩 Design Patterns — Complete Kotlin Guide',
    subtitle: 'Organized by Category in Sequence',
    noteKey: 'topic/design_patterns/all',
    noteTitle: '📝 Design Patterns Personal Notes',
    notePlaceholder: 'Summarize Creational, Structural, Behavioral, and Android MVVM notes...',
    order: [
      { id: 'topic/design_patterns/README', short: 'Overview', pill: 'Overview', category: '' },
      { id: 'topic/design_patterns/singleton', short: 'Singleton', pill: '1 · Singleton', category: 'Creational Patterns' },
      { id: 'topic/design_patterns/builder', short: 'Builder', pill: '2 · Builder', category: 'Creational Patterns' },
      { id: 'topic/design_patterns/factory', short: 'Factory', pill: '3 · Factory', category: 'Creational Patterns' },
      { id: 'topic/design_patterns/adapter', short: 'Adapter', pill: '4 · Adapter', category: 'Structural Patterns' },
      { id: 'topic/design_patterns/decorator', short: 'Decorator', pill: '5 · Decorator', category: 'Structural Patterns' },
      { id: 'topic/design_patterns/facade', short: 'Facade', pill: '6 · Facade', category: 'Structural Patterns' },
      { id: 'topic/design_patterns/observer', short: 'Observer', pill: '7 · Observer', category: 'Behavioral Patterns' },
      { id: 'topic/design_patterns/strategy', short: 'Strategy', pill: '8 · Strategy', category: 'Behavioral Patterns' },
      { id: 'topic/design_patterns/command', short: 'Command', pill: '9 · Command', category: 'Behavioral Patterns' },
    ],
  },
  architectural_patterns: {
    heading: '🏛️ Architectural Patterns — MVP, MVVM & Clean Architecture',
    subtitle: 'MVP · MVVM · Clean Architecture in Kotlin',
    noteKey: 'topic/architectural_patterns/all',
    noteTitle: '📝 Architectural Patterns Personal Notes',
    notePlaceholder: 'Summarize MVP vs MVVM vs Clean Architecture trade-offs for interviews...',
    order: [
      { id: 'topic/architectural_patterns/README', short: 'Overview', pill: 'Overview', category: '' },
      { id: 'topic/architectural_patterns/mvp', short: 'MVP', pill: '1 · MVP', category: 'Presentation Pattern' },
      { id: 'topic/architectural_patterns/mvvm', short: 'MVVM', pill: '2 · MVVM', category: 'Reactive Presentation Pattern' },
      { id: 'topic/architectural_patterns/clean_architecture', short: 'Clean', pill: '3 · Clean Architecture', category: 'Layered Domain Architecture' },
    ],
  },
  oops: {
    heading: '🧬 OOPs — Object-Oriented Programming in Kotlin',
    subtitle: '4 Pillars · Polymorphism · Interface vs Abstract · Shopping App',
    noteKey: 'topic/oops/all',
    noteTitle: '📝 OOPs Personal Notes',
    notePlaceholder: 'Summarize Encapsulation, Inheritance, Abstraction, Polymorphism notes...',
    order: [
      { id: 'topic/oops/README', short: 'Overview', pill: 'Overview', category: '' },
      { id: 'topic/oops/encapsulation', short: 'Encapsulation', pill: '1 · Encapsulation', category: 'Core OOP Pillars' },
      { id: 'topic/oops/inheritance', short: 'Inheritance', pill: '2 · Inheritance', category: 'Core OOP Pillars' },
      { id: 'topic/oops/abstraction', short: 'Abstraction', pill: '3 · Abstraction', category: 'Core OOP Pillars' },
      { id: 'topic/oops/polymorphism', short: 'Polymorphism', pill: '4 · Polymorphism', category: 'Core OOP Pillars' },
      { id: 'topic/oops/interface_vs_abstract', short: 'InterfaceVsAbstract', pill: '5 · Interface vs Abstract', category: 'Design Comparison' },
      { id: 'topic/oops/realtime_shopping', short: 'ShoppingApp', pill: '6 · Shopping App (Kotlin)', category: 'Real-Time Application' },
      { id: 'topic/oops/realtime_flutter', short: 'ShoppingFlutter', pill: '7 · Shopping App (Flutter)', category: 'Real-Time Application' },
    ],
  },
  jetpack_compose_questions: {
    heading: '🎨 Jetpack Compose Interview Guide — Complete Bank',
    subtitle: 'All 33 Compose Guides on One Page (Beginner · Intermediate · Advanced · Scenarios · State)',
    compactFilterBar: true,
    noteKey: 'topic/jetpack_compose_questions/all',
    noteTitle: '📝 Jetpack Compose Personal Notes',
    notePlaceholder: 'Summarize Recomposition, Modifiers, Side Effects, State Hoisting, and Internals...',
    order: [
      { id: 'topic/jetpack_compose_questions/README', short: 'Overview', pill: 'Overview', category: 'Overview' },
      { id: 'topic/jetpack_compose_questions/beginner/Basics', short: 'Basics', pill: '1 · Basics', category: 'Beginner' },
      { id: 'topic/jetpack_compose_questions/beginner/Composables', short: 'Composables', pill: '2 · Composables', category: 'Beginner' },
      { id: 'topic/jetpack_compose_questions/beginner/Layouts', short: 'Layouts', pill: '3 · Layouts', category: 'Beginner' },
      { id: 'topic/jetpack_compose_questions/beginner/State', short: 'State', pill: '4 · State', category: 'Beginner' },
      { id: 'topic/jetpack_compose_questions/beginner/Modifiers', short: 'Modifiers', pill: '5 · Modifiers', category: 'Beginner' },
      { id: 'topic/jetpack_compose_questions/beginner/SideEffects', short: 'SideEffects', pill: '6 · Side Effects', category: 'Beginner' },
      { id: 'topic/jetpack_compose_questions/intermediate/StateManagement', short: 'StateManagement', pill: '7 · State Management', category: 'Intermediate' },
      { id: 'topic/jetpack_compose_questions/intermediate/Navigation', short: 'Navigation', pill: '8 · Navigation', category: 'Intermediate' },
      { id: 'topic/jetpack_compose_questions/intermediate/Animations', short: 'Animations', pill: '9 · Animations', category: 'Intermediate' },
      { id: 'topic/jetpack_compose_questions/intermediate/Lists', short: 'Lists', pill: '10 · Lists', category: 'Intermediate' },
      { id: 'topic/jetpack_compose_questions/intermediate/Theming', short: 'Theming', pill: '11 · Theming', category: 'Intermediate' },
      { id: 'topic/jetpack_compose_questions/intermediate/Effects', short: 'Effects', pill: '12 · Effects', category: 'Intermediate' },
      { id: 'topic/jetpack_compose_questions/advanced/Performance', short: 'Performance', pill: '13 · Performance', category: 'Advanced' },
      { id: 'topic/jetpack_compose_questions/advanced/Architecture', short: 'Architecture', pill: '14 · Architecture', category: 'Advanced' },
      { id: 'topic/jetpack_compose_questions/advanced/CustomLayouts', short: 'CustomLayouts', pill: '15 · Custom Layouts', category: 'Advanced' },
      { id: 'topic/jetpack_compose_questions/advanced/Testing', short: 'Testing', pill: '16 · Testing', category: 'Advanced' },
      { id: 'topic/jetpack_compose_questions/advanced/Interop', short: 'Interop', pill: '17 · Interop', category: 'Advanced' },
      { id: 'topic/jetpack_compose_questions/advanced/Internals', short: 'Internals', pill: '18 · Internals', category: 'Advanced' },
      { id: 'topic/jetpack_compose_questions/scenario_based/README', short: 'ScenariosOverview', pill: '19 · Scenarios Overview', category: 'Scenario-Based' },
      { id: 'topic/jetpack_compose_questions/scenario_based/StateScenarios', short: 'StateScenarios', pill: '20 · State Scenarios', category: 'Scenario-Based' },
      { id: 'topic/jetpack_compose_questions/scenario_based/PerformanceScenarios', short: 'PerformanceScenarios', pill: '21 · Performance Scenarios', category: 'Scenario-Based' },
      { id: 'topic/jetpack_compose_questions/scenario_based/UIScenarios', short: 'UIScenarios', pill: '22 · UI Scenarios', category: 'Scenario-Based' },
      { id: 'topic/jetpack_compose_questions/scenario_based/NavigationScenarios', short: 'NavigationScenarios', pill: '23 · Navigation Scenarios', category: 'Scenario-Based' },
      { id: 'topic/jetpack_compose_questions/scenario_based/DebuggingScenarios', short: 'DebuggingScenarios', pill: '24 · Debugging Scenarios', category: 'Scenario-Based' },
      { id: 'topic/jetpack_compose_questions/state_management/README', short: 'StateDeepDive', pill: '25 · State Deep Dive', category: 'State Management' },
      { id: 'topic/jetpack_compose_questions/state_management/Fundamentals', short: 'Fundamentals', pill: '26 · Fundamentals', category: 'State Management' },
      { id: 'topic/jetpack_compose_questions/state_management/StateHoisting', short: 'StateHoisting', pill: '27 · State Hoisting', category: 'State Management' },
      { id: 'topic/jetpack_compose_questions/state_management/ViewModel', short: 'ViewModel', pill: '28 · ViewModel', category: 'State Management' },
      { id: 'topic/jetpack_compose_questions/state_management/Flow', short: 'Flow', pill: '29 · Flow', category: 'State Management' },
      { id: 'topic/jetpack_compose_questions/state_management/SavedStateHandle', short: 'SavedStateHandle', pill: '30 · SavedStateHandle', category: 'State Management' },
      { id: 'topic/jetpack_compose_questions/state_management/Comparison', short: 'Comparison', pill: '31 · Comparison', category: 'State Management' },
      { id: 'topic/jetpack_compose_questions/state_management/BestPractices', short: 'BestPractices', pill: '32 · Best Practices', category: 'State Management' },
    ],
  },
};

function renderUnifiedTrack(main, chunk, trackMeta, focusId, config) {
  const orderedDocs = config.order
    .map((o) => {
      const doc = chunk.items.find((d) => d.id === o.id);
      return doc ? { ...o, doc } : null;
    })
    .filter(Boolean);

  const totalLines = orderedDocs.reduce((acc, x) => acc + x.doc.lines, 0);
  const categories = Array.from(new Set(orderedDocs.map((x) => x.category).filter(Boolean)));
  let lastCat = '';

  const stickyBarHtml = config.compactFilterBar
    ? `
      <div class="toolbar" style="position:sticky;top:calc(var(--topbar-h) + 8px);z-index:20;background:var(--bg-elev);padding:10px 14px;border-radius:12px;border:1px solid var(--border);margin-bottom:18px;gap:10px;">
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <button class="chip active" data-unified-cat="ALL">All (${orderedDocs.length})</button>
          ${categories.map((cat) => `<button class="chip" data-unified-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`).join('')}
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <select id="unified-jump-select" class="chip" style="padding:5px 10px;max-width:220px;">
            <option value="">Jump to section...</option>
            ${orderedDocs.map((x) => `<option value="unified-sec-${x.short}">${escapeHtml(x.pill)} — ${escapeHtml(x.doc.title)}</option>`).join('')}
          </select>
          <input id="unified-filter-input" type="text" class="side-search" style="width:185px;margin:0;" placeholder="Filter sections..." />
        </div>
      </div>
    `
    : `
      <div class="toolbar" style="position:sticky;top:calc(var(--topbar-h) + 8px);z-index:20;background:var(--bg-elev);padding:10px 14px;border-radius:12px;border:1px solid var(--border);margin-bottom:18px;">
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          ${orderedDocs.map((x) => `
            <button class="chip ${focusId === x.id || (!focusId && x.short === 'Overview') ? 'active' : ''}" data-unified-jump="unified-sec-${x.short}">${escapeHtml(x.pill)}</button>
          `).join('')}
        </div>
      </div>
    `;

  main.innerHTML = `
    <div class="prose-container">
      <div class="problem-header">
        <div>
          <h1 style="margin:0;font-size:1.6rem;">${config.heading}</h1>
          <div class="problem-meta">
            <span class="badge badge-accent">${escapeHtml(trackMeta.label)}</span>
            <span class="badge badge-indigo">${escapeHtml(config.subtitle)}</span>
            <span class="badge badge-neutral">${totalLines.toLocaleString()} lines</span>
          </div>
        </div>
      </div>

      ${stickyBarHtml}

      ${orderedDocs.map((x) => {
        const conf = progress.topicConf[x.doc.id] || '';
        const showCatHeader = x.category && x.category !== lastCat;
        if (x.category) lastCat = x.category;
        return `
          ${showCatHeader ? `<h2 class="unified-cat-header" data-cat-header="${escapeHtml(x.category)}" style="margin:26px 0 12px;font-size:1.15rem;color:var(--accent-ink);border-bottom:1px solid var(--border);padding-bottom:6px;">${escapeHtml(x.category)}</h2>` : ''}
          <section id="unified-sec-${x.short}" class="card unified-section" data-cat="${escapeHtml(x.category || '')}" data-search="${escapeHtml(`${x.pill} ${x.doc.title} ${x.category} ${x.doc.sourcePath}`.toLowerCase())}" style="margin-bottom:20px;scroll-margin-top:195px;">
            <div class="pane-header" style="flex-wrap:wrap;">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <span class="badge badge-indigo">${escapeHtml(x.pill)}</span>
                ${x.category ? `<span class="badge badge-neutral">${escapeHtml(x.category)}</span>` : ''}
                <span class="muted small">${x.doc.lines} lines · <code>${escapeHtml(x.doc.sourcePath)}</code></span>
              </div>
              <div class="status-group">
                <button class="status-btn ${conf === 'known' ? 'active' : ''}" data-unified-conf="known" data-docid="${escapeHtml(x.doc.id)}">🔵 Known</button>
                <button class="status-btn ${conf === 'fuzzy' ? 'active' : ''}" data-unified-conf="fuzzy" data-docid="${escapeHtml(x.doc.id)}">🟡 Fuzzy</button>
                <button class="status-btn ${conf === 'unknown' ? 'active' : ''}" data-unified-conf="unknown" data-docid="${escapeHtml(x.doc.id)}">❓ Unknown</button>
              </div>
            </div>
            ${renderMarkdown(x.doc.md, { contextPath: x.doc.sourcePath })}
          </section>
        `;
      }).join('')}

      <div class="card">
        <div class="pane-header">
          <strong>${config.noteTitle}</strong>
          <span class="muted small" id="unified-note-state">Auto-saved locally</span>
        </div>
        <textarea id="unified-notes-box" rows="6" style="width:100%;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:10px;padding:12px;font-family:inherit;font-size:0.94rem;" placeholder="${escapeHtml(config.notePlaceholder)}">${escapeHtml(progress.notes[config.noteKey] || '')}</textarea>
      </div>
    </div>
  `;

  attachMarkdownHandlers(main);

  main.querySelectorAll('[data-unified-jump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      main.querySelectorAll('[data-unified-jump]').forEach((b) => b.classList.toggle('active', b === btn));
      const el = document.getElementById(btn.dataset.unifiedJump);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  if (config.compactFilterBar) {
    let activeCat = 'ALL';
    let filterText = '';
    const applyCompactFilters = () => {
      const visibleCats = new Set();
      main.querySelectorAll('.unified-section').forEach((sec) => {
        const catOk = activeCat === 'ALL' || sec.dataset.cat === activeCat;
        const textOk = !filterText || sec.dataset.search.includes(filterText);
        const show = catOk && textOk;
        sec.style.display = show ? '' : 'none';
        if (show && sec.dataset.cat) visibleCats.add(sec.dataset.cat);
      });
      main.querySelectorAll('.unified-cat-header').forEach((h) => {
        h.style.display = visibleCats.has(h.dataset.catHeader) ? '' : 'none';
      });
    };

    main.querySelectorAll('[data-unified-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCat = btn.dataset.unifiedCat;
        main.querySelectorAll('[data-unified-cat]').forEach((b) => b.classList.toggle('active', b === btn));
        applyCompactFilters();
      });
    });

    main.querySelector('#unified-filter-input')?.addEventListener('input', (e) => {
      filterText = e.target.value.trim().toLowerCase();
      applyCompactFilters();
    });

    main.querySelector('#unified-jump-select')?.addEventListener('change', (e) => {
      const targetId = e.target.value;
      if (!targetId) return;
      if (activeCat !== 'ALL' || filterText) {
        activeCat = 'ALL';
        filterText = '';
        main.querySelectorAll('[data-unified-cat]').forEach((b) => b.classList.toggle('active', b.dataset.unifiedCat === 'ALL'));
        const inp = main.querySelector('#unified-filter-input');
        if (inp) inp.value = '';
        applyCompactFilters();
      }
      document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  main.querySelectorAll('[data-unified-conf]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const docId = btn.dataset.docid;
      setTopicConf(docId, btn.dataset.unifiedConf);
      const cur = progress.topicConf[docId] || '';
      btn.parentElement.querySelectorAll('[data-unified-conf]').forEach((b) => {
        b.classList.toggle('active', b.dataset.unifiedConf === cur);
      });
    });
  });

  main.querySelector('#unified-notes-box')?.addEventListener('input', (e) => {
    setNote(config.noteKey, e.target.value);
    const st = main.querySelector('#unified-note-state');
    if (st) st.textContent = 'Saved ✓';
  });

  if (focusId) {
    const matched = orderedDocs.find((x) => x.id === focusId);
    if (matched) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          document.getElementById(`unified-sec-${matched.short}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });
    }
  }
}

const NESTED_TAB_TRACK_CONFIG = {
  android_questions: {
    groups: [
      {
        key: 'beginner',
        label: '🟢 Beginner',
        items: [
          { id: 'topic/android_questions/beginner/Basics', label: 'Android Basics & Project Structure' },
          { id: 'topic/android_questions/beginner/ActivityLifecycle', label: 'Activity & Lifecycle' },
          { id: 'topic/android_questions/beginner/FragmentLifecycle', label: 'Fragment & Lifecycle' },
          { id: 'topic/android_questions/beginner/Intents', label: 'Intents & Intent Filters' },
          { id: 'topic/android_questions/beginner/UILayouts', label: 'UI Layouts & Views' },
          { id: 'topic/android_questions/beginner/RecyclerView', label: 'RecyclerView & Adapter Patterns' },
          { id: 'topic/android_questions/beginner/Permissions', label: 'Permissions & Runtime Permissions' },
        ],
      },
      {
        key: 'intermediate',
        label: '🟡 Intermediate',
        items: [
          { id: 'topic/android_questions/intermediate/ArchitecturePatterns', label: 'Architecture Patterns (MVC, MVP, MVVM)' },
          { id: 'topic/android_questions/intermediate/ViewModelLiveData', label: 'ViewModel & LiveData' },
          { id: 'topic/android_questions/intermediate/Navigation', label: 'Navigation Component' },
          { id: 'topic/android_questions/intermediate/DataBinding', label: 'Data Binding & View Binding' },
          { id: 'topic/android_questions/intermediate/WorkManager', label: 'WorkManager & Background Tasks' },
          { id: 'topic/android_questions/intermediate/RoomDatabase', label: 'Room Database' },
          { id: 'topic/android_questions/intermediate/Retrofit', label: 'Retrofit & Networking' },
          { id: 'topic/android_questions/intermediate/DataStore', label: 'DataStore' },
          { id: 'topic/android_questions/intermediate/Paging3', label: 'Paging 3' },
        ],
      },
      {
        key: 'advanced',
        label: '🔴 Advanced',
        items: [
          { id: 'topic/android_questions/advanced/Performance', label: 'Performance Optimization' },
          { id: 'topic/android_questions/advanced/DependencyInjection', label: 'Dependency Injection (Dagger/Hilt)' },
          { id: 'topic/android_questions/advanced/Security', label: 'Security & Encryption' },
          { id: 'topic/android_questions/advanced/CustomViews', label: 'Custom Views & Canvas' },
          { id: 'topic/android_questions/advanced/Testing', label: 'Testing (Unit, UI, Integration)' },
          { id: 'topic/android_questions/advanced/CICD', label: 'CI/CD & App Publishing' },
          { id: 'topic/android_questions/advanced/Modularization', label: 'Modularization' },
          { id: 'topic/android_questions/advanced/PlayIntegrity', label: 'Play Integrity API' },
        ],
      },
      {
        key: 'scenario_based',
        label: '🎯 Scenario-Based',
        items: [
          { id: 'topic/android_questions/scenario_based/README', label: 'Scenarios Overview' },
          { id: 'topic/android_questions/scenario_based/LifecycleScenarios', label: 'Lifecycle & Memory Leak Scenarios' },
          { id: 'topic/android_questions/scenario_based/UIScenarios', label: 'UI & RecyclerView Scenarios' },
          { id: 'topic/android_questions/scenario_based/ArchitectureScenarios', label: 'Architecture & State Scenarios' },
          { id: 'topic/android_questions/scenario_based/BackgroundTaskScenarios', label: 'Background Task Scenarios' },
          { id: 'topic/android_questions/scenario_based/NetworkingScenarios', label: 'Networking & Data Scenarios' },
          { id: 'topic/android_questions/scenario_based/DebuggingScenarios', label: 'Performance & Debugging Scenarios' },
        ],
      },
      {
        key: 'overview',
        label: '📋 Overview',
        items: [
          { id: 'topic/android_questions/README', label: 'Android Questions Overview' },
        ],
      },
    ],
  },
};

function renderNestedTabbedTrack(main, chunk, trackMeta, focusId, config) {
  const allOrderedDocs = config.groups.flatMap((g) => g.items)
    .map((it) => chunk.items.find((d) => d.id === it.id))
    .filter(Boolean);

  let activeGroup = config.groups[0];
  let activeItemId = activeGroup.items[0].id;

  if (focusId) {
    for (const g of config.groups) {
      const hit = g.items.find((x) => x.id === focusId);
      if (hit) {
        activeGroup = g;
        activeItemId = hit.id;
        break;
      }
    }
  }

  const doc = chunk.items.find((d) => d.id === activeItemId) || allOrderedDocs[0];
  const idx = allOrderedDocs.findIndex((d) => d.id === doc.id);
  const prev = idx > 0 ? allOrderedDocs[idx - 1] : null;
  const next = idx >= 0 && idx < allOrderedDocs.length - 1 ? allOrderedDocs[idx + 1] : null;

  const nestedHeaderHtml = `
    <div class="toolbar" style="margin-bottom:10px;">
      <span class="badge badge-indigo">${escapeHtml(activeGroup.label)}</span>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${prev ? `<a href="#/topics/${encodeURIComponent(trackMeta.track)}?id=${encodeURIComponent(prev.id)}" class="btn btn-secondary btn-sm">← ${escapeHtml(prev.title)}</a>` : ''}
        ${next ? `<a href="#/topics/${encodeURIComponent(trackMeta.track)}?id=${encodeURIComponent(next.id)}" class="btn btn-secondary btn-sm">${escapeHtml(next.title)} →</a>` : ''}
      </div>
    </div>
  `;

  renderTopicReader(main, doc, trackMeta, allOrderedDocs, nestedHeaderHtml);
}
