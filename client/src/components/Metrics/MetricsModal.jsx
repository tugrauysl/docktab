import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  X,
  Activity,
  Cpu,
  HardDrive,
  ArrowDownUp,
  AlertTriangle,
  Clock,
  Layers,
  Maximize2,
  Minimize2,
  Eye,
  EyeOff,
  ZoomIn,
  Pause,
  Play,
  RotateCcw,
  Terminal
} from 'lucide-react';
import axios from 'axios';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  Brush
} from 'recharts';
import { useDock } from '../../context/DockContext';
import { formatTimeOnly } from '../../utils/time';

export default function MetricsModal({ containerId, initialExpanded = false, onOpenLogs, onClose }) {
  const { containers = [], hostStats, selectedNodeId, timezones, appearance, t } = useDock();

  // Keep latest hostStats & container in refs so background poll never re-triggers or resets chart state
  const hostStatsRef = useRef(hostStats);
  useEffect(() => {
    hostStatsRef.current = hostStats;
  }, [hostStats]);

  const liveContainer = containers.find(c => (c.id || c.Id) === containerId) || null;
  const liveContainerRef = useRef(liveContainer);
  useEffect(() => {
    liveContainerRef.current = liveContainer;
  }, [liveContainer]);

  // Live incoming history vs Frozen snapshot when user is inspecting/scrubbing time!
  const [liveHistory, setLiveHistory] = useState([]);
  const [frozenHistory, setFrozenHistory] = useState(null);
  const [isPaused, setIsPaused] = useState(false);
  const [brushRange, setBrushRange] = useState(null); // { startIndex, endIndex } when user adjusts Brush

  const [activeMetricTab, setActiveMetricTab] = useState('cpu'); // 'cpu', 'memory', 'network'
  const [loading, setLoading] = useState(true);
  const [pointLimit, setPointLimit] = useState(60); // 60, 150, 300
  const [isExpanded, setIsExpanded] = useState(Boolean(initialExpanded));
  const [compactCards, setCompactCards] = useState(false);

  const isDraggingBrushRef = useRef(false);

  // Toggleable Server Overall Resource Layer (persisted in localStorage)
  const [showServerLayer, setShowServerLayer] = useState(() => {
    const saved = localStorage.getItem('docktab_show_server_layer');
    return saved === null ? true : saved === 'true';
  });

  const toggleServerLayer = () => {
    setShowServerLayer((prev) => {
      const next = !prev;
      localStorage.setItem('docktab_show_server_layer', String(next));
      return next;
    });
  };

  // Active dataset rendered on chart: if paused/scrubbing time, lock onto frozenHistory so Brush NEVER resets!
  const history = isPaused && frozenHistory ? frozenHistory : liveHistory;

  const pauseStream = useCallback((customSnapshot = null) => {
    setIsPaused(true);
    setFrozenHistory((prev) => prev || customSnapshot || liveHistory);
  }, [liveHistory]);

  const resumeLiveStream = useCallback(() => {
    isDraggingBrushRef.current = false;
    setIsPaused(false);
    setFrozenHistory(null);
    setBrushRange(null);
  }, []);

  // Release pointer tracking globally if user started dragging Brush
  useEffect(() => {
    const handlePointerUp = () => {
      isDraggingBrushRef.current = false;
    };
    window.addEventListener('mouseup', handlePointerUp);
    window.addEventListener('touchend', handlePointerUp);
    return () => {
      window.removeEventListener('mouseup', handlePointerUp);
      window.removeEventListener('touchend', handlePointerUp);
    };
  }, []);

  // Keyboard Escape support
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (isExpanded) {
          setIsExpanded(false);
          setCompactCards(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isExpanded, onClose]);

  const containerName =
    liveContainer?.name ||
    (liveContainer?.Names && liveContainer?.Names[0] ? liveContainer.Names[0].replace('/', '') : '') ||
    containerId ||
    'container';

  // Fetch SQLite historical metrics + Live Poll every 2.5s
  useEffect(() => {
    if (!containerId) return;

    let isMounted = true;

    const fetchHistory = async () => {
      // Never mutate chart while user is dragging the time brush
      if (isDraggingBrushRef.current) return;

      try {
        const activeNode = encodeURIComponent(selectedNodeId || 'local');
        const res = await axios.get(`/api/containers/${containerId}/metrics?limit=${pointLimit}&nodeId=${activeNode}`);
        if (!isMounted) return;

        const currentHost = hostStatsRef.current;
        const currentCont = liveContainerRef.current;
        const rawData = res.data || [];

        const formatted = rawData.map((pt) => {
          const cCpu = Number(pt.cpu_percent) || 0;
          const cMem = Number(pt.memory_mb) || 0;
          const cRx = Number(pt.net_rx_kb) || 0;
          const cTx = Number(pt.net_tx_kb) || 0;
          const hCpu = Number(pt.host_cpu_percent) || Math.max(cCpu, Number(currentHost?.cpu_percent) || 0);
          const hMem = Number(pt.host_memory_mb) || Math.max(cMem, Number(currentHost?.memory_mb) || 0);
          const hRx = Number(pt.host_net_rx_kb) || cRx;
          const hTx = Number(pt.host_net_tx_kb) || cTx;

          return {
            time: formatTimeOnly(pt.timestamp, timezones?.displayTimezone),
            cpu: +cCpu.toFixed(1),
            hostCpu: +Math.max(cCpu, hCpu).toFixed(1),
            cpuLimit: Number(pt.cpu_limit_percent) || 100,
            memory: +cMem.toFixed(1),
            hostMemory: +Math.max(cMem, hMem).toFixed(1),
            memoryLimit: Number(pt.memory_limit_mb) || Number(currentHost?.memory_total_mb) || 0,
            hostMemoryTotal: Number(pt.host_memory_total_mb) || Number(currentHost?.memory_total_mb) || 0,
            rx: +cRx.toFixed(1),
            tx: +cTx.toFixed(1),
            hostNet: +(hRx + hTx).toFixed(1),
            timestamp: pt.timestamp
          };
        });

        if (formatted.length > 0) {
          setLiveHistory(formatted);
        } else if (currentCont?.stats) {
          const cCpu = Number(currentCont.stats.cpu_percent) || 0;
          const cMem = Number(currentCont.stats.memory_mb) || 0;
          const cRx = Number(currentCont.stats.net_rx_kb) || 0;
          const cTx = Number(currentCont.stats.net_tx_kb) || 0;
          setLiveHistory([
            {
              time: formatTimeOnly(Date.now(), timezones?.displayTimezone),
              cpu: cCpu,
              hostCpu: Math.max(cCpu, Number(currentHost?.cpu_percent) || 0),
              cpuLimit: Number(currentCont.stats.cpu_limit_percent) || 100,
              memory: cMem,
              hostMemory: Math.max(cMem, Number(currentHost?.memory_mb) || 0),
              memoryLimit: Number(currentCont.stats.memory_limit_mb) || Number(currentHost?.memory_total_mb) || 0,
              hostMemoryTotal: Number(currentHost?.memory_total_mb) || 0,
              rx: cRx,
              tx: cTx,
              hostNet: Number((currentHost?.net_rx_kb || 0) + (currentHost?.net_tx_kb || 0)),
              timestamp: Date.now()
            }
          ]);
        }
      } catch (err) {
        console.warn('Error fetching metrics history:', err.message);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchHistory();

    const pollInterval = setInterval(fetchHistory, 2500);
    return () => {
      isMounted = false;
      clearInterval(pollInterval);
    };
  }, [containerId, pointLimit, timezones?.displayTimezone]);

  // When user changes pointLimit (3dk / 7.5dk / 15dk), reset zoom lock so new history window loads cleanly
  const handlePointLimitChange = (newLimit) => {
    setPointLimit(newLimit);
    resumeLiveStream();
  };

  // Controlled Brush handler: locks stream automatically when user scrubs/narrows time bar!
  const handleBrushChange = useCallback(
    (range) => {
      if (!range || typeof range.startIndex !== 'number' || typeof range.endIndex !== 'number') return;
      const snapshot = isPaused && frozenHistory ? frozenHistory : liveHistory;
      if (!snapshot.length) return;

      setBrushRange({
        startIndex: Math.max(0, Math.min(range.startIndex, snapshot.length - 1)),
        endIndex: Math.max(0, Math.min(range.endIndex, snapshot.length - 1))
      });

      // Lock live shifting automatically so user can inspect the selected time slice freely without resets
      if (!isPaused) {
        setIsPaused(true);
        setFrozenHistory(snapshot);
      }
    },
    [isPaused, frozenHistory, liveHistory]
  );

  const safeStartIndex = useMemo(() => {
    if (!history.length) return 0;
    if (!brushRange) return 0;
    return Math.max(0, Math.min(brushRange.startIndex, history.length - 1));
  }, [brushRange, history.length]);

  const safeEndIndex = useMemo(() => {
    if (!history.length) return 0;
    if (!brushRange) return history.length - 1;
    return Math.max(safeStartIndex, Math.min(brushRange.endIndex, history.length - 1));
  }, [brushRange, history.length, safeStartIndex]);

  const selectedWindowLabel = useMemo(() => {
    if (!history.length) return '';
    const startPt = history[safeStartIndex];
    const endPt = history[safeEndIndex];
    if (!startPt || !endPt) return '';
    return `${startPt.time} — ${endPt.time}`;
  }, [history, safeStartIndex, safeEndIndex]);

  // Live current values & capacity metadata
  const currentCpu = Number(liveContainer?.stats?.cpu_percent || 0);
  const cpuLimitPercent = Number(liveContainer?.stats?.cpu_limit_percent || 100);
  const cpuCoresLimit = liveContainer?.stats?.cpu_cores_limit || hostStats?.cpus || 1;
  const totalHostCpus = liveContainer?.stats?.host_cpus || hostStats?.cpus || 1;
  const hostCurrentCpu = Number(hostStats?.cpu_percent || 0);

  const currentMemMb = Number(liveContainer?.stats?.memory_mb || 0);
  const currentMemPercent = Number(liveContainer?.stats?.memory_percent || 0);
  const hostTotalMemMb = Number(hostStats?.memory_total_mb || liveContainer?.stats?.memory_limit_mb || 0);
  const hostUsedMemMb = Number(hostStats?.memory_mb || 0);
  const containerMemLimitMb = Number(liveContainer?.stats?.memory_limit_mb || hostTotalMemMb || 0);
  const hasCustomMemLimit =
    Boolean(liveContainer?.stats?.has_custom_memory_limit) ||
    (hostTotalMemMb > 0 && containerMemLimitMb > 0 && containerMemLimitMb < hostTotalMemMb * 0.97);
  const remainingContainerMemMb = Math.max(0, containerMemLimitMb - currentMemMb);

  const currentRx = Number(liveContainer?.stats?.net_rx_kb || 0);
  const currentTx = Number(liveContainer?.stats?.net_tx_kb || 0);
  const hostTotalNetKb = Number((hostStats?.net_rx_kb || 0) + (hostStats?.net_tx_kb || 0));

  const hasAnomaly = Boolean(liveContainer?.anomaly?.isAnomaly);

  const formatMbOrGb = (mb) => {
    const val = Number(mb) || 0;
    if (val >= 1024) return `${(val / 1024).toFixed(2)} GB`;
    return `${val.toFixed(0)} MB`;
  };

  // Smart Y-Axis Domain: Prevents small values like 0.1 from shooting to the top of the chart!
  const yAxisDomain = useMemo(() => {
    const visibleSlice = history.slice(safeStartIndex, safeEndIndex + 1);
    const dataToMeasure = visibleSlice.length > 0 ? visibleSlice : history;

    if (activeMetricTab === 'cpu') {
      if (showServerLayer) {
        return [0, 100];
      }
      const maxVal = dataToMeasure.reduce((m, d) => Math.max(m, d.cpu || 0), 0);
      const ceiling = Math.min(100, Math.max(50, Math.ceil(maxVal / 10) * 10 + 10));
      return [0, ceiling];
    }

    if (activeMetricTab === 'memory') {
      const maxVal = dataToMeasure.reduce(
        (m, d) => Math.max(m, d.memory || 0, showServerLayer ? d.hostMemory || 0 : 0),
        0
      );
      if (showServerLayer && hostTotalMemMb > 0) {
        return [0, Math.ceil(Math.max(hostTotalMemMb, maxVal * 1.05))];
      }
      if (hasCustomMemLimit && containerMemLimitMb > 0) {
        return [0, Math.ceil(Math.max(containerMemLimitMb, maxVal * 1.1))];
      }
      const ceiling = Math.max(256, Math.ceil((maxVal * 1.35) / 64) * 64);
      return [0, ceiling];
    }

    const maxNet = dataToMeasure.reduce(
      (m, d) => Math.max(m, d.rx || 0, d.tx || 0, showServerLayer ? d.hostNet || 0 : 0),
      0
    );
    const netCeiling = Math.max(100, Math.ceil((maxNet * 1.25) / 25) * 25);
    return [0, netCeiling];
  }, [
    activeMetricTab,
    history,
    safeStartIndex,
    safeEndIndex,
    showServerLayer,
    hostTotalMemMb,
    hasCustomMemLimit,
    containerMemLimitMb
  ]);

  if (!containerId) return null;

  const isLight = appearance?.theme === 'light';
  const gridStroke = isLight ? '#E2E8F0' : '#1E293B';
  const axisStroke = '#64748B';
  const tooltipStyle = {
    backgroundColor: isLight ? '#FFFFFF' : '#0B0F19',
    borderColor: isLight ? '#CBD5E1' : '#334155',
    color: isLight ? '#0F172A' : '#F8FAFC',
    borderRadius: '14px',
    fontSize: '12px',
    boxShadow: '0 10px 25px rgba(0,0,0,0.25)'
  };

  const chartHeightClass = isExpanded
    ? compactCards
      ? 'h-[calc(94vh-195px)] min-h-[380px]'
      : 'h-[calc(94vh-330px)] min-h-[330px]'
    : 'h-80';

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`bg-[#0a0a0c] border border-white/[0.08] rounded-lg overflow-y-auto shadow-2xl flex flex-col transition-all duration-200 ${
          isExpanded
            ? 'w-[98vw] max-w-[98vw] h-[95vh] max-h-[95vh]'
            : 'w-full max-w-5xl max-h-[92vh]'
        }`}
      >
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-white/[0.07] flex items-center justify-between gap-3 sticky top-0 bg-[#0a0a0c]/95 backdrop-blur-md z-10">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Activity className="text-emerald-400 shrink-0" size={18} />
              <h3 className="font-bold text-base sm:text-lg text-zinc-100 truncate">{containerName}</h3>
              <span className="text-xs px-2 py-0.5 rounded bg-[#121316] border border-white/[0.07] text-zinc-300 font-mono">
                {String(containerId).substring(0, 12)}
              </span>

              {isPaused ? (
                <button
                  type="button"
                  onClick={resumeLiveStream}
                  className="flex items-center gap-1.5 text-[11px] text-amber-400 bg-amber-500/15 border border-amber-500/40 px-2.5 py-0.5 rounded-full font-semibold hover:bg-amber-500/25 transition-colors"
                  title={t('Canlı veri akışına geri dönmek için tıklayın', 'Click to resume live data stream')}
                >
                  <Pause size={11} />
                  <span>{t('Zaman Sabitlendi', 'Time Locked')} ({selectedWindowLabel}) • {t('Canlıya Dön', 'Resume Live')}</span>
                </button>
              ) : (
                <span className="flex items-center gap-1 text-[11px] text-emerald-400 bg-emerald-950/60 border border-emerald-800/50 px-2 py-0.5 rounded-full font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>{t('Canlı Akış', 'Live Stream')}</span>
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-400 mt-0.5 hidden sm:block">
              {t(
                'Alt zaman çubuğunu sürüklediğinizde grafik otomatik sabitlenir, sıfırlanmadan dilediğiniz aralığı inceleyebilirsiniz.',
                'Dragging the bottom time bar automatically locks the chart so you can inspect any time slice without resets.'
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenLogs && (
              <button
                type="button"
                onClick={() => onOpenLogs(liveContainer || { id: containerId })}
                title={t('Canlı Logları Aç', 'Open Live Logs')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/[0.08] bg-[#121316] hover:bg-white/[0.06] text-zinc-300 hover:text-zinc-100 text-xs font-medium transition-colors"
              >
                <Terminal size={14} />
                <span className="hidden sm:inline">{t('Canlı Loglar', 'Live Logs')}</span>
              </button>
            )}

            {isExpanded && (
              <button
                type="button"
                onClick={() => setCompactCards((v) => !v)}
                className={`hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                  compactCards
                    ? 'bg-blue-600 border-blue-500 text-white'
                    : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white'
                }`}
                title={t('Üst kartları küçülterek grafiğe maksimum alan aç', 'Minimize top cards to maximize chart view area')}
              >
                <ZoomIn size={14} />
                <span>{compactCards ? t('Kartları Göster', 'Show Cards') : t('Sadece Grafik', 'Chart Only')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setIsExpanded((prev) => !prev);
                if (isExpanded) setCompactCards(false);
              }}
              title={isExpanded ? t('Grafiği Küçült', 'Restore Chart') : t('Grafiği Tam Ekran Büyüt', 'Expand Chart Fullscreen')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all ${
                isExpanded
                  ? 'bg-blue-600 border-blue-500 text-white shadow-md shadow-blue-600/30'
                  : 'bg-slate-800/80 hover:bg-slate-700 border-slate-700 text-slate-200'
              }`}
            >
              {isExpanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              <span className="hidden sm:inline">{isExpanded ? t('Küçült', 'Restore') : t('Grafiği Büyüt', 'Expand Chart')}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              title="Kapat (ESC)"
              className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Anomaly Alert Notice */}
        {hasAnomaly && !compactCards && (
          <div className="mx-5 mt-4 p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-start gap-3 text-red-300 text-sm">
            <AlertTriangle size={18} className="text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-red-400 text-xs">Ağ Anomali Uyarısı Aktif!</p>
              <p className="text-xs text-red-400/90 mt-0.5">{liveContainer?.anomaly?.reason}</p>
            </div>
          </div>
        )}

        {/* Metric Tabs: Full Cards or Compact Strip */}
        {compactCards ? (
          <div className="px-5 pt-3 flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setActiveMetricTab('cpu')}
              className={`px-3.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                activeMetricTab === 'cpu'
                  ? 'bg-blue-600 text-white border-blue-500'
                  : 'bg-slate-900 border-slate-800 text-slate-300'
              }`}
            >
              <Cpu size={14} />
              <span>CPU: %{currentCpu.toFixed(1)}</span>
              <span className="opacity-75 font-mono text-[11px]">(Sunucu: %{hostCurrentCpu.toFixed(1)})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveMetricTab('memory')}
              className={`px-3.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                activeMetricTab === 'memory'
                  ? 'bg-emerald-600 text-white border-emerald-500'
                  : 'bg-slate-900 border-slate-800 text-slate-300'
              }`}
            >
              <HardDrive size={14} />
              <span>RAM: {currentMemMb.toFixed(0)} MB</span>
              <span className="opacity-75 font-mono text-[11px]">(Limit: {formatMbOrGb(containerMemLimitMb)})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveMetricTab('network')}
              className={`px-3.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                activeMetricTab === 'network'
                  ? 'bg-amber-600 text-white border-amber-500'
                  : 'bg-slate-900 border-slate-800 text-slate-300'
              }`}
            >
              <ArrowDownUp size={14} />
              <span>Ağ: {(currentRx + currentTx).toFixed(1)} KB/s</span>
            </button>
          </div>
        ) : (
          <div className="p-5 pb-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* CPU Card */}
            <div
              onClick={() => setActiveMetricTab('cpu')}
              className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                activeMetricTab === 'cpu'
                  ? 'bg-blue-600/15 border-blue-500 shadow-md shadow-blue-500/15 ring-1 ring-blue-500'
                  : 'bg-slate-900/50 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                <span>{t('CPU Kullanımı', 'CPU Usage')}</span>
                <Cpu size={16} className="text-blue-400" />
              </div>
              <div className="text-2xl font-bold text-white flex items-baseline justify-between gap-2">
                <span>%{currentCpu.toFixed(1)}</span>
                <span className="text-[11px] font-mono text-purple-400">
                  {t('Sunucu:', 'Host:')} %{hostCurrentCpu.toFixed(1)}
                </span>
              </div>
              <div className="mt-1.5 pt-1.5 border-t border-slate-800/60 flex items-center justify-between text-[11px]">
                <span className="text-slate-400">{t('Kullanılabilir Kapasite:', 'Available Capacity:')}</span>
                <span className="text-blue-400 font-semibold font-mono">
                  {t('Maks', 'Max')} %{cpuLimitPercent} ({cpuCoresLimit}/{totalHostCpus} vCPU)
                </span>
              </div>
            </div>

            {/* RAM Card */}
            <div
              onClick={() => setActiveMetricTab('memory')}
              className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                activeMetricTab === 'memory'
                  ? 'bg-emerald-600/15 border-emerald-500 shadow-md shadow-emerald-500/15 ring-1 ring-emerald-500'
                  : 'bg-slate-900/50 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                <span>{t('RAM (Bellek)', 'RAM (Memory)')}</span>
                <HardDrive size={16} className="text-emerald-400" />
              </div>
              <div className="text-2xl font-bold text-white flex items-baseline justify-between gap-2">
                <div>
                  <span>{currentMemMb.toFixed(0)}</span>
                  <span className="text-xs text-slate-400 font-normal ml-1">MB (%{currentMemPercent.toFixed(1)})</span>
                </div>
                <span className="text-[11px] font-mono text-purple-400">
                  {t('Sunucu:', 'Host:')} {formatMbOrGb(hostUsedMemMb)}
                </span>
              </div>
              <div className="mt-1.5 pt-1.5 border-t border-slate-800/60 flex items-center justify-between text-[11px]">
                <span className="text-slate-400">
                  {hasCustomMemLimit ? t('Konteyner Limiti:', 'Container Limit:') : t('Kullanılabilir (Sunucu):', 'Available (Host):')}
                </span>
                <span className="text-emerald-400 font-semibold font-mono">
                  {formatMbOrGb(containerMemLimitMb)} ({formatMbOrGb(remainingContainerMemMb)} {t('boş', 'free')})
                </span>
              </div>
            </div>

            {/* Network Card */}
            <div
              onClick={() => setActiveMetricTab('network')}
              className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                activeMetricTab === 'network'
                  ? 'bg-amber-600/15 border-amber-500 shadow-md shadow-amber-500/15 ring-1 ring-amber-500'
                  : 'bg-slate-900/50 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                <span>{t('Anlık Ağ Hızı', 'Live Network Speed')}</span>
                <ArrowDownUp size={16} className="text-amber-400" />
              </div>
              <div className="text-2xl font-bold text-white flex items-baseline justify-between gap-2">
                <div>
                  <span>{(currentRx + currentTx).toFixed(1)}</span>
                  <span className="text-xs text-slate-400 font-normal ml-1">KB/s</span>
                </div>
                <span className="text-[11px] font-mono text-purple-400">
                  {t('Sunucu:', 'Host:')} {hostTotalNetKb.toFixed(1)} KB/s
                </span>
              </div>
              <div className="mt-1.5 pt-1.5 border-t border-slate-800/60 flex items-center justify-between text-[11px]">
                <span className="text-amber-400 font-mono">
                  ↓ {currentRx.toFixed(1)} • ↑ {currentTx.toFixed(1)} KB/s
                </span>
                <span className="text-slate-400">{t('Limitsiz Hat', 'Unmetered')}</span>
              </div>
            </div>
          </div>
        )}

        {/* Chart Canvas */}
        <div className="px-5 pb-5 pt-2 flex-1 flex flex-col">
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 flex-1 flex flex-col">
            {/* Chart Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between mb-4 gap-3">
              <div>
                <h4 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Clock size={15} className="text-blue-400" />
                  <span>
                    {activeMetricTab === 'cpu' && t('Canlı CPU Tüketimi vs Sunucu Kapasitesi (%)', 'Live CPU Usage vs Host Capacity (%)')}
                    {activeMetricTab === 'memory' && t('Canlı RAM Tüketimi vs Kullanılabilir Kapasite (MB)', 'Live RAM Usage vs Available Capacity (MB)')}
                    {activeMetricTab === 'network' && t('Canlı Ağ Trafiği vs Sunucu Toplamı (KB/s)', 'Live Network Traffic vs Host Total (KB/s)')}
                  </span>
                </h4>
                {/* Legend Pills */}
                <div className="flex items-center gap-3 mt-1.5 flex-wrap text-[11px]">
                  <span className="inline-flex items-center gap-1.5 text-slate-300">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        activeMetricTab === 'cpu'
                          ? 'bg-blue-500'
                          : activeMetricTab === 'memory'
                            ? 'bg-emerald-500'
                            : 'bg-amber-500'
                      }`}
                    />
                    <span>{t('Konteyner Tüketimi', 'Container Usage')}</span>
                  </span>

                  {showServerLayer && (
                    <span className="inline-flex items-center gap-1.5 text-purple-400">
                      <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
                      <span>{t('Sunucu Genel Kaynak Tüketimi', 'Host Overall Resource Usage')}</span>
                    </span>
                  )}

                  {selectedWindowLabel && (
                    <span className="inline-flex items-center gap-1 text-slate-400 font-mono">
                      <span>{t('Aralık:', 'Range:')} {selectedWindowLabel}</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Right Controls: Pause/Resume, Server Layer Toggle & History Range */}
              <div className="flex items-center gap-2 flex-wrap">
                {/* Pause / Resume Live Stream Button */}
                {isPaused ? (
                  <button
                    type="button"
                    onClick={resumeLiveStream}
                    data-keep-white="true"
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition-all"
                    title={t('Zaman sabitlemesini kaldır ve canlı veri akışına dön', 'Unlock time and resume live stream')}
                  >
                    <Play size={13} />
                    <span>{t('Canlı Akışa Dön', 'Resume Live Stream')}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => pauseStream()}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 text-xs font-semibold transition-all"
                    title={t('Grafiği dondurarak zaman dilimini sabit incele', 'Freeze chart to inspect a fixed time slice')}
                  >
                    <Pause size={13} />
                    <span>{t('Grafiği Duraklat', 'Pause Chart')}</span>
                  </button>
                )}

                {brushRange && (
                  <button
                    type="button"
                    onClick={() => setBrushRange(null)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 text-xs font-semibold"
                    title={t('Seçili zaman yakınlaştırmasını tam aralığa aç', 'Reset zoom to full range')}
                  >
                    <RotateCcw size={12} />
                    <span>{t('Tam Aralık', 'Full Range')}</span>
                  </button>
                )}

                {/* Toggle Overall Server Resource Layer Button */}
                <button
                  type="button"
                  onClick={toggleServerLayer}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all ${
                    showServerLayer
                      ? 'bg-purple-600/15 border-purple-500/60 text-purple-400 shadow-sm'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                  title={t('Sunucunun toplam kaynak tüketimi katmanını açıp kapatın', 'Toggle host overall resource usage layer')}
                >
                  {showServerLayer ? <Eye size={14} /> : <EyeOff size={14} />}
                  <Layers size={13} />
                  <span>{t('Sunucu Katmanı:', 'Host Layer:')} {showServerLayer ? t('Açık', 'On') : t('Kapalı', 'Off')}</span>
                </button>

                {/* Time Window / Point Limit Selector */}
                <div className="flex items-center bg-slate-900 p-0.5 rounded-xl border border-slate-800 text-[11px]">
                  {[
                    { pts: 60, labelEn: '3 min', labelTr: '3 dk' },
                    { pts: 150, labelEn: '7.5 min', labelTr: '7.5 dk' },
                    { pts: 300, labelEn: '15 min', labelTr: '15 dk' }
                  ].map((opt) => (
                    <button
                      key={opt.pts}
                      type="button"
                      onClick={() => handlePointLimitChange(opt.pts)}
                      className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                        pointLimit === opt.pts
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {t(opt.labelTr, opt.labelEn)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div
              className={`${chartHeightClass} w-full`}
              onMouseDown={() => {
                isDraggingBrushRef.current = true;
              }}
              onTouchStart={() => {
                isDraggingBrushRef.current = true;
              }}
            >
              {loading && history.length === 0 ? (
                <div className="h-full flex items-center justify-center text-slate-500 text-sm">
                  Metrikler yükleniyor...
                </div>
              ) : history.length === 0 ? (
                <div className="h-full flex items-center justify-center text-slate-500 text-sm">
                  Kayıtlı veri noktası bekleniyor...
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={history} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                    <defs>
                      <linearGradient id="cpuGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.55} />
                        <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="memGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10B981" stopOpacity={0.55} />
                        <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="rxGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.55} />
                        <stop offset="95%" stopColor="#F59E0B" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="hostLayerGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>

                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="time" stroke={axisStroke} fontSize={11} tickLine={false} minTickGap={24} />
                    <YAxis
                      stroke={axisStroke}
                      fontSize={11}
                      tickLine={false}
                      allowDecimals={false}
                      domain={yAxisDomain}
                      width={52}
                      tickFormatter={(val) => {
                        if (activeMetricTab === 'cpu') return `%${val}`;
                        if (activeMetricTab === 'memory' && val >= 1024) return `${(val / 1024).toFixed(1)}G`;
                        return val;
                      }}
                    />

                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(value, name) => {
                        if (activeMetricTab === 'cpu') return [`%${Number(value).toFixed(1)}`, name];
                        if (activeMetricTab === 'memory') return [`${Number(value).toFixed(1)} MB`, name];
                        return [`${Number(value).toFixed(1)} KB/s`, name];
                      }}
                      labelFormatter={(label) => {
                        if (activeMetricTab === 'cpu') {
                          return `Saat: ${label} • Konteyner Maks Kapasite: %${cpuLimitPercent}`;
                        }
                        if (activeMetricTab === 'memory') {
                          return `Saat: ${label} • Konteyner Limiti: ${formatMbOrGb(containerMemLimitMb)}`;
                        }
                        return `Saat: ${label}`;
                      }}
                    />

                    {/* CPU TAB LAYERS */}
                    {activeMetricTab === 'cpu' && (
                      <>
                        {showServerLayer && (
                          <Area
                            isAnimationActive={false}
                            type="monotone"
                            dataKey="hostCpu"
                            name="Sunucu Genel CPU"
                            stroke="#8B5CF6"
                            strokeWidth={2}
                            strokeDasharray="5 4"
                            fillOpacity={1}
                            fill="url(#hostLayerGradient)"
                          />
                        )}
                        <Area
                          isAnimationActive={false}
                          type="monotone"
                          dataKey="cpu"
                          name="Konteyner CPU"
                          stroke="#3B82F6"
                          strokeWidth={2.5}
                          fillOpacity={1}
                          fill="url(#cpuGradient)"
                        />
                        {cpuLimitPercent < 100 && (
                          <ReferenceLine
                            y={cpuLimitPercent}
                            stroke="#06B6D4"
                            strokeDasharray="6 4"
                            label={{
                              value: `Konteyner CPU Limiti (%${cpuLimitPercent})`,
                              position: 'insideTopRight',
                              fill: '#22D3EE',
                              fontSize: 11
                            }}
                          />
                        )}
                      </>
                    )}

                    {/* MEMORY TAB LAYERS */}
                    {activeMetricTab === 'memory' && (
                      <>
                        {showServerLayer && (
                          <Area
                            isAnimationActive={false}
                            type="monotone"
                            dataKey="hostMemory"
                            name="Sunucu Genel RAM"
                            stroke="#8B5CF6"
                            strokeWidth={2}
                            strokeDasharray="5 4"
                            fillOpacity={1}
                            fill="url(#hostLayerGradient)"
                          />
                        )}
                        <Area
                          isAnimationActive={false}
                          type="monotone"
                          dataKey="memory"
                          name="Konteyner RAM"
                          stroke="#10B981"
                          strokeWidth={2.5}
                          fillOpacity={1}
                          fill="url(#memGradient)"
                        />
                        {containerMemLimitMb > 0 && (
                          <ReferenceLine
                            y={containerMemLimitMb}
                            stroke="#06B6D4"
                            strokeDasharray="6 4"
                            label={{
                              value: hasCustomMemLimit
                                ? `Konteyner Limiti: ${formatMbOrGb(containerMemLimitMb)}`
                                : `Kullanılabilir Toplam: ${formatMbOrGb(containerMemLimitMb)}`,
                              position: 'insideTopRight',
                              fill: '#22D3EE',
                              fontSize: 11
                            }}
                          />
                        )}
                      </>
                    )}

                    {/* NETWORK TAB LAYERS */}
                    {activeMetricTab === 'network' && (
                      <>
                        {showServerLayer && (
                          <Area
                            isAnimationActive={false}
                            type="monotone"
                            dataKey="hostNet"
                            name="Sunucu Genel Ağ (Rx+Tx)"
                            stroke="#8B5CF6"
                            strokeWidth={2}
                            strokeDasharray="5 4"
                            fillOpacity={1}
                            fill="url(#hostLayerGradient)"
                          />
                        )}
                        <Area
                          isAnimationActive={false}
                          type="monotone"
                          dataKey="rx"
                          name="Konteyner Gelen (Rx)"
                          stroke="#F59E0B"
                          strokeWidth={2.5}
                          fillOpacity={1}
                          fill="url(#rxGradient)"
                        />
                        <Area
                          isAnimationActive={false}
                          type="monotone"
                          dataKey="tx"
                          name="Konteyner Giden (Tx)"
                          stroke="#EC4899"
                          strokeWidth={2}
                          fillOpacity={0.25}
                          fill="#EC4899"
                        />
                      </>
                    )}

                    {/* Controlled Interactive Time Range Brush (Never resets while scrubbing!) */}
                    {history.length > 5 && (
                      <Brush
                        dataKey="time"
                        height={26}
                        stroke="#3B82F6"
                        fill={isLight ? '#F8FAFC' : '#0B0F19'}
                        travellerWidth={10}
                        startIndex={safeStartIndex}
                        endIndex={safeEndIndex}
                        onChange={handleBrushChange}
                      />
                    )}
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
