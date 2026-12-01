import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Starfield from './Starfield';
import BatMascot from '../BatMascot';
import { BatteryIndicator, RotatingTagline } from '../Chrome';
import { buildSearchUrl, isWebUrl } from '../engines';
import { openAboutBlankPage } from '../cloak';
import {
  AppDef,
  AppGlyph,
  AppIcon,
  CORE_APPS,
  EXTRA_APPS,
  appHref,
  loadCustomApps,
  loadDock,
  saveCustomApps,
  saveDock
} from './registry';

interface LauncherProps {
  username: string;
  isAdmin: boolean;
  isMod: boolean;
  blocked: boolean;
  onLogout: () => void;
  onSettings: () => void;
  onSuggestions: () => void;
  onReminder: () => void;
}

interface Command {
  id: string;
  label: string;
  hint: string;
  keywords: string[];
  icon: React.ReactNode;
  run: () => void;
}

type Result =
  | { type: 'app'; app: AppDef }
  | { type: 'cmd'; cmd: Command }
  | { type: 'web'; query: string };

const TAGLINES = [
  'school sucks',
  'Website took 3 weeks to make.',
  'Website was only made by an 18 yr old.',
  'Press / to search, 1-9 to open your dock.',
  'Right-click any app to pin it, cloak it or open it in a new tab.',
  'Did you also know if you press shift+s you can switch accounts?'
];

const SWATCHES = ['#a855f7', '#6366f1', '#3b82f6', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#ec4899'];

function Icon({ d, className = 'w-[18px] h-[18px]' }: { d: string; className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
      <path d={d} />
    </svg>
  );
}

const PATHS = {
  search: 'M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 100-15 7.5 7.5 0 000 15z',
  gear: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065zM15 12a3 3 0 11-6 0 3 3 0 016 0z',
  shield: 'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z',
  users: 'M17 20v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M10 10a4 4 0 100-8 4 4 0 000 8zM21 20v-2a4 4 0 00-3-3.87M16 2.13a4 4 0 010 7.75',
  trophy: 'M8 21h8M12 17v4M7 4h10v4a5 5 0 01-10 0V4zM17 5h3v2a3 3 0 01-3 3M7 5H4v2a3 3 0 003 3',
  log: 'M4 6h16M4 12h16M4 18h10',
  pulse: 'M3 12h4l3-8 4 16 3-8h4',
  bulb: 'M9 18h6M10 22h4M12 2a7 7 0 00-4 12.7V17h8v-2.3A7 7 0 0012 2z',
  logout: 'M15 17l5-5-5-5M20 12H9M12 21H5a2 2 0 01-2-2V5a2 2 0 012-2h7',
  home: 'M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9.5z',
  pin: 'M12 17v5M9 3h6l-1 6 4 4H6l4-4-1-6z',
  external: 'M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1h5',
  ghost: 'M5 21V10a7 7 0 0114 0v11l-2.5-2-2.3 2-2.2-2-2.2 2-2.3-2L5 21zM9.5 11h.01M14.5 11h.01',
  trash: 'M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3',
  close: 'M6 6l12 12M18 6L6 18',
  chevron: 'M6 9l6 6 6-6',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'
};

function useClock() {
  const read = () => {
    const now = new Date();
    const t = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
    const [hms, ampm = ''] = t.split(' ');
    const [hh = '', mm = '', ss = ''] = hms.split(':');
    return { hm: `${hh}:${mm}`, ss, ampm, date: now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }) };
  };
  const [clock, setClock] = useState(read);
  useEffect(() => {
    const id = setInterval(() => setClock(read()), 1000);
    return () => clearInterval(id);
  }, []);
  return clock;
}

function useOnlineCount() {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await fetch('/api/presence', { cache: 'no-store' });
        if (!r.ok) return;
        const d = await r.json();
        if (alive) setCount(((d && d.users) || []).filter((u: { active?: boolean }) => u.active).length);
      } catch {}
    };
    load();
    const id = setInterval(load, 30000);
    return () => { alive = false; clearInterval(id); };
  }, []);
  return count;
}

function matches(text: string, q: string) {
  return text.toLowerCase().includes(q);
}

export default function Launcher({ username, isAdmin, isMod, blocked, onLogout, onSettings, onSuggestions, onReminder }: LauncherProps) {
  const navigate = useNavigate();
  const clock = useClock();
  const online = useOnlineCount();
  const searchRef = useRef<HTMLInputElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressClick = useRef(false);

  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(0);
  const [dock, setDock] = useState<string[]>(loadDock);
  const [custom, setCustom] = useState<AppDef[]>(loadCustomApps);
  const [menu, setMenu] = useState<{ app: AppDef; x: number; y: number } | null>(null);
  const [modal, setModal] = useState<'more' | 'add' | null>(null);
  const [userMenu, setUserMenu] = useState(false);
  const [toast, setToast] = useState('');

  const allApps = useMemo(() => [...CORE_APPS, ...custom, ...EXTRA_APPS], [custom]);
  const gridApps = useMemo(() => [...CORE_APPS, ...custom], [custom]);
  const byId = useCallback((id: string) => allApps.find((a) => a.id === id), [allApps]);
  const dockApps = useMemo(() => dock.map(byId).filter((a): a is AppDef => !!a), [dock, byId]);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? '' : t)), 2200);
  }, []);

  const openApp = useCallback((app: AppDef) => {
    if (app.kind === 'reminder') { onReminder(); return; }
    navigate(appHref(app));
  }, [navigate, onReminder]);

  const openNewTab = (app: AppDef) => {
    window.open(window.location.origin + appHref(app), '_blank');
  };

  const cloakApp = (app: AppDef) => {
    openAboutBlankPage(window.location.origin + appHref(app));
  };

  const togglePin = (app: AppDef) => {
    setDock((prev) => {
      const has = prev.includes(app.id);
      if (!has && prev.length >= 10) { flash('Your dock is full - unpin something first.'); return prev; }
      const next = has ? prev.filter((x) => x !== app.id) : [...prev, app.id];
      saveDock(next);
      flash(has ? `${app.label} unpinned` : `${app.label} pinned to dock`);
      return next;
    });
  };

  const removeCustom = (app: AppDef) => {
    setCustom((prev) => {
      const next = prev.filter((a) => a.id !== app.id);
      saveCustomApps(next);
      return next;
    });
    setDock((prev) => { const next = prev.filter((x) => x !== app.id); saveDock(next); return next; });
  };

  const addCustom = (label: string, url: string, color: string) => {
    const app: AppDef = { id: 'custom-' + Date.now().toString(36), label, color, kind: 'proxy', target: url, keywords: [], custom: true };
    setCustom((prev) => {
      const next = [...prev, app];
      saveCustomApps(next);
      return next;
    });
    flash(`${label} added`);
  };

  const commands: Command[] = useMemo(() => {
    const list: Array<Command & { show: boolean }> = [
      { id: 'settings', label: 'Settings', hint: 'Themes, backgrounds, cloaking', keywords: ['preferences', 'theme', 'options'], icon: <Icon d={PATHS.gear} />, run: onSettings, show: true },
      { id: 'admin', label: 'Admin panel', hint: 'Manage users and the site', keywords: ['admin', 'manage'], icon: <Icon d={PATHS.shield} />, run: () => navigate('/admin-panel'), show: isAdmin },
      { id: 'staff', label: 'Staff panel', hint: 'Moderation tools', keywords: ['staff', 'mod', 'moderate'], icon: <Icon d={PATHS.users} />, run: () => navigate('/moderate-staff'), show: isAdmin || isMod },
      { id: 'leaderboards', label: 'User leaderboards', hint: 'Who plays the most', keywords: ['leaderboard', 'activity', 'top'], icon: <Icon d={PATHS.trophy} />, run: () => navigate('/useractivity'), show: true },
      { id: 'changelog', label: 'Changelogs', hint: 'What changed recently', keywords: ['updates', 'news', 'changes'], icon: <Icon d={PATHS.log} />, run: () => navigate('/changelog'), show: true },
      { id: 'status', label: 'Status', hint: 'Is everything up?', keywords: ['status', 'uptime', 'down'], icon: <Icon d={PATHS.pulse} />, run: () => navigate('/bat-status'), show: true },
      { id: 'suggestions', label: 'Suggestions', hint: 'Send feedback or a bug', keywords: ['feedback', 'bug', 'idea'], icon: <Icon d={PATHS.bulb} />, run: onSuggestions, show: true },
      { id: 'apps', label: 'More apps', hint: 'Every app in one place', keywords: ['apps', 'all'], icon: <Icon d={PATHS.grid} />, run: () => setModal('more'), show: true },
      { id: 'add', label: 'Add app', hint: 'Add your own site shortcut', keywords: ['new', 'shortcut', 'custom'], icon: <Icon d="M12 5v14M5 12h14" />, run: () => setModal('add'), show: true },
      { id: 'logout', label: 'Logout', hint: 'Sign out of this device', keywords: ['sign out', 'exit'], icon: <Icon d={PATHS.logout} />, run: onLogout, show: true }
    ];
    return list.filter((c) => c.show);
  }, [isAdmin, isMod, navigate, onLogout, onSettings, onSuggestions]);

  const q = query.trim().toLowerCase();
  const results: Result[] = useMemo(() => {
    if (!q) return [];
    const apps = allApps
      .filter((a) => matches(a.label, q) || a.id.startsWith(q) || a.keywords.some((k) => k.startsWith(q)))
      .sort((a, b) => Number(!a.label.toLowerCase().startsWith(q)) - Number(!b.label.toLowerCase().startsWith(q)))
      .map((app) => ({ type: 'app' as const, app }));
    const cmds = commands
      .filter((c) => matches(c.label, q) || c.id.startsWith(q) || c.keywords.some((k) => k.startsWith(q)))
      .map((cmd) => ({ type: 'cmd' as const, cmd }));
    return [...apps.slice(0, 6), ...cmds.slice(0, 4), { type: 'web' as const, query: query.trim() }];
  }, [q, query, allApps, commands]);

  const visibleGrid = q ? gridApps.filter((a) => matches(a.label, q) || a.id.startsWith(q) || a.keywords.some((k) => k.startsWith(q))) : gridApps;

  useEffect(() => { setActive(0); }, [q]);

  const runResult = (r: Result | undefined) => {
    if (!r) return;
    setQuery('');
    searchRef.current?.blur();
    if (r.type === 'app') openApp(r.app);
    else if (r.type === 'cmd') r.cmd.run();
    else navigate(`/search-engine?url=${encodeURIComponent(buildSearchUrl(r.query))}`);
  };

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(results.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); runResult(results[active]); }
    else if (e.key === 'Escape') { e.preventDefault(); setQuery(''); searchRef.current?.blur(); }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (menu) { setMenu(null); return; }
        if (modal) { setModal(null); return; }
        if (userMenu) { setUserMenu(false); return; }
      }
      if (blocked || modal || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      const tag = t?.tagName || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
      if (e.key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (!e.shiftKey && /^[0-9]$/.test(e.key)) {
        const idx = e.key === '0' ? 9 : Number(e.key) - 1;
        const app = dockApps[idx];
        if (app) { e.preventDefault(); openApp(app); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [blocked, modal, menu, userMenu, dockApps, openApp]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => { window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); };
  }, [menu]);

  useEffect(() => {
    if (!userMenu) return;
    const onDown = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) setUserMenu(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [userMenu]);

  const openMenuAt = (app: AppDef, x: number, y: number) => {
    const mw = 220;
    const mh = app.custom ? 196 : 152;
    setMenu({ app, x: Math.max(8, Math.min(x, window.innerWidth - mw - 8)), y: Math.max(8, Math.min(y, window.innerHeight - mh - 8)) });
  };

  const tileHandlers = (app: AppDef) => ({
    onClick: () => {
      if (suppressClick.current) { suppressClick.current = false; return; }
      openApp(app);
    },
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); openMenuAt(app, e.clientX, e.clientY); },
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse') return;
      const { clientX, clientY } = e;
      if (pressTimer.current) clearTimeout(pressTimer.current);
      pressTimer.current = setTimeout(() => {
        suppressClick.current = true;
        try { navigator.vibrate?.(12); } catch {}
        openMenuAt(app, clientX, clientY);
      }, 480);
    },
    onPointerUp: () => { if (pressTimer.current) clearTimeout(pressTimer.current); },
    onPointerLeave: () => { if (pressTimer.current) clearTimeout(pressTimer.current); },
    onPointerCancel: () => { if (pressTimer.current) clearTimeout(pressTimer.current); }
  });

  const role = isAdmin ? 'ADMIN' : isMod ? 'MOD' : '';
  const userItems = commands.filter((c) => c.id !== 'logout' && c.id !== 'apps' && c.id !== 'add');

  return (
    <div className="bp-launcher bp-launch-in relative min-h-screen w-full text-white font-sans pb-28 sm:pb-32" onClick={() => menu && setMenu(null)}>
      <Starfield />

      {isAdmin && (
        <div className="bp-admin-strip relative z-30 w-full h-8 flex items-center gap-1 px-3 sm:px-5 overflow-x-auto text-[11px]">
          <span className="shrink-0 inline-flex items-center gap-1.5 pr-3 mr-1 font-semibold tracking-[0.18em] uppercase text-emerald-300/90 border-r border-white/10">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
            Admin
          </span>
          {[
            { label: 'Admin panel', to: '/admin-panel' },
            { label: 'Staff panel', to: '/moderate-staff' },
            { label: 'Leaderboards', to: '/useractivity' },
            { label: 'Changelogs', to: '/changelog' },
            { label: 'Status', to: '/bat-status' }
          ].map((l) => (
            <button key={l.to} onClick={() => navigate(l.to)} className="shrink-0 px-2.5 h-6 rounded-md text-white/55 hover:text-white hover:bg-white/[0.06] transition-colors">{l.label}</button>
          ))}
          <button onClick={onSuggestions} className="shrink-0 px-2.5 h-6 rounded-md text-white/55 hover:text-white hover:bg-white/[0.06] transition-colors">Suggestions</button>
        </div>
      )}

      <header className="relative z-30 w-full max-w-7xl mx-auto flex items-center justify-between gap-3 px-4 sm:px-8 pt-4 sm:pt-5">
        <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="flex items-center gap-2.5 min-w-0 group">
          <span className="w-9 h-9 rounded-xl flex items-center justify-center shadow-lg overflow-hidden" style={{ background: 'linear-gradient(140deg, var(--bp-accent), var(--bp-accent-2))', boxShadow: '0 8px 24px -8px rgba(var(--bp-glow), 0.8)' }}>
            <BatMascot size={32} />
          </span>
          <span className="text-[15px] font-extrabold tracking-tight" style={{ color: 'var(--bp-accent)' }}>Bat Prox</span>
        </button>

        <div className="flex items-center gap-2">
          <span className="hidden md:block"><BatteryIndicator /></span>
          {online !== null && (
            <span className="hidden sm:inline-flex items-center gap-2 h-9 px-3.5 rounded-full bp-glass text-[12px] text-white/70">
              <span className="relative flex w-2 h-2">
                <span className="absolute inline-flex w-full h-full rounded-full bg-emerald-400 opacity-60 animate-ping" />
                <span className="relative inline-flex w-2 h-2 rounded-full bg-emerald-400" />
              </span>
              {online} online
            </span>
          )}
          <div className="relative" ref={userMenuRef}>
            <button
              onClick={() => setUserMenu((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={userMenu}
              className={`flex items-center gap-2 h-9 pl-1 pr-2.5 rounded-full bp-glass transition-colors ${userMenu ? 'bg-white/[0.1]' : 'hover:bg-white/[0.08]'}`}
            >
              <span className="w-7 h-7 rounded-full flex items-center justify-center text-[12px] font-bold uppercase" style={{ background: 'linear-gradient(135deg, var(--bp-accent), var(--bp-accent-2))' }}>
                {(username || 'u').charAt(0)}
              </span>
              <span className="hidden sm:block text-[13px] text-white/85 max-w-[130px] truncate">{username}</span>
              {role && <span className={`hidden sm:inline-flex items-center h-5 px-1.5 rounded text-[9px] font-bold tracking-widest ${isAdmin ? 'bg-emerald-950/80 text-emerald-300' : 'bg-blue-950/80 text-blue-300'}`}>{role}</span>}
              <Icon d={PATHS.chevron} className={`w-3.5 h-3.5 text-white/50 transition-transform ${userMenu ? 'rotate-180' : ''}`} />
            </button>
            {userMenu && (
              <div role="menu" className="bp-pop absolute right-0 mt-2 w-64 z-50 rounded-2xl bp-glass-strong p-1.5">
                <div className="px-3 py-2.5 mb-1 border-b border-white/[0.06]">
                  <p className="text-[13px] font-semibold text-white truncate">{username}</p>
                  {role && <span className={`inline-flex mt-1 items-center h-5 px-1.5 rounded text-[9px] font-bold tracking-widest ${isAdmin ? 'bg-emerald-950/80 text-emerald-300' : 'bg-blue-950/80 text-blue-300'}`}>{isAdmin ? 'ADMIN' : 'MODERATOR'}</span>}
                </div>
                {userItems.map((c) => (
                  <button key={c.id} role="menuitem" onClick={() => { setUserMenu(false); c.run(); }} className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] text-white/75 hover:text-white hover:bg-white/[0.07] transition-colors">
                    <span className="text-white/45">{c.icon}</span>
                    {c.label}
                  </button>
                ))}
                <div className="my-1 h-px bg-white/[0.06]" />
                <button role="menuitem" onClick={() => { setUserMenu(false); onLogout(); }} className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] text-rose-300 hover:bg-rose-500/10 transition-colors">
                  <Icon d={PATHS.logout} />
                  Logout
                </button>
              </div>
            )}
          </div>
          <button onClick={onSettings} title="Settings" className="w-9 h-9 rounded-full bp-glass flex items-center justify-center text-white/70 hover:text-white hover:bg-white/[0.08] transition-colors">
            <Icon d={PATHS.gear} />
          </button>
        </div>
      </header>

      <main className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-8 flex flex-col items-center">
        <section className="flex flex-col items-center text-center pt-8 sm:pt-14">
          <p className="text-[10px] sm:text-[11px] tracking-[0.35em] uppercase text-white/40 mb-1.5">{clock.date}</p>
          <div className="flex items-baseline gap-1.5 tabular-nums leading-none text-white/85">
            <span className="text-4xl sm:text-5xl font-semibold tracking-tight" style={{ textShadow: '0 0 30px rgba(var(--bp-glow), 0.35)' }}>{clock.hm}</span>
            <span className="text-lg sm:text-xl font-medium text-white/35">{clock.ss}</span>
            <span className="text-xs sm:text-sm font-semibold text-white/40 ml-0.5">{clock.ampm}</span>
          </div>
          <h1 className="mt-3 text-[2.6rem] sm:text-6xl font-extrabold tracking-tight leading-none bp-title">Bat Prox</h1>
          <div className="mt-3 h-5">
            <RotatingTagline lines={TAGLINES} />
          </div>
        </section>

        <div className="relative w-full max-w-2xl mt-6 sm:mt-7 z-20">
          <div className={`relative flex items-center rounded-2xl bp-glass transition-all duration-300 ${focused ? 'bp-search-focus' : ''}`}>
            <Icon d={PATHS.search} className="w-5 h-5 absolute left-5 text-white/40 pointer-events-none" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onSearchKey}
              onFocus={() => setFocused(true)}
              onBlur={() => setTimeout(() => setFocused(false), 120)}
              placeholder="Search apps, commands or the web"
              aria-label="Search"
              spellCheck={false}
              autoComplete="off"
              className="w-full h-14 sm:h-[3.75rem] bg-transparent pl-14 pr-20 text-[15px] sm:text-base text-white placeholder-white/35 focus:outline-none"
            />
            <kbd className="hidden sm:flex absolute right-4 items-center justify-center h-7 min-w-[28px] px-2 rounded-lg border border-white/15 bg-white/[0.05] text-[12px] text-white/45 font-sans">/</kbd>
          </div>

          {focused && q && (
            <div className="bp-pop absolute left-0 right-0 mt-2 rounded-2xl bp-glass-strong p-1.5 max-h-[60vh] overflow-y-auto" role="listbox">
              {results.map((r, i) => {
                const on = i === active;
                const base = `w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${on ? 'bg-white/[0.09]' : 'hover:bg-white/[0.05]'}`;
                if (r.type === 'app') {
                  return (
                    <button key={'a' + r.app.id} role="option" aria-selected={on} onMouseEnter={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => runResult(r)} className={base}>
                      <AppIcon app={r.app} size="sm" />
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm text-white truncate">{r.app.label}</span>
                        <span className="block text-[11px] text-white/40">App</span>
                      </span>
                      {on && <span className="text-[11px] text-white/40">Enter</span>}
                    </button>
                  );
                }
                if (r.type === 'cmd') {
                  return (
                    <button key={'c' + r.cmd.id} role="option" aria-selected={on} onMouseEnter={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => runResult(r)} className={base}>
                      <span className="w-11 h-11 rounded-[14px] flex items-center justify-center bg-white/[0.06] border border-white/10 text-white/75">{r.cmd.icon}</span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm text-white truncate">{r.cmd.label}</span>
                        <span className="block text-[11px] text-white/40 truncate">{r.cmd.hint}</span>
                      </span>
                      {on && <span className="text-[11px] text-white/40">Enter</span>}
                    </button>
                  );
                }
                return (
                  <button key="web" role="option" aria-selected={on} onMouseEnter={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => runResult(r)} className={base}>
                    <span className="w-11 h-11 rounded-[14px] flex items-center justify-center text-white" style={{ background: 'linear-gradient(140deg, var(--bp-accent), var(--bp-accent-2))' }}>
                      <AppGlyph id="globe" className="w-5 h-5" />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm text-white truncate">{isWebUrl(r.query) ? 'Go to ' : 'Search the web for '}<span className="font-semibold">{r.query}</span></span>
                      <span className="block text-[11px] text-white/40">Opens in the proxy</span>
                    </span>
                    {on && <span className="text-[11px] text-white/40">Enter</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <section className="w-full mt-10 sm:mt-12">
          <div className="bp-grid">
            {visibleGrid.map((app, i) => (
              <button key={app.id} className="bp-tile group" style={{ animationDelay: `${Math.min(i, 16) * 28}ms` }} title={app.label} {...tileHandlers(app)}>
                <span className="relative">
                  <AppIcon app={app} />
                  {app.badge && (
                    <span className="absolute -top-1.5 -right-2 flex items-center gap-1 pl-1.5 pr-2 py-[3px] rounded-full text-[9px] font-semibold leading-none text-emerald-50 bg-emerald-500/90 ring-1 ring-emerald-300/40 shadow-[0_2px_10px_rgba(16,185,129,0.45)]">
                      <span className="w-[5px] h-[5px] rounded-full bg-white" />
                      {app.badge}
                    </span>
                  )}
                  {dock.includes(app.id) && <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-white/70" />}
                </span>
                <span className="bp-tile-label">{app.label}</span>
              </button>
            ))}
            {!q && (
              <>
                <button className="bp-tile group" onClick={() => setModal('add')} title="Add app">
                  <span className="bp-app-icon rounded-[22%] flex items-center justify-center border border-dashed border-white/25 bg-white/[0.03] text-white/70">
                    <AppGlyph id="add" className="w-[40%] h-[40%]" />
                  </span>
                  <span className="bp-tile-label">Add app</span>
                </button>
                <button className="bp-tile group" onClick={() => setModal('more')} title="More apps">
                  <span className="bp-app-icon rounded-[22%] flex items-center justify-center bp-glass text-white/80">
                    <AppGlyph id="more" className="w-[42%] h-[42%]" />
                  </span>
                  <span className="bp-tile-label">More apps</span>
                </button>
              </>
            )}
          </div>
          {q && visibleGrid.length === 0 && (
            <p className="text-center text-sm text-white/40 mt-2">No apps match "{query.trim()}" - press Enter to search the web.</p>
          )}
        </section>

        <a href="https://discord.gg/QreCHyeSpj" target="_blank" rel="noreferrer" className="mt-12 inline-flex items-center gap-2 h-10 px-5 rounded-full bp-glass text-sm text-white/70 hover:text-white transition-colors">
          <AppGlyph id="discord" className="w-4 h-4" />
          Join the Discord
        </a>
      </main>

      {dockApps.length > 0 && (
        <nav className="hidden sm:flex fixed bottom-5 left-1/2 -translate-x-1/2 z-40 items-end gap-1.5 px-2.5 py-2 rounded-[22px] bp-glass-strong bp-dock" aria-label="Dock">
          {dockApps.map((app, i) => (
            <button key={app.id} className="bp-dock-item group relative" {...tileHandlers(app)} aria-label={app.label}>
              <AppIcon app={app} size="sm" />
              <span className="bp-dock-tip">{app.label}<span className="ml-1.5 text-white/40">{i === 9 ? 0 : i + 1}</span></span>
            </button>
          ))}
          <span className="w-px h-8 mx-1 mb-1.5 bg-white/10" />
          <button className="bp-dock-item group relative" onClick={() => setModal('more')} aria-label="All apps">
            <span className="w-11 h-11 rounded-[14px] flex items-center justify-center bg-white/[0.06] border border-white/10 text-white/80">
              <AppGlyph id="more" className="w-5 h-5" />
            </span>
            <span className="bp-dock-tip">All apps</span>
          </button>
        </nav>
      )}

      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-40 bp-glass-strong border-t border-white/10 pb-[env(safe-area-inset-bottom)]" aria-label="Navigation">
        <div className="grid grid-cols-5 h-16">
          {[
            { label: 'Home', d: PATHS.home, run: () => window.scrollTo({ top: 0, behavior: 'smooth' }) },
            { label: 'Search', d: PATHS.search, run: () => searchRef.current?.focus() },
            { label: 'Games', d: 'M6 11h4M8 9v4M15 12h.01M18 10h.01M7.5 6h9a4.5 4.5 0 014.37 5.57l-1.2 4.8A2.5 2.5 0 0115.3 17.4L14 16h-4l-1.3 1.4a2.5 2.5 0 01-4.37-1.03l-1.2-4.8A4.5 4.5 0 017.5 6z', run: () => navigate('/homework') },
            { label: 'Chat', d: 'M8 10h.01M12 10h.01M16 10h.01M21 12a8 8 0 01-11.6 7.1L4 20l1-4.4A8 8 0 1121 12z', run: () => navigate('/chatting') },
            { label: 'Settings', d: PATHS.gear, run: onSettings }
          ].map((n, i) => (
            <button key={n.label} onClick={n.run} className={`flex flex-col items-center justify-center gap-1 text-[10px] ${i === 0 ? 'text-white' : 'text-white/50'}`}>
              <span className={i === 0 ? 'text-[color:var(--bp-accent)]' : ''}><Icon d={n.d} className="w-[22px] h-[22px]" /></span>
              {n.label}
            </button>
          ))}
        </div>
      </nav>

      {menu && (
        <div
          role="menu"
          className="bp-pop fixed z-[60] w-[220px] rounded-2xl bp-glass-strong p-1.5"
          style={{ left: menu.x, top: menu.y }}
          onClick={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className="flex items-center gap-2.5 px-2.5 py-2 mb-1 border-b border-white/[0.06]">
            <AppIcon app={menu.app} size="sm" />
            <span className="text-[13px] font-semibold text-white truncate">{menu.app.label}</span>
          </div>
          {[
            { label: dock.includes(menu.app.id) ? 'Unpin from dock' : 'Pin to dock', d: PATHS.pin, run: () => togglePin(menu.app), show: true },
            { label: 'Open in new tab', d: PATHS.external, run: () => openNewTab(menu.app), show: menu.app.kind !== 'reminder' },
            { label: 'Cloak this', d: PATHS.ghost, run: () => cloakApp(menu.app), show: menu.app.kind !== 'reminder' },
            { label: 'Remove app', d: PATHS.trash, run: () => removeCustom(menu.app), show: !!menu.app.custom }
          ].filter((x) => x.show).map((x) => (
            <button key={x.label} role="menuitem" onClick={() => { setMenu(null); x.run(); }} className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] transition-colors ${x.label === 'Remove app' ? 'text-rose-300 hover:bg-rose-500/10' : 'text-white/80 hover:text-white hover:bg-white/[0.07]'}`}>
              <Icon d={x.d} className="w-4 h-4 opacity-70" />
              {x.label}
            </button>
          ))}
        </div>
      )}

      {modal && (
        <AppsModal
          mode={modal}
          setMode={setModal}
          apps={allApps}
          dock={dock}
          onOpen={(a) => { setModal(null); openApp(a); }}
          onPin={togglePin}
          onAdd={(label, url, color) => { addCustom(label, url, color); setModal('more'); }}
          onClose={() => setModal(null)}
        />
      )}

      {toast && (
        <div className="bp-pop fixed bottom-24 sm:bottom-28 left-1/2 -translate-x-1/2 z-[70] px-4 py-2.5 rounded-xl bp-glass-strong text-[13px] text-white/90">{toast}</div>
      )}
    </div>
  );
}

function AppsModal({
  mode,
  setMode,
  apps,
  dock,
  onOpen,
  onPin,
  onAdd,
  onClose
}: {
  mode: 'more' | 'add';
  setMode: (m: 'more' | 'add') => void;
  apps: AppDef[];
  dock: string[];
  onOpen: (a: AppDef) => void;
  onPin: (a: AppDef) => void;
  onAdd: (label: string, url: string, color: string) => void;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState('');
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [color, setColor] = useState(SWATCHES[0]);
  const [err, setErr] = useState('');
  const f = filter.trim().toLowerCase();
  const list = f ? apps.filter((a) => matches(a.label, f) || a.keywords.some((k) => k.startsWith(f))) : apps;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = label.trim().slice(0, 24);
    let target = url.trim();
    if (!name) { setErr('Give your app a name.'); return; }
    if (!target) { setErr('Enter a website address.'); return; }
    if (!/^https?:\/\//i.test(target)) target = 'https://' + target;
    try { new URL(target); } catch { setErr('That address does not look right.'); return; }
    onAdd(name, target, color);
    setLabel('');
    setUrl('');
    setErr('');
  };

  return (
    <div className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center p-0 sm:p-6" onClick={onClose}>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-md bp-fade" />
      <div className="bp-sheet relative w-full sm:max-w-2xl max-h-[86vh] flex flex-col rounded-t-3xl sm:rounded-3xl bp-glass-strong overflow-hidden" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="flex items-center gap-2 p-4 sm:p-5 border-b border-white/[0.06]">
          <div className="flex p-1 rounded-xl bg-white/[0.05] border border-white/[0.06]">
            {(['more', 'add'] as const).map((m) => (
              <button key={m} onClick={() => setMode(m)} className={`px-4 h-8 rounded-lg text-[13px] font-medium transition-colors ${mode === m ? 'bg-white/[0.12] text-white' : 'text-white/50 hover:text-white/80'}`}>
                {m === 'more' ? 'All apps' : 'Add app'}
              </button>
            ))}
          </div>
          <button onClick={onClose} aria-label="Close" className="ml-auto w-9 h-9 rounded-xl flex items-center justify-center text-white/60 hover:text-white hover:bg-white/[0.08] transition-colors">
            <Icon d={PATHS.close} />
          </button>
        </div>

        {mode === 'more' ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5">
            <div className="relative mb-5">
              <Icon d={PATHS.search} className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-white/35" />
              <input autoFocus value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter apps" className="w-full h-11 pl-10 pr-4 rounded-xl bg-white/[0.05] border border-white/10 text-sm text-white placeholder-white/35 focus:outline-none focus:border-[color:var(--bp-accent)]" />
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-x-2 gap-y-5">
              {list.map((a) => (
                <div key={a.id} className="relative flex flex-col items-center">
                  <button onClick={() => onOpen(a)} className="bp-tile group w-full">
                    <AppIcon app={a} />
                    <span className="bp-tile-label">{a.label}</span>
                  </button>
                  <button
                    onClick={() => onPin(a)}
                    title={dock.includes(a.id) ? 'Unpin from dock' : 'Pin to dock'}
                    className={`absolute top-0 right-2 sm:right-3 w-6 h-6 rounded-full flex items-center justify-center border transition-colors ${dock.includes(a.id) ? 'bg-white text-black border-white' : 'bg-black/60 text-white/60 border-white/15 hover:text-white'}`}
                  >
                    <Icon d={PATHS.pin} className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
            {list.length === 0 && <p className="text-center text-sm text-white/40 py-6">Nothing found.</p>}
          </div>
        ) : (
          <form onSubmit={submit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-4">
              <AppIcon app={{ id: 'preview', label: label || '?', color, kind: 'proxy', target: '', keywords: [], custom: true }} />
              <p className="text-[13px] text-white/50 leading-relaxed">Add any website as an app. It opens through the proxy and shows up on your home screen.</p>
            </div>
            <label className="block">
              <span className="block text-[11px] uppercase tracking-wider text-white/45 mb-1.5">Name</span>
              <input autoFocus value={label} onChange={(e) => { setLabel(e.target.value); setErr(''); }} maxLength={24} placeholder="Spotify" className="w-full h-11 px-4 rounded-xl bg-white/[0.05] border border-white/10 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[color:var(--bp-accent)]" />
            </label>
            <label className="block">
              <span className="block text-[11px] uppercase tracking-wider text-white/45 mb-1.5">Website</span>
              <input value={url} onChange={(e) => { setUrl(e.target.value); setErr(''); }} placeholder="open.spotify.com" className="w-full h-11 px-4 rounded-xl bg-white/[0.05] border border-white/10 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[color:var(--bp-accent)]" />
            </label>
            <div>
              <span className="block text-[11px] uppercase tracking-wider text-white/45 mb-2">Color</span>
              <div className="flex flex-wrap gap-2">
                {SWATCHES.map((c) => (
                  <button key={c} type="button" onClick={() => setColor(c)} aria-label={c} className={`w-8 h-8 rounded-full transition-transform ${color === c ? 'ring-2 ring-white ring-offset-2 ring-offset-black scale-110' : 'hover:scale-110'}`} style={{ background: c }} />
                ))}
              </div>
            </div>
            {err && <p className="text-[13px] text-rose-300">{err}</p>}
            <button type="submit" className="w-full h-11 rounded-xl text-sm font-semibold text-white transition-opacity hover:opacity-90" style={{ background: 'linear-gradient(135deg, var(--bp-accent), var(--bp-accent-2))' }}>
              Add to home screen
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
