ALTER TABLE "users" ALTER COLUMN "anon_daily_cap" SET DEFAULT 1000;
UPDATE "users" SET "anon_daily_cap" = 1000 WHERE "anon_daily_cap" < 1000;
