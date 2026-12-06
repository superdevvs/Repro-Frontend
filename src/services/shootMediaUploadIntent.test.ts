// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { openShootMediaUpload, subscribeShootMediaUpload } from './shootMediaUploadIntent';

describe('shoot media upload intent', () => {
  it('replays an upload for the matching lazy media panes once they mount', async () => {
    const unrelatedPane = vi.fn();
    const mobilePane = vi.fn();
    const desktopPane = vi.fn();
    openShootMediaUpload('late', 'uploaded');
    const closeUnrelated = subscribeShootMediaUpload('other', unrelatedPane);
    const closeMobile = subscribeShootMediaUpload('late', mobilePane);
    const closeDesktop = subscribeShootMediaUpload('late', desktopPane);
    expect(unrelatedPane).not.toHaveBeenCalled();
    expect(mobilePane).toHaveBeenCalledExactlyOnceWith('uploaded');
    expect(desktopPane).toHaveBeenCalledExactlyOnceWith('uploaded');
    closeUnrelated();
    closeMobile();
    closeDesktop();
    await Promise.resolve();

    const reopened = vi.fn();
    const closeReopened = subscribeShootMediaUpload('late', reopened);
    closeReopened();
    expect(reopened).not.toHaveBeenCalled();
  });

  it('dispatches to existing panes without leaving a stale upload request', () => {
    const pane = vi.fn();
    const close = subscribeShootMediaUpload(123, pane);
    openShootMediaUpload('123', 'edited');
    expect(pane).toHaveBeenCalledExactlyOnceWith('edited');
    close();

    const reopened = vi.fn();
    const closeReopened = subscribeShootMediaUpload(123, reopened);
    closeReopened();
    expect(reopened).not.toHaveBeenCalled();
  });
});
