import { RobbieIcon, type RobbieIconProps } from './RobbieIcon';

// The particle field samples this compound path in the original 87-unit coordinate space.
// Its counter-wound windows work with Canvas's default nonzero fill rule.
export const REPRO_AI_ICON_PATH = 'M74.0137 30.8125V79.75H8.76367V30.8125L41.3887 7.25L74.0137 30.8125ZM23.9887 44.5q-1.55 0 -1.55 1.55v11.9q0 1.55 1.55 1.55h11.3q1.55 0 1.55 -1.55v-11.9q0 -1.55 -1.55 -1.55ZM47.4887 44.5q-1.55 0 -1.55 1.55v11.9q0 1.55 1.55 1.55h11.3q1.55 0 1.55 -1.55v-11.9q0 -1.55 -1.55 -1.55Z';

export function ReproAiIcon(props: RobbieIconProps) {
  const { size = 87, className, label, state, useSolid, motion } = props;

  // Preserve the original static, tintable navigation contract for callers without a state.
  if (useSolid && state === undefined && (motion === undefined || motion === 'off')) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 100 100"
        width={size}
        height={size}
        className={className}
        role={label ? 'img' : undefined}
        aria-label={label || undefined}
        aria-hidden={label ? undefined : true}
        focusable="false"
      >
        <path d={REPRO_AI_ICON_PATH} transform="translate(8.6113 6.5)" fill="currentColor" />
      </svg>
    );
  }

  return <RobbieIcon {...props} size={size} motion={motion ?? (state ? 'auto' : 'off')} />;
}
