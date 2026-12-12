import { getManifest, getPlans, progress, toggleChecklist } from '../store.js';
import { escapeHtml, highlightCode, renderMarkdown, attachMarkdownHandlers } from '../markdown.js';

function renderInteractiveWeekChecklist(md, keyPrefix) {
  // Turn `- [ ] ...` lines into interactive checkboxes persisted in localStorage
  const html = renderMarkdown(md, { contextPath: 'DSA/PatternWise_Prep/' });
  const wrapper = document.createElement('div');
  wrapper.innerHTML = html;
  let idx = 0;
  wrapper.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
    const k = `${keyPrefix}::c${idx++}`;
    cb.disabled = false;
    cb.checked = !!progress.checklist[k];
    cb.addEventListener('change', () => toggleChecklist(k, cb.checked));
  });
  return wrapper;
}

export async function renderPlans(main, sidebar, _param, query) {
  const [manifest, plans] = await Promise.all([getManifest(), getPlans()]);

  let mode = query.get('mode') || progress.activePlan || '24w';
  if (!['24w', '12w', 'schedule'].includes(mode)) mode = '24w';
  let tab = query.get('tab') || 'dsa';
  let week = Number(query.get('week') || progress.activeWeek || 1);
  const maxW = mode === '24w' ? 24 : 12;
  week = Math.min(Math.max(1, week), maxW);

  const renderSidebar = () => {
    if (mode === '24w') {
      sidebar.innerHTML = `
        <div class="side-group">
          <div class="side-group-title">24-Week Master Plan</div>
          <button class="side-link ${tab === 'overview' ? 'active' : ''}" data-pick-tab="overview">📋 Master Overviews</button>
          <button class="side-link ${tab === 'phases' ? 'active' : ''}" data-pick-tab="phases">🧭 7 Phase Summaries</button>
        </div>
        <div class="side-group">
          <div class="side-group-title">Weeks 1 – 24</div>
          ${plans.dsa24.map((w) => `
            <button class="side-link ${tab !== 'overview' && tab !== 'phases' && week === w.week ? 'active' : ''}" data-pick-week="${w.week}">
              <span>Wk ${String(w.week).padStart(2, '0')} · ${escapeHtml(w.focus.split('—')[0].trim())}</span>
              <span class="count">${w.problems.length}</span>
            </button>
          `).join('')}
        </div>
      `;
    } else if (mode === '12w') {
      sidebar.innerHTML = `
        <div class="side-group">
          <div class="side-group-title">12-Week Fast Track</div>
          <button class="side-link ${tab === 'overview' ? 'active' : ''}" data-pick-tab="overview">📋 12W Master Plans</button>
        </div>
        <div class="side-group">
          <div class="side-group-title">Weeks 1 – 12</div>
          ${plans.dsa12.weeks.map((w) => `
            <button class="side-link ${tab !== 'overview' && week === w.week ? 'active' : ''}" data-pick-week="${w.week}">
              <span>Week ${String(w.week).padStart(2, '0')}</span>
            </button>
          `).join('')}
        </div>
      `;
    } else {
      sidebar.innerHTML = `
        <div class="side-group">
          <div class="side-group-title">Interview Schedule (${plans.interviewSchedule.length})</div>
          ${plans.interviewSchedule.map((doc, idx) => `
            <button class="side-link ${week === idx + 1 ? 'active' : ''}" data-pick-sched="${idx + 1}">
              <span>${escapeHtml(doc.title)}</span>
            </button>
          `).join('')}
        </div>
      `;
    }

    sidebar.querySelectorAll('[data-pick-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        tab = b.dataset.pickTab;
        renderAll();
      });
    });
    sidebar.querySelectorAll('[data-pick-week]').forEach((b) => {
      b.addEventListener('click', () => {
        if (tab === 'overview' || tab === 'phases') tab = 'dsa';
        week = Number(b.dataset.pickWeek);
        renderAll();
      });
    });
    sidebar.querySelectorAll('[data-pick-sched]').forEach((b) => {
      b.addEventListener('click', () => {
        week = Number(b.dataset.pickSched);
        renderAll();
      });
    });
  };

  const renderMain = () => {
    const headerHtml = `
      <div class="toolbar">
        <div>
          <h1 style="margin:0;font-size:1.5rem;">📅 Structured Study Roadmaps</h1>
          <p class="muted small" style="margin:4px 0 0;">Switch between the 24-Week Master Plan (<code>24_weeks_plan</code>), 12-Week Fast Track (<code>Plan_12_Weeks</code>), and Interview Schedules.</p>
        </div>
        <div class="tabs">
          <button class="tab-btn ${mode === '24w' ? 'active' : ''}" data-mode="24w">24-Week Master</button>
          <button class="tab-btn ${mode === '12w' ? 'active' : ''}" data-mode="12w">12-Week Fast Track</button>
          <button class="tab-btn ${mode === 'schedule' ? 'active' : ''}" data-mode="schedule">Interview Schedule</button>
        </div>
      </div>
    `;

    if (mode === 'schedule') {
      const doc = plans.interviewSchedule[Math.min(week - 1, plans.interviewSchedule.length - 1)] || plans.interviewSchedule[0];
      main.innerHTML = `<div class="prose-container">${headerHtml}<div class="card" id="sched-card"></div></div>`;
      const card = main.querySelector('#sched-card');
      card.appendChild(renderInteractiveWeekChecklist(doc.md, `sched:${doc.id}`));
      attachMarkdownHandlers(card);
      bindModeButtons();
      return;
    }

    if (tab === 'overview') {
      const dsaOverview = mode === '24w' ? plans.dsa24OverviewMd : plans.dsa12.overviewMd;
      const topOverview = mode === '24w' ? plans.topic24.overviewMd : plans.topic12.overviewMd;
      main.innerHTML = `
        <div class="container">
          ${headerHtml}
          <div class="split-pane">
            <div class="pane-card">
              <div class="pane-header"><strong>🧩 DSA Pattern Master Plan (${mode.toUpperCase()})</strong></div>
              <div id="ov-dsa"></div>
            </div>
            <div class="pane-card">
              <div class="pane-header"><strong>📱 Topic-Wise Master Plan (${mode.toUpperCase()})</strong></div>
              <div id="ov-topic"></div>
            </div>
          </div>
        </div>
      `;
      main.querySelector('#ov-dsa').innerHTML = renderMarkdown(dsaOverview);
      main.querySelector('#ov-topic').innerHTML = renderMarkdown(topOverview);
      attachMarkdownHandlers(main);
      bindModeButtons();
      return;
    }

    if (mode === '24w' && tab === 'phases') {
      main.innerHTML = `
        <div class="prose-container">
          ${headerHtml}
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;">
            ${plans.topic24.phases.map((p, i) => `<button class="chip ${i === (week - 1) % plans.topic24.phases.length ? 'active' : ''}" data-phase="${i}">${escapeHtml(p.id.replace(/_/g, ' '))}</button>`).join('')}
          </div>
          <div class="card" id="phase-body"></div>
        </div>
      `;
      const showPhase = (i) => {
        const p = plans.topic24.phases[i];
        const el = main.querySelector('#phase-body');
        el.innerHTML = '';
        el.appendChild(renderInteractiveWeekChecklist(p.md, `phase:${p.id}`));
        attachMarkdownHandlers(el);
      };
      showPhase((week - 1) % plans.topic24.phases.length);
      main.querySelectorAll('[data-phase]').forEach((b) => {
        b.addEventListener('click', () => {
          main.querySelectorAll('[data-phase]').forEach((x) => x.classList.toggle('active', x === b));
          showPhase(Number(b.dataset.phase));
        });
      });
      bindModeButtons();
      return;
    }

    // Weekly Detail View (24W or 12W)
    const dsaW = mode === '24w' ? plans.dsa24[week - 1] : plans.dsa12.weeks[week - 1];
    const topW = mode === '24w' ? plans.topic24.daily[week - 1] : plans.topic12.weeks[week - 1];

    main.innerHTML = `
      <div class="container">
        ${headerHtml}
        <div class="toolbar" style="background:var(--bg-elev);padding:12px 16px;border-radius:12px;border:1px solid var(--border);">
          <div>
            <strong style="font-size:1.1rem;">Week ${week} of ${maxW}</strong>
            ${dsaW?.dates ? `<span class="muted small" style="margin-left:10px;">${escapeHtml(dsaW.dates)}</span>` : ''}
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <div class="tabs">
              <button class="tab-btn ${tab === 'dsa' ? 'active' : ''}" data-subtab="dsa">🧩 DSA Week ${week}</button>
              <button class="tab-btn ${tab === 'topic' ? 'active' : ''}" data-subtab="topic">📱 Topic Week ${week}</button>
              <button class="tab-btn ${tab === 'practice' ? 'active' : ''}" data-subtab="practice">🧪 Practice &amp; Tests</button>
            </div>
            ${week > 1 ? `<button class="btn btn-secondary btn-sm" id="prev-wk">← Wk ${week - 1}</button>` : ''}
            ${week < maxW ? `<button class="btn btn-secondary btn-sm" id="next-wk">Wk ${week + 1} →</button>` : ''}
          </div>
        </div>
        <div id="plan-week-body"></div>
      </div>
    `;

    const body = main.querySelector('#plan-week-body');
    if (tab === 'dsa') {
      if (mode === '24w' && dsaW) {
        const probRows = dsaW.problems.map((p) => {
          const match = p.lc ? manifest.dsaLookupByLc[p.lc] : null;
          const st = match ? progress.dsaStatus[match.id] : '';
          const icon = { solo: '🧠', hint: '💡', reviewed: '📖', mastered: '🏆' }[st] || '○';
          const diffCls = (p.difficulty || 'Medium').toLowerCase();
          return `
            <tr>
              <td>${p.num}</td>
              <td>
                ${icon} ${match
                  ? `<a href="#/dsa/${encodeURIComponent(match.category)}?id=${encodeURIComponent(match.id)}"><strong>${escapeHtml(p.title)}</strong></a>`
                  : `<strong>${escapeHtml(p.title)}</strong>`}
              </td>
              <td>${p.lc ? `<span class="badge badge-neutral">LC #${p.lc}</span>` : '—'}</td>
              <td><span class="badge badge-${diffCls}">${escapeHtml(p.difficulty)}</span></td>
              <td class="muted small">§${escapeHtml(p.section)}</td>
            </tr>
          `;
        }).join('');

        body.innerHTML = `
          <div class="card" style="margin-bottom:16px;">
            <h2 style="margin:0 0 6px;font-size:1.2rem;">${escapeHtml(dsaW.title)}</h2>
            ${dsaW.dayPlan ? `<p class="muted small" style="margin:0 0 12px;">${escapeHtml(dsaW.dayPlan)}</p>` : ''}
            <div class="table-wrap">
              <table>
                <thead><tr><th>#</th><th>Problem (Click to open solution &amp; hints)</th><th>LC</th><th>Diff</th><th>Ref</th></tr></thead>
                <tbody>${probRows}</tbody>
              </table>
            </div>
          </div>
          <div class="card" id="w24-checklist-card"></div>
        `;
        const clCard = body.querySelector('#w24-checklist-card');
        clCard.appendChild(renderInteractiveWeekChecklist(dsaW.weekMd, `dsa24:w${week}`));
        attachMarkdownHandlers(clCard);
      } else if (dsaW) {
        body.innerHTML = '<div class="card" id="w12-dsa-card"></div>';
        const c = body.querySelector('#w12-dsa-card');
        c.appendChild(renderInteractiveWeekChecklist(dsaW.weekMd, `dsa12:w${week}`));
        attachMarkdownHandlers(c);
      }
    } else if (tab === 'topic') {
      if (topW) {
        body.innerHTML = '<div class="card" id="top-week-card"></div>';
        const c = body.querySelector('#top-week-card');
        c.appendChild(renderInteractiveWeekChecklist(topW.md, `topic:${mode}:w${week}`));
        attachMarkdownHandlers(c);
      } else {
        body.innerHTML = '<div class="card"><p class="muted">No topic schedule found for this week.</p></div>';
      }
    } else {
      body.innerHTML = `
        <div class="split-pane">
          <div class="pane-card">
            <div class="pane-header"><strong>🧪 Practice Test Cases (Week ${week})</strong></div>
            <div id="prac-md"></div>
          </div>
          <div class="pane-card">
            <div class="pane-header"><strong>⚡ Kotlin TestRunner (Week ${week})</strong><button class="btn btn-secondary btn-sm" id="copy-test-kt">Copy</button></div>
            ${dsaW?.testKt
              ? `<pre style="margin:0;background:var(--bg-code);border:1px solid var(--border);border-radius:10px;padding:14px;overflow-x:auto;font-size:0.82rem;line-height:1.5;"><code>${highlightCode(dsaW.testKt, 'kotlin')}</code></pre>`
              : '<p class="muted">No Kotlin test runner for this week.</p>'}
          </div>
        </div>
      `;
      body.querySelector('#prac-md').innerHTML = renderMarkdown(dsaW?.practiceMd || 'No practice sheet available.');
      attachMarkdownHandlers(body);
      body.querySelector('#copy-test-kt')?.addEventListener('click', async (e) => {
        await navigator.clipboard.writeText(dsaW?.testKt || '');
        e.target.textContent = 'Copied!';
        setTimeout(() => { e.target.textContent = 'Copy'; }, 1400);
      });
    }

    main.querySelectorAll('[data-subtab]').forEach((b) => {
      b.addEventListener('click', () => {
        tab = b.dataset.subtab;
        renderMain();
      });
    });
    main.querySelector('#prev-wk')?.addEventListener('click', () => { week--; renderAll(); });
    main.querySelector('#next-wk')?.addEventListener('click', () => { week++; renderAll(); });
    bindModeButtons();
  };

  const bindModeButtons = () => {
    main.querySelectorAll('[data-mode]').forEach((b) => {
      b.addEventListener('click', () => {
        mode = b.dataset.mode;
        week = 1;
        if (tab === 'phases' && mode !== '24w') tab = 'dsa';
        renderAll();
      });
    });
  };

  const renderAll = () => {
    renderSidebar();
    renderMain();
  };

  renderAll();
}
