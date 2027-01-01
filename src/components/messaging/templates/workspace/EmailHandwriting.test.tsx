import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EmailTemplateSection } from '@/types/emailTemplateWorkspace';
import type { MessageTemplate } from '@/types/messaging';
import { EmailTemplateWorkspace } from './EmailTemplateWorkspace';
import { EmailSectionContent } from './EmailSectionContent';
import { newSection, startingEmail, initialEmailDraft, savePayload } from './emailWorkspaceModel';
import { defaultWritingSize, writingStyles } from './emailHandwriting';

const mocks = vi.hoisted(() => ({ v2: false, update: vi.fn(), suggest: vi.fn(), preview: vi.fn() }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: { id: 7 } }) }));
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => false }));
vi.mock('@/hooks/use-media-query', () => ({ useMediaQuery: () => false }));
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('@/lib/sonner-toast', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }));
vi.mock('@/services/messaging', () => ({
  updateTemplate: mocks.update, previewTemplate: mocks.preview, createTemplate: vi.fn(), testSendTemplate: vi.fn(), getTemplates: async () => [],
}));
vi.mock('@/services/emailTemplateWorkspace', () => ({ suggestEmailTemplate: mocks.suggest, generateEmailArtwork: vi.fn(), getEmailArtwork: vi.fn() }));
vi.mock('@/services/emailWorkspaceV2', () => ({
  emailWorkspaceCapabilities: async () => ({ enabled: mocks.v2, version: 2 }),
  loadEmailServerDraft: async () => null, saveEmailServerDraft: async () => ({ revision: 1 }), deleteEmailServerDraft: async () => ({}),
  listEmailSavedSections: async () => [], listEmailAssets: async () => ({ data: [], last_page: 1 }), getEmailRevisions: async () => [],
}));

function templateWith(...sections: EmailTemplateSection[]): MessageTemplate {
  return {
    ...startingEmail('update'), id: 42, is_system: false, is_active: true, created_at: '', updated_at: '',
    editor_document_json: { version: mocks.v2 ? 2 : 1, format: 'sections', preheader: '', sections },
  };
}

function open(template: MessageTemplate) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><EmailTemplateWorkspace template={template} open onSuccess={vi.fn()} onClose={vi.fn()} /></QueryClientProvider>);
}

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const style = (value: string) => fireEvent.change(screen.getByLabelText('Writing style'), { target: { value } });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.v2 = false;
  localStorage.clear();
  mocks.update.mockImplementation(async (id, data) => ({ ...data, id }));
  mocks.preview.mockResolvedValue({ html: '<p>Message</p>' });
});
afterEach(cleanup);

describe('handwriting for email copy', () => {
  it('lets v1 users style a greeting and remove only the handwriting before saving', async () => {
    const text = { ...newSection(), heading: 'Hello', eyebrow: 'January 1, 2027', body: 'A note', styles: { color: '#012345', font_size: 19 } };
    open(templateWith(text));
    click('Edit Hello');
    style('natural');
    const paragraph = screen.getByText('A note', { selector: 'p' });
    const block = paragraph.closest('.ews-section-design');
    expect(block).toHaveAttribute('data-ews-writing', 'natural');
    expect(screen.getByText('January 1, 2027')).toHaveClass('ews-letter-date');
    expect(paragraph).toHaveStyle({ fontSize: '19px' });
    style('cursive');
    expect(block).toHaveAttribute('data-ews-writing', 'cursive');
    style('');
    expect(block).not.toHaveAttribute('data-ews-writing');
    expect(screen.getByText('January 1, 2027')).toHaveClass('ews-section-eyebrow');
    click('Save');
    await waitFor(() => expect(mocks.update).toHaveBeenCalled());
    expect(mocks.update.mock.calls[0][1].editor_document_json.sections[0].styles).toStrictEqual(text.styles);
  });

  it('previews handwriting in the rich editor while keeping the toolbar and headings editable', async () => {
    mocks.v2 = true;
    open(templateWith({ ...newSection(), heading: 'Personal note', body: 'Welcome back!' }));
    await screen.findByRole('button', { name: 'Media' });
    click('Edit Personal note');
    style('cursive');
    const input = await screen.findByRole('textbox', { name: 'Rich email text' }, { timeout: 8000 });
    expect(input).toHaveTextContent('Welcome back!');
    expect(input.closest('[data-ews-writing]')).toHaveAttribute('data-ews-writing', 'cursive');
    expect(screen.getByLabelText('Inline heading')).toHaveValue('Personal note');
    expect(screen.getByRole('button', { name: 'Bold' })).toBeEnabled();
    expect(screen.getByLabelText('Text size')).toHaveValue(25);
    style('natural');
    expect(input.closest('[data-ews-writing]')).toHaveAttribute('data-ews-writing', 'natural');
    expect(screen.getByLabelText('Text size')).toHaveValue(27);
  }, 15_000);

  it('saves cursive on a nested image caption and keeps brand, subject, rich copy and button intact', async () => {
    mocks.v2 = true;
    const caption = { ...newSection('image'), caption: 'Original', image_url: 'https://example.com/house.jpg', styles: { radius: 4 } };
    const action = { ...newSection('button'), heading: 'Book', url: 'https://example.com/' };
    const row = { ...newSection('columns'), columns: [[caption], [action]] };
    const rich = { ...newSection(), rich_text: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Welcome' }] }] }, styles: { handwriting: 'natural' as const } };
    const template = templateWith(row, rich);
    template.editor_document_json!.letter_audience = 'clients';
    open(template);
    await screen.findByRole('button', { name: 'Media' });
    expect(screen.getByRole('img', { name: 'R/E Pro Photos' })).toHaveAttribute('src', '/images/repro-email-logo-grey.png');
    expect(screen.getByText('Elevating your status quo!').closest('[data-ews-writing]')).toBeNull();
    expect(screen.getByText('Welcome').closest('[data-ews-writing]')).toHaveAttribute('data-ews-writing', 'natural');
    click('Edit Book');
    expect(screen.queryByLabelText('Writing style')).toBeNull();
    click('Edit image section 1');
    style('cursive');
    expect(screen.getByText('Original', { selector: 'small' })).toHaveAttribute('data-ews-writing', 'cursive');
    expect(screen.getByText('Book').closest('[data-ews-writing]')).toBeNull();
    click('Save');
    await waitFor(() => expect(mocks.update).toHaveBeenCalled());
    const payload = mocks.update.mock.calls[0][1];
    expect(payload.subject).toBe(template.subject);
    const saved = savePayload(initialEmailDraft({ ...template, ...payload }), template);
    expect(saved.editor_document_json.letter_audience).toBe('clients');
    expect(saved.editor_document_json.sections[0].columns![0][0].styles).toEqual({ handwriting: 'cursive', radius: 4 });
    expect(saved.editor_document_json.sections[1].rich_text).toEqual(rich.rich_text);
  });

  it('keeps the original message until the Robbie proposal is reviewed and applied', async () => {
    const text = { ...newSection(), heading: 'Hello', body: 'A thank you' };
    const template = templateWith(text);
    mocks.suggest.mockResolvedValueOnce({ editor_document_json: { ...template.editor_document_json, sections: [{ ...text, styles: { handwriting: 'natural' } }] } });
    open(template);
    click('Edit Hello');
    click('Ask Robbie about this section');
    click('Use natural handwriting');
    expect(screen.getByLabelText('Ask Robbie')).toHaveValue('Use natural handwriting');
    expect(mocks.suggest).not.toHaveBeenCalled();
    click('Ask Robbie ↑');
    await screen.findByText('Robbie’s suggestion');
    expect(mocks.suggest).toHaveBeenCalledWith(expect.objectContaining({ scope: 'section', section_id: text.id, instruction: 'Use natural handwriting' }));
    click('Original');
    expect(screen.getByText('A thank you').closest('[data-ews-writing]')).toBeNull();
    click('Proposed');
    click('Apply changes');
    expect(screen.getByText('A thank you').closest('[data-ews-writing]')).toHaveAttribute('data-ews-writing', 'natural');
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it.each([true, false])('offers handwriting only for marked HTML content (marked=%s)', marked => {
    const template = templateWith();
    template.editor_document_json!.format = 'html';
    template.body_html = `<html><head></head><body><header>Brand</header><td data-email-content="${marked}">Hello</td></body></html>`;
    open(template);
    if (marked) {
      click('Use cursive handwriting');
      expect(screen.getByLabelText('Ask Robbie')).toHaveValue('Use cursive handwriting');
    } else {
      expect(screen.queryByRole('button', { name: 'Use cursive handwriting' })).toBeNull();
    }
    expect(mocks.suggest).not.toHaveBeenCalled();
  });

  it('preserves technical labels and leaves buttons unstyled even with imported handwriting metadata', () => {
    const styles = { handwriting: 'natural' } as const;
    const details = { ...newSection('details'), eyebrow: 'Details', body: 'Date | Tomorrow', styles };
    const signature = { ...newSection('signature'), heading: 'Jay', body: 'Founder', styles };
    render(<>
      <EmailSectionContent section={details} />
      <EmailSectionContent section={signature} />
      <EmailSectionContent section={{ ...newSection('button'), heading: 'Book', styles }} />
    </>);
    expect(screen.getByText('Details')).toHaveClass('ews-section-eyebrow');
    expect(screen.getByText('Date').tagName).toBe('DT');
    expect(screen.getByText('Jay').parentElement).toHaveAttribute('data-ews-signature', 'true');
    expect(screen.getByText('Book').closest('[data-ews-writing]')).toBeNull();
    expect(defaultWritingSize(details)).toBe(27);
    expect(defaultWritingSize({ ...details, styles: { handwriting: 'cursive' } })).toBe(25);
    expect(defaultWritingSize(signature)).toBe(13);
    expect(writingStyles(details, '')).toBeUndefined();
  });

  it('places attribution after the handwritten quote and a video caption above its regular action', () => {
    const styles = { handwriting: 'cursive' } as const;
    render(<>
      <EmailSectionContent section={{ ...newSection('quote'), heading: 'Jane', body: 'Thank you!', styles }} />
      <EmailSectionContent section={{ ...newSection('video'), caption: 'Tour', body: 'See the details', heading: 'This home', styles }} />
    </>);
    expect(screen.getByText('Thank you!').closest('.ews-section-quote')?.textContent).toBe('Thank you!Jane');
    expect(screen.getByText('Tour')).toHaveAttribute('data-ews-writing', 'cursive');
    expect(screen.getByText('Watch video')).not.toHaveAttribute('data-ews-writing');
    expect(screen.getByText('See the details').closest('.ews-video-preview')?.textContent).toContain('TourWatch videoSee the details');
  });
});
