import {
  Check,
  Clock3,
  Plus,
  Route as RouteIcon,
  Search,
  Users,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { catalog, type Mission, plan, resources } from "#/lib/dispatches/plan";

const colors = ["#ff92ac", "#c7a5ff", "#ffca77", "#53ffab", "#65c9ff"];
const format = (n: number) => n.toLocaleString("en-US");
const describe = (values: number[]) =>
  values
    .flatMap((n, i) =>
      n ? [`${format(n)} ${resources[i].toLowerCase()}`] : [],
    )
    .join(" · ");
const panel = "rounded-2xl border bg-[#061636]/75 p-4 sm:p-5";
const input = "min-w-0 rounded-lg border bg-[#091c42] px-3 py-2 text-sm";
const key = (m: Mission) => `${m.location} - ${m.name}`;

export function Dispatches() {
  const [goals, setGoals] = useState<Mission[]>([]);
  const [initial, setInitial] = useState([0, 0, 0, 210, 0]);
  const [query, setQuery] = useState("");
  const [skill, setSkill] = useState("");
  const result = useMemo(() => plan(goals, initial), [goals, initial]);
  const matches = catalog.filter(
    (m) =>
      (!skill || m.skill === skill) &&
      [key(m), m.region, m.bonus, m.skill, describe(m.reward)]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  function toggle(m: Mission) {
    setGoals(goals.includes(m) ? goals.filter((g) => g !== m) : [...goals, m]);
  }
  return (
    <div className="mx-auto w-full max-w-[1440px] p-4 text-sm sm:p-7 lg:p-9">
      <p className="text-xs font-bold uppercase tracking-[.2em] text-[var(--kicker)]">
        Crimson Desert
      </p>
      <h1 className="mt-1 text-4xl font-bold tracking-tight">Dispatches</h1>
      <p className="mt-2 mb-6 text-muted-foreground">
        Choose missions in order. The planner adds support runs to cover their
        costs.
      </p>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(340px,2fr)_minmax(0,3fr)]">
        <section className={panel}>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Intended Dispatches</h2>
            <span className="text-xs text-muted-foreground">
              {matches.length} missions
            </span>
          </div>
          <div className="my-4 flex gap-2">
            <label className="relative flex min-w-0 grow">
              <Search className="absolute top-3 left-3 size-4" />
              <input
                className={`${input} w-full pl-9`}
                aria-label="Search missions"
                placeholder="Mission, place or reward"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <select
              aria-label="Skill"
              className={`${input} max-w-32`}
              value={skill}
              onChange={(e) => setSkill(e.target.value)}
            >
              <option value="">All skills</option>
              {Array.from(new Set(catalog.map((m) => m.skill)))
                .sort()
                .map((s) => (
                  <option key={s}>{s}</option>
                ))}
            </select>
          </div>
          <div className="max-h-[38vh] space-y-2 overflow-auto pr-1 xl:max-h-[650px]">
            {!matches.length && <p>Try another search or skill.</p>}
            {matches.map((m) => (
              <button
                type="button"
                key={key(m)}
                aria-pressed={goals.includes(m)}
                onClick={() => toggle(m)}
                className="group flex w-full cursor-pointer items-start gap-2 rounded-xl border bg-white/5 p-3 text-left hover:bg-white/10 aria-pressed:border-primary aria-pressed:bg-primary/10"
              >
                <span className="grow">
                  <span className="block font-semibold">{m.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {m.location}
                  </span>
                  <span className="my-2 flex items-center gap-1 text-xs">
                    <Clock3 size={13} />
                    {m.hours}h <Users size={13} className="ml-2" />
                    {m.members} · {m.skill}
                  </span>
                  <span className="block text-xs leading-5 text-muted-foreground">
                    Costs {describe(m.cost)}
                  </span>
                  <span className="block text-xs leading-5 text-[#72ffc1]">
                    {[describe(m.reward), m.bonus].filter(Boolean).join(" + ")}
                  </span>
                </span>
                <span className="rounded-full bg-white/10 p-1 group-aria-pressed:bg-primary group-aria-pressed:text-primary-foreground">
                  {goals.includes(m) ? <Check size={16} /> : <Plus size={16} />}
                </span>
              </button>
            ))}
          </div>
        </section>
        <div className="min-w-0 space-y-5">
          <section className={panel}>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">
                Your plan · {goals.length}
              </h2>
              {!!goals.length && (
                <button
                  type="button"
                  className="cursor-pointer text-xs underline"
                  onClick={() => setGoals([])}
                >
                  Clear all
                </button>
              )}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {goals.map((m) => (
                <button
                  key={key(m)}
                  type="button"
                  onClick={() => toggle(m)}
                  className="flex cursor-pointer items-center gap-2 rounded-lg bg-primary px-2 py-1 text-xs font-semibold text-primary-foreground"
                >
                  {key(m)} <X size={14} />
                </button>
              ))}
              {!goals.length && (
                <p className="text-muted-foreground">
                  Select a dispatch to see its supply needs and timeline.
                </p>
              )}
            </div>
            <details className="mt-4 border-t pt-3">
              <summary className="cursor-pointer">
                Starting stock · {describe(initial) || "Empty"}
              </summary>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                {resources.map((r, i) => (
                  <label key={r}>
                    {r}
                    <input
                      type="number"
                      min="0"
                      max="99999999"
                      className={`${input} mt-1 w-full`}
                      value={initial[i] || ""}
                      placeholder="0"
                      onChange={(e) =>
                        setInitial(
                          initial.map((n, j) =>
                            j === i
                              ? Math.max(
                                  0,
                                  Math.min(
                                    99999999,
                                    Math.floor(+e.target.value),
                                  ),
                                )
                              : n,
                          ),
                        )
                      }
                    />
                  </label>
                ))}
              </div>
            </details>
            {result.blocked && (
              <p role="alert" className="mt-3 text-destructive">
                Plan paused. Add food or funds to starting stock to pay for the
                next run. Try 210 food.
              </p>
            )}
          </section>
          <Forecast result={result} />
          <section className={panel}>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <RouteIcon size={19} />
              Run order
            </h2>
            <p className="my-2 text-xs text-muted-foreground">
              {result.steps.length} runs · {format(result.hour)} in-game hours ·
              One party at a time, base rewards, no skill bonuses.
            </p>
            <div className="max-h-80 divide-y overflow-auto">
              {result.steps.map(({ mission: m, intended, hour }) => (
                <div key={hour} className="flex gap-3 py-3">
                  <span className="w-14 shrink-0 text-xs tabular-nums text-muted-foreground">
                    {format(hour)}h
                  </span>
                  <div>
                    <p className={intended ? "text-primary" : "text-sky-300"}>
                      {intended ? "Intended" : "Support"} · {m.name}
                    </p>
                    <p className="text-xs">
                      {m.location} · {m.members} members · {m.hours}h
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      − {describe(m.cost)}
                    </p>
                    <p className="text-xs text-emerald-300">
                      +{" "}
                      {[describe(m.reward), m.bonus]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
      <p className="mt-4 text-xs text-muted-foreground">
        Repeatable missions from{" "}
        <a
          className="underline"
          href="https://www.reddit.com/r/CrimsonDesert/comments/1ssk3ur/dispatch_mission_database_and_management_sheet/"
        >
          Casiell89’s community sheet
        </a>
        . Assumes all locations are unlocked. Game updates may change
        availability.
      </p>
    </div>
  );
}

function Forecast({ result }: { result: ReturnType<typeof plan> }) {
  const [mode, setMode] = useState("gained");
  const [range, setRange] = useState(0);
  const [hidden, setHidden] = useState<string[]>([]);
  const end = range || result.hour || 24;
  const data = result.points.filter(
    (p, i, points) => p.hour <= end && p.hour !== points[i + 1]?.hour,
  );
  const last = data[data.length - 1];
  if (last.hour < end) data.push({ ...last, hour: end });
  return (
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Resource forecast</h2>
        <div className="flex gap-2">
          <select
            className={input}
            aria-label="Metric"
            value={mode}
            onChange={(e) => setMode(e.target.value)}
          >
            <option value="gained">Total gained</option>
            <option value="stock">Stock left</option>
          </select>
          <select
            className={input}
            aria-label="Time range"
            value={range}
            onChange={(e) => setRange(+e.target.value)}
          >
            <option value="0">Full plan</option>
            {[24, 72, 168, 336, 720].map((h) => (
              <option key={h} value={h}>
                {h} hours
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="my-5 flex flex-wrap justify-between gap-2">
        {resources.map((r, i) => (
          <button
            type="button"
            key={r}
            aria-pressed={!hidden.includes(r)}
            onClick={() =>
              setHidden(
                hidden.includes(r)
                  ? hidden.filter((x) => x !== r)
                  : [...hidden, r],
              )
            }
            className="cursor-pointer text-left aria-[pressed=false]:opacity-40"
          >
            <span className="flex items-center gap-1 text-xs">
              <span
                className="size-2 rounded-full"
                style={{ background: colors[i] }}
              />
              {r}
            </span>
            <strong className="text-lg tabular-nums">
              {format((mode === "stock" ? last.stock : last.gained)[i])}
            </strong>
          </button>
        ))}
      </div>
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ right: 20, top: 8 }}>
            <CartesianGrid
              vertical={false}
              stroke="#ffffff25"
              strokeDasharray="4 4"
            />
            <XAxis
              type="number"
              dataKey="hour"
              domain={[0, end]}
              unit="h"
              stroke="#bdd3ef"
              fontSize={11}
              tickLine={false}
            />
            <YAxis
              width={44}
              stroke="#bdd3ef"
              fontSize={11}
              axisLine={false}
              tickLine={false}
              tickFormatter={(n) => (n >= 1000 ? `${n / 1000}k` : n)}
            />
            <Tooltip
              contentStyle={{ background: "#071939", borderRadius: 10 }}
              labelFormatter={(h) => `${h}h`}
            />
            {resources.map((r, i) => (
              <Line
                key={r}
                hide={hidden.includes(r)}
                name={r}
                dataKey={`${mode}.${i}`}
                type="stepAfter"
                stroke={colors[i]}
                strokeWidth={2.5}
                isAnimationActive={false}
                dot={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs text-muted-foreground">
        In-game hours · Costs apply at departure and rewards at completion.
        Select a resource to toggle its line.
      </p>
    </section>
  );
}
