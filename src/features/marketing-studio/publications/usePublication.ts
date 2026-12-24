import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { type StudioProject, useStudioProject } from '../studioProject';
import { editionFromCollection } from './collections';
import { isPublication, type Publication } from './publication';

type Entry = { doc: Publication; edits: string[] };
type Recovery = Entry & { id: string; version: number };
function read(key: string, projectId?: string): Recovery | null {
  try {
    const raw = JSON.parse(sessionStorage.getItem(key) || 'null') as Recovery;
    if (
      Number.isSafeInteger(raw?.version) &&
      raw.version >= 0 &&
      typeof raw.id === 'string' &&
      (!projectId || raw.id === projectId) &&
      Array.isArray(raw.edits) &&
      raw.edits.every((s) => typeof s === 'string') &&
      isPublication(raw.doc)
    )
      return raw;
  } catch {
    /* If recovery storage is disabled the user can still save manually. */
  }
  return null;
}
export function usePublication(
  scope: string,
  project: StudioProject | undefined,
  format: Publication['edition'],
  motion: boolean,
  name: string,
  listing: string,
  design = '',
) {
  const navigate = useNavigate();
  const key =
    'publication:v1:' +
    scope +
    ':' +
    format +
    ':' +
    (project?.project_id || 'new:' + listing + ':' + String(motion) + (design ? ':' + design : ''));
  const [recovery] = useState(() => read(key, project?.project_id));
  const [version, setVersion] = useState(project?.version ?? 0);
  const [initial] = useState<Entry>(() => ({
    doc: isPublication(project?.document)
      ? project.document
      : editionFromCollection(format, motion, name, design),
    edits: [],
  }));
  const [conflict, setConflict] = useState(() =>
    recovery && recovery.version !== version ? recovery : null,
  );
  const [restored, show] = useState(!!recovery && !conflict);
  const [recoveryFailed, setRecoveryFailed] = useState(false);
  const [current, setCurrent] = useState<Entry>(() =>
    recovery && !conflict ? { doc: recovery.doc, edits: recovery.edits } : initial,
  );
  const [prior, setPrior] = useState<Entry[]>([]);
  const [next, setNext] = useState<Entry[]>([]);
  const saved = useRef(initial);
  const dirty = saved.current !== current;
  const studio = useStudioProject(format, project, {
    id: recovery?.id,
    version,
    editIds: current.edits,
    onSaved: (r) => setVersion(r.version),
  });
  useEffect(() => {
    // Another tab can publish while this tab still has a local draft. Do not
    // overwrite the only recovery copy before its owner chooses what to keep.
    if (conflict) return;
    try {
      if (dirty) sessionStorage.setItem(key, JSON.stringify({ ...current, version, id: studio.id }));
      else sessionStorage.removeItem(key);
      setRecoveryFailed(false);
    } catch {
      setRecoveryFailed(dirty);
    }
    if (!dirty) return;
    const confirm = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', confirm);
    return () => window.removeEventListener('beforeunload', confirm);
  }, [current, dirty, key, studio.id, version, conflict]);
  function change(doc: Publication, edit?: string) {
    if (doc === current.doc) return;
    show(false);
    if (
      doc.sections.length !== current.doc.sections.length ||
      doc.trim !== current.doc.trim ||
      doc.binding !== current.doc.binding
    )
      doc = { ...doc, spine: 0 };
    setPrior((list) => [...list.slice(-49), current]);
    setNext([]);
    setCurrent({ doc, edits: edit ? [...current.edits, edit] : current.edits });
  }
  function undo() {
    if (!prior.length) return;
    setNext([current, ...next]);
    setCurrent(prior[prior.length - 1]);
    setPrior(prior.slice(0, -1));
  }
  function redo() {
    if (!next.length) return;
    setPrior([...prior, current]);
    setCurrent(next[0]);
    setNext(next.slice(1));
  }
  async function save(mode: 'save' | 'draft') {
    if (await studio.save(current.doc.title, current.doc, mode)) {
      const clean = { doc: current.doc, edits: [] };
      saved.current = clean;
      setCurrent(clean);
      // A discarded alternative must not be revived as a free edit on another revision.
      setPrior([]);
      setNext([]);
      show(false);
      try {
        sessionStorage.removeItem(key);
      } catch {
        /* optional recovery */
      }
      if (!project) navigate('/marketing-studio/' + format + '/' + studio.id, { replace: true });
      return true;
    }
    return false;
  }
  return {
    studio,
    doc: current.doc,
    change,
    dirty,
    save,
    undo,
    redo,
    canUndo: !!prior.length,
    canRedo: !!next.length,
    restored,
    recoveryFailed,
    conflict,
    resolve: (useLocal: boolean) => {
      if (!conflict || (useLocal && conflict.edits.length)) return;
      if (useLocal) change(conflict.doc);
      setConflict(null);
    },
    hasRecovery: !!recovery,
    acknowledge: () => show(false),
    discard: () => {
      setCurrent(initial);
      setPrior([]);
      setNext([]);
      show(false);
    },
  };
}
