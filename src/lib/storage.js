const HISTORY_KEY = "zmHistory3";
const SESSIONS_KEY = "zmSessions3";

export async function loadHistory() {
  try {
    const v = localStorage.getItem(HISTORY_KEY);
    return v ? JSON.parse(v) : {};
  } catch { return {}; }
}

export async function saveHistory(h) {
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(h)); } catch {}
}

export async function loadSessions() {
  try {
    const v = localStorage.getItem(SESSIONS_KEY);
    return v ? JSON.parse(v) : [];
  } catch { return []; }
}

export async function saveSessions(ss) {
  try { localStorage.setItem(SESSIONS_KEY, JSON.stringify(ss)); } catch {}
}
