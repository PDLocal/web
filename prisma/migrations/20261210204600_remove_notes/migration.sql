-- Remove the Notes feature, an Epic Stack demo that PD Local doesn't use (#24).

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "NoteImage";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "Note";
PRAGMA foreign_keys=on;

-- Delete the note permissions seeded by the init migration, and their role
-- links. (In _PermissionToRole, column A is the Permission id.)
DELETE FROM "_PermissionToRole"
WHERE "A" IN (SELECT "id" FROM "Permission" WHERE "entity" = 'note');
DELETE FROM "Permission" WHERE "entity" = 'note';
