import { useMemo, useRef, useState } from 'react';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import worldAtlas from 'world-atlas/countries-110m.json';
import {
  ChevronDown,
  ChevronUp,
  Globe,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { DrakkarDeal } from '../types';
import {
  COUNTRIES_BY_NUMERIC_ID,
  getCountryFlag,
  resolveCountry,
  type Country,
} from '../data/countries';

const MAP_WIDTH = 960;
const MAP_HEIGHT = 480;
const ANTARCTICA_ID = '010';
const EMPTY_LAND_FILL = '#202026';
const EMPTY_LAND_STROKE = '#32323c';

const STAGE_META: Array<{ key: DrakkarDeal['stage']; label: string; color: string }> = [
  { key: 'lead', label: 'Lead', color: '#a1a1aa' },
  { key: 'proposta', label: 'Proposta', color: '#60a5fa' },
  { key: 'negociacao', label: 'Negociação', color: '#fbbf24' },
  { key: 'pedido_fechado', label: 'Fechado', color: '#34d399' },
  { key: 'perdido', label: 'Perdido', color: '#fb7185' },
];

// Perceptual thermal heatmap stops tailored to dark zinc UI
const HEATMAP_STOPS: Array<{ t: number; rgb: [number, number, number] }> = [
  { t: 0.0, rgb: [59, 130, 246] },  // blue-500 (low)
  { t: 0.25, rgb: [6, 182, 212] },  // cyan-500
  { t: 0.5, rgb: [16, 185, 129] },  // emerald-500
  { t: 0.75, rgb: [245, 158, 11] }, // amber-500
  { t: 1.0, rgb: [244, 63, 94] },   // rose-500 (high)
];

function interpolateHeatmapColor(count: number, maxCount: number): string {
  if (count <= 0 || maxCount <= 0) return EMPTY_LAND_FILL;

  // When every active country has 1 deal, use a vibrant mid-cool tone instead of extreme cold/hot
  const ratio = maxCount === 1 ? 0.35 : Math.min(1, Math.max(0, (count - 1) / (maxCount - 1)));

  let lower = HEATMAP_STOPS[0];
  let upper = HEATMAP_STOPS[HEATMAP_STOPS.length - 1];

  for (let i = 0; i < HEATMAP_STOPS.length - 1; i++) {
    if (ratio >= HEATMAP_STOPS[i].t && ratio <= HEATMAP_STOPS[i + 1].t) {
      lower = HEATMAP_STOPS[i];
      upper = HEATMAP_STOPS[i + 1];
      break;
    }
  }

  const localT = upper.t === lower.t ? 0 : (ratio - lower.t) / (upper.t - lower.t);
  const r = Math.round(lower.rgb[0] + (upper.rgb[0] - lower.rgb[0]) * localT);
  const g = Math.round(lower.rgb[1] + (upper.rgb[1] - lower.rgb[1]) * localT);
  const b = Math.round(lower.rgb[2] + (upper.rgb[2] - lower.rgb[2]) * localT);

  return `rgb(${r}, ${g}, ${b})`;
}

interface WorldFeatureProps {
  name?: string;
}

interface PreparedCountryFeature {
  id: string;
  key: string;
  d: string;
  label: string;
  country: Country | null;
}

interface CountryStat {
  country: Country;
  count: number;
  stages: Record<DrakkarDeal['stage'], number>;
  inMap: boolean;
}

interface HoveredState {
  key: string;
  label: string;
  country: Country | null;
  stat: CountryStat | null;
  x: number;
  y: number;
  containerW: number;
  containerH: number;
}

// Compute TopoJSON -> SVG paths once at module load
const { features: PREPARED_FEATURES, mapNumericIds: MAP_NUMERIC_IDS } = (() => {
  const topology = worldAtlas as unknown as Topology<{
    countries: GeometryCollection<WorldFeatureProps>;
  }>;

  const geo = feature(topology, topology.objects.countries) as FeatureCollection<
    Geometry,
    WorldFeatureProps
  >;

  const filtered: Feature<Geometry, WorldFeatureProps>[] = geo.features.filter(
    (f) => String(f.id ?? '') !== ANTARCTICA_ID
  );

  const filteredCollection: FeatureCollection<Geometry, WorldFeatureProps> = {
    type: 'FeatureCollection',
    features: filtered,
  };

  const projection = geoNaturalEarth1().fitExtent(
    [
      [12, 12],
      [MAP_WIDTH - 12, MAP_HEIGHT - 12],
    ],
    filteredCollection
  );
  const pathGenerator = geoPath(projection);

  const numericIds = new Set<string>();
  const prepared: PreparedCountryFeature[] = [];

  for (let i = 0; i < filtered.length; i++) {
    const f = filtered[i];
    const d = pathGenerator(f);
    if (!d) continue;

    const rawId = f.id !== undefined ? String(f.id).padStart(3, '0') : '';
    if (rawId) numericIds.add(rawId);

    const country = rawId ? (COUNTRIES_BY_NUMERIC_ID[rawId] ?? null) : null;
    const label = country?.name || f.properties?.name || 'Território';

    prepared.push({
      id: rawId,
      key: rawId || `territory-${i}`,
      d,
      label,
      country,
    });
  }

  return { features: prepared, mapNumericIds: numericIds };
})();

export interface WorldHeatmapProps {
  deals: DrakkarDeal[];
  selectedCountryCode: string | null;
  onSelectCountry: (countryCode: string | null) => void;
  isFilteredBySearch?: boolean;
}

export function WorldHeatmap({
  deals,
  selectedCountryCode,
  onSelectCountry,
  isFilteredBySearch = false,
}: WorldHeatmapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const didDragRef = useRef(false);

  const [isExpanded, setIsExpanded] = useState(true);
  const [hovered, setHovered] = useState<HoveredState | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);

  const { statsByNumericId, rankedStats, maxCount, mappedCount, unmappedDeals } = useMemo(() => {
    const byCode = new Map<string, CountryStat>();
    const unmapped: Array<{ label: string; count: number }> = [];
    const unmappedCounter = new Map<string, number>();
    let mapped = 0;

    for (const deal of deals) {
      const country = resolveCountry(deal.country_region);
      if (!country) {
        const key = (deal.country_region || '').trim() || 'Sem país';
        unmappedCounter.set(key, (unmappedCounter.get(key) || 0) + 1);
        continue;
      }

      mapped += 1;
      const existing = byCode.get(country.code);
      if (existing) {
        existing.count += 1;
        existing.stages[deal.stage] = (existing.stages[deal.stage] || 0) + 1;
      } else {
        byCode.set(country.code, {
          country,
          count: 1,
          stages: {
            lead: deal.stage === 'lead' ? 1 : 0,
            proposta: deal.stage === 'proposta' ? 1 : 0,
            negociacao: deal.stage === 'negociacao' ? 1 : 0,
            pedido_fechado: deal.stage === 'pedido_fechado' ? 1 : 0,
            perdido: deal.stage === 'perdido' ? 1 : 0,
          },
          inMap: MAP_NUMERIC_IDS.has(country.numericId),
        });
      }
    }

    const numericMap = new Map<string, CountryStat>();
    for (const stat of byCode.values()) {
      numericMap.set(stat.country.numericId, stat);
    }

    const ranked = [...byCode.values()].sort(
      (a, b) => b.count - a.count || a.country.name.localeCompare(b.country.name, 'pt-BR')
    );

    const max = ranked.length > 0 ? ranked[0].count : 0;

    for (const [label, count] of unmappedCounter.entries()) {
      unmapped.push({ label, count });
    }
    unmapped.sort((a, b) => b.count - a.count);

    return {
      statsByNumericId: numericMap,
      rankedStats: ranked,
      maxCount: max,
      mappedCount: mapped,
      unmappedDeals: unmapped,
    };
  }, [deals]);

  const unmappedCount = deals.length - mappedCount;
  const topCountry = rankedStats[0] ?? null;

  const clampPan = (x: number, y: number, z: number) => {
    const maxOffsetX = (MAP_WIDTH * (z - 1)) / 2;
    const maxOffsetY = (MAP_HEIGHT * (z - 1)) / 2;
    return {
      x: Math.max(-maxOffsetX, Math.min(maxOffsetX, x)),
      y: Math.max(-maxOffsetY, Math.min(maxOffsetY, y)),
    };
  };

  const handleZoom = (delta: number) => {
    setZoom((prev) => {
      const next = Math.max(1, Math.min(4, Number((prev + delta).toFixed(2))));
      setPan((currentPan) => (next === 1 ? { x: 0, y: 0 } : clampPan(currentPan.x, currentPan.y, next)));
      return next;
    });
  };

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handlePointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    didDragRef.current = false;
    if (zoom <= 1) return;
    dragStateRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      originX: pan.x,
      originY: pan.y,
      moved: false,
    };
    setIsPanning(true);
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragStateRef.current;
    if (drag && mapContainerRef.current) {
      const rect = mapContainerRef.current.getBoundingClientRect();
      const scaleX = MAP_WIDTH / Math.max(1, rect.width);
      const scaleY = MAP_HEIGHT / Math.max(1, rect.height);
      const dx = (event.clientX - drag.startX) * scaleX;
      const dy = (event.clientY - drag.startY) * scaleY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        drag.moved = true;
        didDragRef.current = true;
      }
      setPan(clampPan(drag.originX + dx, drag.originY + dy, zoom));
    }

    if (hovered && mapContainerRef.current) {
      const rect = mapContainerRef.current.getBoundingClientRect();
      setHovered((prev) =>
        prev
          ? {
              ...prev,
              x: event.clientX - rect.left,
              y: event.clientY - rect.top,
              containerW: rect.width,
              containerH: rect.height,
            }
          : null
      );
    }
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
    setIsPanning(false);
  };

  const handleCountryClick = (country: Country | null, stat: CountryStat | null) => {
    if (didDragRef.current) {
      didDragRef.current = false;
      return;
    }
    if (!country || !stat) return;
    onSelectCountry(selectedCountryCode === country.code ? null : country.code);
  };

  const tooltipStyle = useMemo(() => {
    if (!hovered) return undefined;
    const width = hovered.containerW || 600;
    const height = hovered.containerH || 320;
    const tooltipW = 220;
    const tooltipH = hovered.stat ? 150 : 68;

    const left =
      hovered.x + 16 + tooltipW > width
        ? Math.max(8, hovered.x - tooltipW - 12)
        : hovered.x + 14;
    const top =
      hovered.y + 16 + tooltipH > height
        ? Math.max(8, hovered.y - tooltipH - 12)
        : hovered.y + 14;

    return { left, top };
  }, [hovered]);

  const selectedStat = useMemo(() => {
    if (!selectedCountryCode) return null;
    return rankedStats.find((s) => s.country.code === selectedCountryCode) ?? null;
  }, [rankedStats, selectedCountryCode]);

  const heatmapGradient =
    'linear-gradient(90deg, rgb(59,130,246) 0%, rgb(6,182,212) 25%, rgb(16,185,129) 50%, rgb(245,158,11) 75%, rgb(244,63,94) 100%)';

  const svgTransform = `translate(${MAP_WIDTH / 2 + pan.x}, ${MAP_HEIGHT / 2 + pan.y}) scale(${zoom}) translate(${-MAP_WIDTH / 2}, ${-MAP_HEIGHT / 2})`;

  return (
    <section className="elevated p-4 lg:p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center flex-shrink-0">
            <Globe className="w-4.5 h-4.5 text-indigo-400" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-zinc-100 flex items-center gap-2 flex-wrap">
              Mapa Mundi de Negócios
              {isFilteredBySearch && (
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                  filtrado pela busca
                </span>
              )}
            </h2>
            <p className="text-xs text-zinc-500">
              Heatmap por número de cards em cada país • Clique em um país para filtrar o funil
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {selectedCountryCode && (
            <button
              type="button"
              onClick={() => onSelectCountry(null)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-indigo-500/15 text-indigo-200 border border-indigo-500/30 hover:bg-indigo-500/25 transition-colors"
            >
              {selectedStat ? (
                <>
                  <span aria-hidden="true">{getCountryFlag(selectedStat.country.code)}</span>
                  <span>{selectedStat.country.name}</span>
                  <span className="tabular-nums text-indigo-300">({selectedStat.count})</span>
                </>
              ) : (
                <span>Limpar filtro de país</span>
              )}
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="btn-ghost text-xs py-1.5 px-2.5 border border-zinc-800 hover:border-zinc-700"
            aria-expanded={isExpanded}
          >
            {isExpanded ? (
              <>
                Recolher <ChevronUp className="w-3.5 h-3.5" />
              </>
            ) : (
              <>
                Mostrar mapa <ChevronDown className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Compact KPI summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-zinc-950/60 border border-zinc-800/70 rounded-lg px-3 py-2">
          <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
            Países ativos
          </p>
          <p className="text-lg font-semibold text-zinc-100 tabular-nums font-mono mt-0.5">
            {rankedStats.length}
          </p>
        </div>
        <div className="bg-zinc-950/60 border border-zinc-800/70 rounded-lg px-3 py-2">
          <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
            Cards mapeados
          </p>
          <p className="text-lg font-semibold text-zinc-100 tabular-nums font-mono mt-0.5">
            {mappedCount}
            <span className="text-xs font-normal text-zinc-500 ml-1">/ {deals.length}</span>
          </p>
        </div>
        <div className="bg-zinc-950/60 border border-zinc-800/70 rounded-lg px-3 py-2">
          <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
            País líder
          </p>
          <p className="text-sm font-semibold text-zinc-100 truncate mt-1 flex items-center gap-1.5">
            {topCountry ? (
              <>
                <span aria-hidden="true">{getCountryFlag(topCountry.country.code)}</span>
                <span className="truncate">{topCountry.country.name}</span>
                <span className="text-xs font-mono text-zinc-400 tabular-nums flex-shrink-0">
                  ({topCountry.count})
                </span>
              </>
            ) : (
              <span className="text-zinc-500 font-normal">—</span>
            )}
          </p>
        </div>
        <div className="bg-zinc-950/60 border border-zinc-800/70 rounded-lg px-3 py-2">
          <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
            Sem país / região livre
          </p>
          <p
            className={`text-lg font-semibold tabular-nums font-mono mt-0.5 ${
              unmappedCount > 0 ? 'text-amber-400' : 'text-zinc-500'
            }`}
            title={
              unmappedDeals.length > 0
                ? unmappedDeals.map((u) => `${u.label}: ${u.count}`).join('\n')
                : 'Todos os cards possuem país válido'
            }
          >
            {unmappedCount}
          </p>
        </div>
      </div>

      {isExpanded && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Map Canvas */}
          <div className="lg:col-span-8 space-y-2.5">
            <div
              ref={mapContainerRef}
              onMouseLeave={() => {
                setHovered(null);
                handlePointerUp();
              }}
              className="relative rounded-xl border border-zinc-800/80 overflow-hidden bg-zinc-950/90"
            >
              {/* Zoom controls */}
              <div className="absolute top-3 right-3 z-10 flex items-center gap-1 bg-zinc-900/90 backdrop-blur-sm border border-zinc-700/70 rounded-lg p-1">
                <button
                  type="button"
                  onClick={() => handleZoom(0.5)}
                  disabled={zoom >= 4}
                  title="Aumentar zoom"
                  aria-label="Aumentar zoom"
                  className="p-1.5 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded disabled:opacity-40 disabled:pointer-events-none transition-colors"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleZoom(-0.5)}
                  disabled={zoom <= 1}
                  title="Diminuir zoom"
                  aria-label="Diminuir zoom"
                  className="p-1.5 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded disabled:opacity-40 disabled:pointer-events-none transition-colors"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                {zoom > 1 && (
                  <button
                    type="button"
                    onClick={handleResetView}
                    title="Resetar visualização"
                    aria-label="Resetar visualização"
                    className="p-1.5 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <svg
                viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
                className={`w-full h-auto block select-none ${
                  zoom > 1 ? (isPanning ? 'cursor-grabbing' : 'cursor-grab') : ''
                }`}
                role="img"
                aria-label="Mapa mundi heatmap de cards do CRM Drakkar por país"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
              >
                {/* Subtle ocean radial glow */}
                <defs>
                  <radialGradient id="drakkar-ocean-glow" cx="50%" cy="45%" r="65%">
                    <stop offset="0%" stopColor="#14141b" />
                    <stop offset="100%" stopColor="#09090d" />
                  </radialGradient>
                </defs>
                <rect x="0" y="0" width={MAP_WIDTH} height={MAP_HEIGHT} fill="url(#drakkar-ocean-glow)" />

                <g transform={svgTransform}>
                  {PREPARED_FEATURES.map((item) => {
                    const stat = item.id ? (statsByNumericId.get(item.id) ?? null) : null;
                    const count = stat?.count ?? 0;
                    const isSelected = Boolean(
                      selectedCountryCode && item.country?.code === selectedCountryCode
                    );
                    const isHovered = hovered?.key === item.key;

                    const fill =
                      count > 0
                        ? interpolateHeatmapColor(count, maxCount)
                        : isHovered
                          ? '#2b2b35'
                          : EMPTY_LAND_FILL;

                    const fillOpacity =
                      selectedCountryCode && !isSelected && count > 0 ? 0.35 : 1;

                    const stroke = isSelected
                      ? '#fafafa'
                      : isHovered
                        ? '#e4e4e7'
                        : count > 0
                          ? '#09090b'
                          : EMPTY_LAND_STROKE;

                    const strokeWidth = isSelected
                      ? 1.6 / zoom
                      : isHovered
                        ? 1.1 / zoom
                        : 0.55 / zoom;

                    return (
                      <path
                        key={item.key}
                        d={item.d}
                        fill={fill}
                        fillOpacity={fillOpacity}
                        stroke={stroke}
                        strokeWidth={strokeWidth}
                        className={`transition-opacity duration-150 ${
                          stat ? 'cursor-pointer' : 'cursor-default'
                        }`}
                        onMouseEnter={(event) => {
                          if (!mapContainerRef.current) return;
                          const rect = mapContainerRef.current.getBoundingClientRect();
                          setHovered({
                            key: item.key,
                            label: item.label,
                            country: item.country,
                            stat,
                            x: event.clientX - rect.left,
                            y: event.clientY - rect.top,
                            containerW: rect.width,
                            containerH: rect.height,
                          });
                        }}
                        onClick={() => handleCountryClick(item.country, stat)}
                      />
                    );
                  })}
                </g>
              </svg>

              {/* Floating Tooltip */}
              {hovered && (
                <div
                  style={tooltipStyle}
                  className="pointer-events-none absolute z-20 w-[220px] rounded-lg bg-zinc-900/95 backdrop-blur-md border border-zinc-700 shadow-2xl p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {hovered.country ? (
                        <span className="text-sm leading-none flex-shrink-0" aria-hidden="true">
                          {getCountryFlag(hovered.country.code)}
                        </span>
                      ) : (
                        <Globe className="w-3.5 h-3.5 text-zinc-500 flex-shrink-0" />
                      )}
                      <span className="font-semibold text-zinc-100 truncate">
                        {hovered.label}
                      </span>
                    </div>
                    <span
                      className={`font-mono tabular-nums px-1.5 py-0.5 rounded text-[11px] font-semibold flex-shrink-0 ${
                        hovered.stat
                          ? 'bg-zinc-800 text-zinc-50'
                          : 'bg-zinc-800/60 text-zinc-500'
                      }`}
                    >
                      {hovered.stat?.count ?? 0}
                    </span>
                  </div>

                  {hovered.stat ? (
                    <div className="mt-2 pt-2 border-t border-zinc-800 space-y-1.5">
                      <p className="text-[11px] text-zinc-400 tabular-nums">
                        {hovered.stat.count}{' '}
                        {hovered.stat.count === 1 ? 'card' : 'cards'} (
                        {mappedCount > 0
                          ? Math.round((hovered.stat.count / mappedCount) * 100)
                          : 0}
                        % dos mapeados)
                      </p>
                      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px]">
                        {STAGE_META.map((stage) => {
                          const stageCount = hovered.stat!.stages[stage.key] || 0;
                          if (stageCount === 0) return null;
                          return (
                            <div key={stage.key} className="flex items-center justify-between gap-1">
                              <span className="flex items-center gap-1 text-zinc-400 truncate">
                                <span
                                  className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                                  style={{ backgroundColor: stage.color }}
                                />
                                {stage.label}
                              </span>
                              <span className="font-mono tabular-nums text-zinc-200">
                                {stageCount}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                      <p className="text-[10px] text-indigo-300 pt-0.5">
                        {selectedCountryCode === hovered.country?.code
                          ? 'Clique para limpar o filtro'
                          : 'Clique para filtrar este país'}
                      </p>
                    </div>
                  ) : (
                    <p className="text-[11px] text-zinc-500 mt-1">Sem cards cadastrados</p>
                  )}
                </div>
              )}
            </div>

            {/* Heatmap Legend */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-[11px] text-zinc-400">
              <div className="flex items-center gap-2">
                <span
                  className="inline-block w-3.5 h-3.5 rounded-sm border border-zinc-700"
                  style={{ backgroundColor: EMPTY_LAND_FILL }}
                />
                <span>0 cards</span>
              </div>

              <div className="flex items-center gap-2">
                <span className="tabular-nums font-mono text-zinc-500">
                  {maxCount > 0 ? '1' : '0'}
                </span>
                <div
                  className="w-36 sm:w-48 h-2.5 rounded-full border border-zinc-800"
                  style={{
                    background: maxCount > 0 ? heatmapGradient : EMPTY_LAND_FILL,
                  }}
                />
                <span className="tabular-nums font-mono text-zinc-300">
                  {maxCount > 0 ? `${maxCount} ${maxCount === 1 ? 'card' : 'cards'}` : '—'}
                </span>
              </div>
            </div>
          </div>

          {/* Ranking by Country */}
          <div className="lg:col-span-4 bg-zinc-950/60 border border-zinc-800/70 rounded-xl p-3.5 flex flex-col max-h-[380px]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs uppercase tracking-wider text-zinc-400 font-semibold">
                Ranking por país
              </h3>
              <span className="text-[11px] text-zinc-500 tabular-nums">
                {rankedStats.length} {rankedStats.length === 1 ? 'país' : 'países'}
              </span>
            </div>

            {rankedStats.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-3">
                <Globe className="w-8 h-8 text-zinc-700 mb-2" strokeWidth={1.5} />
                <p className="text-xs text-zinc-400">Nenhum card com país definido</p>
                <p className="text-[11px] text-zinc-600 mt-1">
                  Edite um card ou crie um novo selecionando um país na lista.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5 overflow-y-auto scrollbar-thin pr-1">
                {rankedStats.map((stat) => {
                  const isSelected = selectedCountryCode === stat.country.code;
                  const color = interpolateHeatmapColor(stat.count, maxCount);
                  const pct = maxCount > 0 ? (stat.count / maxCount) * 100 : 0;

                  return (
                    <button
                      key={stat.country.code}
                      type="button"
                      onClick={() =>
                        onSelectCountry(isSelected ? null : stat.country.code)
                      }
                      className={`w-full text-left rounded-lg px-2.5 py-2 border transition-colors ${
                        isSelected
                          ? 'bg-indigo-500/15 border-indigo-500/40'
                          : 'bg-zinc-900/60 border-zinc-800/50 hover:border-zinc-700 hover:bg-zinc-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-sm flex-shrink-0"
                            style={{ backgroundColor: color }}
                            aria-hidden="true"
                          />
                          <span className="text-sm leading-none flex-shrink-0" aria-hidden="true">
                            {getCountryFlag(stat.country.code)}
                          </span>
                          <span className="text-zinc-100 font-medium truncate">
                            {stat.country.name}
                          </span>
                          {!stat.inMap && (
                            <span
                              className="text-[9px] text-zinc-500 border border-zinc-700/60 rounded px-1 flex-shrink-0"
                              title="Território pequeno demais para a escala do mapa"
                            >
                              lista
                            </span>
                          )}
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-zinc-200 flex-shrink-0">
                          {stat.count}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 rounded-full bg-zinc-800/80 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${Math.max(8, pct)}%`, backgroundColor: color }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {unmappedDeals.length > 0 && (
              <div className="mt-3 pt-2.5 border-t border-zinc-800/70">
                <p className="text-[10px] uppercase tracking-wider text-amber-400/90 font-semibold mb-1">
                  Não mapeados ({unmappedCount})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {unmappedDeals.slice(0, 6).map((item) => (
                    <span
                      key={item.label}
                      className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20 tabular-nums"
                    >
                      {item.label}: {item.count}
                    </span>
                  ))}
                  {unmappedDeals.length > 6 && (
                    <span className="text-[10px] text-zinc-500">
                      +{unmappedDeals.length - 6}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
