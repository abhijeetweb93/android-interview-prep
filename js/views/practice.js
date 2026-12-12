import { getManifest, getPlans, getSearchIndex, progress, addMockLog } from '../store.js';
import { escapeHtml, highlightCode, renderMarkdown, attachMarkdownHandlers } from '../markdown.js';

let timerInterval = null;
let timerRemaining = 45 * 60;
let timerRunning = false;

function formatClock(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export async function renderPractice(main, sidebar) {
  const [manifest, plans, searchIdx] = await Promise.all([getManifest(), getPlans(), getSearchIndex()]);
  let activeTab = 'mock'; // 'mock' | 'revision' | 'coach'
  let selectedMockWeek = 1;

  const renderSidebar = () => {
    sidebar.innerHTML = `
      <div class="side-group">
        <div class="side-group-title">Mock &amp; Recall Studio</div>
        <button class="side-link ${activeTab === 'mock' ? 'active' : ''}" data-ptab="mock">⏱️ Timed Mock Arena</button>
        <button class="side-link ${activeTab === 'revision' ? 'active' : ''}" data-ptab="revision">🔁 Spaced Revision Deck</button>
        <button class="side-link ${activeTab === 'coach' ? 'active' : ''}" data-ptab="coach">🤖 Daily AI Coach Prompt</button>
      </div>
      <div class="side-group">
        <div class="side-group-title">Weekly Mock Suites (1–12)</div>
        ${plans.dsa12.weeks.map((w) => `
          <button class="side-link ${activeTab === 'mock' && selectedMockWeek === w.week ? 'active' : ''}" data-mweek="${w.week}">
            <span>Week ${String(w.week).padStart(2, '0')} Mock</span>
            <span class="count">5 Qs</span>
          </button>
        `).join('')}
      </div>
    `;

    sidebar.querySelectorAll('[data-ptab]').forEach((b) => {
      b.addEventListener('click', () => { activeTab = b.dataset.ptab; renderAll(); });
    });
    sidebar.querySelectorAll('[data-mweek]').forEach((b) => {
      b.addEventListener('click', () => {
        activeTab = 'mock';
        selectedMockWeek = Number(b.dataset.mweek);
        renderAll();
      });
    });
  };

  const renderMockArena = () => {
    const wObj = plans.dsa12.weeks.find((w) => w.week === selectedMockWeek) || plans.dsa12.weeks[0];
    main.innerHTML = `
      <div class="container">
        <div class="toolbar">
          <div>
            <h1 style="margin:0;font-size:1.5rem;">⏱️ Timed Mock Test Arena</h1>
            <p class="muted small" style="margin:4px 0 0;">Re-solve from scratch without peeking! Score yourself using the repo rubric: 🧠=2, 💡=1, 📖=0.</p>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <div class="timer-pill">
              <span id="mock-clock">${formatClock(timerRemaining)}</span>
              <button class="btn btn-primary btn-sm" id="timer-toggle">${timerRunning ? 'Pause' : 'Start'}</button>
              <button class="btn btn-secondary btn-sm" id="timer-reset">Reset</button>
            </div>
            <select id="timer-preset" class="chip" style="padding:6px 10px;">
              <option value="1500">25 min (1 Q)</option>
              <option value="2700" selected>45 min (2 Qs)</option>
              <option value="3600">60 min (SD)</option>
              <option value="7200">120 min (Full Mock)</option>
            </select>
          </div>
        </div>

        <div class="split-pane" style="margin-bottom:20px;">
          <div class="pane-card">
            <div class="pane-header">
              <strong>Week ${selectedMockWeek} Mock Suite (Kotlin)</strong>
              <button class="btn btn-secondary btn-sm" id="copy-mock-kt">Copy</button>
            </div>
            <pre style="margin:0;background:var(--bg-code);border:1px solid var(--border);border-radius:10px;padding:14px;overflow-x:auto;font-size:0.82rem;line-height:1.5;"><code>${highlightCode(wObj.mockKt || '// No mock suite', 'kotlin')}</code></pre>
          </div>

          <div class="pane-card">
            <div class="pane-header"><strong>📝 Log Mock Result</strong></div>
            <form id="mock-log-form" style="display:flex;flex-direction:column;gap:10px;">
              <label class="small muted">Session Title
                <input id="log-title" type="text" class="side-search" style="margin:4px 0 0;" value="Week ${selectedMockWeek} DSA Mock" required />
              </label>
              <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
                <label class="small muted">Score
                  <input id="log-score" type="number" class="side-search" style="margin:4px 0 0;" value="8" min="0" max="100" required />
                </label>
                <label class="small muted">Max Score
                  <input id="log-max" type="number" class="side-search" style="margin:4px 0 0;" value="10" min="1" max="100" required />
                </label>
                <label class="small muted">Minutes
                  <input id="log-mins" type="number" class="side-search" style="margin:4px 0 0;" value="90" min="1" max="300" required />
                </label>
              </div>
              <label class="small muted">Reflection / Weak Patterns
                <textarea id="log-notes" rows="3" style="width:100%;margin-top:4px;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:8px;padding:8px;font-family:inherit;" placeholder="Which problem slowed you down? What pattern did you miss?"></textarea>
              </label>
              <button type="submit" class="btn btn-primary">Save to Mock Log</button>
            </form>

            <hr style="border:none;border-top:1px solid var(--border);margin:16px 0;" />
            <strong style="display:block;margin-bottom:8px;">Recent Mock History (${progress.mockLogs.length})</strong>
            ${progress.mockLogs.length ? `
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Date</th><th>Session</th><th>Score</th><th>Time</th></tr></thead>
                  <tbody>
                    ${progress.mockLogs.slice(0, 8).map((l) => `
                      <tr>
                        <td class="muted small">${escapeHtml(l.date)}</td>
                        <td><strong>${escapeHtml(l.title)}</strong>${l.notes ? `<div class="muted small">${escapeHtml(l.notes)}</div>` : ''}</td>
                        <td><span class="badge badge-accent">${l.score}/${l.maxScore}</span></td>
                        <td class="muted small">${l.minutes}m</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            ` : '<p class="muted small">No mock sessions logged yet.</p>'}
          </div>
        </div>
      </div>
    `;

    const updateClockDom = () => {
      const el = main.querySelector('#mock-clock');
      if (el) el.textContent = formatClock(timerRemaining);
    };

    main.querySelector('#timer-toggle')?.addEventListener('click', (e) => {
      if (timerRunning) {
        clearInterval(timerInterval);
        timerRunning = false;
        e.target.textContent = 'Start';
      } else {
        timerRunning = true;
        e.target.textContent = 'Pause';
        timerInterval = setInterval(() => {
          if (timerRemaining > 0) {
            timerRemaining--;
            updateClockDom();
          } else {
            clearInterval(timerInterval);
            timerRunning = false;
          }
        }, 1000);
      }
    });

    main.querySelector('#timer-reset')?.addEventListener('click', () => {
      clearInterval(timerInterval);
      timerRunning = false;
      const preset = Number(main.querySelector('#timer-preset').value || 2700);
      timerRemaining = preset;
      updateClockDom();
      const btn = main.querySelector('#timer-toggle');
      if (btn) btn.textContent = 'Start';
    });

    main.querySelector('#timer-preset')?.addEventListener('change', (e) => {
      clearInterval(timerInterval);
      timerRunning = false;
      timerRemaining = Number(e.target.value);
      updateClockDom();
      const btn = main.querySelector('#timer-toggle');
      if (btn) btn.textContent = 'Start';
    });

    main.querySelector('#copy-mock-kt')?.addEventListener('click', async (e) => {
      await navigator.clipboard.writeText(wObj.mockKt || '');
      e.target.textContent = 'Copied!';
      setTimeout(() => { e.target.textContent = 'Copy'; }, 1400);
    });

    main.querySelector('#mock-log-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      addMockLog({
        title: main.querySelector('#log-title').value.trim(),
        score: Number(main.querySelector('#log-score').value),
        maxScore: Number(main.querySelector('#log-max').value),
        minutes: Number(main.querySelector('#log-mins').value),
        notes: main.querySelector('#log-notes').value.trim(),
      });
      renderMockArena();
    });
  };

  const renderRevisionDeck = () => {
    // Build queue from weak DSA (hint/reviewed) + fuzzy/unknown topics + high-value randoms
    const weakDsaIds = Object.entries(progress.dsaStatus)
      .filter(([, s]) => s === 'hint' || s === 'reviewed')
      .map(([id]) => id);
    const weakTopicKeys = Object.entries(progress.topicConf)
      .filter(([, c]) => c === 'fuzzy' || c === 'unknown')
      .map(([k]) => k);

    const weakItems = weakDsaIds
      .map((id) => searchIdx.find((e) => e.id === id))
      .filter(Boolean);

    const sampleDsa = searchIdx.filter((e) => e.kind === 'dsa').slice(0, 12);
    const deck = weakItems.length ? weakItems : sampleDsa;
    let cardIdx = 0;

    const showDeck = () => {
      const cur = deck[cardIdx % deck.length];
      main.innerHTML = `
        <div class="prose-container">
          <div class="toolbar">
            <div>
              <h1 style="margin:0;font-size:1.5rem;">🔁 Spaced Revision &amp; Flashcards</h1>
              <p class="muted small" style="margin:4px 0 0;">Surfaces problems marked 💡/📖 and topics marked 🟡/❓ (${weakDsaIds.length} DSA + ${weakTopicKeys.length} Topic items queued).</p>
            </div>
          </div>

          <div class="card" style="text-align:center;padding:32px 24px;margin-bottom:20px;">
            <div class="badge badge-indigo" style="margin-bottom:12px;">Card ${(cardIdx % deck.length) + 1} of ${deck.length}</div>
            <h2 style="margin:0 0 8px;border:none;">${escapeHtml(cur.title)}</h2>
            <p class="muted">${escapeHtml(cur.sub || '')}${cur.lc ? ` · LC #${cur.lc}` : ''}${cur.diff ? ` · ${cur.diff}` : ''}</p>
            <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:18px;">
              <a href="#/dsa/${encodeURIComponent(cur.id.split('/')[1])}?id=${encodeURIComponent(cur.id)}" class="btn btn-primary">Open Problem &amp; Solve</a>
              <button class="btn btn-secondary" id="next-card">Next Card →</button>
            </div>
          </div>

          <div class="card">
            <h3 style="margin-top:0;">📌 Repo Revision Study Log</h3>
            ${renderMarkdown(plans.revisionStudyMd || 'Mark problems with 💡 or 📖 while studying to populate your spaced repetition deck.')}
          </div>
        </div>
      `;
      main.querySelector('#next-card')?.addEventListener('click', () => {
        cardIdx = (cardIdx + 1) % deck.length;
        showDeck();
      });
    };
    showDeck();
  };

  const renderCoachPrompts = () => {
    main.innerHTML = `
      <div class="prose-container">
        <div class="toolbar">
          <div>
            <h1 style="margin:0;font-size:1.5rem;">🤖 Daily Interview Coach Prompts</h1>
            <p class="muted small" style="margin:4px 0 0;">From <code>Daily_Interview_Prep/</code> — copy ready-made daily mock interview prompts.</p>
          </div>
        </div>
        ${plans.dailyPrompts.map((p) => `
          <div class="card" style="margin-bottom:18px;">
            <div class="pane-header">
              <strong>${escapeHtml(p.title)}</strong>
              <button class="btn btn-secondary btn-sm" data-copy-prompt="${escapeHtml(p.id)}">Copy Full Prompt</button>
            </div>
            ${renderMarkdown(p.md)}
          </div>
        `).join('')}
      </div>
    `;
    attachMarkdownHandlers(main);
    main.querySelectorAll('[data-copy-prompt]').forEach((b) => {
      b.addEventListener('click', async () => {
        const p = plans.dailyPrompts.find((x) => x.id === b.dataset.copyPrompt);
        if (p) {
          await navigator.clipboard.writeText(p.md);
          b.textContent = 'Copied!';
          setTimeout(() => { b.textContent = 'Copy Full Prompt'; }, 1400);
        }
      });
    });
  };

  const renderAll = () => {
    renderSidebar();
    if (activeTab === 'mock') renderMockArena();
    else if (activeTab === 'revision') renderRevisionDeck();
    else renderCoachPrompts();
  };

  renderAll();
}
