import { beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.hoisted(() => vi.fn());
vi.mock('./api', () => ({ apiClient: { get } }));
import { getSmsThreads } from './messaging';

const line = '+12025550102';
const lines = [{ number: line, label: 'Editing' }];
const row = { id: 'first', businessNumber: line };
const meta = { current_page: 2, last_page: 3 };

describe('SMS inbox API compatibility', () => {
  beforeEach(() => get.mockReset());

  it('keeps an unfiltered legacy inbox usable', async () => {
    get.mockResolvedValue({ data: { data: [row], meta } });
    expect(await getSmsThreads()).toEqual({ data: [row], lines: [], meta });
  });

  it('passes search, line and page to the API and retains pagination and the line list', async () => {
    const params = { line, search: 'kitchen', page: 2 };
    get.mockResolvedValue({ data: { data: [row], lines, meta } });
    expect(await getSmsThreads(params)).toEqual({ data: [row], lines, meta });
    expect(get).toHaveBeenCalledWith('/messaging/sms/threads', { params });
  });

  it.each([
    { data: [row] },
    { data: [{ ...row, businessNumber: '+12025550101' }], lines },
    { data: [{ id: 'unclassified' }], lines },
  ])('does not label an unconfirmed response as a filtered inbox', async payload => {
    get.mockResolvedValue({ data: payload });
    await expect(getSmsThreads({ line })).rejects.toThrow('selected phone line');
  });

  it('accepts an empty result when a line has no visible conversations', async () => {
    get.mockResolvedValue({ data: { data: [], lines: [], meta: {} } });
    expect((await getSmsThreads({ line })).data).toEqual([]);
  });
});
