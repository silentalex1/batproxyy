import { useState } from 'react';

export const TOS_KEY = 'batprox-tos-agreed';

export function hasAgreedTos() {
  try { return localStorage.getItem(TOS_KEY) === '1'; } catch { return false; }
}

export function agreeTos() {
  try { localStorage.setItem(TOS_KEY, '1'); } catch {}
}

const MAIN_RULES = [
  { d: 'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3zM9 12l2 2 4-4', title: 'Keep it private', text: 'Telling teachers about the site or its users gets your account removed.', tone: '#a78bfa' },
  { d: 'M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.03 5.91c-.56-.1-1.16.03-1.56.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.82c0-.6.24-1.17.66-1.59l6.5-6.5c.4-.4.53-1 .43-1.56A6 6 0 1121.75 8.25z', title: 'Use your own account', text: 'Logging into someone else’s account resets their code and can cost you yours.', tone: '#60a5fa' },
  { d: 'M14.8 14.8a4 4 0 01-5.6 0M9 9.5h.01M15 9.5h.01M12 21a9 9 0 100-18 9 9 0 000 18z', title: 'Be cool to the owner', text: 'Jokes are fine, but stop when you’re asked to.', tone: '#34d399' },
  { d: 'M18.36 5.64A9 9 0 105.64 18.36 9 9 0 0018.36 5.64zM5.64 5.64l12.72 12.72', title: 'No reporting to staff', text: 'Reporting the site or owner to the principal means a permanent blacklist.', tone: '#f87171' }
];

const MORE_RULES = [
  'Access is $5. The price and these rules can change at any time.',
  'Pay later is allowed, but it is due within a week or the account is removed.',
  'Free entry is a trial. Keep the account by paying the $5.',
  'AI chat messages may be used to improve the BatProx AI model.',
  'Accounts may be paused while someone is being investigated.',
  'Don’t say who made the site while a teacher is nearby.',
  'Keep things low and don’t spread the owner’s name around.',
  'If you get caught using the site, that is on you.',
  'Share accounts from Settings > Profile. Never share your invite code.'
];

export default function TosCard({ onAccept, acceptLabel = 'I understand' }: { onAccept: () => void; acceptLabel?: string }) {
  const [more, setMore] = useState(false);
  return (
    <div className="w-full">
      <ul className="grid gap-2.5">
        {MAIN_RULES.map((r) => (
          <li key={r.title} className="flex items-start gap-3.5 rounded-2xl bg-white/[0.035] border border-white/[0.07] p-3.5">
            <span className="shrink-0 w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: `${r.tone}1f`, color: r.tone, boxShadow: `inset 0 0 0 1px ${r.tone}40` }}>
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d={r.d} /></svg>
            </span>
            <span className="min-w-0 text-left">
              <span className="block text-[13.5px] font-semibold text-white">{r.title}</span>
              <span className="block text-[12.5px] text-white/55 leading-snug mt-0.5">{r.text}</span>
            </span>
          </li>
        ))}
      </ul>

      <button type="button" onClick={() => setMore((v) => !v)} className="mt-3 w-full flex items-center justify-center gap-1.5 text-[12px] text-white/45 hover:text-white/80 transition-colors">
        {more ? 'Hide the rest' : 'Show all rules'}
        <svg className={`w-3.5 h-3.5 transition-transform ${more ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" /></svg>
      </button>
      {more && (
        <ol className="mt-3 space-y-1.5 text-left bp-fade">
          {MORE_RULES.map((t, i) => (
            <li key={t} className="flex gap-2.5 text-[12px] text-white/55 leading-snug">
              <span className="shrink-0 w-5 text-right tabular-nums text-white/30">{i + 5}.</span>
              {t}
            </li>
          ))}
        </ol>
      )}

      <button
        type="button"
        onClick={onAccept}
        className="mt-5 w-full h-12 rounded-2xl text-white text-[15px] font-semibold transition-transform hover:scale-[1.01] active:scale-[0.99]"
        style={{ background: 'linear-gradient(135deg, var(--bp-accent), var(--bp-accent-2))', boxShadow: '0 14px 34px -12px rgba(var(--bp-glow), 0.8)' }}
      >
        {acceptLabel}
      </button>
    </div>
  );
}
