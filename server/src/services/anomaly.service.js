import { SettingsDB } from '../db/database.js';
import { alertService } from './alert.service.js';

class AnomalyService {
  constructor() {
    // Map of containerId -> { rxHistory: number[], txHistory: number[], lastAlertTime: number }
    this.containerProfiles = new Map();
    this.minSpikeThresholdKb = 150; // Minimum KB/s to even consider an anomaly (ignores trivial fluctuations)
  }

  analyze(containerId, containerName, currentRxKb, currentTxKb, extraInfo = {}) {
    if (!this.containerProfiles.has(containerId)) {
      this.containerProfiles.set(containerId, {
        rxHistory: [currentRxKb],
        txHistory: [currentTxKb],
        lastAlertTime: 0
      });
      return { isAnomaly: false };
    }

    const profile = this.containerProfiles.get(containerId);
    const multiplier = parseFloat(SettingsDB.get('network_anomaly_multiplier') || '4');

    // Calculate baseline (average of recent history)
    const avgRx = profile.rxHistory.reduce((a, b) => a + b, 0) / profile.rxHistory.length;
    const avgTx = profile.txHistory.reduce((a, b) => a + b, 0) / profile.txHistory.length;

    let isAnomaly = false;
    let anomalyReason = '';
    let spikeDetails = {};

    const isTr = SettingsDB.get('notification_lang') === 'tr';

    // Check Rx Spike
    if (currentRxKb > this.minSpikeThresholdKb && avgRx > 10 && currentRxKb > avgRx * multiplier) {
      isAnomaly = true;
      anomalyReason = isTr
        ? `Gelen (Download) ağ trafiğinde olağandışı sıçrama: ${currentRxKb.toFixed(1)} KB/s (Normal ortalama: ${avgRx.toFixed(1)} KB/s)`
        : `Unusual incoming (Download) network traffic spike: ${currentRxKb.toFixed(1)} KB/s (Baseline avg: ${avgRx.toFixed(1)} KB/s)`;
      spikeDetails = { type: 'rx', current: currentRxKb, baseline: avgRx };
    } 
    // Check Tx Spike
    else if (currentTxKb > this.minSpikeThresholdKb && avgTx > 10 && currentTxKb > avgTx * multiplier) {
      isAnomaly = true;
      anomalyReason = isTr
        ? `Giden (Upload) ağ trafiğinde olağandışı sıçrama: ${currentTxKb.toFixed(1)} KB/s (Normal ortalama: ${avgTx.toFixed(1)} KB/s)`
        : `Unusual outgoing (Upload) network traffic spike: ${currentTxKb.toFixed(1)} KB/s (Baseline avg: ${avgTx.toFixed(1)} KB/s)`;
      spikeDetails = { type: 'tx', current: currentTxKb, baseline: avgTx };
    }

    // Keep history bounded to last 20 readings
    profile.rxHistory.push(currentRxKb);
    profile.txHistory.push(currentTxKb);
    if (profile.rxHistory.length > 20) profile.rxHistory.shift();
    if (profile.txHistory.length > 20) profile.txHistory.shift();

    if (isAnomaly) {
      const now = Date.now();
      // Cooldown for anomaly notifications: 10 minutes
      if (now - profile.lastAlertTime > 10 * 60 * 1000) {
        profile.lastAlertTime = now;
        const alertTitle = isTr
          ? 'Ağ Trafiği Anomalisi Tespit Edildi'
          : 'Network Traffic Anomaly Detected';
        const alertMsg = isTr
          ? `${anomalyReason}. Bu ani artış DDoS, veri aktarımı veya kontrolsüz bir döngüden kaynaklanıyor olabilir.`
          : `${anomalyReason}. This sudden surge may be caused by a DDoS attack, bulk data transfer, or an uncontrolled loop.`;
        alertService.dispatchAlert(
          containerId,
          containerName,
          alertTitle,
          alertMsg,
          'critical',
          'all',
          extraInfo
        );
      }
    }

    return {
      isAnomaly,
      reason: anomalyReason,
      spikeDetails
    };
  }
}

export const anomalyService = new AnomalyService();
export default anomalyService;
