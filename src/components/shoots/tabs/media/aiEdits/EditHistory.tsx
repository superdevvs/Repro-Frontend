import { useCallback, useEffect, useId, useState } from 'react';
import { Clock, ImageOff, Loader2 } from 'lucide-react';
import { editLabels, editWorking, editStyleLabel, type EditJob, type ToolAllowance } from '@/services/lightboxAiEdits';
import { jobLabel } from './editLabels';
import { useEditPreview } from './useEditPreview';
import './editHistory.css';

const batchSize = 4;

function HistoryCard({ path, job, styleLabel, choose, settled }: {
  path: string; job: EditJob; styleLabel?: string; choose: (job: EditJob) => void; settled: (id: number) => void;
}) {
  const { image, error } = useEditPreview(path, job.has_preview ? job.id : null, 0, 'thumbnail');
  useEffect(() => {
    if (!job.has_preview || image || error) settled(job.id);
  }, [job.has_preview, job.id, image, error, settled]);
  const pending = editWorking(job);
  return <button type="button" className="ai-history-card" onClick={() => choose(job)} title={job.error || undefined}>
    <span className="ai-history-art" aria-hidden="true">
      {image ? <img src={image} alt="" width="128" height="80" /> : pending || (job.has_preview && !error)
        ? <Loader2 className="animate-spin" /> : job.status === 'failed' || error ? <ImageOff /> : <Clock />}
    </span>
    <span className="ai-history-caption"><strong>{editLabels[job.tool]}</strong><small>{[styleLabel, jobLabel(job)].filter(Boolean).join(' · ')}</small></span>
  </button>;
}

export function EditHistory({ path, jobs, tools, choose }: { path: string; jobs: EditJob[]; tools: ToolAllowance[]; choose: (job: EditJob) => void }) {
  const title = useId();
  const [limit, setLimit] = useState(batchSize);
  const [waiting, setWaiting] = useState<number[]>([]);
  const settled = useCallback((id: number) => {
    setWaiting(ids => ids.includes(id) ? ids.filter(item => item !== id) : ids);
  }, []);
  const shown = jobs.slice(0, limit);
  const loading = shown.some(job => job.has_preview && waiting.includes(job.id));
  const more = () => {
    const next = jobs.slice(limit, limit + batchSize);
    setWaiting(next.filter(job => job.has_preview).map(job => job.id));
    setLimit(limit + batchSize);
  };
  return <section className="ai-history" aria-labelledby={title}>
    <h4 id={title}>Recent edits</h4>
    <div className="ai-history-grid" aria-busy={loading}>{shown.map(job =>
      <HistoryCard key={job.id} path={path} job={job} styleLabel={editStyleLabel(tools.find(tool => tool.id === job.tool), job.settings)}
        choose={choose} settled={settled} />)}</div>
    {(limit < jobs.length || loading) && <button type="button" className="ai-history-more" disabled={loading} onClick={more}>
      {loading && <Loader2 className="animate-spin" aria-hidden />}{loading ? 'Loading previews…' : 'View more'}
    </button>}
  </section>;
}
