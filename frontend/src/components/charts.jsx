import { useState } from "react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { fmtAxis, fmtFull } from "@/lib/format";

const BRAND_COLOR = "#0f766e";
const DANGER_COLOR = "#be123c";
const BAR_PALETTE = ["#0f766e", "#0d9488", "#0284c7", "#0369a1", "#2563eb", "#4f46e5", "#475569", "#64748b"];

const CHART_STYLES = [
  { id: "area", label: "Area" },
  { id: "bar", label: "Batang" },
  { id: "line", label: "Garis" },
];

export function TrendChart({ points, peak }) {
  const [style, setStyle] = useState("area");

  const commonAxes = (
    <>
      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
      <XAxis dataKey="period" tick={{ fontSize: 11 }} minTickGap={36} />
      <YAxis
        yAxisId="left"
        tickFormatter={fmtAxis}
        width={54}
        tick={{ fontSize: 11 }}
        axisLine={false}
        tickLine={false}
      />
      <YAxis
        yAxisId="right"
        orientation="right"
        tickFormatter={fmtAxis}
        width={46}
        tick={{ fontSize: 11, fill: DANGER_COLOR }}
        axisLine={false}
        tickLine={false}
      />
      <Tooltip
        formatter={(value, name) => [fmtFull.format(value), name]}
        contentStyle={{ fontSize: "12px", borderRadius: "8px", borderColor: "#e2e8f0" }}
      />
    </>
  );

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <div className="flex flex-wrap gap-x-4 gap-y-1" aria-hidden="true">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-primary" /> Total review (kiri)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-destructive" /> Rating rendah 1-2 (kanan)
          </span>
        </div>
        <div className="inline-flex items-center rounded-md border border-border bg-muted/50 p-0.5" role="group" aria-label="Gaya grafik tren">
          {CHART_STYLES.map((item) => (
            <Button
              key={item.id}
              type="button"
              variant={style === item.id ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setStyle(item.id)}
              aria-pressed={style === item.id}
              className={
                "h-7 px-2.5 text-xs transition-all duration-150 active:scale-[0.97] " +
                (style === item.id ? "bg-card font-semibold text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")
              }
            >
              {item.label}
            </Button>
          ))}
        </div>
      </div>
      <div
        role="img"
        aria-label={`Grafik tren review per periode. Periode terbanyak ${peak ? peak.period + " dengan " + fmtFull.format(peak.reviewCount) + " review" : "tidak tersedia"}.`}
      >
        <ResponsiveContainer width="100%" height={300}>
          {style === "bar" ? (
            <BarChart data={points} accessibilityLayer={false} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
              {commonAxes}
              <Bar yAxisId="left" dataKey="reviewCount" name="Total review" fill={BRAND_COLOR} radius={[4, 4, 0, 0]} animationDuration={300} />
              <Bar yAxisId="right" dataKey="lowRating" name="Rating rendah (1-2)" fill={DANGER_COLOR} radius={[4, 4, 0, 0]} animationDuration={300} />
            </BarChart>
          ) : style === "line" ? (
            <LineChart data={points} accessibilityLayer={false} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
              {commonAxes}
              <Line
                yAxisId="left"
                type={points.length <= 2 ? "linear" : "monotone"}
                dataKey="reviewCount"
                name="Total review"
                stroke={BRAND_COLOR}
                strokeWidth={2.5}
                dot={points.length <= 2 ? { r: 3 } : false}
                activeDot={{ r: 5 }}
                animationDuration={300}
              />
              <Line
                yAxisId="right"
                type={points.length <= 2 ? "linear" : "monotone"}
                dataKey="lowRating"
                name="Rating rendah (1-2)"
                stroke={DANGER_COLOR}
                strokeWidth={2}
                dot={points.length <= 2 ? { r: 3 } : false}
                activeDot={{ r: 4 }}
                animationDuration={300}
              />
              {peak && (
                <ReferenceDot yAxisId="left" x={peak.period} y={peak.reviewCount} r={5} fill={BRAND_COLOR} stroke="#ffffff" strokeWidth={2} />
              )}
            </LineChart>
          ) : (
            <ComposedChart data={points} accessibilityLayer={false} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
              {commonAxes}
              <Area
                yAxisId="left"
                type={points.length <= 2 ? "linear" : "monotone"}
                dataKey="reviewCount"
                name="Total review"
                stroke={BRAND_COLOR}
                fill={BRAND_COLOR}
                fillOpacity={0.14}
                strokeWidth={2.25}
                dot={points.length <= 2 ? { r: 3 } : false}
                activeDot={{ r: 5 }}
                animationDuration={300}
              />
              <Line
                yAxisId="right"
                type={points.length <= 2 ? "linear" : "monotone"}
                dataKey="lowRating"
                name="Rating rendah (1-2)"
                stroke={DANGER_COLOR}
                strokeWidth={2}
                dot={points.length <= 2 ? { r: 3 } : false}
                activeDot={{ r: 4 }}
                animationDuration={300}
              />
              {peak && (
                <ReferenceDot yAxisId="left" x={peak.period} y={peak.reviewCount} r={5} fill={BRAND_COLOR} stroke="#ffffff" strokeWidth={2} />
              )}
            </ComposedChart>
          )}
        </ResponsiveContainer>
      </div>
    </>
  );
}

export function CategoryBarChart({ data, riskyCategory, activeCategory, onSelectCategory }) {
  const sliced = data.slice(0, 8);
  const showRiskLegend =
    riskyCategory && sliced.some((d) => d.category === riskyCategory.category);
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground" aria-hidden="true">
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-primary" /> Volume kategori
          </span>
          {showRiskLegend && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-destructive" /> Rasio keluhan tertinggi
            </span>
          )}
        </div>
        {onSelectCategory && <span className="text-[11px] text-muted-foreground">Klik batang untuk filter</span>}
      </div>
      <div
        role="img"
        aria-label={`Grafik batang review per kategori. Kategori terbanyak ${data[0] ? data[0].label + " dengan " + fmtFull.format(data[0].reviewCount) + " review" : "tidak tersedia"}.`}
      >
        <ResponsiveContainer width="100%" height={300}>
          <BarChart
            data={sliced}
            accessibilityLayer={false}
            layout="vertical"
            margin={{ top: 4, right: 12, left: 4, bottom: 4 }}
          >
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e5e7eb" />
            <XAxis type="number" tickFormatter={fmtAxis} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis
              type="category"
              dataKey="label"
              width={120}
              tick={{ fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: "rgba(15, 118, 110, 0.06)" }}
              formatter={(value) => [fmtFull.format(value), "Review"]}
              contentStyle={{ fontSize: "12px", borderRadius: "8px", borderColor: "#e2e8f0" }}
            />
            <Bar
              dataKey="reviewCount"
              name="Review"
              barSize={22}
              radius={[0, 6, 6, 0]}
              animationDuration={350}
              className={onSelectCategory ? "cursor-pointer" : undefined}
              onClick={(entry) => {
                if (onSelectCategory && entry?.category) {
                  onSelectCategory(entry.category);
                }
              }}
            >
              {sliced.map((d, idx) => {
                const isRisk = riskyCategory && d.category === riskyCategory.category;
                const isSelected = activeCategory && d.category === activeCategory;
                const baseColor = isRisk ? DANGER_COLOR : BAR_PALETTE[idx % BAR_PALETTE.length];
                return (
                  <Cell
                    key={d.category}
                    fill={baseColor}
                    fillOpacity={activeCategory && !isSelected ? 0.35 : 1}
                  />
                );
              })}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}

import { Pie, PieChart } from "recharts";

const REASON_PALETTE = ["#be123c", "#ea580c", "#d97706", "#0284c7", "#64748b"];
const REASON_STYLES = [
  { id: "donut", label: "Donut" },
  { id: "bar", label: "Batang" },
  { id: "list", label: "Daftar" },
];

export function BadReasonsChart({ reasons, totalLowRating }) {
  const [style, setStyle] = useState("donut");
  const topReasons = reasons.slice(0, 5);
  const maxCount = topReasons[0]?.count || 1;

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">
          5 penyebab teratas dari {fmtFull.format(totalLowRating || 0)} review
        </span>
        <div
          className="inline-flex items-center rounded-md border border-border bg-muted/50 p-0.5"
          role="group"
          aria-label="Gaya grafik penyebab rating rendah"
        >
          {REASON_STYLES.map((item) => (
            <Button
              key={item.id}
              type="button"
              variant={style === item.id ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setStyle(item.id)}
              aria-pressed={style === item.id}
              className={
                "h-7 px-2.5 text-xs transition-all duration-150 active:scale-[0.97] " +
                (style === item.id
                  ? "bg-card font-semibold text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground")
              }
            >
              {item.label}
            </Button>
          ))}
        </div>
      </div>

      {style === "donut" ? (
        <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
          <div className="sm:col-span-5" role="img" aria-label="Diagram donat penyebab rating rendah">
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={topReasons}
                  dataKey="count"
                  nameKey="reason"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={84}
                  paddingAngle={2}
                  animationDuration={350}
                >
                  {topReasons.map((entry, idx) => (
                    <Cell key={entry.reason} fill={REASON_PALETTE[idx % REASON_PALETTE.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value, _name, props) => [
                    `${fmtFull.format(value)} (${props?.payload?.share?.toFixed(1) ?? "0"}%)`,
                    props?.payload?.reason || "Keluhan",
                  ]}
                  contentStyle={{ fontSize: "12px", borderRadius: "8px", borderColor: "#e2e8f0" }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="space-y-2.5 sm:col-span-7">
            {topReasons.map((r, idx) => (
              <li key={r.reason} className="flex items-center justify-between gap-2 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-xs"
                    style={{ backgroundColor: REASON_PALETTE[idx % REASON_PALETTE.length] }}
                  />
                  <span className="truncate font-medium">{r.reason}</span>
                </span>
                <span className="shrink-0 tabular-nums text-xs text-muted-foreground">
                  {fmtFull.format(r.count)} ({r.share.toFixed(1)}%)
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : style === "bar" ? (
        <div role="img" aria-label="Grafik batang penyebab rating rendah">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart
              data={topReasons}
              layout="vertical"
              accessibilityLayer={false}
              margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e5e7eb" />
              <XAxis type="number" tickFormatter={fmtAxis} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis
                type="category"
                dataKey="reason"
                width={150}
                tick={{ fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "rgba(190, 18, 60, 0.06)" }}
                formatter={(value, _name, props) => [
                  `${fmtFull.format(value)} (${props?.payload?.share?.toFixed(1) ?? "0"}%)`,
                  "Keluhan",
                ]}
                contentStyle={{ fontSize: "12px", borderRadius: "8px", borderColor: "#e2e8f0" }}
              />
              <Bar dataKey="count" barSize={20} radius={[0, 6, 6, 0]} animationDuration={350}>
                {topReasons.map((entry, idx) => (
                  <Cell key={entry.reason} fill={REASON_PALETTE[idx % REASON_PALETTE.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <ul className="space-y-3.5 py-1">
          {topReasons.map((r, idx) => (
            <li key={r.reason}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium">{r.reason}</span>
                <span className="shrink-0 tabular-nums text-xs text-muted-foreground">
                  {fmtFull.format(r.count)} ({r.share.toFixed(1)}%)
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${(r.count / maxCount) * 100}%`,
                    backgroundColor: REASON_PALETTE[idx % REASON_PALETTE.length],
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
