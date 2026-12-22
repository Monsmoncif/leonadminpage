"use client";

import {
  LineChart as RechartsLineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Area,
  AreaChart,
} from "recharts";

interface LineChartProps {
  data: Array<Record<string, unknown>>;
  lines: Array<{
    dataKey: string;
    color: string;
    name: string;
    dashed?: boolean;
  }>;
  xKey?: string;
  height?: number;
  showGrid?: boolean;
  yAxisFormatter?: (value: number) => string;
  useArea?: boolean;
  currencyPrefix?: string;
}

function defaultCompactYAxis(v: number): string {
  if (v === 0) return "0";
  if (Math.abs(v) >= 1000) {
    const k = v / 1000;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}K`;
  }
  return String(v);
}

function CustomLineTooltip({ active, payload, label, currencyPrefix }: any) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-[#0F172A] text-white rounded-xl px-3.5 py-2.5 shadow-xl border border-white/10 text-xs">
      <div className="text-slate-400 font-semibold mb-1">{label}</div>
      {payload.map((entry: any) => (
        <div key={entry.dataKey} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-200">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: entry.color || "#22C55E" }}
            />
            {entry.name}
          </span>
          <span className="font-bold text-white tabular-nums">
            {currencyPrefix ? `${currencyPrefix} ` : ""}
            {Number(entry.value || 0).toLocaleString("en-US", {
              minimumFractionDigits: 0,
              maximumFractionDigits: 2,
            })}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function LineChartComponent({
  data,
  lines,
  xKey = "month",
  height = 260,
  showGrid = true,
  yAxisFormatter = defaultCompactYAxis,
  useArea = false,
  currencyPrefix = "AED",
}: LineChartProps) {
  const Chart = useArea ? AreaChart : RechartsLineChart;

  return (
    <ResponsiveContainer width="100%" height={height}>
      <Chart data={data} margin={{ top: 8, right: 12, left: -4, bottom: 0 }}>
        <defs>
          {lines.map((line) => (
            <linearGradient key={`areaGrad-${line.dataKey}`} id={`areaGrad-${line.dataKey}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={line.color} stopOpacity={0.28} />
              <stop offset="65%" stopColor={line.color} stopOpacity={0.07} />
              <stop offset="100%" stopColor={line.color} stopOpacity={0.0} />
            </linearGradient>
          ))}
        </defs>
        {showGrid && (
          <CartesianGrid strokeDasharray="4 4" stroke="#E5E7EB" strokeOpacity={0.65} vertical={false} />
        )}
        <XAxis
          dataKey={xKey}
          axisLine={false}
          tickLine={false}
          tick={{ fontSize: 11.5, fill: "#6F767E", fontWeight: 500 }}
          dy={6}
        />
        <YAxis
          axisLine={false}
          tickLine={false}
          width={48}
          tick={{ fontSize: 11.5, fill: "#9CA3AF" }}
          tickFormatter={yAxisFormatter}
        />
        <Tooltip
          content={<CustomLineTooltip currencyPrefix={currencyPrefix} />}
          cursor={{ strokeDasharray: "4 4", stroke: "#94A3B8" }}
        />
        {lines.map((line) =>
          useArea ? (
            <Area
              key={line.dataKey}
              type="monotone"
              dataKey={line.dataKey}
              name={line.name}
              stroke={line.color}
              strokeWidth={2.75}
              fill={`url(#areaGrad-${line.dataKey})`}
              dot={{ r: 3, fill: "#FFFFFF", stroke: line.color, strokeWidth: 2 }}
              activeDot={{ r: 5.5, strokeWidth: 2.5, fill: "#FFFFFF", stroke: line.color }}
            />
          ) : (
            <Line
              key={line.dataKey}
              type="monotone"
              dataKey={line.dataKey}
              name={line.name}
              stroke={line.color}
              strokeWidth={2.75}
              strokeDasharray={line.dashed ? "8 4" : undefined}
              dot={{ r: 3, fill: "#FFFFFF", stroke: line.color, strokeWidth: 2 }}
              activeDot={{ r: 5.5, strokeWidth: 2.5, fill: "#FFFFFF", stroke: line.color }}
            />
          )
        )}
      </Chart>
    </ResponsiveContainer>
  );
}
