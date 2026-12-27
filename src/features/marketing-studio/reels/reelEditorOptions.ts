import { Film, Music2, Type } from 'lucide-react';
import { asTemplate, validRecipe, type Recipe } from './reelModel';

export type Overlay =
  | 'brief'
  | 'replace'
  | 'add'
  | 'takes'
  | 'notification'
  | 'photos'
  | 'export'
  | 'template'
  | 'save'
  | 'leave'
  | 'options'
  | 'map';

export const tabs = [
  ['Shots', Film],
  ['Text', Type],
  ['Music', Music2],
] as const;

export function readTemplates(key: string): Recipe[] {
  try {
    return (JSON.parse(localStorage.getItem(key) || '[]') as unknown[])
      .filter(validRecipe)
      .map((r) => asTemplate(r, r.name));
  } catch {
    return [];
  }
}
