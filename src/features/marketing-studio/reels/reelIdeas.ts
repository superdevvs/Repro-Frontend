import { allVerticalCards, approvedLoop, beatTour, verticalById } from './verticals';
import { showcasePoster, storyboardFrame } from './reelShowcaseMedia';
import { photoRoom } from './takePhotos';

export type ReelIdea = { name: string; hook: string; payoff: string; cover: string; templateId: number; named?: boolean; loop?: boolean };
type Concept = [number, string, string, string];

// These are creative starting points. Never claim a particular room, adjacency or daylight
// from looking at a photo. Only editor labels and media filenames are available at this step.
export function reelIdeas(brief: string, names: string[], currentLoop?: number) {
  const labels: Record<string, string> = {
    facade: 'front exterior', rear: 'backyard', living: 'living room', dining: 'dining room', bath: 'bathroom',
  };
  const rooms = [...new Set(names.map(photoRoom).filter((room) => room && room !== 'dusk' && room !== 'aerial'))]
    .map((room) => labels[room] || room);
  const destination = rooms.find((room) => room === 'backyard') || rooms.at(-1);
  const kitchen = rooms.find((room) => /kitchen/i.test(room));
  const finish = destination ? 'the ' + destination.toLowerCase() : 'the final view';
  const hero = brief.match(/\b(?:follow|track|showcase|feature|center on|focus on|highlight) (?:the |a |an |my )?([^.!?,;\n]{2,48}?)(?:\s+(?:from|as|through|to|in|who|with|and|at|along|inside|across|into)\b|[.!?,;\n]|$)/i)?.[1]?.trim();
  const cat = /\b(cat|kitten|tabby)\b/i.test(brief);
  const pet = cat ? 'cat' : 'dog';
  const petName = brief.match(/\b(?:called|named)\s+([\p{L}’-]{2,20})/iu)?.[1] ||
    (/\bmilo\b/i.test(brief) || /\b(golden retriever|puppy)\b/i.test(brief) ? 'Milo' : 'The ' + (cat ? 'Cat' : 'Dog'));
  const steady = /\b(continuous|one[ -](take|shot)|unbroken|no (cuts|transitions)|single (take|shot))\b/i.test(brief);
  const ideas: Concept[] = [];
  const dog = !cat && /\b(dog|pet|puppy|milo|retriever|pup|corgi|poodle)\b/i.test(brief);
  const gus = /\b(gus|crocodile|alligator|pool rules)\b/i.test(brief);
  if (gus) {
    ideas.push(
      [5, 'Pool Rules', 'Gus has 30 seconds to sell you this house.',
        'The lifelike crocodile looks back to see if we are following. Show the connected rooms before his swim if the property has a verified pool.'],
      [5, 'The Nap Test', 'We let Gus pick his nap spot.',
        'He rests his chin on the sofa, then keeps moving. His favorite bed is the water if the tour includes a pool.'],
      [5, 'Wait for Me', 'Our guide keeps checking on us.',
        'Follow a gentle crocodile at knee height. At the final view he turns to meet our eyes and waits.'],
    );
  } else if (cat || dog) {
    ideas.push(
      [cat ? 4 : 3, petName + ' Gets a Vote', 'We let our ' + pet + ' pick the house.',
        destination === 'backyard' ? 'Stay at paw height. The tail starts wagging the moment the yard comes into view.'
          : 'Follow at paw height. Let the last turn reveal why the ' + pet + ' chose ' + finish + '.'],
      [15, 'The Last Ray', 'Who gets the warmest spot?',
        'Stay just behind the same ' + pet + ' until a patch of light becomes a nap spot.'],
      [cat ? 4 : 9, 'A Sunday on Pause', 'Only the ' + pet + ' knows it’s Sunday.',
        'Start in a hush. Build to a sprint, then hold as the ' + pet + ' looks back at us.'],
    );
  } else if (/\b(golden|sunrise|sunset|twilight|light|dusk|sunlight|golden-hour)\b/i.test(brief)) {
    ideas.push(
      [15, 'The Last Ray', 'Can we catch the last of it?',
        'Trace one low beam and long, warm shadows all the way to ' + finish + '.'],
      [26, 'Lights On', 'The day has one more surprise.',
        'Trade the last amber reflection for a warm interior glow, holding the same sightline.'],
      [22, 'Afterglow', 'Which view would keep you up?',
        'Follow reflected light, then widen until the whole setting fills the frame.'],
    );
  } else if (/\b(frozen|freeze|pause|still|time|rewind|slow motion)\b/i.test(brief)) {
    ideas.push(
      [14, 'A Sunday on Pause', 'Did you see that move?',
        'Glide past a suspended moment. Bring it back to life on the last beat.'],
      [27, 'One Second Early', 'Everyone’s about to arrive.',
        'A tiny sound grows louder through the tour. End with a knock from out of frame.'],
      [27, 'The Longest Minute', 'What if we stayed right here?',
        'Slow the camera with every step until time seems to stop at ' + finish + '.'],
    );
  } else if (/\b(makeover|empty|decorate|staging|stage|furniture|before|renovat\w*)\b/i.test(brief)) {
    ideas.push(
      [24, 'Room to Imagine', 'What would you put here?',
        'Reveal one styling choice at a time. Finish wide with the original walls and windows intact.'],
      [24, 'A Table for Two', 'Who would you invite first?',
        'Follow a color through the space, then land on a pair of place settings.'],
      [28, 'One Small Change', 'Watch the corner of the frame.',
        'Hold the architecture still. Let a single accent transform the mood.'],
    );
  } else {
    const fast = /\b(fast|quick|fpv|drone|speed|race|fly)\b/i.test(brief);
    const detail = /\b(design|detail|texture|luxury|finishes)\b/i.test(brief);
    const food = kitchen && /\b(kitchen|cook\w*|dinner|breakfast|host\w*)\b/i.test(brief);
    ideas.push(
      fast
        ? [25, 'Beat the Clock', 'How far can we get in one breath?',
            'Build speed through each new view, then brake gently at ' + finish + '.']
        : food
          ? [28, 'The Dinner Test', 'Where would everyone gather?',
              'Begin at the kitchen counter. Trace the path of a dinner guest and leave room for one more.']
          : [27, 'The First Five Steps', 'How soon do you know it’s home?',
              'Walk the available route at eye level. Save the widest look at ' + finish + ' for last.'],
      [28, 'Look Closer', 'Did you catch the detail?',
        'Start inches from a finish. Pull away until we see where it belongs.'],
      [fast ? 17 : 24, 'The Other Way In', 'Wait for the view behind you.',
        'Keep moving forward. Make one slow turn at the end to reveal a new sightline.'],
    );
    if (detail && !fast && !food) ideas.unshift(ideas.splice(1, 1)[0]);
    if (hero && !food) {
      ideas[0][3] = 'Open on ' + hero + '. Keep that thread in view all the way to ' + finish + '.';
      ideas[1][3] = 'Hint at ' + hero + ' with a close-up. Pull away slowly to reveal the whole setting.';
      ideas[2][3] = 'Pass ' + hero + ' on the way in. Turn back for a surprise from the opposite angle.';
    }
  }
  const route = rooms.join(' → ');
  // A story is selectable before a film exists. Prefer the longest matching
  // title over a shorter one, including the original classic editor IDs.
  const normalize = (value: string) => ' ' + value.toLowerCase().replace(/[’']/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
  const words = normalize(brief);
  const noLoop = /\b(?:non|no|without|avoid|dont|do not|not) (?:a |the )?(?:seamless )?loop(?:ing|s)?\b/.test(words);
  const wantsLoop = !noLoop && /\b(?:loop(?:ing|ed|s)?|return to the (?:first|opening) (?:frame|shot|photo))\b/.test(words);
  const title = allVerticalCards
    .filter((c) => words.includes(normalize(c.recipe.name)))
    .sort((a,b) => b.recipe.name.length - a.recipe.name.length)[0];
  const edition = !title && allVerticalCards.find((c) => {
    const loop = approvedLoop(c.recipe.id);
    return loop && words.includes(normalize(loop.title));
  });
  const exact = title || edition || allVerticalCards.find((c) => c.host && words.includes(normalize(c.host)))
    || (wantsLoop && !dog && !cat && !gus && currentLoop && approvedLoop(currentLoop) && verticalById.get(currentLoop));
  if (exact) {
    ideas[0] = [exact.recipe.id - 1000, edition ? approvedLoop(exact.recipe.id).title : exact.recipe.name, exact.recipe.shots[0].line, exact.recipe.brief];
  }
  return {
    route,
    ideas: ideas.map(([id, name, hook, payoff], i): ReelIdea => {
      const templateId = exact && !i ? exact.recipe.id : gus ? 1005 : dog ? 1003 : cat ? 1004 : 1000 + id;
      const loop = !noLoop && (wantsLoop || (!i && (title || edition))) && approvedLoop(templateId);
      return {
        templateId,
        ...(exact && !i ? { named: true } : {}),
        ...(loop ? { loop: true } : {}),
        name, hook, payoff,
        cover: (exact && !i ? showcasePoster(exact.recipe.id) ?? exact.cover : dog && !gus ? storyboardFrame(1003, [0, 5, 7][i]) : showcasePoster(1000 + id))
          || verticalById.get(1000 + id).cover,
      };
    }),
    steady,
  };
}

export function asksForMontage(brief: string, choice: ReelIdea) {
  if (choice.templateId === beatTour.recipe.id) return true;
  // A title such as "A Cut on Every Leaf" is a name, not an editing request.
  const withoutTitle = choice.named ? brief.toLowerCase().replace(choice.name.toLowerCase(), '') : brief;
  return /\b(cuts?|montage|transitions?)\b/i.test(withoutTitle.replace(/\b(?:no|without)\s+(?:cuts?|transitions?)\b/ig, ''));
}

export function reelDirection(idea: ReelIdea, route: string, steady: boolean, source: string, loop = false) {
  const template = (idea.named || loop) && verticalById.get(idea.templateId);
  const reference = template && [
    'Use the following story as a reference. Adapt the route to the supplied property and the requested changes. Preserve its hook and payoff.',
    template.propertyCheck,
    ...template.recipe.shots.map((s,i) => (i+1) + '. ' + s.room + ' — ' + s.motion),
  ].join(' ');
  return [
    '9:16 vertical. Selected story: ' + idea.name + '. Opening idea: ' + idea.hook + ' Payoff: ' + idea.payoff,
    'Honor the specific user brief and any custom opening or closing first. One short caption per beat. End with an invitation or a loop.',
    source === 'photos'
      ? 'Photos are references for motion. Use the supplied indices. Cover as many distinct rooms as time allows. Never claim unverified amenities.'
      : source === 'sample'
        ? 'Use sample effects only as motion references, not as property facts.'
        : 'Only use the available footage. Preserve the order of the walkthrough and real action.',
    route ? 'Available room labels in source order: ' + route.slice(0, 500) + '.' : '',
    template ? 'Keep real openings and adjacency. A route can revisit an earlier room.' :
      'Where supported, start wide outside the front, move through interiors, finish in the backyard. Never invent a connection or room.',
    'Keep subject identity, scale, lighting, camera height and travel direction consistent. Describe clear physical motion and an end position in each beat. No warping, new doors, or pasted text.',
    steady ? 'Plan one continuous take split into editing beats. Maintain motion and camera direction through each boundary, without cuts or transitions.' : '',
    reference || '',
  ].filter(Boolean).join(' ').slice(0, 3800);
}
