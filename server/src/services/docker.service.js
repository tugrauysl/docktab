import Docker from 'dockerode';
import os from 'os';
import fs from 'node:fs';

class DockerService {
  constructor() {
    this.docker = null;
    this.isMockMode = false;
    this.connectionError = null;
    this.previousNetworkStats = new Map();
    this.containerLimitCache = new Map(); // id -> { cpuLimitPercent, cpuCoresLimit, fetchedAt }
    this.prevHostCpuTicks = this.sampleCpuTicks();
    this.lastHostCpuPercent = 0;
    this.cachedDockerInfo = null;
    this.cachedDockerInfoAt = 0;
    this.initClient();
    this.initMockData();
  }

  sampleCpuTicks() {
    const cpus = os.cpus() || [];
    let idle = 0;
    let total = 0;
    for (const core of cpus) {
      const t = core.times || {};
      const coreTotal = (t.user || 0) + (t.nice || 0) + (t.sys || 0) + (t.idle || 0) + (t.irq || 0);
      idle += (t.idle || 0);
      total += coreTotal;
    }
    return { idle, total, cores: cpus.length || 1 };
  }

  readHostMemoryMb() {
    // On Linux (including inside Docker containers), /proc/meminfo reflects real host MemTotal & MemAvailable
    try {
      if (os.platform() === 'linux' && fs.existsSync('/proc/meminfo')) {
        const raw = fs.readFileSync('/proc/meminfo', 'utf8');
        const totalMatch = raw.match(/^MemTotal:\s+(\d+)\s+kB/m);
        const availMatch = raw.match(/^MemAvailable:\s+(\d+)\s+kB/m);
        if (totalMatch && availMatch) {
          const totalMb = +(parseInt(totalMatch[1], 10) / 1024).toFixed(1);
          const availMb = +(parseInt(availMatch[1], 10) / 1024).toFixed(1);
          const usedMb = +Math.max(0, totalMb - availMb).toFixed(1);
          return { totalMb, usedMb };
        }
      }
    } catch {
      // Fallback to os module below
    }

    const totalBytes = this.cachedDockerInfo?.MemTotal || os.totalmem();
    const freeBytes = os.freemem();
    const totalMb = +(totalBytes / (1024 * 1024)).toFixed(1);
    const usedMb = +Math.max(0, (os.totalmem() - freeBytes) / (1024 * 1024)).toFixed(1);
    return { totalMb, usedMb };
  }

  async getHostInfoCached() {
    const now = Date.now();
    if (this.cachedDockerInfo && now - this.cachedDockerInfoAt < 5 * 60 * 1000) {
      return this.cachedDockerInfo;
    }
    if (!this.isMockMode && this.docker) {
      try {
        this.cachedDockerInfo = await this.docker.info();
        this.cachedDockerInfoAt = now;
      } catch {
        // Ignore info errors
      }
    }
    return this.cachedDockerInfo;
  }

  async getHostStats(containersList = []) {
    // Aggregate container stats first (needed for network and mock baseline)
    let sumContainerCpu = 0;
    let sumContainerMemMb = 0;
    let sumNetRxKb = 0;
    let sumNetTxKb = 0;

    for (const c of containersList) {
      if (c?.stats) {
        sumContainerCpu += Number(c.stats.cpu_percent) || 0;
        sumContainerMemMb += Number(c.stats.memory_mb) || 0;
        sumNetRxKb += Number(c.stats.net_rx_kb) || 0;
        sumNetTxKb += Number(c.stats.net_tx_kb) || 0;
      }
    }

    if (this.isMockMode) {
      const mockTotalRamMb = 8192;
      const mockHostCpu = +Math.min(100, sumContainerCpu + 5.2 + Math.random() * 2.5).toFixed(1);
      const mockHostMem = +Math.min(mockTotalRamMb, sumContainerMemMb + 640 + Math.random() * 15).toFixed(1);
      return {
        cpu_percent: mockHostCpu,
        memory_mb: mockHostMem,
        memory_total_mb: mockTotalRamMb,
        memory_percent: +((mockHostMem / mockTotalRamMb) * 100).toFixed(1),
        cpus: 4,
        net_rx_kb: +(sumNetRxKb + 12.4).toFixed(1),
        net_tx_kb: +(sumNetTxKb + 8.1).toFixed(1),
        hostname: 'vds-mock-node'
      };
    }

    await this.getHostInfoCached();
    const currTicks = this.sampleCpuTicks();
    const totalDelta = currTicks.total - (this.prevHostCpuTicks?.total || 0);
    const idleDelta = currTicks.idle - (this.prevHostCpuTicks?.idle || 0);

    let hostCpu = this.lastHostCpuPercent;
    if (totalDelta > 0) {
      hostCpu = ((totalDelta - idleDelta) / totalDelta) * 100;
      this.prevHostCpuTicks = currTicks;
    } else {
      hostCpu = sumContainerCpu;
    }
    // Host CPU is at least as much as active containers' combined CPU, clamped 0..100
    hostCpu = +Math.min(100, Math.max(0, Math.max(hostCpu, Math.min(100, sumContainerCpu)))).toFixed(1);
    this.lastHostCpuPercent = hostCpu;

    const { totalMb, usedMb } = this.readHostMemoryMb();
    const safeUsedMb = +Math.min(totalMb, Math.max(usedMb, sumContainerMemMb)).toFixed(1);
    const memPercent = totalMb > 0 ? +Math.min(100, (safeUsedMb / totalMb) * 100).toFixed(1) : 0;
    const hostCpus = this.cachedDockerInfo?.NCPU || currTicks.cores || 1;

    return {
      cpu_percent: hostCpu,
      memory_mb: safeUsedMb,
      memory_total_mb: totalMb,
      memory_percent: memPercent,
      cpus: hostCpus,
      net_rx_kb: +sumNetRxKb.toFixed(1),
      net_tx_kb: +sumNetTxKb.toFixed(1),
      hostname: this.cachedDockerInfo?.Name || os.hostname()
    };
  }

  async getContainerCpuLimit(id, hostCpus) {
    const now = Date.now();
    const cached = this.containerLimitCache.get(id);
    if (cached && now - cached.fetchedAt < 60 * 1000) {
      return cached;
    }

    const totalCores = hostCpus || os.cpus()?.length || 1;
    let coresLimit = totalCores;

    if (!this.isMockMode && this.docker && !String(id).startsWith('mock_')) {
      try {
        const info = await this.docker.getContainer(id).inspect();
        const hc = info?.HostConfig || {};
        if (hc.NanoCpus && hc.NanoCpus > 0) {
          coresLimit = hc.NanoCpus / 1e9;
        } else if (hc.CpuQuota && hc.CpuQuota > 0) {
          const period = hc.CpuPeriod && hc.CpuPeriod > 0 ? hc.CpuPeriod : 100000;
          coresLimit = hc.CpuQuota / period;
        } else if (hc.CpusetCpus && typeof hc.CpusetCpus === 'string') {
          let count = 0;
          for (const part of hc.CpusetCpus.split(',')) {
            const trimmed = part.trim();
            if (trimmed.includes('-')) {
              const [a, b] = trimmed.split('-').map(Number);
              if (!Number.isNaN(a) && !Number.isNaN(b) && b >= a) count += (b - a + 1);
            } else if (trimmed !== '') {
              count += 1;
            }
          }
          if (count > 0) coresLimit = count;
        }
      } catch {
        // Default to full host cores
      }
    }

    const cpuLimitPercent = +Math.min(100, Math.max(1, (coresLimit / totalCores) * 100)).toFixed(1);
    const entry = {
      cpuLimitPercent,
      cpuCoresLimit: +Math.min(totalCores, coresLimit).toFixed(2),
      hostCpus: totalCores,
      fetchedAt: now
    };
    this.containerLimitCache.set(id, entry);
    return entry;
  }

  initClient() {
    try {
      const isWindows = os.platform() === 'win32';
      const customHost = process.env.DOCKER_HOST;

      let options = {};
      if (customHost) {
        if (customHost.startsWith('tcp://') || customHost.startsWith('http://')) {
          const url = new URL(customHost);
          options = { host: url.hostname, port: url.port || 2375 };
        } else {
          options = { socketPath: customHost };
        }
      } else if (isWindows) {
        options = { socketPath: '//./pipe/docker_engine' };
      } else {
        options = { socketPath: '/var/run/docker.sock' };
      }

      this.docker = new Docker(options);
      console.log('[Docker] Initialized client with options:', options);
    } catch (err) {
      console.error('[Docker] Error initializing client:', err.message);
      this.connectionError = err.message;
      this.isMockMode = true;
    }
  }

  async testConnection() {
    try {
      if (!this.docker) return false;
      await this.docker.ping();
      this.isMockMode = false;
      this.connectionError = null;
      return true;
    } catch (err) {
      this.connectionError = err.message;
      this.isMockMode = true;
      return false;
    }
  }

  initMockData() {
    this.mockContainers = [
      {
        Id: 'mock_nginx_01abcdef',
        Names: ['/production-nginx'],
        Image: 'nginx:alpine',
        State: 'running',
        Status: 'Up 4 hours',
        Created: Math.floor(Date.now() / 1000) - 14400,
        Labels: {
          'com.docker.compose.project': 'web-proxy',
          'com.docker.compose.service': 'nginx'
        },
        Ports: [{ PrivatePort: 80, PublicPort: 80, Type: 'tcp' }, { PrivatePort: 443, PublicPort: 443, Type: 'tcp' }],
        stats: { cpu: 2.4, memMb: 42.1, memLimitMb: 512, memPercent: 8.2, rxKb: 120.5, txKb: 890.2 }
      },
      {
        Id: 'mock_postgres_02bcdefa',
        Names: ['/core-postgres-db'],
        Image: 'postgres:16-alpine',
        State: 'running',
        Status: 'Up 12 days',
        Created: Math.floor(Date.now() / 1000) - 1036800,
        Labels: {
          'com.docker.compose.project': 'database-stack',
          'com.docker.compose.service': 'postgres'
        },
        Ports: [{ PrivatePort: 5432, PublicPort: 5432, Type: 'tcp' }],
        stats: { cpu: 14.8, memMb: 320.4, memLimitMb: 2048, memPercent: 15.6, rxKb: 450.8, txKb: 340.1 }
      },
      {
        Id: 'mock_redis_03cdefab',
        Names: ['/cache-redis'],
        Image: 'redis:7.2-alpine',
        State: 'running',
        Status: 'Up 12 days',
        Created: Math.floor(Date.now() / 1000) - 1036800,
        Labels: {
          'com.docker.compose.project': 'database-stack',
          'com.docker.compose.service': 'redis'
        },
        Ports: [{ PrivatePort: 6379, PublicPort: 6379, Type: 'tcp' }],
        stats: { cpu: 1.1, memMb: 68.3, memLimitMb: 512, memPercent: 13.3, rxKb: 78.4, txKb: 82.0 }
      },
      {
        Id: 'mock_api_04defabc',
        Names: ['/node-backend-api'],
        Image: 'node:20-slim',
        State: 'running',
        Status: 'Up 2 hours',
        Created: Math.floor(Date.now() / 1000) - 7200,
        Labels: {
          'com.docker.compose.project': 'web-app',
          'com.docker.compose.service': 'api'
        },
        Ports: [{ PrivatePort: 3000, PublicPort: 3000, Type: 'tcp' }],
        stats: { cpu: 8.5, memMb: 184.2, memLimitMb: 1024, memPercent: 17.9, rxKb: 210.3, txKb: 412.8 }
      },
      {
        Id: 'mock_worker_05efabcd',
        Names: ['/background-worker'],
        Image: 'python:3.11-slim',
        State: 'exited',
        Status: 'Exited (1) 15 minutes ago',
        Created: Math.floor(Date.now() / 1000) - 3600,
        Labels: {
          'com.docker.compose.project': 'web-app',
          'com.docker.compose.service': 'worker'
        },
        Ports: [],
        stats: { cpu: 0, memMb: 0, memLimitMb: 512, memPercent: 0, rxKb: 0, txKb: 0 }
      }
    ];
  }

  async listContainers(all = true) {
    const isConnected = await this.testConnection();
    if (!isConnected || this.isMockMode) {
      return this.mockContainers.map(c => {
        const name = (c.Names && c.Names[0]) ? c.Names[0].replace('/', '') : c.Id.substring(0, 12);
        return {
          ...c,
          id: c.Id,
          Id: c.Id,
          name: name,
          Names: c.Names,
          image: c.Image,
          Image: c.Image,
          state: (c.State || 'unknown').toLowerCase(),
          State: c.State,
          status: c.Status,
          Status: c.Status,
          composeProject: c.Labels?.['com.docker.compose.project'] || 'Default / Standalone',
          composeService: c.Labels?.['com.docker.compose.service'] || name,
          ports: c.Ports || [],
          Ports: c.Ports || [],
          isMock: true
        };
      });
    }

    const containers = await this.docker.listContainers({ all });
    return containers.map(c => {
      const name = (c.Names && c.Names[0]) ? c.Names[0].replace('/', '') : (c.Id ? c.Id.substring(0, 12) : 'container');
      return {
        id: c.Id,
        Id: c.Id,
        name: name,
        Names: c.Names || ['/' + name],
        image: c.Image || '',
        Image: c.Image || '',
        state: (c.State || 'unknown').toLowerCase(),
        State: c.State || 'unknown',
        status: c.Status || '',
        Status: c.Status || '',
        Created: c.Created,
        Labels: c.Labels || {},
        composeProject: c.Labels?.['com.docker.compose.project'] || 'Default / Standalone',
        composeService: c.Labels?.['com.docker.compose.service'] || name,
        ports: c.Ports || [],
        Ports: c.Ports || [],
        isMock: false
      };
    });
  }

  async getContainer(id) {
    if (this.isMockMode || id.startsWith('mock_')) {
      const found = this.mockContainers.find(c => c.Id === id || c.Names[0].includes(id));
      if (!found) throw new Error('Container not found');
      return {
        ...found,
        inspect: async () => ({
          Id: found.Id,
          Name: found.Names[0],
          State: { Status: found.State, Running: found.State === 'running' },
          Config: { Image: found.Image, Env: ['NODE_ENV=production', 'PORT=3000'] }
        })
      };
    }

    const container = this.docker.getContainer(id);
    return container;
  }

  async containerAction(id, action) {
    if (this.isMockMode || id.startsWith('mock_')) {
      const container = this.mockContainers.find(c => c.Id === id);
      if (!container) throw new Error('Container not found');
      
      if (action === 'start') {
        container.State = 'running';
        container.Status = 'Up 1 second';
      } else if (action === 'stop') {
        container.State = 'exited';
        container.Status = 'Exited (0) Just now';
      } else if (action === 'restart') {
        container.State = 'running';
        container.Status = 'Up 1 second (Restarted)';
      } else if (action === 'pause') {
        container.State = 'paused';
        container.Status = 'Paused';
      } else if (action === 'unpause') {
        container.State = 'running';
        container.Status = 'Up again';
      }
      return { success: true, message: `Action ${action} executed successfully (mock)` };
    }

    const container = this.docker.getContainer(id);
    if (action === 'start') await container.start();
    else if (action === 'stop') await container.stop();
    else if (action === 'restart') await container.restart();
    else if (action === 'pause') await container.pause();
    else if (action === 'unpause') await container.unpause();
    else throw new Error('Unknown action: ' + action);

    return { success: true, message: `Container ${action} succeeded` };
  }

  async getContainerStats(id) {
    if (this.isMockMode || id.startsWith('mock_')) {
      const container = this.mockContainers.find(c => c.Id === id);
      if (!container) throw new Error('Container not found');
      
      // Jitter stats for realistic real-time simulation
      if (container.State === 'running') {
        const jitter = (Math.random() - 0.5) * 2;
        const currentCpu = Math.max(0.2, Math.min(99.9, +(container.stats.cpu + jitter).toFixed(1)));
        const rxSpike = Math.random() > 0.95 ? 1500 : 0; // occasional spike for anomaly testing!
        const memUsed = +(container.stats.memMb + (Math.random() - 0.5) * 3).toFixed(1);
        
        return {
          cpu_percent: currentCpu,
          cpu_limit_percent: id.includes('nginx') ? 50 : 100,
          cpu_cores_limit: id.includes('nginx') ? 2 : 4,
          host_cpus: 4,
          memory_mb: memUsed,
          memory_limit_mb: container.stats.memLimitMb,
          memory_percent: +((memUsed / container.stats.memLimitMb) * 100).toFixed(1),
          net_rx_kb: +(container.stats.rxKb + rxSpike + Math.random() * 20).toFixed(1),
          net_tx_kb: +(container.stats.txKb + Math.random() * 25).toFixed(1),
          timestamp: Date.now()
        };
      } else {
        return {
          cpu_percent: 0,
          cpu_limit_percent: 100,
          cpu_cores_limit: 4,
          host_cpus: 4,
          memory_mb: 0,
          memory_limit_mb: container.stats.memLimitMb,
          memory_percent: 0,
          net_rx_kb: 0,
          net_tx_kb: 0,
          timestamp: Date.now()
        };
      }
    }

    const container = this.docker.getContainer(id);
    const statsStream = await container.stats({ stream: false });
    const onlineCpus = statsStream?.cpu_stats?.online_cpus || this.cachedDockerInfo?.NCPU || os.cpus()?.length || 1;
    const cpuLimitInfo = await this.getContainerCpuLimit(id, onlineCpus);
    return this.calculateStats(id, statsStream, cpuLimitInfo);
  }

  calculateStats(id, stats, cpuLimitInfo = null) {
    let cpuPercent = 0.0;
    let memoryMb = 0.0;
    let memoryLimitMb = 0.0;
    let memoryPercent = 0.0;

    // CPU Calculation - Normalized to 0-100% of the host machine
    const cpuDelta = (stats.cpu_stats?.cpu_usage?.total_usage || 0) - (stats.precpu_stats?.cpu_usage?.total_usage || 0);
    const systemDelta = (stats.cpu_stats?.system_cpu_usage || 0) - (stats.precpu_stats?.system_cpu_usage || 0);

    if (systemDelta > 0 && cpuDelta > 0) {
      // (cpuDelta / systemDelta) * 100 calculates percentage of whole host capacity
      cpuPercent = (cpuDelta / systemDelta) * 100.0;
    }
    // Safety clamp between 0% and 100%
    cpuPercent = Math.min(100.0, Math.max(0.0, +cpuPercent.toFixed(1)));

    // Memory Calculation (supports both cgroup v1 'cache' and cgroup v2 'inactive_file')
    const cacheBytes = stats.memory_stats?.stats?.inactive_file ?? stats.memory_stats?.stats?.cache ?? 0;
    const usedMemory = Math.max(0, (stats.memory_stats?.usage || 0) - cacheBytes);
    const availableMemory = stats.memory_stats?.limit || 0;
    if (availableMemory > 0) {
      memoryMb = +(usedMemory / (1024 * 1024)).toFixed(1);
      memoryLimitMb = +(availableMemory / (1024 * 1024)).toFixed(1);
      memoryPercent = +Math.min(100.0, Math.max(0.0, (usedMemory / availableMemory) * 100.0)).toFixed(1);
    }

    // Network Calculation - Real-Time Rate (KB/s) based on delta
    let currentRxBytes = 0;
    let currentTxBytes = 0;
    if (stats.networks) {
      for (const net of Object.values(stats.networks)) {
        currentRxBytes += (net.rx_bytes || 0);
        currentTxBytes += (net.tx_bytes || 0);
      }
    }

    const prev = this.previousNetworkStats.get(id);
    const now = Date.now();
    let rxRateKb = 0;
    let txRateKb = 0;

    if (prev && prev.timestamp < now) {
      const deltaSec = (now - prev.timestamp) / 1000;
      if (deltaSec > 0.4) {
        const deltaRx = Math.max(0, currentRxBytes - prev.rxBytes);
        const deltaTx = Math.max(0, currentTxBytes - prev.txBytes);
        rxRateKb = +(deltaRx / deltaSec / 1024).toFixed(1);
        txRateKb = +(deltaTx / deltaSec / 1024).toFixed(1);
      } else {
        rxRateKb = prev.lastRxRate || 0;
        txRateKb = prev.lastTxRate || 0;
      }
    }

    this.previousNetworkStats.set(id, {
      rxBytes: currentRxBytes,
      txBytes: currentTxBytes,
      timestamp: now,
      lastRxRate: rxRateKb,
      lastTxRate: txRateKb
    });

    const onlineCpus = stats?.cpu_stats?.online_cpus || cpuLimitInfo?.hostCpus || os.cpus()?.length || 1;

    return {
      cpu_percent: cpuPercent,
      cpu_limit_percent: cpuLimitInfo?.cpuLimitPercent ?? 100,
      cpu_cores_limit: cpuLimitInfo?.cpuCoresLimit ?? onlineCpus,
      host_cpus: onlineCpus,
      memory_mb: memoryMb,
      memory_limit_mb: memoryLimitMb,
      memory_percent: memoryPercent,
      net_rx_kb: rxRateKb,
      net_tx_kb: txRateKb,
      total_rx_mb: +(currentRxBytes / (1024 * 1024)).toFixed(1),
      total_tx_mb: +(currentTxBytes / (1024 * 1024)).toFixed(1),
      timestamp: now
    };
  }

  async getContainerLogs(id, tail = 100) {
    if (this.isMockMode || id.startsWith('mock_')) {
      const container = this.mockContainers.find(c => c.Id === id);
      const now = new Date().toISOString();
      if (container && container.Id === 'mock_worker_05efabcd') {
        return [
          `[${now}] INFO: Starting background task worker v1.4`,
          `[${now}] INFO: Connecting to Redis queue at redis:6379... OK`,
          `[${now}] ERROR: Unhandled exception in worker loop: Connection timed out to DB`,
          `[${now}] CRITICAL: Process terminated with exit code 1. OOM or Database unreachable.`
        ].join('\n');
      }
      return [
        `[${now}] [info] HTTP Server listening on port 80/443`,
        `[${now}] [info] GET /api/v1/health 200 OK - 1.2ms`,
        `[${now}] [info] GET /assets/app.js 304 Not Modified - 0.4ms`,
        `[${now}] [info] Connection established from client 192.168.1.45`,
        `[${now}] [info] GET /dashboard/stats 200 OK - 3.8ms`
      ].join('\n');
    }

    const container = this.docker.getContainer(id);
    const logs = await container.logs({
      stdout: true,
      stderr: true,
      tail: tail,
      timestamps: true
    });

    // Remove docker multiplex header (first 8 bytes per chunk if raw buffer)
    return logs.toString('utf8');
  }

  getStatus() {
    return {
      connected: !this.isMockMode && !this.connectionError,
      isMockMode: this.isMockMode,
      error: this.connectionError,
      platform: os.platform()
    };
  }
}

export const dockerService = new DockerService();
export default dockerService;

