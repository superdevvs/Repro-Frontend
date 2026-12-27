export interface StudioMediaItem {
  /** Stable key. Only shoot and file IDs are persisted for server media. */
  id: string;
  name: string;
  url: string;
  thumbnail: string;
  shootId?: number;
  fileId?: number;
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  mime?: string;
  listingId?: string;
  file?: File;
}

export interface OpenMediaOptions {
  min?: number;
  max?: number;
  selected?: StudioMediaItem[];
  /** Only offer released listing files when a workflow requires a shoot-file ID. */
  shootsOnly?: boolean;
  tab?: 'shoots' | 'uploads';
  validate?: (items: StudioMediaItem[]) => string | undefined;
  /** Apply only to the caller, leaving the shared selection and its saved references intact. */
  preserveSelection?: boolean;
  onApply?: (items: StudioMediaItem[]) => void;
}

export interface StudioMediaContextValue {
  provided?: boolean;
  selection: StudioMediaItem[];
  restoring: boolean;
  recovery?: { message: string; retry(): void };
  clearMedia(): void;
  openMedia(options?: OpenMediaOptions): void;
}
