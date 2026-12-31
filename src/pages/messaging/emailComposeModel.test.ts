import { describe, expect, it } from 'vitest';
import { getComposeOutcome, groupComposeRecipients } from './emailComposeModel';

describe('compose recipients', () => {
  it('uses directory-approved recent addresses alongside matching accounts', () => {
    const recent = { id: 'recent-1', email: 'active@example.com', kind: 'recent' as const };
    const client = { id: 'user-2', email: 'client@example.com', kind: 'client' as const };
    expect(groupComposeRecipients([client, recent])).toEqual([
      { heading: 'Recent recipients', people: [recent] },
      { heading: 'Clients', people: [client] },
    ]);
    expect(groupComposeRecipients([])).toEqual([]);
  });

  it.each(['sent', 'scheduled'] as const)('identifies skipped addresses when email is %s', (action) => {
    const outcome = getComposeOutcome({
      [action]: 2,
      failed: 1,
      failures: [{ to: 'locked@example.com', message: 'Cannot email a locked photographer.' }],
    }, action);
    expect(outcome.title).toContain(action);
    expect(outcome.title).toContain('2 recipients');
    expect(outcome.title).toContain('1 skipped');
    expect(outcome.failures[0]).toContain('locked@example.com');
    expect(outcome.failures[0]).toContain('locked photographer');
  });

  it('preserves a normal success response for a single recipient', () => {
    expect(getComposeOutcome({}, 'sent')).toEqual({ title: 'Email sent successfully.', failures: [] });
  });
});
