import { createContext, useContext } from 'react';
import type { StudioMediaContextValue } from './types';

export const MediaContext = createContext<StudioMediaContextValue>({
  selection: [], restoring: false, clearMedia() {}, openMedia() {},
});

export function useStudioMedia() {
  return useContext(MediaContext);
}
