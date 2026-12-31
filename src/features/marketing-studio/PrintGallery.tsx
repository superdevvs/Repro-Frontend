import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useIsMobile } from '@/hooks/use-mobile';
import { DeskHeader } from './DeskHeader';
import { useSavedFilter } from './useSavedFilter';
import { PrintDesk } from './PrintDesk';
import type { Listing } from './social/studioApi';
import type { ProjectInfo } from './studioProject';
import {
  ArrowRight,
  Bookmark,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Eye,
  LayoutGrid,
  List,
  Pause,
  Play,
  Search,
} from 'lucide-react';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { createArt, formats, dimensions, keys, type Brand, type Format, type Project } from './printModel';
import { useStudioMedia } from './media';
import { PrintPreview } from './PrintPreview';
import Artboard from './publications/Artboard';
import { collections, editionFromCollection, samplePhoto, type Collection } from './publications/collections';
import { countLeaves, photo } from './publications/publication';
import { spreadFor } from './publications/layout';
import { publicationFonts } from './publications/typography';
import './publications/publication.css';
import './PrintGallery.css';
import './PrintDesk.css';

export type Choice = {
  group: string;
  title: string;
  sub: string;
  key?: Format;
  collection?: Collection;
  pages: number;
};
const labels = ['Flyers', 'Postcards', 'Slides', 'Motion decks', 'Property books'];
const phoneFormats: Record<string, string> = {
  Flyers: 'Flyers US Letter', Postcards: 'Postcards 6 × 4 in', Slides: 'Slides Presentation',
  'Property books': 'Books Property book',
};
function templateId(choice: Choice) {
  return choice.group + ':' + (choice.key || choice.collection?.id);
}
function readBookmarks(key: string): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed.filter((entry) => typeof entry === 'string') : [];
  } catch {
    return [];
  }
}
const styles: Record<string, string[]> = {
  Minimal: ['modern', 'monochrome', 'terrace', 'corner', 'note', 'update', 'postcard', 'Framed', 'Classic'],
  Luxury: [
    'folio',
    'frame',
    'heritage',
    'ribbon',
    'estate',
    'invitation',
    'signature',
    'Offset',
    'Monograph',
  ],
  Editorial: [
    'brochure',
    'editorial',
    'square',
    'margin',
    'opening',
    'border',
    'reveal',
    'Gallery',
    'Reverse',
  ],
  'Open house': ['sunrise', 'heritage', 'margin', 'opening', 'weekend', 'reveal', 'first'],
  Twilight: ['evening', 'margin', 'dusk', 'invitation', 'day'],
};
function matchesStyle(choice: Choice, style: string) {
  const tags = styles[style];
  return (
    !tags ||
    tags.includes(choice.key ?? choice.collection?.id ?? '') ||
    tags.includes(choice.collection?.style ?? '')
  );
}
const printChoices: Choice[] = keys.map((key) => {
  const item = formats[key],
    group =
      item.kind === 'Flyer' || item.kind === 'Brochure'
        ? 'Flyers'
        : item.kind === 'Postcard'
          ? 'Postcards'
          : 'More print';
  return {
    key,
    title: item.title,
    group,
    sub: [item.kind, dimensions(key), item.sides === 2 ? '2 sides' : ''].filter(Boolean).join(' · '),
    pages: item.sides,
  };
});
function catalog(): Choice[] {
  return [
    ...printChoices,
    ...labels.slice(2).flatMap((group) =>
      collections.map((collection) => {
        const book = group === 'Property books',
          motion = group === 'Motion decks';
        const doc = editionFromCollection(book ? 'book' : 'presentation', motion, '', collection.id);
        const seconds = doc.sections.reduce((n, s) => n + s.seconds, 0);
        const sub = book
          ? countLeaves(doc) + ' pages · ' + doc.trim
          : doc.sections.length + (motion ? ' scenes · ' + seconds + 's' : ' slides · 16∶9');
        const title = motion ? collection.title + ' in motion' : collection.title;
        return { group, title, sub, collection, pages: doc.sections.length };
      }),
    ),
  ];
}
function sampleBrand(brand: Brand) {
  return {
    ...brand,
    agent: brand.agent || 'Alex Morgan',
    firm: brand.firm || 'Westfield Realty',
    website: brand.website || 'example.com',
    phone: brand.phone || '202 555 0148',
  };
}
function Preview({
  choice,
  scope,
  brand,
  page = 0,
  large = false,
  animated = false,
  typeReady,
}: {
  choice: Choice;
  scope: string;
  brand: Brand;
  page?: number;
  large?: boolean;
  animated?: boolean;
  typeReady: boolean;
}) {
  const sample = useMemo(() => {
    if (!choice.collection || !typeReady) return;
    const doc = editionFromCollection(
      choice.group === 'Property books' ? 'book' : 'presentation',
      choice.group === 'Motion decks',
      [brand.agent || 'Alex Morgan', brand.firm || 'Westfield Realty'].join('  ·  '),
      choice.collection.id,
    );
    doc.listing = {
      id: 'preview',
      address: '11700 Old Georgetown Rd',
      city: 'Bethesda',
      state: 'MD',
      zip: '',
    };
    const section = doc.sections[page];
    const lead = samplePhoto(choice.collection, page, doc.edition === 'book');
    const extra =
      section.layout === 'gallery'
        ? ['workflow-video-cleanup', 'workflow-photo-enhancement', 'queue-twilight']
            .filter((v) => v !== lead)
            .slice(0, 2)
        : page === 0 && doc.edition !== 'book' && choice.collection.id === 'day'
          ? ['hero-after']
          : page === 0 && choice.collection.id === 'return'
            ? ['workflow-video-cleanup', 'hero-before']
            : [];
    // Preserve the true source aspect ratio. Sample photos and details stay inside this preview.
    const urls = [lead, ...extra].map((id) => '/studio-assets/' + id + '.webp');
    section.photos = urls.map(photo);
    const sources = Object.fromEntries(
      urls.map((url) => [
        url,
        url.includes('/listing-studio/')
          ? { url, width: 1440, height: 960 }
          : { url, width: 1280, height: 720 },
      ]),
    );
    return { section, spread: spreadFor(doc, page), sources };
  }, [choice, brand.agent, brand.firm, page, typeReady]);
  const edition = choice.collection
    ? choice.group === 'Property books'
      ? 'sheet'
      : 'slide'
    : choice.group === 'Postcards'
      ? 'postcard'
      : choice.group === 'Flyers'
        ? 'sheet'
        : undefined;
  return (
    <div className="pg-art" data-edition={edition}>
      {choice.key ? (
        <PrintPreview
          small={!large}
          art={createArt(choice.key, sampleBrand(brand))}
          back={page === 1}
          scope={scope}
        />
      ) : (
        sample && <Artboard key={page} {...sample} animate={animated} />
      )}
    </div>
  );
}
function Card({
  children,
  title,
  sub,
  click,
  peek,
  bookmark,
}: {
  bookmark: ReactNode;
  children: ReactNode;
  title: string;
  sub: string;
  click: () => void;
  peek?: () => void;
}) {
  return (
    <article className="pg-item">
      <button onClick={click} className="pg-tile" aria-label={peek ? undefined : 'Preview ' + title}>
        {children}
        <span>
          <strong>{title}</strong>
          <small>{sub}</small>
        </span>
        {!peek && <ArrowRight size={16} />}
      </button>
      {bookmark}
      {peek && (
        <button className="pg-peek" onClick={peek} aria-label={'Preview ' + title} title="Preview">
          <Eye size={17} />
        </button>
      )}
    </article>
  );
}

type Props = {
  scope: string;
  agent?: string;
  cloud?: ProjectInfo[];
  listing?: Listing;
  brand: Brand;
  projects: Project[];
  tab: string;
  navigate: (to: string) => void;
} & (
  | { readOnly: true; start?: never; edit?: never }
  | { readOnly?: false; start: (key: Format) => void; edit: (id: string) => void }
);
export function PrintGallery({ scope, brand, projects, tab, navigate, start, edit, agent, cloud, listing, readOnly }: Props) {
  const phone = useIsMobile();
  const [typeReady, setTypeReady] = useState(!document.fonts);
  useEffect(() => {
    if (!document.fonts) return;
    let active = true;
    void Promise.allSettled(publicationFonts.map((font) => document.fonts.load(font))).then(() => {
      if (active) setTypeReady(true);
    });
    return () => {
      active = false;
    };
  }, []);
  const [searchOpen, setSearchOpen] = useState(tab === 'Templates');
  const [style, setStyle] = useState('Featured');
  const { selection } = useStudioMedia();
  const storageKey = 'marketing:print:bookmarks:' + scope;
  const [saved, setSaved] = useState(() => readOnly ? [] : readBookmarks(storageKey));
  const [temporary, setTemporary] = useState(false);
  const { params, savedOnly, setSavedOnly } = useSavedFilter(readOnly);
  const bookmark = (choice: Choice) => {
    if (readOnly) return null;
    const id = templateId(choice);
    const marked = saved.includes(id);
    return (
      <button className="pd-save" aria-label={'Save ' + choice.title} aria-pressed={marked}
        onClick={() => {
          const next = marked ? saved.filter((v) => v !== id) : [...saved, id];
          setSaved(next);
          try {
            localStorage.setItem(storageKey, JSON.stringify(next));
            setTemporary(false);
          } catch { setTemporary(true); }
        }}>
        <Bookmark size={15} fill={marked ? 'currentColor' : 'none'} />
      </button>
    );
  };
  const go = useNavigate();
  const [preview, setPreview] = useState<Choice>(),
    [page, show] = useState(0),
    [playing, play] = useState(false);
  const [query, search] = useState(''),
    [filter, setFilter] = useState('All'),
    [order, sort] = useState('Featured'),
    [compact, setCompact] = useState(false);
  const all = useMemo(() => catalog(), []);
  useEffect(() => {
    if (!savedOnly) return;
    search('');
    setFilter('All');
    setStyle('Featured');
    setSearchOpen(false);
  }, [savedOnly]);
  const home = tab === 'Overview';
  const mixed = tab === 'Templates' || home;
  const active = mixed ? filter : tab;
  const categories = [
    'Featured',
    ...Object.keys(styles).filter((t) => all.some((c) => c.group === active && matchesStyle(c, t))),
  ];
  const list = all.filter(
    (o) =>
      (active === 'All' || o.group === active) &&
      (!savedOnly || saved.includes(templateId(o))) &&
      matchesStyle(o, style) &&
      [o.title, o.group, o.sub, o.collection?.line, o.collection?.style]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  if (order === 'Name') list.sort((a, b) => a.title.localeCompare(b.title));
  if (order === 'Pages') list.sort((a, b) => b.pages - a.pages);
  const peek = (o: Choice) => {
    show(0);
    play(false);
    setPreview(o);
  };
  const choose = (o: Choice) => {
    if (readOnly) return peek(o);
    if (o.key) {
      setPreview(undefined);
      start(o.key);
      return;
    }
    const url = new URLSearchParams();
    if (o.collection) url.set('design', o.collection.id);
    if (o.group === 'Motion decks') url.set('motion', '1');
    const listing = selection[0]?.listingId || params.get('listing');
    if (listing) url.set('listing', listing);
    go('/marketing-studio/' + (o.group === 'Property books' ? 'book' : 'presentation') + '?' + url);
  };
  const render = (o: Choice) => (
    <Card
      key={templateId(o)}
      bookmark={bookmark(o)}
      title={o.title}
      sub={
        phone && o.key && tab !== 'Templates'
          ? (dimensions(o.key) === '8.5 × 11 in' ? 'US Letter' : dimensions(o.key)) +
            (o.pages > 1 ? ' · 2 sides' : ' · 1 page')
          : o.sub
      }
      click={() => choose(o)}
      peek={readOnly ? undefined : () => peek(o)}
    >
      <Preview choice={o} {...{ scope, brand, typeReady }} />
    </Card>
  );
  useEffect(() => {
    if (!playing || !preview?.collection) return;
    const timer = setTimeout(
      () => {
        if (page === preview.pages - 1) play(false);
        else show(page + 1);
      },
      1000 * (preview.collection.tempo + (page === 0 || page === preview.pages - 1 ? 2 : page % 2)),
    );
    return () => clearTimeout(timer);
  }, [playing, page, preview]);
  const mode = (
    <div className="pg-mode" role="group" aria-label="View">
      <button aria-label="Grid view" aria-pressed={!compact} onClick={() => setCompact(false)}>
        <LayoutGrid size={16} />
      </button>
      <button aria-label="List view" aria-pressed={compact} onClick={() => setCompact(true)}>
        <List size={17} />
      </button>
    </div>
  );
  const overview = home && !savedOnly && !searchOpen;
  const groups = phone ? ['Flyers', 'Postcards', 'Slides', 'Property books'] : labels;
  const reset = (showSaved = false) => {
    search('');
    setFilter('All');
    setStyle('Featured');
    setSavedOnly(showSaved);
    setSearchOpen(false);
  };
  const toggleSearch = () => {
    if (home && !savedOnly && !searchOpen) navigate('Templates');
    else if (searchOpen) reset();
    else setSearchOpen(true);
  };
  return (
    <>
      <DeskHeader title="Print Studio" onSearch={toggleSearch} onProjects={() => navigate('Projects')}
        createLabel="New design" onCreate={() => navigate('Templates')} />
      <nav className="pd-tabs" aria-label="Print formats">
        <div>
          <button aria-pressed={overview} onClick={() => home ? reset() : navigate('Overview')}>
            {phone ? 'All' : 'For you'}
          </button>
          {groups.map((group) => (
            <button key={group} aria-label={phone ? phoneFormats[group] : undefined}
              aria-pressed={tab === group && !savedOnly} onClick={() => tab === group ? reset() : navigate(group)}>
              {group === 'Property books' ? <><span className="sr-only">Property books</span><span aria-hidden>Books</span></> : group}
            </button>
          ))}
        </div>
        {phone && <button aria-pressed={tab === 'Motion decks' && !savedOnly}
          onClick={() => navigate('Motion decks')}>Motion decks</button>}
        {!readOnly && <button className="pd-saved" aria-pressed={savedOnly} onClick={() => reset(!savedOnly)}>
          <Bookmark size={16} fill={savedOnly ? 'currentColor' : 'none'} /> Saved
        </button>}
        <button aria-label="Filter designs" aria-pressed={searchOpen} onClick={() => {
          if (searchOpen) reset();
          else setSearchOpen(true);
        }}><SlidersHorizontal size={17} /></button>
      </nav>
      {temporary && <p role="status">Bookmarks are available for this visit only.</p>}
      {overview ? (
        <PrintDesk {...{ scope, agent, brand, cloud, projects, listing, all, navigate, choose, peek, edit, bookmark }} />
      ) : (
        <div className={'ps-root pd-catalog' + (phone ? ' ps-library-phone' : '')}>
          <div className="pg">
          {(tab === 'Templates' || savedOnly) && <h2>{savedOnly ? 'Saved designs' : 'All templates'}</h2>}
          {(!phone || searchOpen) && (
            <div className="pg-tools">
              <label className="ps-search">
                <Search size={17} />
                <input
                  type="search"
                  autoFocus={phone}
                  aria-label="Search designs"
                  placeholder="Search designs"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              {mixed && !phone && (
                <select aria-label="Format" value={filter} onChange={(e) => setFilter(e.target.value)}>
                  {['All', ...labels, 'More print'].map((t) => (
                    <option key={t} value={t}>
                      {t === 'All' ? 'All formats' : t}
                    </option>
                  ))}
                </select>
              )}
              <small role="status">
                {list.length} {list.length === 1 ? 'design' : 'designs'}
              </small>
              <select aria-label="Sort designs" onChange={(e) => sort(e.target.value)} value={order}>
                <option>Featured</option>
                <option value="Name">Name A–Z</option>
                <option value="Pages">Most pages</option>
              </select>
              {mode}
            </div>
          )}
          {(phone || (searchOpen && !mixed)) && (
            <div role="group" aria-label="Design filters" className="pg-categories">
              {(mixed ? ['All', ...labels, 'More print'] : categories).map((t) => (
                <button
                  key={t}
                  aria-pressed={t === (mixed ? filter : style)}
                  onClick={() => (mixed ? setFilter(t) : setStyle(t))}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
          <div className={'pg-grid' + (compact ? ' pg-compact' : '')}>{list.map(render)}</div>
          {!list.length && (
            <div className="ps-empty">
              <h2>{savedOnly ? 'No saved designs here' : 'No matching designs'}</h2>
              <button onClick={() => reset()}>Clear filters</button>
            </div>
          )}
          </div>
        </div>
      )}
      <Dialog
        open={!!preview}
        onOpenChange={(v) => {
          if (!v) {
            play(false);
            setPreview(undefined);
          }
        }}
      >
        {preview && (
          <DialogContent
            className="pg-modal"
            onKeyDown={(e) => {
              if (['ArrowRight', 'ArrowLeft'].includes(e.key)) {
                e.preventDefault();
                play(false);
                show(Math.max(0, Math.min(preview.pages - 1, page + (e.key === 'ArrowRight' ? 1 : -1))));
              }
            }}
          >
            <DialogTitle>{preview.title}</DialogTitle>
            <DialogDescription>{preview.sub} · Sample photos</DialogDescription>
            <Preview {...{ scope, brand, page, typeReady }} choice={preview} large animated={playing} />
            <div className="pg-controls">
              {preview.pages > 1 && (
                <>
                  <button
                    aria-label="Previous page"
                    disabled={!page}
                    onClick={() => {
                      play(false);
                      show(page - 1);
                    }}
                  >
                    <ChevronLeft size={17} />
                  </button>
                  <span aria-live="polite">
                    {preview.key ? (page ? 'Back' : 'Front') : page + 1 + ' / ' + preview.pages}
                  </span>
                  <button
                    aria-label="Next page"
                    disabled={page === preview.pages - 1}
                    onClick={() => {
                      play(false);
                      show(page + 1);
                    }}
                  >
                    <ChevronRight size={17} />
                  </button>
                  {preview.group === 'Motion decks' && (
                    <button
                      aria-label={playing ? 'Pause' : 'Play'}
                      onClick={() => {
                        if (page === preview.pages - 1) show(0);
                        play(!playing);
                      }}
                    >
                      {playing ? <Pause size={16} /> : <Play size={16} />}
                    </button>
                  )}
                </>
              )}
              {readOnly ? <DialogClose>Done</DialogClose> : <button onClick={() => choose(preview)}>
                Use design
                <ArrowRight size={16} />
              </button>}
            </div>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
