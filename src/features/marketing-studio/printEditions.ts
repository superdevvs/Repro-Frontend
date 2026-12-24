const letter = [8.5, 11] as const;
const postcard = [6, 4] as const;
const west = 'hero-after',
  evening = 'workflow-twilight',
  day = 'hero-before',
  living = 'workflow-photo-enhancement',
  tour = 'workflow-listing-video';
const flyer = (title: string, photo: string, ink: string, headline: string, serif = true) =>
  ({ title, kind: 'Flyer', size: letter, sides: 1, photo, ink, headline, serif }) as const;
const mailer = (title: string, photo: string, ink: string, headline: string, serif = true) =>
  ({ title, kind: 'Postcard', size: postcard, sides: 2, photo, ink, headline, serif }) as const;

// Original compositions. The same keys drive previews, editable projects and export.
export const printEditions = {
  folio: flyer('The private showing', west, '#173d38', 'Private showing'),
  sunrise: flyer('Sunday preview', living, '#924934', 'Open house', false),
  evening: flyer('After sunset', evening, '#182339', 'Evening tour'),
  frame: flyer('Gallery collection', tour, '#42342f', 'Exclusive listing'),
  terrace: flyer('On the market', day, '#394c37', 'Now available', false),
  monochrome: flyer('The address', west, '#191e23', 'Just listed', false),
  square: flyer('Inside the home', living, '#755338', 'Take a tour'),
  margin: flyer('The weekend edit', evening, '#5d2933', 'This weekend'),
  corner: flyer('An invitation', tour, '#143b58', 'By appointment', false),
  ribbon: mailer('A personal invitation', west, '#134434', 'You’re invited'),
  border: mailer('First look', living, '#532935', 'Coming soon'),
  note: mailer('The neighborhood note', day, '#273f51', 'Just listed', false),
  dusk: mailer('Twilight showing', evening, '#142534', 'Evening tour'),
  reveal: mailer('The grand opening', west, '#9b452a', 'Open house'),
  update: mailer('New price', tour, '#0e5553', 'Price update', false),
  opening: mailer('Open this Sunday', living, '#514538', 'Sunday tour'),
  weekend: mailer('The weekend tour', day, '#394c37', 'Open house', false),
  invitation: mailer('Private access', evening, '#47324e', 'By invitation'),
  estate: mailer('Estate collection', tour, '#222526', 'Available now'),
};
export type PrintEdition = keyof typeof printEditions;
