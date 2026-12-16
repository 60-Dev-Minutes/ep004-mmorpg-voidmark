-- A pilot in transit has no node. Preserve fractional ship XP and damage.
ALTER TABLE characters ALTER COLUMN node_code DROP NOT NULL;
ALTER TABLE character_ships
  ALTER COLUMN ship_xp TYPE double precision,
  ALTER COLUMN current_hull TYPE double precision,
  ALTER COLUMN current_shield TYPE double precision;
