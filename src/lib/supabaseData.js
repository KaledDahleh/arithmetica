import { supabase } from './supabase.js';
import { classifyProblem, computeSessionBucketStats } from './math.js';
import { loadSessions } from './storage.js';

export async function loadSessionsFromSupabase(userId) {
  const { data: sessions, error } = await supabase
    .from("sessions")
    .select("*")
    .eq("user_id", userId)
    .order("date", { ascending: false })
    .limit(50);
  if (error || !sessions) return [];

  const sessionIds = sessions.map(s => s.id);
  if (!sessionIds.length) return [];

  const { data: problems } = await supabase
    .from("solved_problems")
    .select("*")
    .in("session_id", sessionIds);

  const probsBySession = {};
  for (const p of (problems || [])) {
    if (!probsBySession[p.session_id]) probsBySession[p.session_id] = [];
    probsBySession[p.session_id].push({
      display: p.display, answer: p.answer, ms: p.ms, op: p.op, a: p.a, b: p.b,
      key: `${p.a} ${p.op} ${p.b}`,
      bucket: classifyProblem(p.a, p.op, p.b),
    });
  }

  return sessions.map(s => ({
    id: s.id,
    date: new Date(s.date).getTime(),
    solved: probsBySession[s.id] || [],
    avgMs: s.avg_ms,
    duration: s.duration,
    bucketStats: computeSessionBucketStats(probsBySession[s.id] || []),
  }));
}

export function reconstructHistoryFromSessions(sessions) {
  const h = {};
  for (const s of sessions) {
    for (const p of (s.solved || [])) {
      const key = p.key || `${p.a} ${p.op} ${p.b}`;
      const e = h[key] || { times: [], count: 0 };
      e.times.push(p.ms);
      e.count += 1;
      h[key] = e;
    }
  }
  for (const key of Object.keys(h)) {
    h[key].times = h[key].times.slice(-20);
  }
  return h;
}

export async function saveSessionToSupabase(userId, sessionData, solvedArr, duration) {
  const { data: sess, error: sErr } = await supabase
    .from("sessions")
    .insert({
      user_id: userId,
      date: new Date().toISOString(),
      duration: duration,
      solved_count: solvedArr.length,
      avg_ms: sessionData.avgMs,
    })
    .select()
    .single();

  if (sErr || !sess) { console.error("Session save error:", sErr); return; }

  if (solvedArr.length > 0) {
    const rows = solvedArr.map(p => ({
      session_id: sess.id,
      user_id: userId,
      display: p.display,
      answer: p.answer,
      ms: p.ms,
      op: p.op,
      a: p.a,
      b: p.b,
    }));
    const { error: pErr } = await supabase.from("solved_problems").insert(rows);
    if (pErr) console.error("Problems save error:", pErr);
  }
}

export async function migrateLocalToSupabase(userId) {
  const { count } = await supabase
    .from("sessions")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId);
  if (count > 0) return false;

  const localSessions = await loadSessions();
  if (!localSessions.length) return false;

  for (const s of localSessions) {
    const { data: sess, error } = await supabase
      .from("sessions")
      .insert({
        user_id: userId,
        date: new Date(s.date).toISOString(),
        duration: s.duration || 120,
        solved_count: (s.solved || []).length,
        avg_ms: s.avgMs || 0,
      })
      .select()
      .single();

    if (error || !sess) continue;

    if (s.solved?.length) {
      const rows = s.solved.map(p => ({
        session_id: sess.id,
        user_id: userId,
        display: p.display,
        answer: p.answer,
        ms: p.ms,
        op: p.op,
        a: p.a,
        b: p.b,
      }));
      await supabase.from("solved_problems").insert(rows);
    }
  }
  return true;
}
