import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Editor } from './Editor';
import { createDesign, type EditorProps, type SocialDesign, type SocialMedia } from './editorModel';

vi.mock('./renderScene', () => ({
  SceneSources: class {
    close() {}
  },
  drawScene: async () => undefined,
}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const image = (id: string): SocialMedia => ({ id, name: id, kind: 'image', url: 'blob:' + id });
function setup(format: 'carousel' | 'reel' = 'carousel') {
  const design = createDesign(format, [image('one'), image('two')], { headline: 'Cover' });
  design.scenes[1].headline = 'Kitchen';
  const onChange = vi.fn<(value: SocialDesign) => void>();
  let resolve: (file: SocialMedia) => void;
  const onUpload = vi.fn(
    () =>
      new Promise<SocialMedia>((done) => {
        resolve = done;
      }),
  );
  const props: EditorProps = {
    design,
    title: 'Test',
    media: [image('other')],
    onChange,
    onUpload,
    onBack: vi.fn(),
    onSave: vi.fn(),
    onReview: vi.fn(),
  };
  const view = render(<Editor {...props} />);
  return {
    design,
    onChange,
    onUpload,
    uploadDone: async () => {
      await act(async () => resolve(image('uploaded')));
    },
    reopen: (patch: Partial<EditorProps>) => view.rerender(<Editor {...props} {...patch} />),
    scene: (n: number) =>
      screen.getByRole('button', { name: 'Select ' + (format === 'reel' ? 'scene ' : 'page ') + n }),
  };
}
const fileDrop = {
  dataTransfer: { files: [new File(['photo'], 'x.jpg', { type: 'image/jpeg' })], getData: () => '' },
};

describe('Editor media recovery', () => {
  it('preserves unmatched carousel pages and retires accepted work on a confirmed save', async () => {
    const { design, onChange, reopen } = setup();
    Object.assign(design.scenes[0], { zoom: 2, alt: 'Original photo' });
    const generate = vi.fn().mockResolvedValue({
      edit_id: 'edit',
      plan: {
        title: 'A new direction',
        summary: 'Open house',
        accent: '#125555',
        shots: [],
        pages: [{ id: 'front', title: 'Come in', body: 'Post copy', caption: 'See inside', assetIndex: 0 }],
      },
    });
    const click = (name: string) => fireEvent.click(screen.getAllByRole('button', { name })[0]);
    reopen({ savedVersion: 1, generate });
    click('Robbie');
    click('Create with Robbie');
    fireEvent.click(await screen.findByRole('button', { name: 'Apply editable design' }));
    const proposed = onChange.mock.lastCall![0];
    expect(proposed.scenes[1]).toEqual(design.scenes[1]);
    expect(proposed.scenes[0]).toMatchObject({
      media: { id: 'other' },
      alt: '',
      zoom: 1,
      headline: 'Come in',
    });
    expect(proposed.pendingEdits).toEqual(['edit']);
    reopen({ design: proposed, savedVersion: 1, generate });
    click('Add page');
    const edited = onChange.mock.lastCall![0];
    expect(edited.scenes).toHaveLength(3);
    reopen({ design: edited, savedVersion: 1, generate });
    reopen({ design: { ...edited, pendingEdits: undefined }, savedVersion: 2, generate });
    click('Undo');
    expect(onChange.mock.lastCall![0]).toEqual({ ...proposed, pendingEdits: undefined });
  });
  it.each(['unmount', 'client switch'])(
    'discards a selected video if ownership changes while reading metadata (%s)',
    async (change) => {
      const { scene, onChange, onUpload, reopen } = setup();
      let active = true;
      reopen({ isSessionCurrent: () => active });
      const source = document.createElement('video');
      Object.defineProperties(source, { videoWidth: { value: 1080 }, duration: { value: 3 } });
      const create = document.createElement.bind(document);
      vi.spyOn(document, 'createElement').mockImplementation((tag) =>
        tag === 'video' ? source : create(tag),
      );
      const revoke = vi.fn();
      vi.stubGlobal(
        'URL',
        class extends URL {
          static createObjectURL() {
            return 'blob:selected';
          }
          static revokeObjectURL = revoke;
        },
      );
      fireEvent.drop(scene(2), {
        dataTransfer: {
          files: [new File(['clip'], 'tour.mp4', { type: 'video/mp4' })],
          getData: () => '',
        },
      });
      expect(source.src).toBe('blob:selected');
      if (change === 'unmount') cleanup();
      else active = false;
      await act(async () => {
        source.dispatchEvent(new Event('loadedmetadata'));
      });
      expect(revoke).toHaveBeenCalledWith('blob:selected');
      expect(onUpload).not.toHaveBeenCalled();
      expect(onChange).not.toHaveBeenCalled();
    },
  );
  it.each(['carousel', 'reel'] as const)(
    'replaces the drop target in a %s even when another page is selected',
    (format) => {
      const { scene, onChange, design, reopen } = setup(format);
      fireEvent.drop(scene(2), {
        dataTransfer: {
          files: [],
          getData: (type: string) => (type === 'application/x-studio-asset' ? 'other' : ''),
        },
      });
      const saved = onChange.mock.calls[0][0];
      expect(saved.scenes[0]).toEqual(design.scenes[0]);
      expect(saved.scenes[1]).toMatchObject({
        id: design.scenes[1].id,
        headline: 'Kitchen',
        media: { id: 'other' },
      });
      reopen({ design: JSON.parse(JSON.stringify(saved)) });
      expect(scene(1).querySelector('img')?.getAttribute('src')).toBe('blob:one');
      expect(scene(2).querySelector('img')?.getAttribute('src')).toBe('blob:other');
    },
  );

  it('resolves a pending upload by target ID after a reorder and preserves new edits', async () => {
    const { scene, onChange, design, reopen, uploadDone } = setup();
    fireEvent.drop(scene(2), fileDrop);
    const latest = {
      ...design,
      scenes: [{ ...design.scenes[1], subtitle: 'Updated' }, design.scenes[0]],
      cover: 1,
    };
    reopen({ design: latest });
    await uploadDone();
    const saved = onChange.mock.calls[0][0];
    expect(saved.scenes[0]).toMatchObject({
      id: design.scenes[1].id,
      subtitle: 'Updated',
      media: { id: 'uploaded' },
    });
    expect(saved.scenes[1]).toEqual(design.scenes[0]);
    expect(saved.cover).toBe(1);
  });

  it('never falls back to overwriting the selection if the target is removed', async () => {
    const { scene, onChange, design, reopen, uploadDone } = setup();
    fireEvent.drop(scene(2), fileDrop);
    reopen({ design: { ...design, scenes: [design.scenes[0]] } });
    await uploadDone();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('removed');
  });

  it('blocks stale downloads and playback until unavailable media is replaced', () => {
    const { design, reopen, scene, onChange } = setup('reel');
    const download = () => screen.getByLabelText('Download') as HTMLButtonElement;
    reopen({ unavailable: true });
    expect(download().disabled).toBe(true);
    expect((screen.getByLabelText('Play') as HTMLButtonElement).disabled).toBe(true);
    expect(
      screen.getAllByRole('button', { name: 'Review video' }).every((b) => (b as HTMLButtonElement).disabled),
    ).toBe(true);
    const incomplete = {
      ...design,
      scenes: design.scenes.map((s, i) => (i ? { ...s, media: { ...s.media, url: '' } } : s)),
    };
    reopen({ design: incomplete });
    fireEvent.click(scene(2));
    expect(download().disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toContain('Media unavailable');
    fireEvent.drop(scene(2), {
      dataTransfer: {
        files: [],
        getData: (type: string) => (type === 'application/x-studio-asset' ? 'other' : ''),
      },
    });
    const saved = onChange.mock.calls[0][0];
    reopen({ design: saved });
    expect(download().disabled).toBe(false);
    expect(saved.scenes[1]).toMatchObject({ headline: 'Kitchen', media: { id: 'other' } });
  });
});
