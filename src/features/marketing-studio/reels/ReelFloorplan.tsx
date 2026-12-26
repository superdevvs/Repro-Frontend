import type { useReelFloorplan } from './useReelFloorplan';

export function ReelFloorplanPicker({
  state,
  disabled,
  onChange,
}: {
  state: ReturnType<typeof useReelFloorplan>;
  disabled: boolean;
  onChange: () => void;
}) {
  const { shootId, current } = state;
  return (
    <section className="rs-take-note">
      <strong>Matching floor plan required</strong>
      {!shootId ? (
        <p>
          Choose photos from one listing with a released floor plan. Uploads cannot be matched to a shoot.
        </p>
      ) : !current ? (
        <p role="status">Checking floor plans for this shoot…</p>
      ) : current.error || !current.plans.length ? (
        <>
          <p role="status">
            {current.error
              ? 'Unable to check this shoot’s floor plans.'
              : 'No eligible floor plans for these photos. Choose a listing with a released plan.'}
          </p>
          <button type="button" disabled={disabled} onClick={state.retry}>
            Check again
          </button>
        </>
      ) : (
        <>
          <p>Choose the layout that matches your route. Studio uses it only to guide the room sequence.</p>
          <select
            aria-label="Floor plan for this shoot"
            required
            disabled={disabled}
            value={current.selected?.fileId ?? ''}
            onChange={(event) => {
              state.choose(event.target.value);
              onChange();
            }}
          >
            <option value="">Choose a floor plan</option>
            {current.plans.map((plan) => (
              <option key={plan.fileId} value={plan.fileId}>
                {plan.name}
              </option>
            ))}
          </select>
        </>
      )}
    </section>
  );
}
