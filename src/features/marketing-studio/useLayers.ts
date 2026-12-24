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
      ['text', 'x', 'y', 'w', 'h', 'size', 'tracking', 'opacity', 'angle', 'color', 'fill'].includes(key),
    )
      ? id + ':' + fields.join(',')
      : undefined;
    change(
      layers.map((l) => (l.id === id ? { ...l, ...props } : l)),
      group,
    );
  }
  function remove() {
    if (item && !item.locked) {
      change(layers.filter((l) => l !== item));
      select('');
    }
  }
  function reorder(id: string, to: number) {
    const from = layers.findIndex((l) => l.id === id);
    if (from < 0 || from === to || to < 0 || to >= layers.length || layers[from].locked) return;
    const next = layers.slice();
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    select(id);
    change(next);
  }
  function move(step: number) {
    if (item) reorder(item.id, index + step);
  }
  function duplicate() {
    if (item && !item.locked)
      add({
        ...item,
        id: crypto.randomUUID(),
        x: Math.min(1 - item.w, item.x + 0.03),
        y: Math.min(1 - item.h, item.y + 0.03),
      });
  }
  return {
    layers,
    selected,
    select,
    drawing,
    draw,
    index,
    item,
    add,
    edit,
    remove,
    move,
    reorder,
    duplicate,
  };
}
