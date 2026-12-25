import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUp, Bookmark, House, Layers, Palette, Printer, SlidersHorizontal } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { RobbieIcon } from '@/components/icons/RobbieIcon';
import { useIsMobile } from '@/hooks/use-mobile';
import { useMediaQuery } from '@/hooks/use-media-query';
import { usePermission } from '@/hooks/usePermission';
import { useStudioMedia } from './media';
import { categories, listingIdeas, type Category, type ListingIdea } from './ListingIdeas';
import s from './ListingDesk.module.css';

function suggest(text: string) {
  const matches = [
    [/twilight|dusk|night|evening/i, 'twilight'],
    [/declutter|remove|tidy|clean/i, 'declutter'],
    [/grass|lawn|green/i, 'green-grass'],
    [/sky|cloud/i, 'sky-replacement'],
    [/snow|winter|holiday|christmas/i, 'holiday'],
    [/sun|warm|golden/i, 'golden-hour'],
    [/vertical|portrait|crop|extend/i, 'extend-vertically'],
    [/furni|stag|sofa|bed/i, 'virtual-staging'],
  ] as const;
  return matches.find(([pattern]) => pattern.test(text))?.[1];
}

type PromptProps = {
  draft: string; write(value: string): void; editor: boolean; blocked: boolean;
  edit(idea: ListingIdea): void; openEditor(): void;
};

function ListingPrompt({ draft, write, editor, blocked, edit, openEditor }: PromptProps) {
  const { can } = usePermission();
  const { selection } = useStudioMedia();
  const photo = selection[0];
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [opened, setOpened] = useState(false);
  const [tool, setTool] = useState('');
  const idea = listingIdeas.find(item => item.id === tool);
  const chat = !editor && can('robbie', 'view');
  const label = 'Edit with Robbie';
  const compact = useMediaQuery('(max-width:365px)');
  return <>
    <form className={s.prompt} aria-label="Photo edit request" onSubmit={event => {
      event.preventDefault();
      if (blocked) return;
      if (!draft.trim()) { input.current?.focus(); return; }
      setTool(suggest(draft) || '');
      setOpened(true);
    }}>
      <span className={s.icon} aria-hidden><RobbieIcon state="ready" size={34} /><i>✦</i><i>✦</i><i>✦</i></span>
      <input ref={input} type="text" aria-label="Describe your edit" placeholder={compact ? 'Robbie…' : label + '…'}
        value={draft} autoComplete="off" maxLength={1200} onChange={event => write(event.target.value)} />
      <button type="submit" aria-label="Review your edit" disabled={blocked}><ArrowUp size={18} /></button>
    </form>
    <Dialog open={opened} onOpenChange={setOpened}>
      <DialogContent className="max-h-[94dvh] w-[94vw] max-w-lg overflow-auto rounded-2xl">
        <DialogTitle>{label}</DialogTitle>
        <DialogDescription>Choose a preset to review its settings. Only the preset is applied to the photo.</DialogDescription>
        <textarea aria-label="Edit request" className="min-h-24 rounded-xl border bg-muted p-3" maxLength={1200}
          value={draft} onChange={event => { write(event.target.value); setTool(suggest(event.target.value) || ''); }} />
        <select className="rounded-xl border bg-background p-3" aria-label="Photo edit" value={tool} onChange={event => setTool(event.target.value)}>
          <option value="">Choose a preset</option>
          {listingIdeas.filter(item => item.id === item.tool).map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
        <Button disabled={blocked || !idea} onClick={() => { if (idea) { setOpened(false); edit(idea); } }}>
          {idea ? 'Review ' + idea.title.toLowerCase() + ' settings' : 'Review settings'}
        </Button>
        {editor && <Button variant="outline" disabled={blocked || !draft.trim()} onClick={() => openEditor()}>Open request in photo editor</Button>}
        {chat && <Button variant="outline" disabled={blocked || !draft.trim()} onClick={() =>
          navigate('/chat-with-reproai', { state: { initialMessage: draft.trim(),
            context: { source: 'listing_studio', targetShootId: photo?.shootId } } })}>Send request to Robbie chat</Button>}
      </DialogContent>
    </Dialog>
  </>;
}

export function ListingDock({ category, filter, ...prompt }: PromptProps & {
  category: Category; filter(category: Category): void;
}) {
  const mobile = useIsMobile();
  const { selection } = useStudioMedia();
  const id = selection[0]?.listingId;
  const href = (path: string) => '/marketing-studio' + path +
    (id ? (path.includes('?') ? '&' : '?') + 'listing=' + encodeURIComponent(id) : '');
  const entry = (value: Category) => <button type="button" key={value} aria-pressed={value === category} onClick={() => filter(value)}>
    {value === 'Explore' && <SlidersHorizontal size={15} />}{value === 'Saved' && <Bookmark size={15} />}{value}
  </button>;
  return <nav aria-label={mobile ? 'Marketing Studio' : 'Photo idea category'} className={s.dock}>
    <div>{mobile ? <>
      <Link aria-label="Marketing Studio home" to={href('')}><House size={18} />Home</Link>
      <Link aria-label="Social Media Studio" to={href(id ? '/social?view=home' : '/social')}><Layers size={18} />Social</Link>
    </> : categories.slice(0, 3).map(entry)}</div>
    <ListingPrompt {...prompt} />
    <div>{mobile ? <>
      <Link aria-label="Print Studio" to={href('/print')}><Printer size={18} />Print</Link>
      <Link aria-label="Brand Kit" to={href('/print?tab=Brand+kit')}><Palette size={18} />Brand</Link>
    </> : categories.slice(3).map(entry)}</div>
  </nav>;
}
