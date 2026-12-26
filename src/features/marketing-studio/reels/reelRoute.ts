// Keep the Social Studio tile lightweight. The editor owns the full recipe catalog.
export function reelRoute(
  template: number,
  listing?: string,
  options: { film?: string; generate?: boolean } = {},
) {
  const params = new URLSearchParams({ template: String(template) });
  if (listing) params.set('listing', listing);
  if (options.film) params.set('film', options.film);
  if (options.generate) params.set('start', 'generate');
  return '/marketing-studio/reel?' + params;
}
