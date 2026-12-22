import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CATEGORIES } from "@/lib/mindtrack/categories";
import { formatHM } from "@/lib/mindtrack/format";
import type { DayBucket } from "@/lib/mindtrack/stats";
import type { CategoryId } from "@/lib/mindtrack/types";

type Unit = "min" | "h";

function toMs(v: number, unit: Unit) {
  return unit === "min" ? v * 60_000 : v * 3_600_000;
}

function ChartTooltip({ active, payload, label, unit }: { active?: boolean; payload?: Array<{ dataKey: string; value: number }>; label?: string; unit: Unit }) {
  if (!active || !payload?.length) return null;
  const rows = payload.filter((p) => p.value > 0);
  const total = rows.reduce((s, p) => s + p.value, 0);
  return (
    <div className="rounded-xl border border-border bg-popover px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-foreground">
        {label} · {formatHM(toMs(total, unit))}
      </p>
      {rows.map((p) => {
        const c = CATEGORIES.find((x) => x.id === p.dataKey)!;
        return (
          <div key={p.dataKey} className="flex items-center gap-2 text-muted-foreground">
            <span className="size-2 rounded-full" style={{ backgroundColor: c.colorVar }} />
            {c.label}: <span className="text-foreground">{formatHM(toMs(p.value, unit))}</span>
          </div>
        );
      })}
    </div>
  );
}

export function StackedBars({ data, unit, height = 220 }: { data: DayBucket[]; unit: Unit; height?: number }) {
  const max = Math.max(0, ...data.map((d) => d.total));
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: -18, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} interval="preserveStartEnd" />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            allowDecimals={false}
            domain={[0, max > 0 ? "auto" : unit === "min" ? 60 : 5]}
            tickFormatter={(v: number) => (unit === "min" ? (v >= 60 ? `${Math.round(v / 60)}h` : `${v}m`) : `${v}h`)}
          />
          <Tooltip cursor={{ fill: "var(--surface-2)", radius: 8 }} content={<ChartTooltip unit={unit} />} />
          {CATEGORIES.map((c, i) => (
            <Bar
              key={c.id}
              dataKey={c.id}
              stackId="a"
              fill={c.colorVar}
              radius={i === CATEGORIES.length - 1 ? [6, 6, 0, 0] : [0, 0, 0, 0]}
              isAnimationActive
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CategoryDonut({ values, size = 180 }: { values: Record<CategoryId, number>; size?: number }) {
  const data = CATEGORIES.map((c) => ({ id: c.id, name: c.label, value: values[c.id] ?? 0, color: c.colorVar })).filter((d) => d.value > 0);
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data.length ? data : [{ id: "none", name: "", value: 1, color: "var(--surface-2)" }]}
            dataKey="value"
            innerRadius="70%"
            outerRadius="100%"
            paddingAngle={data.length > 1 ? 3 : 0}
            stroke="none"
            startAngle={90}
            endAngle={-270}
          >
            {(data.length ? data : [{ color: "var(--surface-2)" }]).map((d, i) => (
              <Cell key={i} fill={d.color} />
            ))}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-xl font-semibold tabular">{formatHM(total)}</span>
        <span className="text-[11px] text-muted-foreground">gesamt</span>
      </div>
    </div>
  );
}

export function CategoryLegend({ values }: { values: Record<CategoryId, number> }) {
  const categories = CATEGORIES.filter((c) => (values[c.id] ?? 0) > 0);
  if (categories.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
      {categories.map((c) => (
        <span key={c.id} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="size-2 rounded-full" style={{ backgroundColor: c.colorVar }} />
          {c.label}
        </span>
      ))}
    </div>
  );
}
