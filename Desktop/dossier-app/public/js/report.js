const params = new URLSearchParams(window.location.search);
const code   = params.get('code')?.toUpperCase();

if (!code) window.location.href = '/';

document.getElementById('case-code-badge').textContent = code;

/* ── View management ─────────────────────────────────────────────────────── */
function show(id) {
  ['loading-view','error-view','report-view'].forEach(v => {
    document.getElementById(v).classList.toggle('hidden', v !== id);
  });
  if (id !== 'loading-view') document.getElementById('loading-view').classList.add('hidden');
}

function el(id) { return document.getElementById(id); }

/* ── Toast ───────────────────────────────────────────────────────────────── */
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('visible');
  setTimeout(() => t.classList.remove('visible'), 3000);
}

/* ── Report action buttons ───────────────────────────────────────────────── */
document.getElementById('btn-save-pdf').addEventListener('click', () => {
  window.print();
});

document.getElementById('btn-copy-link').addEventListener('click', () => {
  navigator.clipboard.writeText(window.location.href)
    .then(() => showToast('Link copied to clipboard.'))
    .catch(() => showToast('Copy the URL from your browser bar.'));
});

/* ── Count-up animation ──────────────────────────────────────────────────── */
function animateCount(targetEl, target, duration) {
  const start = performance.now();
  function tick(now) {
    const elapsed  = now - start;
    const progress = Math.min(elapsed / duration, 1);
    // Ease-out cubic
    const eased    = 1 - Math.pow(1 - progress, 3);
    targetEl.textContent = Math.round(eased * target);
    if (progress < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

/* ── Flag / pattern card builders ───────────────────────────────────────── */
function makeFlagCard(flag, type, delay) {
  const div = document.createElement('div');
  div.className = `flag-card flag-card--${type} flag-animate`;
  if (delay) div.style.animationDelay = `${delay}ms`;
  const starterLabel = type === 'green' ? 'Build on it' : 'Ask';
  const starterHtml = flag.conversation_starter
    ? `<p class="flag-starter"><span class="flag-starter-label">${starterLabel}:</span> ${escHtml(flag.conversation_starter)}</p>`
    : '';
  div.innerHTML = `
    <div class="flag-header">
      <div class="flag-pip flag-pip--${type}"></div>
      <span class="flag-title">${escHtml(flag.title)}</span>
    </div>
    <p class="flag-detail">${escHtml(flag.detail)}</p>
    ${starterHtml}
  `;
  return div;
}

function makePatternCard(item, type, delay) {
  const colourClass = type === 'green' ? 'flag-card--green' : type === 'red' ? 'flag-card--red' : '';
  const pipClass    = type ? `flag-pip--${type}` : '';
  const starterHtml = item.conversation_starter
    ? `<p class="flag-starter"><span class="flag-starter-label">Ask:</span> ${escHtml(item.conversation_starter)}</p>`
    : '';
  const div = document.createElement('div');
  div.className = `flag-card flag-animate ${colourClass}`;
  div.style.marginBottom = '10px';
  if (delay) div.style.animationDelay = `${delay}ms`;
  div.innerHTML = `
    <div class="flag-header">
      ${pipClass ? `<div class="flag-pip ${pipClass}"></div>` : ''}
      <span class="flag-title">${escHtml(item.title)}</span>
    </div>
    <p class="flag-detail">${escHtml(item.detail)}</p>
    ${starterHtml}
  `;
  return div;
}

function escHtml(str) {
  return String(str || '')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

/* ── Report renderer ─────────────────────────────────────────────────────── */
function renderReport(mode, report) {
  el('report-code').textContent = code;
  el('report-headline').textContent = report.headline || '';

  // Score (duo only) — count-up synced with bar animation
  if (mode === 'duo' && report.compatibility_score != null) {
    el('score-block').style.display = 'flex';
    el('score-number').textContent  = '0';
    setTimeout(() => {
      el('score-fill').style.width = `${report.compatibility_score}%`;
      animateCount(el('score-number'), report.compatibility_score, 1200);
    }, 120);
  }

  // Summary
  const summaryEl = el('summary-text');
  summaryEl.innerHTML = '';
  (report.summary || '').split(/\n+/).filter(Boolean).forEach(para => {
    const p = document.createElement('p');
    p.textContent = para;
    summaryEl.appendChild(p);
  });

  if (mode === 'duo') {
    el('flags-section').style.display = '';

    const greenList = el('green-flags-list');
    (report.green_flags || []).forEach((f, i) =>
      greenList.appendChild(makeFlagCard(f, 'green', i * 80))
    );
    if (!report.green_flags?.length)
      greenList.innerHTML = '<p class="text-muted" style="font-size:0.82rem;">None identified.</p>';

    const redList = el('red-flags-list');
    (report.red_flags || []).forEach((f, i) =>
      redList.appendChild(makeFlagCard(f, 'red', i * 80))
    );
    if (!report.red_flags?.length)
      redList.innerHTML = '<p class="text-muted" style="font-size:0.82rem;">None identified.</p>';

    if (report.question_breakdown?.length) {
      el('breakdown-section').style.display = '';
      const list = el('breakdown-list');
      report.question_breakdown.forEach(row => {
        const div = document.createElement('div');
        div.className = 'breakdown-row';
        const aligned = row.aligned;
        div.innerHTML = `
          <span class="breakdown-q">Q${row.number}</span>
          <span class="breakdown-scenario">${escHtml(row.scenario_excerpt)}</span>
          <span class="breakdown-choice breakdown-choice--a">${escHtml(row.a_choice)}</span>
          <span class="breakdown-choice breakdown-choice--b ${aligned ? 'breakdown-aligned' : 'breakdown-diverged'}">${escHtml(row.b_choice)}</span>
          <span class="breakdown-note">${escHtml(row.note || '')}</span>
        `;
        list.appendChild(div);
      });
    }
  } else {
    // Solo mode
    el('solo-section').style.display = '';

    const patList = el('patterns-list');
    (report.patterns || []).forEach((p, i) =>
      patList.appendChild(makePatternCard(p, '', i * 80))
    );

    const watchList = el('watch-list');
    (report.watch_for || []).forEach((p, i) =>
      watchList.appendChild(makePatternCard(p, '', i * 80))
    );
  }

  el('closing-text').textContent = report.closing_note || '';
  show('report-view');
}

/* ── Fetch report with polling ───────────────────────────────────────────── */
async function fetchReport(retries) {
  try {
    const res  = await fetch(`/api/cases/${code}/report`);
    const data = await res.json();

    if (res.status === 202 || !data.ready) {
      if (retries <= 0) {
        el('loading-msg').textContent = 'Still generating — this can take a moment…';
        setTimeout(() => fetchReport(10), 5000);
      } else {
        setTimeout(() => fetchReport(retries - 1), 4000);
      }
      return;
    }
    if (!res.ok) {
      show('error-view');
      el('error-msg').textContent = data.error || 'Failed to load report.';
      return;
    }

    renderReport(data.mode, data.report);
  } catch {
    show('error-view');
    el('error-msg').textContent = 'Could not reach the server. Please refresh.';
  }
}

fetchReport(20);
