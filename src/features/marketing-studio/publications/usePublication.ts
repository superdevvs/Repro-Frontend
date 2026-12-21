import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { type StudioProject, useStudioProject } from '../studioProject';
import { initialDocument, isPublication, type Publication } from './publication';

type Entry = { doc: Publication; edits: string[] };
type Recovery = Entry & { id: string; version: number };
function read(key: string, version: number): Recovery | null {
  try {
    const raw = JSON.parse(sessionStorage.getItem(key) || 'null') as Recovery;
    if (
      raw?.version === version &&
      typeof raw.id === 'string' &&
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
) {
  const navigate = useNavigate();
  const key =
    'publication:v1:' +
    scope +
    ':' +
    format +
    ':' +
    (project?.project_id || 'new:' + listing + ':' + String(motion));
  const [recovery] = useState(() => read(key, project?.version ?? 0));
  const [version, setVersion] = useState(project?.version ?? 0);
  const initial = useRef<Entry>({
    doc: isPublication(project?.document) ? project.document : initialDocument(format, motion, name),
    edits: [],
  });
  const [restored, show] = useState(!!recovery);
  const [current, setCurrent] = useState<Entry>(() =>
    recovery ? { doc: recovery.doc, edits: recovery.edits } : initial.current,
  );
  const [prior, setPrior] = useState<Entry[]>([]);
  const [next, setNext] = useState<Entry[]>([]);
  const saved = useRef(initial.current);
  const dirty = saved.current !== current;
  const studio = useStudioProject(format, project, {
    id: recovery?.id,
    version,
    editIds: current.edits,
    onSaved: (r) => setVersion(r.version),
  });
  useEffect(() => {
    try {
      if (dirty) sessionStorage.setItem(key, JSON.stringify({ ...current, version, id: studio.id }));
      else sessionStorage.removeItem(key);
    } catch {
      /* Browser storage may be restricted or full. */
    }
    if (!dirty) return;
    const confirm = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', confirm);
    return () => window.removeEventListener('beforeunload', confirm);
  }, [current, dirty, key, studio.id, version]);
  function change(doc: Publication, edit?: string) {
    if (doc === current.doc) return;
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
    hasRecovery: !!recovery,
    acknowledge: () => show(false),
    discard: () => {
      setCurrent(initial.current);
      setPrior([]);
      setNext([]);
      show(false);
    },
  };
}
