import 'dotenv/config';

const MODE = (process.env.MODE || 'master').toLowerCase().trim();

if (MODE === 'agent') {
  // ============================================================================
  // AGENT MODE (MODE=agent):
  // Do NOT start Frontend, HTTP server, Auth system, or SQLite database.
  // Only connect to local /var/run/docker.sock + os module and stream to MASTER_URL.
  // ============================================================================
  const { agentClient } = await import('./services/agent.client.js');
  agentClient.start();
} else {
  // ============================================================================
  // MASTER MODE (Default: MODE=master):
  // Full Control Plane, Web UI, SQLite DB, Auth, Agent Hub & Watchdog
  // ============================================================================
  const express = (await import('express')).default;
  const cors = (await import('cors')).default;
  const http = (await import('node:http')).default;
  const { WebSocketServer, WebSocket } = await import('ws');
  const path = (await import('node:path')).default;
  const fs = (await import('node:fs')).default;
  const { fileURLToPath } = await import('node:url');

  const { initDatabase } = await import('./db/database.js');
  const { authService } = await import('./services/auth.service.js');
  const { dockerService } = await import('./services/docker.service.js');
  const { metricsService } = await import('./services/metrics.service.js');
  const { agentHubService } = await import('./services/agentHub.service.js');

  const containersRouter = (await import('./routes/containers.js')).default;
  const nodesRouter = (await import('./routes/nodes.js')).default;
  const settingsRouter = (await import('./routes/settings.js')).default;
  const alertsRouter = (await import('./routes/alerts.js')).default;
  const authRouter = (await import('./routes/auth.js')).default;

  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);

  // Initialize SQLite DB
  initDatabase();

  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  app.use(cors());
  app.use(express.json());

  // Auth protection middleware
  app.use('/api', authService.middleware());

  // API Routers
  app.use('/api/auth', authRouter);
  app.use('/api/containers', containersRouter);
  app.use('/api/nodes', nodesRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/alerts', alertsRouter);

  // Health check
  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      mode: 'master',
      timestamp: Date.now(),
      docker: dockerService.getStatus()
    });
  });

  // Serve frontend static build if exists (for production single-container)
  const clientDistPath = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDistPath)) {
    app.use(
      express.static(clientDistPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html') || filePath.endsWith('.svg')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          }
        }
      })
    );
    app.get('*', (req, res) => {
      if (!req.path.startsWith('/api') && !req.path.startsWith('/ws')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.sendFile(path.join(clientDistPath, 'index.html'));
      }
    });
  }

  // Upgrade HTTP to WebSocket for both Browser UI (/ws) and Remote Agents (/ws or /ws/agent)
  server.on('upgrade', (req, socket, head) => {
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  // Browser UI WebSocket clients
  const clients = new Set();

  const broadcastToClients = (payload) => {
    const json = JSON.stringify(payload);
    for (const client of clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(json);
      }
    }
  };

  wss.on('connection', (ws, req) => {
    let reqUrl;
    try {
      reqUrl = new URL(req.url || '/ws', 'http://localhost');
    } catch {
      ws.close(4000, 'Bad Request');
      return;
    }

    const headerAgentToken = req.headers['x-agent-token'];
    const isAgentRole =
      Boolean(headerAgentToken) ||
      reqUrl.searchParams.get('role') === 'agent' ||
      reqUrl.pathname.startsWith('/ws/agent');

    // 1. Remote Agent WebSocket Tunnel Connection
    if (isAgentRole) {
      const agentToken = headerAgentToken || reqUrl.searchParams.get('token') || '';
      agentHubService.handleAgentConnection(ws, req, agentToken);
      return;
    }

    // 2. Browser UI Client Connection
    try {
      const wsToken = reqUrl.searchParams.get('token') || '';
      const verifiedUser = authService.verifyToken(wsToken);
      if (!verifiedUser) {
        ws.close(4001, 'Unauthorized');
        return;
      }
    } catch {
      ws.close(4001, 'Unauthorized');
      return;
    }

    clients.add(ws);
    console.log(`[WS] UI Client connected. Total active: ${clients.size}`);

    // Send immediate initial status, nodes list, and latest local snapshot
    ws.send(
      JSON.stringify({
        type: 'CONNECTED',
        payload: {
          dockerStatus: dockerService.getStatus(),
          nodes: agentHubService.getNodesListForUi()
        }
      })
    );

    if (metricsService.latestSnapshot && metricsService.latestSnapshot.length > 0) {
      ws.send(
        JSON.stringify({
          type: 'SNAPSHOT_UPDATE',
          payload: {
            nodeId: 'local',
            nodeStatus: 'online',
            timestamp: Date.now(),
            containers: metricsService.latestSnapshot,
            hostStats: metricsService.latestHostStats,
            dockerStatus: dockerService.getStatus()
          }
        })
      );
    }

    ws.on('message', async (message) => {
      try {
        const data = JSON.parse(message.toString());
        if (data.action === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' }));
        }
      } catch {
        // ignore invalid json
      }
    });

    ws.on('close', () => {
      clients.delete(ws);
      console.log(`[WS] UI Client disconnected. Total active: ${clients.size}`);
    });
  });

  // Hook WS broadcast to local metrics poller & multi-node agent hub
  metricsService.setWsBroadcaster((payload) => {
    broadcastToClients(payload);
    agentHubService.broadcastNodesList();
  });
  agentHubService.setUiBroadcaster(broadcastToClients);

  // Start local metrics poller & remote agent watchdog
  metricsService.start();
  agentHubService.startWatchdog();

  const PORT = process.env.PORT || 3777;
  server.listen(PORT, () => {
    console.log(`
  DockTab Master Server running on http://localhost:${PORT} (MODE=master)
  WebSocket Stream & Agent Hub on ws://localhost:${PORT}/ws
  Local Docker Daemon: ${dockerService.isMockMode ? 'MOCK / DEMO MODE (Daemon offline)' : 'CONNECTED'}
    `);
  });
}
