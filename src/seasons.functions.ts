import { auth } from "@clerk/tanstack-react-start/server";
import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import * as z from "zod";
import { prisma } from "#/db";

function setPublicResponseCache() {
  setResponseHeader("Cache-Control", "public, max-age=0, must-revalidate");
  setResponseHeader(
    "Vercel-CDN-Cache-Control",
    "public, s-maxage=300, stale-while-revalidate=60",
  );
}

export const getSidebarSeasons = createServerFn({ method: "GET" }).handler(
  async () => {
    setPublicResponseCache();

    return prisma.season.findMany({
      where: { isPublic: true },
      select: {
        id: true,
        name: true,
        chapterNumber: true,
        seasonNumber: true,
      },
      orderBy: [{ chapterNumber: "desc" }, { seasonNumber: "desc" }],
    });
  },
);

export const getLatestSeason = createServerFn({ method: "GET" }).handler(
  async () => {
    setPublicResponseCache();

    return prisma.season.findFirst({
      where: { isPublic: true },
      select: { id: true },
      orderBy: [{ chapterNumber: "desc" }, { seasonNumber: "desc" }],
    });
  },
);

export const getPublicSeasonById = createServerFn({ method: "GET" })
  .validator(z.coerce.number().int().positive())
  .handler(async ({ data: seasonId }) => {
    setPublicResponseCache();

    const season = await prisma.season.findFirst({
      where: { id: seasonId, isPublic: true },
      select: {
        id: true,
        name: true,
        chapterNumber: true,
        seasonNumber: true,
        sprites: {
          orderBy: [{ order: "asc" }, { spriteId: "asc" }],
          select: { sprite: { select: { id: true, name: true } } },
        },
        variants: {
          orderBy: [{ order: "asc" }, { variantId: "asc" }],
          select: { variant: { select: { id: true, name: true } } },
        },
        spriteVariants: {
          orderBy: { spriteVariantId: "asc" },
          select: {
            isReleased: true,
            spriteVariant: {
              select: {
                id: true,
                imageStorageId: true,
                spriteId: true,
                variantId: true,
              },
            },
          },
        },
      },
    });

    if (!season) {
      throw new Response("Season not found", { status: 404 });
    }

    const returningFromBySpriteVariantId = await getReturningFromSeasons(
      season,
      season.spriteVariants.map(({ spriteVariant }) => spriteVariant.id),
    );

    return {
      id: season.id,
      name: season.name,
      chapterNumber: season.chapterNumber,
      seasonNumber: season.seasonNumber,
      sprites: season.sprites.map(({ sprite }) => sprite),
      variants: season.variants.map(({ variant }) => variant),
      spriteVariants: season.spriteVariants.map(
        ({ isReleased, spriteVariant }) => ({
          id: spriteVariant.id,
          isReleased,
          imageStorageId: spriteVariant.imageStorageId,
          sprite: { id: spriteVariant.spriteId },
          variant: { id: spriteVariant.variantId },
          returningFrom:
            returningFromBySpriteVariantId.get(spriteVariant.id) ?? null,
        }),
      ),
    };
  });

type SeasonOrder = { chapterNumber: number; seasonNumber: number };

function compareSeasons(a: SeasonOrder, b: SeasonOrder) {
  return a.chapterNumber - b.chapterNumber || a.seasonNumber - b.seasonNumber;
}

/**
 * Finds, for each sprite variant, the most recent earlier public season it
 * appeared in. A sprite variant with an earlier appearance has been unvaulted.
 */
async function getReturningFromSeasons(
  season: SeasonOrder & { id: number },
  spriteVariantIds: number[],
) {
  const earlierAppearances = await prisma.seasonSpriteVariant.findMany({
    where: {
      spriteVariantId: { in: spriteVariantIds },
      seasonId: { not: season.id },
      season: {
        isPublic: true,
        OR: [
          { chapterNumber: { lt: season.chapterNumber } },
          {
            chapterNumber: season.chapterNumber,
            seasonNumber: { lt: season.seasonNumber },
          },
        ],
      },
    },
    select: {
      spriteVariantId: true,
      season: {
        select: {
          id: true,
          name: true,
          chapterNumber: true,
          seasonNumber: true,
        },
      },
    },
  });
  const returningFrom = new Map<
    number,
    (typeof earlierAppearances)[number]["season"]
  >();

  for (const { spriteVariantId, season: earlierSeason } of earlierAppearances) {
    const current = returningFrom.get(spriteVariantId);

    if (!current || compareSeasons(earlierSeason, current) > 0) {
      returningFrom.set(spriteVariantId, earlierSeason);
    }
  }

  return returningFrom;
}

export const getUserCollectionsForSeason = createServerFn({ method: "GET" })
  .validator(z.coerce.number().int().positive())
  .handler(async ({ data: seasonId }) => {
    const { userId } = await auth();

    setResponseHeader("Cache-Control", "private, no-store");
    setResponseHeader("Vary", "Cookie, Authorization");

    if (!userId) {
      return [];
    }

    const collections = await prisma.userCollection.findMany({
      where: {
        userId,
        spriteVariant: { seasons: { some: { seasonId } } },
      },
      select: {
        spriteVariantId: true,
        status: true,
        seasonId: true,
      },
    });

    return collections.map((collection) => ({
      spriteVariantId: collection.spriteVariantId,
      status: collection.status,
      // Progress recorded in another season counts here because the same
      // sprite variant has been unvaulted.
      isCarriedOver: collection.seasonId !== seasonId,
    }));
  });

const advanceCollectionStatusSchema = z.object({
  seasonId: z.number().int().positive(),
  spriteVariantId: z.number().int().positive(),
});

export const advanceSpriteVariantCollection = createServerFn({ method: "POST" })
  .validator(advanceCollectionStatusSchema)
  .handler(async ({ data }) => {
    const { userId } = await auth();

    if (!userId) {
      throw new Response("Authentication required", { status: 401 });
    }

    const seasonSpriteVariant = await prisma.seasonSpriteVariant.findUnique({
      where: {
        seasonId_spriteVariantId: {
          seasonId: data.seasonId,
          spriteVariantId: data.spriteVariantId,
        },
      },
      select: { spriteVariantId: true },
    });

    if (!seasonSpriteVariant) {
      throw new Response("Sprite variant not found in this season", {
        status: 404,
      });
    }

    const existingCollection = await prisma.userCollection.findUnique({
      where: {
        userId_spriteVariantId: {
          userId,
          spriteVariantId: seasonSpriteVariant.spriteVariantId,
        },
      },
      select: { id: true, status: true },
    });

    if (existingCollection) {
      if (existingCollection.status === "MASTERED") {
        await prisma.userCollection.delete({
          where: { id: existingCollection.id },
        });
        return null;
      }

      return prisma.userCollection.update({
        where: { id: existingCollection.id },
        data: {
          status:
            existingCollection.status === "EXTRACTED"
              ? "MASTERED"
              : "EXTRACTED",
        },
      });
    }

    return prisma.userCollection.create({
      data: {
        userId,
        seasonId: data.seasonId,
        spriteVariantId: seasonSpriteVariant.spriteVariantId,
        status: "EXTRACTED",
      },
    });
  });
