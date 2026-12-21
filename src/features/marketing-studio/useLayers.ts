import { useState } from 'react';
import type { Layer } from './layers';
export function useLayers(layers: Layer[] = [], change: (layers: Layer[]) => void) {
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
    change(layers.map((l) => (l.id === id ? { ...l, ...props } : l)));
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
