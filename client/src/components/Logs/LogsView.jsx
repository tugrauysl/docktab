import React, { useState, useEffect, useRef } from 'react';
import {
  Terminal,
  Search,
  RefreshCw,
  Download,
  Copy,
  Check,
  ArrowDown
} from 'lucide-react';
import axios from 'axios';
import { useDock } from '../../context/DockContext';
import { copyToClipboard } from '../../utils/clipboard';

export default function LogsView({ initialContainerId }) {
  const { containers = [], selectedNodeId, showToast } = useDock();
  const safeContainers = Array.isArray(containers) ? containers : [];

  const [selectedId, setSelectedId] = useState(
    initialContainerId || (safeContainers[0]?.id || safeContainers[0]?.Id || '')
  );
  const [logs, setLogs] = useState('');
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [tail, setTail] = useState(150);
  const [autoScroll, setAutoScroll] = useState(true);
  const [copied, setCopied] = useState(false);

  const logsEndRef = useRef(null);

  useEffect(() => {
    if (safeContainers.length > 0) {
      const existsInNode = safeContainers.some((c) => (c.id || c.Id) === selectedId);
      if (!selectedId || !existsInNode) {
        setSelectedId(safeContainers[0].id || safeContainers[0].Id);
      }
    } else {
      setSelectedId('');
      setLogs('');
    }
  }, [safeContainers, selectedId, selectedNodeId]);

  const fetchLogs = async (silent = false) => {
    if (!selectedId) return;
    if (!silent) setLoading(true);
    try {
      const activeNode = encodeURIComponent(selectedNodeId || 'local');
      const res = await axios.get(
        `/api/containers/${selectedId}/logs?tail=${tail}&nodeId=${activeNode}`
      );
      setLogs(res.data.logs || 'Kayıtlı log çıktısı bulunmuyor.');
    } catch (err) {
      setLogs(`[HATA] Loglar alınamadı: ${err.response?.data?.error || err.message}`);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
    const interval = setInterval(() => {
      fetchLogs(true);
    }, 4000);
    return () => clearInterval(interval);
  }, [selectedId, tail, selectedNodeId]);

  useEffect(() => {
    if (autoScroll && logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, autoScroll]);

  const handleCopy = async () => {
    const ok = await copyToClipboard(logs);
    if (ok) {
      setCopied(true);
      showToast('Loglar panoya kopyalandı!', 'success');
      setTimeout(() => setCopied(false), 2000);
    } else {
      showToast('Kopyalama başarısız oldu.', 'error');
    }
  };

  const handleDownload = () => {
    const activeCont = safeContainers.find((c) => (c.id || c.Id) === selectedId);
    const filename = `${activeCont?.name || 'container'}-logs.txt`;
    const element = document.createElement('a');
    const file = new Blob([logs], { type: 'text/plain' });
    element.href = URL.createObjectURL(file);
    element.download = filename;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  const lines = (logs || '').split('\n');
  const filteredLines = search
    ? lines.filter((l) => l.toLowerCase().includes((search || '').toLowerCase()))
    : lines;

  return (
    <div className="space-y-3.5 flex flex-col h-[calc(100vh-120px)]">
      {/* Top Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-[#161B22] p-3 rounded border border-white/[0.08]">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Terminal size={17} className="text-[#5CDD8B]" />
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="bg-[#0B0E14] border border-white/[0.08] rounded px-3 py-1.5 text-xs sm:text-sm text-[#F0F6FC] font-medium focus:outline-none focus:border-[#5CDD8B]"
            >
              {safeContainers.map((c) => {
                const id = c.id || c.Id;
                const name =
                  c.name || (c.Names && c.Names[0] ? c.Names[0].replace('/', '') : '') || id;
                const state = (c.state || c.State || '').toLowerCase();
                return (
                  <option key={id} value={id}>
                    {name} ({state})
                  </option>
                );
              })}
            </select>
          </div>

          <select
            value={tail}
            onChange={(e) => setTail(Number(e.target.value))}
            className="bg-[#0B0E14] border border-white/[0.08] rounded px-3 py-1.5 text-xs text-[#F0F6FC] focus:outline-none"
          >
            <option value={50}>Son 50 satır</option>
            <option value={150}>Son 150 satır</option>
            <option value={300}>Son 300 satır</option>
            <option value={1000}>Son 1000 satır</option>
          </select>
        </div>

        <div className="relative flex-1 max-w-md">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8B949E]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Loglar içinde ara (Metin)..."
            className="w-full bg-[#0B0E14] border border-white/[0.08] rounded pl-9 pr-3 py-1.5 text-xs text-[#F0F6FC] placeholder-[#8B949E] focus:outline-none focus:border-[#5CDD8B]"
          />
        </div>

        <div className="flex items-center gap-1.5 self-end sm:self-center">
          <button
            onClick={() => setAutoScroll(!autoScroll)}
            title={autoScroll ? 'Oto-kaydırma Açık' : 'Oto-kaydırma Kapalı'}
            className={`px-2.5 py-1.5 rounded border text-xs font-semibold flex items-center gap-1 transition-colors ${
              autoScroll
                ? 'bg-[#5CDD8B] border-[#5CDD8B] text-[#0E1117]'
                : 'bg-[#0B0E14] border-white/[0.08] text-[#8B949E]'
            }`}
          >
            <ArrowDown size={13} />
            <span className="hidden md:inline">Oto-Kaydır</span>
          </button>

          <button
            onClick={handleCopy}
            title="Kopyala"
            className="p-2 rounded bg-[#0B0E14] border border-white/[0.08] text-[#8B949E] hover:text-[#F0F6FC] transition-colors"
          >
            {copied ? <Check size={15} className="text-[#5CDD8B]" /> : <Copy size={15} />}
          </button>

          <button
            onClick={handleDownload}
            title="TXT Olarak İndir"
            className="p-2 rounded bg-[#0B0E14] border border-white/[0.08] text-[#8B949E] hover:text-[#F0F6FC] transition-colors"
          >
            <Download size={15} />
          </button>

          <button
            onClick={() => fetchLogs()}
            title="Yenile"
            className="p-2 rounded bg-[#0B0E14] border border-white/[0.08] text-[#8B949E] hover:text-[#F0F6FC] transition-colors"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Terminal Output Window */}
      <div className="docktab-terminal flex-1 bg-[#0B0E14] border border-white/[0.08] rounded p-4 overflow-y-auto font-mono text-xs relative">
        {loading && logs === '' ? (
          <div className="h-full flex items-center justify-center text-[#8B949E]">
            Loglar okunuyor...
          </div>
        ) : filteredLines.length === 0 ? (
          <div className="h-full flex items-center justify-center text-[#8B949E]">
            Arama kriterine uyan log satırı bulunamadı.
          </div>
        ) : (
          <div className="space-y-0.5">
            {filteredLines.map((line, idx) => {
              const lower = line.toLowerCase();
              const isError =
                lower.includes('error') || lower.includes('critical') || lower.includes('fail');
              const isWarn = lower.includes('warn');
              const isInfo = lower.includes('info');

              return (
                <div
                  key={idx}
                  className={`leading-relaxed whitespace-pre-wrap break-all ${
                    isError
                      ? 'text-[#DC3545] bg-[#DC3545]/10 px-1 rounded'
                      : isWarn
                        ? 'text-[#F59E0B] bg-[#F59E0B]/10 px-1 rounded'
                        : isInfo
                          ? 'text-[#5CDD8B]'
                          : 'text-[#F0F6FC]'
                  }`}
                >
                  <span className="text-[#8B949E] select-none mr-3 text-[10px] tabular-nums">
                    {idx + 1}
                  </span>
                  {line}
                </div>
              );
            })}
            <div ref={logsEndRef} />
          </div>
        )}
      </div>
    </div>
  );
}
