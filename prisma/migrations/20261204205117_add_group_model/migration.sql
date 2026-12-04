-- CreateTable
CREATE TABLE "Group" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "zipcode" TEXT NOT NULL,
    "radius" INTEGER NOT NULL DEFAULT 25,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "GroupImage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "altText" TEXT,
    "objectKey" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "groupId" TEXT NOT NULL,
    CONSTRAINT "GroupImage_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GroupMembership" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "isOrganizer" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'approved',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "userId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    CONSTRAINT "GroupMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "GroupMembership_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Group_zipcode_idx" ON "Group"("zipcode");

-- CreateIndex
CREATE UNIQUE INDEX "GroupImage_groupId_key" ON "GroupImage"("groupId");

-- CreateIndex
CREATE INDEX "GroupMembership_groupId_idx" ON "GroupMembership"("groupId");

-- CreateIndex
CREATE INDEX "GroupMembership_userId_idx" ON "GroupMembership"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "GroupMembership_userId_groupId_key" ON "GroupMembership"("userId", "groupId");

-- Seed group permissions + the new "organizer" role (reproducible prod
-- seeding per docs/database.md: hand-edit the migration, don't rely on
-- prisma/seed.ts, which never runs against production).
INSERT INTO Permission VALUES('cmx9gme7n0000tlrk7umj6dxz','create','group','any','',1796417541491,1796417541491);
INSERT INTO Permission VALUES('cmx9gme7s0001tlrke1843z5m','read','group','member','',1796417541497,1796417541497);
INSERT INTO Permission VALUES('cmx9gme7t0002tlrk3qps5xqj','read','group','own','',1796417541498,1796417541498);
INSERT INTO Permission VALUES('cmx9gme7u0003tlrkoi934zi9','read','group','any','',1796417541498,1796417541498);
INSERT INTO Permission VALUES('cmx9gme7u0004tlrkmt6pqu10','update','group','own','',1796417541499,1796417541499);
INSERT INTO Permission VALUES('cmx9gme7v0005tlrkuur1dro9','update','group','any','',1796417541499,1796417541499);
INSERT INTO Permission VALUES('cmx9gme7w0006tlrkfpbf2esl','delete','group','any','',1796417541500,1796417541500);

INSERT INTO Role VALUES('cmx9gme7w0007tlrkgcna5djn','organizer','Can act as an organizer for groups they organize',1796417541501,1796417541501);

-- user: can create a group and read groups they're a member of
INSERT INTO _PermissionToRole VALUES('cmx9gme7n0000tlrk7umj6dxz','clnf2zvlx000hpcou5dfrbegs');
INSERT INTO _PermissionToRole VALUES('cmx9gme7s0001tlrke1843z5m','clnf2zvlx000hpcou5dfrbegs');
-- organizer: can read/update groups they organize
INSERT INTO _PermissionToRole VALUES('cmx9gme7t0002tlrk3qps5xqj','cmx9gme7w0007tlrkgcna5djn');
INSERT INTO _PermissionToRole VALUES('cmx9gme7u0004tlrkmt6pqu10','cmx9gme7w0007tlrkgcna5djn');
-- admin: can read/update/delete any group
INSERT INTO _PermissionToRole VALUES('cmx9gme7u0003tlrkoi934zi9','clnf2zvlw000gpcour6dyyuh6');
INSERT INTO _PermissionToRole VALUES('cmx9gme7v0005tlrkuur1dro9','clnf2zvlw000gpcour6dyyuh6');
INSERT INTO _PermissionToRole VALUES('cmx9gme7w0006tlrkfpbf2esl','clnf2zvlw000gpcour6dyyuh6');
