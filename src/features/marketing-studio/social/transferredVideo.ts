import type { SocialDesign } from './editorModel';
import type { Asset, Saved } from './studioApi';

// Only the vertical editor knows this MP4 is already the final Social rendition.
// Keep a single, short-lived receipt in this tab, never video data or object URLs.
let transfer:
  | { scope: string; id: string; version: number; assetId: string; signature: string; expires: number }
  | undefined;

function signature(design: SocialDesign) {
  // Hydration replaces the URL and name. The post caption is sent separately.
  return JSON.stringify({
    ...design,
    postCaption: undefined,
    scenes: design.scenes.map((scene) => ({
      ...scene,
      // Laravel can return empty scene text as null.
      headline: scene.headline ?? '',
      subtitle: scene.subtitle ?? '',
      eyebrow: scene.eyebrow ?? '',
      caption: scene.caption ?? '',
      media: scene.media && {
        id: scene.media.id,
        kind: scene.media.kind,
        duration: scene.media.duration,
      },
    })),
  });
}

export function rememberTransferredVideo(
  scope: string,
  row: Saved,
  design: SocialDesign,
  asset: Asset,
  bytes: number,
) {
  transfer = undefined;
  const media = design.scenes[0]?.media;
  if (
    !scope ||
    row.version !== 1 ||
    asset.mime !== 'video/mp4' ||
    !(bytes > 0 && bytes <= 30_000_000) ||
    design.format !== 'reel' ||
    design.scenes.length !== 1 ||
    media?.kind !== 'video' ||
    media.id !== asset.id
  )
    return;
  transfer = {
    scope,
    id: row.id,
    version: row.version,
    assetId: asset.id,
    signature: signature(design),
    expires: Date.now() + 15 * 60_000,
  };
}

function matchingTransfer(scope: string, row: Saved, design: SocialDesign) {
  const receipt = transfer;
  if (
    !receipt ||
    receipt.expires <= Date.now() ||
    receipt.scope !== scope ||
    receipt.id !== row.id ||
    receipt.version !== row.version ||
    row.format !== 'reel' ||
    row.listingId !== null ||
    row.assetIds.length !== 1 ||
    row.assetIds[0] !== receipt.assetId ||
    !('scenes' in row.document) ||
    !design.scenes[0]?.media?.url.startsWith('blob:') ||
    signature(row.document) !== receipt.signature ||
    signature(design) !== receipt.signature
  )
    return;
  return receipt;
}

export function transferredVideoExpiry(scope: string, row: Saved, design: SocialDesign) {
  return matchingTransfer(scope, row, design)?.expires;
}

export function takeTransferredVideo(scope: string, row: Saved, design: SocialDesign) {
  const receipt = matchingTransfer(scope, row, design);
  transfer = undefined;
  return receipt?.assetId;
}
