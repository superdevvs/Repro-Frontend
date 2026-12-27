import { addText, setAudio, updateText } from '../editorOps';
import {
  clipStarts,
  DEFAULT_TRANSITION,
  moveClip,
  setClipDuration,
  setTransition,
  totalDuration,
} from '../timeline';
import type { TimelineVariant, VideoCatalog, VideoTimeline } from '../types';
import { FULL_FRAME_STYLES } from './labels';

type Edit = { timeline: VideoTimeline; index: number; message: string } | { error: string };
const issue = (error: string) => ({ error });
const caption = (item: { style: string }) =>
  !FULL_FRAME_STYLES.has(item.style) && !['stat-row', 'price-pop', 'address-pin'].includes(item.style);

// Text items are stored in absolute seconds. Carry scene-local captions with
// their source and never let the editor's normal tidy step silently drop text.
function followClips(before: TimelineVariant, after: TimelineVariant): TimelineVariant | undefined {
  const starts = clipStarts(before);
  const next = clipStarts(after);
  const text: TimelineVariant['text'] = [];
  for (const item of before.text) {
    const at = starts.filter((t) => t <= item.start).length - 1;
    const to = after.clips.findIndex((c) => c.id === before.clips[at]?.id);
    if (at < 0 || to < 0) return;
    const offset = item.start - starts[at];
    const local = caption(item) && offset + item.duration <= before.clips[at].duration + 0.001;
    const start = local ? Math.round((next[to] + offset) * 1000) / 1000 : item.start;
    if (
      (local && offset + item.duration > after.clips[to].duration + 0.001) ||
      start + item.duration > totalDuration(after) + 0.001
    )
      return;
    text.push({ ...item, start });
  }
  return { ...after, text: text.sort((a, b) => a.start - b.start) };
}

export function editTimeline(
  timeline: VideoTimeline,
  variant: number,
  index: number,
  text: string,
  catalog: VideoCatalog | null,
): Edit | undefined {
  if (timeline?.continuousReel) return issue('Open this continuous tour in the Reel editor to make changes.');
  const v = timeline?.variants?.[variant];
  if (
    timeline?.version !== 2 ||
    !Array.isArray(v?.clips) ||
    !v.clips.length ||
    !Array.isArray(v.text) ||
    !Array.isArray(v.transitions)
  )
    return issue('Add photos to a video before editing it with Robbie.');
  if (!v.clips[index]) return issue('Select a clip first.');
  const limits = catalog?.limits;
  const clipRange = limits?.clip_seconds ?? { min: 1.5, max: 15 };
  const totalRange = limits?.total_seconds ?? { min: 5, max: 180 };
  const ids = new Set(v.clips.map((c) => c?.id));
  if (
    v.clips.length > (limits?.clips ?? 40) ||
    ids.size !== v.clips.length ||
    v.clips.some(
      (c) =>
        !c?.id ||
        !c.mediaId ||
        !Number.isFinite(c.duration) ||
        c.duration < clipRange.min ||
        c.duration > clipRange.max,
    ) ||
    v.clips.at(-1)?.linkedToNext
  )
    return issue('Check the clips and their timing before making this edit.');

  const duration = totalDuration(v);
  const seams = new Set(v.transitions.map((t) => t?.afterClipId));
  if (
    v.transitions.some((t) => !t || !ids.has(t.afterClipId) || t.afterClipId === v.clips.at(-1).id) ||
    seams.size !== v.transitions.length ||
    v.text.some(
      (t) =>
        !t?.id ||
        !Number.isFinite(t.start) ||
        t.start < 0 ||
        !Number.isFinite(t.duration) ||
        t.duration < 0.5 ||
        t.start + t.duration > duration + 0.001,
    ) ||
    (v.audio && Boolean(v.audio.trackId) === Boolean(v.audio.uploadId))
  )
    return issue('Check the timeline layers before making this edit.');

  const command = text.trim().replace(/^please\s+/i, '');
  const action = command
    .replace(/[.!?]+$/, '')
    .toLowerCase()
    .replace(/\s+/g, ' ');
  function apply(next: TimelineVariant, message: string, focus = index): Edit {
    const length = totalDuration(next);
    if (length < totalRange.min || length > totalRange.max)
      return issue(
        'The video needs to be between ' + totalRange.min + ' and ' + totalRange.max + ' seconds.',
      );
    return {
      timeline: { ...timeline, variants: timeline.variants.map((item, i) => (i === variant ? next : item)) },
      index: focus,
      message,
    };
  }

  const ratio = action.match(
    /^(?:switch|change|set|make)(?: (?:the |this )?(?:format|video|aspect ratio))?(?: to)? (portrait|vertical|9:16|landscape|horizontal|16:9)$/,
  );
  if (ratio) {
    const format = /portrait|vertical|9:16/.test(ratio[1]) ? 'portrait' : 'landscape';
    if (catalog?.formats && !catalog.formats.includes(format)) return issue('This format is unavailable.');
    if (timeline.format === format) return issue('The video is already ' + format + '.');
    return {
      timeline: { ...timeline, format },
      index,
      message:
        'Switched ' + (timeline.variants.length > 1 ? 'all versions' : 'the video') + ' to ' + format + '.',
    };
  }

  const volume = action.match(
    /^(?:set|change|lower|turn down)(?: the)? (?:music|audio)(?: volume)?(?: to)? (\d+)%$/,
  );
  if (
    volume ||
    /^(?:mute (?:the )?(?:music|audio)|turn (?:the )?music off|turn off (?:the )?music)$/.test(action)
  ) {
    if (!v.audio?.trackId && !v.audio?.uploadId) return issue('This video has no audio track.');
    const amount = volume ? Number(volume[1]) : 0;
    if (amount > 100) return issue('Use a volume between 0% and 100%.');
    if (v.audio.volume === amount / 100) return issue('Volume is already at ' + amount + '%.');
    return apply(
      setAudio(v, { volume: amount / 100 }),
      amount ? 'Set volume to ' + amount + '%.' : 'Muted the music.',
    );
  }

  const transitions = action.match(
    /^(?:use|add|apply|set)(?: all)? (fade|crossfade|dissolve|cut|slide|push)(?: transitions?)?(?: between (?:all )?(?:clips|scenes))?$/,
  );
  if (transitions) {
    const type = transitions[1].includes('fade') ? 'dissolve' : transitions[1];
    if (catalog?.transitions && !catalog.transitions.includes(type))
      return issue('This transition is unavailable.');
    const unlinked = v.clips.slice(0, -1).filter((c) => !c.linkedToNext);
    if (!unlinked.length) return issue('Transitions need two unlinked clips.');
    const range = limits?.transition_seconds ?? { min: 0.2, max: 2 };
    const seconds = Math.min(range.max, Math.max(range.min, DEFAULT_TRANSITION.duration));
    const next = unlinked.reduce((cut, c) => setTransition(cut, c.id, type, seconds), v);
    return apply(next, 'Applied ' + type + ' transitions between unlinked clips.');
  }

  const position = action.match(
    /^(?:move|put|place|set) (?:all |the )?(?:captions?|text)(?: to| at| in)? (?:the )?(top|bottom|center|centre|middle|lower left|lower right)$/,
  );
  const serif = /^(?:use|apply) (?:a )?serif(?: font| style)?$/.test(action);
  if (position || serif) {
    if (!v.text.some(caption)) return issue('Add a caption first.');
    const place = position?.[1].replace(/centre|middle/, 'center').replace(' ', '-');
    if (place && catalog?.textPositions && !catalog.textPositions.includes(place))
      return issue('That text position is unavailable.');
    if (serif && catalog?.textStyles && !catalog.textStyles.includes('serif-fade'))
      return issue('The serif style is unavailable.');
    const patch = serif ? { style: 'serif-fade' } : { position: place };
    const text = v.text.map((item) => (caption(item) ? { ...item, ...patch } : item));
    return apply({ ...v, text }, serif ? 'Applied serif captions.' : 'Moved captions to the ' + place + '.');
  }

  const copy = command.match(
    /^(?:change|set|update|add|replace)\s+(?:the\s+|a\s+)?(?:caption|text)(?:\s+(?:for|on|in)\s+(?:scene|clip|shot)\s+(\d+))?(?:\s+(?:to|with|saying)|:)\s+(.+)$/i,
  );
  if (copy) {
    const focus = copy[1] ? Number(copy[1]) - 1 : index;
    const clip = v.clips[focus];
    if (!clip) return issue('Choose an existing scene number.');
    const content = copy[2]
      .trim()
      .replace(/^(?:"(.*)"|“(.*)”|'(.*)')$/, '$1$2$3')
      .trim();
    const max = Math.min(120, limits?.text_chars ?? 120);
    if (!content || content.length > max) return issue('Use a caption of 1 to ' + max + ' characters.');
    const start = clipStarts(v)[focus];
    const items = v.text.filter(
      (item) => caption(item) && item.start >= start && item.start < start + clip.duration,
    );
    if (items.length > 1) return issue('This scene has multiple captions. Choose one in Text.');
    const message = 'Updated the caption on scene ' + (focus + 1) + '.';
    if (items.length) {
      const text = v.text.map((item) => (item === items[0] ? { ...item, content } : item));
      return apply({ ...v, text }, message, focus);
    }
    if (v.text.length >= (limits?.text_items ?? 30))
      return issue('Remove a text layer before adding another.');
    const styles = catalog?.textStyles ?? ['kinetic-rise'];
    const style = styles.includes('kinetic-rise')
      ? 'kinetic-rise'
      : styles.find((style) => caption({ style }));
    const positions = catalog?.textPositions ?? ['bottom'];
    if (!style || !positions.length) return issue('Caption styles are unavailable.');
    const created = addText(v, start, style, content, positions.includes('bottom') ? 'bottom' : positions[0]);
    if (!created.id) return issue('This clip is too short for a caption.');
    return apply(
      updateText(created.variant, created.id, { duration: Math.min(clip.duration, 2.5) }),
      message,
      focus,
    );
  }

  const length = action.match(
    /^(?:make|set|change) (?:(?:this|the|current) )?(?:scene|clip|shot)(?: (\d+))?(?: length)?(?: to)? (\d+(?:\.\d+)?)\s*(?:s|secs?|seconds?)(?: long)?$/,
  );
  const move = action.match(
    /^move (?:(?:this|the|current) )?(?:scene|clip|shot)(?: (\d+))? to (?:the )?(?:(?:position|scene|clip|shot) )?(start|beginning|end|\d+)$/,
  );
  if (length || move) {
    const ref = (length ?? move)[1];
    const from = ref ? Number(ref) - 1 : index;
    if (!v.clips[from]) return issue('Choose an existing scene number.');
    const name = 'Scene ' + (from + 1);
    if (length) {
      const seconds = Number(length[2]);
      if (seconds < clipRange.min || seconds > clipRange.max)
        return issue('Choose a length between ' + clipRange.min + ' and ' + clipRange.max + ' seconds.');
      const next = followClips(
        v,
        setClipDuration(v, v.clips[from].id, seconds, clipRange.min, clipRange.max),
      );
      return next
        ? apply(next, name + ' now lasts ' + seconds + ' seconds.', from)
        : issue('Shorten the caption first so it still fits.');
    }
    const to = move[2] === 'end' ? v.clips.length - 1 : /^\d+$/.test(move[2]) ? Number(move[2]) - 1 : 0;
    if (!v.clips[to]) return issue('Choose an existing scene number.');
    if (to === from) return issue('This scene is already there.');
    const reordered = moveClip(v, from, to);
    if (
      v.clips.some((c, i) => {
        if (!c.linkedToNext) return false;
        const dest = reordered.clips.findIndex((next) => next.id === c.id);
        return !reordered.clips[dest].linkedToNext || reordered.clips[dest + 1]?.id !== v.clips[i + 1].id;
      })
    )
      return issue('Unlink those clips before changing their order.');
    const next = followClips(v, reordered);
    return next
      ? apply(next, 'Moved scene ' + (from + 1) + ' to position ' + (to + 1) + '.', to)
      : issue('Check the caption timing before moving this scene.');
  }
  return undefined;
}
