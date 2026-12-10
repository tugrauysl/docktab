import { WebSocket } from 'ws';
import os from 'node:os';
import { dockerService } from './docker.service.js';

class AgentClient {
  constructor() {
    this.ws = null;
    this.pollTimer = null;
    this.reconnectTimer = null;
    this.pollIntervalMs = 2500; // 2.5 seconds
    this.reconnectIntervalMs = 5000; // 5 seconds auto-reconnect
    this.isConnecting = false;
    this.latestSnapshot = [];
  }

  buildMasterWsUrl(rawUrl, token) {
    let clean = String(rawUrl || '').trim();
    if (!clean) {
      clean = 'ws://localhost:3777/ws';
    }
    if (clean.startsWith('http://')) {
      clean = 'ws://' + clean.slice('http://'.length);
    } else if (clean.startsWith('https://')) {
      clean = 'wss://' + clean.slice('https://'.length);
    } else if (!clean.startsWith('ws://') && !clean.startsWith('wss://')) {
      clean = 'ws://' + clean;
    }

    try {
      const parsed = new URL(clean);
      if (!parsed.pathname || parsed.pathname === '/') {
        parsed.pathname = '/ws';
      }
      parsed.searchParams.set('role', 'agent');
      parsed.searchParams.set('token', token);
      return parsed.toString();
    } catch {
      const sep = clean.includes('?') ? '&' : '?';
      return `${clean}${sep}role=agent&token=${encodeURIComponent(token)}`;
    }
  }

  start() {
    const masterUrl = process.env.MASTER_URL || '';
    const agentToken = (process.env.AGENT_TOKEN || '').trim();

    console.log(`
  DockTab Agent Mode Started (MODE=agent)
  Hostname: ${os.hostname()} (${os.platform()})
  Master URL: ${masterUrl || '(Not Set - defaulting to ws://localhost:3777/ws)'}
  Agent Token: ${agentToken ? agentToken.substring(0, 10) + '...' : 'MISSING! Set AGENT_TOKEN env var'}
  HTTP / Web UI / Auth / SQLite: DISABLED (Lightweight Agent Mode)
    `);

    if (!agentToken) {
      console.error('[Agent] UYARI: AGENT_TOKEN ortam değişkeni tanımlanmamış! Master bağlantısı reddedilebilir.');
    }

    this.connect();
  }

  connect() {
    if (this.isConnecting) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.isConnecting = true;
    const masterUrl = process.env.MASTER_URL || 'ws://localhost:3777/ws';
    const agentToken = (process.env.AGENT_TOKEN || '').trim();
    const targetWsUrl = this.buildMasterWsUrl(masterUrl, agentToken);

    try {
      const ws = new WebSocket(targetWsUrl, {
        headers: {
          'x-agent-token': agentToken,
          'x-agent-hostname': os.hostname()
        },
        handshakeTimeout: 8000
      });

      this.ws = ws;

      ws.on('open', () => {
        this.isConnecting = false;
        console.log(`[Agent] Connected to master server (${masterUrl})`);
        if (this.reconnectTimer) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }

        // Send initial snapshot immediately
        this.collectAndSendSnapshot().catch((err) =>
          console.error('[Agent] İlk metrik gönderim hatası:', err.message)
        );

        // Start 2.5s periodic telemetry loop
        if (this.pollTimer) clearInterval(this.pollTimer);
        this.pollTimer = setInterval(() => {
          this.collectAndSendSnapshot().catch((err) =>
            console.error('[Agent] Metrik toplama hatası:', err.message)
          );
        }, this.pollIntervalMs);
      });

      ws.on('message', async (raw) => {
        try {
          const msg = JSON.parse(raw.toString());
          if (msg.type === 'RPC_REQUEST') {
            await this.handleRpcRequest(msg);
          } else if (msg.type === 'PING') {
            this.safeSend({ type: 'PONG', timestamp: Date.now() });
          }
        } catch (err) {
          console.error('[Agent] Gelen mesaj işleme hatası:', err.message);
        }
      });

      ws.on('close', (code, reason) => {
        this.isConnecting = false;
        if (this.pollTimer) {
          clearInterval(this.pollTimer);
          this.pollTimer = null;
        }
        const reasonStr = reason ? reason.toString() : '';
        console.warn(
          `[Agent] Master connection closed (Code: ${code}${reasonStr ? `, Reason: ${reasonStr}` : ''}). Reconnecting in 5 seconds...`
        );
        this.scheduleReconnect();
      });

      ws.on('error', (err) => {
        this.isConnecting = false;
        console.warn(`[Agent] Bağlantı hatası: ${err.message}`);
        try {
          ws.close();
        } catch {
          // ignore
        }
      });
    } catch (err) {
      this.isConnecting = false;
      console.error('[Agent] WebSocket başlatma hatası:', err.message);
      this.scheduleReconnect();
    }
  }

  scheduleReconnect() {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, this.reconnectIntervalMs);
  }

  safeSend(payload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload));
      } catch (err) {
        console.warn('[Agent] WS gönderim hatası:', err.message);
      }
    }
  }

  async collectAndSendSnapshot() {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    const rawContainers = await dockerService.listContainers(true);

    const timeoutPromise = (promise, ms = 2200) => {
      let timeoutId;
      const timeout = new Promise((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error('Stats timeout')), ms);
      });
      return Promise.race([promise, timeout]).finally(() => clearTimeout(timeoutId));
    };

    const snapshotPromises = rawContainers.map(async (c) => {
      const cId = c.Id || c.id || '';
      const cNames = c.Names || (c.name ? ['/' + c.name] : []);
      const name =
        cNames && cNames[0]
          ? cNames[0].replace('/', '')
          : cId
            ? cId.substring(0, 12)
            : 'container';
      const cState = (c.State || c.state || 'unknown').toLowerCase();
      const cStatus = c.Status || c.status || cState;
      const cImage = c.Image || c.image || '';
      const cLabels = c.Labels || c.labels || {};
      const cPorts = c.Ports || c.ports || [];

      let stats = {
        cpu_percent: 0,
        cpu_limit_percent: 100,
        memory_mb: 0,
        memory_limit_mb: 0,
        memory_percent: 0,
        net_rx_kb: 0,
        net_tx_kb: 0,
        timestamp: Date.now()
      };

      if (cState === 'running') {
        try {
          stats = await timeoutPromise(dockerService.getContainerStats(cId), 2200);
        } catch {
          const existing = (this.latestSnapshot || []).find((x) => x.id === cId);
          if (existing && existing.stats) {
            stats = existing.stats;
          }
        }
      }

      return {
        id: cId,
        Id: cId,
        name,
        Names: [name],
        image: cImage,
        Image: cImage,
        state: cState,
        State: cState,
        status: cStatus,
        Status: cStatus,
        Labels: cLabels,
        composeProject: cLabels['com.docker.compose.project'] || 'Default / Standalone',
        composeService: cLabels['com.docker.compose.service'] || name,
        ports: cPorts,
        Ports: cPorts,
        stats,
        isMock: c.isMock || false
      };
    });

    const settled = await Promise.allSettled(snapshotPromises);
    const containers = settled.filter((s) => s.status === 'fulfilled').map((s) => s.value);
    const hostStats = await dockerService.getHostStats(containers);
    const dockerStatus = dockerService.getStatus();

    this.latestSnapshot = containers;

    this.safeSend({
      type: 'AGENT_SNAPSHOT',
      payload: {
        timestamp: Date.now(),
        hostname: hostStats?.hostname || os.hostname(),
        containers,
        hostStats,
        dockerStatus
      }
    });
  }

  async handleRpcRequest(msg) {
    const { requestId, command, payload = {} } = msg;
    if (!requestId) return;

    try {
      if (command === 'CONTAINER_ACTION') {
        const { id, action } = payload;
        const result = await dockerService.containerAction(id, action);
        this.safeSend({
          type: 'RPC_RESPONSE',
          requestId,
          success: true,
          data: result
        });
        // Push fresh snapshot right after container state change
        setTimeout(() => {
          this.collectAndSendSnapshot().catch(() => {});
        }, 350);
      } else if (command === 'CONTAINER_LOGS') {
        const { id, tail = 150 } = payload;
        const logs = await dockerService.getContainerLogs(id, tail);
        this.safeSend({
          type: 'RPC_RESPONSE',
          requestId,
          success: true,
          data: { logs }
        });
      } else if (command === 'CONTAINER_STATS') {
        const { id } = payload;
        const stats = await dockerService.getContainerStats(id);
        this.safeSend({
          type: 'RPC_RESPONSE',
          requestId,
          success: true,
          data: stats
        });
      } else {
        this.safeSend({
          type: 'RPC_RESPONSE',
          requestId,
          success: false,
          error: `Bilinmeyen RPC komutu: ${command}`
        });
      }
    } catch (err) {
      this.safeSend({
        type: 'RPC_RESPONSE',
        requestId,
        success: false,
        error: err.message || 'Agent RPC işlem hatası'
      });
    }
  }
}

export const agentClient = new AgentClient();
export default agentClient;

