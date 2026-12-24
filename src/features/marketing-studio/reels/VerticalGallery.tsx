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
import { series, verticalCards, classicHeroes, type VerticalCard } from './verticals';
import { recipes } from './recipes';
import { duration, samplePath } from './reelModel';
import './vertical.css';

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
  return (
    <section className="vg-wrap" aria-label="Vertical videos">
      <div className="vg-heading">
        <h1>Vertical video ideas</h1>
        <label>
          <Search size={16} />
          <input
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
      <div className="vg-filters">
        <div>
          {['', 'House', 'Hosts', 'Wild', 'Drone', 'Camera', 'Stories', 'Cinema'].map((k) => (
            <button key={k} aria-pressed={group === k} onClick={() => setGroup(k)}>
              {series[k] || 'All ideas'}{' '}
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
      {(merged ? [''] : Object.keys(series)).map((k) => {
        const cards = k ? items.filter((c) => c.group === k) : items;
        if (!cards.length) return null;
        return (
          <section key={k} className="vg-series">
            <header>
              <h2>{series[k] || series[group] || (savedOnly ? 'Saved ideas' : 'Search results')}</h2>
              {k ? (
                <>
                  <button onClick={() => setGroup(k)}>View all {cards.length}</button>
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
        {active && (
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
