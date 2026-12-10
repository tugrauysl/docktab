import React from 'react';
import {
  Activity,
  AlertTriangle,
  ShieldCheck,
  Maximize2,
  Server,
  Cpu,
  HardDrive
} from 'lucide-react';
import { useDock } from '../../context/DockContext';
import AnimatedNumber from '../AnimatedNumber';

export default function MetricsView({ onOpenMetrics }) {
  const { containers = [], hostStats, t } = useDock();

  const safeContainers = Array.isArray(containers) ? containers : [];
  const anomalyContainers = safeContainers.filter((c) => Boolean(c.anomaly?.isAnomaly));

  const hostCpu = Number(hostStats?.cpu_percent || 0);
  const hostMemMb = Number(hostStats?.memory_mb || 0);
  const hostMemTotalMb = Number(hostStats?.memory_total_mb || 0);
  const hostMemPercent = Number(hostStats?.memory_percent || 0);

  const formatMem = (mb) =>
    mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(0)} MB`;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-[#F0F6FC] flex items-center gap-2">
          <Activity className="text-[#5CDD8B]" size={20} />
          <span>
            {t(
              'Sistem Metrikleri & Ağ Anomali Takipçisi',
              'System Metrics & Network Anomaly Tracker'
            )}
          </span>
        </h2>
        <p className="text-xs sm:text-sm text-[#8B949E] mt-1">
          {t(
            'Konteynerların kaynak tüketimini sunucu genel kapasitesiyle karşılaştırın ve tam ekran grafik arayüzüyle inceleyin.',
            'Compare container resource usage against overall host capacity and inspect in fullscreen chart view.'
          )}
        </p>
      </div>

      {/* Host Overall Resource Bar */}
      {hostStats && (
        <div className="bg-[#161B22] border border-white/[0.08] rounded p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded bg-[#0B0E14] text-[#5CDD8B] border border-white/[0.08]">
              <Server size={18} />
            </div>
            <div>
              <span className="text-[11px] text-[#8B949E] block">
                {t('Sunucu Genel Durumu', 'Host Overall Status')}
              </span>
              <span className="font-bold font-mono text-[#F0F6FC] text-sm">
                {hostStats.hostname || 'Docker Host'} ({hostStats.cpus || 1} vCPU)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded bg-[#0B0E14] text-[#5CDD8B] border border-white/[0.08]">
              <Cpu size={18} />
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#8B949E]">{t('Sunucu Genel CPU', 'Host Overall CPU')}</span>
                <AnimatedNumber
                  value={hostCpu}
                  decimals={1}
                  prefix="%"
                  className="font-bold text-[#F0F6FC]"
                />
              </div>
              <div className="h-[3px] mt-1.5 w-full bg-white/[0.06] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#5CDD8B] transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(2, hostCpu))}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded bg-[#0B0E14] text-[#5CDD8B] border border-white/[0.08]">
              <HardDrive size={18} />
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#8B949E]">{t('Sunucu Genel RAM', 'Host Overall RAM')}</span>
                <span className="font-bold font-mono tabular-nums text-[#F0F6FC]">
                  {formatMem(hostMemMb)} / {formatMem(hostMemTotalMb)} (%{hostMemPercent.toFixed(1)})
                </span>
              </div>
              <div className="h-[3px] mt-1.5 w-full bg-white/[0.06] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#5CDD8B] transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(2, hostMemPercent))}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Network Anomaly Banner */}
      <div
        className={`p-4 rounded border ${
          anomalyContainers.length > 0
            ? 'bg-[#DC3545]/10 border-[#DC3545]/50'
            : 'bg-[#161B22] border-white/[0.08]'
        }`}
      >
        <div className="flex items-start gap-3">
          {anomalyContainers.length > 0 ? (
            <AlertTriangle className="text-[#DC3545] shrink-0 mt-0.5" size={20} />
          ) : (
            <ShieldCheck className="uk-text-up shrink-0 mt-0.5" size={20} />
          )}
          <div className="flex-1">
            <h3 className="font-bold text-sm text-[#F0F6FC]">
              {anomalyContainers.length > 0
                ? `${anomalyContainers.length} ${t(
                    'Konteynerda Ağ Anomalisi Tespit Edildi!',
                    'Containers with Network Anomaly Detected!'
                  )}`
                : t('Tüm Konteyner Ağ Trafiği Normal', 'All Container Network Traffic Normal')}
            </h3>
            <p className="text-xs text-[#8B949E] mt-0.5">
              {anomalyContainers.length > 0
                ? t(
                    'Aşağıdaki konteynerların download veya upload trafiği olağan hareketli ortalamanın üzerinde sıçrama yaptı.',
                    'Download or upload traffic of the containers below spiked above their baseline.'
                  )
                : t(
                    'DockTab ağ adaptörlerini sürekli dinliyor. Ani bant genişliği sıçramaları durumunda anında uyarılacaksınız.',
                    'DockTab continuously monitors network adapters. You will be alerted immediately on sudden bandwidth spikes.'
                  )}
            </p>

            {anomalyContainers.length > 0 && (
              <div className="mt-3 space-y-2">
                {anomalyContainers.map((c) => {
                  const id = c.id || c.Id;
                  const name =
                    c.name || (c.Names && c.Names[0] ? c.Names[0].replace('/', '') : '') || id;
                  return (
                    <div
                      key={id}
                      className="p-3 rounded bg-[#161B22] border border-[#DC3545]/50 flex items-center justify-between gap-4"
                    >
                      <div>
                        <span className="font-bold text-[#F0F6FC] text-sm">{name}</span>
                        <p className="text-xs font-mono text-[#DC3545] mt-0.5">{c.anomaly?.reason}</p>
                      </div>
                      <button
                        onClick={() => onOpenMetrics(c, true)}
                        className="px-3 py-1.5 rounded bg-[#DC3545] text-white text-xs font-semibold"
                      >
                        {t('Tam Ekran İncele', 'Inspect Fullscreen')}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* All Containers Metrics Grid */}
      <div>
        <h3 className="text-sm font-bold text-[#F0F6FC] mb-2.5">
          {t('Tüm Konteyner Metrik Paneli', 'All Containers Metrics Panel')}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {safeContainers.map((c, idx) => {
            const id = c.id || c.Id;
            const name =
              c.name || (c.Names && c.Names[0] ? c.Names[0].replace('/', '') : '') || id;
            const state = (c.state || c.State || 'unknown').toLowerCase();
            const isRunning = state === 'running';
            const project =
              c.composeProject ||
              (c.Labels && c.Labels['com.docker.compose.project']) ||
              'Standalone';

            const cpu = Number(c.stats?.cpu_percent) || 0;
            const memMb = Number(c.stats?.memory_mb) || 0;
            const memLimitMb = Number(c.stats?.memory_limit_mb) || hostMemTotalMb || 0;
            const rx = Number(c.stats?.net_rx_kb) || 0;
            const tx = Number(c.stats?.net_tx_kb) || 0;
            const beats = Array.isArray(c.heartbeats)
              ? c.heartbeats.slice(-24)
              : Array.from({ length: 24 }, () => ({ s: isRunning ? 'up' : 'down' }));
            const upCount = beats.filter((b) => b.s === 'up' || b.s === 'warning').length;
            const uptimePct = isRunning ? Math.max(1, Math.round((upCount / beats.length) * 100)) : 0;

            return (
              <div
                key={id}
                style={{ '--stagger-idx': idx }}
                onClick={() => onOpenMetrics(c, false)}
                className="uk-stagger-item bg-[#161B22] border border-white/[0.08] hover:border-[#5CDD8B]/50 rounded p-4 cursor-pointer transition-colors"
              >
                <div className="flex items-center justify-between mb-2.5 gap-2">
                  <div className="min-w-0 flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold tabular-nums shrink-0 ${
                        isRunning
                          ? 'uk-badge-up'
                          : 'bg-[#DC3545] text-white'
                      }`}
                    >
                      {uptimePct}%
                    </span>
                    <div className="min-w-0">
                      <h4 className="font-bold text-[#F0F6FC] text-sm truncate">{name}</h4>
                      <span className="text-[11px] font-mono text-[#8B949E] block truncate">
                        {project}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold ${
                        isRunning
                          ? 'uk-badge-up'
                          : 'bg-[#DC3545] text-white'
                      }`}
                    >
                      {isRunning ? 'Up' : 'Down'}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenMetrics(c, true);
                      }}
                      title={t('Grafiği Tam Ekran Büyüt', 'Expand Chart Fullscreen')}
                      className="p-1.5 rounded bg-[#0B0E14] border border-white/[0.08] hover:bg-[#5CDD8B] hover:text-[#0E1117] text-[#8B949E] transition-colors"
                    >
                      <Maximize2 size={13} />
                    </button>
                  </div>
                </div>

                {/* Uptime Kuma 24-Bar Heartbeat Strip */}
                <div className="flex items-center justify-between gap-[3px] h-3 mb-2.5 px-2 py-0.5 rounded bg-[#0B0E14] border border-white/[0.08]">
                  {beats.map((b, i) => (
                    <span
                      key={i}
                      className={`flex-1 h-2 rounded-[1px] ${
                        b.s === 'up'
                          ? 'uk-beat-up'
                          : b.s === 'warning'
                            ? 'bg-[#F59E0B]'
                            : 'bg-[#DC3545]'
                      }`}
                    />
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2 text-center bg-[#0B0E14] p-2.5 rounded border border-white/[0.08] text-xs font-mono tabular-nums">
                  <div>
                    <span className="text-[#8B949E] font-sans block text-[10px]">CPU</span>
                    <AnimatedNumber
                      value={cpu}
                      decimals={1}
                      prefix="%"
                      className="font-bold text-[#F0F6FC]"
                    />
                  </div>
                  <div>
                    <span className="text-[#8B949E] font-sans block text-[10px]">RAM</span>
                    <AnimatedNumber
                      value={memMb}
                      decimals={0}
                      suffix=" MB"
                      className="font-bold text-[#F0F6FC]"
                    />
                  </div>
                  <div>
                    <span className="text-[#8B949E] font-sans block text-[10px]">
                      {t('AĞ I/O', 'NET I/O')}
                    </span>
                    <AnimatedNumber
                      value={rx + tx}
                      decimals={0}
                      suffix=" KB/s"
                      className="text-[#F0F6FC]"
                    />
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between text-[11px]">
                  <span className="text-[#8B949E] font-mono tabular-nums">
                    {t('Kapasite:', 'Capacity:')} {memLimitMb > 0 ? formatMem(memLimitMb) : '-'}
                  </span>
                  <span className="text-xs text-[#5CDD8B] font-semibold hover:underline">
                    {t('Detaylı Grafiği Aç →', 'Open Detailed Chart →')}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
