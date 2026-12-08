"use client";

import { PROVINCES } from "@/lib/data/locations";
import { MAP_WIDTH, MAP_HEIGHT, ZAMBIA_OUTLINE, PROVINCE_SHAPES } from "./zambia-map-data";

// Real map of Zambia's 10 provinces (geoBoundaries open data, simplified),
// with a pin in each province and animated swap routes between a few of them.

// Curved route between two provinces' pins; bend > 0 curves one way, < 0 the other.
function route(from: string, to: string, bend = 0.25) {
  const a = PROVINCE_SHAPES[from];
  const b = PROVINCE_SHAPES[to];
  if (!a || !b) return "";
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const cx = mx - (b.y - a.y) * bend;
  const cy = my + (b.x - a.x) * bend;
  return `M${a.x} ${a.y} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x} ${b.y}`;
}

const ROUTES: [string, string, number][] = [
  ["CB", "LSK", 0.25],
  ["LSK", "SO", -0.25],
  ["EA", "LSK", 0.2],
];

export function ZambiaMap({ className }: { className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Map of Zambia's ten provinces with swap routes between Copperbelt, Lusaka, Southern and Eastern"
    >
      <defs>
        <linearGradient id="mapFill" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFEDD5" />
          <stop offset="100%" stopColor="#DCFCE7" />
        </linearGradient>
        <linearGradient id="arrowGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#F97316" />
          <stop offset="100%" stopColor="#16A34A" />
        </linearGradient>
        <filter id="mapShadow" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="6" stdDeviation="8" floodColor="#0d5a32" floodOpacity="0.12" />
        </filter>
      </defs>

      {/* Country shape with a soft shadow */}
      <path d={ZAMBIA_OUTLINE} fill="url(#mapFill)" filter="url(#mapShadow)" />

      {/* Provinces */}
      <g>
        {PROVINCES.map((p) => {
          const shape = PROVINCE_SHAPES[p.code];
          if (!shape) return null;
          return (
            <path
              key={p.code}
              d={shape.d}
              fill={p.mostWanted ? "#FED7AA" : "#FFFFFF"}
              fillOpacity={p.mostWanted ? 0.55 : 0.35}
              stroke="#FFFFFF"
              strokeWidth="1.5"
              strokeLinejoin="round"
              className="transition-[fill-opacity] duration-200 hover:fill-opacity-80"
            >
              <title>{`${p.name} Province`}</title>
            </path>
          );
        })}
      </g>

      {/* Country border on top of the province lines */}
      <path d={ZAMBIA_OUTLINE} fill="none" stroke="#EA580C" strokeOpacity="0.45" strokeWidth="2" strokeLinejoin="round" />

      {/* Swap routes */}
      <g opacity="0.9">
        {ROUTES.map(([a, b, bend]) => (
          <path
            key={`${a}-${b}`}
            d={route(a, b, bend)}
            stroke="url(#arrowGrad)"
            strokeWidth="2.5"
            fill="none"
            strokeDasharray="6 5"
            strokeLinecap="round"
            className="animate-swap-arrow"
          />
        ))}
      </g>

      {/* Pins and labels */}
      {PROVINCES.map((p) => {
        const pos = PROVINCE_SHAPES[p.code];
        if (!pos) return null;
        return (
          <g key={p.code} transform={`translate(${pos.x}, ${pos.y})`}>
            {p.mostWanted && <circle r="14" fill="#F97316" opacity="0.25" className="animate-pulse-ring" />}
            <circle r="6.5" fill={p.mostWanted ? "#EA580C" : "#16A34A"} stroke="white" strokeWidth="2" />
            <text
              y="-12"
              textAnchor="middle"
              className="fill-ink"
              fontSize="11"
              fontWeight="700"
              stroke="#FFFFFF"
              strokeWidth="3"
              paintOrder="stroke"
            >
              {p.name}
            </text>
          </g>
        );
      })}

      <text x={MAP_WIDTH - 6} y={MAP_HEIGHT - 4} textAnchor="end" fontSize="8" fill="#64748b" opacity="0.7">
        Boundaries: geoBoundaries (CC BY 4.0)
      </text>
    </svg>
  );
}
