import React, { useState } from 'react';
import {
  Layers,
  RotateCw,
  Play,
  Square,
  ChevronDown,
  ChevronRight,
  Activity,
  Terminal
} from 'lucide-react';
import { useDock } from '../../context/DockContext';
import AnimatedNumber from '../AnimatedNumber';

export default function StacksView({ onOpenLogs, onOpenMetrics }) {
  const { containers = [], performAction, showToast, currentUser, t } = useDock();
  const [expandedStacks, setExpandedStacks] = useState({});
  const canManageContainers = currentUser?.role === 'owner' || currentUser?.role === 'admin';

  const safeContainers = Array.isArray(containers) ? containers : [];

  const stacks = {};
  safeContainers.forEach((c) => {
    const proj =
      c.composeProject ||
      (c.Labels && c.Labels['com.docker.compose.project']) ||
      t('Standalone / Diğer', 'Standalone / Other');
    if (!stacks[proj]) {
      stacks[proj] = [];
    }
    stacks[proj].push(c);
  });

  const toggleExpand = (stackName) => {
    setExpandedStacks((prev) => ({
      ...prev,
      [stackName]: prev[stackName] === undefined ? false : !prev[stackName]
    }));
  };

  const handleStackRestart = async (stackName, stackContainers) => {
    showToast(
      t(`${stackName} stack'i yeniden başlatılıyor...`, `Restarting stack ${stackName}...`),
      'info'
    );
    for (const c of stackContainers) {
      const id = c.id || c.Id;
      if (id) await performAction(id, 'restart');
    }
    showToast(
      t(`${stackName} stack'i başarıyla yeniden başlatıldı!`, `Stack ${stackName} restarted!`),
      'success'
    );
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-[#F0F6FC] flex items-center gap-2">
          <Layers className="text-[#5CDD8B]" size={20} />
          <span>{t('Docker Compose Stack Grupları', 'Docker Compose Stack Groups')}</span>
        </h2>
        <p className="text-xs sm:text-sm text-[#8B949E] mt-1">
          {t(
            'Konteynerlarınız docker-compose proje etiketlerine göre gruplanmıştır. Tüm servisleri tek tek veya topluca yönetebilirsiniz.',
            'Your containers are grouped by docker-compose project labels. Manage all services individually or as a stack.'
          )}
        </p>
      </div>

      <div className="space-y-3">
        {Object.entries(stacks).map(([stackName, stackContainers], sIdx) => {
          const isExpanded = expandedStacks[stackName] !== false;
          const runningCount = stackContainers.filter(
            (c) => (c.state || c.State || '').toLowerCase() === 'running'
          ).length;

          let stackCpu = 0;
          let stackMemMb = 0;
          stackContainers.forEach((c) => {
            if (c.stats) {
              stackCpu += Number(c.stats.cpu_percent) || 0;
              stackMemMb += Number(c.stats.memory_mb) || 0;
            }
          });

          const allUp = runningCount === stackContainers.length;

          return (
            <div
              key={stackName}
              style={{ '--stagger-idx': sIdx }}
              className="uk-stagger-item bg-[#161B22] border border-white/[0.08] rounded overflow-hidden"
            >
              {/* Stack Header */}
              <div className="p-3.5 flex items-center justify-between gap-4 bg-[#0B0E14]/60 border-b border-white/[0.08]">
                <div
                  className="flex items-center gap-3 cursor-pointer flex-1 min-w-0"
                  onClick={() => toggleExpand(stackName)}
                >
                  <button className="text-[#8B949E] hover:text-[#F0F6FC] shrink-0">
                    {isExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold tabular-nums ${
                          allUp
                            ? 'uk-badge-up'
                            : runningCount > 0
                              ? 'bg-[#F59E0B] text-[#0E1117]'
                              : 'bg-[#DC3545] text-white'
                        }`}
                      >
                        {runningCount}/{stackContainers.length}
                      </span>
                      <h3 className="font-bold text-base text-[#F0F6FC] truncate">{stackName}</h3>
                    </div>
                    <div className="flex items-center gap-4 text-xs font-mono text-[#8B949E] mt-1">
                      <span>
                        CPU:{' '}
                        <AnimatedNumber
                          value={stackCpu}
                          decimals={1}
                          prefix="%"
                          className="font-bold text-[#F0F6FC]"
                        />
                      </span>
                      <span>
                        RAM:{' '}
                        <AnimatedNumber
                          value={stackMemMb}
                          decimals={0}
                          suffix=" MB"
                          className="font-bold text-[#F0F6FC]"
                        />
                      </span>
                    </div>
                  </div>
                </div>

                {canManageContainers && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleStackRestart(stackName, stackContainers)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#161B22] hover:bg-white/[0.06] text-[#F0F6FC] text-xs font-semibold border border-white/[0.08] transition-colors"
                    >
                      <RotateCw size={13} />
                      <span className="hidden sm:inline">
                        {t('Tümünü Yeniden Başlat', 'Restart All')}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {/* Stack Containers List (Uptime Kuma style rows) */}
              {isExpanded && (
                <div className="divide-y divide-white/[0.06]">
                  {stackContainers.map((container, cIdx) => {
                    const id = container.id || container.Id || '';
                    const name =
                      container.name ||
                      (container.Names && container.Names[0]
                        ? container.Names[0].replace('/', '')
                        : '') ||
                      id;
                    const state = (container.state || container.State || 'unknown').toLowerCase();
                    const isRunning = state === 'running';
                    const beats = Array.isArray(container.heartbeats)
                      ? container.heartbeats.slice(-18)
                      : Array.from({ length: 18 }, () => ({ s: isRunning ? 'up' : 'down' }));
                    const upCount = beats.filter((b) => b.s === 'up' || b.s === 'warning').length;
                    const uptimePct = isRunning
                      ? Math.max(1, Math.round((upCount / beats.length) * 100))
                      : 0;

                    return (
                      <div
                        key={id}
                        style={{ '--stagger-idx': cIdx }}
                        className="uk-stagger-item px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold tabular-nums min-w-[46px] text-center shrink-0 ${
                              isRunning
                                ? 'uk-badge-up'
                                : 'bg-[#DC3545] text-white'
                            }`}
                          >
                            {uptimePct}%
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-[#F0F6FC] text-sm truncate">
                                {name}
                              </span>
                              <span className="text-xs font-mono text-[#8B949E]">
                                ({container.composeService || 'service'})
                              </span>
                            </div>
                            <span className="text-[11px] font-mono text-[#8B949E] truncate block">
                              {container.image || container.Image}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-4 text-xs">
                          {/* Heartbeat Strip */}
                          <div className="hidden lg:flex items-center gap-[2.5px] h-4">
                            {beats.map((b, i) => (
                              <span
                                key={i}
                                className={`w-[3px] h-3.5 rounded-[1px] ${
                                  b.s === 'up'
                                    ? 'uk-beat-up'
                                    : b.s === 'warning'
                                      ? 'bg-[#F59E0B]'
                                      : 'bg-[#DC3545]'
                                }`}
                              />
                            ))}
                          </div>

                          <div className="flex items-center gap-4 font-mono tabular-nums">
                            <div>
                              <span className="text-[#8B949E] block text-[10px]">CPU</span>
                              <AnimatedNumber
                                value={Number(container.stats?.cpu_percent || 0)}
                                decimals={1}
                                prefix="%"
                                className="font-bold text-[#F0F6FC]"
                              />
                            </div>
                            <div>
                              <span className="text-[#8B949E] block text-[10px]">RAM</span>
                              <AnimatedNumber
                                value={Number(container.stats?.memory_mb || 0)}
                                decimals={0}
                                suffix="M"
                                className="font-bold text-[#F0F6FC]"
                              />
                            </div>
                          </div>

                          <div className="flex items-center gap-1 bg-[#0B0E14] p-1 rounded border border-white/[0.08]">
                            <button
                              onClick={() => onOpenMetrics(container)}
                              title={t('Metrik Grafiği', 'Metrics Chart')}
                              className="p-1.5 rounded hover:bg-white/[0.06] text-[#8B949E] hover:text-[#5CDD8B] transition-colors"
                            >
                              <Activity size={13} />
                            </button>
                            <button
                              onClick={() => onOpenLogs(container)}
                              title={t('Logları Gör', 'View Logs')}
                              className="p-1.5 rounded hover:bg-white/[0.06] text-[#8B949E] hover:text-[#5CDD8B] transition-colors"
                            >
                              <Terminal size={13} />
                            </button>
                            {canManageContainers && (
                              <>
                                {isRunning ? (
                                  <>
                                    <button
                                      onClick={() => performAction(id, 'restart')}
                                      title={t('Yeniden Başlat', 'Restart')}
                                      className="p-1.5 rounded hover:bg-white/[0.06] text-[#8B949E] hover:text-[#F0F6FC] transition-colors"
                                    >
                                      <RotateCw size={13} />
                                    </button>
                                    <button
                                      onClick={() => performAction(id, 'stop')}
                                      title={t('Durdur', 'Stop')}
                                      className="p-1.5 rounded hover:bg-[#DC3545]/20 text-[#DC3545] transition-colors"
                                    >
                                      <Square size={13} />
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    onClick={() => performAction(id, 'start')}
                                    title={t('Başlat', 'Start')}
                                    className="p-1.5 rounded hover:bg-[#5CDD8B]/20 text-[#5CDD8B] transition-colors"
                                  >
                                    <Play size={13} />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
