import { useShootUnitScope } from '@/features/shoot-units/useShootUnitScope';
import type { ShootDetailsMediaTabProps } from '../ShootDetailsMediaTab';
import { useShootDetailsMediaTab } from './useShootDetailsMediaTab';

export default function ShootDetailsMediaTabContent(props: ShootDetailsMediaTabProps) {
  const { activeUnitId } = useShootUnitScope(props.shoot);
  return <ScopedMediaTab key={`${props.shoot.id}:${activeUnitId ?? 'property'}`} {...props} />;
}

function ScopedMediaTab(props: ShootDetailsMediaTabProps) {
  return useShootDetailsMediaTab(props);
}
