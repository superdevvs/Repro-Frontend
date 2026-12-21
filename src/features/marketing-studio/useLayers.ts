import { useState } from 'react';
import type { Layer } from './layers';
export function useLayers(layers: Layer[] = [], change: (layers: Layer[], group?: string) => void) {
  const [selected, select] = useState('');
  const [drawing, draw] = useState(false);
  const index = layers.findIndex((l) => l.id === selected);
  const item = layers[index];
  function add(l: Layer) {
    if (layers.length >= 60) return;
    select(l.id);
    change([...layers, l]);
  }
  function edit(id: string, props: Partial<Layer>) {
    // Group a continuous drag, slider or typing gesture, never separate structural actions.
    const fields = Object.keys(props);
    const group = fields.every((key) =>
      ['text', 'x', 'y', 'w', 'h', 'size', 'opacity', 'angle', 'color', 'fill'].includes(key),
    )
      ? id + ':' + fields.join(',')
      : undefined;
    change(
      layers.map((l) => (l.id === id ? { ...l, ...props } : l)),
      group,
    );
  }
  function remove() {
    if (!item?.locked) {
      change(layers.filter((l) => l !== item));
      select('');
    }
  }
  function move(step: number) {
    const next = layers.slice();
    next.splice(index, 1);
    next.splice(index + step, 0, item);
    change(next);
  }
  return { layers, selected, select, drawing, draw, index, item, add, edit, remove, move };
}
