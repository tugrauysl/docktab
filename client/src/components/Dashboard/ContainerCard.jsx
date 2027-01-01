import React, { useState, useMemo } from 'react';
import {
  Play,
  Square,
  RotateCw,
  Terminal,
  Layers,
  AlertTriangle
} from 'lucide-react';
import { useDock } from '../../context/DockContext';
import { formatTimeOnly } from '../../utils/time';
import AnimatedNumber from '../AnimatedNumber';

const HEARTBEAT_SLOTS = 24;

export default function ContainerCard({ container, onOpenLogs, onOpenMetrics, index = 0 }) {
  const { performAction, currentUser, hostStats, timezones, t } = useDock();
  const [loadingAction, setLoadingAction] = useState(false);
  const [hoveredBeat, setHoveredBeat] = useState(null);
  const canManageContainers = currentUser?.role === 'owner' || currentUser?.role === 'admin';

  if (!container) return null;

  const id = container.id || container.Id || '';
  const name =
    container.name ||
    (container.Names && container.Names[0] ? container.Names[0].replace('/', '') : '') ||
    id ||
    'container';
  const state = (container.state || container.State || 'unknown').toLowerCase();
  const status = container.status || container.Status || state;
  const image = container.image || container.Image || '';
  const composeProject =
    container.composeProject ||
    (container.Labels && container.Labels['com.docker.compose.project']) ||
    'Default / Standalone';
  const ports = container.ports || container.Ports || [];

  const uniquePorts = Array.from(
    new Set(
      [...(ports || [])]
        .filter((p) => p && (p.PublicPort || p.PrivatePort))
        .sort((a, b) => (b.PublicPort ? 1 : 0) - (a.PublicPort ? 1 : 0))
        .map((p) => `${p.PublicPort ? `${p.PublicPort}:` : ''}${p.PrivatePort}`)
    )
  );

  const isRunning = state === 'running';
  const isPaused = state === 'paused';
  const hasAnomaly = Boolean(container.anomaly?.isAnomaly);

  const cpu = Number(container.stats?.cpu_percent) || 0;
  const memMb = Number(container.stats?.memory_mb) || 0;
  const memPercent = Number(container.stats?.memory_percent) || 0;
  const rxKb = Number(container.stats?.net_rx_kb) || 0;
  const txKb = Number(container.stats?.net_tx_kb) || 0;

  const hostCpuPct = Math.min(100, Math.max(cpu, Number(hostStats?.cpu_percent) || 0));
  const hostMemPct = hostStats?.memory_total_mb
    ? Math.min(
        100,
        Math.max(memPercent, ((Number(hostStats.memory_mb) || 0) / Number(hostStats.memory_total_mb)) * 100)
      )
    : memPercent;

  const heartbeats = useMemo(() => {
    const raw = Array.isArray(container.heartbeats) ? container.heartbeats : [];
    if (raw.length >= HEARTBEAT_SLOTS) {
      return raw.slice(raw.length - HEARTBEAT_SLOTS);
    }
    const fallbackStatus = isRunning ? (hasAnomaly ? 'critical' : 'up') : isPaused ? 'paused' : 'down';
    const padCount = HEARTBEAT_SLOTS - raw.length;
    const padded = Array.from({ length: padCount }, (_, idx) => ({
      t: Date.now() - (padCount - idx) * 3000,
      s: fallbackStatus,
      cpu: isRunning ? cpu : 0,
      mem: isRunning ? memMb : 0,
      memPct: isRunning ? memPercent : 0
    }));
    return [...padded, ...raw];
  }, [container.heartbeats, isRunning, isPaused, hasAnomaly, cpu, memMb, memPercent]);

  const upCount = heartbeats.filter((b) => b.s === 'up' || b.s === 'warning').length;
  const uptimePct = isRunning ? Math.max(1, Math.round((upCount / HEARTBEAT_SLOTS) * 100)) : 0;

  const handleAction = async (e, action) => {
    e.stopPropagation();
    setLoadingAction(true);
    await performAction(id, action);
    setLoadingAction(false);
  };

  const getBeatColorClass = (beatStatus) => {
    switch (beatStatus) {
      case 'up':
        return 'uk-beat-up';
      case 'warning':
      case 'paused':
        return 'bg-[#F59E0B]';
      case 'critical':
      default:
        return 'bg-[#DC3545]';
    }
  };

  return (
    <div
      style={{ '--stagger-idx': index }}
      onClick={() => onOpenMetrics(container)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenMetrics(container);
        }
      }}
      className={`uk-stagger-item group relative cursor-pointer bg-[#161B22] border rounded p-3.5 transition-colors ${
        hasAnomaly
          ? 'border-[#DC3545]'
          : isRunning
            ? 'border-white/[0.08] hover:border-[#5CDD8B]/50'
            : 'border-white/[0.08] opacity-80 hover:opacity-100'
      }`}
    >
      {/* Top Row: Uptime Percentage Pill + Container Name | Right: Ports & Hover Quick Actions */}
      <div className="flex items-start justify-between gap-2 mb-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {/* Uptime Kuma Solid Percentage Pill */}
            <span
              className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold tabular-nums shrink-0 ${
                isRunning
                  ? 'uk-badge-up'
                  : isPaused
                    ? 'bg-[#F59E0B] text-[#0E1117]'
                    : 'bg-[#DC3545] text-white'
              }`}
            >
              {uptimePct}%
            </span>

            <h4 className="font-semibold text-[#F0F6FC] text-sm truncate leading-tight" title={name}>
              {name}
            </h4>

            {composeProject && composeProject !== 'Default / Standalone' && (
              <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-mono text-[#8B949E] bg-[#0B0E14] border border-white/[0.08] px-1.5 py-0.5 rounded truncate max-w-[105px]">
                <Layers size={9} className="shrink-0" />
                <span className="truncate">{composeProject}</span>
              </span>
            )}

            {hasAnomaly && (
              <span className="inline-flex items-center gap-1 bg-[#DC3545] text-white text-[9px] font-mono font-bold px-1.5 py-0.5 rounded">
                <AlertTriangle size={10} />
                <span>ANOMALY</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 mt-1 text-[11px]">
            <span className="font-mono text-[#8B949E] truncate max-w-[180px]" title={image}>
              {image}
            </span>
            <span className="text-white/[0.15]">•</span>
            <span className="font-mono text-[#8B949E] truncate" title={status}>
              {status}
            </span>
          </div>
        </div>

        {/* Top-Right: Hover Actions + Port Badge */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div
            onClick={(e) => e.stopPropagation()}
            className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-0.5 bg-[#0B0E14] border border-white/[0.08] rounded p-0.5"
          >
            {canManageContainers && (
              <>
                {isRunning ? (
                  <>
                    <button
                      type="button"
                      disabled={loadingAction}
                      onClick={(e) => handleAction(e, 'restart')}
                      title={t('Yeniden Başlat', 'Restart')}
                      className="p-1 rounded hover:bg-white/[0.08] text-[#8B949E] hover:text-[#F0F6FC]"
                    >
                      <RotateCw size={12} className={loadingAction ? 'animate-spin' : ''} />
                    </button>
                    <button
                      type="button"
                      disabled={loadingAction}
                      onClick={(e) => handleAction(e, 'stop')}
                      title={t('Durdur', 'Stop')}
                      className="p-1 rounded hover:bg-[#DC3545]/20 text-[#8B949E] hover:text-[#DC3545]"
                    >
                      <Square size={12} />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={loadingAction}
                    onClick={(e) => handleAction(e, isPaused ? 'unpause' : 'start')}
                    title={t('Başlat', 'Start')}
                    className="p-1 rounded hover:bg-[#5CDD8B]/20 text-[#8B949E] hover:text-[#5CDD8B]"
                  >
                    <Play size={12} />
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenLogs(container);
              }}
              title={t('Canlı Loglar', 'Live Logs')}
              className="p-1 rounded hover:bg-white/[0.08] text-[#8B949E] hover:text-[#F0F6FC]"
            >
              <Terminal size={12} />
            </button>
          </div>

          {uniquePorts.length > 0 && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="group/ports relative flex items-center gap-1"
            >
              <span className="px-1.5 py-0.5 rounded bg-[#0B0E14] border border-white/[0.08] text-[#F0F6FC] text-[10px] font-mono tabular-nums">
                {uniquePorts[0]}
              </span>
              {uniquePorts.length > 1 && (
                <span className="px-1.5 py-0.5 rounded bg-[#0B0E14] border border-white/[0.08] text-[#8B949E] text-[10px] font-mono font-semibold tabular-nums">
                  +{uniquePorts.length - 1}
                </span>
              )}

              {uniquePorts.length > 1 && (
                <div className="invisible opacity-0 group-hover/ports:visible group-hover/ports:opacity-100 transition-all duration-150 absolute right-0 top-full mt-1.5 z-30 min-w-[140px] bg-[#0B0E14] border border-white/[0.12] rounded p-2">
                  <div className="text-[10px] text-[#8B949E] font-medium mb-1">
                    {t('Tüm Portlar', 'All Ports')} ({uniquePorts.length})
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {uniquePorts.map((portStr) => (
                      <span
                        key={portStr}
                        className="px-1.5 py-0.5 rounded bg-[#161B22] border border-white/[0.08] text-[10px] font-mono text-[#F0F6FC] tabular-nums"
                      >
                        {portStr}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Metrics Row with Number Ticker + Ultra-Thin 3px Progress Lines */}
      <div className="pt-1 pb-2.5">
        <div className="flex items-center justify-between text-xs mb-1.5">
          <div className="flex items-center gap-1.5">
            <span className="text-[#8B949E] text-[11px]">CPU:</span>
            <AnimatedNumber
              value={cpu}
              decimals={1}
              prefix="%"
              className="font-semibold text-[#F0F6FC]"
            />
          </div>

          <div className="hidden sm:flex items-center gap-2 text-[10px] font-mono text-[#8B949E] tabular-nums">
            <span>↓ {rxKb.toFixed(0)} KB/s</span>
            <span>↑ {txKb.toFixed(0)} KB/s</span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[#8B949E] text-[11px]">RAM:</span>
            <AnimatedNumber
              value={memMb}
              decimals={0}
              suffix=" MB"
              className="font-semibold text-[#F0F6FC]"
            />
            <span className="text-[#8B949E] font-mono text-[11px] tabular-nums">
              (%{memPercent.toFixed(0)})
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="relative h-[3px] w-full bg-white/[0.06] rounded-full overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-white/[0.15] transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, hostCpuPct))}%` }}
            />
            <div
              className={`relative h-full transition-all duration-500 ${
                cpu > 85 ? 'bg-[#DC3545]' : 'uk-dot-up'
              }`}
              style={{ width: `${isRunning ? Math.min(100, Math.max(2, cpu)) : 0}%` }}
            />
          </div>

          <div className="relative h-[3px] w-full bg-white/[0.06] rounded-full overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-white/[0.15] transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, hostMemPct))}%` }}
            />
            <div
              className={`relative h-full transition-all duration-500 ${
                memPercent > 85 ? 'bg-[#DC3545]' : 'uk-dot-up'
              }`}
              style={{ width: `${isRunning ? Math.min(100, Math.max(2, memPercent)) : 0}%` }}
            />
          </div>
        </div>
      </div>

      {/* Bottom Uptime Kuma Heartbeat Bar */}
      <div className="pt-2 border-t border-white/[0.06]">
        <div
          className="flex items-center justify-between gap-[3px] h-3"
          onMouseLeave={() => setHoveredBeat(null)}
        >
          {heartbeats.map((beat, idx) => (
            <div
              key={`${id}-hb-${idx}`}
              onMouseEnter={() => setHoveredBeat(beat)}
              className={`flex-1 h-full rounded-[1px] transition-transform duration-150 hover:scale-y-125 ${getBeatColorClass(
                beat.s
              )}`}
            />
          ))}
        </div>

        {hoveredBeat && (
          <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-[#8B949E] tabular-nums">
            <span>{formatTimeOnly(hoveredBeat.t, timezones?.displayTimezone)}</span>
            <span>
              CPU %{Number(hoveredBeat.cpu || 0).toFixed(1)} • RAM {Number(hoveredBeat.mem || 0).toFixed(0)} MB
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
