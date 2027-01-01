import type { EmailTemplateSection } from '@/types/emailTemplateWorkspace';
import { newSection } from './emailWorkspaceModel';

const imageRoot = 'https://reprodashboard.com/images/email/new-year-2027';

export const newYearLetters = [
  {
    id: 'new-year-2027-clients',
    audience: 'clients',
    name: 'New Year 2027 · Clients',
    description: 'A handwritten thank-you with a Holiday lights comparison and a free preview.',
    subject: 'A New Year’s note from Jay at R/E Pro Photos',
    preheader: 'A thank-you and a free Holiday lights preview for your listing through January 6.',
    paragraphs: [
      'Thank you for trusting us to photograph your listings this past year. I hope 2027 brings you and your family good health and plenty to celebrate.',
    ],
    postscript: 'P.S. Try a free **Holiday lights** preview on your own photo in Marketing Studio through January 6.',
  },
  {
    id: 'new-year-2027-photographers',
    audience: 'photographers',
    name: 'New Year 2027 · Photographers',
    description: 'Jay thanks the photographers for the care they bring to every home.',
    subject: 'Thank you for the care behind every photo',
    preheader: 'A New Year’s note from Jay to the photographers who made 2026 possible.',
    paragraphs: [
      'Sometimes it’s straightening a chair. Sometimes it’s waiting a few extra minutes for the light to hit the front porch. Those little choices show up in the photos, and our clients notice.',
      'Thank you for the care you bring to every home and for making the people who welcome us in feel at ease.',
      'I hope you get some well-earned rest and time with the people you love. I can’t wait to see what you capture in 2027.',
    ],
    postscript: '',
  },
  {
    id: 'new-year-2027-sales-reps',
    audience: 'sales-reps',
    name: 'New Year 2027 · Sales reps',
    description: 'A personal thank-you and a way to show clients virtual staging.',
    subject: 'Thank you for earning our clients’ trust',
    preheader: 'A New Year’s note from Jay and an idea for your next client conversation.',
    paragraphs: [
      'Before a photographer walks through the front door, you’ve already taken the time to listen to an agent, answer a question or follow up on a referral.',
      'Thank you for turning first bookings into lasting relationships and keeping our photographers busy.',
      'I’m looking forward to working with you in 2027. Wishing you and your family a happy, healthy New Year.',
    ],
    postscript: 'P.S. Next time an agent asks how an empty room could look furnished, show them a free virtual staging preview in Marketing Studio using their own listing photo.',
  },
] as const;

function note(body: string): EmailTemplateSection {
  return { ...newSection('text'), body, styles: { handwriting: 'natural' }, spacing: 16 };
}

function photo(file: string, alt: string, caption: string): EmailTemplateSection {
  return {
    ...newSection('image'), image_url: `${imageRoot}/${file}`, alt, caption, alignment: 'center', spacing: 8,
    styles: { handwriting: 'natural', radius: 4 },
  };
}

export function newYearSections(letter: typeof newYearLetters[number]): EmailTemplateSection[] {
  const sections: EmailTemplateSection[] = [
    {
      ...newSection('image'), image_url: `${imageRoot}/new-year.jpg`, alignment: 'center', spacing: 24,
      alt: 'Happy New Year 2027! A home lit up for the holidays beneath fireworks.', styles: { radius: 0 },
    },
    { ...note(letter.paragraphs.join('\n\n')), eyebrow: 'January 1, 2027', heading: 'Hi {{recipient_first_name}},' },
    { ...note('With gratitude,'), spacing: 8 },
    {
      ...newSection('signature'), heading: 'Jay Snap', body: 'Founder & CEO · R/E Pro Photos',
      styles: { handwriting: 'natural' },
    },
  ];
  if (letter.postscript) {
    sections.push({ ...newSection('divider'), spacing: 16 }, note(letter.postscript));
  }
  if (letter.audience === 'clients') {
    sections.push(
      {
        ...newSection('columns'), spacing: 8,
        columns: [
          [photo('original.jpg', 'A white house in daylight', 'Original')],
          [photo('holiday.jpg', 'The same house with holiday lights, a wreath and snow at dusk', 'Holiday lights')],
        ],
      },
      {
        ...newSection('button'), alignment: 'center', spacing: 16,
        heading: 'Preview my photo for free →', url: 'https://reprodashboard.com/marketing-studio/listing',
      },
      {
        ...note('Choose an exterior photo from a delivered shoot or upload your own. You only pay if you want the finished edit.'),
        alignment: 'center', spacing: 8, styles: { handwriting: 'natural', font_size: 23 },
      },
      { ...newSection('text'), body: 'JPEG, PNG or WebP up to 10 MB.', alignment: 'center', styles: { font_size: 13 } },
    );
  }
  return sections;
}
