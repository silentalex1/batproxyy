import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Settings from './Settings';
import DailyReminder from './DailyReminder';
import VotePrompt from './VotePrompt';
import Launcher from './launcher/Launcher';
import { launchAboutBlankCloak, isAboutBlankTabEnabled } from './cloak';
import { initUltraviolet } from './uv';
import { startPresence } from './presence';
import { useLowPower } from './power';
import { forgetDevice } from './device';

interface FeedbackNote {
  id: number;
  content: string;
  status: string;
  title?: string;
  reply?: string;
  replied_by?: string;
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [showSuggestionsModal, setShowSuggestionsModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [suggestionText, setSuggestionText] = useState('');
  const [suggestionTitle, setSuggestionTitle] = useState('');
  const [suggestionGenre, setSuggestionGenre] = useState('Feedback suggestions');
  const [username, setUsername] = useState<string>('');
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [isMod, setIsMod] = useState<boolean>(false);
  const [approvedFeedback, setApprovedFeedback] = useState<FeedbackNote | null>(null);
  const [fixVote, setFixVote] = useState<boolean | null>(null);
  const pendingNotesRef = useRef<number[]>([]);
  useLowPower();
  const [showThanks, setShowThanks] = useState(false);
  const [thanksFading, setThanksFading] = useState(false);
  const [updateNotice, setUpdateNotice] = useState(false);
  const [updateId, setUpdateId] = useState(0);
  const [showReminder, setShowReminder] = useState(false);

  useEffect(() => {
    fetch('/api/check-blacklist').then(r => { if (!r.ok) throw new Error(); return r.json(); }).then(d => { if (d.banned) location.href = 'https://banned.stealthybat.org'; }).catch(() => {});
    document.title = 'Bat Prox';
    setUsername(localStorage.getItem('batprox-user') || 'user');

    const verify = async () => {
      const token = localStorage.getItem('batprox-token');
      if (!token) {
        navigate('/');
        return;
      }
      try {
        const response = await fetch('/api/auth/me', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (!response.ok) {
          localStorage.removeItem('batprox-token');
          localStorage.removeItem('batprox-user');
          navigate('/');
        } else {
          setIsAdmin(!!data.isAdmin);
          setIsMod(!!(data.isMod || (data.rank && data.rank !== 'user')));
          if (isAboutBlankTabEnabled()) {
            launchAboutBlankCloak();
          }
        }
      } catch {
        navigate('/');
      }
    };
    verify();
    startPresence();
    fetch('/api/changelogs').then(r => r.ok ? r.json() : null).then(d => {
      const logs = (d && d.changelogs) || [];
      const latest = logs.find((c: { announce?: boolean }) => c.announce);
      if (!latest) return;
      let seen = 0;
      try { seen = Number(localStorage.getItem('batprox-last-announce') || 0); } catch {}
      if (latest.id > seen) { try { localStorage.setItem('batprox-last-announce', String(latest.id)); } catch {} setUpdateId(latest.id); setUpdateNotice(true); }
    }).catch(() => {});
    initUltraviolet().catch(() => {});
    const token = localStorage.getItem('batprox-token');
    if (token) {
      fetch('/api/user/settings', { headers: { 'Authorization': `Bearer ${token}` } }).then(r => r.ok ? r.json() : null).then(d => {
        if (d && d.settings) localStorage.setItem('batprox-settings', JSON.stringify(d.settings));
      }).catch(() => {});
    }

    let notificationTimeout: ReturnType<typeof setTimeout> | null = null;
    const checkNotifications = async () => {
      if (notificationTimeout) clearTimeout(notificationTimeout);
      notificationTimeout = setTimeout(async () => {
        if (!username) return;
        try {
          const response = await fetch(`/api/suggestions/${encodeURIComponent(username)}`);
          if (response.status === 429) return;
          const contentType = response.headers.get('content-type');
          if (!contentType || !contentType.includes('application/json')) return;
          const data = await response.json();
          if (data.notifications && data.notifications.length > 0) {
            let dismissed: number[] = [];
            try {
              dismissed = JSON.parse(localStorage.getItem('batprox-dismissed-feedback') || '[]');
            } catch {
              dismissed = [];
            }
            pendingNotesRef.current = (data.notifications || []).map((n: { id: number }) => n.id);
            const fresh = data.notifications.find((n: { id: number }) => !dismissed.includes(n.id)) as FeedbackNote | undefined;
            if (fresh) {
              dismissed.push(fresh.id);
              localStorage.setItem('batprox-dismissed-feedback', JSON.stringify(dismissed));
              setApprovedFeedback({ id: fresh.id, content: fresh.content, status: fresh.status, title: fresh.title || '', reply: fresh.reply || '', replied_by: fresh.replied_by || '' });
            }
          }
        } catch {
          return;
        }
      }, 300);
    };

    const notificationInterval = setInterval(checkNotifications, 3000);

    return () => {
      clearInterval(notificationInterval);
      if (notificationTimeout) clearTimeout(notificationTimeout);
    };
  }, [username, navigate]);

  useEffect(() => {
    if (!showSuggestionsModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowSuggestionsModal(false);
        setSuggestionText('');
        setSuggestionTitle('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showSuggestionsModal]);

  const handleSuggestionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suggestionText.trim()) return;
    try {
      const response = await fetch('/api/suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: suggestionTitle, content: suggestionText, userIdentifier: username || 'anonymous', genre: suggestionGenre }),
      });
      if (response.ok) {
        setShowSuggestionsModal(false);
        setSuggestionText('');
        setSuggestionTitle('');
        setShowThanks(true);
        setThanksFading(false);
        setTimeout(() => setThanksFading(true), 3200);
        setTimeout(() => setShowThanks(false), 3800);
      } else {
        const error = await response.json().catch(() => ({}));
        alert('Failed to submit suggestion: ' + (error.error || 'Unknown error'));
      }
    } catch {
      alert('Network error. Please make sure the backend server is running.');
    }
  };

  const logout = () => {
    localStorage.removeItem('batprox-token');
    localStorage.removeItem('batprox-user');
    forgetDevice();
    navigate('/');
  };

  const blocked = showSuggestionsModal || showSettingsModal || showReminder || !!approvedFeedback || updateNotice;

  return (
    <>
      <VotePrompt />
      <Launcher
        username={username}
        isAdmin={isAdmin}
        isMod={isMod}
        blocked={blocked}
        onLogout={logout}
        onSettings={() => setShowSettingsModal(true)}
        onSuggestions={() => setShowSuggestionsModal(true)}
        onReminder={() => setShowReminder(true)}
      />

      {showSuggestionsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 bp-fade" onClick={() => setShowSuggestionsModal(false)}>
          <div className="bp-sheet w-full max-w-lg rounded-3xl bp-glass-strong p-7 sm:p-8" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h2 className="text-xl font-bold text-white mb-1.5">Feedback</h2>
            <p className="text-white/50 mb-5 text-sm">Website improvements, games to add, or features you want.</p>
            <form onSubmit={handleSuggestionSubmit} className="space-y-3">
              <select
                value={suggestionGenre}
                onChange={(e) => setSuggestionGenre(e.target.value)}
                className="w-full h-11 px-4 rounded-xl bg-white/[0.05] border border-white/10 text-white text-sm focus:outline-none focus:border-[color:var(--bp-accent)] cursor-pointer"
              >
                <option value="Feedback suggestions" style={{ background: '#0b0b10' }}>Feedback suggestions</option>
                <option value="Website bug" style={{ background: '#0b0b10' }}>Website bug</option>
              </select>
              <input
                value={suggestionTitle}
                onChange={(e) => setSuggestionTitle(e.target.value)}
                placeholder="Title"
                className="w-full h-11 px-4 rounded-xl bg-white/[0.05] border border-white/10 text-white placeholder-white/35 focus:outline-none focus:border-[color:var(--bp-accent)] text-sm"
              />
              <textarea
                value={suggestionText}
                onChange={(e) => setSuggestionText(e.target.value)}
                placeholder="Your suggestion..."
                className="w-full px-4 py-3 rounded-xl bg-white/[0.05] border border-white/10 text-white placeholder-white/35 focus:outline-none focus:border-[color:var(--bp-accent)] min-h-[120px] resize-none text-sm"
              />
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => { setShowSuggestionsModal(false); setSuggestionText(''); setSuggestionTitle(''); }}
                  className="flex-1 h-11 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-white/80 text-sm font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 h-11 rounded-xl text-white text-sm font-semibold transition-opacity hover:opacity-90"
                  style={{ background: 'linear-gradient(135deg, var(--bp-accent), var(--bp-accent-2))' }}
                >
                  Send suggestion
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showThanks && (
        <div
          className={`fixed top-6 left-1/2 z-[60] px-6 py-3.5 rounded-xl bp-glass-strong text-white/90 text-sm font-medium ${thanksFading ? 'animate-fade-down-out' : 'animate-fade-down'}`}
          style={{ transform: 'translateX(-50%)' }}
        >
          thank you for your feedback!
        </div>
      )}

      {approvedFeedback && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 bp-fade">
          <div className="bp-sheet w-full max-w-md rounded-3xl bp-glass-strong p-8 text-center">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-5 ${approvedFeedback.status === 'declined' ? 'bg-red-600/15 border border-red-500/30' : 'bg-green-600/15 border border-green-500/30'}`}>
              <svg className={`w-7 h-7 ${approvedFeedback.status === 'declined' ? 'text-red-400' : 'text-green-400'}`} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                {approvedFeedback.status === 'declined' ? (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                )}
              </svg>
            </div>
            {approvedFeedback.reply ? (
              <h3 className="text-lg font-semibold text-white mb-2">&lt;{approvedFeedback.replied_by || 'Micah'}&gt; has replied to your suggestion.</h3>
            ) : approvedFeedback.status === 'declined' ? (
              <h3 className="text-lg font-semibold text-white mb-2">your suggestion{approvedFeedback.title ? ` "${approvedFeedback.title}"` : ''} has been declined.</h3>
            ) : (
              <h3 className="text-lg font-semibold text-white mb-2">your suggestion{approvedFeedback.title ? ` "${approvedFeedback.title}"` : ''} has been accepted.</h3>
            )}
            {approvedFeedback.reply ? (
              <div className="rounded-xl bg-amber-500/[0.07] border border-amber-500/25 px-4 py-3 mb-4 text-left">
                <p className="text-[10px] uppercase tracking-wider text-amber-300/70 mb-1.5">reply</p>
                <p className="text-sm text-amber-50/90 whitespace-pre-wrap break-words">{approvedFeedback.reply}</p>
              </div>
            ) : approvedFeedback.status !== 'declined' ? (
              <p className="text-sm text-white/50 mb-4">however feedback may take a bit to be added so please be patient.</p>
            ) : null}
            <div className="rounded-xl bg-white/[0.04] border border-white/10 px-4 py-3 mb-4">
              <p className="text-xs text-white/70 mb-2.5">Did i fix your issue?</p>
              <div className="flex gap-2 justify-center">
                <button
                  onClick={() => setFixVote(true)}
                  aria-label="Yes"
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-all ${fixVote === true ? 'bg-green-600 border-green-500' : 'bg-white/5 border-white/15 hover:border-green-500/50'}`}
                >
                  <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" strokeWidth={3} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                </button>
                <button
                  onClick={() => setFixVote(false)}
                  aria-label="No"
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-all ${fixVote === false ? 'bg-red-600 border-red-500' : 'bg-white/5 border-white/15 hover:border-red-500/50'}`}
                >
                  <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" strokeWidth={3} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
              </div>
            </div>
            <button
              onClick={() => {
                if (fixVote !== null) {
                  fetch('/api/feedback-response', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ feedbackId: approvedFeedback.id, user: username || 'anonymous', fixed: fixVote }) }).catch(() => {});
                }
                let dismissed: number[] = [];
                try {
                  dismissed = JSON.parse(localStorage.getItem('batprox-dismissed-feedback') || '[]');
                } catch {
                  dismissed = [];
                }
                for (const id of [...pendingNotesRef.current, approvedFeedback.id]) {
                  if (!dismissed.includes(id)) dismissed.push(id);
                }
                localStorage.setItem('batprox-dismissed-feedback', JSON.stringify(dismissed));
                fetch('/api/notifications/seen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userIdentifier: username || 'anonymous', ids: dismissed }) }).catch(() => {});
                setFixVote(null);
                setApprovedFeedback(null);
              }}
              className="w-full h-11 rounded-xl text-white text-sm font-semibold transition-opacity hover:opacity-90"
              style={{ background: 'linear-gradient(135deg, var(--bp-accent), var(--bp-accent-2))' }}
            >
              submit response
            </button>
          </div>
        </div>
      )}

      {updateNotice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 bp-fade">
          <div className="bp-sheet w-full max-w-sm rounded-3xl bp-glass-strong p-8 text-center">
            <p className="text-white text-base font-semibold mb-2">the website has been updated..</p>
            <p className="text-sm text-white/55 mb-6">check the changelog to see what has been changed!</p>
            <button
              onClick={() => { try { localStorage.setItem('batprox-last-announce', String(updateId)); } catch {} setUpdateNotice(false); navigate('/changelog'); }}
              className="w-full h-11 rounded-xl text-white text-sm font-semibold transition-opacity hover:opacity-90"
              style={{ background: 'linear-gradient(135deg, var(--bp-accent), var(--bp-accent-2))' }}
            >
              Okay :)
            </button>
          </div>
        </div>
      )}

      <Settings isOpen={showSettingsModal} onClose={() => setShowSettingsModal(false)} />
      <DailyReminder isOpen={showReminder} onClose={() => setShowReminder(false)} />
    </>
  );
}
