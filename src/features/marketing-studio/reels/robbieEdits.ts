import { minimumShot, validRecipe, type Recipe, type Shot } from './reelModel';

export type ReelEdit = { recipe: Recipe; index: number; message: string } | { error: string };

const ordinals = [
  'first',
  'second',
  'third',
  'fourth',
  'fifth',
  'sixth',
  'seventh',
  'eighth',
  'ninth',
  'tenth',
  'eleventh',
  'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth',
];

// Read the scene reference only in the instruction, never in literal caption text.
// Positions are one-based until we cross the editor boundary.
function references(command: string, current: number, count: number) {
  return command
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/\b(?:scenes|shots|clips) (\d+) (?:and|with|&) (\d+)\b/g, '@$1 and @$2')
    .replace(/\b(?:all|every|each) (?:scenes?|shots?|clips?)\b/g, '@all')
    .replace(/\b(?:the )?(?:this|current|selected) (?:scene|shot|clip)\b/g, '@' + (current + 1))
    .replace(/\b(?:the )?(\w+) (scene|shot|clip|caption)\b/g, (match, word, noun) => {
      const position =
        word === 'last' || word === 'closing' ? count : word === 'opening' ? 1 : ordinals.indexOf(word) + 1;
      return position ? '@' + position + (noun === 'caption' ? ' caption' : '') : match;
    })
    .replace(/\b(?:scene|shot|clip) #?(\d+)\b/g, '@$1');
}

function scoped(instruction: string, current: number, count: number) {
  const command = references(instruction, current, count);
  const target = command.match(/(?:\b(?:in|on|for|of|to) )?@(\d+|all)\b/);
  const all = target?.[1] === 'all';
  const at = target && !all ? Number(target[1]) - 1 : current;
  const action = target ? command.replace(target[0], '').replace(/\s+/g, ' ').trim() : command;
  return { at, all, action, targeted: !!target };
}

function literal(value: string) {
  const quoted = value.match(/^(?:"([^"]*)"|'([^']*)'|“([^”]*)”|‘([^’]*)’)$/s);
  if (quoted) return quoted.slice(1).find((part) => part !== undefined);
  // Do not turn a second instruction into on-screen copy.
  if (
    /^["“‘]|(?:\band\b|\bthen\b|[,;])\s+(?:then\s+)?(?:set|change|move|mute|add|remove|use|make|hide|show|swap|zoom|turn)\b/i.test(
      value,
    )
  )
    return;
  return value;
}

function reorder(r: Recipe, index: number, command: string) {
  const swap = command.match(/^swap @(\d+) (?:and|with) @?(\d+)$/);
  const move = command.match(
    /^(?:move|put) @(\d+) (?:to |at )?(?:the )?(start|beginning|end|first|last|@?\d+)$/,
  );
  if (!swap && !move) return;
  const [, from, to] = swap || move;
  const a = Number(from) - 1;
  const b = /^(end|last)$/.test(to)
    ? r.shots.length - 1
    : /^(start|beginning|first)$/.test(to)
      ? 0
      : Number(to.replace('@', '')) - 1;
  const shots = r.shots.slice();
  if (!shots[a] || !shots[b]) return { error: 'Choose a scene from 1 to ' + shots.length + '.' };
  if (a === b) return { error: 'That scene is already in this position.' };
  if (swap) [shots[a], shots[b]] = [shots[b], shots[a]];
  else shots.splice(b, 0, shots.splice(a, 1)[0]);
  return {
    recipe: { ...r, shots },
    index: swap && index === b ? a : b,
    message: swap
      ? 'Swapped scenes ' + (a + 1) + ' and ' + (b + 1) + '.'
      : 'Moved scene ' + (a + 1) + ' to position ' + (b + 1) + '.',
  };
}

// Match a complete, reversible operation. Broader creative requests go to the planner.
export function editReel(recipe: Recipe, index: number, text: string): ReelEdit | undefined {
  if (!recipe.shots[index]) return { error: 'Select a scene to edit.' };
  const raw = text
    .trim()
    .replace(/^(?:(?:could|can|would) you )?(?:please )?/i, '')
    .trim();
  if (!raw) return;
  const shots = recipe.shots;
  const noScene = { error: 'Choose a scene from 1 to ' + shots.length + '.' };
  function apply(changes: Partial<Recipe>, message: string, at = index): ReelEdit {
    const next = { ...recipe, ...changes };
    if (!validRecipe(next)) return { error: 'Check the scene settings before applying that change.' };
    return { recipe: next, index: at, message };
  }

  // Quoted copy can contain punctuation, line breaks and even other edit commands.
  const caption = raw.match(/^(.+?)(?:\s+(?:to(?: say| read)?|with|as|say|read)\s+|\s*:\s*)([\s\S]+)$/i);
  if (caption && !caption[1].includes('@')) {
    const { action, at, all } = scoped(caption[1], index, shots.length);
    if (
      !all &&
      /^(?:(?:set|replace|change|update|make|edit|add) )?(?:the )?(?:caption|on[- ]screen text|text|hook|opening line|closing line)$/.test(
        action,
      )
    ) {
      const target = /hook|opening/.test(action) ? 0 : /closing/.test(action) ? shots.length - 1 : at;
      if (!shots[target]) return noScene;
      const line = literal(caption[2]);
      if (line === undefined) return;
      if (!line.trim() || line.length > 100) return { error: 'Use a caption between 1 and 100 characters.' };
      return apply(
        {
          shots: shots.map((s, i) => (i === target ? { ...s, line } : s)),
          ...(recipe.showText === false && { showText: true }),
        },
        'Updated the caption in scene ' + (target + 1) + '.',
        target,
      );
    }
  }
  if (raw.includes('@')) return;
  const plain = raw.replace(/[.!?]+$/, '').trim();
  const order = reorder(recipe, index, references(plain, index, shots.length));
  if (order) return order;
  const { action, at, all, targeted } = scoped(plain, index, shots.length);
  if (!shots[at]) return noScene;
  const subject = all ? 'all scenes' : 'scene ' + (at + 1);
  function change(patch: Partial<Shot>, message: string, every = all) {
    return apply({ shots: shots.map((s, i) => (every || i === at ? { ...s, ...patch } : s)) }, message, at);
  }

  if (!targeted) {
    const position = action.match(
      /^(?:move|put|set|place|position) (?:the |all )?(?:captions?|text|on[- ]screen text) (?:to|at|in) (?:the )?(top|centre|center|middle|bottom|lower third)$/,
    );
    if (position) {
      const placement = position[1] === 'top' ? 'top' : /bottom|lower/.test(position[1]) ? 'lower' : 'center';
      return apply(
        { placement },
        'Moved captions to the ' + (placement === 'lower' ? 'lower third' : placement) + '.',
      );
    }
    const font = action.match(
      /^(?:(?:set|change) (?:the )?(?:caption |text )?font to |(?:use|switch to) (?:a |the )?|make (?:the |all )?(?:captions|text) )(serif|editorial|bold|clean)(?: (?:font|typeface|captions?|text))?$/,
    );
    if (font)
      return apply(
        { font: font[1] === 'editorial' ? 'serif' : (font[1] as Recipe['font']) },
        'Changed the caption font to ' + font[1] + '.',
      );
    const captions = action.match(
      /^(show|hide|turn on|turn off) (?:the |all )?(?:captions|text|on[- ]screen text)$/,
    );
    if (captions) {
      const showText = /show|on/.test(captions[1]);
      return apply({ showText }, showText ? 'Showing all captions.' : 'Hid all captions.');
    }
    const accent = action.match(/^(?:set|change) (?:the )?accent(?: colou?r)? to (#[a-f0-9]{6})$/);
    if (accent) return apply({ accent: accent[1] }, 'Updated the accent color.');
    if (/^(?:mute (?:the )?music|turn (?:the )?music off|turn off (?:the )?music|music off)$/.test(action))
      return apply({ volume: 0 }, 'Muted the music. Clip audio is unchanged.');
    const volume = action.match(
      /^(?:set |change |lower |raise )?(?:the )?(?:background )?music(?: volume)? (?:to )?(\d+(?:\.\d+)?)%$/,
    );
    if (volume || /^(?:unmute (?:the )?music|turn (?:the )?music on|music on)$/.test(action)) {
      const level = volume ? Number(volume[1]) : 72;
      if (level > 100) return { error: 'Choose a music volume from 0% to 100%.' };
      if (level && recipe.sound === 'off')
        return { error: 'Choose a score in Music before raising the volume.' };
      return apply({ volume: level / 100 }, 'Set music volume to ' + level + '%.');
    }
  }

  if (!all && /^(?:clear|remove|delete) (?:the |this )?(?:caption|on[- ]screen text)$/.test(action))
    return change({ line: '' }, 'Cleared the caption in ' + subject + '.');
  const transition = action.match(
    /^(?:(?:set|change) (?:the |all )?transitions? to (cut|fade|dissolve|wipe|flash|push|snap|split)|(?:use|add|apply) (?:a |the )?(cut|fade|dissolve|wipe|flash|push|snap|split) transitions?)$/,
  );
  if (transition) {
    const name = transition[1] || transition[2];
    const fx = name === 'dissolve' ? 'fade' : (name as Shot['fx']);
    const every = all || (!targeted && /\btransitions\b/.test(action));
    return change({ fx }, 'Applied ' + fx + ' to ' + (every ? 'all scenes' : subject) + '.', every);
  }
  const duration = action.match(
    /^(?:(?:set|change) (?:the )?(?:duration|length)(?: to)? |(?:make|set)(?: it| this)? (?:to )?|(?:duration|length) )(\d+(?:\.\d+)?)\s*(?:s|secs?|seconds?)(?: long)?$/,
  );
  if (duration) {
    const sec = Number(duration[1]);
    if (sec < minimumShot(recipe) || sec > 15) return { error: 'Choose a scene length from ' + minimumShot(recipe) + ' to 15 seconds.' };
    return change({ sec }, 'Set ' + subject + ' to ' + sec + (sec === 1 ? ' second.' : ' seconds.'));
  }
  const speed = action.match(
    /^(?:(?:set|change) (?:the )?(?:playback )?speed(?: to)? |(?:speed up|slow down|play|make) (?:to |at )?)(\d+(?:\.\d+)?)\s*[x×]$/,
  );
  if (speed) {
    const rate = Number(speed[1]);
    if (rate < 0.25 || rate > 4) return { error: 'Choose a speed from 0.25× to 4×.' };
    return change({ speed: rate }, 'Set playback to ' + rate + '× for ' + subject + '.');
  }
  const zoom = action.match(/^(?:set )?zoom (in|out|to)(?: by)? (\d+(?:\.\d+)?)%$/);
  if (zoom) {
    const delta = Number(zoom[2]);
    const values = shots.map(
      (s) =>
        (zoom[1] === 'to' ? delta : Math.round((s.zoom ?? 1) * 100) + (zoom[1] === 'in' ? delta : -delta)) /
        100,
    );
    if (values.some((n, i) => (all || i === at) && (n < 1 || n > 2.5)))
      return { error: 'Keep frame zoom between 100% and 250%.' };
    return apply(
      { shots: shots.map((s, i) => (all || i === at ? { ...s, zoom: values[i] } : s)) },
      'Updated zoom for ' + subject + '.',
      at,
    );
  }
  if (/^reset (?:the )?(?:framing|zoom|crop)$/.test(action))
    return change({ zoom: 1, focalX: 0.5, focalY: 0.5 }, 'Reset framing for ' + subject + '.');
  const focus = action.match(
    /^(?:focus|frame|pan) (?:on |to )?(?:the )?(left|right|top|bottom|center|centre)$/,
  );
  if (focus) {
    const side = focus[1];
    const patch =
      side === 'left' || side === 'right'
        ? { focalX: side === 'left' ? 0 : 1 }
        : side === 'top' || side === 'bottom'
          ? { focalY: side === 'top' ? 0 : 1 }
          : { focalX: 0.5, focalY: 0.5 };
    return change(patch, 'Set the focus to the ' + side + ' for ' + subject + '.');
  }
  const clip = action.match(
    /^(?:set |change )?(?:the )?(?:clip |original |source )?audio(?: volume)? (?:to )?(\d+(?:\.\d+)?)%$/,
  );
  const mute = action.match(/^(mute|unmute) (?:the )?(?:clip|clip audio|original audio|source audio|audio)$/);
  if (clip || mute || (targeted && /^(?:mute|unmute)$/.test(action))) {
    const level = clip ? Number(clip[1]) : action.startsWith('unmute') ? 100 : 0;
    if (level > 100) return { error: 'Choose a clip volume from 0% to 100%.' };
    if (all ? shots.every((s) => !s.source) : !shots[at].source)
      return { error: 'Choose a scene with your own footage to change clip audio.' };
    return apply(
      { shots: shots.map((s, i) => ((all || i === at) && s.source && !s.photo ? { ...s, clipVolume: level / 100 } : s)) },
      'Set clip audio to ' + level + '% for ' + subject + '.',
      at,
    );
  }
}
