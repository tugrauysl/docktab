import { dockerService } from './docker.service.js';
import { MetricsDB, SettingsDB } from '../db/database.js';
import { alertService } from './alert.service.js';
import { anomalyService } from './anomaly.service.js';

class MetricsService {
  constructor() {
    this.timer = null;
    this.pruneTimer = null;
    this.wsBroadcastCallback = null;
    this.pollIntervalMs = 3000; // 3 seconds
    this.isRunning = false;
    this.latestSnapshot = [];
    this.latestHostStats = null;
    this.heartbeatHistory = new Map(); // containerId -> last 24 heartbeat checks
  }

  setWsBroadcaster(callback) {
    this.wsBroadcastCallback = callback;
  }

  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    console.log('[MetricsService] Starting continuous metric poller (3s interval)...');

    // Run first poll immediately
    this.pollOnce().catch(err => console.error('[MetricsService] Initial poll error:', err.message));

    this.timer = setInterval(async () => {
      try {
        await this.pollOnce();
      } catch (err) {
        console.error('[MetricsService] Polling error:', err.message);
      }
    }, this.pollIntervalMs);

    // Prune old metrics every 60 minutes
    this.pruneTimer = setInterval(() => {
      try {
        const hours = parseInt(SettingsDB.get('metrics_retention_hours') || '24', 10);
        const deleted = MetricsDB.prune(hours);
        if (deleted > 0) {
          console.log(`[MetricsService] Pruned ${deleted} old metrics records`);
        }
      } catch (err) {
        console.error('[MetricsService] Pruning error:', err.message);
      }
    }, 60 * 60 * 1000);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    if (this.pruneTimer) clearInterval(this.pruneTimer);
    this.isRunning = false;
  }

  async getLatestSnapshot() {
    if (this.latestSnapshot && this.latestSnapshot.length > 0) {
      return this.latestSnapshot;
    }
    return await this.pollOnce();
  }

  async getLatestHostStats() {
    if (this.latestHostStats) {
      return this.latestHostStats;
    }
    return await dockerService.getHostStats(this.latestSnapshot || []);
  }

  async pollOnce() {
    const rawContainers = await dockerService.listContainers(true);

    // Helper with timeout to prevent hung containers from stalling the entire poller
    const timeoutPromise = (promise, ms = 2500) => {
      let timeoutId;
      const timeout = new Promise((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error('Stats timeout')), ms);
      });
      return Promise.race([promise, timeout]).finally(() => clearTimeout(timeoutId));
    };

    // Process all containers in parallel for blazing fast polling
    const snapshotPromises = rawContainers.map(async (c) => {
      const cId = c.Id || c.id || '';
      const cNames = c.Names || (c.name ? ['/' + c.name] : []);
      const name = (cNames && cNames[0]) ? cNames[0].replace('/', '') : (cId ? cId.substring(0, 12) : 'container');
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

      let anomaly = { isAnomaly: false };
      let fetchedFresh = false;

      if (cState === 'running') {
        try {
          stats = await timeoutPromise(dockerService.getContainerStats(cId), 2500);
          fetchedFresh = true;

          const extraInfo = {
            cpu: `%${Number(stats.cpu_percent || 0).toFixed(1)}`,
            memory: `${Number(stats.memory_mb || 0).toFixed(0)} MB (%${Number(stats.memory_percent || 0).toFixed(1)})`,
            status: cStatus,
            project: cLabels['com.docker.compose.project'] || 'Default / Standalone'
          };

          // Check network anomaly
          anomaly = anomalyService.analyze(cId, name, stats.net_rx_kb, stats.net_tx_kb, extraInfo);
        } catch (err) {
          // If stats timeout or fail, preserve existing stat if available
          const existing = (this.latestSnapshot || []).find(x => x.id === cId);
          if (existing && existing.stats) {
            stats = existing.stats;
          }
        }
      }

      // Check state-transition (Start/Stop/5h-Cooldown) & resource threshold rules
      await alertService.checkContainerRules(
        { Id: cId, Names: [name], State: cState, Status: cStatus, Labels: cLabels },
        stats,
        { nodeId: 'local', nodeName: 'Local' }
      );

      return {
        id: cId,
        Id: cId,
        name: name,
        Names: [name],
        image: cImage,
        Image: cImage,
        state: cState,
        State: cState,
        status: cStatus,
        Status: cStatus,
        composeProject: cLabels['com.docker.compose.project'] || 'Default / Standalone',
        composeService: cLabels['com.docker.compose.service'] || name,
        ports: cPorts,
        Ports: cPorts,
        stats: stats,
        anomaly: anomaly,
        isMock: c.isMock || false,
        _fetchedFresh: fetchedFresh
      };
    });

    const settled = await Promise.allSettled(snapshotPromises);
    const rawSnapshotList = settled
      .filter(s => s.status === 'fulfilled')
      .map(s => s.value);

    // Mark local node as initialized after first baseline poll completes
    alertService.markNodeInitialized('local');

    // Compute overall server/host resource stats once per poll cycle
    const hostStats = await dockerService.getHostStats(rawSnapshotList);
    this.latestHostStats = hostStats;

    // Normalize container limits & persist metrics with host layer data
    const snapshotList = rawSnapshotList.map(item => {
      const { _fetchedFresh, ...cleanItem } = item;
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

      // Maintain 24-point Uptime Kuma style heartbeat buffer per container
      const HEARTBEAT_COUNT = 24;
      let hbList = this.heartbeatHistory.get(cleanItem.id);
      if (!hbList) {
        hbList = [];
        try {
          const recentDb = MetricsDB.getRecent(cleanItem.id, HEARTBEAT_COUNT - 1);
          for (const row of recentDb) {
            const rowCpu = Number(row.cpu_percent || 0);
            const rowMemPct = Number(row.memory_percent || 0);
            const rowStatus =
              rowCpu > 90 || rowMemPct > 90
                ? 'critical'
                : rowCpu > 70 || rowMemPct > 75
                  ? 'warning'
                  : 'up';
            hbList.push({
              t: row.timestamp,
              s: rowStatus,
              cpu: rowCpu,
              mem: Number(row.memory_mb || 0),
              memPct: rowMemPct
            });
          }
        } catch {
          // ignore DB seed errors
        }
        // Pad remaining initial slots so all 24 bars render immediately
        const fallbackState =
          cleanItem.state === 'running'
            ? 'up'
            : cleanItem.state === 'paused'
              ? 'paused'
              : 'down';
        while (hbList.length < HEARTBEAT_COUNT - 1) {
          const idxOffset = HEARTBEAT_COUNT - 1 - hbList.length;
          hbList.unshift({
            t: Date.now() - idxOffset * this.pollIntervalMs,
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
        t: st.timestamp || Date.now(),
        s: currentBeatStatus,
        cpu: Number(st.cpu_percent || 0),
        mem: Number(st.memory_mb || 0),
        memPct: Number(st.memory_percent || 0)
      });

      if (hbList.length > HEARTBEAT_COUNT) {
        hbList.splice(0, hbList.length - HEARTBEAT_COUNT);
      }
      this.heartbeatHistory.set(cleanItem.id, hbList);
      cleanItem.heartbeats = [...hbList];

      if (_fetchedFresh && cleanItem.state === 'running') {
        try {
          MetricsDB.insert({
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
            timestamp: st.timestamp || Date.now()
          });
        } catch (dbErr) {
          console.warn('[MetricsService] DB insert error:', dbErr.message);
        }
      }

      return cleanItem;
    });

    this.latestSnapshot = snapshotList;

    // Broadcast through WebSocket to all connected browser tabs
    if (this.wsBroadcastCallback) {
      this.wsBroadcastCallback({
        type: 'SNAPSHOT_UPDATE',
        payload: {
          nodeId: 'local',
          nodeStatus: 'online',
          timestamp: Date.now(),
          containers: snapshotList,
          hostStats: hostStats,
          dockerStatus: dockerService.getStatus()
        }
      });
    }

    return snapshotList;
  }
}

export const metricsService = new MetricsService();
export default metricsService;
