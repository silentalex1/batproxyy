import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import BatMascot from './BatMascot';
import { launchBlobCloak, openAboutBlankPage } from './cloak';
import { applyTabCloak } from './tabcloak';
import Starfield from './launcher/Starfield';
import TosCard, { agreeTos, hasAgreedTos } from './TosCard';
import { forgetDevice, getRememberedDevice, rememberDevice } from './device';

interface FieldErrors {
  username?: string;
  inviteCode?: string;
}

export default function Login() {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);
  const [showForgot, setShowForgot] = useState(false);
  const [invitedBy, setInvitedBy] = useState('');

  const [tosAgreed, setTosAgreed] = useState(hasAgreedTos);
  const [tosPrompt, setTosPrompt] = useState(() => !hasAgreedTos());
  const [remember, setRemember] = useState(() => { try { return localStorage.getItem('batprox-remember') === '1'; } catch { return false; } });
  const [morphing, setMorphing] = useState(false);
  const [resuming, setResuming] = useState(() => !!getRememberedDevice());
  const [failToast, setFailToast] = useState<'ask' | 'thanks' | null>(null);
  const failTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const enterLauncher = (token: string, user: string) => {
    localStorage.setItem('batprox-token', token);
    localStorage.setItem('batprox-user', user);
    let reduce = false;
    try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch {}
    if (reduce) { navigate('/dashboard'); return; }
    setMorphing(true);
    setTimeout(() => navigate('/dashboard'), 420);
  };

  const showFailToast = () => {
    setFailToast('ask');
    if (failTimer.current) clearTimeout(failTimer.current);
    failTimer.current = setTimeout(() => setFailToast(null), 14000);
  };

  const voteLogin = (working: boolean) => {
    const who = username.trim() || localStorage.getItem('batprox-user') || 'guest';
    try { localStorage.setItem('batprox-login-vote', working ? 'yes' : 'no'); } catch {}
    fetch('/api/login-vote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user: who, working }) }).catch(() => {});
    setFailToast('thanks');
    if (failTimer.current) clearTimeout(failTimer.current);
    failTimer.current = setTimeout(() => setFailToast(null), 2600);
  };

  const openHelp = () => openAboutBlankPage(window.location.origin + '/login-status');

  const SECRET_KEY = 'QGBoaWJB';
  const TURNSTILE_SITEKEY = '';

  const decodeKey = () =>
    Array.from(atob(SECRET_KEY))
      .map(c => c.charCodeAt(0))
      .map((b, i) => String.fromCharCode(b ^ (i + 7)))
      .reverse()
      .join('');

  const openForgot = () => {
    setCtxMenu(null);
    setInvitedBy('');
    setForgotUser('');
    setForgotError('');
    setShowForgot(true);
  };

  const API_BASES = (() => {
    const out: string[] = [];
    try {
      if (typeof window !== 'undefined' && /^https?:$/i.test(window.location.protocol) && window.location.origin && window.location.origin !== 'null') out.push(window.location.origin);
    } catch {}
    // keep to same-origin + trusted same-infra only; remote workers cause CORS preflight redirects (authlogin 302) → no Access-Control-Allow-Origin
    out.push('https://stealthybat.org', 'https://api.stealthybat.org');
    return out.filter((b, i) => out.indexOf(b) === i);
  })();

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

  const fetchWithTimeout = async (input: string, init: RequestInit, ms = 12000) => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    try {
      return await fetch(input, { ...init, signal: ctrl.signal });
    } finally {
      clearTimeout(t);
    }
  };

  const sleep = (ms: number) => new Promise(res => setTimeout(res, ms));

  const reportTrace = (path: string, trace: string[]) => {
    try {
      fetch('https://api.stealthybat.org/api/login-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user: (username.trim() || localStorage.getItem('batprox-user') || 'guest') + ' (auto)',
          error: `${path} failed on every backend\n${navigator.userAgent}\n${trace.join('\n')}`
        })
      }).catch(() => {});
    } catch {}
  };

  const attemptBase = async (base: string, path: string, init: RequestInit, round: number): Promise<{ ok: boolean; payload?: any; kind: string; note: string }> => {
    const label = `${base || 'same-origin'} r${round + 1}`;
    try {
      const sep = path.indexOf('?') === -1 ? '?' : '&';
      const r = await fetchWithTimeout(`${base}${path}${sep}_=${Date.now()}${round}`, {
        ...init,
        cache: 'no-store',
        headers: { ...(init.headers as Record<string, string> || {}), 'Accept': 'application/json' }
      }, 9000);
      const ct = (r.headers.get('content-type') || 'none').split(';')[0];
      if (r.status >= 500 || r.status === 404) return { ok: false, kind: 'server', note: `${label}: http ${r.status} ${ct}` };
      const raw = (await r.text().catch(() => '')).trim();
      if (!raw) return { ok: false, kind: 'empty', note: `${label}: http ${r.status} ${ct} empty body` };
      if (!/^[\{\[]/.test(raw)) {
        const html = /^<|<!doctype|<html/i.test(raw);
        return { ok: false, kind: html ? 'html' : 'nonjson', note: `${label}: http ${r.status} ${ct} body="${raw.slice(0, 120).replace(/\s+/g, ' ')}"` };
      }
      let data: any = null;
      try { data = JSON.parse(raw); } catch { return { ok: false, kind: 'badjson', note: `${label}: unparseable json` }; }
      const payload = unwrapAuth(data);
      const hasToken = payload && typeof payload.token === 'string' && payload.token.length > 0 && payload.user && typeof payload.user.username === 'string';
      const hasErr = payload && (payload.success === false || typeof payload.error === 'string');
      if (hasToken || hasErr) return { ok: true, payload, kind: 'ok', note: '' };
      return { ok: false, kind: 'incomplete', note: `${label}: json keys=${Object.keys(data).join(',') || 'none'}` };
    } catch (err: any) {
      const aborted = err?.name === 'AbortError';
      return { ok: false, kind: aborted ? 'timeout' : 'threw', note: `${label}: ${aborted ? 'timed out' : (err?.name || 'Error') + ' ' + (err?.message || '')}`.trim() };
    }
  };

  const tryBases = async (path: string, init: RequestInit) => {
    const trace: string[] = [];
    const kinds: string[] = [];
    for (let round = 0; round < 2; round++) {
      const results = await Promise.all(API_BASES.map(b => attemptBase(b, path, init, round)));
      const win = results.find(r => r.ok);
      if (win) return win.payload;
      for (const r of results) { if (r.note) trace.push(r.note); kinds.push(r.kind); }
      if (round === 0) await sleep(500);
    }
    reportTrace(path, trace);
    const has = (k: string) => kinds.includes(k);
    if (has('html')) throw new Error('Login is temporarily busy — please wait a moment and press Login again.');
    if (has('server')) throw new Error('The login server is having a moment. Wait a few seconds and press Login again.');
    if (has('incomplete') || has('badjson') || has('empty')) throw new Error('The login server is busy. Press Login again.');
    if (has('timeout')) throw new Error('The login server took too long to answer. Press Login again.');
    throw new Error('Could not reach the login server. Check your connection and press Login again.');
  };

  const [forgotUser, setForgotUser] = useState('');
  const [forgotError, setForgotError] = useState('');

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    if (invitedBy.trim().toLowerCase() !== decodeKey().toLowerCase()) {
      setForgotError('Wrong answer.');
      return;
    }
    if (forgotUser.trim().length < 3) {
      setForgotError('Enter your username.');
      return;
    }
    try {
      const payload = await tryBases('/api/auth/recover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: forgotUser.trim(), answer: invitedBy.trim() })
      });
      if (payload && payload.token && payload.user && payload.user.username) {
        setShowForgot(false);
        enterLauncher(payload.token, payload.user.username);
      } else {
        setForgotError((payload && payload.error) || 'Could not recover that account.');
      }
    } catch (err: any) {
      setForgotError(err?.message || 'Network error. Try again.');
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    const particles: Array<{ x: number; y: number; vx: number; vy: number; life: number; maxLife: number; size: number; hue: number }> = [];
    const last = { x: 0, y: 0 };
    let hasLast = false;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const onMove = (e: MouseEvent) => {
      if (!hasLast) {
        last.x = e.clientX;
        last.y = e.clientY;
        hasLast = true;
        return;
      }
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      const dist = Math.hypot(dx, dy);
      const steps = Math.min(Math.floor(dist / 10) + 1, 4);
      for (let i = 0; i < steps; i++) {
        const t = i / steps;
        particles.push({
          x: last.x + dx * t + (Math.random() - 0.5) * 6,
          y: last.y + dy * t + (Math.random() - 0.5) * 6,
          vx: (Math.random() - 0.5) * 0.7,
          vy: (Math.random() - 0.5) * 0.7 - 0.35,
          life: 0,
          maxLife: 45 + Math.random() * 35,
          size: 1.2 + Math.random() * 2.4,
          hue: 262 + Math.random() * 28
        });
      }
      last.x = e.clientX;
      last.y = e.clientY;
    };
    window.addEventListener('mousemove', onMove);

    const loop = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life++;
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.985;
        p.vy = p.vy * 0.985 + 0.015;
        const fade = 1 - p.life / p.maxLife;
        if (fade <= 0) {
          particles.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * fade, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${p.hue}, 92%, 72%, ${fade * 0.85})`;
        ctx.shadowColor = `hsla(${p.hue}, 92%, 65%, ${fade})`;
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMove);
    };
  }, []);

  useEffect(() => {
    applyTabCloak();
    launchBlobCloak();
    fetch('/api/check-blacklist').then(r=>{ if(!r.ok) throw new Error(); return r.json();}).then(d=>{ if(d.banned) location.href='https://banned.stealthybat.org'; }).catch(()=>{});
    if (TURNSTILE_SITEKEY && !(window as any).turnstile) {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
      s.async = true;
      document.body.appendChild(s);
    }
  }, []);

  useEffect(() => {
    const saved = getRememberedDevice();
    if (!saved) return;
    let alive = true;
    (async () => {
      try {
        const r = await fetch('/api/auth/me', { cache: 'no-store', headers: { 'Authorization': `Bearer ${saved.token}` } });
        if (!alive) return;
        if (r.ok) {
          const d = await r.json().catch(() => ({}));
          if (!alive) return;
          enterLauncher(saved.token, (d && d.user && d.user.username) || saved.user);
          return;
        }
        if (r.status === 401 || r.status === 403) forgetDevice();
      } catch {}
      if (alive) setResuming(false);
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => () => { if (failTimer.current) clearTimeout(failTimer.current); }, []);

  const validateUsername = (value: string): string | undefined => {
    if (!value.trim()) return 'Username is required.';
    if (value.trim().length < 3) return 'Username must be at least 3 characters.';
    if (value.trim().length > 20) return 'Username must be 20 characters or fewer.';
    return undefined;
  };

  const validateInviteCode = (value: string): string | undefined => {
    if (!value.trim()) return 'Invite code is required.';
    if (value.trim().length < 6) return 'Invite code must be at least 6 characters.';
    return undefined;
  };

  const handleBlur = (field: 'username' | 'inviteCode') => {
    const value = field === 'username' ? username : inviteCode;
    const error = field === 'username' ? validateUsername(value) : validateInviteCode(value);
    setErrors(prev => ({ ...prev, [field]: error }));
  };

  const handleChange = (field: 'username' | 'inviteCode', value: string) => {
    if (field === 'username') setUsername(value);
    else setInviteCode(value);
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: undefined }));
    }
    if (serverError) setServerError('');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tosAgreed) { setTosPrompt(true); return; }
    setServerError('');
    const usernameError = validateUsername(username);
    const codeError = validateInviteCode(inviteCode);
    setErrors({ username: usernameError, inviteCode: codeError });
    if (usernameError || codeError) return;

    setLoading(true);
    try {
      let turnstileToken = '';
      try { turnstileToken = ((window as any).turnstile && TURNSTILE_SITEKEY) ? (document.querySelector('input[name="cf-turnstile-response"]') as HTMLInputElement)?.value || '' : ''; } catch {}
      const payload = await tryBases('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), inviteCode: inviteCode.trim(), turnstileToken, remember })
      });
      const failed = payload && (payload.success === false || (typeof payload.error === 'string' && !(typeof payload.token === 'string' && payload.token)));
      if (failed) {
        setServerError((payload && payload.error) || 'Login failed');
        setLoading(false);
        showFailToast();
        return;
      }
      const gotToken = payload && typeof payload.token === 'string' ? payload.token : '';
      const gotUser = payload && payload.user && typeof payload.user.username === 'string' ? payload.user.username : '';
      if (!gotToken || !gotUser) {
        setServerError('The login server answered without an account token. Press Login once more - if it keeps happening, tap the ? next to Login.');
        setLoading(false);
        showFailToast();
        return;
      }
      try { localStorage.setItem('batprox-remember', remember ? '1' : '0'); } catch {}
      if (remember) rememberDevice(gotToken, gotUser);
      else forgetDevice();
      enterLauncher(gotToken, gotUser);
    } catch (e: any) {
      setServerError(e?.message || 'Network error. Please make sure the backend server is running.');
      setLoading(false);
      showFailToast();
    }
  };

  const inputClasses = (hasError?: string) =>
    `w-full h-[52px] pl-12 pr-4 rounded-2xl bg-white/[0.045] border text-white text-[15px] placeholder-white/30 focus:outline-none transition-all ${
      hasError
        ? 'border-red-500/60 focus:border-red-400 focus:ring-4 focus:ring-red-500/15'
        : 'border-white/10 hover:border-white/20 focus:border-[color:var(--bp-accent)] focus:ring-4 focus:ring-[rgba(var(--bp-glow),0.18)]'
    }`;

  return (
    <div
      className="relative min-h-screen w-full overflow-y-auto font-sans text-white flex items-center justify-center px-4 py-10"
      onContextMenu={(e) => {
        e.preventDefault();
        setCtxMenu({ x: e.clientX, y: e.clientY });
      }}
      onClick={() => setCtxMenu(null)}
    >
      <Starfield density={0.8} />
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute top-[38%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-[30rem] h-[30rem] rounded-full blur-[150px]" style={{ background: 'rgba(var(--bp-glow), 0.26)' }} />
      </div>

      <canvas ref={canvasRef} className="fixed inset-0 pointer-events-none z-[5]" />

      <main className={`relative z-10 w-full max-w-[400px] ${morphing ? 'bp-morph-out' : 'bp-launch-in'}`}>
        <div className="flex flex-col items-center text-center mb-8">
          <div className="relative">
            <div className="absolute -inset-5 rounded-full blur-2xl animate-pulse-slow pointer-events-none" style={{ background: 'rgba(var(--bp-glow), 0.25)' }} />
            <button
              type="button"
              onDoubleClick={openForgot}
              title="Double-click the bat"
              className="relative w-20 h-20 rounded-[24px] bg-gradient-to-br from-purple-600 via-purple-500 to-indigo-600 flex items-center justify-center shadow-2xl shadow-purple-600/40 mb-5 ring-1 ring-white/20 transition-transform duration-300 hover:scale-105 active:scale-95 animate-bat-float"
            >
              <BatMascot size={72} />
            </button>
            {showForgot && (
              <form
                onSubmit={handleForgotSubmit}
                onClick={(e) => e.stopPropagation()}
                className="absolute left-1/2 -translate-x-1/2 sm:left-full sm:translate-x-0 top-full sm:top-0 mt-2 sm:mt-0 sm:ml-5 w-64 rounded-2xl bp-glass-strong p-4 z-20 bp-pop"
              >
                <label className="block text-xs text-white/50 mb-2 text-left">Your username</label>
                <input
                  type="text"
                  value={forgotUser}
                  onChange={(e) => { setForgotUser(e.target.value); setForgotError(''); }}
                  autoFocus
                  className="w-full px-3 py-2.5 rounded-lg bg-white/5 border border-white/10 text-white text-sm focus:outline-none focus:border-[color:var(--bp-accent)] transition-all mb-3"
                />
                <label className="block text-xs text-white/50 mb-2 text-left">Who invited you?</label>
                <input
                  type="text"
                  value={invitedBy}
                  onChange={(e) => { setInvitedBy(e.target.value); setForgotError(''); }}
                  className="w-full px-3 py-2.5 rounded-lg bg-white/5 border border-white/10 text-white text-sm focus:outline-none focus:border-[color:var(--bp-accent)] transition-all mb-3"
                />
                {forgotError && <p className="text-red-400 text-xs mb-3 text-left">{forgotError}</p>}
                <button
                  type="submit"
                  className="w-full py-2 rounded-lg text-white text-sm font-semibold transition-opacity hover:opacity-90"
                  style={{ background: 'linear-gradient(135deg, var(--bp-accent), var(--bp-accent-2))' }}
                >
                  Submit
                </button>
              </form>
            )}
          </div>
          <h1 className="text-5xl font-extrabold tracking-tight bp-title">Bat Prox</h1>
          <p className="text-white/45 text-sm mt-2">{resuming ? 'Signing you back in...' : 'Welcome back. Log in to continue.'}</p>
        </div>

        {resuming ? (
          <div className="rounded-3xl bp-glass-strong p-8 flex flex-col items-center gap-4">
            <svg className="w-7 h-7 animate-spin text-white/70" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-20" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
              <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.4 0 0 5.4 0 12h4z" />
            </svg>
            <p className="text-sm text-white/55">This device is remembered.</p>
            <button type="button" onClick={() => { forgetDevice(); setResuming(false); }} className="text-[12px] text-white/40 hover:text-white/80 underline underline-offset-4">Use a different account</button>
          </div>
        ) : (
          <form
            onSubmit={handleLogin}
            noValidate
            className="relative rounded-3xl bp-glass-strong p-6 sm:p-7 space-y-5 overflow-hidden"
          >
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-2/3 h-px" style={{ background: 'linear-gradient(90deg, transparent, rgba(var(--bp-glow), 0.7), transparent)' }} />
            <div>
              <label htmlFor="login-username" className="block text-[11px] font-semibold text-white/50 uppercase tracking-[0.14em] mb-2 cursor-pointer">
                Username
              </label>
              <div className="relative">
                <svg className="w-5 h-5 text-white/35 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
                </svg>
                <input
                  id="login-username"
                  type="text"
                  autoComplete="off"
                  value={username}
                  onChange={(e) => handleChange('username', e.target.value)}
                  onBlur={() => handleBlur('username')}
                  placeholder="enter the username"
                  className={inputClasses(errors.username)}
                />
              </div>
              {errors.username && <p className="text-red-400 text-xs mt-2 ml-1">{errors.username}</p>}
            </div>

            <div>
              <label htmlFor="login-invite" className="block text-[11px] font-semibold text-white/50 uppercase tracking-[0.14em] mb-2 cursor-pointer">
                Invite Code
              </label>
              <div className="relative">
                <svg className="w-5 h-5 text-white/35 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z" />
                </svg>
                <input
                  id="login-invite"
                  type="password"
                  autoComplete="off"
                  value={inviteCode}
                  onChange={(e) => handleChange('inviteCode', e.target.value)}
                  onBlur={() => handleBlur('inviteCode')}
                  placeholder="XXXX-XXXX"
                  className={inputClasses(errors.inviteCode)}
                />
              </div>
              {errors.inviteCode && <p className="text-red-400 text-xs mt-2 ml-1">{errors.inviteCode}</p>}
            </div>

            <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
              <span className="text-[13px] text-white/60">Remember this device</span>
              <span className="relative inline-flex">
                <input type="checkbox" className="peer sr-only" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                <span className="w-10 h-6 rounded-full bg-white/10 border border-white/10 transition-colors peer-checked:bg-[color:var(--bp-accent)] peer-focus-visible:ring-2 peer-focus-visible:ring-white/40" />
                <span className="absolute top-1 left-1 w-4 h-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4" />
              </span>
            </label>

            {serverError && (
              <div className="px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/25 text-red-200 text-[13px] text-center leading-snug bp-fade">
                {serverError}
              </div>
            )}

            {TURNSTILE_SITEKEY !== '' && (
              <div className="flex justify-center">
                <div className="cf-turnstile" data-sitekey={TURNSTILE_SITEKEY} data-theme="dark" />
              </div>
            )}
            <div className="flex items-center gap-2.5">
              <button
                type="submit"
                disabled={loading || morphing}
                className="flex-1 h-[52px] rounded-2xl text-white font-semibold transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-3"
                style={{ background: 'linear-gradient(135deg, var(--bp-accent), var(--bp-accent-2))', boxShadow: '0 16px 36px -14px rgba(var(--bp-glow), 0.9)' }}
              >
                {loading && (
                  <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.4 0 0 5.4 0 12h4z" />
                  </svg>
                )}
                <span>{morphing ? 'Welcome!' : loading ? 'Logging in...' : 'Login'}</span>
              </button>
              <button
                type="button"
                onClick={openHelp}
                title="Why can't I log in?"
                aria-label="Login help"
                className="shrink-0 w-[52px] h-[52px] rounded-2xl bg-white/[0.05] border border-white/10 text-white/60 hover:text-white hover:bg-white/[0.09] transition-colors text-lg font-semibold"
              >
                ?
              </button>
            </div>
          </form>
        )}

        <p className="text-center text-white/35 text-xs mt-6">
          An invite code is required to access Bat Prox.
          <button type="button" onClick={() => navigate('/TOS')} className="ml-1.5 text-white/55 hover:text-white underline underline-offset-4">Terms</button>
        </p>
        <div className="text-center mt-3">
          <span className="text-[11px] text-amber-300/70 bg-amber-500/[0.08] border border-amber-500/15 rounded-full px-3 py-1 inline-block">
            beta - if you find a bug, make a report
          </span>
        </div>
      </main>

      {ctxMenu && (
        <div
          className="fixed z-50 rounded-xl bp-glass-strong overflow-hidden bp-pop"
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={openForgot}
            className="px-4 py-2.5 text-sm text-white/80 hover:bg-white/[0.08] hover:text-white transition-all w-full text-left"
          >
            forgot code?
          </button>
        </div>
      )}

      {failToast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-sm bp-toast-in" role="status">
          <div className="rounded-2xl bp-glass-strong px-4 py-3.5 flex items-center gap-3">
            {failToast === 'ask' ? (
              <>
                <span className="flex-1 text-[13px] text-white/80">Is login working for you?</span>
                <button onClick={() => voteLogin(true)} className="h-8 px-3.5 rounded-lg text-[12px] font-semibold bg-emerald-500/15 text-emerald-200 border border-emerald-500/30 hover:bg-emerald-500/25 transition-colors">Yes</button>
                <button onClick={() => { voteLogin(false); openHelp(); }} className="h-8 px-3.5 rounded-lg text-[12px] font-semibold bg-red-500/15 text-red-200 border border-red-500/30 hover:bg-red-500/25 transition-colors">No</button>
                <button onClick={() => setFailToast(null)} aria-label="Dismiss" className="w-7 h-7 -mr-1 rounded-lg flex items-center justify-center text-white/40 hover:text-white">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24"><path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" /></svg>
                </button>
              </>
            ) : (
              <span className="flex-1 text-[13px] text-white/80 text-center">Thanks - your answer was sent.</span>
            )}
          </div>
        </div>
      )}

      {tosPrompt && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md bp-fade" role="dialog" aria-modal="true">
          <div className="bp-sheet w-full max-w-md rounded-3xl bp-glass-strong p-5 sm:p-6 max-h-[92vh] overflow-y-auto">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/40 text-center">First time here</p>
            <h2 className="text-xl font-extrabold text-white text-center mt-1 mb-5">Four quick rules</h2>
            <TosCard onAccept={() => { agreeTos(); setTosAgreed(true); setTosPrompt(false); }} />
          </div>
        </div>
      )}
    </div>
  );
}
