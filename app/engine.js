// Adaptive Reinforcement Engine & Statistics Calculator

export const PILOT_ATAS = [
  { chapter: '24', title: 'Electrical Power', icon: '⚡' },
  { chapter: '27', title: 'Flight Controls', icon: '🪽' },
  { chapter: '29', title: 'Hydraulic Power', icon: '💧' }
];

export const ATA_META = {
  '00': { title: 'Introduction & Manuals', icon: '📘' },
  '06': { title: 'Dimensions & Areas', icon: '📐' },
  '21': { title: 'Air Conditioning', icon: '❄️' },
  '22': { title: 'Auto Flight', icon: '🧭' },
  '23': { title: 'Communications', icon: '📡' },
  '24': { title: 'Electrical Power', icon: '⚡' },
  '25': { title: 'Equipment / Furnishings', icon: '🪑' },
  '26': { title: 'Fire Protection', icon: '🔥' },
  '27': { title: 'Flight Controls', icon: '🪽' },
  '28': { title: 'Fuel', icon: '⛽' },
  '29': { title: 'Hydraulic Power', icon: '💧' },
  '30': { title: 'Ice & Rain Protection', icon: '🧊' },
  '31': { title: 'Indicating / Recording', icon: '🖥️' },
  '32': { title: 'Landing Gear', icon: '🛞' },
  '33': { title: 'Lights', icon: '💡' },
  '34': { title: 'Navigation', icon: '🛰️' },
  '35': { title: 'Oxygen', icon: '🫁' },
  '36': { title: 'Pneumatic', icon: '💨' },
  '38': { title: 'Water / Waste', icon: '🚰' },
  '45': { title: 'Onboard Maintenance Systems', icon: '🩺' },
  '46': { title: 'Information Systems', icon: '💻' },
  '47': { title: 'Inert Gas (NGS)', icon: '🛡️' },
  '49': { title: 'APU', icon: '⚙️' },
  '51': { title: 'Structures & SRM', icon: '🏗️' },
  '52': { title: 'Doors', icon: '🚪' },
  '53': { title: 'Fuselage', icon: '🛩️' },
  '54': { title: 'Nacelles / Pylons', icon: '🔧' },
  '55': { title: 'Stabilizers', icon: '📐' },
  '56': { title: 'Windows', icon: '🪟' },
  '57': { title: 'Wings', icon: '🪽' },
  '70': { title: 'Powerplant / CFM56', icon: '🚀' },
  '71': { title: 'Powerplant', icon: '🚀' },
  '72': { title: 'Engine (CFM56-7B)', icon: '🌀' },
  '73': { title: 'Engine Fuel & Control', icon: '🎚️' },
  '74': { title: 'Ignition', icon: '✨' },
  '75': { title: 'Engine Air', icon: '🌬️' },
  '76': { title: 'Engine Controls', icon: '🕹️' },
  '77': { title: 'Engine Indicating', icon: '📊' },
  '78': { title: 'Exhaust / Reverser', icon: '🔥' },
  '79': { title: 'Engine Oil', icon: '🛢️' },
  '80': { title: 'Engine Starting', icon: '🔑' }
};

export const AIRCRAFT_OPTIONS = [
  { id: 'NG', label: '737-800 (NG)', badge: 'CFM56 · Classic NG', desc: 'Next Generation systems & logic' },
  { id: 'MAX', label: '737 MAX', badge: 'LEAP-1B · FBW Spoilers', desc: 'MAX architecture & new systems' },
  { id: 'DIFF', label: 'NG vs MAX', badge: 'Differences Track', desc: 'High-value fleet differences' },
  { id: 'MAX10', label: '737-10 (MAX 10)', badge: 'MAX 10 Differences', desc: 'New fleet 737-10 differences & systems' }
];

export const LEVEL_OPTIONS = [
  { id: 1, name: 'Padawan', part66: 'Level 1 · Familiarization', desc: 'System purpose, major components & locations' },
  { id: 2, name: 'Knight', part66: 'Level 2 · System & Ops', desc: 'Control logic, normal/abnormal modes & interlocks' },
  { id: 3, name: 'Master', part66: 'Level 3 · Troubleshooting', desc: 'Fault isolation, cross-system effects & limits' },
  { id: 0, name: 'All Levels', part66: 'Mixed L1–L3', desc: 'Full progression across all difficulty tiers' }
];

export function getRankFromXp(xp = 0) {
  if (xp >= 2500) return { title: 'Grand Master Engineer', nextXp: null, pct: 100 };
  if (xp >= 1200) return { title: '737 Master Engineer', nextXp: 2500, pct: Math.round(((xp - 1200) / 1300) * 100) };
  if (xp >= 450) return { title: 'Technician Knight', nextXp: 1200, pct: Math.round(((xp - 450) / 750) * 100) };
  return { title: 'Hangar Padawan', nextXp: 450, pct: Math.min(100, Math.round((xp / 450) * 100)) };
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Builds an adaptive study or challenge session.
 * - Filters cards by aircraft, ATA chapter, and level (0 = all levels).
 * - Prioritizes weak/unseen concepts and avoids placing two siblings back-to-back initially,
 *   saving sibling cards in `siblingPool` so a miss triggers a fresh sibling card 2-3 steps later!
 */
export function createAdaptiveSession({
  allCards,
  progressMap,
  aircraft,
  ataChapter,
  level,
  mode,
  conceptFilter = null,
  maxInitialCards = 10
}) {
  let matching = allCards.filter((c) => {
    if (aircraft && c.aircraft !== aircraft) return false;
    if (ataChapter && ataChapter !== 'ALL' && c.ata_chapter !== ataChapter) return false;
    if (level && level !== 0 && Number(c.level) !== Number(level)) return false;
    if (conceptFilter && !conceptFilter.includes(c.concept_tag)) return false;
    if (mode === 'challenge' && c.card_type === 'flashcard') return false;
    return true;
  });

  // Fallback: if challenge mode has only flashcards in that filter, allow them in study or return empty
  if (matching.length === 0) {
    return null;
  }

  // Group by concept_tag so we keep sibling cards in reserve for reinforcement!
  const byConcept = new Map();
  for (const card of shuffle(matching)) {
    const bucket = byConcept.get(card.concept_tag) || [];
    bucket.push(card);
    byConcept.set(card.concept_tag, bucket);
  }

  // Sort concepts so weakest / unseen appear first
  const conceptEntries = Array.from(byConcept.entries()).map(([tag, cards]) => {
    const avgScore = cards.reduce((acc, c) => {
      const p = progressMap.get(c.id);
      if (!p) return acc + 0; // unseen -> priority
      if (p.mastery_status === 'mastered') return acc + 3;
      if (p.mastery_status === 'reinforced') return acc + 2;
      return acc + (p.wrong_count > p.correct_count ? -1 : 1);
    }, 0) / cards.length;
    return { tag, cards, avgScore };
  });
  conceptEntries.sort((a, b) => a.avgScore - b.avgScore);

  const initialQueue = [];
  const reserveByConcept = new Map();

  // First pass: 1 primary card per concept, remainder held in reserve for sibling reinforcement
  for (const entry of conceptEntries) {
    const [primary, ...siblings] = entry.cards;
    if (initialQueue.length < maxInitialCards) {
      initialQueue.push({ card: primary, isReinforcement: false, triggerConcept: null });
    }
    if (siblings.length > 0) {
      reserveByConcept.set(entry.tag, siblings);
    }
  }

  // Second pass: if fewer than maxInitialCards concepts exist, pull extra cards while leaving >=1 sibling when possible
  if (initialQueue.length < maxInitialCards) {
    for (const [tag, siblings] of reserveByConcept.entries()) {
      while (siblings.length > 1 && initialQueue.length < maxInitialCards) {
        const extra = siblings.shift();
        initialQueue.push({ card: extra, isReinforcement: false, triggerConcept: null });
      }
    }
  }

  // Also index all same-concept cards across adjacent levels (same aircraft + ATA) as secondary reinforcement pool
  const crossLevelReserve = new Map();
  for (const c of allCards) {
    if (aircraft && c.aircraft !== aircraft) continue;
    if (ataChapter && ataChapter !== 'ALL' && c.ata_chapter !== ataChapter) continue;
    if (mode === 'challenge' && c.card_type === 'flashcard') continue;
    const list = crossLevelReserve.get(c.concept_tag) || [];
    list.push(c);
    crossLevelReserve.set(c.concept_tag, list);
  }

  return {
    aircraft,
    ataChapter,
    level,
    mode,
    startedAt: Date.now(),
    queue: initialQueue,
    index: 0,
    reserveByConcept,
    crossLevelReserve,
    seenCardIds: new Set(initialQueue.map((item) => item.card.id)),
    attempts: [],
    correctCount: 0,
    wrongCount: 0,
    streak: 0,
    bestStreak: 0,
    xpEarned: 0,
    missedConcepts: new Set(),
    reinforcedConcepts: new Set(),
    reinforcementCount: 0
  };
}

/**
 * Records an answer and injects a sibling reinforcement card 2-3 positions ahead on miss.
 * Returns { queuedReinforcement: boolean, reinforcementCard: object|null, xpDelta: number, becameReinforced: boolean }
 */
export function recordSessionAnswer(session, currentItem, isCorrect) {
  const card = currentItem.card;
  session.attempts.push({
    card_id: card.id,
    concept_tag: card.concept_tag,
    concept_title: card.concept_title,
    mode: session.mode,
    is_correct: isCorrect,
    is_reinforcement: currentItem.isReinforcement
  });

  let xpDelta = 0;
  let queuedReinforcement = false;
  let reinforcementCard = null;
  let becameReinforced = false;

  if (isCorrect) {
    session.correctCount += 1;
    session.streak += 1;
    session.bestStreak = Math.max(session.bestStreak, session.streak);
    xpDelta = currentItem.isReinforcement ? 20 : 12;
    if (session.streak >= 3) xpDelta += 5;

    if (currentItem.isReinforcement && session.missedConcepts.has(card.concept_tag)) {
      session.reinforcedConcepts.add(card.concept_tag);
      becameReinforced = true;
    }
  } else {
    session.wrongCount += 1;
    session.streak = 0;
    xpDelta = 3; // Effort XP
    session.missedConcepts.add(card.concept_tag);

    // Avoid infinite loops: max 2 reinforcements per concept per session
    const priorReinf = session.queue.filter(
      (q) => q.isReinforcement && q.card.concept_tag === card.concept_tag
    ).length;

    if (priorReinf < 2) {
      // 1) Try unused sibling in same level/concept
      const siblings = session.reserveByConcept.get(card.concept_tag) || [];
      if (siblings.length > 0) {
        reinforcementCard = siblings.shift();
      } else {
        // 2) Try an unseen same-concept card from adjacent level (prefer easier/same level)
        const cross = (session.crossLevelReserve.get(card.concept_tag) || [])
          .filter((c) => c.id !== card.id && !session.seenCardIds.has(c.id))
          .sort((a, b) => Math.abs(a.level - card.level) - Math.abs(b.level - card.level));
        if (cross.length > 0) {
          reinforcementCard = cross[0];
        } else {
          // 3) Fallback: re-queue the same card so the trainee still actively recalls it
          reinforcementCard = card;
        }
      }

      if (reinforcementCard) {
        session.seenCardIds.add(reinforcementCard.id);
        const insertAt = Math.min(session.index + 3, session.queue.length);
        session.queue.splice(insertAt, 0, {
          card: reinforcementCard,
          isReinforcement: true,
          triggerConcept: card.concept_title
        });
        session.reinforcementCount += 1;
        queuedReinforcement = true;
      }
    }
  }

  session.xpEarned += xpDelta;
  return { queuedReinforcement, reinforcementCard, xpDelta, becameReinforced };
}

export function buildAtaHeatmap(allCards, progressMap, aircraftFilter = 'ALL') {
  const byAta = new Map();
  for (const p of PILOT_ATAS) {
    byAta.set(p.chapter, {
      chapter: p.chapter,
      title: p.title,
      icon: p.icon,
      total: 0,
      mastered: 0,
      learning: 0,
      wrongTotal: 0,
      attemptsTotal: 0
    });
  }

  for (const card of allCards) {
    if (aircraftFilter !== 'ALL' && card.aircraft !== aircraftFilter) continue;
    const ch = String(card.ata_chapter).padStart(2, '0');
    if (!byAta.has(card.ata_chapter)) {
      const meta = ATA_META[ch] || ATA_META[card.ata_chapter] || {};
      byAta.set(card.ata_chapter, {
        chapter: card.ata_chapter,
        title: meta.title || card.ata_title || `ATA ${card.ata_chapter}`,
        icon: meta.icon || '✈️',
        total: 0,
        mastered: 0,
        learning: 0,
        wrongTotal: 0,
        attemptsTotal: 0
      });
    }
    const row = byAta.get(card.ata_chapter);
    row.total += 1;
    const prog = progressMap.get(card.id);
    if (prog) {
      row.attemptsTotal += prog.attempts;
      row.wrongTotal += prog.wrong_count;
      if (prog.mastery_status === 'mastered' || prog.mastery_status === 'reinforced') {
        row.mastered += 1;
      } else {
        row.learning += 1;
      }
    }
  }

  return Array.from(byAta.values()).sort((a, b) => Number(a.chapter) - Number(b.chapter));
}

export function computeWeakConcepts(allCards, progressMap, limit = 6) {
  const map = new Map();
  for (const card of allCards) {
    const p = progressMap.get(card.id);
    if (!p || p.wrong_count === 0) continue;
    const entry = map.get(card.concept_tag) || {
      concept_tag: card.concept_tag,
      concept_title: card.concept_title,
      ata_chapter: card.ata_chapter,
      aircraft: card.aircraft,
      wrong: 0,
      correct: 0
    };
    entry.wrong += p.wrong_count;
    entry.correct += p.correct_count;
    map.set(card.concept_tag, entry);
  }
  return Array.from(map.values())
    .map((e) => ({
      ...e,
      accuracy: Math.round((e.correct / Math.max(1, e.correct + e.wrong)) * 100)
    }))
    .sort((a, b) => a.accuracy - b.accuracy || b.wrong - a.wrong)
    .slice(0, limit);
}

/**
 * Validates NotebookLM JSON array before uploading to Supabase.
 */
export function validateImportPayload(rawInput) {
  let parsed;
  try {
    parsed = typeof rawInput === 'string' ? JSON.parse(rawInput) : rawInput;
  } catch (e) {
    return { ok: false, errors: [`Invalid JSON syntax: ${e.message}`], warnings: [], cards: [] };
  }

  const cards = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.cards) ? parsed.cards : null;
  if (!cards || cards.length === 0) {
    return { ok: false, errors: ['Expected a non-empty JSON array of cards (or { "cards": [...] }).'], warnings: [], cards: [] };
  }

  const errors = [];
  const warnings = [];
  const seenCodes = new Set();
  const conceptCounts = new Map();

  cards.forEach((c, idx) => {
    const tag = `Card #${idx + 1} (${c?.card_code || 'no code'})`;
    if (!c.card_code) errors.push(`${tag}: missing card_code`);
    else if (seenCodes.has(c.card_code)) errors.push(`${tag}: duplicate card_code "${c.card_code}"`);
    else seenCodes.add(c.card_code);

    if (!['NG', 'MAX', 'DIFF', 'MAX10'].includes(c.aircraft)) errors.push(`${tag}: aircraft must be NG, MAX, DIFF, or MAX10`);
    if (!c.ata_chapter) errors.push(`${tag}: missing ata_chapter`);
    if (![1, 2, 3].includes(Number(c.level))) errors.push(`${tag}: level must be 1, 2, or 3`);
    if (!c.concept_tag || !c.concept_title) errors.push(`${tag}: missing concept_tag or concept_title`);
    if (!['mcq', 'tf', 'scenario', 'flashcard'].includes(c.card_type)) errors.push(`${tag}: invalid card_type`);
    if (!c.prompt || !c.answer_text || !c.explanation) errors.push(`${tag}: missing prompt, answer_text, or explanation`);
    if (!c.source_ref) errors.push(`${tag}: missing source_ref (Training Manual reference required)`);

    if (c.card_type !== 'flashcard') {
      if (!Array.isArray(c.options) || c.options.length < 2 || c.options.length > 4) {
        errors.push(`${tag}: options must be an array of 2–4 strings for ${c.card_type}`);
      }
      if (c.correct_index === null || c.correct_index === undefined || c.correct_index < 0 || c.correct_index >= (c.options?.length || 0)) {
        errors.push(`${tag}: invalid correct_index`);
      }
    }

    if (c.concept_tag) {
      conceptCounts.set(c.concept_tag, (conceptCounts.get(c.concept_tag) || 0) + 1);
    }
  });

  const singleConcepts = Array.from(conceptCounts.entries()).filter(([, n]) => n < 2).map(([k]) => k);
  if (singleConcepts.length > 0) {
    warnings.push(
      `${singleConcepts.length} concept_tag(s) have only 1 card (${singleConcepts.slice(0, 4).join(', ')}${singleConcepts.length > 4 ? '...' : ''}). Add 2+ sibling cards per concept for stronger adaptive reinforcement.`
    );
  }

  return { ok: errors.length === 0, errors, warnings, cards };
}
