/**
 * Activity catalog + per-activity template duplication.
 *
 * The real "Operation System Bots" template library on the Shared Drive has
 * four category folders, each with per-activity material:
 *   - Activity Checklists  — one SUBFOLDER per activity (its checklist docs)
 *   - Activity Event Flow  — one .xlsx per activity ("<Activity> Event Flow.xlsx")
 *   - Activity Scoresheets — one .xlsx per activity ("<Activity> Score Sheet.xlsx")
 *   - Activity Event Slides— one .pptx / Google Slides per activity (sometimes a folder)
 *
 * The checklist subfolders give the cleanest canonical activity names, so they
 * seed the catalog. The other three folders are matched by a normalised,
 * suffix-stripped name (naming is inconsistent — e.g. Amazing Race's flow is
 * "Amazing Race _ Scavenger Hunt Event Flow.xlsx"), so matching is fuzzy and
 * best-effort: whatever resolves is copied, the rest is reported as missing.
 *
 * On event creation each selected activity gets a subfolder inside the event's
 * Drive folder, with its checklist (copied recursively), event flow, score
 * sheet and slides duplicated into it.
 */
import { googleClients, ALL_DRIVES, MIME } from "./clients.js";

const FOLDER_IDS = {
  checklists: () => process.env.GOOGLE_ACTIVITY_CHECKLISTS_FOLDER_ID,
  eventFlow: () => process.env.GOOGLE_ACTIVITY_EVENTFLOW_FOLDER_ID,
  scoreSheets: () => process.env.GOOGLE_ACTIVITY_SCORESHEETS_FOLDER_ID,
  slides: () => process.env.GOOGLE_ACTIVITY_SLIDES_FOLDER_ID,
} as const;

export type Category = "checklist" | "eventFlow" | "scoreSheet" | "slides";

interface DriveItem {
  id: string;
  name: string;
  mimeType: string;
}
export interface ResolvedTemplate extends DriveItem {
  isFolder: boolean;
}
export interface ActivityCatalogItem {
  name: string;
  slug: string;
  templates: Partial<Record<Category, ResolvedTemplate>>;
}

/** Words that distinguish the category, stripped before matching activity names. */
const SUFFIX_WORDS =
  /\b(event\s+flow|score\s*sheet|scoresheet|slides?|checklists?|recycle\s+material)\b/gi;

function normalise(s: string): string {
  return s
    .toLowerCase()
    .replace(/\.(xlsx|pptx|docx|pdf)$/i, "")
    .replace(SUFFIX_WORDS, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** Score how well a library item matches an activity (0 = no match). */
function matchScore(activityNorm: string, itemName: string): number {
  const item = normalise(itemName);
  if (!item || !activityNorm) return 0;
  if (item === activityNorm) return 100;
  if (item.startsWith(activityNorm + " ")) return 80;
  if (activityNorm.startsWith(item + " ")) return 70;
  // Combined names ("amazing race or scavenger hunt") — whole-word containment.
  if (item.includes(activityNorm) || activityNorm.includes(item)) {
    // prefer the shorter (more specific) overlap
    return 40 - Math.abs(item.length - activityNorm.length);
  }
  return 0;
}

function isFolder(item: DriveItem): boolean {
  return item.mimeType === MIME.folder;
}

async function listChildrenOf(folderId: string): Promise<DriveItem[]> {
  const { drive } = googleClients();
  const out: DriveItem[] = [];
  let pageToken: string | undefined;
  do {
    const r = await drive.files.list({
      q: `'${folderId}' in parents and trashed=false`,
      fields: "nextPageToken,files(id,name,mimeType)",
      pageSize: 200,
      pageToken,
      orderBy: "name",
      ...ALL_DRIVES,
    });
    for (const f of r.data.files ?? []) {
      if (f.id && f.name) out.push({ id: f.id, name: f.name, mimeType: f.mimeType ?? "" });
    }
    pageToken = r.data.nextPageToken ?? undefined;
  } while (pageToken);
  return out;
}

function bestMatch(activityNorm: string, items: DriveItem[]): ResolvedTemplate | undefined {
  let best: DriveItem | undefined;
  let bestScore = 0;
  for (const it of items) {
    const s = matchScore(activityNorm, it.name);
    if (s > bestScore) {
      bestScore = s;
      best = it;
    }
  }
  return best ? { ...best, isFolder: isFolder(best) } : undefined;
}

// Catalog is derived from Drive (4 list calls); cache it briefly so the
// create-event flow and the dropdown don't re-walk the library each request.
let cache: { at: number; items: ActivityCatalogItem[] } | null = null;
const CACHE_MS = 10 * 60 * 1000;

export function catalogConfigured(): boolean {
  return Boolean(FOLDER_IDS.checklists());
}

export async function getActivityCatalog(force = false): Promise<ActivityCatalogItem[]> {
  if (!force && cache && Date.now() - cache.at < CACHE_MS) return cache.items;

  const checklistsId = FOLDER_IDS.checklists();
  if (!checklistsId) throw new Error("GOOGLE_ACTIVITY_CHECKLISTS_FOLDER_ID is not set");

  const [checklistItems, flowItems, scoreItems, slideItems] = await Promise.all([
    listChildrenOf(checklistsId),
    FOLDER_IDS.eventFlow() ? listChildrenOf(FOLDER_IDS.eventFlow()!) : Promise.resolve([]),
    FOLDER_IDS.scoreSheets() ? listChildrenOf(FOLDER_IDS.scoreSheets()!) : Promise.resolve([]),
    FOLDER_IDS.slides() ? listChildrenOf(FOLDER_IDS.slides()!) : Promise.resolve([]),
  ]);

  // Activities = the checklist subfolders (clean, canonical names).
  const activityFolders = checklistItems.filter(isFolder);

  const items: ActivityCatalogItem[] = activityFolders
    .map((folder) => {
      const norm = normalise(folder.name);
      const templates: ActivityCatalogItem["templates"] = {
        checklist: { ...folder, isFolder: true },
      };
      const flow = bestMatch(norm, flowItems);
      const score = bestMatch(norm, scoreItems);
      const slides = bestMatch(norm, slideItems);
      if (flow) templates.eventFlow = flow;
      if (score) templates.scoreSheet = score;
      if (slides) templates.slides = slides;
      return { name: folder.name, slug: slugify(folder.name), templates };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  cache = { at: Date.now(), items };
  return items;
}

async function copyFolderRecursive(srcFolderId: string, name: string, destParentId: string): Promise<string> {
  const { drive } = googleClients();
  const created = await drive.files.create({
    requestBody: { name, mimeType: MIME.folder, parents: [destParentId] },
    fields: "id",
    supportsAllDrives: true,
  });
  const newId = created.data.id!;
  const children = await listChildrenOf(srcFolderId);
  for (const child of children) {
    if (isFolder(child)) {
      await copyFolderRecursive(child.id, child.name, newId);
    } else {
      await drive.files
        .copy({ fileId: child.id, requestBody: { name: child.name, parents: [newId] }, fields: "id", supportsAllDrives: true })
        .catch(() => null);
    }
  }
  return newId;
}

async function copyOne(tpl: ResolvedTemplate, destParentId: string): Promise<void> {
  const { drive } = googleClients();
  if (tpl.isFolder) {
    await copyFolderRecursive(tpl.id, tpl.name, destParentId);
  } else {
    await drive.files.copy({
      fileId: tpl.id,
      requestBody: { name: tpl.name, parents: [destParentId] },
      fields: "id",
      supportsAllDrives: true,
    });
  }
}

export interface ActivityCopyResult {
  activity: string;
  folderId: string | null;
  copied: Category[];
  missing: Category[];
}

const CATEGORY_LABELS: Record<Category, string> = {
  checklist: "Checklist",
  eventFlow: "Event Flow",
  scoreSheet: "Score Sheet",
  slides: "Slides",
};

/**
 * For each selected activity, create a subfolder under the event folder and
 * duplicate every matched template into it. Best-effort: a failure on one
 * activity or template never aborts the rest.
 */
export async function copyActivitiesIntoEvent(
  activitySlugs: string[],
  eventFolderId: string,
): Promise<ActivityCopyResult[]> {
  const catalog = await getActivityCatalog().catch(() => [] as ActivityCatalogItem[]);
  const bySlug = new Map(catalog.map((c) => [c.slug, c]));
  const { drive } = googleClients();
  const results: ActivityCopyResult[] = [];

  for (const slug of activitySlugs) {
    const item = bySlug.get(slug);
    if (!item) {
      results.push({ activity: slug, folderId: null, copied: [], missing: [] });
      continue;
    }
    const copied: Category[] = [];
    const missing: Category[] = [];
    let activityFolderId: string | null = null;
    try {
      const folder = await drive.files.create({
        requestBody: { name: item.name, mimeType: MIME.folder, parents: [eventFolderId] },
        fields: "id",
        supportsAllDrives: true,
      });
      activityFolderId = folder.data.id!;

      for (const cat of ["checklist", "eventFlow", "scoreSheet", "slides"] as Category[]) {
        const tpl = item.templates[cat];
        if (!tpl) {
          missing.push(cat);
          continue;
        }
        try {
          // Checklist is already a per-activity folder; copy its contents under
          // a "Checklist" subfolder. Others copy as a single file/folder.
          if (cat === "checklist" && tpl.isFolder) {
            await copyFolderRecursive(tpl.id, CATEGORY_LABELS.checklist, activityFolderId);
          } else {
            await copyOne(tpl, activityFolderId);
          }
          copied.push(cat);
        } catch {
          missing.push(cat);
        }
      }
    } catch {
      // folder creation failed — report nothing copied
    }
    results.push({ activity: item.name, folderId: activityFolderId, copied, missing });
  }
  return results;
}
