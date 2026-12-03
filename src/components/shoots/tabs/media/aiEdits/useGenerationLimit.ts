import { createContext, useContext } from 'react';
import { normalizeApiError } from '@/services/apiError';
import type { EditTool, EditSettings } from '@/services/lightboxAiEdits';

export type GenerationBilling = { plan: 'free' };
export type LimitSource = { fileId: string; name: string; path: string; parentId?: number; signature?: string; width?: number | null; height?: number | null; stack?: number[] };
export type LimitRequest = {
  feature: EditTool | 'photo-enhance' | 'video-enhance'; sources?: LimitSource[]; settings?: EditSettings;
  needed?: number; remaining?: number;
};
export type ShowGenerationLimit = (request: LimitRequest) => void;
export const GenerationLimitContext = createContext<ShowGenerationLimit | null>(null);
export const useGenerationLimit = () => useContext(GenerationLimitContext);

export function isFreeGenerationLimit(error: unknown) {
  const response = (error as { response?: { data?: { billing?: GenerationBilling | null } } })?.response;
  return normalizeApiError(error).code === 'generation_limit_reached' && response?.data?.billing?.plan === 'free';
}
