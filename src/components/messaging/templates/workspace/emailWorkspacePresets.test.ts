import { describe, expect, it } from 'vitest';
import { normalizeEmailDocument } from './emailWorkspaceModel';
import { emailPreset, emailPresets } from './emailWorkspacePresets';
import { flattenEmailSections } from './emailWorkspaceTree';

const root = 'https://reprodashboard.com/images/email/new-year-2027';
const letters = [
  ['clients', 'A New Year’s note from Jay at R/E Pro Photos', 'A thank-you and a free Holiday lights preview for your listing through January 6.'],
  ['photographers', 'Thank you for the care behind every photo', 'A New Year’s note from Jay to the photographers who made 2026 possible.'],
  ['sales-reps', 'Thank you for earning our clients’ trust', 'A New Year’s note from Jay and an idea for your next client conversation.'],
] as const;

describe('New Year email presets', () => {
  it.each(letters)('keeps %s editable and starts every copy with distinct block IDs', (group, subject, preheader) => {
    const id = 'new-year-2027-' + group;
    expect(emailPresets.filter(item => item.id === id)).toHaveLength(1);
    const draft = emailPreset(id);
    expect(draft.subject).toBe(subject);
    expect(draft.body_html).toBe('');
    const { sections } = draft.editor_document_json;
    expect(draft.editor_document_json).toEqual({ version: 2, format: 'sections', letter_audience: group, preheader, sections });
    expect(normalizeEmailDocument(JSON.parse(JSON.stringify(draft.editor_document_json)))).toEqual(draft.editor_document_json);
    const all = flattenEmailSections([...sections, ...emailPreset(id).editor_document_json.sections]);
    expect(new Set(all.map(item => item.id)).size).toBe(all.length);
    expect(sections[0]).toMatchObject({ type: 'image', image_url: root + '/new-year.jpg' });
    expect(sections[0].styles?.handwriting).toBeUndefined();
    expect(sections[1]).toMatchObject({
      type: 'text', eyebrow: 'January 1, 2027', heading: 'Hi {{recipient_first_name}},', styles: { handwriting: 'natural' },
    });
    expect(sections[2]).toMatchObject({ type: 'text', body: 'With gratitude,', styles: { handwriting: 'natural' } });
    expect(sections[3]).toMatchObject({
      type: 'signature', heading: 'Jay Snap', body: 'Founder & CEO · R/E Pro Photos', styles: { handwriting: 'natural' },
    });
    expect(JSON.stringify(sections)).not.toMatch(/<html|<table|Here for you|unsubscribe_url|Elevating your status quo/i);
  });

  it('keeps the client photo pair in order and the action and file requirements in standard type', () => {
    const { sections } = emailPreset('new-year-2027-clients').editor_document_json;
    expect(sections.slice(4).map(item => item.type)).toEqual(['divider', 'text', 'columns', 'button', 'text', 'text']);
    expect(sections[5].body).toMatch(/^P\.S\. Try a free .*January 6\.$/);
    const photos = sections[6].columns!.flat();
    expect(photos.map(item => item.image_url)).toEqual([root + '/original.jpg', root + '/holiday.jpg']);
    expect(photos.map(item => item.caption)).toEqual(['Original', 'Holiday lights']);
    expect(photos.every(item => item.type === 'image' && item.alt && item.styles?.handwriting === 'natural')).toBe(true);
    expect(sections[7]).toMatchObject({ alignment: 'center', heading: 'Preview my photo for free →', url: 'https://reprodashboard.com/marketing-studio/listing' });
    expect(sections[7].styles?.handwriting).toBeUndefined();
    expect(sections[8]).toMatchObject({ alignment: 'center', styles: { handwriting: 'natural', font_size: 23 } });
    expect(sections[9].body).toBe('JPEG, PNG or WebP up to 10 MB.');
    expect(sections[9].styles).toEqual({ font_size: 13 });
  });

  it('keeps the photographer thank-you and the sales team postscript separate from the client offer', () => {
    const photographers = emailPreset('new-year-2027-photographers').editor_document_json.sections;
    const sales = emailPreset('new-year-2027-sales-reps').editor_document_json.sections;
    expect(photographers).toHaveLength(4);
    expect(photographers[1].body).toContain('straightening a chair');
    expect(sales[1].body).toContain('turning first bookings into lasting relationships');
    for (const staff of [photographers, sales]) {
      expect(staff[1].body.split('\n\n')).toHaveLength(3);
      expect(staff.some(item => item.type === 'columns' || item.type === 'button')).toBe(false);
    }
    expect(sales.slice(4).map(item => item.type)).toEqual(['divider', 'text']);
    expect(sales[5].body).toContain('free virtual staging preview');
    expect(emailPreset('unknown').name).toBe('Sales & services');
    expect(emailPreset('letter').editor_document_json.letter_audience).toBeUndefined();
  });
});
