import { useQuery } from "convex/react";
import { History } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Skeleton } from "#/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";

type Sprite = {
  id: number;
  name: string;
};

type Variant = {
  id: number;
  name: string;
};

type SpriteVariant = {
  id: number;
  isReleased: boolean;
  imageStorageId: string | null;
  sprite: Pick<Sprite, "id">;
  variant: Pick<Variant, "id">;
  /** The most recent earlier season this sprite variant was unvaulted from. */
  returningFrom?: {
    id: number;
    name: string;
    chapterNumber: number;
    seasonNumber: number;
  } | null;
};

type ReturningSeason = NonNullable<SpriteVariant["returningFrom"]>;

function newestFirst(a: ReturningSeason, b: ReturningSeason) {
  return b.chapterNumber - a.chapterNumber || b.seasonNumber - a.seasonNumber;
}

type UserCollection = {
  spriteVariantId: number;
  status: string;
  isCarriedOver?: boolean;
};

export type SpriteVariantTableSelection<
  TSprite extends Sprite,
  TVariant extends Variant,
  TSpriteVariant extends SpriteVariant,
> = {
  sprite: TSprite;
  variant: TVariant;
  spriteVariant: TSpriteVariant | undefined;
};

type SpriteVariantTableProps<
  TSprite extends Sprite,
  TVariant extends Variant,
  TSpriteVariant extends SpriteVariant,
> = {
  sprites: TSprite[];
  variants: TVariant[];
  spriteVariants: TSpriteVariant[];
  userCollections?: UserCollection[];
  hideReleasedStatus?: boolean;
  hideMissingSpriteVariantDetails?: boolean;
  onClick: (
    selection: SpriteVariantTableSelection<TSprite, TVariant, TSpriteVariant>,
  ) => void;
};

export function SpriteVariantTable<
  TSprite extends Sprite,
  TVariant extends Variant,
  TSpriteVariant extends SpriteVariant,
>(props: SpriteVariantTableProps<TSprite, TVariant, TSpriteVariant>) {
  const { sprites, variants, spriteVariants } = props;
  // Keep a sprite's row together even when its variants last appeared in different seasons.
  const latestSeason = new Map<number, ReturningSeason>();
  for (const { sprite, returningFrom } of spriteVariants) {
    if (!returningFrom) continue;
    const previous = latestSeason.get(sprite.id);
    if (!previous || newestFirst(returningFrom, previous) < 0) {
      latestSeason.set(sprite.id, returningFrom);
    }
  }

  if (!latestSeason.size) {
    return <SpriteTable {...props} />;
  }

  const seasons = new Map<number, ReturningSeason>();
  for (const season of latestSeason.values()) {
    seasons.set(season.id, season);
  }

  function renderGroup(title: string, seasonId?: number) {
    const rows = sprites.filter(
      (sprite) => latestSeason.get(sprite.id)?.id === seasonId,
    );
    if (!rows.length) return null;

    const items = spriteVariants.filter(
      (item) => latestSeason.get(item.sprite.id)?.id === seasonId,
    );
    const variantIds = new Set(items.map((item) => item.variant.id));

    return (
      <section key={seasonId ?? "new"}>
        <h2 className="px-4 text-lg font-semibold lg:px-0">{title}</h2>
        <SpriteTable
          {...props}
          label={title}
          sprites={rows}
          variants={variants.filter((variant) => variantIds.has(variant.id))}
          spriteVariants={items}
        />
      </section>
    );
  }

  return (
    <div className="space-y-8">
      {renderGroup("New sprites")}
      {Array.from(seasons.values())
        .sort(newestFirst)
        .map((season) =>
          renderGroup(
            `Returning from Chapter ${season.chapterNumber}, Season ${season.seasonNumber} · ${season.name}`,
            season.id,
          ),
        )}
    </div>
  );
}

function SpriteTable<
  TSprite extends Sprite,
  TVariant extends Variant,
  TSpriteVariant extends SpriteVariant,
>({
  label,
  sprites,
  variants,
  spriteVariants,
  userCollections = [],
  hideReleasedStatus = false,
  hideMissingSpriteVariantDetails = false,
  onClick,
}: SpriteVariantTableProps<TSprite, TVariant, TSpriteVariant> & {
  label?: string;
}) {
  const byVariantBySprite = useMemo(() => {
    return spriteVariants.reduce((bySprite, spriteVariant) => {
      const byVariant =
        bySprite.get(spriteVariant.sprite.id) ??
        new Map<number, TSpriteVariant>();
      byVariant.set(spriteVariant.variant.id, spriteVariant);
      bySprite.set(spriteVariant.sprite.id, byVariant);
      return bySprite;
    }, new Map<number, Map<number, TSpriteVariant>>());
  }, [spriteVariants]);
  const collectionBySpriteVariantId = useMemo(() => {
    return new Map(
      userCollections.map((collection) => [
        collection.spriteVariantId,
        collection,
      ]),
    );
  }, [userCollections]);

  return (
    <div className="sprite-variant-table">
      <Table aria-label={label} className="w-fit">
        <TableHeader>
          <TableRow>
            <TableHead className="w-[100px]">Sprite</TableHead>
            {variants.map((variant) => (
              <TableHead key={variant.id}>{variant.name}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {sprites.map((sprite) => {
            const byVariant = byVariantBySprite.get(sprite.id);
            return (
              <TableRow key={sprite.id}>
                <TableHead className="font-medium">{sprite.name}</TableHead>
                {variants.map((variant) => {
                  const spriteVariant = byVariant?.get(variant.id);
                  const status = spriteVariant
                    ? spriteVariant.isReleased
                      ? "Released"
                      : "Unreleased"
                    : "Undefined";
                  const collection = spriteVariant
                    ? collectionBySpriteVariantId.get(spriteVariant.id)
                    : undefined;
                  const collectionStatus = collection?.status;

                  return (
                    <TableCell
                      key={`${sprite.id}-${variant.id}`}
                      className="p-0"
                    >
                      <button
                        type="button"
                        data-collection-status={collectionStatus}
                        className={`flex min-h-10 cursor-pointer items-center text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset ${
                          collectionStatus === "MASTERED"
                            ? "bg-[#dfcf94] hover:bg-[#d3bf7a]"
                            : collectionStatus === "EXTRACTED"
                              ? "bg-blue-200 hover:bg-blue-300"
                              : "hover:bg-muted/50"
                        }`}
                        onClick={() =>
                          onClick({ sprite, variant, spriteVariant })
                        }
                      >
                        <SpriteVariantCell
                          imageStorageId={spriteVariant?.imageStorageId}
                          label={`${sprite.name} ${variant.name}`}
                          status={
                            (hideReleasedStatus && status === "Released") ||
                            (hideMissingSpriteVariantDetails &&
                              status === "Undefined")
                              ? undefined
                              : status
                          }
                          hideMissingSpriteVariantFallback={
                            hideMissingSpriteVariantDetails
                          }
                          returningFrom={spriteVariant?.returningFrom}
                          isCarriedOver={collection?.isCarriedOver ?? false}
                        />
                      </button>
                    </TableCell>
                  );
                })}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

function SpriteVariantCell({
  imageStorageId,
  label,
  status,
  hideMissingSpriteVariantFallback,
  returningFrom,
  isCarriedOver,
}: {
  imageStorageId: string | null | undefined;
  label: string;
  status: string | undefined;
  hideMissingSpriteVariantFallback: boolean;
  returningFrom: SpriteVariant["returningFrom"];
  isCarriedOver: boolean;
}) {
  const imageRef = useRef<HTMLImageElement>(null);
  const isMissingSpriteVariant = imageStorageId === undefined;
  const storedImageUrl = useQuery(
    api.storage.getUrl,
    imageStorageId ? { storageId: imageStorageId as Id<"_storage"> } : "skip",
  );
  const imageUrl =
    isMissingSpriteVariant && hideMissingSpriteVariantFallback
      ? null
      : (storedImageUrl ?? "/Default.webp");
  const [loadedImageUrl, setLoadedImageUrl] = useState<string | null>(null);

  const isImageLoading =
    imageUrl !== null &&
    ((Boolean(imageStorageId) && storedImageUrl === undefined) ||
      loadedImageUrl !== imageUrl);

  useEffect(() => {
    if (imageUrl && imageRef.current?.complete) {
      setLoadedImageUrl(imageUrl);
    }
  }, [imageUrl]);

  return (
    <div className="sprite-variant-cell relative size-24 shrink-0">
      {isImageLoading && (
        <Skeleton
          aria-hidden="true"
          className="absolute inset-0 size-full rounded-none"
        />
      )}
      {imageUrl && (
        <img
          ref={imageRef}
          src={imageUrl}
          alt={label}
          className={`absolute inset-0 size-full object-contain transition-opacity duration-150 ${
            isImageLoading ? "opacity-0" : "opacity-100"
          } ${imageStorageId ? "" : "brightness-0"}`}
          onLoad={() => setLoadedImageUrl(imageUrl)}
        />
      )}
      {returningFrom && (
        <span
          className="absolute top-1 left-1 rounded-full bg-violet-700 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white shadow-sm"
          title={`Unvaulted from Chapter ${returningFrom.chapterNumber}, Season ${returningFrom.seasonNumber} (${returningFrom.name})`}
        >
          Returning
        </span>
      )}
      {isCarriedOver && (
        <span
          className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-background/90 text-foreground shadow-sm"
          title="Carried over from an earlier season"
        >
          <History aria-hidden="true" className="size-3" />
          <span className="sr-only">Carried over from an earlier season</span>
        </span>
      )}
      {status && (
        <span className="absolute right-2 bottom-2 rounded-full bg-background/90 px-2 py-1 text-xs font-medium shadow-sm">
          {status}
        </span>
      )}
    </div>
  );
}
