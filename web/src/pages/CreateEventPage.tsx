import { useState, useEffect, Fragment } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { Card, Btn, Field, inputStyle } from "@/components/ui";
import { Icon } from "@/lib/icons";
import { useToast } from "@/lib/toast";
import { createEvent, listActivities, type ActivityCatalogItem } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { PARENT_FOLDER } from "@/domain/seed";

const STEPS = ["Basics", "Teams", "Programme", "Review"];

export function CreateEventPage() {
  const navigate = useNavigate();
  const { canManage } = useAuth();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [f, setF] = useState({
    name: "", client: "", codename: "", venue: "", city: "",
    date: "2026-05-14", time: "09:00 – 16:00", pax: "90", teams: "6", stations: "5", roundMin: "24",
  });
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const canNext = step !== 0 || (f.name.trim() !== "" && f.client.trim() !== "");

  const [catalog, setCatalog] = useState<ActivityCatalogItem[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  useEffect(() => {
    listActivities()
      .then(setCatalog)
      .catch(() => setCatalog([]));
  }, []);
  const toggleActivity = (slug: string) =>
    setSelected((s) => (s.includes(slug) ? s.filter((x) => x !== slug) : [...s, slug]));
  const selectedNames = selected.map((slug) => catalog.find((c) => c.slug === slug)?.name ?? slug);

  async function finish() {
    const ev = await createEvent({
      name: f.name, client: f.client, codename: f.codename, venue: f.venue, city: f.city,
      date: f.date, pax: Number(f.pax) || 0, teams: Number(f.teams) || 0,
      activities: selected,
    });
    toast(
      selected.length
        ? `Event created — ${selected.length} ${selected.length === 1 ? "activity" : "activities"} duplicated into Drive`
        : "Event created — folder scaffolded in Drive",
      "good",
    );
    navigate(`/events/${ev.id}`);
  }

  if (!canManage) return <Navigate to="/" replace />;

  return (
    <div className="fadeup py-6 max-w-3xl mx-auto w-full" style={{ paddingLeft: "max(20px,env(safe-area-inset-left,0px))", paddingRight: "max(20px,env(safe-area-inset-right,0px))" }}>
      <h1 className="text-2xl font-bold mb-1">Create a new event</h1>
      <p className="text-sm mb-6 text-muted">A workspace, Drive folder and the full deliverable set are scaffolded as you go.</p>

      <div className="flex items-center gap-1 mb-6 overflow-x-auto pb-1">
        {STEPS.map((s, i) => (
          <Fragment key={s}>
            <button onClick={() => i <= step && setStep(i)} disabled={i > step} className="flex items-center gap-2 px-1 shrink-0">
              <span className="w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center font-mono" style={i < step ? { background: "var(--good)", color: "#fff" } : i === step ? { background: "var(--accent)", color: "#fff" } : { background: "var(--surface-2)", color: "var(--faint)" }}>
                {i < step ? <Icon name="check" className="w-3.5 h-3.5" stroke={2.5} /> : i + 1}
              </span>
              <span className="text-sm font-semibold hidden sm:inline" style={{ color: i === step ? "var(--text)" : "var(--muted)" }}>
                {s}
              </span>
            </button>
            {i < STEPS.length - 1 && <div className="h-px flex-1 min-w-4" style={{ background: "var(--border-2)" }} />}
          </Fragment>
        ))}
      </div>

      <Card className="min-h-[300px]">
        {step === 0 && (
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <Field label="Event name">
                <input value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Grab Engineering Leadership Summit 2026" className="rounded-lg px-3 py-2 text-sm w-full" style={inputStyle} />
              </Field>
            </div>
            <Field label="Client / sponsor">
              <input value={f.client} onChange={(e) => set("client", e.target.value)} placeholder="e.g. Grab Holdings" className="rounded-lg px-3 py-2 text-sm w-full" style={inputStyle} />
            </Field>
            <Field label="Theme / codename">
              <input value={f.codename} onChange={(e) => set("codename", e.target.value)} placeholder="e.g. The Island Escape Expedition" className="rounded-lg px-3 py-2 text-sm w-full" style={inputStyle} />
            </Field>
            <Field label="Venue">
              <input value={f.venue} onChange={(e) => set("venue", e.target.value)} placeholder="e.g. Bintan Lagoon Adventure Camp" className="rounded-lg px-3 py-2 text-sm w-full" style={inputStyle} />
            </Field>
            <Field label="City / region">
              <input value={f.city} onChange={(e) => set("city", e.target.value)} placeholder="e.g. Riau Islands" className="rounded-lg px-3 py-2 text-sm w-full" style={inputStyle} />
            </Field>
            <Field label="Event date">
              <input type="date" value={f.date} onChange={(e) => set("date", e.target.value)} className="rounded-lg px-3 py-2 text-sm w-full" style={inputStyle} />
            </Field>
            <Field label="Operating window">
              <input value={f.time} onChange={(e) => set("time", e.target.value)} className="rounded-lg px-3 py-2 text-sm w-full" style={inputStyle} />
            </Field>
          </div>
        )}
        {step === 1 && (
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Delegates (pax)">
              <input type="number" value={f.pax} onChange={(e) => set("pax", e.target.value)} className="rounded-lg px-3 py-2 text-sm w-full" style={inputStyle} />
            </Field>
            <Field label="Competing teams" hint="Delegates split evenly across teams.">
              <input type="number" value={f.teams} onChange={(e) => set("teams", e.target.value)} className="rounded-lg px-3 py-2 text-sm w-full" style={inputStyle} />
            </Field>
            <div className="sm:col-span-2 rounded-lg p-4 text-sm flex items-start gap-3" style={{ background: "var(--surface-2)" }}>
              <Icon name="users" className="w-5 h-5 mt-0.5 shrink-0 text-teal" />
              <div>
                <div className="font-semibold">Team roster</div>
                <div className="mt-0.5 text-muted">
                  {f.pax || 0} delegates ÷ {f.teams || 0} teams ≈ <b className="font-mono">{Number(f.teams) > 0 ? Math.ceil(Number(f.pax) / Number(f.teams)) : 0}</b> per team. Names import from the client sheet after creation.
                </div>
              </div>
            </div>
          </div>
        )}
        {step === 2 && (
          <div className="flex flex-col gap-5">
            <Field label="Activities" hint="Pick the activities this event runs. Each one's checklist, event flow, score sheet and slides are copied from the template library into the event's Drive folder.">
              <ActivityPicker catalog={catalog} selected={selected} onToggle={toggleActivity} />
            </Field>
            <div className="grid sm:grid-cols-3 gap-4">
            <Field label="Challenge stations">
              <input type="number" value={f.stations} onChange={(e) => set("stations", e.target.value)} className="rounded-lg px-3 py-2 text-sm w-full" style={inputStyle} />
            </Field>
            <Field label="Minutes per round">
              <input type="number" value={f.roundMin} onChange={(e) => set("roundMin", e.target.value)} className="rounded-lg px-3 py-2 text-sm w-full" style={inputStyle} />
            </Field>
            <Field label="Format">
              <select defaultValue="Tournament rotation" className="rounded-lg px-3 py-2 text-sm w-full" style={inputStyle}>
                <option>Tournament rotation</option>
                <option>Fixed tracks</option>
                <option>Plenary + breakouts</option>
              </select>
            </Field>
            <p className="sm:col-span-3 text-xs text-faint">
              With {f.teams || 0} teams over {f.stations || 0} stations, the rotation tool adds a Base Camp rest slot so every team clears every challenge with no clash.
            </p>
            </div>
          </div>
        )}
        {step === 3 && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg flex items-center justify-center text-white" style={{ background: "var(--accent)" }}>
                <Icon name="calendar" className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-lg">{f.name || "Untitled event"}</div>
                <div className="text-sm text-muted">
                  {f.client || "—"}
                  {f.codename ? ` · ${f.codename}` : ""}
                </div>
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-x-6 gap-y-3 text-sm rounded-lg p-4" style={{ background: "var(--surface-2)" }}>
              {[
                ["Venue", `${f.venue || "TBD"}, ${f.city || "—"}`],
                ["Date", fmtDate(f.date)],
                ["Window", f.time],
                ["Delegates", `${f.pax || 0} · ${f.teams || 0} teams`],
                ["Programme", `${f.stations || 0} stations × ${f.roundMin || 0} min`],
                ["Activities", selected.length ? `${selected.length} selected` : "None"],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b pb-2" style={{ borderColor: "var(--border)" }}>
                  <span className="text-muted">{k}</span>
                  <span className="font-medium text-right">{v}</span>
                </div>
              ))}
            </div>
            <div className="rounded-lg p-3 text-xs flex items-start gap-2.5" style={{ background: "var(--accent-sft)", color: "var(--accent-2)" }}>
              <Icon name="folder" className="w-4 h-4 mt-0.5 shrink-0" />
              <span>
                A folder <b className="font-mono">{PARENT_FOLDER} / {f.name || "Untitled event"}</b> is created from the master template, shared with your OS team. Files you generate are owned by you within it.
              </span>
            </div>
          </div>
        )}
      </Card>

      <div className="flex items-center justify-between mt-5">
        <Btn variant="ghost" onClick={step === 0 ? () => navigate("/") : () => setStep(step - 1)} icon={step === 0 ? undefined : "chevL"}>
          {step === 0 ? "Cancel" : "Back"}
        </Btn>
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-faint">
            Step {step + 1} / {STEPS.length}
          </span>
          <Btn onClick={step === STEPS.length - 1 ? finish : () => setStep(step + 1)} disabled={!canNext} icon={step === STEPS.length - 1 ? "check" : "chevR"}>
            {step === STEPS.length - 1 ? "Create event" : "Continue"}
          </Btn>
        </div>
      </div>
    </div>
  );
}

function ActivityPicker({
  catalog,
  selected,
  onToggle,
}: {
  catalog: ActivityCatalogItem[];
  selected: string[];
  onToggle: (slug: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selectedItems = selected
    .map((slug) => catalog.find((c) => c.slug === slug))
    .filter((c): c is ActivityCatalogItem => Boolean(c));
  const filtered = catalog.filter((c) => c.name.toLowerCase().includes(query.trim().toLowerCase()));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!catalog.length) {
    return (
      <div className="rounded-lg px-3 py-2.5 text-sm text-muted" style={inputStyle}>
        No activity library connected yet — activities will be available once the Drive library is linked.
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="rounded-lg px-3 py-2 text-sm w-full flex items-center justify-between gap-2"
        style={inputStyle}
      >
        <span className={selected.length ? "" : "text-faint"}>
          {selected.length ? `${selected.length} ${selected.length === 1 ? "activity" : "activities"} selected` : "Select activities…"}
        </span>
        <Icon name="chevD" className="w-4 h-4 shrink-0 text-faint" />
      </button>

      {selectedItems.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {selectedItems.map((c) => (
            <button
              key={c.slug}
              type="button"
              onClick={() => onToggle(c.slug)}
              className="flex items-center gap-1 rounded-full pl-2.5 pr-1.5 py-1 text-xs font-medium"
              style={{ background: "var(--accent-sft)", color: "var(--accent-2)" }}
            >
              {c.name}
              <span className="w-4 h-4 rounded-full flex items-center justify-center" style={{ background: "var(--accent-2)", color: "#fff" }}>
                <Icon name="chevL" className="w-2.5 h-2.5 rotate-45" stroke={3} />
              </span>
            </button>
          ))}
        </div>
      )}

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div
            className="absolute z-20 mt-1 w-full rounded-lg shadow-lg overflow-hidden"
            style={{ background: "var(--surface)", border: "1px solid var(--border-2)" }}
          >
            <div className="p-2 border-b flex items-center gap-2" style={{ borderColor: "var(--border)" }}>
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search activities…"
                className="rounded-md px-2.5 py-1.5 text-sm w-full"
                style={inputStyle}
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="shrink-0 w-7 h-7 rounded-md flex items-center justify-center hover:bg-[var(--surface-2)]"
                style={{ border: "1px solid var(--border-2)" }}
              >
                <Icon name="chevL" className="w-3.5 h-3.5 rotate-45 text-faint" stroke={3} />
              </button>
            </div>
            <div className="max-h-64 overflow-y-auto py-1">
              {filtered.length === 0 && <div className="px-3 py-2 text-sm text-faint">No matches.</div>}
              {filtered.map((c) => {
                const on = selected.includes(c.slug);
                return (
                  <button
                    key={c.slug}
                    type="button"
                    onClick={() => onToggle(c.slug)}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-left hover:bg-[var(--surface-2)]"
                  >
                    <span
                      className="w-4 h-4 rounded flex items-center justify-center shrink-0"
                      style={on ? { background: "var(--accent)", color: "#fff" } : { border: "1.5px solid var(--border-2)" }}
                    >
                      {on && <Icon name="check" className="w-3 h-3" stroke={3} />}
                    </span>
                    <span className="flex-1 truncate">{c.name}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-2 px-3 py-2 border-t" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
              <span className="text-xs text-faint">{selected.length} selected</span>
              <Btn size="sm" icon="check" onClick={() => setOpen(false)}>
                Done
              </Btn>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
