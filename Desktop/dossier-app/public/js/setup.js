/* ── State ───────────────────────────────────────────────────────────────── */
const state = {
  step: '1',
  mode: null,
  sdCurrentIdx: 0,
  sdAnswers: {},   // { 0: 'B', 1: 'A', ... } keyed by question index
  profile: null,   // { observations: [{text}, ...] }
};

let sdAutoAdvTimer = null;
let sdIsAnimating  = false;
let sdFirstRender  = true;

/* ── Self-discovery question bank ────────────────────────────────────────── */
const SD_QUESTIONS = [
  {
    scenario: "A close friend has canceled plans with you three times this month, always with a vague excuse. What do you do?",
    options: [
      { label: 'A', text: "Bring it up directly: 'I've noticed this keeps happening — is everything okay?'" },
      { label: 'B', text: "Let it go again and quietly start pulling back from the friendship." },
      { label: 'C', text: "Make a light joke of it in the moment but mentally take note." },
      { label: 'D', text: "Send a message explaining how the pattern has been affecting you." }
    ]
  },
  {
    scenario: "You're behind on something important and feeling overwhelmed. A friend texts asking to hang out tonight. What do you do?",
    options: [
      { label: 'A', text: "Say yes — you work better after a reset, and isolation makes it worse." },
      { label: 'B', text: "Decline and explain honestly that you're under pressure right now." },
      { label: 'C', text: "Keep it vague — 'maybe later' — and see how you feel by evening." },
      { label: 'D', text: "Don't reply until the deadline is behind you." }
    ]
  },
  {
    scenario: "After months of being careful with money, you have an unexpectedly good pay period. What happens next?",
    options: [
      { label: 'A', text: "Put most of it away — future-you is the one who benefits." },
      { label: 'B', text: "Spend a bit on something you've been denying yourself, save the rest." },
      { label: 'C', text: "Spend it — you earned it, and you'll be careful again next month." },
      { label: 'D', text: "Split it deliberately: some saved, some spent, maybe some given away." }
    ]
  },
  {
    scenario: "Someone asks for your honest opinion on a decision they've already made — a move you privately think was a mistake. What do you do?",
    options: [
      { label: 'A', text: "Tell them the truth as you see it — they asked, so they asked." },
      { label: 'B', text: "Soften it significantly — the decision is made and honesty mostly just hurts now." },
      { label: 'C', text: "Focus on the positive angles since there's no changing it." },
      { label: 'D', text: "'I want to support whatever you decide — do you actually want my honest read?'" }
    ]
  },
  {
    scenario: "You're in a heated conversation and you say something you immediately regret. What do you do?",
    options: [
      { label: 'A', text: "Keep going — stopping mid-argument feels like losing ground." },
      { label: 'B', text: "Address it right then: 'That came out wrong. That's not what I meant.'" },
      { label: 'C', text: "Finish the conversation and come back to it when you're calmer." },
      { label: 'D', text: "Hope it passed unnoticed and move on without naming it." }
    ]
  },
  {
    scenario: "A friend you genuinely like almost never asks how you're doing — conversations tend to be mostly about them. What do you do?",
    options: [
      { label: 'A', text: "Let it go — you get different things from different people." },
      { label: 'B', text: "Bring it up gently when the moment feels natural." },
      { label: 'C', text: "Gradually invest less in the friendship without saying anything." },
      { label: 'D', text: "Name it directly: 'I feel like you rarely ask how I'm doing.'" }
    ]
  },
  {
    scenario: "You're in a group setting where the mood shifts toward something that makes you uncomfortable — teasing that goes too far, or views you strongly oppose. What do you do?",
    options: [
      { label: 'A', text: "Say something, even if it disrupts the room — silence feels like agreement." },
      { label: 'B', text: "Stay quiet in the moment, but find a way to say something privately afterward." },
      { label: 'C', text: "Exit the situation as gracefully as you can without making it a scene." },
      { label: 'D', text: "Read the room and stay quiet — you're in the minority and it's not worth it." }
    ]
  },
  {
    scenario: "You realize you've been slowly giving up small things — preferences, plans, time — to accommodate someone close to you. You didn't plan for it to happen. What do you do?",
    options: [
      { label: 'A', text: "Raise it openly — patterns like this tend to compound if you don't address them." },
      { label: 'B', text: "Quietly start reclaiming some of those things without making it a conversation." },
      { label: 'C', text: "Ask yourself whether those things actually mattered, and decide from there." },
      { label: 'D', text: "Accept it — being close to someone involves compromise." }
    ]
  },
  {
    scenario: "Someone you trusted with something important drops the ball carelessly — not for the first time. What do you do?",
    options: [
      { label: 'A', text: "Talk to them directly — this is starting to affect how much I can rely on you." },
      { label: 'B', text: "Adjust what you ask of them going forward, but don't bring it up." },
      { label: 'C', text: "Let it go — people have different capacities and it's not worth a confrontation." },
      { label: 'D', text: "Stay warm but quietly give them less access to things that actually matter." }
    ]
  },
  {
    scenario: "After a difficult week, you have a completely free Saturday with no obligations. What does your ideal version of that day look like?",
    options: [
      { label: 'A', text: "Total solitude — you're depleted and need the whole day to yourself." },
      { label: 'B', text: "A low-key hour or two with someone you're comfortable around, then quiet." },
      { label: 'C', text: "Spontaneous plans — you recharge around people, not away from them." },
      { label: 'D', text: "A mix: productive morning alone, social in the evening." }
    ]
  }
];

/* ── Flow definitions ────────────────────────────────────────────────────── */
const SOLO_FLOW = ['1', 'sd', 'profile', '2', '3'];
const DUO_FLOW  = ['1', '2', '3'];

function currentFlow() {
  return state.mode === 'solo' ? SOLO_FLOW : DUO_FLOW;
}

/* ── Step indicator ─────────────────────────────────────────────────────── */
function buildIndicator() {
  const flow = state.mode ? currentFlow() : ['1'];
  const container = document.getElementById('step-indicator');
  container.innerHTML = '';

  flow.forEach((id, i) => {
    const dot = document.createElement('div');
    dot.className = 'step-dot';
    const currentIdx = flow.indexOf(state.step);
    if (i < currentIdx) dot.classList.add('done');
    if (i === currentIdx) dot.classList.add('active');
    container.appendChild(dot);

    if (i < flow.length - 1) {
      const conn = document.createElement('div');
      conn.className = 'step-connector';
      container.appendChild(conn);
    }
  });
}

/* ── Step navigation with fade ───────────────────────────────────────────── */
function goToStep(stepId) {
  const current = document.querySelector('.step.active');
  const next    = document.querySelector(`.step[data-step="${stepId}"]`);
  if (!next) return;

  function doTransition() {
    if (current) current.classList.remove('active', 'step-fade-out');
    next.classList.add('active', 'step-fade-in');
    state.step = stepId;
    buildIndicator();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => next.classList.remove('step-fade-in'), 200);
  }

  if (current && current !== next) {
    current.classList.add('step-fade-out');
    setTimeout(doTransition, 200);
  } else {
    doTransition();
  }
}

/* ── Mode selection ──────────────────────────────────────────────────────── */
document.querySelectorAll('.mode-card').forEach(card => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.mode-card').forEach(c => c.classList.remove('selected'));
    card.classList.add('selected');
    state.mode = card.dataset.mode;
    document.getElementById('step1-error').style.display = 'none';

    setTimeout(() => {
      if (state.mode === 'solo') {
        goToStep('sd');
        renderSdQuestion(0, 'forward');
      } else {
        goToStep('2');
      }
    }, 280);
  });
});

/* ── Self-discovery questionnaire ────────────────────────────────────────── */
function renderSdQuestion(idx, direction) {
  if (sdIsAnimating) return;

  const card = document.getElementById('sd-card');

  if (sdFirstRender || !card) {
    sdFirstRender = false;
    doRenderSdQuestion(idx);
    return;
  }

  sdIsAnimating = true;
  const outClass = direction === 'back' ? 'slide-out-right' : 'slide-out-left';
  const inClass  = direction === 'back' ? 'slide-in-left'  : 'slide-in-right';

  card.classList.remove('question-slide','slide-out-left','slide-out-right','slide-in-right','slide-in-left');
  void card.offsetWidth;
  card.classList.add('question-slide', outClass);

  setTimeout(() => {
    card.classList.remove(outClass);
    doRenderSdQuestion(idx);
    void card.offsetWidth;
    card.classList.add(inClass);
    setTimeout(() => {
      card.classList.remove('question-slide', inClass);
      sdIsAnimating = false;
    }, 260);
  }, 250);
}

function doRenderSdQuestion(idx) {
  state.sdCurrentIdx = idx;
  const q = SD_QUESTIONS[idx];

  document.getElementById('sd-counter').textContent = `${idx + 1} / ${SD_QUESTIONS.length}`;
  document.getElementById('sd-scenario').textContent = q.scenario;

  const container = document.getElementById('sd-options');
  container.innerHTML = '';

  q.options.forEach(opt => {
    const div = document.createElement('div');
    div.className = 'option-card' + (state.sdAnswers[idx] === opt.label ? ' selected' : '');
    div.dataset.value = opt.label;
    div.innerHTML = `<span class="option-label">${opt.label}</span><span class="option-text">${opt.text}</span>`;
    div.addEventListener('click', () => selectSdOption(idx, opt.label));
    container.appendChild(div);
  });

  updateSdNav();
  updateSdProgress();
}

function selectSdOption(idx, label) {
  state.sdAnswers[idx] = label;
  document.querySelectorAll('#sd-options .option-card').forEach(card => {
    card.classList.toggle('selected', card.dataset.value === label);
  });
  updateSdNav();
  updateSdProgress();

  // Auto-advance (not on last SD question)
  const isLast = idx === SD_QUESTIONS.length - 1;
  if (!isLast) {
    clearTimeout(sdAutoAdvTimer);
    sdAutoAdvTimer = setTimeout(() => {
      if (!sdIsAnimating) renderSdQuestion(state.sdCurrentIdx + 1, 'forward');
    }, 380);
  }
}

function updateSdNav() {
  const idx = state.sdCurrentIdx;
  const hasAnswer = !!state.sdAnswers[idx];
  const isLast = idx === SD_QUESTIONS.length - 1;

  const backBtn = document.getElementById('sd-back');
  const nextBtn = document.getElementById('sd-next');
  const genBtn  = document.getElementById('sd-generate');

  backBtn.style.display = '';
  nextBtn.style.display = !isLast ? '' : 'none';
  genBtn.style.display  = isLast  ? '' : 'none';

  nextBtn.disabled = !hasAnswer;
  genBtn.disabled  = !hasAnswer;
}

function updateSdProgress() {
  const answered = Object.keys(state.sdAnswers).length;
  const pct = (answered / SD_QUESTIONS.length) * 100;
  document.getElementById('sd-progress-fill').style.width = `${pct}%`;
  document.getElementById('sd-answered').textContent = `${answered} answered`;
}

document.getElementById('sd-back').addEventListener('click', () => {
  clearTimeout(sdAutoAdvTimer);
  if (state.sdCurrentIdx > 0) {
    renderSdQuestion(state.sdCurrentIdx - 1, 'back');
  } else {
    // Back to mode select
    state.mode = null;
    state.sdAnswers = {};
    state.sdCurrentIdx = 0;
    sdFirstRender = true;
    document.querySelectorAll('.mode-card').forEach(c => c.classList.remove('selected'));
    goToStep('1');
  }
});

document.getElementById('sd-next').addEventListener('click', () => {
  clearTimeout(sdAutoAdvTimer);
  if (state.sdCurrentIdx < SD_QUESTIONS.length - 1) {
    renderSdQuestion(state.sdCurrentIdx + 1, 'forward');
  }
});

document.getElementById('sd-generate').addEventListener('click', async () => {
  // Check all answered
  if (Object.keys(state.sdAnswers).length < SD_QUESTIONS.length) {
    const first = SD_QUESTIONS.findIndex((_, i) => !state.sdAnswers[i]);
    renderSdQuestion(first, 'forward');
    return;
  }

  document.getElementById('sd-questionnaire').style.display = 'none';
  document.getElementById('sd-loading').classList.add('visible');

  const answers = SD_QUESTIONS.map((q, i) => {
    const choiceLabel = state.sdAnswers[i];
    const choiceText  = q.options.find(o => o.label === choiceLabel)?.text || '';
    return { scenario: q.scenario, choice: choiceLabel, choiceText };
  });

  try {
    const res  = await fetch('/api/self-discovery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Server error');

    state.profile = data;
    renderProfile(data.observations || []);

    document.getElementById('sd-loading').classList.remove('visible');
    document.getElementById('sd-questionnaire').style.display = '';
    goToStep('profile');
  } catch (err) {
    document.getElementById('sd-loading').classList.remove('visible');
    document.getElementById('sd-questionnaire').style.display = '';
    alert('Something went wrong generating your profile. Please try again.');
    console.error(err);
  }
});

/* ── SD keyboard shortcuts ───────────────────────────────────────────────── */
document.addEventListener('keydown', e => {
  if (state.step !== 'sd') return;
  if (sdIsAnimating) return;
  // Don't intercept while loading overlay is visible
  if (document.getElementById('sd-loading').classList.contains('visible')) return;

  const idx = state.sdCurrentIdx;
  const q   = SD_QUESTIONS[idx];
  if (!q) return;

  const keyMap = { a: 'A', b: 'B', c: 'C', d: 'D' };
  const mapped = keyMap[e.key.toLowerCase()];
  if (mapped && q.options.some(o => o.label === mapped)) {
    e.preventDefault();
    clearTimeout(sdAutoAdvTimer);
    selectSdOption(idx, mapped);
    return;
  }

  const isLast = idx === SD_QUESTIONS.length - 1;

  if ((e.key === 'Enter' || e.key === 'ArrowRight') && state.sdAnswers[idx]) {
    e.preventDefault();
    clearTimeout(sdAutoAdvTimer);
    if (!isLast) {
      renderSdQuestion(idx + 1, 'forward');
    }
    return;
  }

  if (e.key === 'ArrowLeft' || e.key === 'Backspace') {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    e.preventDefault();
    clearTimeout(sdAutoAdvTimer);
    if (idx > 0) renderSdQuestion(idx - 1, 'back');
    return;
  }
});

/* ── Profile render ──────────────────────────────────────────────────────── */
function renderProfile(observations) {
  const container = document.getElementById('profile-observations');
  container.innerHTML = '';
  observations.forEach((obs, i) => {
    const item = document.createElement('div');
    item.className = 'observation-item';
    item.innerHTML = `
      <span class="observation-num">${String(i + 1).padStart(2, '0')}</span>
      <p class="observation-text">${escHtml(obs.text)}</p>
    `;
    container.appendChild(item);
  });
}

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

document.getElementById('profile-continue').addEventListener('click', () => {
  goToStep('2');
});

/* ── Step 2 navigation ───────────────────────────────────────────────────── */
document.getElementById('back-2').addEventListener('click', () => {
  if (state.mode === 'solo') {
    goToStep('profile');
  } else {
    goToStep('1');
  }
});

document.getElementById('next-2').addEventListener('click', () => {
  const desc = document.getElementById('description').value.trim();
  const err  = document.getElementById('desc-error');
  if (desc.length < 15) {
    err.textContent = 'Please write a bit more — the questions will be sharper for it.';
    showErrorWithShake(err);
    return;
  }
  err.style.display = 'none';
  goToStep('3');
});

/* ── Step 3 navigation ───────────────────────────────────────────────────── */
document.getElementById('back-3').addEventListener('click', () => goToStep('2'));

document.getElementById('submit-case').addEventListener('click', async () => {
  const description      = document.getElementById('description').value.trim();
  const relationshipType = document.getElementById('relationship-type').value;
  const nonNegotiables   = document.getElementById('non-negotiables').value.trim();
  const dealbreakers     = document.getElementById('dealbreakers').value.trim();
  const submitErr        = document.getElementById('submit-error');

  submitErr.style.display = 'none';
  setLoading(true);

  try {
    const res = await fetch('/api/cases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: state.mode, description, relationshipType, nonNegotiables, dealbreakers })
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Server error');

    sessionStorage.setItem(`case_${data.code}`, JSON.stringify(data));
    window.location.href = `/questions.html?code=${data.code}&role=A`;
  } catch (err) {
    setLoading(false);
    submitErr.textContent = err.message || 'Something went wrong. Please try again.';
    showErrorWithShake(submitErr);
  }
});

function setLoading(on) {
  document.getElementById('loading').classList.toggle('visible', on);
  document.getElementById('submit-area').style.display = on ? 'none' : 'block';
}

/* ── Error shake helper ──────────────────────────────────────────────────── */
function showErrorWithShake(el) {
  el.style.display = 'block';
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
  el.addEventListener('animationend', () => el.classList.remove('shake'), { once: true });
}

/* ── Init ────────────────────────────────────────────────────────────────── */
buildIndicator();
