import { Router } from "express";
import { getActivityCatalog, catalogConfigured } from "../services/google/activities.js";

export const activitiesRouter = Router();

/**
 * GET /api/activities — the activity catalog for the create-event picker.
 * Derived live from the Drive template library. Returns [] (not an error) when
 * the Google env isn't configured, so the UI degrades gracefully.
 */
activitiesRouter.get("/", async (_req, res, next) => {
  try {
    if (!catalogConfigured()) return res.json([]);
    const catalog = await getActivityCatalog().catch(() => []);
    res.json(
      catalog.map((a) => ({
        name: a.name,
        slug: a.slug,
        has: {
          checklist: Boolean(a.templates.checklist),
          eventFlow: Boolean(a.templates.eventFlow),
          scoreSheet: Boolean(a.templates.scoreSheet),
          slides: Boolean(a.templates.slides),
        },
      })),
    );
  } catch (e) {
    next(e);
  }
});
