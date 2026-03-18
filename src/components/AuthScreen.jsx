import { useState } from 'react';
import { supabase } from '../lib/supabase.js';

export default function AuthScreen({ t, onAuth }) {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    setError(null); setLoading(true);
    try {
      if (isLogin) {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) throw err;
      } else {
        if (!displayName.trim()) { setError("pick a display name"); setLoading(false); return; }
        const { data, error: err } = await supabase.auth.signUp({
          email, password,
          options: { data: { display_name: displayName.trim() } }
        });
        if (err) throw err;
        if (data.user && !data.session) { setError("Check your email to confirm your account, then log in."); setLoading(false); return; }
      }
    } catch (err) { setError(err.message); }
    setLoading(false);
  };

  const inputStyle = { width: "100%", padding: "11px 14px", background: t.authInputBg, border: `1px solid ${t.authInputBorder}`, borderRadius: 6, color: t.text, fontSize: 14, fontFamily: "inherit", outline: "none", boxSizing: "border-box" };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20, width: "100%", maxWidth: 360 }} className="fadeIn">
      <div>
        <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: "-0.02em", color: t.logoText }}>⊕ arithmetica</div>
        <p style={{ margin: "5px 0 0", fontSize: 12, color: t.subText }}>{isLogin ? "welcome back" : "create your account"}</p>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "20px", background: t.authBg, borderRadius: 10, border: `1px solid ${t.authBorder}` }}>
        {!isLogin && (
          <input type="text" placeholder="display name (shown on leaderboard)" value={displayName}
            onChange={e => setDisplayName(e.target.value)} style={inputStyle}
            onKeyDown={e => e.key === "Enter" && handleSubmit()} maxLength={20} />
        )}
        <input type="email" placeholder="email" value={email} onChange={e => setEmail(e.target.value)} style={inputStyle} onKeyDown={e => e.key === "Enter" && handleSubmit()} />
        <input type="password" placeholder="password" value={password} onChange={e => setPassword(e.target.value)} style={inputStyle} onKeyDown={e => e.key === "Enter" && handleSubmit()} />
        {error && <p style={{ margin: 0, fontSize: 12, color: "#f87171" }}>{error}</p>}
        <button onClick={handleSubmit} disabled={loading} style={{ padding: "12px", background: t.startBtnBg, color: t.startBtnText, border: "none", borderRadius: 6, fontSize: 14, fontWeight: 700, fontFamily: "inherit", cursor: loading ? "wait" : "pointer", opacity: loading ? 0.6 : 1 }}>{loading ? "..." : isLogin ? "log in" : "sign up"}</button>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "center" }}>
        <span style={{ fontSize: 12, color: t.subText }}>{isLogin ? "no account?" : "already have one?"}</span>
        <button onClick={() => { setIsLogin(l => !l); setError(null); }} style={{ background: "none", border: "none", color: t.checkBorder, fontFamily: "inherit", fontSize: 12, fontWeight: 700, cursor: "pointer", padding: 0 }}>{isLogin ? "sign up" : "log in"}</button>
      </div>
      <button onClick={onAuth} style={{ background: "none", border: `1px solid ${t.rowBorder}`, color: t.subText, fontFamily: "inherit", fontSize: 14, fontWeight: 600, cursor: "pointer", padding: "12px 20px", borderRadius: 6, width: "100%" }}>continue without account →</button>
    </div>
  );
}
