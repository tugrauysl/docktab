import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import { applyDomTranslation, translateText } from '../utils/i18n';

const DockContext = createContext(null);

const DEFAULT_LOCAL_NODE = {
  id: 'local',
  name: 'Local (Master)',
  isLocal: true,
  status: 'online',
  hostname: 'local-master',
  containersCount: 0,
  runningCount: 0
};

export const DockProvider = ({ children }) => {
  const [containers, setContainers] = useState([]);
  const [hostStats, setHostStats] = useState(null);
  const [dockerStatus, setDockerStatus] = useState({ connected: false, isMockMode: false });
  const [wsConnected, setWsConnected] = useState(false);

  // Multi-Node State
  const [nodes, setNodes] = useState([DEFAULT_LOCAL_NODE]);
  const [selectedNodeId, setSelectedNodeIdState] = useState(
    () => localStorage.getItem('docktab_selected_node') || 'local'
  );
  const selectedNodeIdRef = useRef(selectedNodeId);

  useEffect(() => {
    selectedNodeIdRef.current = selectedNodeId;
    localStorage.setItem('docktab_selected_node', selectedNodeId || 'local');
  }, [selectedNodeId]);

  const selectedNode =
    nodes.find((n) => n.id === selectedNodeId) ||
    nodes.find((n) => n.id === 'local') ||
    DEFAULT_LOCAL_NODE;

  // Language State: Default to 'en' (English) on first install
  const [lang, setLangState] = useState(() => (localStorage.getItem('docktab_lang') === 'tr' ? 'tr' : 'en'));

  const setLang = useCallback((nextLang) => {
    const clean = nextLang === 'tr' ? 'tr' : 'en';
    localStorage.setItem('docktab_lang', clean);
    setLangState(clean);
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => {
      const next = prev === 'en' ? 'tr' : 'en';
      localStorage.setItem('docktab_lang', next);
      return next;
    });
  }, []);

  const t = useCallback(
    (trText, enText) => (lang === 'en' ? enText || translateText(trText, 'en') : trText),
    [lang]
  );

  // Auth & Setup Wizard State
  const [token, setToken] = useState(() => localStorage.getItem('docktab_token') || '');
  const [authLoading, setAuthLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [cliResetCommand, setCliResetCommand] = useState('docker exec -it docktab npm run reset-password');

  const [activeTab, setActiveTab] = useState('dashboard'); // dashboard, stacks, metrics, logs, alerts, settings
  const [settingsSection, setSettingsSection] = useState('appearance'); // appearance, nodes, timezone, users, notifications, system
  const [selectedContainerId, setSelectedContainerId] = useState(null);
  const [toast, setToast] = useState(null);

  // Appearance state (persisted immediately in localStorage + synced to SQLite)
  const [appearance, setAppearanceState] = useState(() => ({
    theme: localStorage.getItem('docktab_theme') || 'midnight',
    accent: localStorage.getItem('docktab_accent') || 'blue',
    density: localStorage.getItem('docktab_density') || 'comfortable'
  }));

  // Timezone state
  const [timezones, setTimezonesState] = useState(() => ({
    displayTimezone: localStorage.getItem('docktab_display_tz') || 'auto',
    serverTimezone: localStorage.getItem('docktab_server_tz') || 'Europe/Istanbul',
    detectedOsTimezone: 'UTC'
  }));

  const wsRef = useRef(null);
  const reconnectTimeoutRef = useRef(null);

  // Apply appearance attributes to <html> element immediately
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', appearance.theme || 'midnight');
    root.setAttribute('data-accent', appearance.accent || 'blue');
    root.setAttribute('data-density', appearance.density || 'comfortable');
    localStorage.setItem('docktab_theme', appearance.theme || 'midnight');
    localStorage.setItem('docktab_accent', appearance.accent || 'blue');
    localStorage.setItem('docktab_density', appearance.density || 'comfortable');
  }, [appearance]);

  // Persist timezone choices locally
  useEffect(() => {
    localStorage.setItem('docktab_display_tz', timezones.displayTimezone || 'auto');
    localStorage.setItem('docktab_server_tz', timezones.serverTimezone || 'Europe/Istanbul');
  }, [timezones.displayTimezone, timezones.serverTimezone]);

  // Sync Axios Authorization header synchronously whenever token changes
  useEffect(() => {
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      localStorage.setItem('docktab_token', token);
    } else {
      delete axios.defaults.headers.common['Authorization'];
      localStorage.removeItem('docktab_token');
    }
  }, [token]);

  // Apply language to <html> and keep DOM text nodes synchronized
  useEffect(() => {
    document.documentElement.lang = lang;
    applyDomTranslation(document.body, lang);

    let rafId = null;
    const observer = new MutationObserver(() => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        applyDomTranslation(document.body, lang);
      });
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [lang]);

  // Show toast notification
  const showToast = useCallback((message, type = 'info') => {
    const localized = translateText(message, lang);
    setToast({ message: localized, type, id: Date.now() });
    setTimeout(() => {
      setToast((curr) => (curr?.message === localized ? null : curr));
    }, 4000);
  }, [lang]);

  // Navigate to a specific section inside Settings
  const openSettings = useCallback((section = 'appearance') => {
    setSettingsSection(section);
    setActiveTab('settings');
  }, []);

  // Check Auth & Setup Wizard Status
  const checkAuthStatus = useCallback(async (overrideToken = undefined) => {
    const activeToken = overrideToken !== undefined ? overrideToken : token;
    try {
      const headers = activeToken ? { Authorization: `Bearer ${activeToken}` } : {};
      const res = await axios.get('/api/auth/status', { headers });
      const data = res.data || {};

      setSetupRequired(Boolean(data.setupRequired));
      setSmtpConfigured(Boolean(data.smtpConfigured));
      if (data.cliResetCommand) setCliResetCommand(data.cliResetCommand);

      if (data.authenticated && data.user) {
        setAuthenticated(true);
        setCurrentUser(data.user);
      } else {
        setAuthenticated(false);
        setCurrentUser(null);
        if (activeToken) {
          setToken('');
        }
      }
    } catch (err) {
      console.warn('Auth status check failed:', err.message);
    } finally {
      setAuthLoading(false);
    }
  }, [token]);

  // Load UI & timezone preferences from backend SQLite
  const fetchGlobalSettings = useCallback(async () => {
    try {
      const res = await axios.get('/api/settings');
      const data = res.data || {};
      setAppearanceState(prev => ({
        theme: data.appearance_theme || prev.theme || 'midnight',
        accent: data.appearance_accent || prev.accent || 'blue',
        density: data.appearance_density || prev.density || 'comfortable'
      }));
      setTimezonesState(prev => ({
        displayTimezone: data.display_timezone || prev.displayTimezone || 'auto',
        serverTimezone: data.server_timezone || prev.serverTimezone || 'Europe/Istanbul',
        detectedOsTimezone: data._serverTimeInfo?.detectedOsTimezone || prev.detectedOsTimezone || 'UTC'
      }));
    } catch {
      // Ignore if not authenticated yet
    }
  }, []);

  // Fetch registered nodes (Local + Remote Agents)
  const fetchNodes = useCallback(async () => {
    try {
      const res = await axios.get('/api/nodes');
      const list = res.data?.nodes;
      if (Array.isArray(list) && list.length > 0) {
        setNodes(list);
        if (!list.some((n) => n.id === selectedNodeIdRef.current)) {
          setSelectedNodeIdState('local');
        }
      }
    } catch {
      // Ignore if not authenticated yet
    }
  }, []);

  // REST container snapshot fetch for the currently selected node
  const fetchContainers = useCallback(async (overrideNodeId = undefined) => {
    const targetNodeId = overrideNodeId || selectedNodeIdRef.current || 'local';
    try {
      const res = await axios.get(`/api/containers?nodeId=${encodeURIComponent(targetNodeId)}`);
      // Ensure we only apply if still on the same node
      if (targetNodeId === (overrideNodeId || selectedNodeIdRef.current || 'local')) {
        setContainers(res.data.containers || []);
        setHostStats(res.data.hostStats || null);
        setDockerStatus(res.data.dockerStatus || {});
      }
    } catch (err) {
      if (err.response?.status === 401) {
        setAuthenticated(false);
        setCurrentUser(null);
        if (err.response?.data?.setupRequired) {
          setSetupRequired(true);
        }
      } else if (err.response?.status === 500 && targetNodeId !== 'local') {
        // If remote node was deleted or not found, fallback to local
        setSelectedNodeIdState('local');
      }
    }
  }, []);

  // Switch active node in Navbar switcher
  const selectNode = useCallback(
    (nodeId) => {
      const cleanId = nodeId || 'local';
      selectedNodeIdRef.current = cleanId;
      setSelectedNodeIdState(cleanId);
      fetchContainers(cleanId);
    },
    [fetchContainers]
  );

  // Create a new remote node (Admin only)
  const createNode = useCallback(
    async (name) => {
      try {
        const res = await axios.post('/api/nodes', { name });
        if (Array.isArray(res.data?.nodes)) {
          setNodes(res.data.nodes);
        } else {
          fetchNodes();
        }
        showToast(t('Yeni sunucu oluşturuldu! Kurulum komutunu kopyalayabilirsiniz.', 'New node created! Copy the install command below.'), 'success');
        return { success: true, node: res.data?.node };
      } catch (err) {
        const msg = err.response?.data?.error || err.message;
        showToast(msg, 'error');
        return { success: false, error: msg };
      }
    },
    [fetchNodes, showToast, t]
  );

  // Delete a remote node (Admin only)
  const deleteNode = useCallback(
    async (nodeId) => {
      try {
        const res = await axios.delete(`/api/nodes/${encodeURIComponent(nodeId)}`);
        if (Array.isArray(res.data?.nodes)) {
          setNodes(res.data.nodes);
        } else {
          fetchNodes();
        }
        if (selectedNodeIdRef.current === nodeId) {
          selectNode('local');
        }
        showToast(t('Sunucu silindi.', 'Server node deleted.'), 'info');
        return { success: true };
      } catch (err) {
        const msg = err.response?.data?.error || err.message;
        showToast(msg, 'error');
        return { success: false, error: msg };
      }
    },
    [fetchNodes, selectNode, showToast, t]
  );

  const updateAppearance = async (partial) => {
    const next = { ...appearance, ...partial };
    setAppearanceState(next);
    if (authenticated) {
      try {
        await axios.post('/api/settings', {
          appearance_theme: next.theme,
          appearance_accent: next.accent,
          appearance_density: next.density
        });
      } catch {
        // Stored locally in localStorage regardless
      }
    }
  };

  const updateTimezones = async (partial) => {
    const next = { ...timezones, ...partial };
    setTimezonesState(next);
    if (authenticated) {
      try {
        const payload = { display_timezone: next.displayTimezone };
        if (currentUser?.role === 'admin') {
          payload.server_timezone = next.serverTimezone;
        }
        await axios.post('/api/settings', payload);
      } catch {
        // Handled gracefully
      }
    }
  };

  // Connect authenticated WebSocket
  const connectWebSocket = useCallback(() => {
    if (!token || !authenticated) return;
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.port === '5173' ? 'localhost:3777' : window.location.host;
    const wsUrl = `${protocol}//${host}/ws?token=${encodeURIComponent(token)}`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsConnected(true);
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'SNAPSHOT_UPDATE') {
          const incomingNodeId = msg.payload?.nodeId || 'local';
          const activeNodeId = selectedNodeIdRef.current || 'local';
          if (incomingNodeId === activeNodeId) {
            setContainers(msg.payload.containers || []);
            if (msg.payload.hostStats !== undefined) setHostStats(msg.payload.hostStats);
            setDockerStatus(msg.payload.dockerStatus || {});
          }
        } else if (msg.type === 'NODES_UPDATE') {
          if (Array.isArray(msg.payload?.nodes)) {
            setNodes(msg.payload.nodes);
          }
        } else if (msg.type === 'CONNECTED') {
          if (Array.isArray(msg.payload?.nodes)) {
            setNodes(msg.payload.nodes);
          }
          if ((selectedNodeIdRef.current || 'local') === 'local') {
            setDockerStatus(msg.payload.dockerStatus || {});
          }
        }
      } catch (e) {
        console.error('[WS] Parse error:', e);
      }
    };

    ws.onclose = (ev) => {
      setWsConnected(false);
      if (ev.code !== 4001 && authenticated) {
        reconnectTimeoutRef.current = setTimeout(connectWebSocket, 3000);
      }
    };

    ws.onerror = () => {
      ws.close();
    };
  }, [token, authenticated]);

  // Initial auth check on app mount
  useEffect(() => {
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    }
    checkAuthStatus(token);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Start live polling & WS only when authenticated
  useEffect(() => {
    if (!authenticated || !token) {
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      return;
    }

    axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    fetchGlobalSettings();
    fetchNodes();
    fetchContainers();
    connectWebSocket();

    const autoPollTimer = setInterval(() => {
      fetchContainers();
      fetchNodes();
    }, 3000);

    return () => {
      clearInterval(autoPollTimer);
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [authenticated, token, fetchContainers, fetchNodes, fetchGlobalSettings, connectWebSocket]);

  // Container Action (Start, Stop, Restart, Pause, Unpause) - supports Local & Remote RPC
  const performAction = async (id, action) => {
    const activeNodeId = selectedNodeIdRef.current || 'local';
    try {
      setContainers(prev => prev.map(c => {
        if (c.id === id) {
          if (action === 'start') return { ...c, state: 'running', status: 'Starting...' };
          if (action === 'stop') return { ...c, state: 'exited', status: 'Stopping...' };
          if (action === 'restart') return { ...c, status: 'Restarting...' };
        }
        return c;
      }));

      const res = await axios.post(`/api/containers/${id}/action`, {
        action,
        nodeId: activeNodeId
      });
      showToast(`${res.data.message || action + ' işlemi tamamlandı'}`, 'success');
      setTimeout(() => fetchContainers(activeNodeId), 600);
    } catch (err) {
      showToast(`Hata: ${err.response?.data?.error || err.message}`, 'error');
      fetchContainers(activeNodeId);
    }
  };

  // First-Run Setup Wizard: Create Initial Admin & Permanently Close Public Registration
  const setupFirstAdmin = async ({ username, email, password }) => {
    try {
      const res = await axios.post('/api/auth/setup', { username, email, password });
      const newToken = res.data.token;
      axios.defaults.headers.common['Authorization'] = `Bearer ${newToken}`;
      localStorage.setItem('docktab_token', newToken);
      setToken(newToken);
      setCurrentUser(res.data.user);
      setSetupRequired(false);
      setAuthenticated(true);
      showToast('İlk yönetici hesabı oluşturuldu! Genel kayıt kapatıldı.', 'success');
      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: err.response?.data?.error || 'Kurulum başarısız oldu.'
      };
    }
  };

  // Login with username + password
  const login = async ({ username, password }) => {
    try {
      const res = await axios.post('/api/auth/login', { username, password });
      const newToken = res.data.token;
      axios.defaults.headers.common['Authorization'] = `Bearer ${newToken}`;
      localStorage.setItem('docktab_token', newToken);
      setToken(newToken);
      setCurrentUser(res.data.user);
      setSetupRequired(false);
      setAuthenticated(true);
      showToast(`Hoş geldin, ${res.data.user?.username || username}!`, 'success');
      return { success: true };
    } catch (err) {
      if (err.response?.data?.setupRequired) {
        setSetupRequired(true);
      }
      return {
        success: false,
        error: err.response?.data?.error || 'Giriş başarısız'
      };
    }
  };

  const logout = () => {
    setToken('');
    setAuthenticated(false);
    setCurrentUser(null);
    setContainers([]);
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    showToast('Oturum kapatıldı.', 'info');
  };

  return (
    <DockContext.Provider
      value={{
        lang,
        setLang,
        toggleLang,
        t,
        nodes,
        selectedNodeId,
        selectedNode,
        selectNode,
        fetchNodes,
        createNode,
        deleteNode,
        containers,
        hostStats,
        dockerStatus,
        wsConnected,
        token,
        authLoading,
        setupRequired,
        authenticated,
        currentUser,
        smtpConfigured,
        cliResetCommand,
        checkAuthStatus,
        activeTab,
        setActiveTab,
        settingsSection,
        setSettingsSection,
        openSettings,
        appearance,
        updateAppearance,
        timezones,
        updateTimezones,
        fetchGlobalSettings,
        selectedContainerId,
        setSelectedContainerId,
        toast,
        showToast,
        performAction,
        setupFirstAdmin,
        login,
        logout,
        refreshData: () => fetchContainers(selectedNodeIdRef.current)
      }}
    >
      {children}
    </DockContext.Provider>
  );
};

export const useDock = () => useContext(DockContext);
