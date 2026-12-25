import { useMemo, useState } from 'react';
import {
  Bookmark,
  Search,
  ChevronRight,
  ChevronLeft,
  Clapperboard,
  WandSparkles,
  ArrowRight,
  Film,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/components/auth/AuthProvider';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useMediaQuery } from '@/hooks/use-media-query';
import { root } from '../social/studioApi';
import { MobileVideoPreview } from './MobileVideoPreview';
import { series, verticalCards, classicHeroes, type VerticalCard } from './verticals';
import { recipes } from './recipes';
import { duration, samplePath } from './reelModel';
import './vertical.css';
import './vertical-mobile.css';

const mobileSeries = {
  Hosts: 'Characters',
  Wild: 'Wild guests',
  House: 'Full tours',
  Drone: 'Drone',
  Camera: 'Camera tricks',
  ...Object.fromEntries(
    Object.entries(series).filter(([k]) => !['Hosts', 'Wild', 'House', 'Drone', 'Camera'].includes(k)),
  ),
};
const featured = verticalCards.find((v) => v.key === '1001')!;

const videoGallery: VerticalCard[] = [
  ...verticalCards,
  ...recipes.map((recipe, i) => ({
    recipe,
    key: String(recipe.id),
    group: 'Classics',
    tag: recipe.category,
    cover: samplePath(classicHeroes[i]),
  })),
];
function readSaved(key: string): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(ids) ? ids.filter((i) => typeof i === 'string') : [];
  } catch {
    return [];
  }
}
export function VerticalGallery() {
  const mobile = useMediaQuery('(max-width: 767px)');
  const [searchOpen, setSearchOpen] = useState(false);
  const { user } = useAuth();
  const [params] = useSearchParams();
  const store = 'studio-video-bookmarks:' + user.id;
  const [saved, setSaved] = useState(() => readSaved(store));
  const [query, search] = useState(''),
    [group, setGroup] = useState(''),
    [savedOnly, only] = useState(false),
    [active, select] = useState<VerticalCard>();
  const items = useMemo(
    () =>
      videoGallery.filter(
        (c) =>
          (!group || group === c.group) &&
          (!savedOnly || saved.includes(c.key)) &&
          [c.recipe.name, c.recipe.brief, c.tag, series[c.group], c.host]
            .join(' ')
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
      ),
    [query, group, saved, savedOnly],
  );
  function bookmark(key: string) {
    const next = saved.includes(key) ? saved.filter((k) => k !== key) : [...saved, key];
    setSaved(next);
    try {
      localStorage.setItem(store, JSON.stringify(next));
    } catch {
      /* Keep bookmarks in this session. */
    }
  }
  function route(query: string) {
    const qp = new URLSearchParams(query);
    if (params.get('listing')) qp.set('listing', params.get('listing')!);
    return '/marketing-studio/reel?' + qp;
  }
  const merged = Boolean(query || group || savedOnly);
  const back = new URLSearchParams(params);
  back.delete('format');
  function browse(key: string) {
    setGroup(key);
    if (!mobile) return;
    document.querySelector('.vg-wrap')?.scrollIntoView?.({ block: 'start' });
    document
      .querySelector<HTMLElement>('.vg-filters [data-series="' + key + '"]')
      ?.scrollIntoView?.({ inline: 'center', block: 'nearest' });
  }
  return (
    <section className="vg-wrap" aria-label="Vertical videos">
      {mobile && (
        <header className="vg-phone-header">
          <Link aria-label="Back to Social Studio" to={{ pathname: root, search: back.toString() }}>
            <ChevronLeft />
          </Link>
          <h1>Vertical videos</h1>
          <button
            aria-label="Search and video tools"
            aria-expanded={searchOpen}
            onClick={() => {
              if (searchOpen) {
                search('');
                only(false);
              }
              setSearchOpen(!searchOpen);
            }}
          >
            <Search size={21} />
          </button>
        </header>
      )}
      {(!mobile || searchOpen) && (
        <div className="vg-heading">
          <h1>Vertical video ideas</h1>
          <label>
            <Search size={16} />
            <input
              autoFocus={mobile}
              type="search"
              aria-label="Search video ideas"
              value={query}
              placeholder="Search ideas or characters"
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <button aria-pressed={savedOnly} onClick={() => only(!savedOnly)}>
            <Bookmark size={16} />
            Saved{saved.length ? ' · ' + saved.length : ''}
          </button>
          <Link to={route('library=personal')}>
            <Film size={16} />
            My templates
          </Link>
          <Link className="vg-primary" to={route('robbie=1')}>
            <WandSparkles size={16} />
            Start with Robbie
          </Link>
        </div>
      )}
      <div className="vg-filters">
        <div>
          {(mobile
            ? ['', ...Object.keys(mobileSeries)]
            : ['', 'House', 'Hosts', 'Wild', 'Drone', 'Camera', 'Stories', 'Cinema']
          ).map((k) => (
            <button key={k} data-series={k} aria-pressed={group === k} onClick={() => browse(k)}>
              {mobile ? mobileSeries[k] || 'For you' : series[k] || 'All ideas'}{' '}
              <span>{k ? videoGallery.filter((v) => v.group === k).length : videoGallery.length}</span>
            </button>
          ))}
        </div>
        <select aria-label="All video categories" value={group} onChange={(e) => setGroup(e.target.value)}>
          <option value="">All categories</option>
          {Object.entries(series).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      {mobile && !merged && (
        <button className="vg-feature" onClick={() => select(featured)}>
          <img src="/studio-assets/hero-after.webp" alt="" />
          <div>
            <small>Presenter tour</small>
            <strong>{featured.recipe.name}</strong>
            <span>Choose a host or use your own portrait.</span>
            <b>
              <Film size={15} /> Preview
            </b>
          </div>
          <img alt="" src={featured.cover} />
        </button>
      )}
      {!items.length && (
        <div className="vg-empty">
          <h2>{savedOnly ? 'No saved ideas here' : 'No matching ideas'}</h2>
          <button
            onClick={() => {
              search('');
              setGroup('');
              only(false);
            }}
          >
            Browse all videos
          </button>
        </div>
      )}
      {(merged ? [''] : Object.keys(mobile ? mobileSeries : series)).map((k) => {
        const cards = k ? items.filter((c) => c.group === k) : items;
        if (mobile && k === 'Hosts') {
          const king = cards.findIndex((c) => c.key === '1069');
          if (king > 2) cards.splice(2, 0, ...cards.splice(king, 1));
        }
        if (!cards.length) return null;
        return (
          <section key={k} className="vg-series">
            <header>
              <h2>{series[k] || series[group] || (savedOnly ? 'Saved ideas' : 'Search results')}</h2>
              {k ? (
                <>
                  <button onClick={() => browse(k)}>
                    {mobile ? 'See all' : 'View all ' + cards.length}
                  </button>
                  {[-1, 1].map((d) => (
                    <button
                      key={d}
                      aria-label={(d === 1 ? 'More ' : 'Previous ') + series[k]}
                      onClick={(e) => {
                        const strip = e.currentTarget.parentElement.nextElementSibling;
                        strip.scrollBy({ left: strip.clientWidth * d, behavior: 'smooth' });
                      }}
                    >
                      {d === 1 ? <ChevronRight /> : <ChevronLeft />}
                    </button>
                  ))}
                </>
              ) : (
                <span>{cards.length} ideas</span>
              )}
            </header>
            <div className={k ? 'vg-strip' : 'vg-grid'}>
              {cards.map((card) => (
                <article key={card.key}>
                  <button className="vg-open" onClick={() => select(card)}>
                    <span>
                      <img loading="lazy" decoding="async" src={card.cover} alt="" />
                      <em>{duration(card.recipe)}s</em>
                    </span>
                    <b>{card.recipe.name}</b>
                    <small>{card.tag}</small>
                  </button>
                  <button
                    className="vg-save"
                    aria-label={'Save ' + card.recipe.name}
                    aria-pressed={saved.includes(card.key)}
                    onClick={() => bookmark(card.key)}
                  >
                    <Bookmark size={16} fill={saved.includes(card.key) ? 'currentColor' : 'none'} />
                  </button>
                </article>
              ))}
            </div>
          </section>
        );
      })}
      <Dialog
        open={!!active}
        onOpenChange={(v) => {
          if (!v) select(undefined);
        }}
      >
        {active && mobile && (
          <MobileVideoPreview
            card={active}
            saved={saved.includes(active.key)}
            bookmark={() => bookmark(active.key)}
            close={() => select(undefined)}
            route={route('template=' + active.key)}
          />
        )}
        {active && !mobile && (
          <DialogContent aria-describedby={undefined} className="vg-modal">
            <img alt="" src={active.cover} />
            <div>
              <small>
                {series[active.group]} · {duration(active.recipe)}s · 9:16
              </small>
              <DialogTitle>{active.recipe.name}</DialogTitle>
              <p>{active.recipe.brief}</p>
              <h3>{active.recipe.shots.length} shots</h3>
              <ol>
                {active.recipe.shots.map((s, i) => (
                  <li key={i}>
                    <span>{i + 1}</span>
                    <div>
                      <strong>{s.line}</strong>
                      <small>
                        {s.room || 'Video clip'} · {s.sec}s
                      </small>
                    </div>
                  </li>
                ))}
              </ol>
              {active.host && (
                <p>Keep the {active.host.toLowerCase()}, style a presenter or use your own portrait.</p>
              )}
              <div className="vg-actions">
                <Link to={route('template=' + active.key)}>
                  <Clapperboard />
                  Open editor
                </Link>
                <Link className="vg-primary" to={route('template=' + active.key + '&start=generate')}>
                  {active.host ? 'Set up presenter' : 'Choose photos'} <ArrowRight />
                </Link>
              </div>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}
