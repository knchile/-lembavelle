-- One-off data fix: "Walking in God's Grace" by Mafuta William Banda went live
-- without a category. File it under Religion and Spirituality. Does nothing if
-- the book already has a category or the category doesn't exist.
UPDATE "books"
SET "category_id" = (
      SELECT "id" FROM "book_categories"
      WHERE "slug" = 'religion-and-spirituality' OR "name" = 'Religion and Spirituality'
      ORDER BY ("slug" = 'religion-and-spirituality') DESC
      LIMIT 1
    ),
    "updated_at" = now()
WHERE "category_id" IS NULL
  AND "title" ILIKE 'Walking in God%s Grace'
  AND EXISTS (
      SELECT 1 FROM "book_categories"
      WHERE "slug" = 'religion-and-spirituality' OR "name" = 'Religion and Spirituality'
    );
