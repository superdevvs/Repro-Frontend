const ideasKey = (scope: string) => 'marketing-studio:ideas:' + scope;
const videosKey = (scope: string) => 'studio-video-bookmarks:' + scope;

// Social Studio has always called the original six-scene video "private-tour".
export function reelBookmarkId(key: string): string {
  return key === '0' ? 'private-tour' : 'reel-' + key;
}

export function reelBookmarkKeys(favorites: string[]): string[] {
  return favorites.flatMap((id) => {
    if (id === 'private-tour') return ['0'];
    return /^reel-\d+$/.test(id) ? [id.slice(5)] : [];
  });
}

function uniqueFavorites(ids: string[]) {
  return [...new Set(ids.map((id) => (id === 'reel-0' ? 'private-tour' : id)))];
}

function readIds(key: string): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function readStudioBookmarks(scope: string): string[] {
  const videos = readIds(videosKey(scope)).filter((key) => /^\d+$/.test(key));
  return uniqueFavorites([...readIds(ideasKey(scope)), ...videos.map(reelBookmarkId)]);
}

function writeIds(key: string, ids: string[]): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(ids));
    return true;
  } catch {
    // Either store may be unavailable. Galleries retain the selection in memory.
    return false;
  }
}

export function writeStudioBookmarks(scope: string, favorites: string[]): boolean {
  const ids = uniqueFavorites(favorites);
  const ideasSaved = writeIds(ideasKey(scope), ids);
  const videosSaved = writeIds(videosKey(scope), reelBookmarkKeys(ids));
  return ideasSaved && videosSaved;
}
