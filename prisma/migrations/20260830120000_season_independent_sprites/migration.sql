-- Sprites, variants and sprite variants no longer belong to a single season.
-- Seasons reference them through join tables so unvaulted sprites keep their
-- identity, and user collection progress carries over between seasons.

-- CreateTable
CREATE TABLE "SeasonSprite" (
    "seasonId" INTEGER NOT NULL,
    "spriteId" INTEGER NOT NULL,
    "order" INTEGER,

    CONSTRAINT "SeasonSprite_pkey" PRIMARY KEY ("seasonId","spriteId")
);

-- CreateTable
CREATE TABLE "SeasonVariant" (
    "seasonId" INTEGER NOT NULL,
    "variantId" INTEGER NOT NULL,
    "order" INTEGER,

    CONSTRAINT "SeasonVariant_pkey" PRIMARY KEY ("seasonId","variantId")
);

-- CreateTable
CREATE TABLE "SeasonSpriteVariant" (
    "seasonId" INTEGER NOT NULL,
    "spriteVariantId" INTEGER NOT NULL,
    "isReleased" BOOLEAN NOT NULL,

    CONSTRAINT "SeasonSpriteVariant_pkey" PRIMARY KEY ("seasonId","spriteVariantId")
);

-- Move each season's existing sprites, variants and sprite variants into the
-- join tables.
INSERT INTO "SeasonSprite" ("seasonId", "spriteId", "order")
SELECT "seasonId", "id", "order" FROM "Sprite";

INSERT INTO "SeasonVariant" ("seasonId", "variantId", "order")
SELECT "seasonId", "id", "order" FROM "Variant";

INSERT INTO "SeasonSpriteVariant" ("seasonId", "spriteVariantId", "isReleased")
SELECT "seasonId", "id", "isReleased" FROM "SpriteVariant";

-- DropForeignKey
ALTER TABLE "Sprite" DROP CONSTRAINT "Sprite_seasonId_fkey";
ALTER TABLE "SpriteVariant" DROP CONSTRAINT "SpriteVariant_seasonId_fkey";
ALTER TABLE "Variant" DROP CONSTRAINT "Variant_seasonId_fkey";

-- AlterTable
ALTER TABLE "Sprite" DROP COLUMN "order",
DROP COLUMN "seasonId";

ALTER TABLE "SpriteVariant" DROP COLUMN "isReleased",
DROP COLUMN "seasonId";

ALTER TABLE "Variant" DROP COLUMN "order",
DROP COLUMN "seasonId";

-- CreateIndex
CREATE INDEX "SeasonSprite_spriteId_idx" ON "SeasonSprite"("spriteId");
CREATE INDEX "SeasonVariant_variantId_idx" ON "SeasonVariant"("variantId");
CREATE INDEX "SeasonSpriteVariant_spriteVariantId_idx" ON "SeasonSpriteVariant"("spriteVariantId");
CREATE UNIQUE INDEX "SpriteVariant_spriteId_variantId_key" ON "SpriteVariant"("spriteId", "variantId");

-- AddForeignKey
ALTER TABLE "SeasonSprite" ADD CONSTRAINT "SeasonSprite_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "Season"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SeasonSprite" ADD CONSTRAINT "SeasonSprite_spriteId_fkey" FOREIGN KEY ("spriteId") REFERENCES "Sprite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SeasonVariant" ADD CONSTRAINT "SeasonVariant_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "Season"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SeasonVariant" ADD CONSTRAINT "SeasonVariant_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "Variant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SeasonSpriteVariant" ADD CONSTRAINT "SeasonSpriteVariant_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "Season"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SeasonSpriteVariant" ADD CONSTRAINT "SeasonSpriteVariant_spriteVariantId_fkey" FOREIGN KEY ("spriteVariantId") REFERENCES "SpriteVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
