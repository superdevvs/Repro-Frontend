import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useIsMobile } from '@/hooks/use-mobile';
import { StudioShootPill } from './StudioSwitcher';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Eye,
  FolderOpen,
  LayoutGrid,
  List,
  PanelsTopLeft,
  Pause,
  Play,
  Search,
  X,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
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

type Choice = {
  group: string;
  title: string;
  sub: string;
  key?: Format;
  collection?: Collection;
  pages: number;
};
const labels = ['Flyers', 'Postcards', 'Slides', 'Motion decks', 'Property books'];
const phoneFormats = [
  ['Flyers', 'US Letter'],
  ['Postcards', '6 × 4 in'],
  ['Slides', 'Presentation'],
  ['Books', 'Property book'],
] as const;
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
  aria,
}: {
  aria?: string;
  children: ReactNode;
  title: string;
  sub: string;
  click: () => void;
  peek?: () => void;
}) {
  return (
    <article className="pg-item">
      <button onClick={click} aria-label={aria} className="pg-tile">
        {children}
        <span>
          <strong>{title}</strong>
          <small>{sub}</small>
        </span>
        {!peek && <ArrowRight size={16} />}
      </button>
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
  brand: Brand;
  projects: Project[];
  tab: string;
  navigate: (to: string) => void;
  start: (key: Format) => void;
  edit: (id: string) => void;
};
export function PrintGallery({ scope, brand, projects, tab, navigate, start, edit }: Props) {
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
  const { openMedia, selection } = useStudioMedia();
  const [params] = useSearchParams(),
    go = useNavigate();
  const [preview, setPreview] = useState<Choice>(),
    [page, show] = useState(0),
    [playing, play] = useState(false);
  const [query, search] = useState(''),
    [filter, setFilter] = useState('All'),
    [order, sort] = useState('Featured'),
    [compact, setCompact] = useState(false);
  const all = useMemo(() => catalog(), []);
  const home = tab === 'Overview';
  const recent = projects
    .filter((p) => !p.archived)
    .sort((a, b) => b.modified - a.modified)
    .slice(0, 6);
  const featured = ['folio', 'opening', 'residence', 'dusk', 'rooms'].map(
    (id, i) => all.find((o) => o.group === labels[i] && (o.key === id || o.collection?.id === id))!,
  );
  const active = tab === 'Templates' ? filter : tab;
  const categories = [
    'Featured',
    ...Object.keys(styles).filter((t) => all.some((c) => c.group === active && matchesStyle(c, t))),
  ];
  const list = all.filter(
    (o) =>
      (active === 'All' || o.group === active) &&
      (!phone || matchesStyle(o, style)) &&
      [o.title, o.group, o.sub, o.collection?.line, o.collection?.style]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  if (order === 'Name') list.sort((a, b) => a.title.localeCompare(b.title));
  if (order === 'Pages') list.sort((a, b) => b.pages - a.pages);
  const choose = (o: Choice) => {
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
  const peek = (o: Choice) => {
    show(0);
    play(false);
    setPreview(o);
  };
  const render = (o: Choice) => (
    <Card
      key={o.group + o.title}
      title={o.title}
      sub={
        phone && o.key && tab !== 'Templates'
          ? (dimensions(o.key) === '8.5 × 11 in' ? 'US Letter' : dimensions(o.key)) +
            (o.pages > 1 ? ' · 2 sides' : ' · 1 page')
          : o.sub
      }
      click={() => choose(o)}
      peek={() => peek(o)}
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
  return (
    <div className="pg">
      {phone ? (
        <>
          <header className={'pg-phone-head' + (home ? ' pg-index' : '')}>
            {!home && (
              <button aria-label="Back to Print Studio" onClick={() => navigate('Overview')}>
                <ChevronLeft size={22} />
              </button>
            )}
            <h1>{home ? 'Print Studio' : tab === 'Templates' ? 'All templates' : tab}</h1>
            <button
              aria-label={home ? 'Search all templates' : searchOpen ? 'Close search' : 'Search templates'}
              onClick={() => {
                if (home) navigate('Templates');
                else {
                  setSearchOpen(!searchOpen);
                  search('');
                }
              }}
            >
              {!home && searchOpen ? <X size={20} /> : <Search size={20} />}
            </button>
            {home && (
              <button aria-label="All studio projects" onClick={() => go('/marketing-studio?view=projects')}>
                <FolderOpen size={20} />
              </button>
            )}
          </header>
          <StudioShootPill />
        </>
      ) : (
        <header className="pg-head">
          <div>
            <h1>{home ? 'Print Studio' : tab === 'Templates' ? 'All templates' : tab}</h1>
            <p>
              {home
                ? 'Choose a format to start a design.'
                : 'Preview a design or open it to customize your own copy.'}
            </p>
          </div>
          <div className="ps-flex">
            <button onClick={() => openMedia({ min: 1, max: 40 })}>
              {selection.length
                ? selection.length + ' selected ' + (selection.length === 1 ? 'photo' : 'photos')
                : 'Choose photos'}
            </button>
            {home && (
              <button className="ps-blue" onClick={() => navigate('Templates')}>
                <PanelsTopLeft size={16} />
                Browse templates
              </button>
            )}
          </div>
        </header>
      )}
      {home ? (
        <>
          {phone && (
            <div className="pg-phone-caption">
              <h2>Choose a format</h2>
              <button onClick={() => navigate('Projects')}>My projects</button>
            </div>
          )}
          <div className="pg-grid pg-formats">
            {(phone ? [featured[0], featured[1], featured[2], featured[4]] : featured).map((o, i) => (
              <Card
                key={o.group}
                aria={phone ? phoneFormats[i].join(' ') : undefined}
                title={phone ? phoneFormats[i][0] : o.group}
                sub={phone ? phoneFormats[i][1] : all.filter((c) => c.group === o.group).length + ' designs'}
                click={() => navigate(o.group)}
              >
                {phone && i < 3 ? (
                  <div className="pg-stack">
                    <Preview
                      choice={o.key && i === 0 ? printChoices.find((c) => c.key === 'terrace')! : o}
                      page={i === 0 ? 0 : 1}
                      {...{ scope, brand, typeReady }}
                    />
                    <Preview choice={o} {...{ scope, brand, typeReady }} />
                  </div>
                ) : (
                  <Preview choice={o} {...{ scope, brand, typeReady }} />
                )}
              </Card>
            ))}
          </div>
          {phone && (
            <div className="pg-phone-links">
              <button onClick={() => navigate('Motion decks')}>
                <Play size={17} />
                Motion decks
              </button>
              <button onClick={() => navigate('Templates')}>
                <PanelsTopLeft size={17} />
                All templates
              </button>
            </div>
          )}
          <div className="pg-head pg-divider">
            <h2>{recent.length ? 'Recent designs' : 'Featured designs'}</h2>
            <button onClick={() => navigate(recent.length ? 'Projects' : 'Templates')}>
              {recent.length ? 'All projects' : 'All designs'}
              <ArrowRight size={15} />
            </button>
          </div>
          <div className="pg-grid pg-compact">
            {recent.length
              ? recent.map((p) => (
                  <Card
                    key={p.id}
                    aria={'Open ' + p.name}
                    title={p.name || 'Untitled'}
                    sub={formats[p.art.format].kind + ' · ' + new Date(p.modified).toLocaleDateString()}
                    click={() => edit(p.id)}
                  >
                    <div className="pg-art">
                      <PrintPreview small art={p.art} scope={scope} />
                    </div>
                  </Card>
                ))
              : [
                  printChoices.find((o) => o.key === 'terrace')!,
                  printChoices.find((o) => o.key === 'weekend')!,
                  all.find((o) => o.collection?.id === 'architecture')!,
                  printChoices.find((o) => o.key === 'brochure')!,
                  printChoices.find((o) => o.key === 'card')!,
                  all.find((o) => o.group === 'Property books' && o.collection?.id === 'table')!,
                ].map(render)}
          </div>
        </>
      ) : (
        <>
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
              {tab === 'Templates' && !phone && (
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
          {phone && (
            <div role="group" aria-label="Filter designs" className="pg-categories">
              {(tab === 'Templates' ? ['All', ...labels, 'More print'] : categories).map((t) => (
                <button
                  key={t}
                  aria-pressed={t === (tab === 'Templates' ? filter : style)}
                  onClick={() => (tab === 'Templates' ? setFilter(t) : setStyle(t))}
                >
                  {t}
                </button>
              ))}
              {tab === 'Slides' && <button onClick={() => navigate('Motion decks')}>Motion decks</button>}
            </div>
          )}
          <div className={'pg-grid' + (compact ? ' pg-compact' : '')}>{list.map(render)}</div>
          {!list.length && (
            <div className="ps-empty">
              <h2>No matching designs</h2>
              <button
                onClick={() => {
                  search('');
                  setFilter('All');
                  setStyle('Featured');
                }}
              >
                Clear filters
              </button>
            </div>
          )}
        </>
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
              <button onClick={() => choose(preview)}>
                Use design
                <ArrowRight size={16} />
              </button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
