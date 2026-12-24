import { BookOpen, ListChecks, Monitor, Palette, Share2 } from 'lucide-react';
import type { Publication } from './publication';
import type { Panel } from './publicationPanels';

type Props = {
  panel: Panel;
  book: boolean;
  toggleEditor: () => void;
  open: (panel: Panel) => void;
  switchTo: (edition: Publication['edition']) => void;
};

export function PublicationNav({ panel, book, toggleEditor, open, switchTo }: Props) {
  return (
    <nav className="pub-row">
      <button className="pub-mobile" onClick={toggleEditor}>
        Edit
      </button>
      <button aria-pressed={panel === 'outline'} onClick={() => open('outline')}>
        <ListChecks size={15} />
        Outline
      </button>
      <button aria-pressed={panel !== 'outline' && !book} onClick={() => switchTo('presentation')}>
        <Monitor size={15} />
        Slides
      </button>
      <button aria-pressed={panel !== 'outline' && book} onClick={() => switchTo('book')}>
        <BookOpen size={15} />
        Book
      </button>
      <span className="pub-grow" />
      <button aria-label="Brand" aria-pressed={panel === 'brand'} onClick={() => open('brand')}>
        <Palette size={15} />
        <span>Brand</span>
      </button>
      <button aria-label="Share" aria-pressed={panel === 'export'} onClick={() => open('export')}>
        <Share2 size={15} />
        <span>Share</span>
      </button>
    </nav>
  );
}
