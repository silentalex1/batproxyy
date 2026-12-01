import { useNavigate } from 'react-router-dom';
import BatMascot from './BatMascot';
import Starfield from './launcher/Starfield';
import TosCard, { agreeTos } from './TosCard';

export default function TOS() {
  const navigate = useNavigate();
  return (
    <div className="relative min-h-screen w-full overflow-x-hidden font-sans text-white flex flex-col items-center px-4 py-10 sm:py-14">
      <Starfield density={0.7} />
      <div className="relative z-10 w-full max-w-md flex flex-col items-center bp-launch-in">
        <button onClick={() => navigate('/')} title="Back to login" className="w-16 h-16 rounded-[20px] bg-gradient-to-br from-purple-600 via-purple-500 to-indigo-600 flex items-center justify-center shadow-2xl shadow-purple-600/40 mb-4 hover:scale-105 transition-transform">
          <BatMascot size={58} />
        </button>
        <h1 className="text-3xl font-extrabold tracking-tight" style={{ color: 'var(--bp-accent)' }}>Terms of Service</h1>
        <p className="text-white/40 text-[13px] mt-1 mb-6">The short version. Read it once.</p>
        <div className="w-full rounded-3xl bp-glass-strong p-5 sm:p-6">
          <TosCard onAccept={() => { agreeTos(); navigate('/'); }} />
        </div>
      </div>
    </div>
  );
}
