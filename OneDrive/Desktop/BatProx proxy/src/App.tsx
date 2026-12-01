import React, { useEffect, useRef } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import SearchEngine from './SearchEngine';
import AdminPanel from './AdminPanel';
import MoreGames from './MoreGames';
import AIWork from './AIWork';
import Login from './Login';
import Dashboard from './Dashboard';
import Changelog from './Changelog';
import BatStatus from './BatStatus';
import ApiDocs from './ApiDocs';
import Chatting from './Chatting';
import AutoLogout from './AutoLogout';
import PageChrome from './PageChrome';
import TOS from './TOS';
import UserActivity from './UserActivity';
import StaffPanel from './StaffPanel';
import Movies from './Movies';
import LoginStatus from './LoginStatus';
import Advertisement from './Advertisement';
import MyScripts from './MyScripts';
import Apps from './Apps';
import FileDropper from './FileDropper';
import MusicPage from './MusicPage';
import ImageUpscale from './ImageUpscale';
import ReminderToast from './ReminderToast';
import { startErrorReporting } from './errorReport';
import { startPresence } from './presence';

function RouteFade({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof el.animate !== 'function') return;
    try { if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch {}
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.2,.7,.2,1)' });
  }, [location.pathname]);
  return <div ref={ref}>{children}</div>;
}

export default function App() {
  useEffect(() => { startPresence(); startErrorReporting(); }, []);
  return (
    <Router>
      <AutoLogout />
      <PageChrome />
      <ReminderToast />
      <RouteFade>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/search-engine" element={<SearchEngine />} />
        <Route path="/admin-panel" element={<AdminPanel />} />
        <Route path="/TOS" element={<TOS />} />
        <Route path="/homework" element={<MoreGames />} />
        <Route path="/ai-work" element={<AIWork />} />
        <Route path="/changelog" element={<Changelog />} />
        <Route path="/bat-status" element={<BatStatus />} />
        <Route path="/api-status/docs" element={<ApiDocs />} />
        <Route path="/chatting" element={<Chatting />} />
        <Route path="/useractivity" element={<UserActivity />} />
        <Route path="/moderate-staff" element={<StaffPanel />} />
        <Route path="/movies" element={<Movies />} />
        <Route path="/login-status" element={<LoginStatus />} />
        <Route path="/advertisement" element={<Advertisement />} />
        <Route path="/my-scripts" element={<MyScripts />} />
        <Route path="/apps" element={<Apps />} />
        <Route path="/music-page" element={<MusicPage />} />
        <Route path="/image-to-4k" element={<ImageUpscale />} />
        <Route path="/file-dropper" element={<FileDropper />} />
        <Route path="/file-dropper/:user/dashboard" element={<FileDropper />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
      </RouteFade>
    </Router>
  );
}
