import express from 'express';
import { dockerService } from '../services/docker.service.js';
import { metricsService } from '../services/metrics.service.js';
import { agentHubService } from '../services/agentHub.service.js';
import { authService } from '../services/auth.service.js';
import { MetricsDB } from '../db/database.js';

const router = express.Router();

// List all containers for the selected node (default: 'local')
router.get('/', async (req, res) => {
  try {
    const nodeId = String(req.query.nodeId || 'local').trim();

    if (!nodeId || nodeId === 'local') {
      const containers = await metricsService.getLatestSnapshot();
      const hostStats = await metricsService.getLatestHostStats();
      return res.json({
        nodeId: 'local',
        nodeStatus: 'online',
        containers,
        hostStats,
        dockerStatus: dockerService.getStatus()
      });
    }

    const remoteSnapshot = agentHubService.getNodeSnapshot(nodeId);
    return res.json(remoteSnapshot);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Container action: start, stop, restart, pause, unpause (Admin only, supports local & remote RPC)
router.post('/:id/action', authService.requireAdmin(), async (req, res) => {
  const { id } = req.params;
  const { action, nodeId: bodyNodeId } = req.body || {};
  const nodeId = String(bodyNodeId || req.query.nodeId || 'local').trim();

  if (!['start', 'stop', 'restart', 'pause', 'unpause'].includes(action)) {
    return res.status(400).json({ error: 'Geçersiz aksiyon. (start, stop, restart, pause, unpause)' });
  }

  try {
    if (!nodeId || nodeId === 'local') {
      const result = await dockerService.containerAction(id, action);
      setTimeout(() => metricsService.pollOnce().catch(() => {}), 400);
      return res.json(result);
    }

    // Relay action over WebSocket RPC tunnel to remote Agent
    const rpcResult = await agentHubService.sendRpc(nodeId, 'CONTAINER_ACTION', { id, action });
    return res.json(rpcResult);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Current stats (supports local & remote RPC)
router.get('/:id/stats', async (req, res) => {
  try {
    const nodeId = String(req.query.nodeId || 'local').trim();
    if (!nodeId || nodeId === 'local') {
      const stats = await dockerService.getContainerStats(req.params.id);
      return res.json(stats);
    }

    const stats = await agentHubService.sendRpc(nodeId, 'CONTAINER_STATS', { id: req.params.id });
    return res.json(stats);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Historical metrics from SQLite (filtered by nodeId)
router.get('/:id/metrics', (req, res) => {
  try {
    const limit = parseInt(req.query.limit || '60', 10);
    const nodeId = String(req.query.nodeId || 'local').trim();
    const metrics = MetricsDB.getRecent(req.params.id, limit, nodeId);
    res.json(metrics);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Container logs (supports local & remote RPC)
router.get('/:id/logs', async (req, res) => {
  try {
    const tail = parseInt(req.query.tail || '150', 10);
    const nodeId = String(req.query.nodeId || 'local').trim();

    if (!nodeId || nodeId === 'local') {
      const logs = await dockerService.getContainerLogs(req.params.id, tail);
      return res.json({ logs });
    }

    const rpcData = await agentHubService.sendRpc(nodeId, 'CONTAINER_LOGS', {
      id: req.params.id,
      tail
    });
    return res.json({ logs: rpcData?.logs || '' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
