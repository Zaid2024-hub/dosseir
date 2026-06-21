const params = new URLSearchParams(window.location.search);
const code   = params.get('code')?.toUpperCase();
const role   = params.get('role')?.toUpperCase();

let questions      = [];
let answers        = {};        // { questionId: selectedOption }
let caseMode       = 'duo';
let currentIdx     = 0;
let autoAdvTimer   = null;
let isAnimating    = false;
let submitted      = false;
let firstRender    = true;

/* ── beforeunload warning ────────────────────────────────────────────────── */
function beforeUnloadHandler(e) {
  if (!submitted && Object.keys(answers).length > 0) {
    e.preventDefault();
    return (e.returnValue = '');
  }
}
window.addEventListener('beforeunload', beforeUnloadHandler);

/* ── View management ─────────────────────────────────────────────────────── */
function show(id) {
  ['loading-view','error-view','answered-view','question-view'].forEach(v => {
    document.getElementById(v).classList.toggle('hidden', v !== id);
  });
  if (id !== 'loading-view') document.getElementById('loading-view').classList.add('hidden');
}

function showError(msg) {
  show('error-view');
  const el = document.getElementById('error-view');
  el.querySelector('p').textContent = msg || 'Something went wrong.';
}

/* ── Init ────────────────────────────────────────────────────────────────── */
async function init() {
  if (!code || !role || !['A','B'].includes(role)) {
    window.location.href = '/';
    return;
  }

  document.getElementById('case-code-badge').textContent = code;
  document.getElementById('role-label').textContent = role === 'A' ? 'You' : 'Your partner';

  let caseData;
  const cached = sessionStorage.getItem(`case_${code}`);

  if (cached) {
    caseData = JSON.parse(cached);
  } else {
    try {
      const res = await fetch(`/api/cases/${code}`);
      if (!res.ok) { showError('Session not found. Please check your code.'); return; }
      caseData = await res.json();
      sessionStorage.setItem(`case_${code}`, JSON.stringify(caseData));
    } catch {
      showError('Could not reach the server. Please try again.');
      return;
    }
  }

  if (caseData.status === 'complete') {
    const link = document.getElementById('answered-report-link');
    link.href = `/report.html?code=${code}`;
    link.textContent = 'View report →';
    show('answered-view');
    return;
  }

  // Check if this role already answered
  if (caseData.answeredRoles && caseData.answeredRoles.includes(role)) {
    const link = document.getElementById('answered-report-link');
    if (caseData.status === 'complete') {
      link.href = `/report.html?code=${code}`;
      link.textContent = 'View report →';
    } else {
      link.href = `/waiting.html?code=${code}&role=${role}`;
      link.textContent = 'Back to waiting room →';
    }
    show('answered-view');
    return;
  }

  questions = caseData.questions;
  caseMode  = caseData.mode;

  if (!questions || questions.length === 0) {
    showError('No questions found for this case.');
    return;
  }

  show('question-view');
  renderQuestion(0, 'forward');
}

/* ── Render question ─────────────────────────────────────────────────────── */
function renderQuestion(idx, direction) {
  if (isAnimating) return;

  const card = document.getElementById('question-card');

  if (firstRender) {
    firstRender = false;
    doRenderQuestion(idx, card);
    return;
  }

  isAnimating = true;
  const outClass = direction === 'back' ? 'slide-out-right' : 'slide-out-left';
  const inClass  = direction === 'back' ? 'slide-in-left'  : 'slide-in-right';

  // Clear any leftover animation classes
  card.classList.remove('question-slide','slide-out-left','slide-out-right','slide-in-right','slide-in-left');
  void card.offsetWidth; // reflow
  card.classList.add('question-slide', outClass);

  setTimeout(() => {
    card.classList.remove(outClass);
    doRenderQuestion(idx, card);
    void card.offsetWidth; // reflow
    card.classList.add(inClass);
    setTimeout(() => {
      card.classList.remove('question-slide', inClass);
      isAnimating = false;
    }, 260);
  }, 250);
}

function doRenderQuestion(idx, card) {
  currentIdx = idx;
  const q = questions[idx];

  document.getElementById('progress-label').textContent =
    `QUESTION ${String(idx + 1).padStart(2,'0')} OF ${questions.length}`;
  document.getElementById('scenario-text').textContent = q.scenario;

  const container = document.getElementById('options-container');
  container.innerHTML = '';
  q.options.forEach(opt => {
    const div = document.createElement('div');
    div.className = 'option-card' + (answers[q.id] === opt.label ? ' selected' : '');
    div.dataset.value = opt.label;
    div.innerHTML = `<span class="option-label">${opt.label}</span><span class="option-text">${opt.text}</span>`;
    div.addEventListener('click', () => selectOption(q.id, opt.label));
    container.appendChild(div);
  });

  updateNav();
  updateProgress();
}

/* ── Option selection + auto-advance ─────────────────────────────────────── */
function selectOption(questionId, label) {
  answers[questionId] = label;
  document.querySelectorAll('#options-container .option-card').forEach(card => {
    const sel = card.dataset.value === label;
    card.classList.toggle('selected', sel);
  });
  updateNav();
  updateProgress();

  // Auto-advance (not on last question)
  const isLast = currentIdx === questions.length - 1;
  if (!isLast) {
    clearTimeout(autoAdvTimer);
    autoAdvTimer = setTimeout(() => {
      if (!isAnimating) renderQuestion(currentIdx + 1, 'forward');
    }, 380);
  }
}

/* ── Nav ─────────────────────────────────────────────────────────────────── */
function updateNav() {
  const q = questions[currentIdx];
  const hasAnswer = !!answers[q.id];
  const isLast    = currentIdx === questions.length - 1;

  document.getElementById('btn-back').style.display   = currentIdx > 0 ? '' : 'none';
  document.getElementById('btn-next').style.display   = !isLast ? '' : 'none';
  document.getElementById('btn-submit').style.display = isLast  ? '' : 'none';
  document.getElementById('btn-next').disabled   = !hasAnswer;
  document.getElementById('btn-submit').disabled = !hasAnswer;
}

/* ── Progress ─────────────────────────────────────────────────────────────── */
function updateProgress() {
  const answered = Object.keys(answers).length;
  const pct = (answered / questions.length) * 100;
  document.getElementById('progress-fill').style.width = `${pct}%`;

  // Time remaining: 8 min total, 24s per question answered
  const secsLeft = Math.max(0, 480 - answered * 24);
  const minsLeft = Math.ceil(secsLeft / 60);
  document.getElementById('time-remaining').textContent =
    secsLeft === 0 ? '~almost done' : `~${minsLeft} min remaining`;
}

/* ── Back / Next buttons ─────────────────────────────────────────────────── */
document.getElementById('btn-back').addEventListener('click', () => {
  clearTimeout(autoAdvTimer);
  if (currentIdx > 0) renderQuestion(currentIdx - 1, 'back');
});

document.getElementById('btn-next').addEventListener('click', () => {
  clearTimeout(autoAdvTimer);
  if (currentIdx < questions.length - 1) renderQuestion(currentIdx + 1, 'forward');
});

/* ── Submit ──────────────────────────────────────────────────────────────── */
document.getElementById('btn-submit').addEventListener('click', async () => {
  // Find first unanswered
  const firstUnanswered = questions.findIndex(q => !answers[q.id]);
  if (firstUnanswered !== -1) {
    clearTimeout(autoAdvTimer);
    renderQuestion(firstUnanswered, 'forward');
    showToast(`Please answer question ${firstUnanswered + 1} before submitting.`);
    return;
  }

  const btn = document.getElementById('btn-submit');
  btn.disabled    = true;
  btn.textContent = 'Submitting…';

  const answersArray = questions.map(q => ({
    questionId: q.id,
    selectedOption: answers[q.id]
  }));

  try {
    const res = await fetch(`/api/cases/${code}/answers/${role}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers: answersArray })
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Server error');

    // Remove beforeunload before navigating
    submitted = true;
    window.removeEventListener('beforeunload', beforeUnloadHandler);

    if (data.reportReady) {
      window.location.href = `/report.html?code=${code}`;
    } else {
      window.location.href = `/waiting.html?code=${code}&role=${role}`;
    }
  } catch (err) {
    btn.disabled    = false;
    btn.textContent = 'Submit answers →';
    showToast(err.message || 'Failed to submit. Please try again.');
  }
});

/* ── Keyboard shortcuts ──────────────────────────────────────────────────── */
document.addEventListener('keydown', e => {
  if (document.getElementById('question-view').classList.contains('hidden')) return;
  if (isAnimating) return;

  const q = questions[currentIdx];
  if (!q) return;

  // A/B/C/D select option
  const keyMap = { a: 'A', b: 'B', c: 'C', d: 'D' };
  const mapped = keyMap[e.key.toLowerCase()];
  if (mapped && q.options.some(o => o.label === mapped)) {
    e.preventDefault();
    clearTimeout(autoAdvTimer);
    selectOption(q.id, mapped);
    return;
  }

  // Enter / ArrowRight — advance
  if ((e.key === 'Enter' || e.key === 'ArrowRight') && answers[q.id]) {
    e.preventDefault();
    clearTimeout(autoAdvTimer);
    if (currentIdx < questions.length - 1) {
      renderQuestion(currentIdx + 1, 'forward');
    }
    return;
  }

  // ArrowLeft / Backspace — go back
  if (e.key === 'ArrowLeft' || e.key === 'Backspace') {
    // Don't intercept backspace inside text inputs
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    e.preventDefault();
    clearTimeout(autoAdvTimer);
    if (currentIdx > 0) renderQuestion(currentIdx - 1, 'back');
    return;
  }
});

/* ── Toast ───────────────────────────────────────────────────────────────── */
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('visible');
  setTimeout(() => t.classList.remove('visible'), 3000);
}

init();
