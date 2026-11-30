import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { apiClient } from '@/services/api';
import { normalizeApiError } from '@/services/apiError';

type Connection = { connected: boolean; enabled: boolean };
const endpoint = '/integrations/higgsfield';

export function HiggsfieldIntegration() {
  const location = useLocation();
  const navigate = useNavigate();
  const [connection, setConnection] = useState<Connection | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [action, setAction] = useState<'connect' | 'disconnect' | null>(null);
  const [error, setError] = useState('');
  const [callback, setCallback] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const result = params.get('higgsfield');
    if (!result) return;
    if (result === 'cancelled') setCallback('Higgsfield authorization was cancelled.');
    if (result === 'reconnect_required') setCallback('The connection could not be completed. Try connecting again.');
    params.delete('higgsfield');
    navigate({ pathname: location.pathname, search: params.toString(), hash: location.hash }, { replace: true });
  }, [location, navigate]);

  useEffect(() => {
    if (location.hash === '#api-integrations') {
      document.getElementById('api-integrations')?.scrollIntoView?.({ block: 'start' });
    }
  }, [location.hash]);

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    setConnection(null);
    apiClient.get<Connection>(endpoint + '/status', { signal: controller.signal }).then(({ data }) => {
      if (controller.signal.aborted) return;
      if (typeof data?.connected !== 'boolean' || typeof data?.enabled !== 'boolean') {
        setError('Higgsfield connection status is unavailable.');
        return;
      }
      setConnection(data);
    }).catch(cause => {
      if (!controller.signal.aborted) setError(normalizeApiError(cause).message);
    });
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) { setAction(null); setAttempt(previous => previous + 1); }
    };
    window.addEventListener('pageshow', restore);
    return () => { controller.abort(); window.removeEventListener('pageshow', restore); };
  }, [attempt]);

  const connect = async () => {
    setAction('connect');
    setError('');
    setCallback('');
    try {
      const { data } = await apiClient.post<{ url: string }>(endpoint + '/connect');
      const url = new URL(data.url);
      if (url.origin !== 'https://higgsfield.ai' || url.username || url.password) {
        setError('The Higgsfield authorization link is invalid.');
        setAction(null);
        return;
      }
      window.location.assign(url.href);
    } catch (cause) {
      setError(normalizeApiError(cause).message);
      setAction(null);
    }
  };

  const disconnect = async () => {
    setAction('disconnect');
    setError('');
    setCallback('');
    try {
      await apiClient.delete(endpoint + '/connection');
      setAttempt(previous => previous + 1);
    } catch (cause) { setError(normalizeApiError(cause).message); }
    finally { setAction(null); }
  };

  return <Card>
    <CardHeader>
      <CardTitle>Higgsfield Ultra</CardTitle>
      <CardDescription>Topaz video enhancements use credits from the connected Higgsfield workspace.</CardDescription>
    </CardHeader>
    <CardContent className="space-y-4">
      {callback && <p role="status" className="text-sm">{callback}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {connection ? <>
        <dl className="grid gap-3 rounded-lg border p-4 text-sm sm:grid-cols-2">
          <div><dt className="text-muted-foreground">Workspace</dt><dd className="font-medium">{connection.connected ? 'Connected' : 'Disconnected'}</dd></div>
          <div><dt className="text-muted-foreground">Client video enhancement</dt><dd className="font-medium">{connection.connected ? (connection.enabled ? 'Enabled' : 'Off during pilot') : 'Off'}</dd></div>
        </dl>
        {connection.connected ? <AlertDialog>
          <AlertDialogTrigger asChild><Button variant="outline" disabled={!!action}>{action === 'disconnect' ? 'Disconnecting…' : 'Disconnect Higgsfield'}</Button></AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Disconnect Higgsfield?</AlertDialogTitle>
              <AlertDialogDescription>New video enhancements will need a connected workspace.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={disconnect}>Disconnect workspace</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog> : <Button disabled={!!action} onClick={connect}>{action === 'connect' ? 'Opening Higgsfield…' : 'Connect Higgsfield'}</Button>}
      </> : error ? <Button variant="outline" onClick={() => setAttempt(previous => previous + 1)}>Retry connection status</Button>
        : <p role="status" className="text-sm text-muted-foreground">Checking connection…</p>}
    </CardContent>
  </Card>;
}
