import {
  signInWithEmail,
  signOut,
  getCurrentUser,
  checkInstructorRole,
  checkMasteryAccess,
  addMasteryAccess,
  removeMasteryAccess,
  ensureProfile,
  updateDisplayName,
  fetchAllActiveCards,
  fetchUserProgress,
  fetchUserSessions,
  upsertCardProgress,
  saveSessionAndUpdateProfile,
  fetchInstructorDashboardData,
  bulkUpsertCards
} from './supabase-client.js';

import {
  PILOT_ATAS,
  AIRCRAFT_OPTIONS,
  LEVEL_OPTIONS,
  getRankFromXp,
  createAdaptiveSession,
  recordSessionAnswer,
  buildAtaHeatmap,
  computeWeakConcepts,
  validateImportPayload
} from './engine.js';

import { renderMascotSVG, getMascotQuote } from './yoda.js';

// Clearly labeled local UI preview cards (ONLY used if Instructor explicitly clicks "Test UI Preview" while DB is empty; never saved to Supabase)
const UI_SANDBOX_CARDS = [
  {
    id: 'preview-1',
    card_code: 'PREVIEW-29-L1-01',
    aircraft: 'NG',
    ata_chapter: '29',
    ata_title: 'Hydraulic Power',
    level: 1,
    concept_tag: 'preview-ptu-concept',
    concept_title: 'UI Preview — Sibling Reinforcement Demo',
    card_type: 'mcq',
    prompt: '[UI PREVIEW · UNVERIFIED] Try selecting a WRONG answer on this card to test Master Yoda\'s same-session sibling reinforcement engine.',
    options: [
      'Correct preview option (select another option to test reinforcement)',
      'Sample distractor B (triggers sibling reinforcement)',
      'Sample distractor C (triggers sibling reinforcement)',
      'Sample distractor D (triggers sibling reinforcement)'
    ],
    correct_index: 0,
    answer_text: 'Correct preview option — verified NotebookLM Training Manual cards replace this sandbox once imported.',
    explanation: 'This is a zero-aviation-claim UI sandbox card so you can test 3D flip, adaptive reinforcement, and XP animations before importing verified NotebookLM JSON.',
    yoda_tip: 'Import verified NotebookLM cards from Instructor Hub, soon we shall!',
    source_ref: 'UI PREVIEW ONLY · NOT A BOEING MANUAL REFERENCE',
    verified: false
  },
  {
    id: 'preview-2',
    card_code: 'PREVIEW-29-L1-02',
    aircraft: 'NG',
    ata_chapter: '29',
    ata_title: 'Hydraulic Power',
    level: 1,
    concept_tag: 'preview-ptu-concept',
    concept_title: 'UI Preview — Sibling Reinforcement Demo',
    card_type: 'tf',
    prompt: '[UI PREVIEW · SIBLING CARD] True or False: When you miss a concept card, B737 Mastery queues a sibling card with the same concept_tag later in the same session.',
    options: ['True', 'False'],
    correct_index: 0,
    answer_text: 'True — sibling reinforcement keeps active recall sharp without repeating identical wording.',
    explanation: 'Every concept_tag groups 2–3 cards asking about the same system logic from different angles.',
    yoda_tip: 'Different angle, same Force concept. Mastered now, it is!',
    source_ref: 'UI PREVIEW ONLY · NOT A BOEING MANUAL REFERENCE',
    verified: false
  },
  {
    id: 'preview-3',
    card_code: 'PREVIEW-29-L1-03',
    aircraft: 'NG',
    ata_chapter: '29',
    ata_title: 'Hydraulic Power',
    level: 1,
    concept_tag: 'preview-flip-concept',
    concept_title: 'UI Preview — Hybrid Study & Challenge',
    card_type: 'mcq',
    prompt: '[UI PREVIEW · UNVERIFIED] Which two study modes does B737 Mastery offer in its hybrid training design?',
    options: [
      'Study Flashcards (3D flip) & Adaptive Challenge (Quiz + Reinforcement)',
      'PDF Viewer Only',
      'Audio Podcast Only',
      'Offline Spreadsheet Only'
    ],
    correct_index: 0,
    answer_text: 'Study Flashcards & Adaptive Challenge.',
    explanation: 'Use Study Mode to warm up with 3D flip cards, then switch to Adaptive Challenge for objective tracking and sibling reinforcement.',
    yoda_tip: 'First understand with Study, then test yourself in Challenge.',
    source_ref: 'UI PREVIEW ONLY · NOT A BOEING MANUAL REFERENCE',
    verified: false
  }
];

const state = {
  user: null,
  profile: null,
  instructor: null,
  view: 'lobby', // 'lobby' | 'arena' | 'summary' | 'stats' | 'instructor'
  cards: [],
  progressMap: new Map(),
  sessions: [],
  sandboxMode: false,
  // Lobby selections
  aircraft: 'NG',
  ataChapter: '24',
  level: 1,
  mode: 'challenge',
  // Active session
  session: null,
  cardFlipped: false,
  answeredState: null, // null | { selectedIndex, isCorrect, reinforcementQueued, becameReinforced, xpDelta }
  // Instructor cache
  instructorData: null,
  importText: '',
  importStatus: null,
  accessSearch: '',
  accessStatus: null,
  editingName: false
};

const appRoot = document.getElementById('appRoot');
const topbar = document.getElementById('topbar');
const navInstructorBtn = document.getElementById('navInstructorBtn');
const signOutBtn = document.getElementById('signOutBtn');
const brandHomeBtn = document.getElementById('brandHomeBtn');

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getEffectiveCards() {
  return state.sandboxMode ? UI_SANDBOX_CARDS : state.cards;
}

async function boot() {
  const user = await getCurrentUser();
  if (!user) {
    renderLogin();
    return;
  }
  await initializeAuthenticatedUser(user);
}

async function initializeAuthenticatedUser(user) {
  state.user = user;
  appRoot.innerHTML = `<div class="login-shell">${renderMascotSVG('idle', 88)}<p class="sub">Loading your 737 Mastery profile &amp; cards…</p></div>`;

  try {
    const [instructor, accessRow] = await Promise.all([
      checkInstructorRole(user.id),
      checkMasteryAccess(user.email)
    ]);

    if (!instructor && !accessRow) {
      await signOut().catch(() => {});
      state.user = null;
      state.profile = null;
      state.instructor = null;
      renderLogin(`Access is not enabled for ${user.email || 'this account'}. Your 737 SWPM login is valid, but B737 Mastery requires whitelist approval — contact ipek.hakan@sunexpress.com.`);
      return;
    }

    const [profile, cards, progressRows, sessions] = await Promise.all([
      ensureProfile(user),
      fetchAllActiveCards(),
      fetchUserProgress(user.id),
      fetchUserSessions(user.id)
    ]);

    state.profile = profile;
    state.instructor = instructor;
    state.cards = cards;
    state.progressMap = new Map(progressRows.map((r) => [r.card_id, r]));
    state.sessions = sessions;
    state.aircraft = profile?.preferred_aircraft || 'NG';

    topbar.classList.remove('hidden');
    navInstructorBtn.classList.toggle('hidden', !instructor);
    setView('lobby');
  } catch (err) {
    renderLogin(`Could not load your training workspace: ${err.message}`);
  }
}

function setView(viewName) {
  state.view = viewName;
  document.querySelectorAll('.nav-btn[data-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });
  render();
}

function render() {
  if (!state.user) {
    topbar.classList.add('hidden');
    renderLogin();
    return;
  }
  if (state.view === 'lobby') renderLobby();
  else if (state.view === 'arena') renderArena();
  else if (state.view === 'summary') renderSummary();
  else if (state.view === 'stats') renderStats();
  else if (state.view === 'instructor') renderInstructor();
}

/* ==================== LOGIN VIEW ==================== */
function renderLogin(errorMsg = '') {
  topbar.classList.add('hidden');
  appRoot.innerHTML = `
    <div class="login-shell">
      ${renderMascotSVG('idle', 96)}
      <h1>B737 Mastery Dojo</h1>
      <p class="sub">Sign in with your existing <strong>737 SWPM</strong> technician account.</p>
      ${errorMsg ? `<div class="error-box">${escapeHtml(errorMsg)}</div>` : ''}
      <form id="loginForm">
        <div class="field">
          <label for="loginEmail">Work / Registered Email</label>
          <input id="loginEmail" type="email" autocomplete="email" placeholder="name@sunexpress.com" required />
        </div>
        <div class="field">
          <label for="loginPassword">Password</label>
          <input id="loginPassword" type="password" autocomplete="current-password" placeholder="••••••••" required />
        </div>
        <button type="submit" id="loginSubmitBtn" class="btn btn-primary btn-full">Enter the Dojo</button>
      </form>
      <p class="sub" style="margin-top:16px;font-size:12px;">
        Closed training access · Shared 737 SWPM Auth · Contact instructor for new accounts.
      </p>
    </div>
  `;

  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;
    const btn = document.getElementById('loginSubmitBtn');
    btn.disabled = true;
    btn.textContent = 'Verifying clearance…';
    try {
      const user = await signInWithEmail(email, password);
      await initializeAuthenticatedUser(user);
    } catch (err) {
      renderLogin(err.message || 'Sign-in failed. Check your email and password.');
    }
  });
}

/* ==================== LOBBY VIEW ==================== */
function renderLobby() {
  const effectiveCards = getEffectiveCards();
  const rank = getRankFromXp(state.profile?.xp || 0);
  const quote = state.sandboxMode
    ? 'UI Preview Sandbox active! Verified Boeing Training Manual cards load from Instructor Hub.'
    : getMascotQuote('lobby');

  const ataHeatmap = buildAtaHeatmap(effectiveCards, state.progressMap, state.aircraft);

  // Count cards matching current selection
  const matchingCount = effectiveCards.filter((c) => {
    if (c.aircraft !== state.aircraft) return false;
    if (state.ataChapter !== 'ALL' && c.ata_chapter !== state.ataChapter) return false;
    if (state.level !== 0 && Number(c.level) !== Number(state.level)) return false;
    if (state.mode === 'challenge' && c.card_type === 'flashcard') return false;
    return true;
  }).length;

  const emptyDbNotice = state.cards.length === 0 && !state.sandboxMode ? `
    <div class="panel" style="border-color:rgba(245,158,11,0.45);background:rgba(245,158,11,0.08);">
      <h3 style="color:#fde68a;">No Verified Training Cards Loaded Yet</h3>
      <p style="margin:0 0 12px;font-size:13.5px;color:#fef3c7;">
        Your Supabase schema is live and secured. Import verified Boeing 737 NG &amp; MAX cards extracted from NotebookLM via the Instructor Hub — or preview the UI mechanics right now in Sandbox mode.
      </p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        ${state.instructor ? `<button class="btn btn-amber" id="goImportBtn">Open Instructor JSON Importer</button>` : ''}
        <button class="btn btn-secondary" id="enableSandboxBtn">Try UI Preview Sandbox (3 Demo Cards)</button>
      </div>
    </div>
  ` : '';

  const sandboxBanner = state.sandboxMode ? `
    <div class="reinforcement-banner" style="justify-content:space-between;">
      <span>🧪 UI PREVIEW SANDBOX ACTIVE — 3 unverified demo cards (ATA 29 · 737-800 NG · L1)</span>
      <button class="btn btn-secondary" style="padding:6px 12px;font-size:12px;" id="exitSandboxBtn">Exit Preview</button>
    </div>
  ` : '';

  appRoot.innerHTML = `
    ${sandboxBanner}
    <section class="yoda-hero">
      <div class="yoda-hero-left">
        ${renderMascotSVG('idle', 92)}
        <div class="yoda-bubble">
          ${state.editingName ? `
            <form id="inlineNameForm" class="inline-name-form">
              <span class="yoda-name" style="margin:0;">Master Yoda ·</span>
              <input id="displayNameInput" type="text" maxlength="60" value="${escapeHtml(state.profile?.display_name || '')}" placeholder="Your name (e.g. Hakan İpek)" required />
              <button type="submit" class="btn btn-primary">Save</button>
              <button type="button" id="cancelNameBtn" class="btn btn-secondary">Cancel</button>
            </form>
          ` : `
            <div class="name-row">
              <span class="yoda-name" style="margin:0;">Master Yoda · ${escapeHtml(state.profile?.display_name || 'Technician')}</span>
              <button type="button" class="edit-name-btn" id="editNameBtn" title="Change your display name">✏️ Edit Name</button>
            </div>
          `}
          "${escapeHtml(quote)}"
        </div>
      </div>
      <div class="rank-stats">
        <div class="stat-chip">
          <span class="label">Rank</span>
          <span class="val green" style="font-size:14px;">${escapeHtml(rank.title)}</span>
        </div>
        <div class="stat-chip">
          <span class="label">Total XP</span>
          <span class="val sky">${state.profile?.xp || 0}</span>
        </div>
        <div class="stat-chip">
          <span class="label">Day Streak</span>
          <span class="val amber">🔥 ${state.profile?.streak_days || 0}</span>
        </div>
      </div>
    </section>

    ${emptyDbNotice}

    <!-- Step 1: Aircraft Type -->
    <section class="step-section">
      <div class="step-head">
        <span class="step-num">1</span>
        <h2>Select Aircraft Track</h2>
      </div>
      <div class="choice-grid four">
        ${AIRCRAFT_OPTIONS.map((ac) => {
          const count = effectiveCards.filter((c) => c.aircraft === ac.id).length;
          return `
            <button class="choice-card ${state.aircraft === ac.id ? 'selected' : ''}" data-aircraft="${ac.id}">
              <div class="top-row">
                <span class="title">${escapeHtml(ac.label)}</span>
                <span class="pill ${count > 0 ? 'green' : ''}">${count} cards</span>
              </div>
              <span class="pill sky">${escapeHtml(ac.badge)}</span>
              <div class="desc">${escapeHtml(ac.desc)}</div>
            </button>
          `;
        }).join('')}
      </div>
    </section>

    <!-- Step 2: ATA Chapter -->
    <section class="step-section">
      <div class="step-head">
        <span class="step-num">2</span>
        <h2>Select ATA Chapter</h2>
      </div>
      <div class="choice-grid ata-grid">
        ${ataHeatmap.map((ata) => {
          const pct = ata.total > 0 ? Math.round((ata.mastered / ata.total) * 100) : 0;
          return `
            <button class="choice-card ${state.ataChapter === ata.chapter ? 'selected' : ''}" data-ata="${ata.chapter}">
              <div class="top-row">
                <span class="title">${ata.icon} ATA ${escapeHtml(ata.chapter)}</span>
                <span class="pill ${ata.total > 0 ? 'green' : ''}">${ata.total} cards</span>
              </div>
              <div style="font-weight:700;font-size:14px;">${escapeHtml(ata.title)}</div>
              <div class="desc">Mastery: ${pct}% (${ata.mastered}/${ata.total})</div>
              <div class="progress-bar-track"><div class="progress-bar-fill" style="width:${pct}%"></div></div>
            </button>
          `;
        }).join('')}
        <button class="choice-card ${state.ataChapter === 'ALL' ? 'selected' : ''}" data-ata="ALL">
          <div class="top-row">
            <span class="title">🧭 All Chapters</span>
            <span class="pill sky">Mixed</span>
          </div>
          <div style="font-weight:700;font-size:14px;">Cross-ATA Ramp Check</div>
          <div class="desc">Mix all available chapters for ${escapeHtml(state.aircraft)}</div>
        </button>
      </div>
    </section>

    <!-- Step 3: Technician Level -->
    <section class="step-section">
      <div class="step-head">
        <span class="step-num">3</span>
        <h2>Select Technician Level</h2>
      </div>
      <div class="choice-grid four">
        ${LEVEL_OPTIONS.map((lv) => {
          const lvCount = effectiveCards.filter((c) =>
            c.aircraft === state.aircraft &&
            (state.ataChapter === 'ALL' || c.ata_chapter === state.ataChapter) &&
            (lv.id === 0 || Number(c.level) === lv.id)
          ).length;
          return `
            <button class="choice-card ${state.level === lv.id ? 'selected' : ''}" data-level="${lv.id}">
              <div class="top-row">
                <span class="title">${escapeHtml(lv.name)}</span>
                <span class="pill ${lvCount > 0 ? 'amber' : ''}">${lvCount}</span>
              </div>
              <span class="pill">${escapeHtml(lv.part66)}</span>
              <div class="desc">${escapeHtml(lv.desc)}</div>
            </button>
          `;
        }).join('')}
      </div>
    </section>

    <!-- Launch Bar -->
    <section class="launch-bar">
      <div>
        <div style="font-size:12px;color:var(--text-muted);margin-bottom:6px;font-weight:700;">TRAINING MODE</div>
        <div class="mode-toggle">
          <button class="mode-opt ${state.mode === 'challenge' ? 'active' : ''}" data-mode="challenge">⚔️ Adaptive Challenge</button>
          <button class="mode-opt ${state.mode === 'study' ? 'active' : ''}" data-mode="study">🃏 Study Flashcards</button>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
        <span style="font-size:13px;color:var(--text-muted);">
          Ready: <strong style="color:var(--text);">${matchingCount}</strong> cards
        </span>
        <button class="btn btn-primary" id="startSessionBtn" ${matchingCount === 0 ? 'disabled' : ''}>
          Start ${state.mode === 'challenge' ? 'Adaptive Challenge' : 'Study Session'} →
        </button>
      </div>
    </section>
  `;

  appRoot.querySelectorAll('[data-aircraft]').forEach((el) => {
    el.addEventListener('click', () => { state.aircraft = el.dataset.aircraft; renderLobby(); });
  });
  appRoot.querySelectorAll('[data-ata]').forEach((el) => {
    el.addEventListener('click', () => { state.ataChapter = el.dataset.ata; renderLobby(); });
  });
  appRoot.querySelectorAll('[data-level]').forEach((el) => {
    el.addEventListener('click', () => { state.level = Number(el.dataset.level); renderLobby(); });
  });
  appRoot.querySelectorAll('[data-mode]').forEach((el) => {
    el.addEventListener('click', () => { state.mode = el.dataset.mode; renderLobby(); });
  });

  document.getElementById('startSessionBtn')?.addEventListener('click', () => startSession());
  document.getElementById('goImportBtn')?.addEventListener('click', () => setView('instructor'));
  document.getElementById('enableSandboxBtn')?.addEventListener('click', () => {
    state.sandboxMode = true;
    state.aircraft = 'NG';
    state.ataChapter = '29';
    state.level = 1;
    state.mode = 'challenge';
    renderLobby();
  });
  document.getElementById('exitSandboxBtn')?.addEventListener('click', () => {
    state.sandboxMode = false;
    renderLobby();
  });
  document.getElementById('editNameBtn')?.addEventListener('click', () => {
    state.editingName = true;
    renderLobby();
    document.getElementById('displayNameInput')?.focus();
  });
  document.getElementById('cancelNameBtn')?.addEventListener('click', () => {
    state.editingName = false;
    renderLobby();
  });
  document.getElementById('inlineNameForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = document.getElementById('displayNameInput')?.value || '';
    try {
      state.profile = await updateDisplayName(state.user.id, val);
      state.editingName = false;
      state.instructorData = null;
      renderLobby();
    } catch (err) {
      alert(err.message || 'Could not update display name.');
    }
  });
}

function startSession(conceptFilter = null) {
  const effectiveCards = getEffectiveCards();
  const sess = createAdaptiveSession({
    allCards: effectiveCards,
    progressMap: state.progressMap,
    aircraft: conceptFilter ? null : state.aircraft,
    ataChapter: conceptFilter ? 'ALL' : state.ataChapter,
    level: conceptFilter ? 0 : state.level,
    mode: state.mode,
    conceptFilter
  });
  if (!sess) return;
  state.session = sess;
  state.cardFlipped = false;
  state.answeredState = null;
  setView('arena');
}

/* ==================== ARENA VIEW ==================== */
function renderArena() {
  const sess = state.session;
  if (!sess || sess.index >= sess.queue.length) {
    finishSession();
    return;
  }

  const item = sess.queue[sess.index];
  const card = item.card;
  const pct = Math.round(((sess.index) / sess.queue.length) * 100);
  const levelLabel = card.level === 1 ? 'L1 Padawan' : card.level === 2 ? 'L2 Knight' : 'L3 Master';

  const reinforcementBanner = item.isReinforcement ? `
    <div class="reinforcement-banner">
      ⚡ Adaptive Reinforcement — Same concept, fresh angle: <u>${escapeHtml(card.concept_title)}</u>
    </div>
  ` : '';

  const headerHtml = `
    <div class="arena-header">
      <div class="arena-meta">
        <button class="btn btn-secondary" style="padding:7px 12px;font-size:12px;" id="quitArenaBtn">← Dojo</button>
        <span class="pill sky">${escapeHtml(card.aircraft)}</span>
        <span class="pill">ATA ${escapeHtml(card.ata_chapter)}</span>
        <span class="pill amber">${levelLabel}</span>
        ${!card.verified ? `<span class="pill danger">UNVERIFIED PREVIEW</span>` : ''}
      </div>
      <div class="arena-meta">
        <span class="pill green">Card ${sess.index + 1} / ${sess.queue.length}</span>
        <span class="pill amber">🔥 ${sess.streak}</span>
        <span class="pill sky">+${sess.xpEarned} XP</span>
      </div>
    </div>
    <div class="arena-progress"><div class="arena-progress-fill" style="width:${pct}%"></div></div>
    ${reinforcementBanner}
  `;

  if (sess.mode === 'study' || card.card_type === 'flashcard') {
    renderStudyCard(headerHtml, item);
  } else {
    renderChallengeCard(headerHtml, item);
  }
}

function renderStudyCard(headerHtml, item) {
  const card = item.card;
  appRoot.innerHTML = `
    <div class="arena-wrap">
      ${headerHtml}
      <div class="flip-scene">
        <div class="flip-card ${state.cardFlipped ? 'flipped' : ''}" id="studyFlipCard">
          <div class="flip-face front">
            <div>
              <span class="pill green">${escapeHtml(card.concept_title)}</span>
              <div class="card-prompt">${escapeHtml(card.prompt)}</div>
            </div>
            <div>
              <div class="yoda-coach-row">
                ${renderMascotSVG('idle', 48)}
                <span>${escapeHtml(getMascotQuote('study'))}</span>
              </div>
              <div class="source-ref">
                <span>Tap card or press <strong>Space</strong> to flip</span>
                <span>${escapeHtml(card.card_code)}</span>
              </div>
            </div>
          </div>

          <div class="flip-face back">
            <div>
              <span class="pill green">Answer · ${escapeHtml(card.concept_title)}</span>
              <div class="card-answer-title">${escapeHtml(card.answer_text)}</div>
              <div class="card-explanation">${escapeHtml(card.explanation)}</div>
              ${card.yoda_tip ? `
                <div class="yoda-coach-row">
                  ${renderMascotSVG('happy', 48)}
                  <span><strong>Master Yoda Tip:</strong> ${escapeHtml(card.yoda_tip)}</span>
                </div>
              ` : ''}
            </div>
            <div class="source-ref">
              <span>Ref: ${escapeHtml(card.source_ref)}</span>
              <span>${escapeHtml(card.card_code)}</span>
            </div>
          </div>
        </div>
      </div>

      ${!state.cardFlipped ? `
        <button class="btn btn-primary btn-full" id="flipNowBtn">Reveal Answer (Space)</button>
      ` : `
        <div class="study-actions">
          <button class="btn btn-danger" data-rate="again">Again · Queue Similar</button>
          <button class="btn btn-secondary" data-rate="good">Good · Got It</button>
          <button class="btn btn-primary" data-rate="easy">Mastered ★</button>
        </div>
      `}
    </div>
  `;

  document.getElementById('quitArenaBtn').addEventListener('click', () => setView('lobby'));
  const flipHandler = () => {
    state.cardFlipped = !state.cardFlipped;
    renderArena();
  };
  document.getElementById('studyFlipCard').addEventListener('click', flipHandler);
  document.getElementById('flipNowBtn')?.addEventListener('click', flipHandler);

  appRoot.querySelectorAll('[data-rate]').forEach((btn) => {
    btn.addEventListener('click', () => handleStudyRating(item, btn.dataset.rate));
  });
}

async function handleStudyRating(item, rating) {
  const isCorrect = rating !== 'again';
  recordSessionAnswer(state.session, item, isCorrect);

  if (!state.sandboxMode && state.user) {
    try {
      const updated = await upsertCardProgress(
        state.user.id,
        item.card.id,
        state.progressMap.get(item.card.id),
        { isCorrect, mode: 'study', rating }
      );
      state.progressMap.set(item.card.id, updated);
    } catch (e) {
      console.warn('Progress save warning:', e.message);
    }
  }

  state.session.index += 1;
  state.cardFlipped = false;
  renderArena();
}

function renderChallengeCard(headerHtml, item) {
  const card = item.card;
  const ans = state.answeredState;
  const letters = ['A', 'B', 'C', 'D'];

  let feedbackHtml = '';
  if (ans) {
    const mood = ans.isCorrect ? (ans.becameReinforced ? 'master' : 'happy') : 'wrong';
    const quoteKey = ans.isCorrect ? (ans.becameReinforced ? 'reinforced' : 'correct') : 'wrong';
    feedbackHtml = `
      <div class="feedback-panel ${ans.isCorrect ? 'is-correct' : 'is-wrong'}">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <strong style="font-size:15px;color:${ans.isCorrect ? 'var(--yoda)' : 'var(--danger)'};">
            ${ans.isCorrect
              ? (ans.becameReinforced ? '⚡ Concept Reinforced! (+' + ans.xpDelta + ' XP)' : '✓ Correct! (+' + ans.xpDelta + ' XP)')
              : '✕ Not quite — let\'s lock this concept in'}
          </strong>
          ${ans.reinforcementQueued ? `<span class="pill amber">⚡ Sibling question queued ahead</span>` : ''}
        </div>
        <div class="card-explanation" style="margin-top:10px;">
          <strong>Why:</strong> ${escapeHtml(card.explanation)}
        </div>
        <div class="yoda-coach-row">
          ${renderMascotSVG(mood, 52)}
          <div>
            <div>${escapeHtml(card.yoda_tip || getMascotQuote(quoteKey))}</div>
            ${card.yoda_tip ? `<div style="font-size:12px;color:#86efac;margin-top:3px;">"${escapeHtml(getMascotQuote(quoteKey))}"</div>` : ''}
          </div>
        </div>
        <div class="source-ref">
          <span>Ref: ${escapeHtml(card.source_ref)}</span>
          <button class="btn btn-primary" id="nextCardBtn">Next Card (Enter) →</button>
        </div>
      </div>
    `;
  }

  appRoot.innerHTML = `
    <div class="arena-wrap">
      ${headerHtml}
      <div class="challenge-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="pill green">${escapeHtml(card.concept_title)}</span>
          <span class="pill">${card.card_type === 'scenario' ? '🛠️ Field Scenario' : card.card_type === 'tf' ? 'True / False' : 'Multiple Choice'}</span>
        </div>
        <div class="card-prompt">${escapeHtml(card.prompt)}</div>

        <div class="options-list">
          ${(card.options || []).map((opt, idx) => {
            let cls = '';
            if (ans) {
              if (idx === Number(card.correct_index)) cls = 'correct';
              else if (idx === ans.selectedIndex) cls = 'wrong';
            }
            return `
              <button class="opt-btn ${cls}" data-opt="${idx}" ${ans ? 'disabled' : ''}>
                <span class="opt-letter">${letters[idx] || idx + 1}</span>
                <span>${escapeHtml(opt)}</span>
              </button>
            `;
          }).join('')}
        </div>

        ${feedbackHtml}
      </div>
    </div>
  `;

  document.getElementById('quitArenaBtn').addEventListener('click', () => setView('lobby'));
  appRoot.querySelectorAll('[data-opt]').forEach((btn) => {
    btn.addEventListener('click', () => handleChallengeAnswer(item, Number(btn.dataset.opt)));
  });
  document.getElementById('nextCardBtn')?.addEventListener('click', () => {
    state.session.index += 1;
    state.answeredState = null;
    renderArena();
  });
}

async function handleChallengeAnswer(item, selectedIndex) {
  if (state.answeredState) return;
  const isCorrect = selectedIndex === Number(item.card.correct_index);
  const res = recordSessionAnswer(state.session, item, isCorrect);

  state.answeredState = {
    selectedIndex,
    isCorrect,
    reinforcementQueued: res.queuedReinforcement,
    becameReinforced: res.becameReinforced,
    xpDelta: res.xpDelta
  };
  renderArena();

  if (!state.sandboxMode && state.user) {
    try {
      const updated = await upsertCardProgress(
        state.user.id,
        item.card.id,
        state.progressMap.get(item.card.id),
        { isCorrect, mode: 'challenge', rating: isCorrect ? 'correct' : 'wrong' }
      );
      state.progressMap.set(item.card.id, updated);
    } catch (e) {
      console.warn('Progress save warning:', e.message);
    }
  }
}

async function finishSession() {
  const sess = state.session;
  const total = sess.correctCount + sess.wrongCount;
  const durationSec = Math.max(1, Math.round((Date.now() - sess.startedAt) / 1000));
  const reinforcedList = Array.from(sess.reinforcedConcepts);
  const stillWeak = Array.from(sess.missedConcepts).filter((t) => !sess.reinforcedConcepts.has(t));

  if (!state.sandboxMode && state.user && total > 0) {
    try {
      const saved = await saveSessionAndUpdateProfile(
        state.user.id,
        state.profile,
        {
          aircraft: sess.aircraft || 'NG',
          ata_chapter: sess.ataChapter || 'ALL',
          level: sess.level === 0 ? 2 : sess.level,
          mode: sess.mode,
          total_cards: total,
          correct_cards: sess.correctCount,
          wrong_cards: sess.wrongCount,
          reinforced_concepts: reinforcedList,
          weak_concepts: stillWeak,
          xp_earned: sess.xpEarned,
          duration_sec: durationSec
        },
        sess.attempts
      );
      state.profile = saved.profile;
      state.sessions = [saved.session, ...state.sessions].slice(0, 20);
    } catch (e) {
      console.warn('Session save warning:', e.message);
    }
  }

  state.view = 'summary';
  renderSummary();
}

/* ==================== SUMMARY VIEW ==================== */
function renderSummary() {
  const sess = state.session;
  const total = Math.max(1, sess.correctCount + sess.wrongCount);
  const acc = Math.round((sess.correctCount / total) * 100);
  const mood = acc >= 80 ? 'master' : acc >= 55 ? 'happy' : 'coach';
  const quote = getMascotQuote(acc >= 80 ? 'completeHigh' : acc >= 55 ? 'completeMid' : 'completeLow');
  const reinforced = Array.from(sess.reinforcedConcepts);
  const stillWeak = Array.from(sess.missedConcepts).filter((t) => !sess.reinforcedConcepts.has(t));

  appRoot.innerHTML = `
    <div class="arena-wrap">
      <div class="panel summary-hero">
        ${renderMascotSVG(mood, 108)}
        <div class="summary-score">${acc}%</div>
        <h2 style="margin:6px 0 8px;">Session Complete · +${sess.xpEarned} XP</h2>
        <p style="color:#dcfce7;max-width:520px;margin:0 auto 18px;">"${escapeHtml(quote)}"</p>

        <div class="stats-grid" style="text-align:left;">
          <div class="kpi-card"><div class="k-label">Answered</div><div class="k-val">${total}</div></div>
          <div class="kpi-card"><div class="k-label">Correct</div><div class="k-val" style="color:var(--yoda);">${sess.correctCount}</div></div>
          <div class="kpi-card"><div class="k-label">Best Streak</div><div class="k-val" style="color:var(--amber);">🔥 ${sess.bestStreak}</div></div>
          <div class="kpi-card"><div class="k-label">Reinforcements</div><div class="k-val" style="color:var(--sky);">⚡ ${reinforced.length}</div></div>
        </div>

        ${reinforced.length > 0 ? `
          <div class="success-box" style="margin-bottom:12px;">
            <strong>Reinforced in this session:</strong> ${reinforced.map(escapeHtml).join(', ')}
          </div>
        ` : ''}

        ${stillWeak.length > 0 ? `
          <div class="error-box" style="margin-bottom:14px;">
            <strong>Needs one more pass:</strong> ${stillWeak.map(escapeHtml).join(', ')}
          </div>
        ` : ''}

        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:16px;">
          ${stillWeak.length > 0 ? `<button class="btn btn-amber" id="retryWeakBtn">Retry Weak Concepts</button>` : ''}
          <button class="btn btn-primary" id="backLobbyBtn">Back to Dojo</button>
          <button class="btn btn-secondary" id="viewStatsBtn">View My Progress</button>
        </div>
      </div>
    </div>
  `;

  document.getElementById('backLobbyBtn').addEventListener('click', () => setView('lobby'));
  document.getElementById('viewStatsBtn').addEventListener('click', () => setView('stats'));
  document.getElementById('retryWeakBtn')?.addEventListener('click', () => startSession(stillWeak));
}

/* ==================== STATS VIEW ==================== */
function renderStats() {
  const rank = getRankFromXp(state.profile?.xp || 0);
  const progressList = Array.from(state.progressMap.values());
  const masteredCount = progressList.filter((p) => p.mastery_status === 'mastered' || p.mastery_status === 'reinforced').length;
  const totalCorrect = progressList.reduce((s, p) => s + p.correct_count, 0);
  const totalAttempts = progressList.reduce((s, p) => s + p.attempts, 0);
  const overallAcc = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;

  const heatmap = buildAtaHeatmap(state.cards, state.progressMap, 'ALL');
  const weakConcepts = computeWeakConcepts(state.cards, state.progressMap, 6);

  appRoot.innerHTML = `
    <div class="panel" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
      <div style="display:flex;align-items:center;gap:12px;">
        ${renderMascotSVG('idle', 56)}
        <div>
          <div style="font-size:11px;color:var(--text-muted);text-transform:uppercase;font-weight:700;">Technician Profile</div>
          <strong style="font-size:16px;">${escapeHtml(state.profile?.display_name || 'Technician')}</strong>
          <span style="font-size:12px;color:var(--text-muted);margin-left:8px;">${escapeHtml(state.profile?.email || '')}</span>
        </div>
      </div>
      <form id="statsNameForm" class="inline-name-form" style="margin:0;">
        <input id="statsNameInput" type="text" maxlength="60" value="${escapeHtml(state.profile?.display_name || '')}" placeholder="Display name" required />
        <button type="submit" class="btn btn-secondary">Update Name</button>
      </form>
    </div>

    <div class="stats-grid">
      <div class="kpi-card">
        <div class="k-label">Current Rank</div>
        <div class="k-val" style="font-size:18px;color:var(--yoda);">${escapeHtml(rank.title)}</div>
        <div class="progress-bar-track"><div class="progress-bar-fill" style="width:${rank.pct}%"></div></div>
      </div>
      <div class="kpi-card">
        <div class="k-label">Total XP &amp; Streak</div>
        <div class="k-val" style="color:var(--sky);">${state.profile?.xp || 0} <span style="font-size:16px;color:var(--amber);">🔥${state.profile?.streak_days || 0}</span></div>
      </div>
      <div class="kpi-card">
        <div class="k-label">Cards Mastered</div>
        <div class="k-val" style="color:var(--yoda);">${masteredCount} <span style="font-size:15px;color:var(--text-muted);">/ ${state.cards.length}</span></div>
      </div>
      <div class="kpi-card">
        <div class="k-label">Overall Accuracy</div>
        <div class="k-val">${overallAcc}%</div>
      </div>
    </div>

    <div class="panel">
      <h3>ATA Chapter Mastery Heatmap</h3>
      <div class="heatmap-grid">
        ${heatmap.map((h) => {
          const pct = h.total > 0 ? Math.round((h.mastered / h.total) * 100) : 0;
          const cls = h.total === 0 ? '' : pct >= 75 ? 'lvl-high' : pct >= 35 ? 'lvl-mid' : 'lvl-low';
          return `
            <div class="heat-cell ${cls}">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong>${h.icon} ATA ${escapeHtml(h.chapter)} · ${escapeHtml(h.title)}</strong>
                <span class="pill ${pct >= 75 ? 'green' : pct >= 35 ? 'amber' : ''}">${pct}%</span>
              </div>
              <div style="font-size:12.5px;color:var(--text-muted);margin-top:6px;">
                ${h.mastered} mastered / ${h.total} cards · ${h.attemptsTotal} attempts
              </div>
              <div class="progress-bar-track"><div class="progress-bar-fill" style="width:${pct}%"></div></div>
            </div>
          `;
        }).join('')}
      </div>
    </div>

    <div class="panel">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px;">
        <h3 style="margin:0;">Top Concepts to Reinforce</h3>
        ${weakConcepts.length > 0 ? `<button class="btn btn-amber" style="padding:8px 14px;font-size:12.5px;" id="practiceWeakAllBtn">Practice Weak Spots →</button>` : ''}
      </div>
      ${weakConcepts.length === 0
        ? `<p style="color:var(--text-muted);font-size:13.5px;margin:0;">No weak concepts logged yet. Complete a Challenge session to build your reinforcement map.</p>`
        : `<div class="table-wrap"><table class="data-table">
            <thead><tr><th>Concept</th><th>Track</th><th>ATA</th><th>Accuracy</th><th>Misses</th></tr></thead>
            <tbody>
              ${weakConcepts.map((w) => `
                <tr>
                  <td><strong>${escapeHtml(w.concept_title)}</strong><br><span style="font-size:11px;color:var(--text-muted);">${escapeHtml(w.concept_tag)}</span></td>
                  <td><span class="pill sky">${escapeHtml(w.aircraft)}</span></td>
                  <td>ATA ${escapeHtml(w.ata_chapter)}</td>
                  <td><span class="pill ${w.accuracy < 60 ? 'danger' : 'amber'}">${w.accuracy}%</span></td>
                  <td>${w.wrong}</td>
                </tr>
              `).join('')}
            </tbody>
          </table></div>`
      }
    </div>

    <div class="panel">
      <h3>Recent Training Sessions</h3>
      ${state.sessions.length === 0
        ? `<p style="color:var(--text-muted);font-size:13.5px;margin:0;">No completed sessions yet.</p>`
        : `<div class="table-wrap"><table class="data-table">
            <thead><tr><th>Date</th><th>Track</th><th>ATA</th><th>Mode</th><th>Score</th><th>XP</th></tr></thead>
            <tbody>
              ${state.sessions.map((s) => {
                const pct = s.total_cards > 0 ? Math.round((s.correct_cards / s.total_cards) * 100) : 0;
                return `
                  <tr>
                    <td>${new Date(s.completed_at).toLocaleDateString()}</td>
                    <td><span class="pill sky">${escapeHtml(s.aircraft)}</span></td>
                    <td>ATA ${escapeHtml(s.ata_chapter)}</td>
                    <td>${escapeHtml(s.mode)}</td>
                    <td><span class="pill ${pct >= 80 ? 'green' : pct >= 55 ? 'amber' : 'danger'}">${pct}% (${s.correct_cards}/${s.total_cards})</span></td>
                    <td>+${s.xp_earned}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table></div>`
      }
    </div>
  `;

  document.getElementById('practiceWeakAllBtn')?.addEventListener('click', () => {
    state.mode = 'challenge';
    startSession(weakConcepts.map((w) => w.concept_tag));
  });
  document.getElementById('statsNameForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = document.getElementById('statsNameInput')?.value || '';
    try {
      state.profile = await updateDisplayName(state.user.id, val);
      state.instructorData = null;
      renderStats();
    } catch (err) {
      alert(err.message || 'Could not update display name.');
    }
  });
}

/* ==================== INSTRUCTOR HUB ==================== */
async function renderInstructor() {
  if (!state.instructor) {
    setView('lobby');
    return;
  }

  if (!state.instructorData) {
    appRoot.innerHTML = `<div class="panel"><p>Loading class analytics…</p></div>`;
    try {
      state.instructorData = await fetchInstructorDashboardData();
    } catch (e) {
      appRoot.innerHTML = `<div class="error-box">Could not load instructor analytics: ${escapeHtml(e.message)}</div>`;
      return;
    }
  }

  const { profiles, sessions, attempts, accessList = [] } = state.instructorData;
  const totalSessions = sessions.length;
  const avgAcc = sessions.length > 0
    ? Math.round(sessions.reduce((s, r) => s + (r.total_cards ? (r.correct_cards / r.total_cards) * 100 : 0), 0) / sessions.length)
    : 0;
  const myEmailLower = String(state.user?.email || '').trim().toLowerCase();
  const accessFeedback = state.accessStatus
    ? `<div class="${state.accessStatus.ok ? 'success-box' : 'error-box'}" style="margin-bottom:12px;">${escapeHtml(state.accessStatus.message)}</div>`
    : '';
  const buildAccessRowsHtml = (filterStr = '') => {
    const q = String(filterStr || '').trim().toLowerCase();
    const filtered = q
      ? accessList.filter((a) => a.email.toLowerCase().includes(q) || String(a.note || '').toLowerCase().includes(q))
      : accessList;
    if (filtered.length === 0) {
      return `<tr><td colspan="4" style="color:var(--text-muted);text-align:center;">No matching emails in whitelist.</td></tr>`;
    }
    return filtered.map((a) => {
      const isSelf = a.email.toLowerCase() === myEmailLower;
      const addedDate = a.added_at ? new Date(a.added_at).toLocaleDateString() : '—';
      return `
        <tr>
          <td><strong>${escapeHtml(a.email)}</strong>${isSelf ? ` <span class="pill green" style="margin-left:6px;">You</span>` : ''}</td>
          <td style="color:var(--text-muted);">${escapeHtml(a.note || '—')}</td>
          <td style="color:var(--text-muted);white-space:nowrap;">${addedDate}</td>
          <td style="text-align:right;white-space:nowrap;">
            <button class="btn btn-danger btn-sm" data-revoke-email="${escapeHtml(a.email)}" ${isSelf ? 'disabled title="Instructor accounts retain access"' : ''}>Revoke</button>
          </td>
        </tr>
      `;
    }).join('');
  };

  // Aggregate struggled concepts across class
  const conceptStats = new Map();
  for (const a of attempts) {
    const row = conceptStats.get(a.concept_tag) || { tag: a.concept_tag, total: 0, wrong: 0 };
    row.total += 1;
    if (!a.is_correct) row.wrong += 1;
    conceptStats.set(a.concept_tag, row);
  }
  const hardest = Array.from(conceptStats.values())
    .filter((r) => r.wrong > 0)
    .map((r) => ({ ...r, missRate: Math.round((r.wrong / r.total) * 100) }))
    .sort((a, b) => b.missRate - a.missRate || b.wrong - a.wrong)
    .slice(0, 8);

  const importFeedback = state.importStatus
    ? `<div class="${state.importStatus.ok ? 'success-box' : 'error-box'}" style="margin-bottom:12px;">
        ${escapeHtml(state.importStatus.message)}
        ${state.importStatus.details?.length ? `<ul style="margin:6px 0 0 18px;padding:0;">${state.importStatus.details.map((d) => `<li>${escapeHtml(d)}</li>`).join('')}</ul>` : ''}
      </div>`
    : '';

  appRoot.innerHTML = `
    <div class="panel" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
      <div style="display:flex;align-items:center;gap:12px;">
        ${renderMascotSVG('idle', 56)}
        <div>
          <div style="font-size:11px;color:var(--text-muted);text-transform:uppercase;font-weight:700;">Technician Profile</div>
          <strong style="font-size:16px;">${escapeHtml(state.profile?.display_name || 'Technician')}</strong>
          <span style="font-size:12px;color:var(--text-muted);margin-left:8px;">${escapeHtml(state.profile?.email || '')}</span>
        </div>
      </div>
      <form id="statsNameForm" class="inline-name-form" style="margin:0;">
        <input id="statsNameInput" type="text" maxlength="60" value="${escapeHtml(state.profile?.display_name || '')}" placeholder="Display name" required />
        <button type="submit" class="btn btn-secondary">Update Name</button>
      </form>
    </div>

    <div class="stats-grid">
      <div class="kpi-card"><div class="k-label">Active Trainees</div><div class="k-val" style="color:var(--sky);">${profiles.length}</div></div>
      <div class="kpi-card"><div class="k-label">Published Cards</div><div class="k-val" style="color:var(--yoda);">${state.cards.length}</div></div>
      <div class="kpi-card"><div class="k-label">Completed Sessions</div><div class="k-val">${totalSessions}</div></div>
      <div class="kpi-card"><div class="k-label">Class Avg Accuracy</div><div class="k-val" style="color:var(--amber);">${avgAcc}%</div></div>
    </div>

    <div class="panel">
      <h3>📥 NotebookLM JSON Card Importer (Verified Bulk Upsert)</h3>
      <p style="font-size:13px;color:var(--text-muted);margin:0 0 12px;">
        Paste the JSON array generated from <code>737 NG</code>, <code>737 MAX</code>, or <code>737-10 (MAX10)</code> training manuals (or upload a <code>.json</code> file). Valid <code>aircraft</code> values: <code>NG</code>, <code>MAX</code>, <code>DIFF</code>, <code>MAX10</code>. Existing <code>card_code</code> entries update cleanly without duplicates.
      </p>
      ${importFeedback}
      <div class="field">
        <input type="file" id="jsonFileInput" accept=".json,application/json" />
      </div>
      <div class="field">
        <textarea id="jsonImportTextarea" rows="8" placeholder='[{"card_code":"NG-29-L1-PTU-01","aircraft":"NG","ata_chapter":"29",...}]'>${escapeHtml(state.importText)}</textarea>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <button class="btn btn-secondary" id="validateJsonBtn">Validate Schema</button>
        <button class="btn btn-primary" id="uploadJsonBtn">Upload Verified Cards to Supabase</button>
        <button class="btn btn-secondary" id="refreshInstructorBtn">Refresh Class Data</button>
      </div>
    </div>

    <div class="panel">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
        <h3 style="margin:0;">🔐 Access Whitelist (<code>mastery_access</code>)</h3>
        <span class="pill sky" id="accessCountPill">${accessList.length} allowed emails</span>
      </div>
      <p style="font-size:13px;color:var(--text-muted);margin:0 0 12px;">
        Only emails in this list (plus instructors) can access B737 Mastery. Users sign in with their existing 737 SWPM credentials; edits sync directly with Supabase <code>public.mastery_access</code>.
      </p>
      ${accessFeedback}
      <form id="addAccessForm" class="access-form-row">
        <input id="accessEmailInput" type="email" placeholder="name@sunexpress.com" required />
        <input id="accessNoteInput" type="text" maxlength="120" placeholder="Note (e.g. Line MX / MAX 10)" />
        <button type="submit" class="btn btn-primary">Grant Access</button>
      </form>
      <div class="field" style="margin-bottom:10px;">
        <input id="accessSearchInput" type="search" value="${escapeHtml(state.accessSearch)}" placeholder="Filter whitelist by email or note…" />
      </div>
      <div class="table-wrap scroll-y">
        <table class="data-table">
          <thead><tr><th>Email</th><th>Note</th><th>Added</th><th style="text-align:right;">Action</th></tr></thead>
          <tbody id="accessTableBody">
            ${buildAccessRowsHtml(state.accessSearch)}
          </tbody>
        </table>
      </div>
    </div>

    <div class="panel">
      <h3>Class-Wide Hardest Concepts</h3>
      ${hardest.length === 0
        ? `<p style="color:var(--text-muted);font-size:13.5px;margin:0;">No miss data recorded yet.</p>`
        : `<div class="table-wrap"><table class="data-table">
            <thead><tr><th>Concept Tag</th><th>Total Attempts</th><th>Misses</th><th>Miss Rate</th></tr></thead>
            <tbody>
              ${hardest.map((h) => `
                <tr>
                  <td><code>${escapeHtml(h.tag)}</code></td>
                  <td>${h.total}</td>
                  <td>${h.wrong}</td>
                  <td><span class="pill danger">${h.missRate}%</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table></div>`
      }
    </div>

    <div class="panel">
      <h3>Technician Leaderboard &amp; Progress</h3>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Technician</th><th>Email</th><th>Rank</th><th>XP</th><th>Streak</th><th>Last Study</th></tr></thead>
          <tbody>
            ${profiles.map((p) => `
              <tr>
                <td><strong>${escapeHtml(p.display_name || '—')}</strong></td>
                <td>${escapeHtml(p.email)}</td>
                <td><span class="pill green">${escapeHtml(getRankFromXp(p.xp).title)}</span></td>
                <td>${p.xp}</td>
                <td>🔥 ${p.streak_days}</td>
                <td>${p.last_study_date || '—'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById('jsonFileInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    state.importText = await file.text();
    document.getElementById('jsonImportTextarea').value = state.importText;
  });

  document.getElementById('validateJsonBtn').addEventListener('click', () => {
    state.importText = document.getElementById('jsonImportTextarea').value;
    const res = validateImportPayload(state.importText);
    state.importStatus = res.ok
      ? {
          ok: true,
          message: `Valid JSON! ${res.cards.length} cards ready to upload.`,
          details: res.warnings
        }
      : { ok: false, message: `Validation failed (${res.errors.length} errors):`, details: res.errors.slice(0, 12) };
    renderInstructor();
  });

  document.getElementById('uploadJsonBtn').addEventListener('click', async () => {
    state.importText = document.getElementById('jsonImportTextarea').value;
    const res = validateImportPayload(state.importText);
    if (!res.ok) {
      state.importStatus = { ok: false, message: 'Fix validation errors before upload:', details: res.errors.slice(0, 12) };
      renderInstructor();
      return;
    }
    try {
      const uploaded = await bulkUpsertCards(state.user.id, res.cards);
      state.cards = await fetchAllActiveCards();
      state.sandboxMode = false;
      state.importText = '';
      state.importStatus = {
        ok: true,
        message: `Uploaded ${uploaded.length} cards to Supabase! Total active cards: ${state.cards.length}.`,
        details: res.warnings
      };
      renderInstructor();
    } catch (err) {
      state.importStatus = { ok: false, message: `Upload failed: ${err.message}`, details: [] };
      renderInstructor();
    }
  });

  document.getElementById('refreshInstructorBtn').addEventListener('click', () => {
    state.instructorData = null;
    state.accessStatus = null;
    renderInstructor();
  });

  const bindRevokeHandlers = () => {
    appRoot.querySelectorAll('[data-revoke-email]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const email = btn.dataset.revokeEmail;
        if (!email || !confirm(`Revoke B737 Mastery access for ${email}?`)) return;
        btn.disabled = true;
        try {
          await removeMasteryAccess(email);
          state.instructorData.accessList = state.instructorData.accessList.filter((a) => a.email !== email);
          state.accessStatus = { ok: true, message: `Revoked access for ${email}.` };
          renderInstructor();
        } catch (err) {
          state.accessStatus = { ok: false, message: `Could not revoke ${email}: ${err.message}` };
          renderInstructor();
        }
      });
    });
  };
  bindRevokeHandlers();

  document.getElementById('addAccessForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const emailVal = document.getElementById('accessEmailInput')?.value || '';
    const noteVal = document.getElementById('accessNoteInput')?.value || '';
    try {
      const added = await addMasteryAccess(emailVal, noteVal);
      const next = state.instructorData.accessList.filter((a) => a.email !== added.email);
      next.push(added);
      next.sort((a, b) => a.email.localeCompare(b.email));
      state.instructorData.accessList = next;
      state.accessStatus = { ok: true, message: `Granted access to ${added.email}.` };
      renderInstructor();
    } catch (err) {
      state.accessStatus = { ok: false, message: `Could not grant access: ${err.message}` };
      renderInstructor();
    }
  });

  document.getElementById('accessSearchInput')?.addEventListener('input', (e) => {
    state.accessSearch = e.target.value;
    const tbody = document.getElementById('accessTableBody');
    if (tbody) {
      tbody.innerHTML = buildAccessRowsHtml(state.accessSearch);
      bindRevokeHandlers();
    }
  });
}

/* ==================== GLOBAL NAV & KEYBOARD ==================== */
document.querySelectorAll('.nav-btn[data-view]').forEach((btn) => {
  btn.addEventListener('click', () => setView(btn.dataset.view));
});
brandHomeBtn.addEventListener('click', () => { if (state.user) setView('lobby'); });
signOutBtn.addEventListener('click', async () => {
  await signOut();
  state.user = null;
  state.profile = null;
  state.instructor = null;
  state.instructorData = null;
  renderLogin();
});

window.addEventListener('keydown', (e) => {
  if (state.view !== 'arena' || !state.session) return;
  const item = state.session.queue[state.session.index];
  if (!item) return;

  if (state.session.mode === 'study' || item.card.card_type === 'flashcard') {
    if (e.code === 'Space') {
      e.preventDefault();
      state.cardFlipped = !state.cardFlipped;
      renderArena();
    }
    return;
  }

  if (!state.answeredState && ['1', '2', '3', '4'].includes(e.key)) {
    const idx = Number(e.key) - 1;
    if (item.card.options && idx < item.card.options.length) {
      handleChallengeAnswer(item, idx);
    }
  } else if (state.answeredState && e.key === 'Enter') {
    state.session.index += 1;
    state.answeredState = null;
    renderArena();
  }
});

boot();
