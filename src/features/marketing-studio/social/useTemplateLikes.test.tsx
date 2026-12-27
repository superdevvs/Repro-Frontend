import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { studio, type TemplateLike } from './studioApi';
import { useTemplateLikes } from './useTemplateLikes';

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));
vi.mock('@/services/api', () => ({ apiClient: {} }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

function Demo() {
  const { like } = useTemplateLikes('7');
  return <>{like('private-tour', 'Classic', 'hero')}<div>{like('private-tour', 'Classic', 'card')}</div>
    {like('p09', 'Post', 'card')}</>;
}

function setup() {
  localStorage.setItem('authToken', 'test');
  localStorage.setItem('user', JSON.stringify({id: '7', role: 'client'}));
  const read = vi.spyOn(studio, 'likes').mockResolvedValue({'private-tour': { count: 100, liked: false }});
  const write = vi.spyOn(studio, 'setLike');
  render(<QueryClientProvider client={new QueryClient()}><Demo /></QueryClientProvider>);
  return {read, write};
}

it('locks duplicate buttons together, reconciles independent totals and supports unlike', async () => {
  const {write, read} = setup();
  let release: (value: TemplateLike) => void;
  write.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }))
    .mockResolvedValueOnce({count: 1, liked: true})
    .mockResolvedValueOnce({count: 102, liked: false});
  const [hero, card] = await screen.findAllByRole('button', {name: 'Like Classic, 100 likes'});
  fireEvent.click(hero);
  expect(card).toBeDisabled();
  expect(card).toHaveTextContent('101');
  fireEvent.click(card);
  expect(write).toHaveBeenCalledOnce();
  expect(write).toHaveBeenCalledWith('private-tour', true, expect.any(AbortSignal));
  fireEvent.click(screen.getByRole('button', {name: 'Like Post, 0 likes'}));
  await waitFor(() => expect(screen.getByRole('button', {name: 'Like Post, 1 like'})).toBeEnabled());
  await act(async () => release({count: 103, liked: true}));
  await waitFor(() => expect(card).toHaveTextContent('103'));
  fireEvent.click(card);
  expect(write).toHaveBeenLastCalledWith('private-tour', false, expect.any(AbortSignal));
  await waitFor(() => expect(hero).toBeEnabled());
  expect(hero).toHaveAttribute('aria-pressed', 'false');
  expect(hero).toHaveTextContent('102');
  expect(screen.getByRole('button', {name: 'Like Post, 1 like'})).toBeEnabled();
  expect(read).toHaveBeenCalledOnce();
});

it('rolls back a failed update, refreshes, and never writes as a different account', async () => {
  const {write, read} = setup();
  write.mockRejectedValue(new Error('offline'));
  const post = await screen.findByRole('button', {name: 'Like Post, 0 likes'});
  fireEvent.click(post);
  await waitFor(() => expect(post).toBeEnabled());
  expect(post).toHaveTextContent('0');
  expect(toast.error).toHaveBeenCalled();
  expect(read).toHaveBeenCalledTimes(2);
  localStorage.setItem('user', JSON.stringify({id: '8', role: 'client'}));
  fireEvent.click(post);
  expect(write).toHaveBeenCalledOnce();
  expect(screen.queryByRole('button')).toBeNull();
});
