import { useState, useEffect, useCallback, useRef, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import BatMascot from './BatMascot';
import Starfield from './launcher/Starfield';

function agoLabel(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 5) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m}m ago` : `${Math.floor(m / 60)}h ago`;
}

export default function LoginStatus() {
  const navigate = useNavigate();
  const [up, setUp] = useState<boolean | null>(null);
  const [othersOnline, setOthersOnline] = useState(0);
  const [checking, setChecking] = useState(false);
  const [lastReason, setLastReason] = useState('');
  const [lastChecked, setLastChecked] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [showReport, setShowReport] = useState(false);
  const [reportText, setReportText] = useState('');
  const [reportState, setReportState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [resetSent, setResetSent] = useState(false);
  const [me] = useState(() => { try { return localStorage.getItem('batprox-user') || 'guest'; } catch { return 'guest'; } });
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchWithTimeout = async (input: string, init: RequestInit, ms = 20000) => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    try {
      return await fetch(input, { ...init, signal: ctrl.signal });
    } finally {
      clearTimeout(t);
    }
  };

  const probe = useCallback(async (): Promise<{ up: boolean; others: number; reason: string }> => {
    let others = 0;
    try {
      const r = await fetch('/api/presence');
      if (r.ok) {
        const d = await r.json();
        others = (d.users || []).filter((u: { active?: boolean }) => u.active).length;
      }
    } catch {}
    const API_BASES = ['', 'https://api.' + location.hostname.replace(/^www\./, ''), 'https://api.stealthybat.org'];
    const BLOCKED = 'Your wifi or filter is returning its own page instead of the login server. Try a phone hotspot or a different network.';
    let sawHtml = false;
    const readJson = async (r: Response) => {
      let txt = '';
      try { txt = await r.text(); } catch { return null; }
      txt = txt.trim();
      if (!txt) return null;
      if (!/^[\{\[]/.test(txt)) { if (/^<|<!doctype|<html/i.test(txt)) sawHtml = true; return null; }
      try { return JSON.parse(txt); } catch { return null; }
    };
    const unwrapAuth = (data: any) => {
      let cur = data;
      for (let i = 0; i < 6; i++) {
        if (!cur || typeof cur !== 'object') return cur;
        const hasToken = typeof cur.token === 'string' && cur.token.length > 0 && cur.user && typeof cur.user.username === 'string';
        const hasErr = typeof cur.success === 'boolean' || typeof cur.error === 'string';
        if (hasToken || hasErr) return cur;
        if (Object.prototype.hasOwnProperty.call(cur, 'data')) { cur = cur.data; continue; }
        return cur;
      }
      return cur;
    };
    let lastErr = '';
    let loginUp = false;
    for (const base of API_BASES) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const r = await fetchWithTimeout(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: '__probe__', inviteCode: '__probe__' }) }, 8000);
          if (r.status === 404 || r.status >= 500) {
            lastErr = `Server error (${r.status}).`;
            continue;
          }
          const data = await readJson(r);
          if (!data) {
            lastErr = sawHtml ? BLOCKED : 'The login server answered with something unreadable.';
            continue;
          }
          const payload = unwrapAuth(data);
          if (!payload || typeof payload !== 'object' || Object.keys(payload).length === 0) {
            lastErr = 'The login server answered with an empty body.';
            continue;
          }
          const hasSuccess = typeof payload.success === 'boolean';
          const hasError = typeof payload.error === 'string';
          const hasToken = typeof payload.token === 'string' && payload.token.length > 0;
          const hasUser = payload.user && typeof payload.user.username === 'string';
          if (!hasSuccess && !hasError && !hasToken && !hasUser) {
            lastErr = 'The login server answered without the expected account data.';
            continue;
          }
          if (!r.ok || payload.success === false) {
            if (hasError || hasSuccess) {
              loginUp = true;
              break;
            }
            lastErr = 'The login server answered without the expected account data.';
            continue;
          }
          if (!hasToken || !hasUser) {
            lastErr = 'The login server answered without the expected account data.';
            continue;
          }
          loginUp = true;
          break;
        } catch (e) {
          const aborted = e instanceof DOMException && e.name === 'AbortError';
          lastErr = aborted
            ? 'The login server took too long to answer. Your network may be slow or filtered.'
            : 'Could not reach the login server from this network.';
        }
      }
      if (loginUp) break;
    }
    if (!loginUp) return { up: false, others, reason: lastErr || 'Could not reach the login server from this network.' };
    return { up: true, others, reason: '' };
  }, []);

  const refresh = useCallback(async () => {
    setChecking(true);
    const res = await probe();
    setOthersOnline(res.others);
    setLastReason(res.reason);
    setUp(res.up);
    setLastChecked(Date.now());
    setChecking(false);
  }, [probe]);

  useEffect(() => {
    refresh();
    timerRef.current = setInterval(refresh, 15000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); clearInterval(tick); };
  }, [refresh]);

  useEffect(() => {
    if (!showReport) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowReport(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showReport]);

  const submitReport = async (e: FormEvent) => {
    e.preventDefault();
    const t = reportText.trim();
    if (!t || reportState === 'sending') return;
    setReportState('sending');
    try {
      const r = await fetch('/api/login-report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user: me, error: t }) });
      if (!r.ok) throw new Error();
      setReportState('sent');
      setReportText('');
    } catch {
      setReportState('error');
    }
  };

  const requestReset = async () => {
    try { await fetch('/api/pw-reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user: me }) }); } catch {}
    setResetSent(true);
  };

  const tone = up === null ? 'idle' : up ? 'up' : 'down';
  const pill = {
    idle: { label: 'CHECKING', sub: 'Testing the login server...', bg: 'rgba(255,255,255,0.06)', ring: 'rgba(255,255,255,0.14)', dot: '#a1a1aa', text: '#e4e4e7' },
    up: { label: 'UP', sub: 'Login is working', bg: 'rgba(34,197,94,0.12)', ring: 'rgba(74,222,128,0.45)', dot: '#4ade80', text: '#bbf7d0' },
    down: { label: 'DOWN', sub: 'Login is not working right now', bg: 'rgba(239,68,68,0.12)', ring: 'rgba(248,113,113,0.45)', dot: '#f87171', text: '#fecaca' }
  }[tone];

  return (
    <div className="relative min-h-screen w-full overflow-y-auto font-sans text-white flex flex-col items-center justify-center px-4 py-12">
      <Starfield density={0.7} />
      <div className="relative z-10 w-full max-w-md flex flex-col items-center bp-launch-in">
        <button onClick={() => navigate('/')} title="Back to login" className="w-14 h-14 rounded-[18px] bg-gradient-to-br from-purple-600 via-purple-500 to-indigo-600 flex items-center justify-center shadow-2xl shadow-purple-600/40 mb-4 hover:scale-105 transition-transform">
          <BatMascot size={50} />
        </button>
        <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--bp-accent)' }}>Login Status</h1>

        <div className="w-full mt-7 rounded-3xl bp-glass-strong p-7 sm:p-8 flex flex-col items-center text-center">
          <div
            className="inline-flex items-center gap-4 pl-6 pr-8 h-20 rounded-full transition-colors duration-500"
            style={{ background: pill.bg, boxShadow: `inset 0 0 0 1.5px ${pill.ring}, 0 0 60px -14px ${pill.ring}` }}
            role="status"
            aria-live="polite"
          >
            <span className="relative flex w-5 h-5">
              {tone !== 'idle' && <span className="absolute inline-flex w-full h-full rounded-full opacity-60 animate-ping" style={{ background: pill.dot }} />}
              <span className="relative inline-flex w-5 h-5 rounded-full" style={{ background: pill.dot, boxShadow: `0 0 16px ${pill.dot}` }} />
            </span>
            <span className="text-4xl font-black tracking-tight" style={{ color: pill.text }}>{pill.label}</span>
          </div>
          <p className="mt-4 text-[15px] text-white/80">{pill.sub}</p>
          {up === false && lastReason && <p className="mt-1.5 text-[12px] text-red-200/70 leading-snug">{lastReason}</p>}
          <p className="mt-3 text-[12px] text-white/40">
            {lastChecked ? `Last checked ${agoLabel(now - lastChecked)}` : 'Checking now'} · {othersOnline} online
          </p>

          <div className="mt-6 flex items-center gap-2">
            <button
              onClick={refresh}
              disabled={checking}
              className="h-10 px-5 rounded-xl text-[13px] font-semibold text-white bg-white/[0.07] border border-white/10 hover:bg-white/[0.12] disabled:opacity-60 transition-colors inline-flex items-center gap-2"
            >
              {checking && (
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.4 0 0 5.4 0 12h4z" /></svg>
              )}
              {checking ? 'Checking' : 'Check again'}
            </button>
            <button
              onClick={() => { setShowReport((v) => !v); setReportState('idle'); }}
              className="h-10 px-4 rounded-xl text-[13px] font-medium text-white/60 hover:text-white hover:bg-white/[0.06] transition-colors"
            >
              Report issue
            </button>
          </div>

          {showReport && (
            <form onSubmit={submitReport} className="w-full mt-5 flex gap-2 bp-fade">
              <input
                autoFocus
                value={reportText}
                onChange={(e) => { setReportText(e.target.value); if (reportState !== 'idle') setReportState('idle'); }}
                placeholder="What happens when you log in?"
                className="flex-1 min-w-0 h-11 px-4 rounded-xl bg-white/[0.05] border border-white/10 text-sm text-white placeholder-white/35 focus:outline-none focus:border-[color:var(--bp-accent)]"
              />
              <button
                type="submit"
                disabled={!reportText.trim() || reportState === 'sending'}
                className="h-11 px-4 rounded-xl text-[13px] font-semibold text-white disabled:opacity-50 transition-opacity"
                style={{ background: 'linear-gradient(135deg, var(--bp-accent), var(--bp-accent-2))' }}
              >
                Send
              </button>
            </form>
          )}
          {reportState === 'sent' && <p className="mt-3 text-[12px] text-emerald-300">Report sent. Thanks!</p>}
          {reportState === 'error' && <p className="mt-3 text-[12px] text-red-300">Could not send that. Try again in a moment.</p>}
        </div>

        <div className="mt-5 flex items-center gap-4 text-[12px] text-white/40">
          <button onClick={() => navigate('/')} className="hover:text-white transition-colors">Back to login</button>
          <span className="w-1 h-1 rounded-full bg-white/20" />
          <button onClick={requestReset} disabled={resetSent} className="hover:text-white transition-colors disabled:hover:text-white/40">
            {resetSent ? 'Reset requested' : 'Request a password reset'}
          </button>
        </div>
      </div>
    </div>
  );
}
