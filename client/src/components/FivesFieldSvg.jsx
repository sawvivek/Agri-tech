import React, { useState } from 'react';
import { CloudRain, Sun, Cloud, AlertTriangle, Pause, Play, Droplets } from 'lucide-react';

function cropColorStyle(cropName = '', pattern = 'sole') {
  if (pattern === 'fallow' || /fallow/i.test(cropName)) {
    return { fill: '#e5e0d3', stroke: '#7a7262', label: 'Fallow' };
  }
  const lower = cropName.toLowerCase();
  if (lower.includes('4:2') || lower.includes('intercrop')) {
    return { fill: '#c8e6c9', stroke: '#1b5e20', label: 'Intercrop 4:2' };
  }
  if (lower.includes('soybean')) {
    return { fill: '#dcedc8', stroke: '#2e7d32', label: 'Soybean' };
  }
  if (lower.includes('tur')) {
    return { fill: '#ffe0b2', stroke: '#b25b00', label: 'Tur' };
  }
  if (lower.includes('gram') || lower.includes('chana')) {
    return { fill: '#fff3c4', stroke: '#8a6d00', label: 'Gram' };
  }
  return { fill: '#d7ece2', stroke: '#1e6b3f', label: cropName || 'Crop' };
}

function arrangementTag(arr) {
  if (arr === 'owned') return 'Owned';
  if (arr === 'leased') return 'Leased';
  if (arr === 'sharecropped') return 'Sharecropped';
  if (arr === 'family_managed') return 'Family-managed';
  return 'Other';
}

/**
 * Top-down proportional schematic 2D SVG visualization for F.I.V.E.S.
 * Uses color + icon + text labels everywhere (never color alone).
 */
export function FivesFieldSvg({ snapshot, selectedPlotId, onSelectPlot }) {
  const [motionPaused, setMotionPaused] = useState(false);

  const blocks = snapshot?.blocks || [];
  // Group blocks by plot
  const plotMap = new Map();
  for (const blk of blocks) {
    if (!plotMap.has(blk.plotId)) {
      plotMap.set(blk.plotId, {
        plotId: blk.plotId,
        plotName: blk.plotName,
        plotTotalAcres: Number(blk.plotTotalAcres || blk.allocatedAcres || 1),
        arrangement: blk.arrangement || 'owned',
        items: []
      });
    }
    plotMap.get(blk.plotId).items.push(blk);
  }
  const plots = Array.from(plotMap.values());
  const totalAcres = plots.reduce((s, p) => s + Math.max(0.1, p.plotTotalAcres), 0) || 1;

  const weatherState = snapshot?.weatherState || 'sunny';
  const showRainLines = (weatherState === 'rain' || weatherState === 'heavy_rain') && !motionPaused;

  // Layout inside 800 x 310 SVG field boundary
  const padX = 18;
  const gap = 12;
  const usableWidth = 800 - padX * 2 - gap * Math.max(0, plots.length - 1);
  let cursorX = padX;

  return (
    <div className="flex flex-col gap-1.5 min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface border border-borderLine font-semibold">
            {weatherState === 'rain' || weatherState === 'heavy_rain' ? (
              <CloudRain className="w-3.5 h-3.5 text-[var(--accent-blue)]" aria-hidden="true" />
            ) : weatherState === 'cloudy' ? (
              <Cloud className="w-3.5 h-3.5 text-inkMuted" aria-hidden="true" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-[var(--accent-amber)]" aria-hidden="true" />
            )}
            <span className="capitalize">
              {weatherState.replace('_', ' ')} ({snapshot?.dailyRainMm ?? 0} mm today)
            </span>
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface border border-borderLine font-semibold">
            <Droplets className="w-3.5 h-3.5 text-[var(--accent-blue)]" aria-hidden="true" />
            <span>
              {snapshot?.soilMoisturePct !== null && snapshot?.soilMoisturePct !== undefined
                ? `Soil moisture est. ${snapshot.soilMoisturePct}%`
                : snapshot?.waterBalanceStatus || 'water balance incomplete'}
            </span>
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMotionPaused((p) => !p)}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-borderLine bg-surface text-[11px] font-semibold min-h-[28px]"
        >
          {motionPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
          <span>{motionPaused ? 'Resume motion' : 'Pause motion'}</span>
        </button>
      </div>

      <div className="relative rounded-xl border border-borderLine bg-surface overflow-hidden">
        <svg
          viewBox="0 0 800 310"
          role="img"
          aria-label="Schematic proportional 2D virtual farm field showing plots, crop blocks, stages, and weather condition"
          className="w-full h-44 sm:h-52 lg:h-56 block select-none"
          preserveAspectRatio="xMidYMid meet"
        >
          {/* Sky/soil base backdrop */}
          <rect
            x="0"
            y="0"
            width="800"
            height="310"
            fill={weatherState === 'dry_spell' ? '#f5ead6' : weatherState === 'heavy_rain' ? '#dce7ee' : '#eef3e6'}
          />
          <rect x="8" y="8" width="784" height="294" rx="14" fill="none" stroke="#8a9684" strokeDasharray="6 4" strokeWidth="1.5" />

          {plots.map((plot) => {
            const pWidth = Math.max(85, Math.round((plot.plotTotalAcres / totalAcres) * usableWidth));
            const px = cursorX;
            cursorX += pWidth + gap;
            const isSelected = Number(selectedPlotId) === Number(plot.plotId);

            const sumBlocks = plot.items.reduce((s, it) => s + Number(it.allocatedAcres || 0), 0);
            const fallowRem = Math.max(0, Number((plot.plotTotalAcres - sumBlocks).toFixed(3)));
            const renderItems = fallowRem > 0.05
              ? [
                  ...plot.items,
                  {
                    blockKey: `fallow-${plot.plotId}`,
                    cropName: 'Fallow Remainder',
                    croppingPattern: 'fallow',
                    allocatedAcres: fallowRem,
                    stage: 'Fallow',
                    progressPct: 0,
                    pestFlagged: false,
                    ruleValidationStatus: 'verified_feasible'
                  }
                ]
              : plot.items;

            let cursorY = 56;
            const innerHeight = 236;

            return (
              <g
                key={plot.plotId}
                onClick={() => onSelectPlot && onSelectPlot(plot.plotId)}
                className="cursor-pointer"
              >
                <rect
                  x={px}
                  y={18}
                  width={pWidth}
                  height={276}
                  rx="10"
                  fill="#ffffff"
                  fillOpacity="0.82"
                  stroke={isSelected ? '#1e6b3f' : '#9aa396'}
                  strokeWidth={isSelected ? '3' : '1.5'}
                />
                <text x={px + 10} y={36} fontSize="13" fontWeight="800" fill="#18221c">
                  {plot.plotName} ({plot.plotTotalAcres} ac)
                </text>
                <text x={px + 10} y={50} fontSize="10" fontWeight="600" fill="#4f5f56">
                  {arrangementTag(plot.arrangement)}
                </text>

                {renderItems.map((blk) => {
                  const bh = Math.max(
                    44,
                    Math.round((Number(blk.allocatedAcres) / Math.max(0.1, plot.plotTotalAcres)) * (innerHeight - 6))
                  );
                  const by = cursorY;
                  cursorY += bh + 3;
                  const style = cropColorStyle(blk.cropName, blk.croppingPattern);

                  return (
                    <g key={blk.blockKey}>
                      <rect
                        x={px + 8}
                        y={by}
                        width={Math.max(40, pWidth - 16)}
                        height={Math.min(bh, 290 - by)}
                        rx="7"
                        fill={style.fill}
                        stroke={blk.ruleValidationStatus === 'UNVALIDATED_EXPERIMENT' ? '#b82424' : style.stroke}
                        strokeDasharray={blk.ruleValidationStatus === 'UNVALIDATED_EXPERIMENT' ? '4 2' : undefined}
                        strokeWidth="1.5"
                      />
                      <text x={px + 14} y={by + 16} fontSize="11.5" fontWeight="700" fill="#132218">
                        {blk.cropName.slice(0, 18)} • {Number(blk.allocatedAcres)} ac
                      </text>
                      <text x={px + 14} y={by + 30} fontSize="10" fontWeight="600" fill="#2c3e32">
                        Stage: {blk.stage} ({blk.progressPct}%)
                        {blk.pestFlagged ? ' ⚠ Pest' : ''}
                      </text>
                      {/* Stage progress bar */}
                      <rect x={px + 14} y={by + 35} width={Math.max(20, pWidth - 36)} height="4" rx="2" fill="#000000" fillOpacity="0.12" />
                      <rect
                        x={px + 14}
                        y={by + 35}
                        width={Math.round((Math.max(20, pWidth - 36) * Math.min(100, blk.progressPct)) / 100)}
                        height="4"
                        rx="2"
                        fill={style.stroke}
                      />
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Subtle rain overlay lines */}
          {showRainLines &&
            Array.from({ length: 18 }).map((_, idx) => {
              const rx = 30 + idx * 42;
              const ry = 18 + (idx % 3) * 45;
              return (
                <line
                  key={idx}
                  x1={rx}
                  y1={ry}
                  x2={rx - 10}
                  y2={ry + 24}
                  stroke="#1f5d96"
                  strokeWidth={weatherState === 'heavy_rain' ? '2.2' : '1.4'}
                  strokeOpacity="0.55"
                >
                  <animateTransform
                    attributeName="transform"
                    type="translate"
                    from="0 0"
                    to="-14 48"
                    dur={weatherState === 'heavy_rain' ? '0.7s' : '1.2s'}
                    repeatCount="indefinite"
                  />
                </line>
              );
            })}
        </svg>

        {blocks.some((b) => b.pestFlagged) && (
          <div className="px-3 py-1 bg-[var(--badge-amber-bg)] border-t border-[var(--accent-amber)] text-[11px] font-semibold flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-[var(--accent-amber)] shrink-0" />
            <span>Pest/disease concern logged — schedule field inspection / KVK check (no fabricated chemical dosage).</span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-inkMuted">
        <span>Schematic proportional field view (not a legal cadastral map). Dashed red outline = Unvalidated Experiment.</span>
        <span>Day {snapshot?.dayIndex ?? 0} • {snapshot?.virtualDate || ''}</span>
      </div>
    </div>
  );
}
