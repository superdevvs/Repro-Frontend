import { createContext, useContext, useState } from 'react';
import { useLocation } from 'react-router-dom';

type Choice = { section: string; compact: boolean };
type RailState = [Choice | null, (value: Choice | null) => void];

export const StudioRailContext = createContext<RailState | null>(null);

// The media layout outlives the separate Feed, Studio and vertical gallery routes.
export function useRailState(): RailState {
  const { pathname } = useLocation();
  const section = pathname.split('/')[2] || 'home';
  const [choice, setChoice] = useState<Choice | null>(null);
  if (choice && choice.section !== section) setChoice(null);
  return [choice, setChoice];
}

export function useStudioRail(section: string) {
  const shared = useContext(StudioRailContext);
  const local = useRailState();
  const [choice, setChoice] = shared ?? local;
  const compact = choice?.section === section ? choice.compact : section === 'social' || section === 'listing';
  return { compact, toggle: () => setChoice({ section, compact: !compact }) };
}
