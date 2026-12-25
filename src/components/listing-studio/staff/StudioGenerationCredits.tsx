import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Coins, InfinityIcon, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { forgetStudioAction, studioActionKey } from '@/lib/listingStudioPurchase';
import { studioBillingRole } from '@/lib/studioBillingAccess';
import { GenerationBreakdown } from '../GenerationBreakdown';
import { normalizeApiError } from '@/services/apiError';
import { studioGenerationCredits, type GenerationAccount } from '@/services/studioGenerationCredits';
import { formatUserRoleLabel } from '@/utils/userRoleLabels';

const queryRoot = 'studio-generation-credits';
const format = new Intl.NumberFormat();

export function StudioGenerationCredits({ actorId, repsOnly = false }: { actorId: string; repsOnly?: boolean }) {
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [account, setAccount] = useState<GenerationAccount>();
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(input.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [input]);
  const currentSearch = Boolean(search && input.trim() === search && !account);
  const accounts = useQuery({
    queryKey: [queryRoot, actorId, repsOnly ? 'reps' : 'all', 'search', search],
    queryFn: async ({ signal }) => {
      const matches = await studioGenerationCredits.search(search, signal);
      return repsOnly ? matches.filter(item => studioBillingRole(item.role) === 'salesrep') : matches;
    },
    enabled: currentSearch, staleTime: 30000,
  });
  return <section className="max-w-2xl space-y-5" aria-labelledby="generation-wallet-title">
    <header><h2 id="generation-wallet-title" className="text-lg font-semibold tracking-tight">Top up generation credits</h2>
      <p className="mt-1 text-sm text-muted-foreground">{repsOnly
        ? 'Add extra Listing Studio photo generations to a sales rep’s monthly allowance. All photo presets share this balance.'
        : 'Add credits to an account’s shared balance for lightbox photo presets.'}</p></header>
    {account ? <AccountTopUp key={account.id} actorId={actorId} account={account} repsOnly={repsOnly} changeAccount={() => setAccount(undefined)} /> :
      <div className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
        <Label htmlFor="generation-account-search">{repsOnly ? 'Find a sales rep' : 'Find an account'}</Label>
        <div className="relative"><Search aria-hidden="true" className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input type="search" id="generation-account-search" className="min-h-10 pl-9" maxLength={100}
            value={input} onChange={event => setInput(event.target.value)} placeholder="Search by name or email" /></div>
        {currentSearch && accounts.isPending && <p role="status" className="text-sm text-muted-foreground">Finding accounts…</p>}
        {currentSearch && accounts.isError && <p role="alert" className="flex items-center gap-2 text-sm">Accounts could not be loaded. <Button size="sm" variant="outline" onClick={() => void accounts.refetch()}>Try again</Button></p>}
        {currentSearch && accounts.data?.length === 0 && <p role="status" className="text-sm text-muted-foreground">No accounts match this search.</p>}
        {currentSearch && Boolean(accounts.data?.length) && <ul aria-label="Matching accounts" className="divide-y">
          {accounts.data?.map(item => <li key={item.id}><button type="button" onClick={() => setAccount(item)}
            className="flex w-full items-center justify-between gap-3 rounded px-2 py-3 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
            <span className="min-w-0"><strong className="block truncate text-sm">{item.name}</strong><span className="block truncate text-xs text-muted-foreground">{item.email}</span></span>
            <span className="shrink-0 text-xs text-muted-foreground">{formatUserRoleLabel(item.role)}</span>
          </button></li>)}</ul>}
      </div>}
  </section>;
}

function AccountTopUp({ actorId, account, changeAccount, repsOnly }: {
  actorId: string; account: GenerationAccount; changeAccount: () => void; repsOnly: boolean;
}) {
  const cache = useQueryClient();
  const balanceKey = [queryRoot, actorId, repsOnly ? 'reps' : 'all', 'balance', account.id];
  const balance = useQuery({ queryKey: balanceKey, queryFn: async ({ signal }) => {
    const data = await studioGenerationCredits.balance(account.id, signal);
    if (data.id !== account.id || (repsOnly && studioBillingRole(data.role) !== 'salesrep')) throw Error('Account changed');
    return data;
  } });
  const [input, setInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [added, setAdded] = useState<number>();
  const lock = useRef(false);
  const amount = Number(input);
  const valid = /^\d+$/.test(input) && Number.isSafeInteger(amount) && amount > 0 && amount <= 1000000;
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || !balance.data || balance.isError || lock.current) return;
    lock.current = true; setSaving(true); setError(''); setAdded(undefined);
    const scope = 'generation-grant:' + actorId + ':' + account.id;
    const action = String(amount);
    try {
      const result = await studioGenerationCredits.topUp(account.id, amount, studioActionKey(scope, action));
      await cache.cancelQueries({ queryKey: balanceKey, exact: true });
      cache.setQueryData(balanceKey, result.data);
      forgetStudioAction(scope, action);
      setInput(''); setAdded(result.grant.amount);
    } catch (cause) {
      setError(normalizeApiError(cause).message);
    } finally { lock.current = false; setSaving(false); }
  }
  return <form onSubmit={submit} className="space-y-5 rounded-xl border bg-card p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0">
      <h3 className="break-words font-semibold">{account.name}</h3><p className="break-all text-sm text-muted-foreground">{account.email}</p>
    </div><Button type="button" size="sm" variant="outline" disabled={saving} onClick={changeAccount}>Change account</Button></div>
    {balance.data && !balance.isError ? <div className="flex flex-wrap items-center gap-3 rounded-lg bg-muted/60 p-3"><Coins aria-hidden="true" className="h-5 w-5 text-primary" />
      <div><p className="text-xs text-muted-foreground">Shared generation credits</p>
        <strong className="text-xl tabular-nums">{format.format(balance.data.shared_remaining)}</strong></div>
      {balance.data.unlimited && <span className="ml-auto inline-flex items-center gap-1.5 text-xs font-medium"><InfinityIcon size={15} aria-hidden="true" />Unlimited edits</span>}
      <GenerationBreakdown balance={balance.data} />
    </div> : balance.isPending ? <p role="status" className="text-sm text-muted-foreground">Loading balance…</p> :
      <p role="alert" className="flex items-center gap-2 text-sm">Balance could not be loaded. <Button type="button" size="sm" variant="outline" onClick={() => void balance.refetch()}>Try again</Button></p>}
    <div className="space-y-2"><Label htmlFor="generation-grant-amount">Credits to add</Label>
      <div className="flex flex-wrap items-center gap-2"><Input id="generation-grant-amount" type="number" inputMode="numeric" className="w-32 min-h-10" min={1} max={1000000} step={1}
        placeholder="0" value={input} disabled={saving} onChange={event => { setInput(event.target.value); setError(''); setAdded(undefined); }} />
        <Button type="submit" disabled={!valid || !balance.data || balance.isError || saving}>{saving ? 'Adding credits…' : 'Add credits'}</Button></div>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {added != null && <p role="status" className="flex items-center gap-2 text-sm"><Check size={16} aria-hidden="true" />
      Added {format.format(added)} {added === 1 ? 'credit' : 'credits'} to {account.name}.</p>}
  </form>;
}
