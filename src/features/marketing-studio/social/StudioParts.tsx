import { useEffect, useState } from 'react';
import { studio, names } from './studioApi';
import Plus1 from './icons/Plus1.svg';
import ChevronRight from './icons/ChevronRight.svg';
import SquarePen from './icons/SquarePen.svg';
import CalendarDays from './icons/CalendarDays.svg';
import Zap from './icons/Zap.svg';
import Link2 from './icons/Link2.svg';
import Images from './icons/Images.svg';
import ChevronLeft from './icons/ChevronLeft.svg';
import ChevronRight1 from './icons/ChevronRight1.svg';
import Check from './icons/Check.svg';
import Sparkles from './icons/Sparkles.svg';
import Clapperboard from './icons/Clapperboard.svg';
import ArrowLeft from './icons/ArrowLeft.svg';
import Download from './icons/Download.svg';
import Ig from './icons/Ig.svg';
import Fb from './icons/Fb.svg';
import Li from './icons/Li.svg';
import Youtube from './icons/Youtube.svg';
import ChevronsUpDown from './icons/ChevronsUpDown.svg';
import Camera from './icons/Camera.svg';
import CalendarClock from './icons/CalendarClock.svg';
import CircleCheck from './icons/CircleCheck.svg';
import FileText from './icons/FileText.svg';
const icons = {
  Plus1,
  ChevronRight,
  SquarePen,
  CalendarDays,
  Zap,
  Link2,
  Images,
  ChevronLeft,
  ChevronRight1,
  Check,
  Sparkles,
  Clapperboard,
  ArrowLeft,
  Download,
  Ig,
  Fb,
  Li,
  Youtube,
  ChevronsUpDown,
  Camera,
  CalendarClock,
  CircleCheck,
  FileText,
};
export function Icon({ name }: { name: keyof typeof icons }) {
  return <img src={icons[name]} aria-hidden="true" alt="" className="ss-icon" />;
}
const marks: Record<string, string> = { instagram: Ig, facebook: Fb, linkedin: Li, youtube: Youtube };
const color: Record<string, string> = {
  instagram: '#db216f',
  facebook: '#1877f2',
  linkedin: '#0867c2',
  youtube: '#df2727',
  tiktok: '#101417',
  threads: '#262626',
  x: '#161719',
  pinterest: '#b41135',
  google_business: '#1465e6',
  bluesky: '#168fff',
  snapchat: '#f5df07',
  whatsapp: '#056a57',
  nextdoor: '#107949',
  reddit: '#ed490e',
  mastodon: '#605be7',
  telegram: '#2186ab',
};
export function Badge({ code }: { code: string }) {
  return (
    <span
      className="ss-brand"
      style={{ background: color[code], color: code === 'snapchat' ? 'black' : 'white' }}
      aria-hidden="true"
    >
      {marks[code] ? (
        <img src={marks[code]} alt="" />
      ) : code === 'google_business' ? (
        'GB'
      ) : (
        names[code]?.slice(0, 2).toUpperCase()
      )}
    </span>
  );
}
export function MediaThumb({
  id,
  alt = '',
  video = false,
}: {
  id?: string;
  alt?: string;
  video?: boolean;
}) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    setSrc('');
    if (!id) return;
    const controller = new AbortController();
    let url: string | undefined;
    studio
      .asset(id, controller.signal)
      .then((file) => {
        if (!controller.signal.aborted) {
          url = URL.createObjectURL(file);
          setSrc(url);
        }
      })
      .catch(() => {});
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);
  return src ? (
    video ? (
      <video src={src} muted playsInline preload="metadata" aria-label={alt} />
    ) : (
      <img src={src} alt={alt} />
    )
  ) : null;
}
