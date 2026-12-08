import { useForm } from "@tanstack/react-form";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useMutation, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import * as z from "zod";
import { SeasonSpriteList } from "#/components/SeasonSpriteList";
import { SpriteVariantTable } from "#/components/SpriteVariantTable";
import { Button } from "#/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "#/components/ui/card";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "#/components/ui/item";
import { toast } from "#/components/ui/toast";
import { prisma } from "#/db";
import { requireAdmin } from "#/integrations/clerk/admin";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";

const seasonLabelSelect = {
  id: true,
  chapterNumber: true,
  seasonNumber: true,
} as const;

const getSeasonSpriteVariables = createServerFn({ method: "GET" })
  .validator(z.coerce.number().int().positive())
  .handler(async ({ data: seasonId }) => {
    await requireAdmin();

    const [season, otherSprites, otherVariants] = await Promise.all([
      prisma.season.findUniqueOrThrow({
        where: { id: seasonId },
        select: {
          sprites: {
            orderBy: [{ order: "asc" }, { spriteId: "asc" }],
            select: {
              sprite: { select: { id: true, name: true, description: true } },
            },
          },
          variants: {
            orderBy: [{ order: "asc" }, { variantId: "asc" }],
            select: {
              variant: { select: { id: true, name: true, effect: true } },
            },
          },
          spriteVariants: {
            orderBy: { spriteVariantId: "asc" },
            select: {
              isReleased: true,
              spriteVariant: {
                select: {
                  id: true,
                  sprite: { select: { id: true, name: true } },
                  variant: { select: { id: true, name: true } },
                  imageUrl: true,
                  imageStorageId: true,
                },
              },
            },
          },
        },
      }),
      prisma.sprite.findMany({
        where: { seasons: { none: { seasonId } } },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          _count: { select: { spriteVariants: true } },
          seasons: { select: { season: { select: seasonLabelSelect } } },
        },
      }),
      prisma.variant.findMany({
        where: { seasons: { none: { seasonId } } },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          effect: true,
          seasons: { select: { season: { select: seasonLabelSelect } } },
        },
      }),
    ]);

    return {
      sprites: season.sprites.map(({ sprite }) => sprite),
      variants: season.variants.map(({ variant }) => variant),
      spriteVariants: season.spriteVariants.map(
        ({ isReleased, spriteVariant }) => ({ ...spriteVariant, isReleased }),
      ),
      returningSprites: otherSprites.map(({ seasons, _count, ...sprite }) => ({
        ...sprite,
        spriteVariantCount: _count.spriteVariants,
        seasons: seasons.map(({ season }) => season),
      })),
      existingVariants: otherVariants.map(({ seasons, ...variant }) => ({
        ...variant,
        seasons: seasons.map(({ season }) => season),
      })),
    };
  });

const saveSpriteVariantSchema = z.object({
  seasonId: z.number().int().positive(),
  spriteId: z.number().int().positive(),
  variantId: z.number().int().positive(),
  isReleased: z.boolean(),
  imageUrl: z.string().url().nullable(),
  imageStorageId: z.string().nullable(),
});

const saveSpriteVariant = createServerFn({ method: "POST" })
  .validator(saveSpriteVariantSchema)
  .handler(async ({ data }) => {
    await requireAdmin();

    const [seasonSprite, seasonVariant] = await Promise.all([
      prisma.seasonSprite.findUnique({
        where: {
          seasonId_spriteId: {
            seasonId: data.seasonId,
            spriteId: data.spriteId,
          },
        },
        select: { spriteId: true },
      }),
      prisma.seasonVariant.findUnique({
        where: {
          seasonId_variantId: {
            seasonId: data.seasonId,
            variantId: data.variantId,
          },
        },
        select: { variantId: true },
      }),
    ]);

    if (!seasonSprite || !seasonVariant) {
      throw new Error("The sprite or variant does not belong to this season.");
    }

    const image = {
      imageUrl: data.imageUrl,
      imageStorageId: data.imageStorageId,
    };

    return prisma.$transaction(async (tx) => {
      // The image belongs to the sprite variant itself, so it is shared by
      // every season the sprite variant appears in.
      const spriteVariant = await tx.spriteVariant.upsert({
        where: {
          spriteId_variantId: {
            spriteId: data.spriteId,
            variantId: data.variantId,
          },
        },
        create: {
          ...image,
          spriteId: data.spriteId,
          variantId: data.variantId,
        },
        update: image,
      });

      await tx.seasonSpriteVariant.upsert({
        where: {
          seasonId_spriteVariantId: {
            seasonId: data.seasonId,
            spriteVariantId: spriteVariant.id,
          },
        },
        create: {
          seasonId: data.seasonId,
          spriteVariantId: spriteVariant.id,
          isReleased: data.isReleased,
        },
        update: { isReleased: data.isReleased },
      });

      return spriteVariant;
    });
  });

const createSpriteFormSchema = z.object({
  name: z.string().trim().min(1, "Enter a sprite name."),
  description: z.string().trim().min(1, "Enter a sprite description."),
});

const createSprite = createServerFn({ method: "POST" })
  .validator(
    createSpriteFormSchema.extend({
      seasonId: z.number().int().positive(),
    }),
  )
  .handler(async ({ data }) => {
    await requireAdmin();

    return prisma.sprite.create({
      data: {
        name: data.name,
        description: data.description,
        seasons: { create: { seasonId: data.seasonId } },
      },
    });
  });

const createVariantFormSchema = z.object({
  name: z.string().trim().min(1, "Enter a variant name."),
  effect: z.string().trim().min(1, "Enter a variant effect."),
});

const createVariant = createServerFn({ method: "POST" })
  .validator(
    createVariantFormSchema.extend({
      seasonId: z.number().int().positive(),
    }),
  )
  .handler(async ({ data }) => {
    await requireAdmin();

    return prisma.variant.create({
      data: {
        name: data.name,
        effect: data.effect,
        seasons: { create: { seasonId: data.seasonId } },
      },
    });
  });

/**
 * Adds an unvaulted sprite to the season, along with every sprite variant it
 * already has. The returning sprite variants start unreleased.
 */
const addReturningSprite = createServerFn({ method: "POST" })
  .validator(
    z.object({
      seasonId: z.number().int().positive(),
      spriteId: z.number().int().positive(),
    }),
  )
  .handler(async ({ data }) => {
    await requireAdmin();

    await prisma.$transaction(async (tx) => {
      const spriteVariants = await tx.spriteVariant.findMany({
        where: { spriteId: data.spriteId },
        select: { id: true, variantId: true },
      });

      await tx.seasonSprite.createMany({
        data: [{ seasonId: data.seasonId, spriteId: data.spriteId }],
        skipDuplicates: true,
      });
      await tx.seasonVariant.createMany({
        data: spriteVariants.map(({ variantId }) => ({
          seasonId: data.seasonId,
          variantId,
        })),
        skipDuplicates: true,
      });
      await tx.seasonSpriteVariant.createMany({
        data: spriteVariants.map(({ id }) => ({
          seasonId: data.seasonId,
          spriteVariantId: id,
          isReleased: false,
        })),
        skipDuplicates: true,
      });
    });
  });

/**
 * Takes a sprite out of the season, along with its sprite variants in the
 * season. The sprite, its sprite variants and players' progress are kept, so
 * it can be added back as a returning sprite.
 */
const removeSpriteFromSeason = createServerFn({ method: "POST" })
  .validator(
    z.object({
      seasonId: z.number().int().positive(),
      spriteId: z.number().int().positive(),
    }),
  )
  .handler(async ({ data }) => {
    await requireAdmin();

    await prisma.$transaction([
      prisma.seasonSpriteVariant.deleteMany({
        where: {
          seasonId: data.seasonId,
          spriteVariant: { spriteId: data.spriteId },
        },
      }),
      prisma.seasonSprite.deleteMany({
        where: { seasonId: data.seasonId, spriteId: data.spriteId },
      }),
    ]);
  });

const addExistingVariant = createServerFn({ method: "POST" })
  .validator(
    z.object({
      seasonId: z.number().int().positive(),
      variantId: z.number().int().positive(),
    }),
  )
  .handler(async ({ data }) => {
    await requireAdmin();

    await prisma.seasonVariant.createMany({
      data: [{ seasonId: data.seasonId, variantId: data.variantId }],
      skipDuplicates: true,
    });
  });

const reorderSeasonSprites = createServerFn({ method: "POST" })
  .validator(
    z.object({
      seasonId: z.number().int().positive(),
      spriteIds: z.array(z.number().int().positive()),
    }),
  )
  .handler(async ({ data: { seasonId, spriteIds } }) => {
    await requireAdmin();
    await prisma.$transaction(async (tx) => {
      const members = await tx.seasonSprite.findMany({
        where: { seasonId },
        select: { spriteId: true },
      });
      const ids = new Set(spriteIds);
      if (
        ids.size !== spriteIds.length ||
        members.length !== ids.size ||
        members.some(({ spriteId }) => !ids.has(spriteId))
      ) {
        throw new Error("The season's sprites changed. Refresh and try again.");
      }
      for (const [order, spriteId] of spriteIds.entries()) {
        await tx.seasonSprite.update({
          where: { seasonId_spriteId: { seasonId, spriteId } },
          data: { order },
        });
      }
    });
  });

export const Route = createFileRoute("/admin/seasons/$seasonId")({
  component: RouteComponent,
  loader: ({ params }) => getSeasonSpriteVariables({ data: params.seasonId }),
});

function RouteComponent() {
  const router = useRouter();
  const { seasonId } = Route.useParams();
  const {
    sprites,
    variants,
    spriteVariants,
    returningSprites,
    existingVariants,
  } = Route.useLoaderData();
  const [open, setOpen] = useState<
    | "createSprite"
    | "createVariant"
    | "addReturningSprite"
    | "addExistingVariant"
    | undefined
  >();
  const [selectedSpriteVariant, setSelectedSpriteVariant] = useState<{
    sprite: (typeof sprites)[number];
    variant: (typeof variants)[number];
    spriteVariant: (typeof spriteVariants)[number] | undefined;
  }>();
  const [spriteToRemove, setSpriteToRemove] =
    useState<(typeof sprites)[number]>();

  return (
    <div className="flex w-full flex-1 flex-col items-center justify-center p-8">
      <Tabs defaultValue="sprites" className="w-full max-w-[800px]">
        <TabsList>
          <TabsTrigger value="sprites">Sprites</TabsTrigger>
          <TabsTrigger value="variants">Variants</TabsTrigger>
          <TabsTrigger value="spriteVariants">Sprite Variants</TabsTrigger>
        </TabsList>
        <TabsContent value="sprites">
          <Card>
            <CardHeader>
              <CardTitle>Sprites</CardTitle>
              <CardDescription>
                Manage the available sprites in the season.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <SeasonSpriteList
                sprites={sprites}
                onRemove={setSpriteToRemove}
                onReorder={async (spriteIds) => {
                  await reorderSeasonSprites({
                    data: { seasonId: Number(seasonId), spriteIds },
                  });
                  await router.invalidate();
                }}
              />
            </CardContent>
            <CardFooter className="gap-2">
              <Button onClick={() => setOpen("createSprite")}>Create</Button>
              <Button
                variant="outline"
                onClick={() => setOpen("addReturningSprite")}
              >
                Add returning sprite
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>
        <TabsContent value="variants">
          <Card>
            <CardHeader>
              <CardTitle>Variants</CardTitle>
              <CardDescription>
                Manage the available variants of sprites in the season.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {variants.map(({ id, name, effect }) => (
                <Item key={id} variant="outline">
                  <ItemContent>
                    <ItemTitle>{name}</ItemTitle>
                    <ItemDescription>{effect}</ItemDescription>
                  </ItemContent>
                </Item>
              ))}
            </CardContent>
            <CardFooter className="gap-2">
              <Button onClick={() => setOpen("createVariant")}>Create</Button>
              <Button
                variant="outline"
                onClick={() => setOpen("addExistingVariant")}
              >
                Add existing variant
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>
        <TabsContent value="spriteVariants">
          <Card>
            <CardHeader>
              <CardTitle>Sprite Variants</CardTitle>
              <CardDescription>
                Manage the public sprite variants and their images.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <SpriteVariantTable
                sprites={sprites}
                variants={variants}
                spriteVariants={spriteVariants}
                onClick={setSelectedSpriteVariant}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      <CreateSpriteDialog
        open={open === "createSprite"}
        seasonId={Number(seasonId)}
        onOpenChange={(isOpen) => {
          if (!isOpen) {
            setOpen(undefined);
          }
        }}
        onCreated={async () => {
          await router.invalidate();
          setOpen(undefined);
        }}
      />
      <CreateVariantDialog
        open={open === "createVariant"}
        seasonId={Number(seasonId)}
        onOpenChange={(isOpen) => {
          if (!isOpen) {
            setOpen(undefined);
          }
        }}
        onCreated={async () => {
          await router.invalidate();
          setOpen(undefined);
        }}
      />
      <AddFromEarlierSeasonDialog
        open={open === "addReturningSprite"}
        title="Add returning sprite"
        description="Add an unvaulted sprite from an earlier season. Its sprite variants come with it, unreleased, and players keep the progress they already recorded."
        emptyMessage="Every sprite is already in this season."
        items={returningSprites.map((sprite) => ({
          id: sprite.id,
          name: sprite.name,
          detail: `${sprite.spriteVariantCount} sprite variant${sprite.spriteVariantCount === 1 ? "" : "s"} · ${formatSeasons(sprite.seasons)}`,
        }))}
        onOpenChange={(isOpen) => {
          if (!isOpen) {
            setOpen(undefined);
          }
        }}
        onAdd={async (item) => {
          await addReturningSprite({
            data: { seasonId: Number(seasonId), spriteId: item.id },
          });
          await router.invalidate();
          toast.add({
            title: "Returning sprite added",
            description: `${item.name} and its sprite variants are in this season. Mark them released once they're live.`,
          });
        }}
      />
      <AddFromEarlierSeasonDialog
        open={open === "addExistingVariant"}
        title="Add existing variant"
        description="Reuse a variant from an earlier season so returning sprite variants line up."
        emptyMessage="Every variant is already in this season."
        items={existingVariants.map((variant) => ({
          id: variant.id,
          name: variant.name,
          detail: `${variant.effect} · ${formatSeasons(variant.seasons)}`,
        }))}
        onOpenChange={(isOpen) => {
          if (!isOpen) {
            setOpen(undefined);
          }
        }}
        onAdd={async (item) => {
          await addExistingVariant({
            data: { seasonId: Number(seasonId), variantId: item.id },
          });
          await router.invalidate();
          toast.add({
            title: "Variant added",
            description: `${item.name} can now be assigned to sprites.`,
          });
        }}
      />
      <RemoveSpriteDialog
        sprite={spriteToRemove}
        spriteVariantCount={
          spriteToRemove
            ? spriteVariants.filter(
                ({ sprite }) => sprite.id === spriteToRemove.id,
              ).length
            : 0
        }
        onOpenChange={(isOpen) => {
          if (!isOpen) {
            setSpriteToRemove(undefined);
          }
        }}
        onRemove={async (sprite) => {
          await removeSpriteFromSeason({
            data: { seasonId: Number(seasonId), spriteId: sprite.id },
          });
          await router.invalidate();
          setSpriteToRemove(undefined);
          toast.add({
            title: "Sprite removed",
            description: `${sprite.name} is no longer in this season. You can add it back as a returning sprite.`,
          });
        }}
      />
      {selectedSpriteVariant && (
        <ManageSpriteVariantDialog
          key={`${selectedSpriteVariant.sprite.id}-${selectedSpriteVariant.variant.id}-${selectedSpriteVariant.spriteVariant?.id ?? "new"}`}
          open
          seasonId={Number(seasonId)}
          {...selectedSpriteVariant}
          onOpenChange={(open) => {
            if (!open) {
              setSelectedSpriteVariant(undefined);
            }
          }}
          onSaved={async () => {
            await router.invalidate();
            setSelectedSpriteVariant(undefined);
          }}
        />
      )}
    </div>
  );
}

function formatSeasons(
  seasons: { chapterNumber: number; seasonNumber: number }[],
) {
  if (seasons.length === 0) {
    return "Not in any season";
  }

  return [...seasons]
    .sort(
      (a, b) =>
        a.chapterNumber - b.chapterNumber || a.seasonNumber - b.seasonNumber,
    )
    .map(
      ({ chapterNumber, seasonNumber }) => `C${chapterNumber}S${seasonNumber}`,
    )
    .join(", ");
}

function RemoveSpriteDialog({
  sprite,
  spriteVariantCount,
  onOpenChange,
  onRemove,
}: {
  sprite: { id: number; name: string } | undefined;
  spriteVariantCount: number;
  onOpenChange: (open: boolean) => void;
  onRemove: (sprite: { id: number; name: string }) => Promise<void>;
}) {
  const [isRemoving, setIsRemoving] = useState(false);

  return (
    <Dialog open={sprite !== undefined} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Remove {sprite?.name} from this season?</DialogTitle>
          <DialogDescription>
            {spriteVariantCount > 0
              ? `Its ${spriteVariantCount} sprite variant${spriteVariantCount === 1 ? "" : "s"} will be removed from this season too. `
              : ""}
            The sprite itself, its images and players' progress are kept, so you
            can add it back as a returning sprite.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            disabled={isRemoving}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={isRemoving || !sprite}
            onClick={async () => {
              if (!sprite) {
                return;
              }

              setIsRemoving(true);
              try {
                await onRemove(sprite);
              } catch (error) {
                console.error(`Failed to remove ${sprite.name}:`, error);
                toast.add({
                  title: `Couldn't remove ${sprite.name}`,
                  description: "Please try again.",
                });
              } finally {
                setIsRemoving(false);
              }
            }}
          >
            {isRemoving ? "Removing…" : "Remove sprite"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddFromEarlierSeasonDialog({
  open,
  title,
  description,
  emptyMessage,
  items,
  onOpenChange,
  onAdd,
}: {
  open: boolean;
  title: string;
  description: string;
  emptyMessage: string;
  items: { id: number; name: string; detail: string }[];
  onOpenChange: (open: boolean) => void;
  onAdd: (item: { id: number; name: string }) => Promise<void>;
}) {
  const [addingId, setAddingId] = useState<number>();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="flex max-h-96 flex-col gap-2 overflow-y-auto">
          {items.length === 0 && (
            <p className="text-sm text-muted-foreground">{emptyMessage}</p>
          )}
          {items.map((item) => (
            <Item key={item.id} variant="outline">
              <ItemContent>
                <ItemTitle>{item.name}</ItemTitle>
                <ItemDescription>{item.detail}</ItemDescription>
              </ItemContent>
              <ItemActions>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={addingId !== undefined}
                  onClick={async () => {
                    setAddingId(item.id);
                    try {
                      await onAdd(item);
                    } catch (error) {
                      console.error(`Failed to add ${item.name}:`, error);
                      toast.add({
                        title: `Couldn't add ${item.name}`,
                        description: "Please try again.",
                      });
                    } finally {
                      setAddingId(undefined);
                    }
                  }}
                >
                  {addingId === item.id ? "Adding…" : "Add"}
                </Button>
              </ItemActions>
            </Item>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CreateSpriteDialog({
  open,
  seasonId,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  seasonId: number;
  onOpenChange: (open: boolean) => void;
  onCreated: () => Promise<void>;
}) {
  const form = useForm({
    defaultValues: {
      name: "",
      description: "",
    },
    validators: { onSubmit: createSpriteFormSchema },
    onSubmit: async ({ value }) => {
      try {
        await createSprite({ data: { ...value, seasonId } });
        await onCreated();
        form.reset();
        toast.add({
          title: "Sprite created",
          description: `${value.name.trim()} is ready for variants.`,
        });
      } catch (error) {
        console.error("Failed to create sprite:", error);
        toast.add({
          title: "Couldn't create sprite",
          description: "Please try again.",
        });
      }
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create sprite</DialogTitle>
          <DialogDescription>
            Add a sprite to this season before setting up its variants.
          </DialogDescription>
        </DialogHeader>
        <form
          id="create-sprite-form"
          onSubmit={(event) => {
            event.preventDefault();
            form.handleSubmit();
          }}
        >
          <FieldGroup>
            <FormTextField form={form} name="name" label="Name" />
            <FormTextField
              form={form}
              name="description"
              label="Description"
              multiline
            />
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button type="submit" form="create-sprite-form">
            Create sprite
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CreateVariantDialog({
  open,
  seasonId,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  seasonId: number;
  onOpenChange: (open: boolean) => void;
  onCreated: () => Promise<void>;
}) {
  const form = useForm({
    defaultValues: {
      name: "",
      effect: "",
    },
    validators: { onSubmit: createVariantFormSchema },
    onSubmit: async ({ value }) => {
      try {
        await createVariant({ data: { ...value, seasonId } });
        await onCreated();
        form.reset();
        toast.add({
          title: "Variant created",
          description: `${value.name.trim()} can now be assigned to sprites.`,
        });
      } catch (error) {
        console.error("Failed to create variant:", error);
        toast.add({
          title: "Couldn't create variant",
          description: "Please try again.",
        });
      }
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create variant</DialogTitle>
          <DialogDescription>
            Add a variant that can be assigned to every sprite in this season.
          </DialogDescription>
        </DialogHeader>
        <form
          id="create-variant-form"
          onSubmit={(event) => {
            event.preventDefault();
            form.handleSubmit();
          }}
        >
          <FieldGroup>
            <FormTextField form={form} name="name" label="Name" />
            <FormTextField form={form} name="effect" label="Effect" multiline />
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button type="submit" form="create-variant-form">
            Create variant
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FormTextField({
  form,
  name,
  label,
  multiline = false,
}: {
  form: ReturnType<typeof useForm>;
  name: "name" | "description" | "effect";
  label: string;
  multiline?: boolean;
}) {
  return (
    <form.Field name={name}>
      {(field) => {
        const isInvalid =
          field.state.meta.isTouched && !field.state.meta.isValid;
        const inputProps = {
          id: field.name,
          name: field.name,
          value: field.state.value,
          onBlur: field.handleBlur,
          onChange: (
            event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
          ) => field.handleChange(event.target.value),
          "aria-invalid": isInvalid,
          autoComplete: "off",
        };

        return (
          <Field data-invalid={isInvalid}>
            <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
            {multiline ? (
              <Textarea {...inputProps} />
            ) : (
              <Input {...inputProps} />
            )}
            {isInvalid && <FieldError errors={field.state.meta.errors} />}
          </Field>
        );
      }}
    </form.Field>
  );
}

function ManageSpriteVariantDialog({
  open,
  onOpenChange,
  onSaved,
  seasonId,
  sprite,
  variant,
  spriteVariant,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => Promise<void>;
  seasonId: number;
  sprite: {
    id: number;
    name: string;
  };
  variant: {
    id: number;
    name: string;
  };
  spriteVariant:
    | {
        id: number;
        isReleased: boolean;
        imageStorageId: string | null;
        imageUrl: string | null;
      }
    | undefined;
}) {
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const generateUploadUrl = useMutation(api.storage.generateUploadUrl);
  const storedImageUrl = useQuery(
    api.storage.getUrl,
    spriteVariant?.imageStorageId
      ? { storageId: spriteVariant.imageStorageId as Id<"_storage"> }
      : "skip",
  );
  const [selectedImageUrl, setSelectedImageUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!imageFile) {
      setSelectedImageUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(imageFile);
    setSelectedImageUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [imageFile]);

  const form = useForm({
    defaultValues: {
      isReleased: spriteVariant?.isReleased ?? false,
      imageUrl: spriteVariant?.imageUrl ?? null,
      imageStorageId: spriteVariant?.imageStorageId ?? null,
    },
    validators: {
      onSubmit: z.object({
        isReleased: z.boolean(),
        imageUrl: z.string().url().nullable(),
        imageStorageId: z.string().nullable(),
      }),
    },
    onSubmit: async ({ value }) => {
      try {
        setIsUploading(true);
        let imageUrl = value.imageUrl;
        let imageStorageId = value.imageStorageId;

        if (imageFile) {
          const uploadUrl = await generateUploadUrl({});
          const uploadResult = await fetch(uploadUrl, {
            method: "POST",
            headers: { "Content-Type": imageFile.type },
            body: imageFile,
          });

          if (!uploadResult.ok) {
            throw new Error("Image upload failed.");
          }

          const { storageId } = (await uploadResult.json()) as {
            storageId: string;
          };
          imageUrl = null;
          imageStorageId = storageId;
        }

        if (!imageStorageId && !imageUrl) {
          toast.add({
            title: "Add an image",
            description: "Upload a sprite variant image before saving.",
          });
          return;
        }

        await saveSpriteVariant({
          data: {
            seasonId,
            spriteId: sprite.id,
            variantId: variant.id,
            isReleased: value.isReleased,
            imageUrl,
            imageStorageId,
          },
        });
        await onSaved();
        toast.add({
          title: spriteVariant
            ? "Sprite variant updated"
            : "Sprite variant created",
          description: `${sprite.name} · ${variant.name} is ready.`,
        });
      } catch (error) {
        console.error("Failed to save sprite variant:", error);
        toast.add({
          title: "Couldn't save sprite variant",
          description: "Please try again.",
        });
      } finally {
        setIsUploading(false);
      }
    },
  });

  const imageUrl =
    selectedImageUrl ?? storedImageUrl ?? spriteVariant?.imageUrl;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {spriteVariant ? "Manage sprite variant" : "Set up sprite variant"}
          </DialogTitle>
          <DialogDescription>
            {sprite.name} · {variant.name}
          </DialogDescription>
        </DialogHeader>
        <form
          id="manage-sprite-variant-form"
          onSubmit={(event) => {
            event.preventDefault();
            form.handleSubmit();
          }}
        >
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="sprite-variant-image">Image</FieldLabel>
              {imageUrl && (
                <img
                  src={imageUrl}
                  alt={`${sprite.name} ${variant.name}`}
                  className="aspect-square w-36 rounded-md border object-contain"
                />
              )}
              <Input
                id="sprite-variant-image"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={(event) => {
                  setImageFile(event.target.files?.[0] ?? null);
                }}
              />
            </Field>
            <form.Field name="isReleased">
              {(field) => (
                <Field orientation="horizontal">
                  <FieldLabel htmlFor={field.name}>Released</FieldLabel>
                  <Input
                    id={field.name}
                    name={field.name}
                    type="checkbox"
                    className="size-4 p-0"
                    checked={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) =>
                      field.handleChange(event.target.checked)
                    }
                  />
                </Field>
              )}
            </form.Field>
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button
            type="submit"
            form="manage-sprite-variant-form"
            disabled={isUploading}
          >
            {isUploading ? "Uploading…" : "Save changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
