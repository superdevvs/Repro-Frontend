import type { StudioMediaItem } from '../media';
import type { SocialScene } from './editorModel';
import { ideas, type SocialIdea } from './templateArt';

type Property = Pick<StudioMediaItem, 'address' | 'city' | 'state'>;
const fields = ['kicker', 'headline', 'detail'] as const;

// These are the catalog's actual example fields, not patterns to run against
// arbitrary agent copy. The shoot supplies location, but no price or event data.
function listingFields(property?: Property) {
  const street = property?.address?.trim();
  const city = property?.city?.trim();
  const location = [city, property?.state?.trim()].filter(Boolean).join(', ');
  const address = street || location || 'A closer look';
  const place = location || 'Explore the property';
  const tour = 'Ask for tour times';
  const details = 'Request the listing details';
  const where = [street, city && !street?.toLowerCase().includes(city.toLowerCase()) && city]
    .filter(Boolean).join(', ') || location || details;

  // The same field can be a headline on one design and a label on another.
  // Keep each template's intended subject and leave unrelated creative copy alone.
  const copy: Record<string, string> = {
    '18 willow lane': address,
    '18 willow lane, bethesda': where,
    '18 willow lane / bethesda, md': where,
    '18 willow lane / bethesda': where,
    '18 willow lane • bethesda, md': where,
    '18 willow lane / book a tour': street ? street + ' / Book a tour' : tour,
    'inside willow lane': street ? 'Inside ' + street : 'Inside the home',
    'step inside 18 willow lane': street ? 'Step inside ' + street : 'Step inside',
    'an update on 18 willow lane': street ? 'An update on ' + street : 'A property update',
    'thank you for touring willow lane': 'Thank you for touring the home',
    'bethesda, md': place,
    'bethesda, maryland': place,
    'bethesda picks': city ? city + ' picks' : 'Local picks',
    'around bethesda': city ? 'Around ' + city : 'Around town',
    'bethesda notes': city ? city + ' notes' : 'Local notes',
    'new to bethesda?': city ? 'New to ' + city + '?' : 'New to the area?',
    'sold in bethesda': city ? 'Sold in ' + city : 'Just sold',
    'the dining room / bethesda': city ? 'The dining room / ' + city : 'The dining room',
    'bethesda, md / $1,285,000': location || details,
    'bethesda, md / 3,240 sq ft': location || details,
    '18 willow lane / $1,285,000': street || details,
    'now offered at': 'Listing price',
    '$1,285,000': 'Ask for pricing',
    'offered at $1,285,000': 'Request the price and details',
    '4 beds / 3.5 baths / 3,240 ft²': where,
    '4 bedrooms / 3,240 sq ft': where,
    '4 beds • 3.5 baths': 'Property details',
    '4 beds • 3.5 baths • 3,240 sq ft': details,
    '3,240 sq ft across the home': 'Explore the layout',
    '4 bedrooms': 'The bedrooms',
    'four bedrooms': 'See the floor plan',
    '3.5 baths': 'The bathrooms',
    'one of four bedrooms': 'A look inside the bedroom',
    '3.5 baths across the home': 'A closer look at the finishes',
    'reply to see all four bedrooms.': 'Reply to see the bedrooms.',
    'saturday, jan 16': 'You’re invited',
    'sunday, 1–3 pm': 'Open house',
    '12–2 pm / 18 willow lane': street || tour,
    'sat 12–2 pm / 18 willow lane': street || tour,
    'friday / 5–7 pm': tour,
    'sunday / 10 am–noon': tour,
    'today / doors close at 2 pm': tour,
    'friday at 6 pm / rsvp': 'RSVP for details',
    'bethesda, md • sat jan 16, 12–2 pm': location || tour,
    'open house today': 'Open house',
    'open house • today': 'Open house',
    '18 willow lane • noon to 2 pm': street || tour,
    '18 willow lane • until 2 pm': street || tour,
    'saturday tour': 'Open house',
    'coffee at noon': 'Coffee and a tour',
    'stay for a tour until 2 pm.': tour,
    'saturday • noon to 2 pm': tour,
    'saturday • 12–2 pm': 'Open house',
    'sat open house': 'Open house',
    'tour the terrace from noon to 2.': 'Ask about a terrace tour.',
    'coming friday': 'Coming soon',
    'this weekend': 'You’re invited',
    'new this week': 'First look',
    'review on friday': 'Offer review',
    'private previews this week': 'Ask about a private preview',
    'full tour coming this friday': 'Request the full tour',
    'private tours open this week': 'Ask about private tours',
    'book a return visit this week': 'Book a return visit',
    'ask for a tour before friday': 'Ask about a tour',
    'come sit on the porch saturday': 'Come sit on the porch',
    'see the dining room this weekend': 'See the dining room',
    'reed & co.': 'Real estate',
    'morgan reed': 'Meet your agent',
    'your bethesda listing contact': city ? 'Your listing contact in ' + city : 'Your listing contact',
    'ask morgan': 'Ask an agent',
    'send morgan your first impression': 'Send me your first impression',
    'tour with morgan': 'Tour with me',
    '(301) 555-0184 / reed & co.': 'Message me for a tour',
    'morgan reed / (301) 555-0184': 'Message me with your questions',
    'ask morgan for a private tour': 'Ask me for a private tour',
    'contact morgan reed for timing': 'Contact me for timing',
    'an update from morgan reed': 'An update from your agent',
    'a note from morgan': 'A note from your agent',
    'ask morgan for the next room': 'Ask to see the next room',
    'come say hello to morgan': 'Come say hello',
    'contact morgan for details': 'Contact me for details',
    'from morgan reed': 'From your agent',
  };
  return (value: string) => {
    const key = value.toLowerCase().replace(/\s+/g, ' ').trim();
    return Object.prototype.hasOwnProperty.call(copy, key) ? copy[key] : value;
  };
}

function sampleOrigin(scene: SocialScene, title?: string) {
  const { sample, samplePage } = scene.art ?? {};
  if (!sample || scene.media) return;
  const idea = ideas.find((i) => samplePage ? i.id === samplePage.idea : i.title === title);
  if (!idea) return;
  // Legacy drafts have no page reference. Avoid guessing if the photo was reused.
  const matches = samplePage ? [idea.pages[samplePage.index]] : idea.pages.filter((p) => p.asset === sample);
  if (matches.length === 1 && matches[0]?.asset === sample) return { idea, page: matches[0] };
}

export function sampleDraftTitle(title: string, scenes: SocialScene[], property?: Property) {
  for (const scene of scenes) {
    const origin = sampleOrigin(scene, title);
    if (origin?.idea.title === title) return listingIdea(origin.idea, property).title;
  }
  return title;
}

export function listingIdea(idea: SocialIdea, property?: Property): SocialIdea {
  const fill = listingFields(property);
  const label = /willow|bethesda|morgan|saturday|today/i.test(idea.title) ? idea.group : idea.title;
  const address = property?.address?.trim() || property?.city?.trim();
  return {
    ...idea,
    title: [address, label].filter(Boolean).join(' · ').slice(0, 160),
    pages: idea.pages.map((page) => ({
      ...page,
      kicker: fill(page.kicker),
      headline: fill(page.headline),
      detail: fill(page.detail),
    })),
  };
}

// A user may open sample art before choosing photos. Only replace untouched,
// unlocked template fields. Match their original role even after restacking.
export function fillSampleScenes(scenes: SocialScene[], property?: Property, title?: string) {
  if (!scenes.some((scene) => scene.art?.sample)) return scenes;
  const fill = listingFields(property);
  return scenes.map((scene) => {
    const { textLayerIds } = scene.art ?? {};
    const origin = sampleOrigin(scene, title);
    if (!origin || !textLayerIds?.length || !scene.layers) return scene;
    const layers = scene.layers.map((layer) => {
      if (layer.locked || !layer.text || layer.kind !== 'text') return layer;
      const field = fields[textLayerIds.indexOf(layer.id)];
      if (!field) return layer;
      const value = origin.page[field];
      if ((field === 'kicker' ? value.toUpperCase() : value) !== layer.text) return layer;
      const text = fill(layer.text);
      return text === layer.text ? layer : { ...layer, text: field === 'kicker' ? text.toUpperCase() : text };
    });
    return { ...scene, layers };
  });
}
