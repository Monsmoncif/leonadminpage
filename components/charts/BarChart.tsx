"use client";

import {
  BarChart as RechartsBarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  Cell,
} from "recharts";
import { useState } from "react";

interface BarChartProps {
  data: Array<Record<string, unknown>>;
  bars: Array<{
    dataKey: string;
    color: string;
    name: string;
    stackId?: string;
    radius?: [number, number, number, number];
    gradientTo?: string;
  }>;
  xKey?: string;
  height?: number;
  showLegend?: boolean;
  yAxisFormatter?: (value: number) => string;
  valueSuffix?: string;
}

function CustomBarTooltip({ active, payload, label, valueSuffix }: any) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-[#0F172A] text-white rounded-xl px-3.5 py-2.5 shadow-xl border border-white/10 text-xs">
      <div className="text-slate-400 font-semibold mb-1">{label}</div>
      {payload.map((entry: any) => (
        <div key={entry.dataKey} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-200">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: entry.color || "#3B82F6" }}
            />
            {entry.name}
          </span>
          <span className="font-bold text-white tabular-nums">
            {Number(entry.value || 0).toLocaleString()}
            {valueSuffix ? ` ${valueSuffix}` : ""}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function BarChartComponent({
  data,
  bars,
  xKey = "month",
  height = 260,
  showLegend = false,
  yAxisFormatter = (v: number) => `${v}`,
  valueSuffix = "",
}: BarChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  return (
    <ResponsiveContainer width="100%" height={height}>
      <RechartsBarChart
        data={data}
        barGap={4}
        margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
        onMouseMove={(state) => {
          if (state?.activeTooltipIndex !== undefined && typeof state.activeTooltipIndex === "number") {
            setActiveIndex(state.activeTooltipIndex);
          }
        }}
        onMouseLeave={() => setActiveIndex(null)}
      >
        <defs>
          {bars.map((bar) => (
            <linearGradient key={`grad-${bar.dataKey}`} id={`barGrad-${bar.dataKey}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={bar.gradientTo || bar.color} stopOpacity={1} />
              <stop offset="100%" stopColor={bar.color} stopOpacity={0.78} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid strokeDasharray="4 4" stroke="#E5E7EB" strokeOpacity={0.65} vertical={false} />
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
          allowDecimals={false}
          width={38}
          tick={{ fontSize: 11.5, fill: "#9CA3AF" }}
          tickFormatter={yAxisFormatter}
        />
        <Tooltip
          content={<CustomBarTooltip valueSuffix={valueSuffix} />}
          cursor={{ fill: "rgba(37, 99, 235, 0.05)", radius: 8 }}
        />
        {showLegend && (
          <Legend
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: "12px", paddingTop: "10px" }}
          />
        )}
        {bars.map((bar) => (
          <Bar
            key={bar.dataKey}
            dataKey={bar.dataKey}
            name={bar.name}
            fill={`url(#barGrad-${bar.dataKey})`}
            stackId={bar.stackId}
            radius={bar.radius || [8, 8, 2, 2]}
            maxBarSize={32}
          >
            {data.map((_, index) => (
              <Cell
                key={`cell-${index}`}
                fillOpacity={activeIndex === null || activeIndex === index ? 1 : 0.45}
                style={{ transition: "fill-opacity 0.2s ease" }}
              />
            ))}
          </Bar>
        ))}
      </RechartsBarChart>
    </ResponsiveContainer>
  );
}
