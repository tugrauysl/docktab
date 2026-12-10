import crypto from 'node:crypto';
import { WebSocket } from 'ws';
import { NodesDB, MetricsDB } from '../db/database.js';
import { dockerService } from './docker.service.js';
import { metricsService } from './metrics.service.js';
import { alertService } from './alert.service.js';
import { anomalyService } from './anomaly.service.js';

const HEARTBEAT_COUNT = 24;
const WATCHDOG_TIMEOUT_MS = 15000; // 15 seconds

class AgentHubService {
  constructor() {
    this.nodesState = new Map(); // nodeId -> { ws, status, lastSeen, hostname, containers, hostStats, dockerStatus, heartbeatHistory, offlineAlertSent }
    this.pendingRpcs = new Map(); // requestId -> { resolve, reject, timer, nodeId }
    this.uiBroadcaster = null;
    this.watchdogTimer = null;
  }

  setUiBroadcaster(fn) {
    this.uiBroadcaster = fn;
  }

  broadcastToUi(messageObj) {
    if (this.uiBroadcaster) {
      this.uiBroadcaster(messageObj);
    }
  }

  startWatchdog() {
    if (this.watchdogTimer) clearInterval(this.watchdogTimer);

    // Hydrate initial node states from SQLite
    try {
      const dbNodes = NodesDB.listAll();
      for (const n of dbNodes) {
        // On fresh master boot, nodes start offline until their agent connects (within 5s)
        NodesDB.updateStatus(n.id, 'offline');
        this.nodesState.set(n.id, {
          ws: null,
          status: 'offline',
          lastSeen: Number(n.last_seen) || 0,
          hostname: n.hostname || '',
          containers: [],
          hostStats: null,
          dockerStatus: { connected: false, isMockMode: false },
          heartbeatHistory: new Map(),
          offlineAlertSent: false,
          hasConnectedInSession: false
        });
      }
    } catch (err) {
      console.error('[AgentHub] Node listesi yükleme hatası:', err.message);
    }

    // Check every 3 seconds for agents that haven't sent data for 15 seconds
    this.watchdogTimer = setInterval(() => {
      this.runWatchdogCheck().catch((err) =>
        console.error('[AgentHub] Watchdog kontrol hatası:', err.message)
      );
    }, 3000);
  }

  async runWatchdogCheck() {
    const now = Date.now();
    const dbNodes = NodesDB.listAll();
    let changed = false;

    for (const node of dbNodes) {
      const state = this.nodesState.get(node.id);
      if (!state) continue;

      // Send lightweight ping to open agent sockets so NAT/proxies keep tunnel alive
      if (state.ws && state.ws.readyState === WebSocket.OPEN) {
        try {
          state.ws.send(JSON.stringify({ type: 'PING', timestamp: now }));
        } catch {
          // ignore
        }
      }

      const elapsed = now - (state.lastSeen || 0);
      if (state.hasConnectedInSession && elapsed > WATCHDOG_TIMEOUT_MS && !state.offlineAlertSent) {
        state.status = 'offline';
        state.offlineAlertSent = true;
        changed = true;

        NodesDB.updateStatus(node.id, 'offline', state.lastSeen, state.hostname);

        if (state.ws) {
          try {
            state.ws.terminate();
          } catch {
            // ignore
          }
          state.ws = null;
        }

        const isTr = alertService.getNotificationLang() === 'tr';
        const alertTitle = isTr
          ? `[${node.name}] ile bağlantı kesildi`
          : `[${node.name}] Connection Lost`;
        const alertMsg = isTr
          ? `[${node.name}] ile bağlantı kesildi. Sunucu çökmüş veya ağ bağlantısı kopmuş olabilir.`
          : `[${node.name}] connection lost. The server may have crashed or lost network connectivity.`;

        console.warn(`[Watchdog] ${alertMsg}`);

        await alertService.dispatchAlert(
          `node_${node.id}`,
          node.name,
          alertTitle,
          alertMsg,
          'critical',
          'all',
          {
            cpu: state.hostStats
              ? isTr
                ? `%${Number(state.hostStats.cpu_percent || 0).toFixed(1)}`
                : `${Number(state.hostStats.cpu_percent || 0).toFixed(1)}%`
              : '-',
            memory: state.hostStats ? `${Number(state.hostStats.memory_mb || 0).toFixed(0)} MB` : '-',
            status: 'OFFLINE',
            project: 'Multi-Node Watchdog'
          }
        );
      }
    }

    if (changed) {
      this.broadcastNodesList();
    }
  }

  getNodesListForUi() {
    const localDocker = dockerService.getStatus();
    const localContainers = metricsService.latestSnapshot || [];
    const localHost = metricsService.latestHostStats || null;

    const localNode = {
      id: 'local',
      name: 'Local (Master)',
      isLocal: true,
      status: 'online',
      hostname: localHost?.hostname || 'local-master',
      last_seen: Date.now(),
      containersCount: localContainers.length,
      runningCount: localContainers.filter(
        (c) => (c.state || c.State || '').toLowerCase() === 'running'
      ).length,
      cpuPercent: localHost?.cpu_percent || 0,
      memoryMb: localHost?.memory_mb || 0,
      memoryTotalMb: localHost?.memory_total_mb || 0,
      dockerConnected: localDocker.connected
    };

    const dbNodes = NodesDB.listAll();
    const remoteNodes = dbNodes.map((n) => {
      const state = this.nodesState.get(n.id);
      const isOnline =
        state &&
        state.status === 'online' &&
        Date.now() - (state.lastSeen || 0) <= WATCHDOG_TIMEOUT_MS;
      const cList = state?.containers || [];
      return {
        id: n.id,
        name: n.name,
        isLocal: false,
        status: isOnline ? 'online' : 'offline',
        hostname: state?.hostname || n.hostname || '',
        last_seen: state?.lastSeen || n.last_seen || 0,
        created_at: n.created_at,
        token: n.token,
        containersCount: cList.length,
        runningCount: cList.filter(
          (c) => (c.state || c.State || '').toLowerCase() === 'running'
        ).length,
        cpuPercent: state?.hostStats?.cpu_percent || 0,
        memoryMb: state?.hostStats?.memory_mb || 0,
        memoryTotalMb: state?.hostStats?.memory_total_mb || 0,
        dockerConnected: Boolean(state?.dockerStatus?.connected)
      };
    });

    return [localNode, ...remoteNodes];
  }

  broadcastNodesList() {
    this.broadcastToUi({
      type: 'NODES_UPDATE',
      payload: {
        nodes: this.getNodesListForUi()
      }
    });
  }

  createNode(name) {
    const id = 'node_' + crypto.randomBytes(6).toString('hex');
    const token = 'dt_agent_' + crypto.randomBytes(20).toString('hex');
    const created = NodesDB.create({ id, name, token });

    this.nodesState.set(id, {
      ws: null,
      status: 'offline',
      lastSeen: 0,
      hostname: '',
      containers: [],
      hostStats: null,
      dockerStatus: { connected: false, isMockMode: false },
      heartbeatHistory: new Map(),
      offlineAlertSent: false,
      hasConnectedInSession: false
    });

    this.broadcastNodesList();
    return created;
  }

  deleteNode(id) {
    if (!id || id === 'local') {
      throw new Error('Varsayılan Local (Ana Sunucu) silinemez.');
    }
    const state = this.nodesState.get(id);
    if (state?.ws) {
      try {
        state.ws.close(4004, 'Node deleted');
      } catch {
        // ignore
      }
    }
    this.nodesState.delete(id);
    const deleted = NodesDB.deleteById(id);
    this.broadcastNodesList();
    return deleted;
  }

  async handleAgentConnection(ws, req, rawToken) {
    const token = String(rawToken || '').trim();
    const node = NodesDB.findByToken(token);

    if (!node) {
      console.warn('[AgentHub] Invalid AGENT_TOKEN rejected.');
      ws.close(4003, 'Invalid AGENT_TOKEN');
      return;
    }

    const now = Date.now();
    const headerHostname = req.headers['x-agent-hostname'] || node.hostname || '';
    let state = this.nodesState.get(node.id);

    if (!state) {
      state = {
        ws: null,
        status: 'offline',
        lastSeen: Number(node.last_seen) || 0,
        hostname: headerHostname,
        containers: [],
        hostStats: null,
        dockerStatus: { connected: true, isMockMode: false },
        heartbeatHistory: new Map(),
        offlineAlertSent: false,
        hasConnectedInSession: false
      };
      this.nodesState.set(node.id, state);
    }

    // Close older socket for same node if any
    if (state.ws && state.ws !== ws) {
      try {
        state.ws.terminate();
      } catch {
        // ignore
      }
    }

    const wasOfflineWithAlert = state.offlineAlertSent;

    state.ws = ws;
    state.status = 'online';
    state.lastSeen = now;
    state.offlineAlertSent = false;
    state.hasConnectedInSession = true;
    if (headerHostname) state.hostname = String(headerHostname);

    NodesDB.updateStatus(node.id, 'online', now, state.hostname);
    console.log(`[AgentHub] Agent connected: ${node.name} (${node.id})`);

    this.broadcastNodesList();

    // If this node was previously marked offline by Watchdog, send recovery notification
    if (wasOfflineWithAlert) {
      const isTr = alertService.getNotificationLang() === 'tr';
      const recoveryTitle = isTr
        ? `[${node.name}] tekrar çevrimiçi`
        : `[${node.name}] Back Online`;
      const recoveryMsg = isTr
        ? `[${node.name}] tekrar çevrimiçi. Ajan bağlantısı ve canlı metrik akışı yeniden sağlandı.`
        : `[${node.name}] is back online. Agent connection and live metrics stream have been restored.`;
      alertService
        .dispatchAlert(`node_${node.id}`, node.name, recoveryTitle, recoveryMsg, 'info', 'all', {
          status: 'ONLINE',
          project: 'Multi-Node Watchdog'
        })
        .catch(() => {});
    }

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        state.lastSeen = Date.now();

        if (state.status !== 'online') {
          state.status = 'online';
          state.offlineAlertSent = false;
          NodesDB.updateStatus(node.id, 'online', state.lastSeen, state.hostname);
          this.broadcastNodesList();
        }

        if (msg.type === 'AGENT_SNAPSHOT' && msg.payload) {
          await this.processAgentSnapshot(node, state, msg.payload);
        } else if (msg.type === 'RPC_RESPONSE' && msg.requestId) {
          this.resolveRpc(msg);
        }
      } catch (err) {
        console.error(`[AgentHub] Mesaj işleme hatası (${node.name}):`, err.message);
      }
    });

    ws.on('close', () => {
      if (state.ws === ws) {
        state.ws = null;
      }
      console.log(`[AgentHub] Ajan soketi kapandı: ${node.name}. Watchdog (15s) izliyor...`);
    });

    ws.on('error', () => {
      // Handled by close/watchdog
    });
  }

  async processAgentSnapshot(node, state, payload) {
    const now = Date.now();
    const rawContainers = Array.isArray(payload.containers) ? payload.containers : [];
    const hostStats = payload.hostStats || null;
    const dockerStatus = payload.dockerStatus || { connected: true, isMockMode: false };

    if (payload.hostname || hostStats?.hostname) {
      state.hostname = payload.hostname || hostStats.hostname;
    }

    state.hostStats = hostStats;
    state.dockerStatus = dockerStatus;
    state.lastSeen = now;
    NodesDB.updateStatus(node.id, 'online', now, state.hostname);

    const enrichedContainers = [];

    for (const item of rawContainers) {
      const cleanItem = { ...item, nodeId: node.id, nodeName: node.name };
      const st = { ...(cleanItem.stats || {}) };

      if (hostStats?.memory_total_mb > 0) {
        if (!st.memory_limit_mb || st.memory_limit_mb > hostStats.memory_total_mb) {
          st.memory_limit_mb = hostStats.memory_total_mb;
        }
        st.has_custom_memory_limit = st.memory_limit_mb < hostStats.memory_total_mb * 0.97;
        if (st.memory_limit_mb > 0 && st.memory_mb > 0) {
          st.memory_percent = +Math.min(100, (st.memory_mb / st.memory_limit_mb) * 100).toFixed(1);
        }
      }

      cleanItem.stats = st;

      // Network anomaly & alert rule checks for remote container
      let anomaly = { isAnomaly: false };
      if (cleanItem.state === 'running') {
        const extraInfo = {
          cpu: `%${Number(st.cpu_percent || 0).toFixed(1)}`,
          memory: `${Number(st.memory_mb || 0).toFixed(0)} MB (%${Number(st.memory_percent || 0).toFixed(1)})`,
          status: cleanItem.status,
          project: `${node.name} / ${cleanItem.composeProject || 'Default'}`
        };
        anomaly = anomalyService.analyze(
          `${node.id}:${cleanItem.id}`,
          `${node.name}/${cleanItem.name}`,
          st.net_rx_kb,
          st.net_tx_kb,
          extraInfo
        );
      }

      // Check state-transition (Start/Stop/5h-Cooldown) & resource threshold rules with nodeId + containerId isolation
      await alertService.checkContainerRules(
        {
          Id: cleanItem.id,
          Names: [cleanItem.name],
          State: cleanItem.state,
          Status: cleanItem.status,
          Labels: cleanItem.Labels || {}
        },
        st,
        { nodeId: node.id, nodeName: node.name }
      );

      cleanItem.anomaly = anomaly;

      // 24-point Uptime Kuma style heartbeat buffer per container on this node
      let hbList = state.heartbeatHistory.get(cleanItem.id);
      if (!hbList) {
        hbList = [];
        const fallbackState =
          cleanItem.state === 'running'
            ? 'up'
            : cleanItem.state === 'paused'
              ? 'paused'
              : 'down';
        for (let i = HEARTBEAT_COUNT - 1; i >= 1; i--) {
          hbList.push({
            t: now - i * 3000,
            s: fallbackState,
            cpu: cleanItem.state === 'running' ? Number(st.cpu_percent || 0) : 0,
            mem: cleanItem.state === 'running' ? Number(st.memory_mb || 0) : 0,
            memPct: cleanItem.state === 'running' ? Number(st.memory_percent || 0) : 0
          });
        }
      }

      const currentBeatStatus =
        cleanItem.state !== 'running'
          ? cleanItem.state === 'paused'
            ? 'paused'
            : 'down'
          : cleanItem.anomaly?.isAnomaly || st.cpu_percent > 90 || st.memory_percent > 90
            ? 'critical'
            : st.cpu_percent > 70 || st.memory_percent > 75
              ? 'warning'
              : 'up';

      hbList.push({
        t: st.timestamp || now,
        s: currentBeatStatus,
        cpu: Number(st.cpu_percent || 0),
        mem: Number(st.memory_mb || 0),
        memPct: Number(st.memory_percent || 0)
      });

      if (hbList.length > HEARTBEAT_COUNT) {
        hbList.splice(0, hbList.length - HEARTBEAT_COUNT);
      }
      state.heartbeatHistory.set(cleanItem.id, hbList);
      cleanItem.heartbeats = [...hbList];

      // Persist to SQLite container_metrics so historical charts work for remote containers
      if (cleanItem.state === 'running') {
        try {
          MetricsDB.insert({
            node_id: node.id,
            container_id: cleanItem.id,
            container_name: cleanItem.name,
            cpu_percent: st.cpu_percent,
            cpu_limit_percent: st.cpu_limit_percent ?? 100,
            memory_mb: st.memory_mb,
            memory_limit_mb: st.memory_limit_mb || hostStats?.memory_total_mb || 0,
            memory_percent: st.memory_percent,
            net_rx_kb: st.net_rx_kb,
            net_tx_kb: st.net_tx_kb,
            host_cpu_percent: hostStats?.cpu_percent || 0,
            host_memory_mb: hostStats?.memory_mb || 0,
            host_memory_total_mb: hostStats?.memory_total_mb || 0,
            host_net_rx_kb: hostStats?.net_rx_kb || 0,
            host_net_tx_kb: hostStats?.net_tx_kb || 0,
            timestamp: st.timestamp || now
          });
        } catch {
          // ignore DB insert errors
        }
      }

      enrichedContainers.push(cleanItem);
    }

    // Mark this remote node as initialized after its first baseline snapshot
    alertService.markNodeInitialized(node.id);

    state.containers = enrichedContainers;

    // Broadcast live snapshot for this node to connected UI clients
    this.broadcastToUi({
      type: 'SNAPSHOT_UPDATE',
      payload: {
        nodeId: node.id,
        nodeName: node.name,
        nodeStatus: 'online',
        timestamp: now,
        containers: enrichedContainers,
        hostStats,
        dockerStatus
      }
    });

    this.broadcastNodesList();
  }

  getNodeSnapshot(nodeId) {
    const dbNode = NodesDB.findById(nodeId);
    if (!dbNode) {
      throw new Error('Sunucu (Node) bulunamadı.');
    }
    const state = this.nodesState.get(nodeId);
    const isOnline =
      state &&
      state.status === 'online' &&
      Date.now() - (state.lastSeen || 0) <= WATCHDOG_TIMEOUT_MS;

    return {
      nodeId: dbNode.id,
      nodeName: dbNode.name,
      nodeStatus: isOnline ? 'online' : 'offline',
      containers: state?.containers || [],
      hostStats: state?.hostStats || null,
      dockerStatus: state?.dockerStatus || {
        connected: false,
        isMockMode: false,
        error: isOnline ? null : 'Uzak ajan (Agent) çevrimdışı'
      }
    };
  }

  sendRpc(nodeId, command, payload = {}, timeoutMs = 12000) {
    const state = this.nodesState.get(nodeId);
    if (!state || !state.ws || state.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(
        new Error('Seçili uzak sunucu (Agent) şu anda çevrimdışı veya bağlantısı kopuk.')
      );
    }

    const requestId = crypto.randomUUID();

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingRpcs.delete(requestId);
        reject(new Error('Uzak sunucu (Agent) yanıt zaman aşımına uğradı.'));
      }, timeoutMs);

      this.pendingRpcs.set(requestId, { resolve, reject, timer, nodeId });

      try {
        state.ws.send(
          JSON.stringify({
            type: 'RPC_REQUEST',
            requestId,
            command,
            payload
          })
        );
      } catch (err) {
        clearTimeout(timer);
        this.pendingRpcs.delete(requestId);
        reject(err);
      }
    });
  }

  resolveRpc(msg) {
    const pending = this.pendingRpcs.get(msg.requestId);
    if (!pending) return;

    clearTimeout(pending.timer);
    this.pendingRpcs.delete(msg.requestId);

    if (msg.success) {
      pending.resolve(msg.data);
    } else {
      pending.reject(new Error(msg.error || 'Uzak sunucuda işlem başarısız oldu.'));
    }
  }
}

export const agentHubService = new AgentHubService();
export default agentHubService;

