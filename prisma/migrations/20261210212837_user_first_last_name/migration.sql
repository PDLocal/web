-- #23: replace User.name and User.username with required firstName/lastName.
-- Users now identify by email only.
--
-- Backfill for existing users: split the old `name` at the first space
-- ("Kody Dodds" -> "Kody" / "Dodds"). With no name, firstName falls back to
-- the username and lastName to ''.

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_User" ("id", "email", "firstName", "lastName", "createdAt", "updatedAt")
SELECT
    "id",
    "email",
    CASE
        WHEN TRIM(COALESCE("name", '')) = '' THEN "username"
        WHEN INSTR(TRIM("name"), ' ') = 0 THEN TRIM("name")
        ELSE SUBSTR(TRIM("name"), 1, INSTR(TRIM("name"), ' ') - 1)
    END,
    CASE
        WHEN INSTR(TRIM(COALESCE("name", '')), ' ') = 0 THEN ''
        ELSE TRIM(SUBSTR(TRIM("name"), INSTR(TRIM("name"), ' ') + 1))
    END,
    "createdAt",
    "updatedAt"
FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
