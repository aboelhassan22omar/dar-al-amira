-- The order the store shows its pieces in (owner, 2026-12-12: "what can sell the most comes first, not
-- the plain veil"). Product.position already exists (default 0 = not ranked); this sets the owner's
-- rank for the eight pieces already in the store, matching catalog/<slug>/product.json "position".
-- Only pieces that were never ranked (position 0) are touched, and only their position; on a fresh
-- database there are no products yet and the catalogue import sets the same ranks.
UPDATE "Product" AS p
SET "position" = r."rank"
FROM (VALUES
  ('khimar-malaysian-set', 1),
  ('khimar-french-mudarraj', 2),
  ('ninja-pinless-set', 3),
  ('royal-giant-cape', 4),
  ('khimar-triangular-set', 5),
  ('khimar-guipure-set', 6),
  ('niqab-saqr-satin', 7),
  ('scarf-satin-trim', 8)
) AS r("slug", "rank")
WHERE p."slug" = r."slug" AND p."position" = 0;
