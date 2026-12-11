-- @param {String} $1:like
SELECT 
  "User".id,
  "User".firstName,
  "User".lastName,
  "UserImage".id AS imageId,
  "UserImage".objectKey AS imageObjectKey
FROM "User"
LEFT JOIN "UserImage" ON "User".id = "UserImage".userId
WHERE "User".firstName LIKE :like
OR "User".lastName LIKE :like
OR ("User".firstName || ' ' || "User".lastName) LIKE :like
ORDER BY "User".updatedAt DESC
LIMIT 50
