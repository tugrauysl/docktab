import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  Search,
  LayoutGrid,
  Columns,
  Activity,
  Terminal,
  Play,
  Square,
  RotateCw,
  ChevronDown,
  Plus,
  Check,
  Layers,
  Copy,
  X,
  RefreshCw,
  Maximize2,
  BarChart2
} from 'lucide-react';
import axios from 'axios';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import { useDock } from '../../context/DockContext';
import OverviewStats from './OverviewStats';
import ContainerCard from './ContainerCard';
import AnimatedNumber from '../AnimatedNumber';
import { formatDateTime, formatTimeOnly } from '../../utils/time';
import { copyToClipboard } from '../../utils/clipboard';

const LIST_HEARTBEAT_SLOTS = 20;
const DETAIL_HEARTBEAT_SLOTS = 36;

const ACCENT_HEX = {
  emerald: '#5CDD8B',
  blue: '#3B82F6',
  violet: '#8B5CF6',
  cyan: '#06B6D4',
  amber: '#F59E0B',
  rose: '#F43F5E'
};

export default function DashboardView({ onOpenLogs, onOpenMetrics }) {
  const {
    containers = [],
    hostStats,
    nodes = [],
    selectedNodeId,
    selectedNode,
    selectNode,
    openSettings,
    performAction,
    currentUser,
    timezones,
    appearance,
    showToast,
    t
  } = useDock();

  const activeAccentHex = ACCENT_HEX[appearance?.accent] || '#5CDD8B';

  const isOwner = currentUser?.role === 'owner';
  const canManageContainers = isOwner || currentUser?.role === 'admin';

  // View mode: 'split' (Uptime Kuma Split View) or 'grid' (Square Cards Grid)
  const [viewMode, setViewMode] = useState(
    () => localStorage.getItem('docktab_dashboard_layout') || 'split'
  );
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // all, running, exited, anomaly

  // Selected container in Left Panel ('overview' shows Quick Stats + Full Events Table; containerId shows Detail Inspector)
  const [activeContainerId, setActiveContainerId] = useState(null);

  // Dropdown states for Status & Nodes pills inside the Left Panel Header
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
  const [nodesDropdownOpen, setNodesDropdownOpen] = useState(false);
  const statusMenuRef = useRef(null);
  const nodesMenuRef = useRef(null);

  const [loadingActionId, setLoadingActionId] = useState(null);

  // Selected Container Live Metrics Chart & Terminal Logs state
  const [chartTab, setChartTab] = useState('cpu'); // 'cpu' | 'memory' | 'network'
  const [containerHistory, setContainerHistory] = useState([]);
  const [containerLogs, setContainerLogs] = useState('');
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [hoveredDetailBeat, setHoveredDetailBeat] = useState(null);

  // Summary Alert Logs state
  const [alertLogs, setAlertLogs] = useState([]);
  const [loadingAlerts, setLoadingAlerts] = useState(false);
  const [selectedAlertModal, setSelectedAlertModal] = useState(null);
  const [copiedAlertId, setCopiedAlertId] = useState(null);

  const safeContainers = Array.isArray(containers) ? containers : [];

  const toggleLayoutMode = () => {
    setViewMode((prev) => {
      const next = prev === 'split' ? 'grid' : 'split';
      localStorage.setItem('docktab_dashboard_layout', next);
      return next;
    });
  };

  // Close Status / Nodes dropdowns on outside click
  useEffect(() => {
    if (!statusDropdownOpen && !nodesDropdownOpen) return;
    const handleClickOutside = (e) => {
      if (statusMenuRef.current && !statusMenuRef.current.contains(e.target)) {
        setStatusDropdownOpen(false);
      }
      if (nodesMenuRef.current && !nodesMenuRef.current.contains(e.target)) {
        setNodesDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [statusDropdownOpen, nodesDropdownOpen]);

  // Fetch recent alert logs
  const fetchAlertLogs = useCallback(async (silent = false) => {
    if (!silent) setLoadingAlerts(true);
    try {
      const res = await axios.get('/api/alerts/logs?limit=40');
      setAlertLogs(Array.isArray(res.data) ? res.data : []);
    } catch {
      // ignore
    } finally {
      if (!silent) setLoadingAlerts(false);
    }
  }, []);

  useEffect(() => {
    fetchAlertLogs();
    const timer = setInterval(() => fetchAlertLogs(true), 4000);
    return () => clearInterval(timer);
  }, [fetchAlertLogs]);

  // Filtered containers
  const filteredContainers = useMemo(() => {
    return safeContainers.filter((c) => {
      const cName =
        c.name || (c.Names && c.Names[0] ? c.Names[0].replace('/', '') : '') || c.id || c.Id || '';
      const cImage = c.image || c.Image || '';
      const cState = (c.state || c.State || 'unknown').toLowerCase();

      const matchesSearch =
        cName.toLowerCase().includes((search || '').toLowerCase()) ||
        cImage.toLowerCase().includes((search || '').toLowerCase());

      let matchesStatus = true;
      if (statusFilter === 'running') matchesStatus = cState === 'running';
      else if (statusFilter === 'exited') matchesStatus = cState !== 'running';
      else if (statusFilter === 'anomaly') matchesStatus = Boolean(c.anomaly?.isAnomaly);

      return matchesSearch && matchesStatus;
    });
  }, [safeContainers, search, statusFilter]);

  // Active selected container object (if activeContainerId is set and exists)
  const selectedContainer = useMemo(() => {
    if (!activeContainerId) return null;
    return safeContainers.find((c) => (c.id || c.Id) === activeContainerId) || null;
  }, [safeContainers, activeContainerId]);

  // Fetch historical chart metrics + live terminal logs when a container is selected in the Right Panel
  useEffect(() => {
    if (!selectedContainer) {
      setContainerHistory([]);
      setContainerLogs('');
      return;
    }

    const cId = selectedContainer.id || selectedContainer.Id;
    const activeNode = encodeURIComponent(selectedNodeId || 'local');
    let isMounted = true;

    const loadInspectorData = async (silent = false) => {
      if (!silent) setLoadingLogs(true);
      try {
        const [metricsRes, logsRes] = await Promise.all([
          axios.get(`/api/containers/${cId}/metrics?limit=50&nodeId=${activeNode}`),
          axios.get(`/api/containers/${cId}/logs?tail=60&nodeId=${activeNode}`)
        ]);
        if (!isMounted) return;

        const rawMetrics = Array.isArray(metricsRes.data) ? metricsRes.data : [];
        const formatted = rawMetrics.map((pt) => ({
          time: formatTimeOnly(pt.timestamp, timezones?.displayTimezone),
          cpu: +Number(pt.cpu_percent || 0).toFixed(1),
          memory: +Number(pt.memory_mb || 0).toFixed(1),
          rx: +Number(pt.net_rx_kb || 0).toFixed(1),
          tx: +Number(pt.net_tx_kb || 0).toFixed(1)
        }));
        setContainerHistory(formatted);
        setContainerLogs(logsRes.data?.logs || '');
      } catch {
        // ignore transient errors
      } finally {
        if (isMounted && !silent) setLoadingLogs(false);
      }
    };

    loadInspectorData(false);
    const interval = setInterval(() => loadInspectorData(true), 3000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [selectedContainer?.id, selectedContainer?.Id, selectedNodeId, timezones?.displayTimezone]);

  const runningCount = safeContainers.filter(
    (c) => (c.state || c.State || '').toLowerCase() === 'running'
  ).length;
  const stoppedCount = safeContainers.length - runningCount;
  const anomalyCount = safeContainers.filter((c) => Boolean(c.anomaly?.isAnomaly)).length;

  const statusLabels = {
    all: `${t('Durum', 'Status')} (${safeContainers.length})`,
    running: `${t('Aktif', 'Up')} (${runningCount})`,
    exited: `${t('Kapalı', 'Down')} (${stoppedCount})`,
    anomaly: `${t('Anomali', 'Anomaly')} (${anomalyCount})`
  };

  // Click handler when user clicks a container name in the Events / Alert Log table
  const handleJumpToContainer = (log, e) => {
    if (e) e.stopPropagation();
    const rawId = String(log.container_id || '');
    const rawName = String(log.container_name || '');
    const cleanName = rawName.includes('/') ? rawName.split('/').pop() : rawName;

    const matched = safeContainers.find((c) => {
      const cId = String(c.id || c.Id || '');
      const cName = String(
        c.name || (c.Names && c.Names[0] ? c.Names[0].replace('/', '') : '')
      );
      return (
        (rawId && (cId === rawId || rawId.endsWith(':' + cId) || cId.startsWith(rawId))) ||
        (cleanName && cName.toLowerCase() === cleanName.toLowerCase())
      );
    });

    if (matched) {
      const targetId = matched.id || matched.Id;
      if (statusFilter !== 'all') setStatusFilter('all');
      if (search) setSearch('');
      setActiveContainerId(targetId);

      setTimeout(() => {
        const el = document.getElementById(`container-row-${targetId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 60);
    } else {
      showToast(
        t(
          `"${rawName || 'Sistem'}" bu sunucudaki aktif konteyner listesinde bulunamadı.`,
          `"${rawName || 'System'}" was not found in the active container list on this node.`
        ),
        'info'
      );
    }
  };

  const handleRowAction = async (e, id, action) => {
    if (e) e.stopPropagation();
    setLoadingActionId(id);
    await performAction(id, action);
    setLoadingActionId(null);
  };

  const handleCopyAlert = async (log, e) => {
    if (e) e.stopPropagation();
    const formattedTime = formatDateTime(log.timestamp, timezones?.displayTimezone);
    const text = `[${(log.level || 'warning').toUpperCase()}] ${log.title}\nKonteyner: ${log.container_name || '-'}\nZaman: ${formattedTime}\nDetay: ${log.message}`;
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedAlertId(log.id);
      showToast(t('Alarm metni panoya kopyalandı!', 'Alert copied to clipboard!'), 'success');
      setTimeout(() => setCopiedAlertId(null), 2000);
    }
  };

  const buildHeartbeats = (container, slotsCount) => {
    const state = (container.state || container.State || 'unknown').toLowerCase();
    const isRunning = state === 'running';
    const isPaused = state === 'paused';
    const hasAnomaly = Boolean(container.anomaly?.isAnomaly);
    const cpu = Number(container.stats?.cpu_percent) || 0;
    const memMb = Number(container.stats?.memory_mb) || 0;
    const memPercent = Number(container.stats?.memory_percent) || 0;

    const raw = Array.isArray(container.heartbeats) ? container.heartbeats : [];
    if (raw.length >= slotsCount) {
      return raw.slice(raw.length - slotsCount);
    }
    const fallbackStatus = isRunning ? (hasAnomaly ? 'critical' : 'up') : isPaused ? 'paused' : 'down';
    const padCount = slotsCount - raw.length;
    const padded = Array.from({ length: padCount }, (_, idx) => ({
      t: Date.now() - (padCount - idx) * 3000,
      s: fallbackStatus,
      cpu: isRunning ? cpu : 0,
      mem: isRunning ? memMb : 0,
      memPct: isRunning ? memPercent : 0
    }));
    return [...padded, ...raw];
  };

  // Left Panel Filter Bar: [Status ▾] [Nodes ▾] [Search...] [Grid Toggle]
  const renderControlsBar = () => (
    <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 bg-[#161B22] p-2.5 border-b border-white/[0.08]">
      {/* 1. Status Dropdown */}
      <div className="relative shrink-0" ref={statusMenuRef}>
        <button
          type="button"
          onClick={() => {
            setStatusDropdownOpen((v) => !v);
            setNodesDropdownOpen(false);
          }}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#0B0E14] hover:bg-white/[0.04] border border-white/[0.08] text-xs font-medium text-[#F0F6FC] transition-colors"
        >
          <span>{statusLabels[statusFilter] || t('Durum', 'Status')}</span>
          <ChevronDown size={12} className="text-[#8B949E]" />
        </button>

        {statusDropdownOpen && (
          <div className="absolute left-0 mt-1 w-44 rounded bg-[#161B22] border border-white/[0.12] p-1 z-30">
            {[
              { id: 'all', label: t('Tümü (All)', 'All'), count: safeContainers.length, dot: 'uk-dot-up' },
              { id: 'running', label: t('Aktif (Up)', 'Up'), count: runningCount, dot: 'uk-dot-up' },
              { id: 'exited', label: t('Kapalı (Down)', 'Down'), count: stoppedCount, dot: 'bg-[#DC3545]' },
              { id: 'anomaly', label: t('Anomali', 'Anomaly'), count: anomalyCount, dot: 'bg-[#F59E0B]' }
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setStatusFilter(item.id);
                  setStatusDropdownOpen(false);
                }}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs transition-colors ${
                  statusFilter === item.id
                    ? 'bg-[#5CDD8B] text-[#0E1117] font-semibold'
                    : 'text-[#F0F6FC] hover:bg-white/[0.05]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      statusFilter === item.id ? 'bg-[#0E1117]' : item.dot
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                <span className="font-mono text-[11px]">{item.count}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 2. Nodes Dropdown */}
      <div className="relative shrink-0" ref={nodesMenuRef}>
        <button
          type="button"
          onClick={() => {
            setNodesDropdownOpen((v) => !v);
            setStatusDropdownOpen(false);
          }}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#0B0E14] hover:bg-white/[0.04] border border-white/[0.08] text-xs font-medium text-[#F0F6FC] transition-colors"
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              selectedNode?.status === 'online' ? 'uk-dot-up uk-pulse-dot' : 'bg-[#DC3545]'
            }`}
          />
          <span className="truncate max-w-[85px]">
            {selectedNode?.id === 'local' ? 'Local' : selectedNode?.name || 'Nodes'}
          </span>
          <ChevronDown size={12} className="text-[#8B949E]" />
        </button>

        {nodesDropdownOpen && (
          <div className="absolute left-0 mt-1 w-60 rounded bg-[#161B22] border border-white/[0.12] p-1.5 z-30">
            <div className="px-2 py-1 mb-1 border-b border-white/[0.08] flex items-center justify-between text-[10px] font-mono uppercase text-[#8B949E]">
              <span>{t('Sunucular (Nodes)', 'Nodes')}</span>
              <span>{nodes.length} Node</span>
            </div>
            <div className="space-y-0.5 max-h-56 overflow-y-auto">
              {nodes.map((node) => {
                const isSelected = node.id === (selectedNodeId || 'local');
                const isOnline = node.status === 'online';
                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => {
                      selectNode(node.id);
                      setNodesDropdownOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded text-xs transition-colors ${
                      isSelected
                        ? 'bg-[#5CDD8B] text-[#0E1117] font-semibold'
                        : 'hover:bg-white/[0.05] text-[#F0F6FC]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isSelected
                            ? 'bg-current'
                            : isOnline
                              ? 'uk-dot-up'
                              : 'bg-[#DC3545]'
                        }`}
                      />
                      <span className="truncate">
                        {node.id === 'local'
                          ? t('Local (Ana Sunucu)', 'Local (Master)')
                          : node.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] font-mono">
                        {isOnline ? `${node.runningCount ?? 0}/${node.containersCount ?? 0}` : 'DOWN'}
                      </span>
                      {isSelected && <Check size={12} />}
                    </div>
                  </button>
                );
              })}
            </div>
            {isOwner && (
              <div className="mt-1 pt-1 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => {
                    setNodesDropdownOpen(false);
                    openSettings('nodes');
                  }}
                  className="w-full flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-[#0B0E14] hover:bg-white/[0.06] text-[#5CDD8B] text-xs font-semibold"
                >
                  <Plus size={13} />
                  <span>{t('Sunucu Ekle / Yönet', 'Add / Manage Nodes')}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. Search Input */}
      <div className="relative flex-1 min-w-[110px]">
        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8B949E]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('Ara...', 'Search...')}
          className="w-full bg-[#0B0E14] border border-white/[0.08] rounded pl-7 pr-2.5 py-1.5 text-xs text-[#F0F6FC] placeholder-[#8B949E] focus:outline-none focus:border-[#5CDD8B]"
        />
      </div>

      {/* 4. Toggle Button: Split Uptime Kuma View <-> Classic Grid View */}
      <button
        type="button"
        onClick={toggleLayoutMode}
        title={
          viewMode === 'split'
            ? t('Kare Kart Görünümüne Geç', 'Switch to Card Grid View')
            : t('Uptime Kuma Liste Görünümüne Dön', 'Switch to Uptime Kuma Split View')
        }
        className={`p-1.5 rounded border shrink-0 transition-colors ${
          viewMode === 'grid'
            ? 'bg-[#5CDD8B] border-[#5CDD8B] text-[#0E1117]'
            : 'bg-[#0B0E14] hover:bg-white/[0.06] border-white/[0.08] text-[#8B949E] hover:text-[#F0F6FC]'
        }`}
      >
        {viewMode === 'split' ? <LayoutGrid size={15} /> : <Columns size={15} />}
      </button>
    </div>
  );

  // Reusable Uptime Kuma Events / Alert Log Table (Name | Status | DateTime | Message)
  const renderEventsTable = (filterContainerId = null) => {
    const displayedLogs = filterContainerId
      ? alertLogs.filter((l) => {
          const cName = selectedContainer?.name || '';
          return (
            l.container_id === filterContainerId ||
            String(l.container_id || '').endsWith(':' + filterContainerId) ||
            (cName && String(l.container_name || '').toLowerCase().includes(cName.toLowerCase()))
          );
        })
      : alertLogs;

    return (
      <div className="bg-[#161B22] border border-white/[0.08] rounded overflow-hidden flex-1 flex flex-col min-h-[260px]">
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2">
          <div className="grid grid-cols-12 gap-3 flex-1 text-xs font-bold text-[#F0F6FC]">
            <div className="col-span-3">{t('İsim', 'Name')}</div>
            <div className="col-span-2">{t('Durum', 'Status')}</div>
            <div className="col-span-3">{t('Tarih / Saat', 'DateTime')}</div>
            <div className="col-span-4">{t('Mesaj', 'Message')}</div>
          </div>

          <button
            type="button"
            onClick={() => fetchAlertLogs()}
            title={t('Yenile', 'Refresh')}
            className="p-1 rounded hover:bg-white/[0.06] text-[#8B949E] hover:text-[#F0F6FC] shrink-0"
          >
            <RefreshCw size={13} className={loadingAlerts ? 'animate-spin' : ''} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06]">
          {displayedLogs.length === 0 ? (
            <div className="py-12 text-center text-[#8B949E] text-xs">
              {t(
                'Henüz kayıtlı bir durum geçişi veya uyarı olayı bulunmuyor.',
                'No status transition or alert events recorded yet.'
              )}
            </div>
          ) : (
            displayedLogs.map((log, idx) => {
              const level = (log.level || 'info').toLowerCase();
              const isDown = level === 'critical';
              const isWarn = level === 'warning';

              // Uptime Kuma style Up / Down solid status pills
              const statusLabel = isDown ? 'Down' : isWarn ? 'Warn' : 'Up';
              const pillClass = isDown
                ? 'bg-[#DC3545] text-white'
                : isWarn
                  ? 'bg-[#F59E0B] text-[#0E1117]'
                  : 'uk-badge-up';

              const displayName = log.container_name || 'DockTab-System';

              return (
                <div
                  key={log.id}
                  style={{ '--stagger-idx': Math.min(idx, 12) }}
                  onClick={() => setSelectedAlertModal(log)}
                  className="uk-stagger-item grid grid-cols-12 gap-3 items-center px-4 py-2.5 text-xs hover:bg-white/[0.03] cursor-pointer transition-colors"
                >
                  {/* Name (Clickable -> selects that container in the Inspector!) */}
                  <div className="col-span-3 min-w-0">
                    <button
                      type="button"
                      onClick={(e) => handleJumpToContainer(log, e)}
                      className="font-medium text-[#F0F6FC] hover:text-[#5CDD8B] underline underline-offset-2 truncate max-w-full text-left"
                    >
                      {displayName}
                    </button>
                  </div>

                  {/* Status Pill (Up / Down) */}
                  <div className="col-span-2">
                    <span
                      className={`inline-flex items-center justify-center px-2.5 py-0.5 rounded text-[11px] font-mono font-bold min-w-[48px] ${pillClass}`}
                    >
                      {statusLabel}
                    </span>
                  </div>

                  {/* DateTime */}
                  <div className="col-span-3 font-mono text-[11px] text-[#8B949E] tabular-nums truncate">
                    {formatDateTime(log.timestamp, timezones?.displayTimezone)}
                  </div>

                  {/* Message */}
                  <div className="col-span-4 min-w-0 flex items-center justify-between gap-2">
                    <div className="min-w-0 truncate text-[#F0F6FC]">
                      <span className="font-medium">{log.title}: </span>
                      <span className="text-[#8B949E]">{log.message}</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleCopyAlert(log, e)}
                      title={t('Kopyala', 'Copy')}
                      className="p-1 rounded hover:bg-white/[0.08] text-[#8B949E] hover:text-[#F0F6FC] shrink-0"
                    >
                      {copiedAlertId === log.id ? (
                        <Check size={12} className="text-[#5CDD8B]" />
                      ) : (
                        <Copy size={12} />
                      )}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  };

  // ============================================================================
  // CLASSIC CARD GRID VIEW (When toggled via top-right button)
  // ============================================================================
  if (viewMode === 'grid') {
    return (
      <div className="space-y-4">
        <OverviewStats showTitle={true} />

        <div className="bg-[#161B22] border border-white/[0.08] rounded overflow-hidden">
          {renderControlsBar()}
        </div>

        {filteredContainers.length === 0 ? (
          <div className="bg-[#161B22] border border-white/[0.08] rounded p-12 text-center">
            <p className="text-[#8B949E] text-sm">
              {t(
                'Filtre kriterlerinize uyan konteyner bulunamadı.',
                'No containers match your filter criteria.'
              )}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredContainers.map((container, idx) => (
              <ContainerCard
                key={container.id || container.Id}
                index={idx}
                container={container}
                onOpenLogs={onOpenLogs}
                onOpenMetrics={onOpenMetrics}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // UPTIME KUMA SPLIT-PANE LAYOUT
  // Left Panel: Compact % Pill + Name + Heartbeat Bars
  // Right Panel: Selected Container Detail View OR Quick Stats & Events Overview
  // ============================================================================
  const detailBeats = selectedContainer
    ? buildHeartbeats(selectedContainer, DETAIL_HEARTBEAT_SLOTS)
    : [];
  const detailIsRunning =
    (selectedContainer?.state || selectedContainer?.State || '').toLowerCase() === 'running';
  const detailIsPaused =
    (selectedContainer?.state || selectedContainer?.State || '').toLowerCase() === 'paused';
  const detailUpCount = detailBeats.filter((b) => b.s === 'up' || b.s === 'warning').length;
  const detailUptimePct = selectedContainer
    ? detailIsRunning
      ? Math.max(1, Math.round((detailUpCount / DETAIL_HEARTBEAT_SLOTS) * 100))
      : 0
    : 100;

  const detailCpu = Number(selectedContainer?.stats?.cpu_percent) || 0;
  const detailMemMb = Number(selectedContainer?.stats?.memory_mb) || 0;
  const detailMemPct = Number(selectedContainer?.stats?.memory_percent) || 0;
  const detailRxKb = Number(selectedContainer?.stats?.net_rx_kb) || 0;
  const detailTxKb = Number(selectedContainer?.stats?.net_tx_kb) || 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* LEFT PANEL: Uptime Kuma Compact Monitor List (4/12 width on desktop) */}
      <div className="lg:col-span-4 bg-[#161B22] border border-white/[0.08] rounded overflow-hidden flex flex-col lg:h-[calc(100vh-96px)] lg:min-h-[620px]">
        {/* Top Filter Bar: [Status] [Nodes] [Search...] [Grid Toggle] */}
        {renderControlsBar()}

        {/* Quick Stats / Overview Switch Button at top of list */}
        <div className="px-2.5 py-2 border-b border-white/[0.08] bg-[#0E1117]/40 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveContainerId(null)}
            className={`w-full flex items-center justify-between px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
              !selectedContainer
                ? 'bg-[#5CDD8B] text-[#0E1117]'
                : 'bg-[#0B0E14] text-[#F0F6FC] hover:bg-white/[0.05] border border-white/[0.08]'
            }`}
          >
            <span className="flex items-center gap-2">
              <BarChart2 size={14} />
              <span>{t('Genel Özet (Quick Stats & Olaylar)', 'Quick Stats & All Events')}</span>
            </span>
            <span className="font-mono text-[11px]">
              {runningCount}/{safeContainers.length}
            </span>
          </button>
        </div>

        {/* Stacked Compact Container Rows: [%100 Pill] [Name] [Heartbeat Bars] */}
        <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05] p-1.5 space-y-0.5">
          {filteredContainers.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              {selectedNode && selectedNode.id !== 'local' && selectedNode.status !== 'online' ? (
                <>
                  <p className="text-[#DC3545] font-semibold text-xs">
                    {selectedNode.name}{' '}
                    {t('sunucusu şu anda çevrimdışı.', 'is currently offline.')}
                  </p>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => openSettings('nodes')}
                        className="px-3 py-1.5 rounded bg-[#5CDD8B] text-[#0E1117] text-xs font-semibold"
                      >
                        {t('Kurulum Komutu', 'Install Command')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => selectNode('local')}
                      className="px-3 py-1.5 rounded bg-[#0B0E14] border border-white/[0.08] text-[#F0F6FC] text-xs"
                    >
                      Local
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-[#8B949E] text-xs">
                  {t('Konteyner bulunamadı.', 'No containers match your filter.')}
                </p>
              )}
            </div>
          ) : (
            filteredContainers.map((container, idx) => {
              const id = container.id || container.Id || '';
              const name =
                container.name ||
                (container.Names && container.Names[0]
                  ? container.Names[0].replace('/', '')
                  : '') ||
                id;
              const state = (container.state || container.State || 'unknown').toLowerCase();
              const isRunning = state === 'running';
              const isPaused = state === 'paused';

              const beats = buildHeartbeats(container, LIST_HEARTBEAT_SLOTS);
              const upCount = beats.filter((b) => b.s === 'up' || b.s === 'warning').length;
              const uptimePct = isRunning
                ? Math.max(1, Math.round((upCount / LIST_HEARTBEAT_SLOTS) * 100))
                : 0;

              const isSelected = (selectedContainer?.id || selectedContainer?.Id) === id;

              const pillColor = isRunning
                ? 'uk-badge-up'
                : isPaused
                  ? 'bg-[#F59E0B] text-[#0E1117]'
                  : 'bg-[#DC3545] text-white';

              return (
                <div
                  key={id}
                  id={`container-row-${id}`}
                  style={{ '--stagger-idx': Math.min(idx, 15) }}
                  onClick={() => setActiveContainerId(id)}
                  className={`uk-stagger-item group flex items-center justify-between gap-2.5 px-2.5 py-2.5 rounded cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-white/[0.08] border border-[#5CDD8B]/50'
                      : 'hover:bg-white/[0.04] border border-transparent'
                  }`}
                >
                  {/* Left: Uptime Percentage Pill + Container Name */}
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold tabular-nums min-w-[46px] text-center shrink-0 ${pillColor}`}
                    >
                      {uptimePct}%
                    </span>
                    <span className="text-sm font-medium text-[#F0F6FC] truncate">{name}</span>
                  </div>

                  {/* Right: Side-by-side Thin Vertical Heartbeat Lines */}
                  <div className="flex items-center gap-[2.5px] h-4 shrink-0">
                    {beats.map((b, bIdx) => (
                      <span
                        key={bIdx}
                        className={`w-[3px] h-3.5 rounded-[1px] ${
                          b.s === 'up'
                            ? 'uk-beat-up'
                            : b.s === 'warning' || b.s === 'paused'
                              ? 'bg-[#F59E0B]'
                              : 'bg-[#DC3545]'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* RIGHT PANEL: Detail View (when a container is selected) OR Quick Stats + Events Overview */}
      <div className="lg:col-span-8 flex flex-col gap-4 lg:h-[calc(100vh-96px)] lg:min-h-[620px] overflow-y-auto pr-0.5">
        {!selectedContainer ? (
          /* ==================================================================
             MODE A: UPTIME KUMA QUICK STATS & EVENTS TABLE OVERVIEW
             ================================================================== */
          <>
            <OverviewStats showTitle={true} />
            {renderEventsTable(null)}
          </>
        ) : (
          /* ==================================================================
             MODE B: SELECTED CONTAINER UPTIME KUMA DETAIL VIEW
             1. Big Title & Action Toolbar
             2. Single-Row Summary Stats (CPU, RAM, Network, Uptime)
             3. Wide Heartbeat Bar + Big Status Badge
             4. Live Metric AreaChart + Live Terminal Log Console
             ================================================================== */
          <>
            {/* 1. Selected Container Header & Action Buttons */}
            <div className="bg-[#161B22] border border-white/[0.08] rounded p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      detailIsRunning
                        ? 'uk-dot-up uk-pulse-dot'
                        : detailIsPaused
                          ? 'bg-[#F59E0B]'
                          : 'bg-[#DC3545]'
                    }`}
                  />
                  <h1 className="text-xl sm:text-2xl font-bold text-[#F0F6FC] truncate">
                    {selectedContainer.name}
                  </h1>
                  <span className="px-2 py-0.5 rounded bg-[#0B0E14] border border-white/[0.08] text-xs font-mono text-[#8B949E]">
                    {selectedContainer.composeProject || 'Standalone'}
                  </span>
                </div>
                <p className="text-xs font-mono text-[#8B949E] mt-1 truncate">
                  {selectedContainer.image || selectedContainer.Image} •{' '}
                  {selectedContainer.status || selectedContainer.Status}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap shrink-0">
                {canManageContainers && (
                  <>
                    {detailIsRunning ? (
                      <>
                        <button
                          type="button"
                          disabled={loadingActionId === selectedContainer.id}
                          onClick={(e) => handleRowAction(e, selectedContainer.id, 'restart')}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0B0E14] hover:bg-white/[0.06] border border-white/[0.08] text-xs font-semibold text-[#F0F6FC]"
                        >
                          <RotateCw
                            size={13}
                            className={
                              loadingActionId === selectedContainer.id ? 'animate-spin' : ''
                            }
                          />
                          <span>{t('Yeniden Başlat', 'Restart')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={loadingActionId === selectedContainer.id}
                          onClick={(e) => handleRowAction(e, selectedContainer.id, 'stop')}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#DC3545] hover:opacity-90 text-xs font-semibold text-white"
                        >
                          <Square size={13} />
                          <span>{t('Durdur', 'Stop')}</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={loadingActionId === selectedContainer.id}
                        onClick={(e) =>
                          handleRowAction(
                            e,
                            selectedContainer.id,
                            detailIsPaused ? 'unpause' : 'start'
                          )
                        }
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#5CDD8B] hover:bg-[#2ECC71] text-xs font-semibold text-[#0E1117]"
                      >
                        <Play size={13} />
                        <span>{t('Başlat', 'Start')}</span>
                      </button>
                    )}
                  </>
                )}

                <button
                  type="button"
                  onClick={() => onOpenMetrics(selectedContainer, true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0B0E14] hover:bg-white/[0.06] border border-white/[0.08] text-xs font-semibold text-[#F0F6FC]"
                  title={t('Detaylı Tam Ekran Grafik', 'Fullscreen Detailed Chart')}
                >
                  <Maximize2 size={13} />
                  <span>{t('Büyüt', 'Expand')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveContainerId(null)}
                  className="px-3 py-1.5 rounded bg-[#0B0E14] hover:bg-white/[0.06] border border-white/[0.08] text-xs font-medium text-[#8B949E] hover:text-[#F0F6FC]"
                >
                  {t('← Quick Stats', '← Quick Stats')}
                </button>
              </div>
            </div>

            {/* 2. Single-Row Summary Stats (CPU, RAM, Network, Uptime) with Number Ticker */}
            <div className="bg-[#161B22] border border-white/[0.08] rounded p-4 grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
              <div>
                <span className="text-xs font-semibold text-[#8B949E] block">CPU</span>
                <div className="text-xl font-bold text-[#F0F6FC] mt-1">
                  <AnimatedNumber value={detailCpu} decimals={1} prefix="%" />
                </div>
                <span className="text-[11px] font-mono text-[#8B949E] block mt-0.5">
                  Host: %{Number(hostStats?.cpu_percent || 0).toFixed(1)}
                </span>
              </div>

              <div>
                <span className="text-xs font-semibold text-[#8B949E] block">RAM</span>
                <div className="text-xl font-bold text-[#F0F6FC] mt-1">
                  <AnimatedNumber value={detailMemMb} decimals={0} suffix=" MB" />
                </div>
                <span className="text-[11px] font-mono text-[#8B949E] block mt-0.5">
                  %{detailMemPct.toFixed(1)} {t('Kullanım', 'Usage')}
                </span>
              </div>

              <div>
                <span className="text-xs font-semibold text-[#8B949E] block">
                  {t('Ağ (Network)', 'Network')}
                </span>
                <div className="text-base font-bold font-mono text-[#F0F6FC] mt-1.5 flex items-center justify-center gap-2">
                  <span>
                    <span className="uk-text-up">↓</span>{' '}
                    <AnimatedNumber value={detailRxKb} decimals={0} suffix="K" />
                  </span>
                  <span>
                    <span className="text-[#8B949E]">↑</span>{' '}
                    <AnimatedNumber value={detailTxKb} decimals={0} suffix="K" />
                  </span>
                </div>
                <span className="text-[11px] font-mono text-[#8B949E] block mt-0.5">KB/s</span>
              </div>

              <div>
                <span className="text-xs font-semibold text-[#8B949E] block">Uptime (24h)</span>
                <div
                  className={`text-xl font-bold mt-1 ${
                    detailIsRunning ? 'uk-text-up' : 'text-[#DC3545]'
                  }`}
                >
                  <AnimatedNumber value={detailUptimePct} decimals={0} suffix="%" />
                </div>
                <span className="text-[11px] font-mono text-[#8B949E] block mt-0.5 truncate">
                  {selectedContainer.status || selectedContainer.Status}
                </span>
              </div>
            </div>

            {/* 3. Wide Heartbeat Bar (Centerpiece) */}
            <div className="bg-[#161B22] border border-white/[0.08] rounded p-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div
                    className="flex items-center justify-between gap-1 sm:gap-1.5 h-8"
                    onMouseLeave={() => setHoveredDetailBeat(null)}
                  >
                    {detailBeats.map((b, idx) => (
                      <div
                        key={idx}
                        onMouseEnter={() => setHoveredDetailBeat(b)}
                        className={`flex-1 h-full rounded-[2px] transition-transform duration-150 hover:scale-y-110 cursor-pointer ${
                          b.s === 'up'
                            ? 'uk-beat-up'
                            : b.s === 'warning' || b.s === 'paused'
                              ? 'bg-[#F59E0B]'
                              : 'bg-[#DC3545]'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-[#8B949E]">
                    {hoveredDetailBeat ? (
                      <span className="text-[#F0F6FC]">
                        {formatTimeOnly(hoveredDetailBeat.t, timezones?.displayTimezone)} — CPU: %
                        {Number(hoveredDetailBeat.cpu || 0).toFixed(1)} | RAM:{' '}
                        {Number(hoveredDetailBeat.mem || 0).toFixed(0)} MB
                      </span>
                    ) : (
                      <span>{t('Her 3 saniyede bir kontrol edilir', 'Check every 3 seconds')}</span>
                    )}
                    <span>{DETAIL_HEARTBEAT_SLOTS} ticks</span>
                  </div>
                </div>

                {/* Big Uptime Kuma Status Badge on Right */}
                <div
                  className={`px-5 py-2.5 rounded text-lg font-mono font-bold shrink-0 ${
                    detailIsRunning
                      ? 'uk-badge-up'
                      : detailIsPaused
                        ? 'bg-[#F59E0B] text-[#0E1117]'
                        : 'bg-[#DC3545] text-white'
                  }`}
                >
                  {detailIsRunning ? 'Up' : detailIsPaused ? 'Paused' : 'Down'}
                </div>
              </div>
            </div>

            {/* 4. Bottom Split: Live Metric AreaChart & Live Terminal Log Area */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {/* Live Metric Chart */}
              <div className="bg-[#161B22] border border-white/[0.08] rounded p-4 flex flex-col">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-xs font-bold text-[#F0F6FC] flex items-center gap-1.5">
                    <Activity size={14} className="text-[#5CDD8B]" />
                    <span>{t('Canlı Metrik Grafiği', 'Live Metric Chart')}</span>
                  </span>

                  <div className="flex items-center gap-1 bg-[#0B0E14] p-0.5 rounded border border-white/[0.08] text-[11px] font-mono">
                    {[
                      { id: 'cpu', label: 'CPU %' },
                      { id: 'memory', label: 'RAM MB' },
                      { id: 'network', label: 'Net KB/s' }
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setChartTab(tab.id)}
                        className={`px-2 py-0.5 rounded transition-colors ${
                          chartTab === tab.id
                            ? 'bg-[#5CDD8B] text-[#0E1117] font-bold'
                            : 'text-[#8B949E] hover:text-[#F0F6FC]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={
                        containerHistory.length > 0
                          ? containerHistory
                          : [
                              {
                                time: formatTimeOnly(Date.now(), timezones?.displayTimezone),
                                cpu: detailCpu,
                                memory: detailMemMb,
                                rx: detailRxKb
                              }
                            ]
                      }
                      margin={{ top: 6, right: 6, left: -18, bottom: 0 }}
                    >
                      <CartesianGrid stroke="rgba(255,255,255,0.05)" strokeDasharray="3 3" />
                      <XAxis
                        dataKey="time"
                        stroke="#8B949E"
                        fontSize={10}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        stroke="#8B949E"
                        fontSize={10}
                        tickLine={false}
                        axisLine={false}
                        domain={chartTab === 'cpu' ? [0, 100] : ['auto', 'auto']}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0B0E14',
                          borderColor: 'rgba(255,255,255,0.12)',
                          borderRadius: '4px',
                          fontSize: '11px',
                          fontFamily: 'monospace'
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey={
                          chartTab === 'cpu' ? 'cpu' : chartTab === 'memory' ? 'memory' : 'rx'
                        }
                        stroke={activeAccentHex}
                        strokeWidth={2}
                        fill={activeAccentHex}
                        fillOpacity={0.16}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Live Terminal Log Console */}
              <div className="bg-[#161B22] border border-white/[0.08] rounded p-4 flex flex-col">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-xs font-bold text-[#F0F6FC] flex items-center gap-1.5">
                    <Terminal size={14} className="text-[#5CDD8B]" />
                    <span>{t('Canlı Terminal Logları', 'Live Terminal Logs')}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenLogs(selectedContainer)}
                    className="text-[11px] font-mono text-[#5CDD8B] hover:underline"
                  >
                    {t('Tam Konsolu Aç →', 'Open Full Console →')}
                  </button>
                </div>

                <div className="docktab-terminal h-52 bg-[#0B0E14] border border-white/[0.08] rounded p-3 overflow-y-auto font-mono text-[11px] text-[#F0F6FC] leading-relaxed">
                  {loadingLogs && !containerLogs ? (
                    <span className="text-[#8B949E]">
                      {t('Loglar yükleniyor...', 'Loading container logs...')}
                    </span>
                  ) : !containerLogs ? (
                    <span className="text-[#8B949E]">
                      {t('Kayıtlı log çıktısı bulunmuyor.', 'No log output available.')}
                    </span>
                  ) : (
                    <pre className="whitespace-pre-wrap break-all">
                      {containerLogs.split('\n').slice(-35).join('\n')}
                    </pre>
                  )}
                </div>
              </div>
            </div>

            {/* 5. Recent Events for this container */}
            {renderEventsTable(selectedContainer.id || selectedContainer.Id)}
          </>
        )}
      </div>

      {/* Alert Detail Modal */}
      {selectedAlertModal && (
        <div
          onClick={() => setSelectedAlertModal(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#161B22] border border-white/[0.12] rounded max-w-lg w-full p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-3">
              <div>
                <span
                  className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded font-bold ${
                    selectedAlertModal.level === 'critical'
                      ? 'bg-[#DC3545] text-white'
                      : 'bg-[#5CDD8B] text-[#0E1117]'
                  }`}
                >
                  {(selectedAlertModal.level || 'info').toUpperCase()}
                </span>
                <h4 className="font-bold text-[#F0F6FC] text-base mt-1.5">
                  {selectedAlertModal.title}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAlertModal(null)}
                className="p-1.5 rounded bg-[#0B0E14] border border-white/[0.08] text-[#8B949E] hover:text-[#F0F6FC]"
              >
                <X size={15} />
              </button>
            </div>

            <div className="space-y-2 text-xs font-mono">
              <div className="flex items-center justify-between text-[#8B949E]">
                <span>{t('Konteyner:', 'Container:')}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    const targetLog = selectedAlertModal;
                    setSelectedAlertModal(null);
                    handleJumpToContainer(targetLog, e);
                  }}
                  className="text-[#5CDD8B] hover:underline font-bold"
                >
                  {selectedAlertModal.container_name || 'DockTab-System'} →
                </button>
              </div>
              <div className="flex items-center justify-between text-[#8B949E]">
                <span>{t('Tarih:', 'Date:')}</span>
                <span className="text-[#F0F6FC]">
                  {formatDateTime(selectedAlertModal.timestamp, timezones?.displayTimezone)}
                </span>
              </div>
              <div className="p-3 rounded bg-[#0B0E14] border border-white/[0.08] text-[#F0F6FC] whitespace-pre-wrap leading-relaxed mt-2">
                {selectedAlertModal.message}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={(e) => handleCopyAlert(selectedAlertModal, e)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#5CDD8B] hover:bg-[#2ECC71] text-[#0E1117] text-xs font-semibold"
              >
                <Copy size={13} />
                <span>{t('Kopyala', 'Copy')}</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedAlertModal(null)}
                className="px-3 py-1.5 rounded bg-[#0B0E14] border border-white/[0.08] text-[#8B949E] hover:text-[#F0F6FC] text-xs"
              >
                {t('Kapat', 'Close')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
