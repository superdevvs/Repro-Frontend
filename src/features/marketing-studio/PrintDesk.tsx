import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowUpRight, BookOpen, ChevronDown, Eye, FileText, Images, Mail, Palette, Play,
} from 'lucide-react';
import { useStudioMedia } from './media';
import { PrintPreview } from './PrintPreview';
import { PrintProof } from './PrintProof';
import { createArt, formats, withPrintPhotos, type Brand, type Project } from './printModel';
import type { Choice } from './PrintGallery';
import type { ProjectInfo } from './studioProject';
import type { Listing } from './social/studioApi';
import { MediaThumb } from './social/StudioParts';
import { samplePhoto } from './social/templateArt';
import './PrintSamples.css';

type Props = {
  scope: string;
  agent?: string;
  brand: Brand;
  projects: Project[];
  cloud?: ProjectInfo[];
  listing?: Listing;
  all: Choice[];
  navigate: (tab: string) => void;
  choose: (choice: Choice) => void;
  peek: (choice: Choice) => void;
  edit?: (id: string) => void;
  bookmark: (choice: Choice) => ReactNode;
};

const samples = ['villa', 'courtyard', 'sofa', 'window', 'terrace', 'table'].map(key => samplePhoto(key)!.url);
const formatsByGroup = {
  Flyers: ['Flyer', FileText],
  Postcards: ['Postcard', Mail],
  'Property books': ['Book', BookOpen],
} as const;

// Illustrations for format discovery only. Proofs, saved projects and exports always use the real artwork.
function Example({ choice, photos, title, alternate }: {
  choice: Choice; photos: string[]; title: string; alternate?: boolean;
}) {
  const [villa, pool, room, window] = photos;
  const kind = choice.group === 'Flyers' ? 'flyer' : choice.group === 'Postcards' ? 'mail'
    : choice.group === 'Property books' ? 'book' : choice.group === 'Slides' ? 'slides' : 'motion';
  return (
    <span className={'pd-example pd-' + kind + (alternate ? ' pd-alt' : '')} aria-hidden="true">
      {kind === 'flyer' ? <>
        <span className="pd-leaf"><img src={room} alt="" /><em>An airy retreat</em><i /></span>
        <span className="pd-leaf">
          <b>AM &nbsp; / &nbsp; RESIDENCES</b>
          <img src={villa} alt="" /><em>{title}</em><b>PRIVATE RESIDENCE</b><hr /><i />
        </span>
      </> : kind === 'mail' ? <>
        <span className="pd-leaf"><em>See you there</em><img src={room} alt="" /><i /></span>
        <span className="pd-leaf"><img src={pool} alt="" /><span><b>SUNDAY</b>Open<br /> house<b>11 AM – 1 PM</b></span></span>
      </> : kind === 'book' ? (
        <span className="pd-leaf">
          <span><img src={window} alt="" /><em>An airy retreat</em><i /></span>
          <span><b>THE COLLECTION</b><img src={villa} alt="" /><em>{title}</em><i /></span>
        </span>
      ) : <>
        <span className="pd-leaf"><img src={room} alt="" /></span>
        <span className="pd-leaf">
          <img src={kind === 'slides' ? villa : pool} alt="" />
          {kind === 'motion' && <Play size={30} />}
          <em>{title}</em><b>A PRIVATE TOUR</b>
        </span>
      </>}
    </span>
  );
}

function Heading({ title, label, action }: { title: string; label: string; action: () => void }) {
  return <div className="pd-heading">
    <h2>{title}</h2>
    <button onClick={action}>{label}<ArrowUpRight size={14} /></button>
  </div>;
}

export function PrintDesk({
  scope, brand, agent, projects, cloud = [], listing, all, navigate, choose, peek, edit, bookmark,
}: Props) {
  const readOnly = !edit;
  const { selection: media, openMedia } = useStudioMedia();
  const selection = useMemo(() => readOnly ? [] : media, [readOnly, media]);
  const go = useNavigate();
  const [selected, setSelected] = useState('');
  const [preview, setPreview] = useState(false);
  const pick = () => openMedia({ min: 1, max: 40 });
  const local = projects.filter(p => !p.archived).sort((a, b) => b.modified - a.modified);
  const recent = [
    ...local.map(p => ({ title: p.name, date: p.modified, id: p.id, art: p.art,
      photo: undefined, status: p.unsynced ? 'Local changes' : 'On device', open: () => edit?.(p.id) })),
    ...cloud.filter(p => p.format === 'book' || p.format === 'presentation' ||
      (p.format === 'print' && !projects.some(row => row.id === p.project_id)))
      .map(p => ({ title: p.title, date: Date.parse(p.updated_at), id: p.project_id, art: undefined,
        photo: p.preview_mime?.startsWith('image/') ? p.preview_asset_id : undefined,
        status: p.mode === 'draft' ? 'Draft' : 'Saved',
        open: () => go('/marketing-studio/' + p.format + '/' + encodeURIComponent(p.project_id)) })),
  ].sort((a, b) => b.date - a.date).slice(0, 3);
  const find = (group: string, id: string) =>
    all.find(o => o.group === group && (o.key === id || o.collection?.id === id))!;
  const flyer = find('Flyers', 'folio'), mail = find('Postcards', 'opening'), book = find('Property books', 'rooms');
  const recommended = [book, find('Slides', 'residence'), find('Motion decks', 'dusk')];
  const more = [find('Flyers', 'terrace'), find('Postcards', 'weekend'), find('Property books', 'table')];
  const name = listing?.address || selection[0]?.address;
  const address = name || '18 Willow Lane';
  const images = selection.filter(photo => !photo.listingId || !listing || photo.listingId === listing.id);
  const shots = images.map(photo => photo.thumbnail || photo.url).filter(Boolean);
  const photos = shots.length ? samples.map((_, i) => shots[i % shots.length]) : samples;
  const available = listing?.assets.filter(a => a.mime.startsWith('image/')) ?? [];
  const total = shots.length || available.length;
  const sample = !total && !listing;
  const saved = local.find(p => p.id === selected);
  const art = useMemo(() => saved?.art ?? withPrintPhotos(
    createArt('folio', { ...brand, agent: brand.agent || agent || '' }), listing, selection,
  ), [saved, brand, agent, listing, selection]);
  const label = saved?.name || (name ? name + ' flyer' : 'Sample flyer');
  const format = formats[art.format];
  const [w, h] = format.size;
  const photoCount = saved ? new Set([art.hero, format.sides === 2 && art.second].filter(Boolean)).size : total;
  const albums = () => go('/marketing-studio?view=projects' + (listing ? '&listing=' + encodeURIComponent(listing.id) : ''));
  const thumbnails = (limit: number) => !shots.length && available.length
    ? available.slice(0, limit).map(a => <MediaThumb key={a.id} id={a.id} />)
    : (shots.length ? shots : samples).slice(0, limit).map((src, i) => <img key={i} src={src} alt="" />);
  const featured = (choice: Choice, i: number) => {
    const [title, Icon] = formatsByGroup[choice.group as keyof typeof formatsByGroup];
    return <article className="pd-format" key={choice.group}>
      <button aria-label={(readOnly ? 'Preview ' : 'Customize ') + title.toLowerCase()} onClick={() => choose(choice)}>
        <Example {...{ choice, photos, title: address }} />
        <span className="pd-kind"><Icon size={12} />{title}</span>
        {!i && <span className="pd-customize">{readOnly ? <><Eye size={14} />Preview</> : <><ArrowUpRight size={14} />Customize</>}</span>}
      </button>
      {bookmark(choice)}
    </article>;
  };
  const examples = (choices: Choice[], alternate = false) => choices.map(choice => (
    <button key={choice.group} className="pd-project" onClick={() => peek(choice)} aria-label={'Preview ' + choice.title}>
      <Example {...{ choice, photos, title: address, alternate }} />
      <strong>{choice.title}</strong><small>{choice.sub}</small>
    </button>
  ));
  return (
    <div className="pd-desk">
      <div className="pd-featured">{[flyer, mail, book].map(featured)}</div>
      <div className="pd-rail">
      <section className="pd-card pd-details">
        <Heading title="Print details" label={readOnly ? 'Templates' : 'Projects'}
          action={() => navigate(readOnly ? 'Templates' : 'Projects')} />
        <div className="pd-select">
          <div className="pg-art"><PrintPreview art={art} scope={scope} small /></div>
          <span><strong>{label}</strong><small>{format.sides} {format.sides === 1 ? 'page' : 'sides'} · {w > h ? 'Landscape' : 'Portrait'}</small></span>
          {local.length ? <>
            <ChevronDown size={15} />
            <select aria-label="Select a design for preview" value={selected} onChange={e => setSelected(e.target.value)}>
              <option value="">New flyer</option>
              {local.map(p => <option key={p.id} value={p.id}>{p.name || 'Untitled'}</option>)}
            </select>
          </> : null}
        </div>
        <div className="pd-meta">
          <div><span>Format</span><strong>{format.kind}</strong></div>
          <button disabled={readOnly} onClick={pick}>
            <Images size={15} /><span>Photos</span>
            <strong>{!saved && sample ? 'Sample photos' : photoCount + (photoCount === 1 ? ' photo' : ' photos')}</strong>
          </button>
          <button onClick={() => navigate('Brand kit')}>
            <Palette size={15} /><span>Brand kit</span><strong>{readOnly ? 'Preview' : art.agent || art.firm || 'Set up'}</strong>
          </button>
        </div>
        {readOnly ? <div className="pd-photos">{thumbnails(3)}</div> :
          !saved && <button className="pd-photos" aria-label="Choose design photos" onClick={pick}>{thumbnails(3)}</button>}
        <button className="pd-action" onClick={() => readOnly ? peek(flyer) : setPreview(true)}>
          <Eye size={16} />{readOnly ? 'Preview design' : 'Preview PDF'}
        </button>
      </section>
      {!readOnly && <section className="pd-card pd-shots">
        <Heading title={sample ? 'Sample photos' : 'Shoot photos'} label={total ? 'View ' + total : 'Media'} action={pick} />
        <button className="pd-photos" aria-label="View shoot photos" onClick={pick}>{thumbnails(6)}</button>
        <button className="pd-action" onClick={pick}><Images size={16} />Choose photos</button>
      </section>}
      </div>
      <section className="pd-recents">
        <Heading title={recent.length ? 'Continue editing' : 'Featured designs'}
          label={readOnly ? 'All designs' : 'All projects'} action={readOnly ? () => navigate('Templates') : albums} />
        <div className="pd-row">
          {recent.length ? recent.map(p => (
            <button className="pd-project" key={p.id} aria-label={'Open ' + p.title} onClick={p.open}>
              <div className="pg-art">
                {p.art ? <PrintPreview art={p.art} scope={scope} small /> :
                  p.photo ? <MediaThumb id={p.photo} /> : <BookOpen size={40} />}
              </div>
              <strong>{p.title || 'Untitled'}</strong><small>{p.status} · {new Date(p.date).toLocaleDateString()}</small>
            </button>
          )) : examples(recommended)}
        </div>
      </section>
      <section className="pd-more">
        <Heading title="More print designs" label="View all" action={() => navigate('Templates')} />
        <div className="pd-row">{examples(more, true)}</div>
      </section>
      {edit && preview && <PrintProof scope={scope} art={art} name={label} close={() => setPreview(false)}
        open={() => saved ? edit(saved.id) : choose(flyer)} />}
    </div>
  );
}
