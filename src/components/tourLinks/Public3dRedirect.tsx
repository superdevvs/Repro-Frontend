import { withTourUnit } from '@/features/shoot-units/unitTourData';
import { InlineSpinner } from '@/components/ui/inline-spinner';
import { BrandLoader } from '@/components/ui/brand-loader';
import { useEffect, useMemo, useState } from 'react';
import { API_BASE_URL } from '@/config/env';
import { Public3dTourViewer } from './Public3dTourViewer';
import { resolvePublicZillowSources } from './publicZillowTour';
import {
  normalizePublicTourUrl,
  resolvePublicIguideSources,
  type PublicIguideSources,
} from './publicIguideModel';
import NotFound from '@/pages/NotFound';

type Variant = 'branded' | 'mls';
type Provider = 'matterport' | 'iguide' | 'zillow';
type LooseRecord = Record<string, unknown>;

type Public3dRedirectProps = {
  variant: Variant;
};

const asRecord = (value: unknown): LooseRecord =>
  value && typeof value === 'object' ? (value as LooseRecord) : {};

const firstUrl = (...values: unknown[]): string => {
  for (const value of values) {
    const url = normalizePublicTourUrl(value);
    if (url) return url;
  }
  return '';
};

export const Public3dRedirect = ({ variant }: Public3dRedirectProps) => {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const shootId = params.get('shootId');
  const unitId = params.get('unitId');
  const requestedProvider = params.get('provider');
  const provider: Provider | null =
    requestedProvider === 'matterport' || requestedProvider === 'iguide' || requestedProvider === 'zillow'
      ? requestedProvider
      : null;
  const [message, setMessage] = useState<string>();
  const [missing, setMissing] = useState(false);
  const [inlineIguide, setInlineIguide] = useState<PublicIguideSources | null>(null);
  const [inlineZillow, setInlineZillow] = useState('');

  const fallbackPath = variant === 'mls' ? '/tour/mls' : '/tour/branded';
  const fallbackUrl = shootId
    ? withTourUnit(`${fallbackPath}?shootId=${encodeURIComponent(shootId)}`, unitId)
    : fallbackPath;

  useEffect(() => {
    if (!shootId || !/^[1-9][0-9]*$/.test(shootId)) {
      setMissing(true);
      return;
    }

    const controller = new AbortController();

    const openTour = async () => {
      try {
        const endpoint = variant === 'mls' ? 'mls' : 'branded';
        const response = await fetch(
          withTourUnit(`${API_BASE_URL}/api/public/shoots/${encodeURIComponent(shootId)}/${endpoint}`, unitId),
          { signal: controller.signal },
        );
        if (response.status === 403 || response.status === 404 || response.status === 410) {
          setMissing(true);
          return;
        }
        if (!response.ok) throw new Error(`Tour request failed (${response.status})`);

        const payload = asRecord(await response.json());
        const links = asRecord(payload.tour_links);
        const iguideSources = resolvePublicIguideSources(payload, variant);

        const providerTargets: Record<Provider, string> = {
          matterport: variant === 'mls'
            ? firstUrl(payload.matterport_url, links.matterport_mls)
            : firstUrl(payload.matterport_url, links.matterport_branded, links.matterport),
          iguide: iguideSources.inlineUrl,
          zillow: resolvePublicZillowSources(payload, variant).tourUrl,
        };
        const resolvedProvider = provider || (
          providerTargets.iguide ? 'iguide'
            : providerTargets.matterport ? 'matterport'
              : providerTargets.zillow ? 'zillow'
                : null
        );
        const target = resolvedProvider ? providerTargets[resolvedProvider] : '';

        if (resolvedProvider === 'iguide' || provider === 'iguide') {
          setInlineIguide(iguideSources);
          setMessage('');
          return;
        }

        if (!target) {
          setMessage('The 3D walkthrough is not available yet.');
          return;
        }

        if (resolvedProvider === 'zillow') {
          setInlineZillow(target);
          setMessage('');
          return;
        }

        window.location.replace(target);
      } catch (error) {
        if ((error as Error).name !== 'AbortError') {
          console.error('Unable to open 3D tour:', error);
          setMessage('We could not open the 3D walkthrough.');
        }
      }
    };

    void openTour();
    return () => controller.abort();
  }, [provider, shootId, unitId, variant]);

  if (missing) {
    return <NotFound />;
  }

  if (inlineIguide || inlineZillow) {
    return (
      <main className="dark min-h-screen bg-[#060a0e] px-4 py-8 text-white sm:px-6">
        <div className="mx-auto max-w-6xl">
          {variant === 'branded' && (
            <img src="/REPRO-HQ.png" alt="R/E Pro Photos" className="mx-auto mb-7 w-52 max-w-full" />
          )}
          <Public3dTourViewer
            iguideInlineUrl={inlineIguide?.inlineUrl}
            iguideOpenUrl={inlineIguide?.openUrl}
            zillowUrl={inlineZillow}
            initialProvider={inlineZillow ? 'zillow' : 'iguide'}
            showUnavailable
            heading={inlineZillow ? 'Zillow 3D Tour' : 'iGUIDE 3D Tour'}
            className="mt-0 max-w-none px-0"
          />
          <div className="mt-5 text-center">
            <a className="text-sm text-[#75bfff] underline" href={fallbackUrl}>
              View the full property tour
            </a>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#060a0e] px-6 text-white">
      <div className="max-w-md text-center">
        {/* The MLS variant is an unbranded route: it may be posted where agent,
            brokerage and photographer identity is not allowed, and this page is
            the terminal state when no compliant destination resolves. Matches
            OgCardRenderer::drawWordmark. */}
        {variant === 'branded' && message && (
          <img src="/REPRO-HQ.png" alt="R/E Pro Photos" className="mx-auto mb-8 w-64 max-w-full" />
        )}
        {message === undefined && (variant === 'branded'
          ? <BrandLoader className="page-loading-logo mx-auto mb-5" />
          : <InlineSpinner className="mx-auto mb-5 h-10 w-10" />)}
        <p className="text-base text-white/75">{message ?? 'Opening the 3D walkthrough…'}</p>
        <a className="mt-5 inline-block text-sm text-[#75bfff] underline" href={fallbackUrl}>
          View the property tour instead
        </a>
      </div>
    </main>
  );
};
