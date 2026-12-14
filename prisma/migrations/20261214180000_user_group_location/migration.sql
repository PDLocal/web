-- Location for users and groups (#34): postal code + country, plus the
-- coordinates geocoded from them. No street addresses.

-- Group: rename zipcode to postalCode (keeps existing data), add the rest.
ALTER TABLE "Group" RENAME COLUMN "zipcode" TO "postalCode";
ALTER TABLE "Group" ADD COLUMN "country" TEXT NOT NULL DEFAULT 'US';
ALTER TABLE "Group" ADD COLUMN "latitude" REAL;
ALTER TABLE "Group" ADD COLUMN "longitude" REAL;

DROP INDEX "Group_zipcode_idx";
CREATE INDEX "Group_country_postalCode_idx" ON "Group"("country", "postalCode");

-- User: all optional.
ALTER TABLE "User" ADD COLUMN "postalCode" TEXT;
ALTER TABLE "User" ADD COLUMN "country" TEXT;
ALTER TABLE "User" ADD COLUMN "latitude" REAL;
ALTER TABLE "User" ADD COLUMN "longitude" REAL;
