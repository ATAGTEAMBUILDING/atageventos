/**
 * API client — talks to the EventOps backend (api/).
 *
 * Same signatures the UI already used when this was a mock, so no component
 * changed. Base URL from VITE_API_URL, default http://localhost:8080.
 */
import type { EventSummary, EventWorkspaceData } from "@/domain/types";
import { enqueueRequest, flushOutbox } from "@/lib/offline";

// Production serves the web from the API (same origin) → empty base, relative URLs.
// Local dev sets VITE_API_URL (see web/.env.development) to reach the API on :8080.
const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "";

export const API_BASE = BASE;

async function getJSON<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { credentials: "include" });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${path}`);
  return res.json() as Promise<T>;
}

export async function listEvents(): Promise<EventSummary[]> {
  return getJSON<EventSummary[]>("/api/events");
}

export async function getEvent(id: string): Promise<EventSummary | undefined> {
  const res = await fetch(`${BASE}/api/events/${id}`, { credentials: "include" });
  if (res.status === 404) return undefined;
  if (!res.ok) throw new Error(`${res.status} for /api/events/${id}`);
  return res.json();
}

export interface CreateEventInput {
  name: string;
  client: string;
  codename?: string;
  venue: string;
  city: string;
  date: string;
  pax: number;
  teams: number;
  activities?: string[];
}

export interface ActivityCatalogItem {
  name: string;
  slug: string;
  has: { checklist: boolean; eventFlow: boolean; scoreSheet: boolean; slides: boolean };
}

export async function listActivities(): Promise<ActivityCatalogItem[]> {
  return getJSON<ActivityCatalogItem[]>("/api/activities");
}

export async function createEvent(input: CreateEventInput): Promise<EventSummary> {
  const res = await fetch(`${BASE}/api/events`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(`${res.status} creating event`);
  return res.json();
}

export async function getWorkspace(id: string): Promise<EventWorkspaceData> {
  return getJSON<EventWorkspaceData>(`/api/events/${id}/workspace`);
}

// --- Write-back (mutations) --------------------------------------------------

async function send(path: string, method: string, body: unknown): Promise<unknown> {
  // Offline: queue it and resolve (the UI already updated optimistically).
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    await enqueueRequest(method, path, body);
    return { queued: true };
  }
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    // Network failure (dropped signal) — queue for replay on reconnect.
    await enqueueRequest(method, path, body);
    return { queued: true };
  }
  if (!res.ok) throw new Error(`${res.status} ${method} ${path}`); // real error (e.g. 403) — surfaced to caller
  void flushOutbox(); // drain anything queued earlier
  return res.json();
}

// --- Auth --------------------------------------------------------------------

export type Role = "Admin" | "Producer" | "Facilitator" | "Viewer";
export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}
export interface AuthState {
  user: SessionUser | null;
  oauth: boolean; // real Google OAuth available
  devLoginAvailable: boolean; // dev-login available
}

export async function fetchAuthState(): Promise<AuthState> {
  const res = await fetch(`${BASE}/api/auth/me`, { credentials: "include" });
  if (res.ok) return { user: (await res.json()) as SessionUser, oauth: false, devLoginAvailable: false };
  const body = (await res.json().catch(() => ({}))) as { oauth?: boolean; devLogin?: boolean };
  return { user: null, oauth: !!body.oauth, devLoginAvailable: !!body.devLogin };
}

export async function devLogin(role: Role): Promise<SessionUser> {
  const res = await fetch(`${BASE}/api/auth/dev-login`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role }),
  });
  if (!res.ok) throw new Error("dev-login failed");
  return res.json();
}

export async function logout(): Promise<void> {
  await fetch(`${BASE}/api/auth/logout`, { method: "POST", credentials: "include" });
}

export const googleLoginUrl = `${BASE}/api/auth/google`;

export const putScore = (eventId: string, teamId: string, challengeKey: string, points: number) =>
  send(`/api/events/${eventId}/scores`, "PUT", { teamId, challengeKey, points });

export const putAdjustments = (eventId: string, teamId: string, bonus: number, penalty: number) =>
  send(`/api/events/${eventId}/teams/${teamId}/adjustments`, "PUT", { bonus, penalty });

export const patchPacking = (itemId: string, done: boolean) =>
  send(`/api/packing/${itemId}`, "PATCH", { done });

export const patchProcurement = (itemId: string, status: string) =>
  send(`/api/procurement/${itemId}`, "PATCH", { status });

export const patchFlow = (blockId: string, completed: boolean) =>
  send(`/api/flow/${blockId}`, "PATCH", { completed });

export const putStationMapping = (stationId: string, producer: string | null, facilitators: string[]) =>
  send(`/api/stations/${stationId}/mapping`, "PUT", { producer, facilitators });

export const generateRotation = (eventId: string) =>
  send(`/api/events/${eventId}/rotation/generate`, "POST", {});

