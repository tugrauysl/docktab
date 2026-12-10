import React, { useState, useEffect, useMemo } from 'react';
import {
  ScrollText,
  History,
  AlertTriangle,
  Search,
  RefreshCw,
  Settings,
  X,
  Copy,
  Check,
  Eye
} from 'lucide-react';
import axios from 'axios';
import { useDock } from '../../context/DockContext';
import { copyToClipboard } from '../../utils/clipboard';
import { formatDateTime } from '../../utils/time';

export default function AlertsView() {
  const { showToast, openSettings, timezones, currentUser, t } = useDock();
  const isAdmin = currentUser?.role === 'admin';

  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState('all'); // 'all', 'critical', 'warning', 'info'
  const [selectedLog, setSelectedLog] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const loadLogs = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await axios.get('/api/alerts/logs?limit=100');
      setLogs(res.data || []);
    } catch (err) {
      console.warn('Error loading alert logs:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
    const timer = setInterval(() => loadLogs(true), 5000);
    return () => clearInterval(timer);
  }, []);

  const buildLogCopyText = (log) => {
    if (!log) return '';
    const formattedTime = formatDateTime(log.timestamp, timezones?.displayTimezone);
    return `[${(log.level || 'warning').toUpperCase()}] ${log.title}\nKonteyner: ${log.container_name || '-'}\nKanal: ${log.channel || 'all'}\nZaman: ${formattedTime}\nDetay: ${log.message}`;
  };

  const handleCopyLog = async (log, e) => {
    if (e) e.stopPropagation();
    const text = buildLogCopyText(log);
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedId(log.id);
      showToast('Alarm metni panoya kopyalandı!', 'success');
      setTimeout(() => {
        setCopiedId((curr) => (curr === log.id ? null : curr));
      }, 2000);
    } else {
      showToast('Kopyalama başarısız oldu, lütfen metni seçip kopyalayın.', 'error');
    }
  };

  const filteredLogs = useMemo(() => {
    return (logs || []).filter((log) => {
      const lv = (log.level || 'info').toLowerCase();
      if (levelFilter !== 'all') {
        if (levelFilter === 'info' && (lv === 'info' || lv === 'recovered')) {
          // match
        } else if (lv !== levelFilter) {
          return false;
        }
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const inTitle = (log.title || '').toLowerCase().includes(q);
        const inMsg = (log.message || '').toLowerCase().includes(q);
        const inContainer = (log.container_name || '').toLowerCase().includes(q);
        return inTitle || inMsg || inContainer;
      }
      return true;
    });
  }, [logs, levelFilter, search]);

  const counts = useMemo(() => {
    const c = { all: logs.length, critical: 0, warning: 0, info: 0 };
    for (const l of logs) {
      const lv = (l.level || 'info').toLowerCase();
      if (lv === 'recovered' || lv === 'info') {
        c.info += 1;
      } else if (c[lv] !== undefined) {
        c[lv] += 1;
      }
    }
    return c;
  }, [logs]);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#F0F6FC] flex items-center gap-2">
            <ScrollText className="text-[#5CDD8B]" size={20} />
            <span>{t('Uyarı & Alarm Günlüğü', 'Alert & Incident Log')}</span>
          </h2>
          <p className="text-xs sm:text-sm text-[#8B949E] mt-1">
            {t(
              'Konteynerlarınızda tetiklenen tüm sistem uyarılarını, durum geçişlerini ve geçmiş alarm kayıtlarını inceleyin.',
              'Inspect all triggered system warnings, status transitions, and historical alert records across your containers.'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <button
            type="button"
            onClick={() => loadLogs()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#161B22] hover:bg-white/[0.06] border border-white/[0.08] text-[#F0F6FC] text-xs font-semibold transition-colors"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>{t('Yenile', 'Refresh')}</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => openSettings('notifications')}
              className="flex items-center gap-2 px-3.5 py-1.5 rounded bg-[#5CDD8B] hover:bg-[#2ECC71] text-[#0E1117] text-xs font-semibold transition-colors"
            >
              <Settings size={14} />
              <span>{t('Bildirim & Eşik Ayarları', 'Notification & Threshold Settings')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-[#161B22] p-3 rounded border border-white/[0.08]">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8B949E]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t(
              'Konteyner adı, başlık veya alarm detayında ara...',
              'Search container name, title, or alert details...'
            )}
            className="w-full bg-[#0B0E14] border border-white/[0.08] rounded pl-9 pr-4 py-1.5 text-xs text-[#F0F6FC] placeholder-[#8B949E] focus:outline-none focus:border-[#5CDD8B]"
          />
        </div>

        <div className="flex items-center gap-1 bg-[#0B0E14] p-1 rounded border border-white/[0.08] text-xs overflow-x-auto">
          <button
            type="button"
            onClick={() => setLevelFilter('all')}
            className={`px-3 py-1 rounded whitespace-nowrap transition-colors ${
              levelFilter === 'all'
                ? 'bg-[#5CDD8B] text-[#0E1117] font-bold'
                : 'text-[#8B949E] hover:text-[#F0F6FC]'
            }`}
          >
            {t('Tümü', 'All')} ({counts.all})
          </button>
          <button
            type="button"
            onClick={() => setLevelFilter('critical')}
            className={`px-3 py-1 rounded whitespace-nowrap transition-colors ${
              levelFilter === 'critical'
                ? 'bg-[#DC3545] text-white font-bold'
                : 'text-[#DC3545] hover:text-[#F0F6FC]'
            }`}
          >
            {t('Kritik (Down)', 'Down / Critical')} ({counts.critical})
          </button>
          <button
            type="button"
            onClick={() => setLevelFilter('warning')}
            className={`px-3 py-1 rounded whitespace-nowrap transition-colors ${
              levelFilter === 'warning'
                ? 'bg-[#F59E0B] text-[#0E1117] font-bold'
                : 'text-[#F59E0B] hover:text-[#F0F6FC]'
            }`}
          >
            {t('Uyarı', 'Warning')} ({counts.warning})
          </button>
          <button
            type="button"
            onClick={() => setLevelFilter('info')}
            className={`px-3 py-1 rounded whitespace-nowrap transition-colors ${
              levelFilter === 'info'
                ? 'uk-badge-up font-bold'
                : 'text-[#8B949E] hover:text-[#F0F6FC]'
            }`}
          >
            {t('Başlatılan / Bilgi (Up)', 'Up / Info')} ({counts.info})
          </button>
        </div>
      </div>

      {/* Recent Alerts Log History */}
      <div className="bg-[#161B22] border border-white/[0.08] rounded p-4">
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <History className="text-[#5CDD8B]" size={17} />
            <h3 className="font-bold text-[#F0F6FC] text-sm">
              {t('Son Uyarı & Olay Kayıtları', 'Recent Alert & Incident Records')}
            </h3>
          </div>
          <span className="text-xs text-[#8B949E] font-mono">
            {t('Gösterilen:', 'Showing:')} {filteredLogs.length}
          </span>
        </div>

        {loading && logs.length === 0 ? (
          <div className="py-12 text-center text-[#8B949E] text-xs">
            {t('Alarm kayıtları yükleniyor...', 'Loading alert records...')}
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="py-12 text-center text-[#8B949E] text-xs">
            {logs.length === 0
              ? t(
                  'Henüz tetiklenmiş bir alarm kaydı bulunmuyor.',
                  'No alert records triggered yet.'
                )
              : t(
                  'Arama veya filtre kriterlerinize uygun bir alarm kaydı bulunamadı.',
                  'No alert records match your search or filter criteria.'
                )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-[#F0F6FC]">
              <thead className="bg-[#0B0E14] text-[#8B949E] border-b border-white/[0.08]">
                <tr>
                  <th className="px-4 py-2.5">{t('İsim', 'Name')}</th>
                  <th className="px-4 py-2.5">{t('Durum', 'Status')}</th>
                  <th className="px-4 py-2.5">{t('Tarih / Saat', 'DateTime')}</th>
                  <th className="px-4 py-2.5">{t('Mesaj', 'Message')}</th>
                  <th className="px-4 py-2.5">{t('Kanal', 'Channel')}</th>
                  <th className="px-4 py-2.5 text-right">{t('İşlem', 'Action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filteredLogs.map((log, idx) => {
                  const lv = (log.level || 'info').toLowerCase();
                  const isCrit = lv === 'critical';
                  const isWarn = lv === 'warning';
                  const isRowCopied = copiedId === log.id;

                  return (
                    <tr
                      key={log.id}
                      style={{ '--stagger-idx': Math.min(idx, 15) }}
                      onClick={() => setSelectedLog(log)}
                      className="uk-stagger-item hover:bg-white/[0.03] cursor-pointer transition-colors group"
                    >
                      <td className="px-4 py-2.5 font-semibold text-[#F0F6FC] whitespace-nowrap">
                        {log.container_name}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center justify-center px-2.5 py-0.5 rounded text-[11px] font-mono font-bold min-w-[52px] ${
                            isCrit
                              ? 'bg-[#DC3545] text-white'
                              : isWarn
                                ? 'bg-[#F59E0B] text-[#0E1117]'
                                : 'uk-badge-up'
                          }`}
                        >
                          {isCrit ? 'Down' : isWarn ? 'Warn' : 'Up'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-[#8B949E] font-mono tabular-nums">
                        {formatDateTime(log.timestamp, timezones?.displayTimezone)}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-[#F0F6FC] group-hover:text-[#5CDD8B] transition-colors">
                          {log.title}
                        </div>
                        <div className="text-[#8B949E] text-[11px] truncate max-w-md">
                          {log.message}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-[#8B949E] font-mono uppercase text-[10px]">
                        {log.channel}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => handleCopyLog(log, e)}
                            title="Alarm metnini panoya kopyala"
                            className="p-1.5 rounded bg-[#0B0E14] border border-white/[0.08] hover:bg-white/[0.06] text-[#8B949E] hover:text-[#F0F6FC] transition-colors"
                          >
                            {isRowCopied ? (
                              <Check size={13} className="text-[#5CDD8B]" />
                            ) : (
                              <Copy size={13} />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedLog(log);
                            }}
                            className="px-2.5 py-1 rounded bg-[#0B0E14] border border-white/[0.08] group-hover:bg-[#5CDD8B] group-hover:text-[#0E1117] text-[#F0F6FC] text-[11px] font-semibold transition-colors inline-flex items-center gap-1"
                          >
                            <Eye size={12} />
                            <span>{t('Oku', 'View')}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Alert Full Detail Modal */}
      {selectedLog && (
        <div
          onClick={() => setSelectedLog(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#161B22] border border-white/[0.12] rounded w-full max-w-2xl max-h-[90vh] overflow-y-auto flex flex-col p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-3">
                <div
                  className={`p-2.5 rounded ${
                    selectedLog.level === 'critical'
                      ? 'bg-[#DC3545]/15 text-[#DC3545] border border-[#DC3545]/30'
                      : 'bg-[#5CDD8B]/15 text-[#5CDD8B] border border-[#5CDD8B]/30'
                  }`}
                >
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-base text-[#F0F6FC]">{selectedLog.title}</h3>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className="text-xs px-2 py-0.5 rounded bg-[#0B0E14] border border-white/[0.08] text-[#F0F6FC] font-mono">
                      {selectedLog.container_name}
                    </span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded font-mono font-bold uppercase ${
                        selectedLog.level === 'critical'
                          ? 'bg-[#DC3545] text-white'
                          : 'bg-[#5CDD8B] text-[#0E1117]'
                      }`}
                    >
                      {selectedLog.level === 'critical' ? 'Down' : 'Up'}
                    </span>
                    <span className="text-xs text-[#8B949E] font-mono tabular-nums">
                      {formatDateTime(selectedLog.timestamp, timezones?.displayTimezone)}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="p-1.5 rounded bg-[#0B0E14] border border-white/[0.08] text-[#8B949E] hover:text-[#F0F6FC]"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#8B949E] block">
                {t('Tam Uyarı / Alarm Mesajı:', 'Full Warning / Alert Message:')}
              </label>
              <div className="p-3.5 rounded bg-[#0B0E14] border border-white/[0.08] text-[#F0F6FC] font-mono text-xs whitespace-pre-wrap leading-relaxed select-all">
                {selectedLog.message}
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={(e) => handleCopyLog(selectedLog, e)}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[#5CDD8B] hover:bg-[#2ECC71] text-[#0E1117] text-xs font-semibold transition-colors"
              >
                {copiedId === selectedLog.id ? <Check size={14} /> : <Copy size={14} />}
                <span>
                  {copiedId === selectedLog.id
                    ? t('Kopyalandı!', 'Copied!')
                    : t('Metni Kopyala', 'Copy Message')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="px-4 py-1.5 rounded bg-[#0B0E14] border border-white/[0.08] text-[#F0F6FC] text-xs font-semibold"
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
