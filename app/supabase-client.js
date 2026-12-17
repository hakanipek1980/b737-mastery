// Shared 737 SWPM Supabase project (isolated mastery_* tables + strict RLS)
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';

export const SUPABASE_URL = 'https://aignbcbnbjqfhwemudsz.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_WGuLSa_iz9eJCGRXxnY7xw_WR4KVQ6F';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false
  }
});

export async function signInWithEmail(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password
  });
  if (error) throw error;
  return data.user;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function getCurrentUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error) return null;
  return data?.user || null;
}

export async function checkInstructorRole(userId) {
  const { data, error } = await supabase
    .from('mastery_instructors')
    .select('role, email')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) return null;
  return data;
}

export async function checkMasteryAccess(email) {
  const cleaned = String(email || '').trim().toLowerCase();
  if (!cleaned) return null;
  const { data, error } = await supabase
    .from('mastery_access')
    .select('email, note, added_at')
    .eq('email', cleaned)
    .maybeSingle();
  if (error) return null;
  return data;
}

export async function fetchMasteryAccessList() {
  const PAGE_SIZE = 1000;
  const all = [];
  let from = 0;
  while (true) {
    const { data, error } = await supabase
      .from('mastery_access')
      .select('email, note, added_at')
      .order('email', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return all;
}

export async function addMasteryAccess(email, note = '') {
  const cleanedEmail = String(email || '').trim().toLowerCase();
  if (!cleanedEmail || !cleanedEmail.includes('@')) {
    throw new Error('Please enter a valid email address.');
  }
  const cleanedNote = String(note || '').trim().slice(0, 120) || null;
  const { data, error } = await supabase
    .from('mastery_access')
    .upsert({ email: cleanedEmail, note: cleanedNote }, { onConflict: 'email' })
    .select('email, note, added_at')
    .single();
  if (error) throw error;
  return data;
}

export async function removeMasteryAccess(email) {
  const cleanedEmail = String(email || '').trim().toLowerCase();
  if (!cleanedEmail) throw new Error('Email is required.');
  const { error } = await supabase
    .from('mastery_access')
    .delete()
    .eq('email', cleanedEmail);
  if (error) throw error;
}

export async function ensureProfile(user) {
  const { data: existing } = await supabase
    .from('mastery_profiles')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  if (existing) return existing;

  const fallbackName = (user.email || 'Technician').split('@')[0]
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const { data, error } = await supabase
    .from('mastery_profiles')
    .insert({
      user_id: user.id,
      email: user.email || '',
      display_name: fallbackName
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateDisplayName(userId, displayName) {
  const cleaned = String(displayName || '').trim().slice(0, 60);
  if (!cleaned) throw new Error('Display name cannot be empty.');
  const { data, error } = await supabase
    .from('mastery_profiles')
    .update({
      display_name: cleaned,
      updated_at: new Date().toISOString()
    })
    .eq('user_id', userId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function fetchAllActiveCards() {
  const PAGE_SIZE = 1000;
  const all = [];
  let from = 0;
  while (true) {
    const { data, error } = await supabase
      .from('mastery_cards')
      .select('*')
      .eq('active', true)
      .order('ata_chapter', { ascending: true })
      .order('level', { ascending: true })
      .order('card_code', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return all;
}

export async function fetchUserProgress(userId) {
  const PAGE_SIZE = 1000;
  const all = [];
  let from = 0;
  while (true) {
    const { data, error } = await supabase
      .from('mastery_progress')
      .select('*')
      .eq('user_id', userId)
      .order('card_id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return all;
}

export async function fetchUserSessions(userId, limit = 20) {
  const { data, error } = await supabase
    .from('mastery_sessions')
    .select('*')
    .eq('user_id', userId)
    .order('completed_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data || [];
}

export async function upsertCardProgress(userId, cardId, existing, { isCorrect, mode, rating }) {
  const attempts = (existing?.attempts || 0) + 1;
  const correct_count = (existing?.correct_count || 0) + (isCorrect ? 1 : 0);
  const wrong_count = (existing?.wrong_count || 0) + (isCorrect ? 0 : 1);
  const consecutive_correct = isCorrect ? (existing?.consecutive_correct || 0) + 1 : 0;

  let mastery_status = 'learning';
  if (consecutive_correct >= 2 || rating === 'easy') {
    mastery_status = 'mastered';
  } else if (isCorrect && wrong_count > 0) {
    mastery_status = 'reinforced';
  }

  const daysUntilNext = !isCorrect ? 0 : consecutive_correct >= 3 ? 7 : consecutive_correct === 2 ? 3 : 1;
  const nextReview = new Date(Date.now() + daysUntilNext * 86400000).toISOString();

  const payload = {
    user_id: userId,
    card_id: cardId,
    attempts,
    correct_count,
    wrong_count,
    consecutive_correct,
    mastery_status,
    last_mode: mode,
    last_result: rating || (isCorrect ? 'correct' : 'wrong'),
    last_seen_at: new Date().toISOString(),
    next_review_at: nextReview
  };

  const { data, error } = await supabase
    .from('mastery_progress')
    .upsert(payload, { onConflict: 'user_id,card_id' })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function saveSessionAndUpdateProfile(userId, profile, sessionSummary, attemptRows) {
  const { data: session, error: sessErr } = await supabase
    .from('mastery_sessions')
    .insert({
      user_id: userId,
      ...sessionSummary
    })
    .select()
    .single();
  if (sessErr) throw sessErr;

  if (attemptRows.length > 0) {
    const rows = attemptRows.map((a) => ({
      user_id: userId,
      session_id: session.id,
      card_id: a.card_id,
      concept_tag: a.concept_tag,
      mode: a.mode,
      is_correct: a.is_correct,
      is_reinforcement: a.is_reinforcement
    }));
    const { error: attErr } = await supabase.from('mastery_attempts').insert(rows);
    if (attErr) console.warn('Attempt log insert warning:', attErr.message);
  }

  // Update XP and daily streak
  const todayStr = new Date().toISOString().slice(0, 10);
  const yesterdayStr = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  let streak = profile?.streak_days || 0;
  if (profile?.last_study_date === todayStr) {
    streak = Math.max(streak, 1);
  } else if (profile?.last_study_date === yesterdayStr) {
    streak += 1;
  } else {
    streak = 1;
  }

  const nextXp = (profile?.xp || 0) + (sessionSummary.xp_earned || 0);
  const { data: updatedProfile, error: profErr } = await supabase
    .from('mastery_profiles')
    .update({
      xp: nextXp,
      streak_days: streak,
      last_study_date: todayStr,
      preferred_aircraft: sessionSummary.aircraft,
      updated_at: new Date().toISOString()
    })
    .eq('user_id', userId)
    .select()
    .single();
  if (profErr) throw profErr;

  return { session, profile: updatedProfile };
}

// Instructor-only queries (RLS enforced on server)
export async function fetchInstructorDashboardData() {
  const [profilesRes, sessionsRes, attemptsRes, accessList] = await Promise.all([
    supabase.from('mastery_profiles').select('*').order('xp', { ascending: false }),
    supabase.from('mastery_sessions').select('*').order('completed_at', { ascending: false }).limit(200),
    supabase.from('mastery_attempts').select('concept_tag, is_correct, is_reinforcement, card_id, user_id').order('created_at', { ascending: false }).limit(1000),
    fetchMasteryAccessList()
  ]);
  if (profilesRes.error) throw profilesRes.error;
  if (sessionsRes.error) throw sessionsRes.error;
  if (attemptsRes.error) throw attemptsRes.error;
  return {
    profiles: profilesRes.data || [],
    sessions: sessionsRes.data || [],
    attempts: attemptsRes.data || [],
    accessList: accessList || []
  };
}

export async function bulkUpsertCards(userId, cards) {
  const rows = cards.map((c) => ({
    card_code: String(c.card_code).trim(),
    aircraft: c.aircraft,
    ata_chapter: String(c.ata_chapter).trim(),
    ata_title: String(c.ata_title).trim(),
    level: Number(c.level),
    concept_tag: String(c.concept_tag).trim(),
    concept_title: String(c.concept_title).trim(),
    card_type: c.card_type,
    prompt: String(c.prompt).trim(),
    options: Array.isArray(c.options) ? c.options : null,
    correct_index: c.correct_index === null || c.correct_index === undefined ? null : Number(c.correct_index),
    answer_text: String(c.answer_text).trim(),
    explanation: String(c.explanation).trim(),
    yoda_tip: String(c.yoda_tip || '').trim(),
    source_ref: String(c.source_ref).trim(),
    verified: Boolean(c.verified),
    active: c.active !== false,
    created_by: userId,
    updated_at: new Date().toISOString()
  }));

  const { data, error } = await supabase
    .from('mastery_cards')
    .upsert(rows, { onConflict: 'card_code' })
    .select('id, card_code');
  if (error) throw error;
  return data || [];
}
