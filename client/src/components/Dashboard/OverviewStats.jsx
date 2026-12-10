import React from 'react';
import { useDock } from '../../context/DockContext';
import AnimatedNumber from '../AnimatedNumber';

export default function OverviewStats({ showTitle = true }) {
  const { containers = [], hostStats, selectedNode, t } = useDock();

  const safeContainers = Array.isArray(containers) ? containers : [];
  const totalContainers = safeContainers.length;
  const runningContainers = safeContainers.filter(
    (c) => (c.state || c.State || '').toLowerCase() === 'running'
  ).length;
  const pausedContainers = safeContainers.filter(
    (c) => (c.state || c.State || '').toLowerCase() === 'paused'
  ).length;
  const downContainers = Math.max(0, totalContainers - runningContainers - pausedContainers);

  let totalCpu = 0;
  let totalMemoryMb = 0;
  let totalRxKb = 0;
  let totalTxKb = 0;

  safeContainers.forEach((c) => {
    if (c.stats) {
      totalCpu += Number(c.stats.cpu_percent) || 0;
      totalMemoryMb += Number(c.stats.memory_mb) || 0;
      totalRxKb += Number(c.stats.net_rx_kb) || 0;
      totalTxKb += Number(c.stats.net_tx_kb) || 0;
    }
  });

  const avgCpu = runningContainers > 0 ? totalCpu / runningContainers : 0;
  const hostCpu = Number(hostStats?.cpu_percent || 0);

  const isRamGb = totalMemoryMb >= 1024;
  const ramNumeric = isRamGb ? totalMemoryMb / 1024 : totalMemoryMb;
  const ramUnit = isRamGb ? ' GB' : ' MB';

  const hostTotalRamFormatted = hostStats?.memory_total_mb
    ? `${(hostStats.memory_total_mb / 1024).toFixed(1)} GB`
    : null;

  return (
    <div>
      {showTitle && (
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-lg font-bold text-[#F0F6FC] tracking-tight">
            {t('Hızlı İstatistikler', 'Quick Stats')}
          </h2>
          {selectedNode && (
            <span className="text-xs font-mono text-[#8B949E] flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  selectedNode.status === 'online' ? 'uk-dot-up uk-pulse-dot' : 'bg-[#DC3545]'
                }`}
              />
              <span>
                {selectedNode.id === 'local'
                  ? t('Local (Ana Sunucu)', 'Local (Master)')
                  : selectedNode.name}
              </span>
            </span>
          )}
        </div>
      )}

      <div className="bg-[#161B22] border border-white/[0.08] rounded px-4 py-4 grid grid-cols-2 sm:grid-cols-5 gap-4 text-center">
        {/* 1. Up (Running) */}
        <div>
          <span className="text-xs sm:text-sm font-semibold text-[#F0F6FC] block">
            {t('Aktif (Up)', 'Up')}
          </span>
          <div className="text-xl sm:text-2xl font-bold uk-text-up mt-1">
            <AnimatedNumber value={runningContainers} decimals={0} />
          </div>
          <span className="text-[11px] font-mono text-[#8B949E] block mt-0.5">
            / {totalContainers} {t('Toplam', 'Total')}
          </span>
        </div>

        {/* 2. Down (Stopped / Exited) */}
        <div>
          <span className="text-xs sm:text-sm font-semibold text-[#F0F6FC] block">
            {t('Kapalı (Down)', 'Down')}
          </span>
          <div
            className={`text-xl sm:text-2xl font-bold mt-1 ${
              downContainers > 0 ? 'text-[#DC3545]' : 'text-[#8B949E]'
            }`}
          >
            <AnimatedNumber value={downContainers} decimals={0} />
          </div>
          <span className="text-[11px] font-mono text-[#8B949E] block mt-0.5">
            {pausedContainers > 0 ? `${pausedContainers} Paused` : t('Durdurulan', 'Stopped')}
          </span>
        </div>

        {/* 3. CPU */}
        <div>
          <span className="text-xs sm:text-sm font-semibold text-[#F0F6FC] block">CPU</span>
          <div className="text-xl sm:text-2xl font-bold text-[#F0F6FC] mt-1">
            <AnimatedNumber value={avgCpu} decimals={1} prefix="%" />
          </div>
          <span className="text-[11px] font-mono text-[#8B949E] block mt-0.5">
            {hostStats ? `Host: %${hostCpu.toFixed(1)}` : `Sum: %${totalCpu.toFixed(1)}`}
          </span>
        </div>

        {/* 4. RAM */}
        <div>
          <span className="text-xs sm:text-sm font-semibold text-[#F0F6FC] block">RAM</span>
          <div className="text-xl sm:text-2xl font-bold text-[#F0F6FC] mt-1">
            <AnimatedNumber value={ramNumeric} decimals={isRamGb ? 2 : 0} suffix={ramUnit} />
          </div>
          <span className="text-[11px] font-mono text-[#8B949E] block mt-0.5">
            {hostTotalRamFormatted ? `/ ${hostTotalRamFormatted}` : `${runningContainers} active`}
          </span>
        </div>

        {/* 5. Network */}
        <div className="col-span-2 sm:col-span-1">
          <span className="text-xs sm:text-sm font-semibold text-[#F0F6FC] block">
            {t('Ağ (Network)', 'Network')}
          </span>
          <div className="text-sm sm:text-base font-bold font-mono text-[#F0F6FC] tabular-nums mt-2 flex items-center justify-center gap-2">
            <span>
              <span className="uk-text-up">↓</span>{' '}
              <AnimatedNumber
                value={totalRxKb >= 1024 ? totalRxKb / 1024 : totalRxKb}
                decimals={totalRxKb >= 1024 ? 1 : 0}
                suffix={totalRxKb >= 1024 ? 'M' : 'K'}
              />
            </span>
            <span>
              <span className="text-[#8B949E]">↑</span>{' '}
              <AnimatedNumber
                value={totalTxKb >= 1024 ? totalTxKb / 1024 : totalTxKb}
                decimals={totalTxKb >= 1024 ? 1 : 0}
                suffix={totalTxKb >= 1024 ? 'M' : 'K'}
              />
            </span>
          </div>
          <span className="text-[11px] font-mono text-[#8B949E] block mt-0.5">KB/s RX • TX</span>
        </div>
      </div>
    </div>
  );
}
