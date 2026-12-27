const id = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const editor = '/marketing-studio/reel';
const fields = new Set(['template', 'listing', 'film', 'take', 'operation', 'attempt']);

// Only a saved Studio order can be opened from a notification. In particular,
// a URL that starts a fresh paid workflow is never a valid notification target.
export function studioNotificationRoute(value: string | undefined): string | undefined {
  if (!value || value.includes('#')) return;
  const separator = value.indexOf('?');
  if (separator < 0) return;
  const path = value.slice(0, separator);
  if (path !== editor && !(path.startsWith(editor + '/') && id.test(path.slice(editor.length + 1)))) return;

  const params = new URLSearchParams(value.slice(separator + 1));
  for (const key of params.keys()) {
    if (!fields.has(key) || params.getAll(key).length !== 1) return;
  }
  if (!id.test(params.get('take') ?? '') || !id.test(params.get('operation') ?? '')) return;
  const attempt = params.get('attempt');
  if (attempt !== null && (!/^[1-9]\d*$/.test(attempt) || !Number.isSafeInteger(Number(attempt)))) return;
  if (params.has('template') && !/^\d+$/.test(params.get('template') ?? '')) return;
  if (params.has('film') && !/^[a-f0-9]{64}$/i.test(params.get('film') ?? '')) return;
  return path + '?' + params.toString();
}
