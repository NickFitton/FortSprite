import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "#/components/ui/item";
import { toast } from "#/components/ui/toast";

type Sprite = { id: number; name: string; description: string };

export function SeasonSpriteList({
  sprites,
  onReorder,
  onRemove,
}: {
  sprites: Sprite[];
  onReorder: (ids: number[]) => Promise<void>;
  onRemove: (sprite: Sprite) => void;
}) {
  const [pendingOrder, setPendingOrder] = useState<Sprite[] | null>(null);
  const [saving, setSaving] = useState(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const items = pendingOrder ?? sprites;

  return (
    <>
      <output className="text-sm text-muted-foreground">
        {saving
          ? "Saving sprite order…"
          : "Drag the handles to reorder. With a handle focused, press Space, use arrow keys, then Space to drop."}
      </output>
      {items.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No sprites in this season yet.
        </p>
      )}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={async ({ active, over }) => {
          if (saving || !over || active.id === over.id) return;
          const from = items.findIndex(({ id }) => id === active.id);
          const to = items.findIndex(({ id }) => id === over.id);
          if (from < 0 || to < 0) return;
          const reordered = arrayMove(items, from, to);
          setPendingOrder(reordered);
          setSaving(true);
          try {
            await onReorder(reordered.map(({ id }) => id));
            toast.add({ title: "Sprite order saved" });
          } catch {
            toast.add({
              title: "Couldn't save sprite order",
              description:
                "The previous order has been restored. Please try again.",
            });
          } finally {
            setPendingOrder(null);
            setSaving(false);
          }
        }}
      >
        <SortableContext
          items={items.map(({ id }) => id)}
          strategy={verticalListSortingStrategy}
        >
          {items.map((sprite) => (
            <SortableSprite
              key={sprite.id}
              sprite={sprite}
              disabled={saving}
              onRemove={() => onRemove(sprite)}
            />
          ))}
        </SortableContext>
      </DndContext>
    </>
  );
}

function SortableSprite({
  sprite,
  disabled,
  onRemove,
}: {
  sprite: Sprite;
  disabled: boolean;
  onRemove: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: sprite.id, disabled });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? "relative z-10 opacity-70" : undefined}
    >
      <Item variant="outline" className="bg-card">
        <Button
          variant="ghost"
          size="icon"
          disabled={disabled}
          className="touch-none cursor-grab active:cursor-grabbing"
          aria-label={`Reorder ${sprite.name}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical aria-hidden="true" />
        </Button>
        <ItemContent>
          <ItemTitle>{sprite.name}</ItemTitle>
          <ItemDescription className="whitespace-pre-line">
            {sprite.description}
          </ItemDescription>
        </ItemContent>
        <ItemActions>
          <Button
            variant="destructive"
            size="sm"
            disabled={disabled}
            onClick={onRemove}
          >
            Remove
          </Button>
        </ItemActions>
      </Item>
    </div>
  );
}
