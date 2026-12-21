import type { Library, Project } from './printModel';

export class PrintConflict extends Error {
  constructor() {
    super('Another tab changed this design. Your edits are still open here.');
  }
}

// Each editor holds a snapshot of the library. Only write the projects this tab
// changed and preserve newer work, imports and deletions from other tabs.
export function mergePrintChanges(base: Library, edited: Library, current: Library): Library {
  const before = new Map(base.projects.map((p) => [p.id, p]));
  const after = new Map(edited.projects.map((p) => [p.id, p]));
  const stored = new Map(current.projects.map((p) => [p.id, p]));
  const changed: Project[] = [];
  const check = (id: string) => {
    const original = before.get(id);
    const disk = stored.get(id);
    if (original !== disk && JSON.stringify(original) !== JSON.stringify(disk)) throw new PrintConflict();
  };
  for (const project of edited.projects) {
    if (project === before.get(project.id)) continue;
    check(project.id);
    changed.push(project);
    stored.delete(project.id);
  }
  for (const id of before.keys()) {
    if (after.has(id)) continue;
    check(id);
    stored.delete(id);
  }
  const brand = { ...current.brand };
  for (const key of Object.keys(edited.brand) as (keyof Library['brand'])[]) {
    if (edited.brand[key] === base.brand[key]) continue;
    if (current.brand[key] !== base.brand[key] && current.brand[key] !== edited.brand[key])
      throw new PrintConflict();
    brand[key] = edited.brand[key];
  }
  return { brand, projects: [...changed, ...stored.values()] };
}

// Pending proposals belong to one specific project version. Undo or redo must
// never reintroduce a rejected, unbillable proposal after a confirmed save.
export function savedHistory(history: Project['history'], paid: string[] = []) {
  return history
    .filter((art) => !art.pendingEdits?.some((id) => !paid.includes(id)))
    .map((art) => (art.pendingEdits ? { ...art, pendingEdits: undefined } : art));
}
