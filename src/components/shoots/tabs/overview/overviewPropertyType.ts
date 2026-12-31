import { resolveTourPropertyType } from '@/utils/shootPropertyType';

export const getOverviewPropertyType = (details: Record<string, unknown>): string =>
  resolveTourPropertyType(details) ?? '';
