INSERT INTO "postal_handles" ("handle_canonical", "handle", "kind")
VALUES
  ('dakbaksho', 'dakbaksho', 'RESERVED')
ON CONFLICT ("handle_canonical") DO NOTHING;
