import type { CSSProperties } from 'react';
import type { EmailTemplateSection } from '@/types/emailTemplateWorkspace';

export function supportsHandwriting(type: EmailTemplateSection['type']) {
  return !['columns', 'button', 'divider', 'spacer'].includes(type);
}

export function writingStyles(section: EmailTemplateSection, value: string): EmailTemplateSection['styles'] {
  const styles = { ...section.styles };
  if (value === 'natural' || value === 'cursive') styles.handwriting = value;
  else delete styles.handwriting;
  return Object.keys(styles).length ? styles : undefined;
}

export function defaultWritingSize(section: EmailTemplateSection) {
  if (!section.styles?.handwriting) return 16;
  if (section.type === 'signature') return 13;
  if (section.type === 'image') return 23;
  return section.styles.handwriting === 'cursive' ? 25 : 27;
}

/** These variables apply to editorial nodes only. Keep controls and technical labels in the app typeface. */
export function writingVariables(section: EmailTemplateSection): CSSProperties {
  const { handwriting, font_size, color } = section.styles ?? {};
  if (!handwriting) return {};
  return {
    '--ews-letter-size': font_size && font_size + 'px',
    '--ews-letter-leading': font_size && Math.round(font_size * (handwriting === 'cursive' ? 1.44 : 1.3)) + 'px',
    '--ews-letter-color': color,
  } as CSSProperties;
}

export function hasLetterDate(section: EmailTemplateSection) {
  return section.type === 'text' && section.styles?.handwriting && section.heading.trim()
    && /^(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2},\s+\d{4}$/i.test(section.eyebrow?.trim() ?? '');
}
