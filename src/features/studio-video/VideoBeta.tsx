import { useEffect, useState, useSyncExternalStore } from 'react';
import { Clock3 } from 'lucide-react';
import { useAuth } from '@/components/auth/AuthProvider';
import { VideoInterest, type InterestSource } from './VideoInterest';
import './VideoBeta.css';

// Same instant as the API gate. Keep the deadline independent of the device time zone.
const VIDEO_LAUNCH = Date.parse('2027-01-01T00:00:00-05:00');
const beforeLaunch = () => Date.now() < VIDEO_LAUNCH;

function onLaunch(change: () => void) {
  let timer: ReturnType<typeof setTimeout>;
  function refresh() {
    clearTimeout(timer);
    change();
    const remaining = VIDEO_LAUNCH - Date.now();
    if (remaining > 0) timer = setTimeout(refresh, Math.min(remaining, 2_147_483_647));
  }
  refresh();
  document.addEventListener('visibilitychange', refresh);
  return () => {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', refresh);
  };
}

// eslint-disable-next-line react-refresh/only-export-components
export function useVideoBeta() {
  const { user, role, isImpersonating } = useAuth();
  const active = useSyncExternalStore(onLaunch, beforeLaunch, beforeLaunch);
  const effectiveRole = user?.role ?? role;
  const tester = !isImpersonating && (effectiveRole === 'superadmin' || effectiveRole === 'editing_manager');
  return { active, locked: active && !tester, tester };
}

export function VideoBetaPill() {
  const active = useSyncExternalStore(onLaunch, beforeLaunch, beforeLaunch);
  return active ? <span className="studio-video-beta">Beta</span> : null;
}

function Countdown() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.ceil((VIDEO_LAUNCH - now) / 1000));
  const time = [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
    .map(n => String(n).padStart(2, '0')).join(':');
  return (
    <div className="studio-video-countdown">
      <span><Clock3 size={15} aria-hidden /> Video generation opens Jan 1</span>
      <time role="timer" aria-live="off" dateTime="2027-01-01T00:00:00-05:00" title="January 1, 2027 at midnight Eastern time">
        {Math.floor(seconds / 86400)}d {time}
      </time>
    </div>
  );
}

export function VideoBetaNotice({ source = 'studio' }: { source?: InterestSource }) {
  const { locked } = useVideoBeta();
  const { user, isImpersonating } = useAuth();
  if (!locked) return null;
  return (
    <div className="sv-beta-notice">
      <Countdown />
      {user?.id && !isImpersonating && <VideoInterest key={user.id} source={source} />}
    </div>
  );
}
