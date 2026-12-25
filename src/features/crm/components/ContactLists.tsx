import { useState } from 'react';
import { ListPlus, Mail, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { crmApi } from '../api';
import { useCrmMeta, useCrmMutation, useContactLists } from '../hooks';
import { CreateDialog } from '../pages/email/CreateDialog';
import { Field, FilterSelect, Select, TextInput } from '../ui/fields';
import { ErrorNote } from '../ui/primitives';

type List = { id: number; name: string; count: number };


export function ContactLists({ selected, value, onChange, group, filtered, reset }: {
  selected: number[]; value: string; onChange: (value: string) => void; group: string; filtered: boolean; reset: () => void;
}) {
  const { data: meta } = useCrmMeta();
  const lists = useContactLists(Boolean(meta?.can.import || meta?.can.create_campaigns));
  const [mode, setMode] = useState<'add' | 'delete' | 'remove' | 'create' | 'campaign'>();
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const options = (lists.data?.data ?? []).map(list => ({ value: String(list.id), label: list.name + ' (' + list.count + ')' }));
  const current = lists.data?.data.find(list => String(list.id) === value);
  const edit = useCrmMutation(async () => {
    if (mode === 'create') {
      const list = await crmApi.post<List>('/lists', { name: name.trim() });
      return { id: String(list.id), message: 'List ready' };
    }
    const id = mode === 'add' ? target : value;
    const result = await crmApi.post<{ changed: number }>('/lists/' + id, { action: mode, ids: mode === 'delete' ? undefined : selected });
    return { id: mode === 'delete' ? '' : value, message: mode === 'delete' ? 'List deleted' : result.changed + ' memberships updated' };
  }, { success: r => r.message });
  if (!meta?.can.import && !meta?.can.create_campaigns) return null;
  const close = () => { if (!edit.isPending) { setMode(undefined); setName(''); setTarget(''); } };
  const title = mode === 'delete' ? 'Delete list' : mode === 'remove' ? 'Remove from list' : mode === 'add' ? 'Add to list' : 'Create list';
  return <>
    {lists.error && <ErrorNote error={lists.error} onRetry={() => lists.refetch()} />}
    <div className="flex flex-wrap items-center gap-2">
      <FilterSelect label="List" allLabel="All lists" options={options} value={value} onChange={onChange} />
      {meta.can.import && <Button size="sm" variant="outline" onClick={() => setMode('create')}><ListPlus className="mr-1.5 h-4 w-4" />Create list</Button>}
      {current && meta.can.create_campaigns && <Button size="sm" variant="outline" disabled={filtered || !current.count}
        onClick={() => setMode('campaign')}><Mail className="mr-1.5 h-4 w-4" />Email list</Button>}
      {current && meta.can.import && <Button size="sm" variant="ghost" aria-label="Delete list" onClick={() => setMode('delete')}><Trash2 className="h-4 w-4" /></Button>}
      {selected.length > 0 && meta.can.import && <>
        {!!options.length && <Button size="sm" onClick={() => setMode('add')}>Add to list</Button>}
        {current && <Button size="sm" variant="outline" onClick={() => setMode('remove')}>Remove from list</Button>}
      </>}
      {current && filtered && meta.can.create_campaigns && <span className="text-xs text-muted-foreground">Clear search and extra filters to email this list.</span>}
    </div>
    {mode === 'campaign' && current && <CreateDialog kind="campaign" list={{ ...current, group }} onClose={close} />}
    <Dialog open={Boolean(mode && mode !== 'campaign')} onOpenChange={open => { if (!open) close(); }}>
      <DialogContent className="crm-root sm:max-w-md">
        <DialogHeader><DialogTitle>{title}</DialogTitle>
          <DialogDescription>{mode === 'delete' ? 'Delete “' + current?.name + '”? Contacts stay in the CRM. Unsent campaigns for this list will lose their audience.'
            : mode === 'create' ? 'Organize contacts without duplicating them. An existing name opens the same list.'
            : mode === 'remove' ? 'Remove ' + selected.length + ' from “' + current?.name + '”? Contacts stay in the CRM.' : 'Add ' + selected.length + ' selected contacts. Existing members are skipped.'}</DialogDescription>
        </DialogHeader>
        {mode === 'create' && <Field label="List name">{id => <TextInput id={id} maxLength={100} value={name} onChange={e => setName(e.target.value)} />}</Field>}
        {mode === 'add' && <Field label="Destination">{id => <Select id={id} value={target} options={options} placeholder="Choose a list" onChange={e => setTarget(e.target.value)} />}</Field>}
        <DialogFooter><Button variant="outline" disabled={edit.isPending} onClick={close}>Cancel</Button>
          <Button variant={mode === 'delete' ? 'destructive' : 'default'} disabled={edit.isPending || (mode === 'create' && !name.trim()) || (mode === 'add' && !target)}
            onClick={() => edit.mutate(undefined, { onSuccess: r => { onChange(r.id); reset(); setMode(undefined); setName(''); setTarget(''); } })}>{title}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
