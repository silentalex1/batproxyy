import React from 'react';

export type AppKind = 'route' | 'proxy' | 'reminder';

export interface AppDef {
  id: string;
  label: string;
  color: string;
  kind: AppKind;
  target: string;
  keywords: string[];
  image?: string;
  badge?: string;
  custom?: boolean;
}

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export function AppGlyph({ id, className = 'w-7 h-7' }: { id: string; className?: string }) {
  switch (id) {
    case 'youtube':
      return <svg className={className} viewBox="0 0 24 24" {...stroke}><rect x="2.5" y="5.5" width="19" height="13" rx="4" /><path d="M10.2 9.4l4.6 2.6-4.6 2.6z" fill="currentColor" stroke="none" /></svg>;
    case 'discord':
      return <svg className={className} viewBox="0 0 24 24" {...stroke}><path d="M8 6.8c2.7-1 5.3-1 8 0 1.7 2.4 2.6 5.1 2.5 8.2-1.4 1.1-2.9 1.8-4.4 2.2l-1-1.6M8 6.8C6.3 9.2 5.4 11.9 5.5 15c1.4 1.1 2.9 1.8 4.4 2.2l1-1.6M8.6 14.9c2.3.9 4.5.9 6.8 0" /><circle cx="9.8" cy="12" r="1.1" fill="currentColor" stroke="none" /><circle cx="14.2" cy="12" r="1.1" fill="currentColor" stroke="none" /></svg>;
    case 'roblox':
      return <svg className={className} viewBox="0 0 24 24" {...stroke}><rect x="5" y="5" width="14" height="14" rx="1.5" transform="rotate(15 12 12)" /><rect x="10.4" y="10.4" width="3.2" height="3.2" transform="rotate(15 12 12)" fill="currentColor" stroke="none" /></svg>;
    case 'tiktok':
      return <svg className={className} viewBox="0 0 24 24" {...stroke}><path d="M14 3v11.2a3.4 3.4 0 11-2.6-3.3" /><path d="M14 6.2c.7 1.6 2.2 2.7 4 2.9" /></svg>;
    case 'music':
      return <svg className={className} viewBox="0 0 24 24" {...stroke}><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></svg>;
    case 'movies':
      return <svg className={className} viewBox="0 0 24 24" {...stroke}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M7 5v14M17 5v14M3 9h18M3 15h18" /></svg>;
    case 'games':
      return <svg className={className} viewBox="0 0 24 24" {...stroke}><path d="M6 11h4M8 9v4M15 12h.01M18 10h.01M7.5 6h9a4.5 4.5 0 014.37 5.57l-1.2 4.8A2.5 2.5 0 0115.3 17.4L14 16h-4l-1.3 1.4a2.5 2.5 0 01-4.37-1.03l-1.2-4.8A4.5 4.5 0 017.5 6z" /></svg>;
    case 'reminder':
      return <svg className={className} viewBox="0 0 24 24" {...stroke}><path d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 10-12 0v3.2a2 2 0 01-.6 1.4L4 17h5m6 0a3 3 0 11-6 0m6 0H9" /></svg>;
    case 'filedropper':
      return <svg className={className} viewBox="0 0 24 24" {...stroke}><path d="M12 16.5V9m0 0l-3 3m3-3l3 3M6.75 19.5a4.5 4.5 0 01-1.41-8.775 5.25 5.25 0 0110.233-2.33 3 3 0 013.758 3.848A3.752 3.752 0 0118 19.5H6.75z" /></svg>;
    case 'upscale':
      return <svg className={className} viewBox="0 0 24 24" {...stroke}><rect x="3" y="4" width="18" height="14" rx="2" /><path d="M3 14l4.5-4.5 3 3L15 8l6 6" /><circle cx="8.5" cy="8.5" r="1.2" /></svg>;
    case 'chatroom':
      return <svg className={className} viewBox="0 0 24 24" {...stroke}><path d="M8 10h.01M12 10h.01M16 10h.01M21 12a8 8 0 01-11.6 7.1L4 20l1-4.4A8 8 0 1121 12z" /></svg>;
    case 'scripts':
      return <svg className={className} viewBox="0 0 24 24" {...stroke}><path d="M10 16l-2-2 2-2M14 16l2-2-2-2M7 4h10a2 2 0 012 2v12a2 2 0 01-2 2H7a2 2 0 01-2-2V6a2 2 0 012-2z" /></svg>;
    case 'add':
      return <svg className={className} viewBox="0 0 24 24" {...stroke}><path d="M12 5v14M5 12h14" /></svg>;
    case 'more':
      return <svg className={className} viewBox="0 0 24 24" {...stroke}><rect x="4" y="4" width="6" height="6" rx="1.5" /><rect x="14" y="4" width="6" height="6" rx="1.5" /><rect x="4" y="14" width="6" height="6" rx="1.5" /><rect x="14" y="14" width="6" height="6" rx="1.5" /></svg>;
    case 'globe':
      return <svg className={className} viewBox="0 0 24 24" {...stroke}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18" /></svg>;
    default:
      return <svg className={className} viewBox="0 0 24 24" {...stroke}><path d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" /></svg>;
  }
}

export const CORE_APPS: AppDef[] = [
  { id: 'youtube', label: 'Youtube', color: '#ff0033', kind: 'proxy', target: 'https://youtube.com', keywords: ['video', 'yt'], image: '/assets/youtube.png' },
  { id: 'discord', label: 'Discord', color: '#5865f2', kind: 'proxy', target: 'https://discord.com', keywords: ['chat', 'dc'], image: '/assets/discord.png' },
  { id: 'roblox', label: 'Roblox', color: '#2a2a33', kind: 'proxy', target: 'https://roblox.com', keywords: ['game', 'rblx'], image: '/assets/robloxcom.png' },
  { id: 'tiktok', label: 'TikTok', color: '#111118', kind: 'proxy', target: 'https://tiktok.com', keywords: ['video', 'tt'] },
  { id: 'music', label: 'Music', color: '#7c3aed', kind: 'route', target: '/music-page', keywords: ['songs', 'audio', 'spotify'] },
  { id: 'movies', label: 'Movies', color: '#ef4444', kind: 'route', target: '/movies', keywords: ['film', 'tv', 'shows', 'watch'] },
  { id: 'ai', label: 'AI', color: '#8b5cf6', kind: 'route', target: '/ai-work', keywords: ['chat', 'gpt', 'assistant', 'homework'], badge: 'updated' },
  { id: 'games', label: 'Games', color: '#10b981', kind: 'route', target: '/homework', keywords: ['play', 'arcade', 'unblocked'] },
  { id: 'reminder', label: 'Daily Reminder', color: '#f59e0b', kind: 'reminder', target: '', keywords: ['alarm', 'notify', 'timer'] },
  { id: 'filedropper', label: 'File Dropper', color: '#6366f1', kind: 'route', target: '/file-dropper', keywords: ['upload', 'share', 'files'] },
  { id: 'upscale', label: 'Image to 4K', color: '#06b6d4', kind: 'route', target: '/image-to-4k', keywords: ['upscale', 'photo', 'image'] },
  { id: 'chatroom', label: 'Chatroom', color: '#3b82f6', kind: 'route', target: '/chatting', keywords: ['chat', 'dm', 'messages', 'friends'] }
];

export const EXTRA_APPS: AppDef[] = [
  { id: 'scripts', label: 'My Scripts', color: '#0ea5e9', kind: 'route', target: '/my-scripts', keywords: ['bookmarklet', 'js', 'code'] }
];

export const DEFAULT_DOCK = ['youtube', 'discord', 'roblox', 'tiktok', 'music', 'movies', 'ai', 'games', 'chatroom'];

const DOCK_KEY = 'bp-dock';
const CUSTOM_KEY = 'bp-custom-apps';

export function loadDock(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(DOCK_KEY) || 'null');
    if (Array.isArray(raw)) return raw.filter((x) => typeof x === 'string').slice(0, 10);
  } catch {}
  return DEFAULT_DOCK;
}

export function saveDock(ids: string[]) {
  try { localStorage.setItem(DOCK_KEY, JSON.stringify(ids.slice(0, 10))); } catch {}
}

export function loadCustomApps(): AppDef[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOM_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((x) => x && typeof x.label === 'string' && typeof x.target === 'string')
      .map((x) => ({ id: String(x.id), label: x.label, color: x.color || '#a855f7', kind: 'proxy' as const, target: x.target, keywords: [], custom: true }));
  } catch {
    return [];
  }
}

export function saveCustomApps(apps: AppDef[]) {
  try {
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(apps.map((a) => ({ id: a.id, label: a.label, color: a.color, target: a.target }))));
  } catch {}
}

export function appHref(app: AppDef): string {
  if (app.kind === 'proxy') return '/search-engine?url=' + encodeURIComponent(app.target);
  if (app.kind === 'route') return app.target;
  return '/dashboard';
}

export function AppIcon({ app, size = 'md' }: { app: AppDef; size?: 'sm' | 'md' }) {
  const box = size === 'sm' ? 'w-11 h-11 rounded-[14px]' : 'bp-app-icon rounded-[22%]';
  const glyph = size === 'sm' ? 'w-5 h-5' : 'w-[46%] h-[46%]';
  const img = size === 'sm' ? 'w-6 h-6' : 'w-[52%] h-[52%]';
  const [broken, setBroken] = React.useState(false);
  return (
    <span
      className={`relative ${box} flex items-center justify-center text-white overflow-hidden`}
      style={{ background: `linear-gradient(160deg, ${app.color}, ${app.color}cc)` }}
    >
      <span className="absolute inset-0 bg-gradient-to-b from-white/20 to-transparent opacity-60 pointer-events-none" />
      {app.image && !broken ? (
        <img src={app.image} alt="" draggable={false} className={`relative ${img} object-contain`} onError={() => setBroken(true)} />
      ) : app.custom ? (
        <span className="relative text-lg font-bold uppercase">{app.label.charAt(0)}</span>
      ) : (
        <AppGlyph id={app.id} className={`relative ${glyph}`} />
      )}
    </span>
  );
}
