export const snowLevels = { none: 'No snow', light: 'Less snow', natural: 'Fresh snow' };
export const decorationLevels = { off: 'Off', minimal: 'Minimal', medium: 'Medium', maximum: 'Maximum' };
export const holidayStyles = {
  classic: 'Classic',
  champagne: 'Champagne',
  nordic: 'Nordic',
  woodland: 'Woodland',
  jewel: 'Jewel tones',
};

export type HolidaySettings = {
  snow: keyof typeof snowLevels;
  decorations: keyof typeof decorationLevels;
  style: keyof typeof holidayStyles;
  santa?: true;
  video?: true;
};

export const holidayDefaults: HolidaySettings = { snow: 'light', decorations: 'medium', style: 'classic' };

export type HolidayOptions = { snow?: string; decorations?: string; style?: string; santa?: boolean; video?: boolean };

export function holidaySettings(options: HolidayOptions = {}): HolidaySettings {
  function pick<T extends string>(choices: Record<T, string>, value: string | undefined, fallback: T): T {
    return value && Object.hasOwn(choices, value) ? value as T : fallback;
  }
  return {
    snow: pick(snowLevels, options.snow, holidayDefaults.snow),
    decorations: pick(decorationLevels, options.decorations, holidayDefaults.decorations),
    style: pick(holidayStyles, options.style, holidayDefaults.style),
    ...(options.santa === true ? { santa: true as const } : options.video === true ? { video: true as const } : {}),
  };
}

export function holidaySummary({ snow, decorations, style, santa, video }: HolidaySettings) {
  return snowLevels[snow] + ' · ' + (decorations === 'off'
    ? 'No decorations'
    : decorationLevels[decorations] + ' decorations · ' + holidayStyles[style])
    + (santa ? ' · Santa' : '') + (santa || video ? ' · 5s video' : '');
}

export function holidayWindowLabel(availableUntil?: string) {
  const end = Date.parse(availableUntil ?? '');
  // The server closes the offer at midnight Eastern, exclusive.
  return Number.isFinite(end)
    ? 'Through ' + new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' }).format(end - 1)
    : 'Limited time';
}

const looks = Object.keys(snowLevels).flatMap(snow =>
  Object.keys(decorationLevels).filter(level => level !== 'off').flatMap(decorations =>
    Object.keys(holidayStyles).map(style => holidaySettings({ snow, decorations, style }))));

// Cycle through all 45 decorated looks before reusing a combination.
export function holidayRandomizer() {
  let remaining = looks;
  return (current: HolidaySettings): HolidaySettings => {
    const different = (option: HolidaySettings) => option.style !== current.style
      || option.snow !== current.snow || option.decorations !== current.decorations;
    remaining = remaining.filter(different);
    if (!remaining.length) remaining = looks.filter(different);
    const chosen = remaining[Math.floor(Math.random() * remaining.length)];
    remaining = remaining.filter(option => option !== chosen);
    return holidaySettings({ ...chosen, santa: current.santa, video: current.video });
  };
}
