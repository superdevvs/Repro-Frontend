import type { SmsContact, SmsMessageDetail, SmsNumberConfig, SmsThreadSummary } from '@/types/messaging';
import { normalizeCallPhone, validCallPhone } from '@/pages/voice/workspace/directoryDisplay';

export interface SmsCalling {
  actorKey: string;
  from?: string | null;
  senderNumbers: SmsNumberConfig[];
}

// SMS contacts can contain formatted US numbers. Voice requires E.164.
function phone(value?: string | null) {
  const number = normalizeCallPhone(value ?? '');
  const national = number.match(/^1?([2-9]\d{2}[2-9]\d{6})$/);
  return national ? `+1${national[1]}` : validCallPhone(number) ? number : '';
}

export function smsCallTarget(thread: SmsThreadSummary, messages: SmsMessageDetail[], contact?: SmsContact, calling?: SmsCalling) {
  if (!calling || thread.group) return;
  const primary = phone(contact?.primaryNumber);
  // A contact can have several numbers. Follow the actual conversation pair.
  let to = primary;
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index];
    if (message.threadId !== thread.id) continue;
    const remote = phone(message.direction === 'INBOUND' ? message.from : message.to);
    if (remote) { to = remote; break; }
  }
  const from = phone(calling.from);
  if (!to || to === from || to === phone(thread.businessNumber) || calling.senderNumbers.some(line => phone(line.phone_number) === to)) return;
  return { to, from, name: to === primary ? contact?.name : undefined, actorKey: calling.actorKey };
}
