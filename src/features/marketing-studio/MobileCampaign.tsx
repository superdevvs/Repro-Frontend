import { useRef, useState } from 'react';
import { Check, Circle, ArrowUpRight, Images, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/components/auth/AuthProvider';
import { StudioShootPill } from './StudioSwitcher';
import { useStudioMedia } from './media';
import { createArt, withPrintPhotos } from './printModel';
import { loadLibrary, saveLibrary } from './printStore';
import { useStudioSession } from './social/useStudioSession';
import { designFromIdea, ideas } from './social/templateArt';
import { studio, designListing, packDesign, type Listing } from './social/studioApi';
import s from './MobileHome.module.css';

const styles = [
  ['Just listed', 'hero-after', 'modern'],
  ['Open house', 'workflow-photo-enhancement', 'heritage'],
  ['Just sold', 'selected-shoot', 'frame'],
] as const;
const items = [
  ['post', 'Post', '1080 × 1080', 'hero-after'],
  ['story', 'Story', '9:16', 'workflow-twilight'],
  ['carousel', 'Carousel', 'Portrait', 'workflow-photo-enhancement'],
  ['flyer', 'Flyer', 'US Letter · on this device', 'selected-shoot'],
] as const;

export function MobileCampaign({
  scope,
  listing,
  projectsPath,
}: {
  scope: string;
  listing?: Listing;
  projectsPath: string;
}) {
  const { selection, openMedia, restoring } = useStudioMedia();
  const { user } = useAuth();
  const { check, expired } = useStudioSession(scope);
  const cache = useQueryClient();
  const lock = useRef(false);
  const [style, choose] = useState(0);
  const [included, setIncluded] = useState<string[]>(items.map((item) => item[0]));
  const [links, setLinks] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [theme, , format] = styles[style];
  const remaining = items.filter(([key]) => included.includes(key) && !links[key]);
  const started = Object.keys(links).length > 0;
  async function build() {
    if (lock.current || restoring || !remaining.length) return;
    if (!selection.length) {
      openMedia();
      return;
    }
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const listingId = designListing(selection);
      const property = listing?.id === listingId ? listing : undefined;
      const address = property?.address || selection.find((x) => x.address)?.address || '';
      const photos = selection.map(({ id, name }) => ({ id, name, kind: 'image' as const, url: '' }));
      for (const [key, label] of remaining) {
        check();
        const title = [address || theme, label].join(' · ').slice(0, 160);
        let path;
        if (key === 'flyer') {
          const data = await loadLibrary(scope);
          const art = withPrintPhotos(
            createArt(format, { ...data.brand, agent: data.brand.agent || user?.name || '' }),
            property,
            selection,
          );
          const draft = {
            id: crypto.randomUUID(),
            name: title,
            modified: Date.now(),
            archived: false,
            history: [],
            art: { ...art, title: theme },
          };
          check();
          await saveLibrary(scope, { ...data, projects: [draft, ...data.projects] }, data);
          path = '/marketing-studio/print?edit=' + draft.id;
          void cache.invalidateQueries({ queryKey: ['marketing', scope, 'prints'] });
        } else {
          const idea = ideas.filter((item) => item.format === key)[style];
          const pages = idea.pages.map((page, index) => ({
            ...page,
            kicker: theme,
            headline: address || theme,
            detail:
              [property?.city, property?.state].filter(Boolean).join(', ') || (index ? 'Property tour' : ''),
          }));
          const design = designFromIdea({ ...idea, pages }, photos);
          const saved = await studio.create(packDesign(title, design, listingId));
          path = '/marketing-studio/social/designs/' + saved.id;
          void cache.invalidateQueries({ queryKey: ['social', scope, 'drafts'] });
        }
        check();
        setLinks((previous) => ({ ...previous, [key]: path }));
      }
    } catch (e) {
      setError(
        e instanceof Error && /one shoot/.test(e.message)
          ? e.message
          : 'Could not finish creating drafts. Check your projects before retrying.',
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (expired) return <p role="alert">Your sign-in changed. Reopen Marketing Studio to continue.</p>;
  return (
    <>
      {!started && !busy && <StudioShootPill />}
      <h2 className={s.subtitle}>Campaign style</h2>
      <div className={s.rail}>
        {styles.map(([name, image], i) => (
          <button
            className={s.option}
            key={name}
            disabled={busy || started}
            aria-pressed={style === i}
            onClick={() => choose(i)}
          >
            <img alt="" src={'/studio-assets/' + image + '.webp'} />
            <span>{name}</span>
            {i === style && <Check className={s.check} />}
          </button>
        ))}
      </div>
      <h2 className={s.subtitle}>{started && !remaining.length ? 'Review your designs' : 'Include in campaign'}</h2>
      <div className={s.list}>
        {items.map(([key, label, detail, asset]) => {
          if (started && !included.includes(key)) return null;
          const body = (
            <>
              <img src={'/studio-assets/' + asset + '.webp'} alt="" />
              <div>
                <strong>{label}</strong>
                <small>{detail}</small>
              </div>
            </>
          );
          return links[key] ? (
            <Link key={key} to={links[key]}>
              {body}
              <ArrowUpRight size={18} />
            </Link>
          ) : (
            <button
              key={key}
              disabled={busy || started}
              aria-pressed={included.includes(key)}
              onClick={() =>
                setIncluded((prev) => (prev.includes(key) ? prev.filter((id) => id !== key) : [...prev, key]))
              }
            >
              {body}
              {included.includes(key) ? (
                <Check className={s.check} />
              ) : (
                <Circle className="text-muted-foreground" />
              )}
            </button>
          );
        })}
      </div>
      {error && (
        <p role="alert" className={s.muted}>
          {error}
        </p>
      )}
      {remaining.length || !included.length ? (
        <button
          className={s.primary}
          disabled={busy || restoring || !included.length}
          onClick={() => void build()}
        >
          {!included.length ? (
            'Select at least one design'
          ) : selection.length ? (
            <>
              <Sparkles size={18} />
              {busy
                ? 'Creating drafts…'
                : 'Create ' + remaining.length + (remaining.length === 1 ? ' design' : ' designs')}
            </>
          ) : (
            <>
              <Images size={18} />
              Choose photos
            </>
          )}
        </button>
      ) : (
        <Link className={s.primary} to={projectsPath}>
          View projects
        </Link>
      )}
    </>
  );
}
