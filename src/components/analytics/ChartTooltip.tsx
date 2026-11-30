"use client";

import React from "react";

interface TooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
  dataKey?: string;
}

export function NexusChartTooltip({
  active,
  payload,
  label,
  formatter,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
  formatter?: (value: number, name: string) => string;
}) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div
      className="rounded-lg border px-3.5 py-2.5 shadow-lg text-xs"
      style={{
        backgroundColor: "var(--chart-tooltip-bg)",
        borderColor: "var(--chart-tooltip-border)",
      }}
    >
      {label && (
        <div className="mb-1.5 font-mono text-xs font-semibold text-ink-secondary">
          {label}
        </div>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const val = typeof entry.value === "number" ? entry.value : 0;
          const name = entry.name || entry.dataKey || "";
          return (
            <div key={`${name}-${idx}`} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-ink-secondary">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: entry.color || "var(--chart-primary)" }}
                />
                {name}
              </span>
              <span className="font-mono font-semibold text-ink tabular-nums">
                {formatter ? formatter(val, name) : val.toLocaleString()}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
