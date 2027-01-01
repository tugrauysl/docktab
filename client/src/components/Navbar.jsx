import React, { useState, useEffect, useRef } from 'react';
import {
  LayoutDashboard,
  Layers,
  Activity,
  Terminal,
  ScrollText,
  Settings,
  AlertTriangle,
  MoreVertical,
  MoreHorizontal,
  LogOut,
  User,
  Users,
  ChevronDown,
  Languages,
  Server
} from 'lucide-react';
import { useDock } from '../context/DockContext';

export default function Navbar() {
  const {
    lang,
    toggleLang,
    t,
    activeTab,
    setActiveTab,
    openSettings,
    currentUser,
    logout,
    containers,
    dockerStatus
  } = useDock();

  const [menuOpen, setMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );

  const menuRef = useRef(null);
  const userMenuRef = useRef(null);

  const activeAnomalies = (containers || []).filter((c) => c.anomaly?.isAnomaly);

  const navItems = [
    {
      id: 'dashboard',
      label: t('Dashboard', 'Dashboard'),
      shortLabel: t('Panel', 'Dashboard'),
      icon: LayoutDashboard
    },
    {
      id: 'stacks',
      label: t('Compose Stacks', 'Compose Stacks'),
      shortLabel: t('Stacks', 'Stacks'),
      icon: Layers
    },
    {
      id: 'metrics',
      label: t('Metrikler', 'Metrics'),
      shortLabel: t('Metrikler', 'Metrics'),
      icon: Activity
    },
    {
      id: 'logs',
      label: t('Canlı Loglar', 'Live Logs'),
      shortLabel: t('Loglar', 'Logs'),
      icon: Terminal
    },
    {
      id: 'alerts',
      label: t('Uyarı Günlüğü', 'Alert Log'),
      shortLabel: t('Uyarılar', 'Alerts'),
      icon: ScrollText
    }
  ];

  useEffect(() => {
    const handleResize = () => {
      const w = window.innerWidth;
      setViewportWidth(w);
      if (w >= 1100) setMenuOpen(false);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!menuOpen && !userMenuOpen) return;
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen, userMenuOpen]);

  let inlineCount = 5;
  if (viewportWidth < 680) {
    inlineCount = 0;
  } else if (viewportWidth < 900) {
    inlineCount = 3;
  } else if (viewportWidth < 1100) {
    inlineCount = 4;
  }

  const visibleItems = navItems.slice(0, inlineCount);
  const overflowItems = navItems.slice(inlineCount);
  const activeNavObj =
    activeTab === 'settings'
      ? { id: 'settings', label: t('Ayarlar', 'Settings'), shortLabel: t('Ayarlar', 'Settings'), icon: Settings }
      : navItems.find((i) => i.id === activeTab) || navItems[0];
  const isOverflowActive = overflowItems.some((i) => i.id === activeTab);
  const hasOverflowAnomaly =
    overflowItems.some((i) => i.id === 'alerts') && activeAnomalies.length > 0;

  const handleSelectTab = (id) => {
    setActiveTab(id);
    setMenuOpen(false);
    setUserMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#161B22] border-b border-white/[0.08] px-4 sm:px-6 py-2">
      <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4">
        {/* Left: DockTab SVG Logo + DockTab title */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => handleSelectTab('dashboard')}
            className="flex items-center gap-3 focus:outline-none group"
          >
            <img
              src="/docktab.svg?v=2"
              alt="DockTab"
              className="w-10 h-10 sm:w-12 sm:h-12 shrink-0 rounded-full object-contain ring-1 ring-white/15 group-hover:ring-white/30 transition-all"
            />
            <span className="font-bold text-base sm:text-lg tracking-tight text-[#F0F6FC]">
              DockTab
            </span>
          </button>

          {inlineCount === 0 && activeNavObj && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded bg-[#0E1117] border border-white/[0.08] text-zinc-300 truncate max-w-[120px]">
              <span>{activeNavObj.shortLabel}</span>
            </span>
          )}
        </div>

        {/* Center / Right Navigation Links + User Controls */}
        <div className="flex items-center gap-2">
          {visibleItems.length > 0 && (
            <nav className="hidden md:flex items-center gap-1">
              {visibleItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleSelectTab(item.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold whitespace-nowrap transition-colors ${
                      isActive
                        ? 'bg-[#5CDD8B] text-[#0E1117]'
                        : 'text-[#8B949E] hover:text-[#F0F6FC] hover:bg-white/[0.04]'
                    }`}
                  >
                    <Icon size={14} />
                    <span>{viewportWidth < 1020 ? item.shortLabel : item.label}</span>
                    {item.id === 'alerts' && activeAnomalies.length > 0 && (
                      <span className="w-2 h-2 rounded-full bg-[#DC3545] uk-pulse-dot" />
                    )}
                  </button>
                );
              })}

              {overflowItems.length > 0 && (
                <div className="relative" ref={inlineCount > 0 ? menuRef : null}>
                  <button
                    type="button"
                    onClick={() => setMenuOpen((prev) => !prev)}
                    title={t('Diğer Menüler', 'More')}
                    className={`relative flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-semibold transition-colors ${
                      isOverflowActive || menuOpen
                        ? 'bg-[#5CDD8B] text-[#0E1117]'
                        : 'text-[#8B949E] hover:text-[#F0F6FC] hover:bg-white/[0.04]'
                    }`}
                  >
                    <MoreHorizontal size={16} />
                    {isOverflowActive && (
                      <span className="text-xs hidden sm:inline">{activeNavObj.shortLabel}</span>
                    )}
                    {hasOverflowAnomaly && (
                      <span className="w-2 h-2 rounded-full bg-[#DC3545] uk-pulse-dot" />
                    )}
                  </button>

                  {menuOpen && (
                    <div className="absolute right-0 mt-2 w-52 rounded bg-[#161B22] border border-white/[0.08] p-1.5 z-50">
                      {overflowItems.map((item) => {
                        const Icon = item.icon;
                        const isActive = activeTab === item.id;
                        return (
                          <button
                            key={item.id}
                            onClick={() => handleSelectTab(item.id)}
                            className={`w-full flex items-center justify-between px-3 py-2 rounded text-xs font-semibold transition-colors ${
                              isActive
                                ? 'bg-[#5CDD8B] text-[#0E1117]'
                                : 'text-zinc-300 hover:bg-white/[0.05]'
                            }`}
                          >
                            <span className="flex items-center gap-2.5">
                              <Icon size={15} />
                              <span>{item.label}</span>
                            </span>
                            {item.id === 'alerts' && activeAnomalies.length > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-[#DC3545] text-white text-[10px] font-mono font-bold">
                                {activeAnomalies.length}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </nav>
          )}

          {activeAnomalies.length > 0 && (
            <button
              onClick={() => handleSelectTab('alerts')}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#DC3545] text-white text-xs font-mono font-bold"
            >
              <AlertTriangle size={13} />
              <span>{activeAnomalies.length}</span>
            </button>
          )}

          {/* Language Switcher (EN / TR) */}
          <button
            type="button"
            onClick={toggleLang}
            title={lang === 'en' ? 'Türkçe diline geç (TR)' : 'Switch to English (EN)'}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#0E1117] border border-white/[0.08] hover:border-white/[0.18] text-[11px] font-mono font-bold text-zinc-300 transition-colors"
          >
            <Languages size={13} className="text-[#5CDD8B]" />
            <span className={lang === 'en' ? 'text-[#5CDD8B]' : 'text-zinc-500'}>EN</span>
            <span className="text-zinc-600">/</span>
            <span className={lang === 'tr' ? 'text-[#5CDD8B]' : 'text-zinc-500'}>TR</span>
          </button>

          {/* User Dropdown Button */}
          {currentUser && (
            <div className="relative" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                title={t('Kullanıcı Menüsü & Ayarlar', 'User Menu & Settings')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-semibold transition-colors ${
                  activeTab === 'settings' || userMenuOpen
                    ? 'bg-[#5CDD8B] border-[#5CDD8B] text-[#0E1117]'
                    : 'bg-[#0E1117] border-white/[0.08] hover:border-white/[0.18] text-[#F0F6FC]'
                }`}
              >
                <User
                  size={13}
                  className={
                    activeTab === 'settings' || userMenuOpen ? 'text-[#0E1117]' : 'text-[#5CDD8B]'
                  }
                />
                <span className="max-w-[96px] truncate">{currentUser.username}</span>
                <ChevronDown
                  size={13}
                  className={`transition-transform duration-150 ${
                    userMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded bg-[#161B22] border border-white/[0.08] p-1.5 z-50">
                  <div className="px-3 py-2 mb-1 border-b border-white/[0.08]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs text-[#F0F6FC] truncate">
                        {currentUser.username}
                      </span>
                      <span className="text-[10px] uppercase font-mono font-bold px-1.5 py-0.5 rounded bg-[#5CDD8B]/15 text-[#5CDD8B] border border-[#5CDD8B]/30 shrink-0">
                        {currentUser.role === 'owner'
                          ? 'Owner'
                          : currentUser.role === 'admin'
                            ? 'Admin'
                            : 'Viewer'}
                      </span>
                    </div>
                    {currentUser.email && (
                      <p className="text-[11px] text-[#8B949E] truncate mt-0.5">
                        {currentUser.email}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      openSettings('appearance');
                      setUserMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded text-xs font-semibold transition-colors ${
                      activeTab === 'settings'
                        ? 'bg-[#5CDD8B] text-[#0E1117]'
                        : 'text-zinc-300 hover:bg-white/[0.05] hover:text-white'
                    }`}
                  >
                    <Settings size={14} />
                    <span>{t('Ayarlar', 'Settings')}</span>
                  </button>

                  {currentUser.role === 'owner' && (
                    <button
                      type="button"
                      onClick={() => {
                        openSettings('nodes');
                        setUserMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded text-xs font-medium text-zinc-300 hover:bg-white/[0.05] hover:text-white transition-colors mt-0.5"
                    >
                      <Server size={14} />
                      <span>{t('Sunucular (Nodes)', 'Servers (Nodes)')}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      openSettings('users');
                      setUserMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded text-xs font-medium text-zinc-300 hover:bg-white/[0.05] hover:text-white transition-colors mt-0.5"
                  >
                    <Users size={14} />
                    <span>
                      {currentUser.role === 'owner'
                        ? t('Kullanıcı Yönetimi', 'User Management')
                        : t('Hesap & Şifre', 'Account & Password')}
                    </span>
                  </button>

                  <div className="mt-1 pt-1 border-t border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        logout();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded text-xs font-semibold text-[#DC3545] hover:bg-[#DC3545]/10 transition-colors"
                    >
                      <LogOut size={14} />
                      <span>{t('Çıkış Yap', 'Sign Out')}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {inlineCount === 0 && (
            <div className="relative md:hidden" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label="Menüyü Aç"
                className={`relative p-2 rounded border transition-colors ${
                  menuOpen
                    ? 'bg-[#5CDD8B] border-[#5CDD8B] text-[#0E1117]'
                    : 'bg-[#0E1117] border-white/[0.08] text-zinc-300'
                }`}
              >
                <MoreVertical size={17} />
                {activeAnomalies.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#DC3545] uk-pulse-dot" />
                )}
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded bg-[#161B22] border border-white/[0.08] p-2 z-50">
                  <div className="space-y-1">
                    {navItems.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => handleSelectTab(item.id)}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded text-xs font-semibold transition-colors ${
                            isActive
                              ? 'bg-[#5CDD8B] text-[#0E1117]'
                              : 'text-zinc-300 hover:bg-white/[0.05]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <Icon size={15} />
                            <span>{item.label}</span>
                          </span>
                          {item.id === 'alerts' && activeAnomalies.length > 0 && (
                            <span className="px-2 py-0.5 rounded bg-[#DC3545] text-white text-[10px] font-mono font-bold">
                              {activeAnomalies.length}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2 pt-2 border-t border-white/[0.08] px-3 py-1 flex items-center justify-between text-[11px]">
                    <span className="text-[#8B949E]">Docker:</span>
                    <span
                      className={`font-mono font-semibold ${
                        dockerStatus.connected ? 'text-[#5CDD8B]' : 'text-[#F59E0B]'
                      }`}
                    >
                      {dockerStatus.connected ? 'Connected' : 'Mock'}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
