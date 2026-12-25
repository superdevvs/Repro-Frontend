import { resizeDesign } from './editorModel';
import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Captions,
  Check,
  Copy,
  Crop,
  Image as ImageIcon,
  Layers,
  Music2,
  Palette,
  Plus,
  Trash2,
  Type,
  WandSparkles,
} from 'lucide-react';
import { clamp, isVertical, type SocialDesign, type SocialScene, type SocialTemplate } from './editorModel';

export type Panel =
  | 'Layers'
  | 'More'
  | 'Elements'
  | 'Robbie'
  | 'Design'
  | 'Text'
  | 'Music'
  | 'Crop'
  | 'Brand'
  | 'Pages'
  | 'Templates'
  | 'Photos'
  | 'Cover'
  | 'Captions';
const templates = {
  editorial: 'Editorial',
  classic: 'Full photo',
  minimal: 'Magazine',
  blank: 'Blank canvas',
};
const inks = ['#0a393c', '#f5eedf', '#5b212b', '#102039', '#d8e3d4'];
interface Controls {
  design: SocialDesign;
  index: number;
  panel: Panel;
  open: (panel: Panel) => void;
  change: (patch: Partial<SocialDesign>) => void;
  edit: (patch: Partial<SocialScene>) => void;
  add: (copy?: boolean) => void;
  move: (from: number, to: number) => void;
  remove: () => void;
  safe: boolean;
  setSafe: (safe: boolean) => void;
}

function Range({
  label,
  min = 0,
  max = 1,
  value,
  onChange,
}: {
  label: string;
  min?: number;
  max?: number;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <label className="se-fill">
      <span className="se-between">
        {label}
        <small>{Math.round(value * 100)}%</small>
      </span>
      <input
        type="range"
        aria-label={label}
        style={{
          background:
            'linear-gradient(to right,rgba(45,122,231,.16) ' +
            (100 * (value - min)) / (max - min) +
            '%,transparent 0)',
        }}
        min={min}
        max={max}
        step={0.01}
        value={value}
        onChange={(e) => onChange(+e.target.value)}
      />
    </label>
  );
}

function Numeric({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min: number;
  max: number;
  step?: number;
}) {
  const [raw, type] = useState<string>();
  return (
    <label>
      {label}
      <input
        type="number"
        value={raw ?? value}
        step={step}
        min={min}
        max={max}
        onChange={(e) => type(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const n = clamp(Math.round(+e.target.value / step) * step, min, max);
          if (e.target.value && n !== value) onChange(Number(n.toFixed(3)));
          type(undefined);
        }}
      />
    </label>
  );
}

export function EditorControls(props: Controls) {
  const { design: d, index, edit, change, open, add, move, remove, panel, safe, setSafe } = props;
  const s = d.scenes[index];
  const vertical = isVertical(d.format);
  const template = s.template ?? d.template;
  const minimal = template === 'minimal';
  const duration = s.media?.kind === 'video' ? s.media.duration : undefined;
  const headline = (
    <>
      <label>
        Headline
        <textarea
          maxLength={160}
          rows={2}
          value={s.headline}
          onChange={(e) => edit({ headline: e.target.value })}
        />
      </label>
      <label>
        Subtitle
        <input maxLength={120} value={s.subtitle} onChange={(e) => edit({ subtitle: e.target.value })} />
      </label>
      {!vertical && (
        <label>
          Address or details
          <input maxLength={140} value={s.caption} onChange={(e) => edit({ caption: e.target.value })} />
        </label>
      )}
    </>
  );
  const colors = (
    <div className="se-swatches">
      {inks.map((color) => (
        <button
          key={color}
          title={'Use background ' + color}
          aria-label={'Use background ' + color}
          style={{ background: color }}
          onClick={() =>
            edit({ background: color, color: color === inks[1] || color === inks[4] ? inks[2] : inks[1] })
          }
        />
      ))}
      <input
        type="color"
        aria-label="Custom background"
        title="Custom background"
        value={s.background ?? (minimal ? inks[1] : inks[0])}
        onChange={(e) => edit({ background: e.target.value })}
      />
    </div>
  );
  const title = (
    <label>
      Brand or label
      <input maxLength={64} value={s.eyebrow} onChange={(e) => edit({ eyebrow: e.target.value })} />
    </label>
  );
  const chooseTemplate = (value: SocialTemplate) =>
    edit({
      template: value,
      color: undefined,
      background: undefined,
      font: undefined,
      align: undefined,
      titleScale: 1,
    });
  const layouts = (
    <label>
      Layout
      <select value={template} onChange={(e) => chooseTemplate(e.target.value as SocialTemplate)}>
        {Object.entries(templates).map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
  const typography = (
    <>
      <label>
        Typeface
        <select
          value={s.font ?? ''}
          onChange={(e) => edit({ font: (e.target.value || undefined) as SocialScene['font'] })}
        >
          <option value="">Template style</option>
          <option value="serif">Serif</option>
          <option value="italic">Italic</option>
          <option value="sans">Sans serif</option>
        </select>
      </label>
      <label>
        Alignment
        <select
          value={s.align ?? (minimal || template === 'blank' ? 'center' : 'left')}
          onChange={(e) => edit({ align: e.target.value as SocialScene['align'] })}
        >
          <option value="left">Left</option>
          <option value="center">Center</option>
          <option value="right">Right</option>
        </select>
      </label>
      <Range
        label="Headline size"
        min={0.5}
        max={1.6}
        value={s.titleScale ?? 1}
        onChange={(titleScale) => edit({ titleScale })}
      />
      <label className="se-between">
        Text color
        <input
          type="color"
          value={s.color ?? (minimal ? inks[2] : '#fff8ea')}
          onChange={(e) => edit({ color: e.target.value })}
        />
      </label>
    </>
  );
  const dimensions = (
    <>
      <label>
        Format
        <select
          value={d.format === 'custom' ? 'custom' : d.width + 'x' + d.height}
          onChange={(e) => {
            if (e.target.value === 'custom') return change({ format: 'custom' });
            const [width, height] = e.target.value.split('x').map(Number);
            change({ ...resizeDesign(d, width, height), format: d.scenes.length > 1 ? 'carousel' : 'image' });
          }}
        >
          <option value="1080x1350">{d.scenes.length > 1 ? 'Carousel' : 'Portrait'} · 4:5</option>
          <option value="1080x1080">Square · 1080 × 1080</option>
          <option value="1360x1080">Landscape · 1360 × 1080</option>
          <option value="1080x1920">Vertical · 9:16</option>
          <option value="1920x1080">Landscape · 16:9</option>
          <option value="custom">Custom size</option>
        </select>
      </label>
      {d.format === 'custom' && (
        <div className="se-pair">
          <Numeric
            label="Width (px)"
            value={d.width}
            min={128}
            max={4096}
            onChange={(width) => change(resizeDesign(d, width, d.height))}
          />
          <Numeric
            label="Height (px)"
            value={d.height}
            min={128}
            max={4096}
            onChange={(height) => change(resizeDesign(d, d.width, height))}
          />
        </div>
      )}
    </>
  );

  const artText = s.art && (
    <>
      <h3>Template text</h3>
      {s.layers
        ?.filter((l) => l.kind === 'text' || l.kind === 'badge')
        .map((layer, i) => (
          <label key={layer.id}>
            {i === 0 ? 'Label' : i === 1 ? 'Headline' : i === 2 ? 'Details' : 'Text ' + (i + 1)}
            <textarea
              rows={2}
              disabled={layer.locked}
              maxLength={450}
              value={layer.text || ''}
              onChange={(e) =>
                edit({
                  layers: s.layers.map((l) => (l.id === layer.id ? { ...l, text: e.target.value } : l)),
                })
              }
            />
          </label>
        ))}
      <button className="se-outline" onClick={() => open('Elements')}>
        <Layers />
        Edit layers and fonts
      </button>
    </>
  );
  if (s.art && panel === 'Text')
    return (
      <div className="se-group">
        {artText}
        <label>
          Alt text
          <textarea
            rows={3}
            value={s.alt ?? ''}
            maxLength={500}
            onChange={(e) => edit({ alt: e.target.value })}
          />
        </label>
      </div>
    );

  if (panel === 'Pages')
    return (
      <div className="se-group">
        <h3>
          {vertical ? 'Scene' : 'Page'} {index + 1} of {d.scenes.length}
        </h3>
        <div className="se-pair">
          <button className="se-outline" disabled={!index} onClick={() => move(index, index - 1)}>
            <ArrowUp />
            Earlier
          </button>
          <button
            className="se-outline"
            disabled={index === d.scenes.length - 1}
            onClick={() => move(index, index + 1)}
          >
            <ArrowDown />
            Later
          </button>
        </div>
        <button className="se-outline" disabled={d.scenes.length >= 20} onClick={() => add(true)}>
          <Copy />
          Duplicate
        </button>
        <button className="se-outline" disabled={d.scenes.length >= 20} onClick={() => add()}>
          <Plus />
          Insert blank
        </button>
        <button className="se-outline" onClick={() => open('Photos')}>
          <ImageIcon />
          Replace media
        </button>
        <button className="se-outline" onClick={remove} disabled={d.scenes.length === 1}>
          <Trash2 />
          Delete
        </button>
      </div>
    );
  if (panel === 'Crop')
    return (
      <div className="se-group">
        {s.media || s.art?.sample ? (
          <>
            <Range label="Zoom" min={1} max={3} value={s.zoom ?? 1} onChange={(zoom) => edit({ zoom })} />
            <Range label="Horizontal position" value={s.x ?? 0.5} onChange={(x) => edit({ x })} />
            <Range label="Vertical position" value={s.y ?? 0.5} onChange={(y) => edit({ y })} />
            <Range label="Darken" max={0.95} value={s.shade ?? 0} onChange={(shade) => edit({ shade })} />
            <p>Drag on the canvas to reposition the photo within its crop.</p>
            <button className="se-outline" onClick={() => edit({ x: 0.5, y: 0.5, zoom: 1, shade: 0 })}>
              Reset adjustments
            </button>
            <button
              className="se-outline"
              onClick={() =>
                edit({
                  media: undefined,
                  art: s.art ? { ...s.art, sample: undefined, second: undefined } : undefined,
                  trim: 0,
                })
              }
            >
              <Trash2 />
              Remove media
            </button>
          </>
        ) : (
          <button className="se-blue" onClick={() => open('Photos')}>
            Choose media
          </button>
        )}
      </div>
    );
  if (panel === 'Templates' && s.art)
    return (
      <div className="se-group">
        <h3>Photo layout</h3>
        {(
          [
            ['Full bleed', undefined],
            ['Inset', { x: 0.055, y: 0.055, w: 0.89, h: 0.89 }],
            ['Top image', { x: 0, y: 0, w: 1, h: 0.64 }],
            ['Center image', { x: 0, y: 0.22, w: 1, h: 0.56 }],
          ] as const
        ).map(([name, frame]) => (
          <button key={name} className="se-outline" onClick={() => edit({ art: { ...s.art, frame } })}>
            {name}
          </button>
        ))}
        <h3>Page color</h3>
        {colors}
        <Range
          label="Bottom shade"
          value={s.art.shade || 0}
          onChange={(shade) => edit({ art: { ...s.art, shade } })}
        />
        <p>Text and shapes stay in place. Drag them on the canvas to adjust their position.</p>
      </div>
    );
  if (panel === 'Templates')
    return (
      <div className="se-group">
        {(Object.keys(templates) as SocialTemplate[]).map((key) => (
          <button
            key={key}
            className="se-outline se-template"
            aria-pressed={template === key}
            onClick={() => chooseTemplate(key)}
          >
            <span
              className={'se-example se-example-' + key}
              style={s.media?.kind === 'image' ? { backgroundImage: 'url("' + s.media.url + '")' } : {}}
            >
              Aa
            </span>
            {templates[key]}
            {template === key && <Check />}
          </button>
        ))}
        <p>Switch layouts without losing your text or photos.</p>
      </div>
    );
  if (panel === 'Brand')
    return (
      <div className="se-group">
        {title}
        <h3>Background</h3>
        {colors}
        {typography}
        <button
          className="se-blue"
          onClick={() =>
            change({
              scenes: d.scenes.map((item) => ({
                ...item,
                eyebrow: s.eyebrow,
                background: s.background,
                color: s.color,
                font: s.font,
              })),
            })
          }
        >
          Apply brand to all
        </button>
      </div>
    );
  if (panel === 'Text')
    return (
      <div className="se-group">
        {headline}
        {title}
        {typography}
        <label>
          Alt text
          <textarea
            rows={3}
            value={s.alt ?? ''}
            maxLength={500}
            onChange={(e) => edit({ alt: e.target.value })}
          />
        </label>
      </div>
    );
  if (panel === 'Music')
    return (
      <div className="se-group">
        <label>
          Soundtrack
          <select
            value={d.soundtrack ?? 'none'}
            onChange={(e) => change({ soundtrack: e.target.value as SocialDesign['soundtrack'] })}
          >
            <option value="none">No music</option>
            <option value="piano">Soft piano</option>
            <option value="pulse">Evening pulse</option>
          </select>
        </label>
        <p>Original instrumentals generated in your browser. Press play to listen.</p>
        {d.soundtrack && d.soundtrack !== 'none' && (
          <Range label="Music volume" value={d.volume ?? 0.6} onChange={(volume) => change({ volume })} />
        )}
        {d.scenes.some((scene) => scene.media?.kind === 'video') && (
          <label className="se-between">
            Include clip audio
            <input
              type="checkbox"
              checked={d.muteClips === false}
              onChange={(e) => change({ muteClips: !e.target.checked })}
            />
          </label>
        )}
      </div>
    );
  if (panel === 'Captions')
    return (
      <div className="se-group">
        <p>
          Captions appear on screen for the length of each scene. You can also download them as an SRT file.
        </p>
        {d.scenes.map((item, i) => (
          <label key={item.id}>
            Scene {i + 1}
            <textarea
              rows={2}
              maxLength={140}
              value={item.caption}
              onChange={(e) =>
                change({
                  scenes: d.scenes.map((scene) =>
                    scene.id === item.id ? { ...scene, caption: e.target.value } : scene,
                  ),
                })
              }
            />
          </label>
        ))}
      </div>
    );
  if (panel === 'Cover')
    return (
      <div className="se-group">
        <p>Choose a scene for the downloadable cover image.</p>
        {d.scenes.map((item, i) => (
          <button
            key={item.id}
            aria-pressed={i === d.cover}
            className="se-outline"
            onClick={() => change({ cover: i })}
          >
            {i === d.cover && <Check />} Scene {i + 1} · {item.headline || item.media?.name || 'Untitled'}
          </button>
        ))}
      </div>
    );
  if (vertical)
    return (
      <div className="se-group se-scene-settings">
        <Numeric
          key={s.id}
          label="Duration (s)"
          value={s.duration}
          min={0.1}
          step={0.1}
          max={duration ? duration - (s.trim ?? 0) : 180}
          onChange={(value) => edit({ duration: value })}
        />
        {s.media?.kind === 'video' && (
          <Numeric
            label="Clip start (s)"
            value={s.trim ?? 0}
            min={0}
            step={0.1}
            max={duration ? Math.max(0, duration - 0.1) : 180}
            onChange={(trim) =>
              edit({ trim, duration: duration ? Math.min(s.duration, duration - trim) : s.duration })
            }
          />
        )}
        <label>
          Movement
          <select
            value={s.motion ?? (s.media?.kind === 'video' ? 'still' : 'zoom')}
            onChange={(e) => edit({ motion: e.target.value as SocialScene['motion'] })}
          >
            <option value="zoom">Slow push in</option>
            <option value="out">Pull back</option>
            <option value="pan">Pan across</option>
            <option value="still">Still</option>
          </select>
        </label>
        <label>
          Transition
          <select
            value={s.transition ?? 'dissolve'}
            onChange={(e) => edit({ transition: e.target.value as SocialScene['transition'] })}
          >
            <option value="dissolve">Dissolve · up to 0.4s</option>
            <option value="cut">Cut</option>
          </select>
        </label>
        <hr />
        <h3>Text and media</h3>
        <button className="se-outline" onClick={() => open('Text')}>
          <Type />
          Edit title
        </button>
        <button className="se-outline" onClick={() => open('Music')}>
          <Music2 />
          Change music
        </button>
        <button className="se-outline" onClick={() => open('Captions')}>
          <Captions />
          Edit captions
        </button>
        <button className="se-outline" onClick={() => open('Cover')}>
          <ImageIcon />
          Choose cover
        </button>
        <label className="se-between">
          Show safe area
          <input type="checkbox" role="switch" checked={safe} onChange={(e) => setSafe(e.target.checked)} />
        </label>
        <p>Keep text clear of controls and captions.</p>
        <hr />
        {s.art ? (
          <button className="se-outline" onClick={() => open('Templates')}>
            Photo layout
          </button>
        ) : (
          layouts
        )}
        <button className="se-outline" onClick={() => open('Crop')}>
          <Crop />
          Adjust crop
        </button>
        <button className="se-outline" onClick={() => open('Brand')}>
          <Palette />
          Brand
        </button>
        <button className="se-outline" onClick={() => open('Photos')}>
          <ImageIcon />
          Replace media
        </button>
        <button className="se-outline" onClick={() => open('Pages')}>
          <Layers />
          Arrange scenes
        </button>
      </div>
    );
  if (s.art)
    return (
      <div className="se-group">
        {dimensions}
        <button className="se-outline" onClick={() => open('Photos')}>
          <ImageIcon />
          {s.media ? 'Replace photo' : 'Choose your photo'}
        </button>
        <hr />
        {artText}
        <h3>Page color</h3>
        {colors}
        <button className="se-outline" onClick={() => open('Templates')}>
          Photo layout
        </button>
      </div>
    );
  return (
    <div className="se-group">
      {dimensions}
      {layouts}
      {colors}
      <hr />
      <h3>Listing details</h3>
      {headline}
      <button
        className="se-blue"
        onClick={() =>
          chooseTemplate(
            ({ editorial: 'classic', classic: 'minimal', minimal: 'editorial', blank: 'classic' } as const)[
              template
            ],
          )
        }
      >
        <WandSparkles />
        Try another layout
      </button>
      <p>Other pages will stay as they are.</p>
    </div>
  );
}
