import { useEffect, useState } from 'react';
import { inkOnPaper, type Brand } from '../printModel';
import { loadLibrary } from '../printStore';
import type { Publication } from './publication';

type Details = Partial<Pick<Publication, 'brand' | 'contact' | 'ink'>>;

function publicationDetails(kit: Brand): Details {
  const brand = (kit.firm || kit.agent).trim();
  const agent = kit.firm && kit.agent !== kit.firm ? kit.agent : '';
  const contact = [agent, kit.phone, kit.website].filter(Boolean).join(' · ');
  const details: Details = {};
  if (brand && brand.length <= 65) details.brand = brand;
  if (contact && contact.length <= 135) details.contact = contact;
  // The same ink is used on cream pages and behind cream and gold type.
  if (/^#[\da-f]{6}$/i.test(kit.ink) && inkOnPaper(kit.ink, '#ffdf9f') === kit.ink) details.ink = kit.ink;
  return details;
}

export function PublicationBrandKit({ scope, apply }: { scope: string; apply: (details: Details) => void }) {
  const [kit, setKit] = useState<Brand>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void loadLibrary(scope)
      .then(({ brand }) => {
        if (active) setKit(brand);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => { active = false; };
  }, [scope]);

  if (failed) return <small role="status">Brand Kit unavailable. Enter details below.</small>;
  if (!kit) return null;
  const details = publicationDetails(kit);
  const tooLong = (!details.brand && !!(kit.firm || kit.agent)) ||
    (!details.contact && !!(kit.phone || kit.website || (kit.firm && kit.agent && kit.agent !== kit.firm)));
  return (
    <>
      {Object.keys(details).length > 0 && (
        <button className="pub-item" aria-label="Use Brand Kit details" onClick={() => apply(details)}>
          <span>
            Use Brand Kit details
            <small>{[details.brand, details.contact, details.ink].filter(Boolean).join(' · ')}</small>
          </span>
        </button>
      )}
      {tooLong && <small>Long Brand Kit fields won’t fit. Enter shorter versions below.</small>}
      {kit.ink && !details.ink && <small>Keeping the template ink for contrast with light text.</small>}
    </>
  );
}
