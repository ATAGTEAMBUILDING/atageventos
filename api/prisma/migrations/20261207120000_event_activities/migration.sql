-- Selected activities for an event (Drive template library activity names/slugs).
ALTER TABLE "Event" ADD COLUMN "activities" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
