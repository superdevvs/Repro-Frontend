import { createContext } from 'react';
import type { Offer } from './api';

// Kept in memory for one authenticated document. No feedback crosses accounts
// or persists into another browser visit.
export type ClientVisit = {
  accountId: string;
  revision: number;
  presented: boolean;
  downloaded: boolean;
  feedback?: Promise<{ offer: Offer | null }>;
};

export const ClientVisitContext = createContext<ClientVisit | null>(null);
