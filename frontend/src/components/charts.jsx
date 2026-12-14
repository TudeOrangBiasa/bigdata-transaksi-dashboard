import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fmtAxis, fmtFull } from "@/lib/format";

const BRAND_COLOR =
  typeof window !== "undefined"
    ? getComputedStyle(document.documentElement).getPropertyValue("--primary").trim() || "#0f766e"
    : "#0f766e";
const DANGER_COLOR =
  typeof window !== "undefined"
    ? getComputedStyle(document.documentElement).getPropertyValue("--destructive").trim() || "#be123c"
    : "#be123c";
const BAR_DEFAULT = BRAND_COLOR;
const BAR_RISK = DANGER_COLOR;

export function TrendChart({ points, peak }) {
  return (
    <>
      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-hidden="true">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-5 rounded bg-primary" /> Total review
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-5 rounded bg-destructive" /> Rating rendah
        </span>
      </div>
      <div
        role="img"
        aria-label={`Grafik tren review per periode. Periode terbanyak ${peak ? peak.period + " dengan " + fmtFull.format(peak.reviewCount) + " review" : "tidak tersedia"}.`}
      >
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={points} accessibilityLayer={false} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="period" tick={{ fontSize: 12 }} minTickGap={36} />
            <YAxis tickFormatter={fmtAxis} width={62} tick={{ fontSize: 12 }} />
            <Tooltip formatter={(value, name) => [fmtFull.format(value), name]} />
            <Line
              type={points.length <= 2 ? "linear" : "monotone"}
              dataKey="reviewCount"
              name="Total review"
              stroke={BRAND_COLOR}
              strokeWidth={2.5}
              dot={points.length <= 2 ? { r: 3 } : false}
              activeDot={{ r: 4 }}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="lowRating"
              name="Rating rendah"
              stroke="#be123c"
              strokeWidth={1.75}
              dot={false}
              activeDot={{ r: 3 }}
              isAnimationActive={false}
            />
            {peak && (
              <ReferenceDot
                x={peak.period}
                y={peak.reviewCount}
                r={6}
                fill="#0f766e"
                stroke="#ffffff"
                strokeWidth={2.5}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}

export function CategoryBarChart({ data, riskyCategory }) {
  const sliced = data.slice(0, 8);
  const showRiskLegend =
    riskyCategory && sliced.some((d) => d.category === riskyCategory.category);
  return (
    <>
      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-hidden="true">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-primary" /> Kategori lain
        </span>
        {showRiskLegend && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-destructive" /> Rating rendah tertinggi
          </span>
        )}
      </div>
      <div
        role="img"
        aria-label={`Grafik batang review per kategori. Kategori terbanyak ${data[0] ? data[0].label + " dengan " + fmtFull.format(data[0].reviewCount) + " review" : "tidak tersedia"}.`}
      >
        <ResponsiveContainer width="100%" height={230}>
          <BarChart
            data={sliced}
            accessibilityLayer={false}
            layout="vertical"
            margin={{ top: 4, right: 12, left: 4, bottom: 4 }}
          >
            <XAxis type="number" tickFormatter={fmtAxis} tick={{ fontSize: 12 }} />
            <YAxis
              type="category"
              dataKey="label"
              width={124}
              tick={{ fontSize: 12 }}
            />
            <Tooltip formatter={(value) => [fmtFull.format(value), "Review"]} />
            <Bar
              dataKey="reviewCount"
              name="Review"
              barSize={20}
              radius={[0, 6, 6, 0]}
              isAnimationActive={false}
            >
              {sliced.map((d) => (
                <Cell
                  key={d.category}
                  fill={
                    riskyCategory && d.category === riskyCategory.category
                      ? BAR_RISK
                      : BAR_DEFAULT
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}
