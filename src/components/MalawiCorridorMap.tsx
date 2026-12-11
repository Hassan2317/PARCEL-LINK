import React, { useState } from 'react';
import type { CorridorMetric } from '../types/dpcris';

interface HubPoint {
  name: string;
  x: number;
  y: number;
  region: string;
}

const HUBS: Record<string, HubPoint> = {
  Karonga: { name: 'Karonga', x: 148, y: 42, region: 'Northern' },
  Mzuzu: { name: 'Mzuzu', x: 158, y: 120, region: 'Northern' },
  Kasungu: { name: 'Kasungu', x: 138, y: 205, region: 'Central' },
  Salima: { name: 'Salima', x: 192, y: 245, region: 'Central' },
  Lilongwe: { name: 'Lilongwe', x: 150, y: 268, region: 'Central' },
  Mangochi: { name: 'Mangochi', x: 222, y: 318, region: 'Southern' },
  Zomba: { name: 'Zomba', x: 215, y: 368, region: 'Southern' },
  Blantyre: { name: 'Blantyre', x: 194, y: 404, region: 'Southern' },
};

interface MalawiCorridorMapProps {
  corridors: CorridorMetric[];
  onSelectCorridor?: (corridor: string) => void;
}

export const MalawiCorridorMap: React.FC<MalawiCorridorMapProps> = ({
  corridors,
  onSelectCorridor,
}) => {
  const [selectedCorridor, setSelectedCorridor] = useState<CorridorMetric | null>(
    corridors[0] ?? null
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-6 bg-[#F6F9FC] border border-slate-200 rounded-lg p-4 flex flex-col items-center">
        <svg
          viewBox="0 0 320 460"
          className="w-full max-w-[280px] h-auto"
          role="img"
          aria-label="Malawi national postal and courier corridor map"
        >
          {/* Malawi territory silhouette */}
          <path
            d="M126,22 L162,24 L178,66 L190,118 L186,178 L208,236 L220,285 L254,324 L250,378 L228,432 L188,442 L168,408 L170,355 L138,312 L106,274 L104,218 L122,162 L124,96 Z"
            fill="#FFFFFF"
            stroke="#CBD5E1"
            strokeWidth="1.5"
          />
          {/* Lake Malawi water body using logo cerulean tint */}
          <path
            d="M174,56 C192,88 202,138 202,190 C202,232 214,274 234,306 C244,296 244,264 236,228 C230,180 222,122 198,66 Z"
            fill="#E0F2FE"
            stroke="#7DD3FC"
            strokeWidth="1"
          />
          <text
            x="220"
            y="180"
            fontSize="9"
            fontWeight="500"
            fill="#005288"
            transform="rotate(80 220 180)"
            textAnchor="middle"
            className="select-none"
          >
            Lake Malawi
          </text>

          {/* Corridor connections */}
          {corridors.map((c) => {
            const from = HUBS[c.origin];
            const to = HUBS[c.destination];
            if (!from || !to) return null;
            const isDelayed = c.delayedCount > 0;
            const isActive = selectedCorridor?.corridor === c.corridor;
            return (
              <g
                key={c.corridor}
                className="cursor-pointer"
                onClick={() => {
                  setSelectedCorridor(c);
                  onSelectCorridor?.(c.corridor);
                }}
              >
                <line
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  stroke={isDelayed ? '#B91C1C' : '#00A8A8'}
                  strokeWidth={isActive ? 3.5 : 2.2}
                  strokeDasharray={isDelayed ? '4 3' : undefined}
                  opacity={isActive ? 1 : 0.78}
                />
              </g>
            );
          })}

          {/* District Hubs */}
          {Object.values(HUBS).map((hub) => {
            const isMajor = ['Lilongwe', 'Blantyre', 'Mzuzu'].includes(hub.name);
            return (
              <g key={hub.name}>
                <circle
                  cx={hub.x}
                  cy={hub.y}
                  r={isMajor ? 6 : 4.2}
                  fill={isMajor ? '#005288' : '#0095D9'}
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
                <text
                  x={hub.x - 10}
                  y={hub.y + 3.5}
                  fontSize="10"
                  fontWeight={isMajor ? '600' : '500'}
                  fill="#0F172A"
                  textAnchor="end"
                  className="select-none"
                >
                  {hub.name}
                </text>
              </g>
            );
          })}
        </svg>

        <div className="mt-3 pt-3 border-t border-slate-200 w-full flex items-center justify-between text-xs text-slate-600">
          <span className="font-medium text-[#005288]">Teal line: On-time route</span>
          <span className="font-medium text-red-700">Dashed red: SLA delay</span>
        </div>
      </div>

      <div className="lg:col-span-6 space-y-3.5">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">Active National Corridors</h4>
          <p className="text-[13px] text-slate-600 mt-0.5">
            Select a route to inspect live shipment volumes and SLA status.
          </p>
        </div>

        <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white overflow-hidden">
          {corridors.map((c) => {
            const isSelected = selectedCorridor?.corridor === c.corridor;
            return (
              <button
                key={c.corridor}
                type="button"
                onClick={() => {
                  setSelectedCorridor(c);
                  onSelectCorridor?.(c.corridor);
                }}
                className={`w-full px-4 py-3 text-left flex items-center justify-between gap-4 transition-colors ${
                  isSelected ? 'bg-[#EFF6FB]' : 'hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 truncate">{c.corridor}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {HUBS[c.origin]?.region ?? 'National'} → {HUBS[c.destination]?.region ?? 'National'}
                  </div>
                </div>
                <div className="text-right shrink-0 font-mono text-[13px] tabular-nums">
                  <div className="font-semibold text-[#005288]">{c.parcelCount} parcels</div>
                  <div className={c.delayedCount > 0 ? 'text-red-700 font-medium text-xs' : 'text-[#00A8A8] font-medium text-xs'}>
                    {c.delayedCount > 0 ? `${c.delayedCount} delayed` : 'All nominal'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
