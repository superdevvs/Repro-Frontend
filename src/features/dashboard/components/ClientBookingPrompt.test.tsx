import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ClientBookingPrompt } from './ClientBookingPrompt';
import { CLIENT_BOOKING_PROMPT_KEY } from '../utils/clientBookingLogin';

const props = { userId: 7, ready: true, eligible: true, paused: false, onBook: vi.fn() };
const login = () => sessionStorage.setItem(CLIENT_BOOKING_PROMPT_KEY, '7');
const dialog = () => screen.queryByRole('dialog');

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.clearAllMocks();
});

it('waits for shoots and other dialogs, then shows once per fresh login', () => {
  login();
  const view = render(<React.StrictMode><ClientBookingPrompt {...props} ready={false} /></React.StrictMode>);
  expect(dialog()).toBeNull();
  view.rerender(<React.StrictMode><ClientBookingPrompt {...props} paused /></React.StrictMode>);
  expect(dialog()).toBeNull();
  view.rerender(<React.StrictMode><ClientBookingPrompt {...props} /></React.StrictMode>);
  fireEvent.click(screen.getByText('Maybe later'));
  expect(dialog()).toBeNull();
  view.unmount();
  const restored = render(<ClientBookingPrompt {...props} />);
  expect(dialog()).toBeNull();
  restored.unmount();
  login();
  render(<ClientBookingPrompt {...props} />);
  fireEvent.click(screen.getByRole('button', { name: 'Book a shoot' }));
  expect(props.onBook).toHaveBeenCalledOnce();
  expect(dialog()).toBeNull();
});

it('ignores another account and never prompts later after an ineligible login', () => {
  login();
  const view = render(<ClientBookingPrompt {...props} userId={8} />);
  expect(dialog()).toBeNull();
  view.rerender(<ClientBookingPrompt {...props} eligible={false} />);
  view.rerender(<ClientBookingPrompt {...props} />);
  expect(dialog()).toBeNull();
});

it('leaves this login to Studio when its offer is due and never follows the dismissal with booking', async () => {
  login();
  const studioDue = vi.fn().mockResolvedValue(true);
  const view = render(<React.StrictMode><ClientBookingPrompt {...props} studioDue={studioDue} /></React.StrictMode>);
  await waitFor(() => expect(sessionStorage.getItem(CLIENT_BOOKING_PROMPT_KEY)).toBeNull());
  expect(dialog()).toBeNull();
  view.unmount();
  render(<ClientBookingPrompt {...props} studioDue={async () => false} />);
  expect(dialog()).toBeNull();
});

it('preserves the normal booking action if Studio is not due', async () => {
  login();
  render(<ClientBookingPrompt {...props} studioDue={async () => false} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Book a shoot' }));
  expect(props.onBook).toHaveBeenCalledOnce();
});

it('keeps other dialogs in front and defers the offer lookup until they close', async () => {
  login();
  const instructions = document.createElement('div');
  instructions.setAttribute('role', 'dialog');
  document.body.appendChild(instructions);
  const check = vi.fn().mockResolvedValue(false);
  render(<ClientBookingPrompt {...props} studioDue={check} />);
  expect(check).not.toHaveBeenCalled();
  instructions.remove();
  await waitFor(() => expect(dialog()).not.toBeNull());
  expect(check).toHaveBeenCalledTimes(1);
});
