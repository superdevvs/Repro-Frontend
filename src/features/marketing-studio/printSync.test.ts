import { expect, it } from 'vitest';
import { blankBrand, createArt, type Library, type Project } from './printModel';
import { mergePrintChanges, PrintConflict, savedHistory } from './printSync';

const art = createArt('heritage', blankBrand);
const a: Project = { id: 'a', modified: 1, archived: false, art, name: 'One', history: [] };
const b: Project = { ...a, id: 'b', name: 'Two' };
const library = (...projects: Project[]): Library => ({ projects, brand: blankBrand });

it('preserves unrelated imports, edits, deletions and brand changes from other tabs', () => {
  const current = {
    projects: [
      { ...b, name: 'New' },
      { ...a, id: 'c' },
    ],
    brand: { ...blankBrand, agent: 'Maria' },
  };
  const result = mergePrintChanges(
    library(a, b),
    { projects: [a, b, { ...a, id: 'd' }], brand: { ...blankBrand, phone: '123' } },
    current,
  );
  expect(result.projects.map((p) => p.id)).toEqual(['d', 'b', 'c']);
  expect(result.projects[1].name).toBe('New');
  expect(result.brand).toMatchObject({ agent: 'Maria', phone: '123' });
});
it('rejects conflicting changes even when timestamps match', () => {
  const other = library({ ...a, name: 'Renamed' });
  const edit = library({ ...a, name: 'Other' });
  expect(() => mergePrintChanges(library(a), edit, other)).toThrow(PrintConflict);
  expect(() => mergePrintChanges(library(a), library(), other)).toThrow(PrintConflict);
  expect(() => mergePrintChanges(library(a), edit, library())).toThrow(PrintConflict);
  expect(() =>
    mergePrintChanges(
      library(),
      { ...library(), brand: { ...blankBrand, phone: '123' } },
      { ...library(), brand: { ...blankBrand, phone: '456' } },
    ),
  ).toThrow(PrintConflict);
});
it('accepts stored snapshots after a round trip through IndexedDB', () => {
  const change = { ...a, name: 'Revised' };
  expect(mergePrintChanges(library(a), library(change), structuredClone(library(a))).projects).toEqual([
    change,
  ]);
});
it('retains paid and manual undo steps and drops proposals from a discarded branch', () => {
  const paid = { ...art, title: 'Paid', pendingEdits: ['paid'] };
  const rejected = { ...art, title: 'Discarded', pendingEdits: ['paid', 'discarded'] };
  expect(savedHistory([art, paid, rejected], ['paid'])).toEqual([art, { ...paid, pendingEdits: undefined }]);
  expect(savedHistory([rejected])).toEqual([]);
});
