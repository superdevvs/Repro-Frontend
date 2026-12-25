import { useEffect, useRef } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Captions, GripVertical, Images, ListOrdered, Music2, UserRound } from 'lucide-react';
import { Thumb } from './ReelFrame';
import { startAt, type Recipe, type Shot } from './reelModel';

type Props = {
  recipe: Recipe;
  current: number;
  time: number;
  urls: Record<string, string>;
  select: (index: number) => void;
  move: (from: number, to: number) => void;
  takes: (chooseHost: boolean) => void;
  edit: (tab: string) => void;
};

function Scene({
  shot,
  index,
  selected,
  urls,
  select,
  position,
}: {
  shot: Shot;
  index: number;
  selected: boolean;
  urls: Props['urls'];
  select: Props['select'];
  position: number;
}) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } =
    useSortable({ id: index });
  return (
    <div
      ref={setNodeRef}
      className="rs-scene"
      style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 1 : 0 }}
    >
      <button aria-label={'Shot ' + (index + 1)} aria-pressed={selected} onClick={() => select(index)}>
        <Thumb shot={shot} urls={urls} />
        <span>{shot.sec}s</span>
        {selected && <i style={{ left: position * 100 + '%' }} />}
      </button>
      <button
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={'Drag shot ' + (index + 1)}
      >
        <GripVertical />
      </button>
    </div>
  );
}

export function MobileScenes({ recipe, current, time, urls, select, move, takes, edit }: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const track = useRef<HTMLDivElement>(null);
  useEffect(() => {
    track.current?.children[current]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [current]);
  return (
    <section className="rs-scenes">
      <header>
        <h2>Scenes</h2>
        <small>Drag to reorder</small>
        <button onClick={() => takes(false)}>
          <Images />
          Photos
        </button>
      </header>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={({ active, over }) => {
          if (over && active.id !== over.id) move(Number(active.id), Number(over.id));
        }}
      >
        <SortableContext items={recipe.shots.map((_, i) => i)} strategy={horizontalListSortingStrategy}>
          <div ref={track} className="rs-scene-strip">
            {recipe.shots.map((shot, i) => (
              <Scene
                key={i}
                index={i}
                shot={shot}
                selected={i === current}
                position={(time - startAt(recipe, i)) / shot.sec}
                urls={urls}
                select={select}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      <nav aria-label="Video tools">
        <button onClick={() => takes(true)}>
          <UserRound />
          Host
        </button>
        <button onClick={() => edit('Music')}>
          <Music2 />
          Audio
        </button>
        <button onClick={() => edit('Text')}>
          <Captions />
          Captions
        </button>
        <button onClick={() => edit('Shots')}>
          <ListOrdered />
          Order
        </button>
      </nav>
    </section>
  );
}
