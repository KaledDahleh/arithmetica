import { supabase } from './supabase.js';
import { classifyProblem, computeSessionBucketStats, digitCount, parseKey, arrAvg } from './math.js';
import { loadSessions } from './storage.js';

export async function loadSessionsFromSupabase(userId) {
  const { data: sessions, error } = await supabase
    .from("sessions").select("*").eq("user_id", userId)
    .order("date", { ascending: false }).limit(50);
  if (error || !sessions) return [];
  const sessionIds = sessions.map(s => s.id);
  if (!sessionIds.length) return [];
  const { data: problems } = await supabase
    .from("solved_problems").select("*").in("session_id", sessionIds);
  const probsBySession = {};
  for (const p of (problems || [])) {
    if (!probsBySession[p.session_id]) probsBySession[p.session_id] = [];
    probsBySession[p.session_id].push({
      display: p.display, answer: p.answer, ms: p.ms, op: p.op, a: p.a, b: p.b,
      key: `${p.a} ${p.op} ${p.b}`, bucket: classifyProblem(p.a, p.op, p.b),
    });
  }
  return sessions.map(s => ({
    id: s.id, date: new Date(s.date).getTime(), solved: probsBySession[s.id] || [],
    avgMs: s.avg_ms, duration: s.duration, bucketStats: computeSessionBucketStats(probsBySession[s.id] || []),
  }));
}

export function reconstructHistoryFromSessions(sessions) {
  const h = {};
  for (const s of sessions) {
    for (const p of (s.solved || [])) {
      const key = p.key || `${p.a} ${p.op} ${p.b}`;
      const e = h[key] || { times: [], count: 0 };
      e.times.push(p.ms); e.count += 1; h[key] = e;
    }
  }
  for (const key of Object.keys(h)) h[key].times = h[key].times.slice(-20);
  return h;
}

export async function saveSessionToSupabase(userId, sessionData, solvedArr, duration) {
  const { data: sess, error: sErr } = await supabase
    .from("sessions").insert({
      user_id: userId, date: new Date().toISOString(), duration,
      solved_count: solvedArr.length, avg_ms: sessionData.avgMs,
    }).select().single();
  if (sErr || !sess) { console.error("Session save error:", sErr); return; }
  if (solvedArr.length > 0) {
    const rows = solvedArr.map(p => ({
      session_id: sess.id, user_id: userId, display: p.display,
      answer: p.answer, ms: p.ms, op: p.op, a: p.a, b: p.b,
    }));
    await supabase.from("solved_problems").insert(rows);
  }
  await upsertProblemStats(userId, solvedArr);
  const displayName = await getDisplayName();
  await updateHighScores(userId, displayName, solvedArr);
  await cleanupOldSolvedProblems(userId);
}

// ── Problem Stats ─────────────────────────────────────────────────────────────
async function upsertProblemStats(userId, solvedArr) {
  const byKey = {};
  for (const p of solvedArr) {
    const key = p.key || `${p.a} ${p.op} ${p.b}`;
    if (!byKey[key]) byKey[key] = { op: p.op, a: p.a, b: p.b, times: [] };
    byKey[key].times.push(p.ms);
  }
  const keys = Object.keys(byKey);
  const { data: existing } = await supabase
    .from("problem_stats").select("problem_key, avg_ms, count")
    .eq("user_id", userId).in("problem_key", keys);
  const existingMap = {};
  for (const e of (existing || [])) existingMap[e.problem_key] = e;

  const upserts = keys.map(key => {
    const p = byKey[key];
    const sessionAvg = arrAvg(p.times), sessionCount = p.times.length;
    const prev = existingMap[key];
    let newAvg, newCount;
    if (prev) {
      newCount = prev.count + sessionCount;
      newAvg = ((prev.avg_ms * prev.count) + (sessionAvg * sessionCount)) / newCount;
    } else { newAvg = sessionAvg; newCount = sessionCount; }
    return {
      user_id: userId, problem_key: key, op: p.op, a: p.a, b: p.b,
      avg_ms: newAvg, count: newCount, last_seen: new Date().toISOString(),
    };
  });
  if (upserts.length > 0) {
    const { error } = await supabase.from("problem_stats").upsert(upserts, { onConflict: "user_id,problem_key" });
    if (error) console.error("Problem stats upsert error:", error);
  }
}

export async function loadWeakSpots(userId, limit = 30) {
  const { data, error } = await supabase
    .from("problem_stats").select("*").eq("user_id", userId)
    .gte("count", 2).order("avg_ms", { ascending: false }).limit(limit);
  if (error) { console.error("Load weak spots error:", error); return []; }
  return data || [];
}

export async function getWeakSpotCount(userId) {
  const { count } = await supabase
    .from("problem_stats").select("*", { count: "exact", head: true })
    .eq("user_id", userId);
  return count || 0;
}

// ── High Scores / Leaderboard ─────────────────────────────────────────────────
async function updateHighScores(userId, displayName, solvedArr) {
  const counts = {};
  for (const p of solvedArr) {
    const ds = (p.op === "÷") ? digitCount(p.b) : Math.max(digitCount(p.a), digitCount(p.b));
    const key = `${p.op}:${ds}`;
    if (!counts[key]) counts[key] = { op: p.op, digit_size: ds, count: 0, times: [] };
    counts[key].count++; counts[key].times.push(p.ms);
  }
  const { data: existing } = await supabase
    .from("high_scores").select("op, digit_size, score").eq("user_id", userId);
  const existingMap = {};
  for (const e of (existing || [])) existingMap[`${e.op}:${e.digit_size}`] = e.score;

  const upserts = [];
  for (const [key, data] of Object.entries(counts)) {
    if (data.count > (existingMap[key] || 0)) {
      upserts.push({
        user_id: userId, display_name: displayName, op: data.op,
        digit_size: data.digit_size, score: data.count,
        avg_ms: arrAvg(data.times), updated_at: new Date().toISOString(),
      });
    }
  }
  if (upserts.length > 0) {
    const { error } = await supabase.from("high_scores").upsert(upserts, { onConflict: "user_id,op,digit_size" });
    if (error) console.error("High scores upsert error:", error);
  }
}

export async function loadLeaderboard(op, digitSize, limit = 50) {
  const { data } = await supabase
    .from("high_scores").select("display_name, score, avg_ms, user_id")
    .eq("op", op).eq("digit_size", digitSize)
    .order("score", { ascending: false }).limit(limit);
  return data || [];
}

export async function getUserRank(userId, op, digitSize) {
  const { data: mine } = await supabase
    .from("high_scores").select("score")
    .eq("user_id", userId).eq("op", op).eq("digit_size", digitSize).single();
  if (!mine) return { score: 0, rank: null };
  const { count } = await supabase
    .from("high_scores").select("*", { count: "exact", head: true })
    .eq("op", op).eq("digit_size", digitSize).gt("score", mine.score);
  return { score: mine.score, rank: (count || 0) + 1 };
}

export async function getUserHighScores(userId) {
  const { data } = await supabase
    .from("high_scores").select("op, digit_size, score, avg_ms").eq("user_id", userId);
  const map = {};
  for (const row of (data || [])) map[`${row.op}:${row.digit_size}`] = row;
  return map;
}

export async function getBestScores() {
  const ops = ["+", "−", "×", "÷"];
  const digits = [1, 2, 3];
  const map = {};
  for (const op of ops) {
    for (const d of digits) {
      const { data } = await supabase
        .from("high_scores").select("score, display_name")
        .eq("op", op).eq("digit_size", d)
        .order("score", { ascending: false }).limit(1);
      if (data && data.length > 0) map[`${op}:${d}`] = data[0];
    }
  }
  return map;
}

export async function getDisplayName() {
  const { data: { user } } = await supabase.auth.getUser();
  return user?.user_metadata?.display_name || "anonymous";
}

// ── Cleanup ───────────────────────────────────────────────────────────────────
async function cleanupOldSolvedProblems(userId) {
  const { data: recentSessions } = await supabase
    .from("sessions").select("id").eq("user_id", userId)
    .order("date", { ascending: false }).limit(5);
  if (!recentSessions || recentSessions.length < 5) return;
  const keepIds = recentSessions.map(s => s.id);
  const { data: allSessions } = await supabase
    .from("sessions").select("id").eq("user_id", userId);
  const deleteIds = (allSessions || []).map(s => s.id).filter(id => !keepIds.includes(id));
  if (deleteIds.length) await supabase.from("solved_problems").delete().in("session_id", deleteIds);
}

export async function migrateLocalToSupabase(userId) {
  const { count } = await supabase
    .from("sessions").select("*", { count: "exact", head: true }).eq("user_id", userId);
  if (count > 0) return false;
  const localSessions = await loadSessions();
  if (!localSessions.length) return false;
  for (const s of localSessions) {
    const { data: sess, error } = await supabase
      .from("sessions").insert({
        user_id: userId, date: new Date(s.date).toISOString(),
        duration: s.duration || 120, solved_count: (s.solved || []).length, avg_ms: s.avgMs || 0,
      }).select().single();
    if (error || !sess) continue;
    if (s.solved?.length) {
      const rows = s.solved.map(p => ({
        session_id: sess.id, user_id: userId, display: p.display,
        answer: p.answer, ms: p.ms, op: p.op, a: p.a, b: p.b,
      }));
      await supabase.from("solved_problems").insert(rows);
    }
  }
  const allSolved = localSessions.flatMap(s => s.solved || []);
  if (allSolved.length) await upsertProblemStats(userId, allSolved);
  return true;
}
