import { getManifest, getPlans, progress, saveProgress } from '../store.js';
import { escapeHtml } from '../markdown.js';

export async function renderDashboard(main, sidebar) {
  sidebar.innerHTML = `
    <div class="side-group">
      <div class="side-group-title">Quick Jump</div>
      <a class="side-link active" href="#/dashboard">🏠 Overview</a>
      <a class="side-link" href="#/dsa">🧩 DSA Patterns</a>
      <a class="side-link" href="#/topics">📱 Mobile &amp; Engineering</a>
      <a class="side-link" href="#/plans">📅 24W &amp; 12W Plans</a>
      <a class="side-link" href="#/practice">🧪 Mock &amp; Revision</a>
    </div>
    <div class="side-group">
      <div class="side-group-title">Top Interview Tracks</div>
      <a class="side-link" href="#/topics/android_questions"><span>📱 Android</span></a>
      <a class="side-link" href="#/topics/jetpack_compose_questions"><span>🎨 Jetpack Compose</span></a>
      <a class="side-link" href="#/topics/kotlin_questions"><span>🟣 Kotlin</span></a>
      <a class="side-link" href="#/topics/system_design"><span>🏗️ System Design</span></a>
      <a class="side-link" href="#/topics/java_questions"><span>☕ Java</span></a>
      <a class="side-link" href="#/topics/behavioral_questions"><span>🎤 Behavioral STAR</span></a>
    </div>
  `;

  const [manifest, plans] = await Promise.all([getManifest(), getPlans()]);

  const totalDsa = manifest.stats.dsaProblems;
  const dsaCounts = { solo: 0, hint: 0, reviewed: 0, mastered: 0 };
  Object.values(progress.dsaStatus).forEach((s) => {
    if (dsaCounts[s] !== undefined) dsaCounts[s]++;
  });
  const dsaDone = dsaCounts.solo + dsaCounts.hint + dsaCounts.reviewed + dsaCounts.mastered;
  const dsaPct = totalDsa ? Math.round((dsaDone / totalDsa) * 100) : 0;

  const confCounts = { known: 0, fuzzy: 0, unknown: 0 };
  Object.values(progress.topicConf).forEach((c) => {
    if (confCounts[c] !== undefined) confCounts[c]++;
  });
  const checkCount = Object.keys(progress.checklist).length;

  const activePlan = progress.activePlan || '24w';
  const maxWeek = activePlan === '24w' ? 24 : 12;
  const activeWeek = Math.min(Math.max(1, progress.activeWeek || 1), maxWeek);

  const dsaWeekObj = activePlan === '24w'
    ? plans.dsa24.find((w) => w.week === activeWeek)
    : plans.dsa12.weeks.find((w) => w.week === activeWeek);

  const topicWeekObj = activePlan === '24w'
    ? plans.topic24.daily[activeWeek - 1]
    : plans.topic12.weeks[activeWeek - 1];

  const weekProblemsHtml = activePlan === '24w' && dsaWeekObj?.problems?.length
    ? dsaWeekObj.problems.slice(0, 6).map((p) => {
        const match = p.lc ? manifest.dsaLookupByLc[p.lc] : null;
        const diffCls = (p.difficulty || 'Medium').toLowerCase();
        const status = match ? progress.dsaStatus[match.id] : null;
        const mark = { solo: '🧠', hint: '💡', reviewed: '📖', mastered: '🏆' }[status] || '○';
        return `
          <div class="check-row" style="justify-content:space-between;align-items:center;">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;">
              <span>${mark}</span>
              ${match
                ? `<a href="#/dsa/${encodeURIComponent(match.category)}?id=${encodeURIComponent(match.id)}" style="font-weight:500;">${escapeHtml(p.title)}</a>`
                : `<span>${escapeHtml(p.title)}</span>`}
            </div>
            <div style="display:flex;gap:6px;flex-shrink:0;">
              ${p.lc ? `<span class="badge badge-neutral">LC ${p.lc}</span>` : ''}
              <span class="badge badge-${diffCls}">${p.difficulty}</span>
            </div>
          </div>
        `;
      }).join('')
    : `<p class="muted small">Open Week ${activeWeek} in the Study Plans tab to inspect all problems, hints, and practice sheets.</p>`;

  main.innerHTML = `
    <div class="container">
      <section class="hero-banner">
        <div>
          <h1>Android &amp; DSA Interview Prep Studio</h1>
          <p>Unified across all <strong>${manifest.stats.branches} branches</strong> of <code>sangilimurugan492/DSA-Learning</code> — ${totalDsa} Kotlin DSA problems, ${manifest.stats.topicFiles} Mobile &amp; System Design guides (${manifest.stats.topicQuestions.toLocaleString()}+ Q&amp;As), and structured 24-week &amp; 12-week roadmaps.</p>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <a href="#/plans" class="btn btn-primary">Open Study Plan</a>
          <a href="#/practice" class="btn btn-secondary">Launch Mock / Recall</a>
        </div>
      </section>

      <section class="grid-4">
        <div class="card stat-card interactive" onclick="location.hash='#/dsa'">
          <div class="stat-label">DSA Problems</div>
          <div class="stat-value">${dsaDone} <span style="font-size:1rem;color:var(--text-muted);font-weight:500;">/ ${totalDsa}</span></div>
          <div class="progress-bar" style="margin:8px 0;"><div class="progress-fill" style="width:${dsaPct}%"></div></div>
          <div class="stat-sub">🧠 ${dsaCounts.solo} · 💡 ${dsaCounts.hint} · 📖 ${dsaCounts.reviewed} · 🏆 ${dsaCounts.mastered}</div>
        </div>
        <div class="card stat-card interactive" onclick="location.hash='#/topics'">
          <div class="stat-label">Topic Recall Marks</div>
          <div class="stat-value">${confCounts.known + confCounts.fuzzy + confCounts.unknown}</div>
          <div class="stat-sub">${manifest.stats.topicFiles} files · ${manifest.stats.topicQuestions.toLocaleString()} Q&amp;As</div>
          <div class="stat-sub" style="margin-top:6px;">🔵 ${confCounts.known} Known · 🟡 ${confCounts.fuzzy} Fuzzy · ❓ ${confCounts.unknown}</div>
        </div>
        <div class="card stat-card interactive" onclick="location.hash='#/plans'">
          <div class="stat-label">Plan Checklists</div>
          <div class="stat-value">${checkCount}</div>
          <div class="stat-sub">Tasks ticked across 24W &amp; 12W plans</div>
          <div class="stat-sub" style="margin-top:6px;">Active: ${activePlan === '24w' ? '24-Week Master' : '12-Week Fast Track'}</div>
        </div>
        <div class="card stat-card interactive" onclick="location.hash='#/practice'">
          <div class="stat-label">Mock Interviews</div>
          <div class="stat-value">${progress.mockLogs.length}</div>
          <div class="stat-sub">${progress.mockLogs[0] ? `Latest: ${escapeHtml(progress.mockLogs[0].title)} (${progress.mockLogs[0].score}/${progress.mockLogs[0].maxScore})` : 'Log your Sunday 2-hr mock'}</div>
        </div>
      </section>

      <section class="card" style="margin-bottom:24px;">
        <div class="toolbar" style="margin-bottom:12px;">
          <div>
            <h2 style="margin:0;font-size:1.15rem;">Current Week Focus</h2>
            <span class="muted small">Parallel DSA + Mobile Topic track synced to your selected plan &amp; week</span>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <div class="tabs">
              <button class="tab-btn ${activePlan === '24w' ? 'active' : ''}" data-set-plan="24w">24-Week Plan</button>
              <button class="tab-btn ${activePlan === '12w' ? 'active' : ''}" data-set-plan="12w">12-Week Plan</button>
            </div>
            <select id="dash-week-select" class="chip" style="padding:6px 10px;">
              ${Array.from({ length: maxWeek }, (_, i) => i + 1).map((w) => `<option value="${w}" ${w === activeWeek ? 'selected' : ''}>Week ${w}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="grid-2" style="margin-bottom:0;">
          <div class="card" style="background:var(--bg-elev);">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <span class="badge badge-accent">DSA Pattern Track</span>
              <a href="#/plans?mode=${activePlan}&tab=dsa&week=${activeWeek}" class="small">Full Week ${activeWeek} →</a>
            </div>
            <h3 style="margin:0 0 6px;">${escapeHtml(dsaWeekObj?.title || `Week ${activeWeek}`)}</h3>
            ${dsaWeekObj?.dates ? `<p class="muted small" style="margin:0 0 10px;">${escapeHtml(dsaWeekObj.dates)}</p>` : ''}
            ${weekProblemsHtml}
          </div>

          <div class="card" style="background:var(--bg-elev);">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <span class="badge badge-indigo">Mobile &amp; System Design Track</span>
              <a href="#/plans?mode=${activePlan}&tab=topic&week=${activeWeek}" class="small">Open Daily Tasks →</a>
            </div>
            <h3 style="margin:0 0 6px;">${escapeHtml(topicWeekObj?.title || `Week ${activeWeek}`)}</h3>
            <p class="muted small" style="margin:0 0 12px;">Follow the Skim-Known Rule: answer headings aloud in &lt;30s, deep-read only 🟡/❓ &amp; scenario files, and practice 1 STAR story on Sunday.</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <a href="#/topics/android_questions" class="btn btn-secondary btn-sm">📱 Android Bank</a>
              <a href="#/topics/jetpack_compose_questions" class="btn btn-secondary btn-sm">🎨 Compose Bank</a>
              <a href="#/topics/system_design" class="btn btn-secondary btn-sm">🏗️ System Design</a>
              <a href="#/topics/behavioral_questions" class="btn btn-secondary btn-sm">🎤 STAR Stories</a>
            </div>
          </div>
        </div>
      </section>

      <h2 style="margin:0 0 12px;font-size:1.15rem;">Mobile &amp; Engineering Question Banks (${manifest.stats.topicFiles} files)</h2>
      <section class="grid-4">
        ${manifest.topicTracks.map((t) => `
          <div class="card interactive" onclick="location.hash='#/topics/${encodeURIComponent(t.track)}'">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <span style="font-size:1.3rem;">${t.icon}</span>
              <span class="badge badge-neutral">${t.count} files${t.questionCount ? ` · ${t.questionCount} Qs` : ''}</span>
            </div>
            <strong style="display:block;margin-bottom:4px;">${escapeHtml(t.label)}</strong>
            <span class="muted small">${escapeHtml(t.description)}</span>
          </div>
        `).join('')}
      </section>

      <h2 style="margin:0 0 12px;font-size:1.15rem;">DSA Pattern Categories (${manifest.stats.dsaProblems} problems + ${manifest.stats.dsaTheory} guides)</h2>
      <section class="grid-4">
        ${manifest.dsaCategories.map((c) => {
          const solved = c.items.filter((it) => progress.dsaStatus[it.id]).length;
          return `
            <div class="card interactive" onclick="location.hash='#/dsa/${encodeURIComponent(c.category)}'">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <span style="font-size:1.25rem;">${c.icon}</span>
                <span class="badge badge-neutral">${c.category === 'theory' ? `${c.count} guides` : `${solved}/${c.count}`}</span>
              </div>
              <strong style="display:block;">${escapeHtml(c.label)}</strong>
            </div>
          `;
        }).join('')}
      </section>
    </div>
  `;

  main.querySelectorAll('[data-set-plan]').forEach((btn) => {
    btn.addEventListener('click', () => {
      progress.activePlan = btn.dataset.setPlan;
      if (progress.activePlan === '12w' && progress.activeWeek > 12) progress.activeWeek = 12;
      saveProgress();
      renderDashboard(main, sidebar);
    });
  });

  main.querySelector('#dash-week-select')?.addEventListener('change', (e) => {
    progress.activeWeek = Number(e.target.value);
    saveProgress();
    renderDashboard(main, sidebar);
  });
}
