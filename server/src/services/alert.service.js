import axios from 'axios';
import { SettingsDB, AlertsDB } from '../db/database.js';

const FIVE_HOURS_MS = 5 * 60 * 60 * 1000; // 5 hours cooldown for continuously stopped containers
const RESOURCE_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes cooldown for CPU / RAM threshold alerts

class AlertService {
  constructor() {
    this.lastAlertTimestamps = new Map(); // key: `${nodeId}:${containerId}:${ruleType}` -> timestamp
    this.containerStateMap = new Map(); // key: `${nodeId}:${containerId}` -> { lastState, lastStatusAlertAt, downReminderCount, containerName }
    this.initializedNodes = new Set(); // nodeIds that have completed their startup baseline snapshot
    this.cooldownMs = RESOURCE_COOLDOWN_MS;
    this.downRepeatCooldownMs = FIVE_HOURS_MS;
  }

  isNodeInitialized(nodeId = 'local') {
    return this.initializedNodes.has(String(nodeId || 'local'));
  }

  markNodeInitialized(nodeId = 'local') {
    this.initializedNodes.add(String(nodeId || 'local'));
  }

  getNotificationLang() {
    return SettingsDB.get('notification_lang') === 'tr' ? 'tr' : 'en';
  }

  formatServerTimestamp(date = new Date()) {
    const configuredTz = SettingsDB.get('server_timezone') || 'Europe/Istanbul';
    const locale = this.getNotificationLang() === 'tr' ? 'tr-TR' : 'en-GB';
    try {
      if (!configuredTz || configuredTz === 'os' || configuredTz === 'auto') {
        return date.toLocaleString(locale);
      }
      return date.toLocaleString(locale, { timeZone: configuredTz });
    } catch {
      return date.toLocaleString(locale);
    }
  }

  renderTemplate(template, data) {
    if (!template) return '';
    return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key) => {
      return data[key] !== undefined ? String(data[key]) : match;
    });
  }

  async sendTestNotification(channel = 'all') {
    const isTr = this.getNotificationLang() === 'tr';
    const title = isTr ? 'DockTab Test Bildirimi' : 'DockTab Test Notification';
    const message = isTr
      ? 'DockTab bildirim entegrasyonu başarıyla çalışıyor. Özelleştirilmiş şablon aktif.'
      : 'DockTab notification integration is working properly. Custom alert template is active.';
    return this.dispatchAlert(
      'test_container_id',
      'DockTab-System',
      title,
      message,
      'info',
      channel,
      {
        cpu: isTr ? '%14.2' : '14.2%',
        memory: isTr ? '240 MB (%11.7)' : '240 MB (11.7%)',
        status: 'running',
        project: 'demo-stack'
      }
    );
  }

  /**
   * Seed initial container states on startup (or when a node connects for the first time)
   * so already-exited containers do NOT trigger retroactive spam alerts.
   */
  seedInitialNodeStates(nodeId = 'local', containersList = []) {
    const cleanNodeId = String(nodeId || 'local');
    const now = Date.now();

    for (const c of containersList) {
      const rawId = c.Id || c.id || '';
      if (!rawId) continue;
      const cState = String(c.State || c.state || 'unknown').toLowerCase();
      const cName =
        c.name ||
        (c.Names && c.Names[0] ? c.Names[0].replace('/', '') : '') ||
        rawId.substring(0, 12);

      const stateKey = `${cleanNodeId}:${rawId}`;
      const isDown = cState === 'exited' || cState === 'dead' || cState === 'stopped';

      this.containerStateMap.set(stateKey, {
        lastState: cState,
        // Set lastStatusAlertAt to now for already-exited containers so 5-hour reminder timer starts from boot
        lastStatusAlertAt: isDown ? now : 0,
        downReminderCount: 0,
        containerName: cName,
        updatedAt: now
      });
    }

    this.initializedNodes.add(cleanNodeId);
  }

  /**
   * Evaluate state transitions (running <-> exited/dead & new container starts)
   * plus CPU/Memory threshold rules for a single container on a given node.
   */
  async checkContainerRules(container, stats = {}, options = {}) {
    const nodeId = String(options.nodeId || 'local');
    const nodeName = options.nodeName || '';
    const rawId = String(container.Id || container.id || '');
    if (!rawId) return;

    // Normalize container ID if prefixed with nodeId
    const cleanContainerId = rawId.startsWith(`${nodeId}:`)
      ? rawId.slice(nodeId.length + 1)
      : rawId;

    const rawName =
      container.name ||
      (container.Names && container.Names[0] ? container.Names[0].replace('/', '') : '') ||
      cleanContainerId.substring(0, 12);

    const displayContainerName =
      nodeId !== 'local' && nodeName && !rawName.startsWith(`${nodeName}/`)
        ? `${nodeName}/${rawName}`
        : rawName;

    const currentState = String(container.State || container.state || 'unknown').toLowerCase();
    const currentStatus = container.Status || container.status || currentState;
    const projectLabel =
      container.Labels?.['com.docker.compose.project'] ||
      container.composeProject ||
      (nodeId !== 'local' && nodeName ? `${nodeName} / Default` : 'Default');

    const isTr = this.getNotificationLang() === 'tr';
    const extraInfo = {
      cpu: isTr
        ? `%${Number(stats.cpu_percent || 0).toFixed(1)}`
        : `${Number(stats.cpu_percent || 0).toFixed(1)}%`,
      memory: isTr
        ? `${Number(stats.memory_mb || 0).toFixed(0)} MB (%${Number(stats.memory_percent || 0).toFixed(1)})`
        : `${Number(stats.memory_mb || 0).toFixed(0)} MB (${Number(stats.memory_percent || 0).toFixed(1)}%)`,
      status: currentStatus,
      project: projectLabel
    };

    const stateKey = `${nodeId}:${cleanContainerId}`;
    const now = Date.now();

    // If this node hasn't been initialized yet, record baseline state without firing spam
    if (!this.initializedNodes.has(nodeId)) {
      const isDown =
        currentState === 'exited' || currentState === 'dead' || currentState === 'stopped';
      this.containerStateMap.set(stateKey, {
        lastState: currentState,
        lastStatusAlertAt: isDown ? now : 0,
        downReminderCount: 0,
        containerName: displayContainerName,
        updatedAt: now
      });
      return;
    }

    const prevEntry = this.containerStateMap.get(stateKey);
    const rules = AlertsDB.getRules().filter((r) => r.enabled);
    const statusRuleEnabled = rules.some(
      (r) =>
        r.metric_type === 'status' &&
        (r.container_id === '*' || r.container_id === cleanContainerId || r.container_id === rawId)
    );

    const isDownState =
      currentState === 'exited' || currentState === 'dead' || currentState === 'stopped';
    const isRunningState = currentState === 'running';

    // =========================================================================
    // 1. START / RECOVERY EVENT:
    //    - Brand-new container created & started (!prevEntry && isRunningState)
    //    - Previously stopped/exited/dead/paused container transitioned to 'running'
    // =========================================================================
    if (isRunningState && (!prevEntry || prevEntry.lastState !== 'running')) {
      const wasPreviouslyDown = Boolean(prevEntry && prevEntry.lastState !== 'running');
      const prevStateLabel = prevEntry?.lastState || 'new';

      // Reset down alert timestamp & resource cooldowns so future crashes alert immediately
      this.containerStateMap.set(stateKey, {
        lastState: 'running',
        lastStatusAlertAt: 0,
        downReminderCount: 0,
        containerName: displayContainerName,
        updatedAt: now
      });
      this.lastAlertTimestamps.delete(`${stateKey}:status`);
      this.lastAlertTimestamps.delete(`${stateKey}:cpu`);
      this.lastAlertTimestamps.delete(`${stateKey}:memory`);

      const startTitle = isTr
        ? `Konteyner Başlatıldı / Çevrimiçi: ${displayContainerName}`
        : `Container Started / Online: ${displayContainerName}`;
      const startMessage = wasPreviouslyDown
        ? isTr
          ? `Konteyner tekrar çalışmaya başladı (${prevStateLabel} -> running). Mevcut durum: ${currentStatus}`
          : `Container is running again (${prevStateLabel} -> running). Current status: ${currentStatus}`
        : isTr
          ? `Yeni konteyner başlatıldı ve çevrimiçi oldu. Mevcut durum: ${currentStatus}`
          : `New container started and is now online. Current status: ${currentStatus}`;

      await this.dispatchAlert(
        cleanContainerId,
        displayContainerName,
        startTitle,
        startMessage,
        'recovered',
        'all',
        extraInfo
      );
    }
    // =========================================================================
    // 2. STOP / CRASH EVENT (State Transition + 5-Hour Reminder Cooldown):
    // =========================================================================
    else if (isDownState) {
      const wasPreviouslyDown =
        prevEntry &&
        (prevEntry.lastState === 'exited' ||
          prevEntry.lastState === 'dead' ||
          prevEntry.lastState === 'stopped');

      if (!wasPreviouslyDown) {
        // First moment container transitioned from running -> exited/dead!
        this.containerStateMap.set(stateKey, {
          lastState: currentState,
          lastStatusAlertAt: now,
          downReminderCount: 0,
          containerName: displayContainerName,
          updatedAt: now
        });

        if (statusRuleEnabled) {
          const downTitle = isTr ? 'Konteyner Durdu / Çöktü' : 'Container Stopped / Crashed';
          const downMessage = isTr
            ? `Konteyner beklenmedik şekilde durdu (${prevEntry?.lastState || 'running'} -> ${currentState}). Mevcut durum: ${currentStatus}`
            : `Container stopped unexpectedly (${prevEntry?.lastState || 'running'} -> ${currentState}). Current status: ${currentStatus}`;

          await this.dispatchAlert(
            cleanContainerId,
            displayContainerName,
            downTitle,
            downMessage,
            'critical',
            'all',
            extraInfo
          );
        }
      } else {
        // Container is STILL down: stay silent unless 5 hours have elapsed since lastStatusAlertAt
        const lastAlertAt = prevEntry.lastStatusAlertAt || now;
        const elapsedMs = now - lastAlertAt;

        if (statusRuleEnabled && elapsedMs >= this.downRepeatCooldownMs) {
          const nextCount = (prevEntry.downReminderCount || 0) + 1;
          this.containerStateMap.set(stateKey, {
            ...prevEntry,
            lastState: currentState,
            lastStatusAlertAt: now,
            downReminderCount: nextCount,
            updatedAt: now
          });

          const reminderHours = nextCount * 5;
          const reminderTitle = isTr
            ? `Konteyner Hâlâ Kapalı (${reminderHours} Saatlik Hatırlatma)`
            : `Container Still Down (${reminderHours}h Reminder)`;
          const reminderMsg = isTr
            ? `Konteyner ${reminderHours} saattir kapalı (${currentState}) durumda kalmaya devam ediyor. Mevcut durum: ${currentStatus}`
            : `Container has remained down (${currentState}) for ${reminderHours} hours. Current status: ${currentStatus}`;

          await this.dispatchAlert(
            cleanContainerId,
            displayContainerName,
            reminderTitle,
            reminderMsg,
            'warning',
            'all',
            extraInfo
          );
        } else {
          // Keep state updated without sending any duplicate alert
          this.containerStateMap.set(stateKey, {
            ...prevEntry,
            lastState: currentState,
            updatedAt: now
          });
        }
      }
      // Do not evaluate CPU/RAM rules for a stopped container
      return;
    } else {
      // Other transitional states (paused, restarting, created)
      this.containerStateMap.set(stateKey, {
        ...(prevEntry || {}),
        lastState: currentState,
        lastStatusAlertAt: prevEntry?.lastStatusAlertAt || 0,
        downReminderCount: prevEntry?.downReminderCount || 0,
        containerName: displayContainerName,
        updatedAt: now
      });
    }

    // =========================================================================
    // 3. RUNNING CONTAINER CPU & MEMORY THRESHOLD RULES
    // =========================================================================
    if (!isRunningState) return;

    for (const rule of rules) {
      if (rule.metric_type === 'status') continue; // Handled above via state-transition engine
      if (
        rule.container_id !== '*' &&
        rule.container_id !== cleanContainerId &&
        rule.container_id !== rawId
      ) {
        continue;
      }

      let triggered = false;
      let title = '';
      let message = '';
      let level = 'warning';

      if (rule.metric_type === 'cpu' && stats.cpu_percent >= rule.threshold) {
        triggered = true;
        title = isTr ? 'Yüksek CPU Kullanımı' : 'High CPU Usage';
        message = isTr
          ? `Konteyner CPU kullanımı %${stats.cpu_percent} seviyesine ulaştı (Eşik: %${rule.threshold}).`
          : `Container CPU usage reached ${stats.cpu_percent}% (Threshold: ${rule.threshold}%).`;
        level = stats.cpu_percent > 95 ? 'critical' : 'warning';
      } else if (rule.metric_type === 'memory' && stats.memory_percent >= rule.threshold) {
        triggered = true;
        title = isTr ? 'Yüksek RAM Kullanımı' : 'High RAM Usage';
        message = isTr
          ? `Konteyner RAM kullanımı %${stats.memory_percent} (${stats.memory_mb} MB) seviyesine ulaştı (Eşik: %${rule.threshold}).`
          : `Container RAM usage reached ${stats.memory_percent}% (${stats.memory_mb} MB) (Threshold: ${rule.threshold}%).`;
        level = stats.memory_percent > 95 ? 'critical' : 'warning';
      }

      const alertKey = `${stateKey}:${rule.metric_type}`;
      if (triggered) {
        const lastSent = this.lastAlertTimestamps.get(alertKey) || 0;
        if (now - lastSent >= this.cooldownMs) {
          this.lastAlertTimestamps.set(alertKey, now);
          await this.dispatchAlert(
            cleanContainerId,
            displayContainerName,
            title,
            message,
            level,
            'all',
            extraInfo
          );
        }
      } else {
        // Reset threshold cooldown when metric returns below threshold
        if (this.lastAlertTimestamps.has(alertKey)) {
          this.lastAlertTimestamps.delete(alertKey);
        }
      }
    }
  }

  async dispatchAlert(
    containerId,
    containerName,
    title,
    message,
    level = 'warning',
    targetChannel = 'all',
    extra = {}
  ) {
    // 1. Always log to SQLite Alert Log so the UI summary & history table stay up to date
    AlertsDB.log(containerId, containerName, title, message, level, targetChannel);

    // 2. Check if external webhook notifications are enabled (unless this is an explicit test notification)
    const notificationsEnabled = SettingsDB.get('notifications_enabled') !== 'false';
    if (!notificationsEnabled && containerId !== 'test_container_id') {
      return { discord: false, telegram: false, slack: false, skipped: true };
    }

    const discordUrl = SettingsDB.get('discord_webhook_url');
    const telegramToken = SettingsDB.get('telegram_bot_token');
    const telegramChatId = SettingsDB.get('telegram_chat_id');
    const slackUrl = SettingsDB.get('slack_webhook_url');

    const isTr = this.getNotificationLang() === 'tr';

    // Build context for customizable templates
    const context = {
      container: containerName || (isTr ? 'Sistem' : 'System'),
      level: (level || 'warning').toUpperCase(),
      title: title || (isTr ? 'Bildirim' : 'Alert'),
      message: message || '',
      cpu: extra.cpu || '-',
      memory: extra.memory || '-',
      status: extra.status || '-',
      project: extra.project || 'Default',
      time: this.formatServerTimestamp(new Date())
    };

    const defaultTitleTemplate = '[{{level}}] {{title}} - {{container}}';
    const defaultBodyTemplate = isTr
      ? 'Konteyner: {{container}}\nStack: {{project}}\nSeviye: {{level}}\nDetay: {{message}}\nCPU: {{cpu}} | RAM: {{memory}}\nZaman: {{time}}'
      : 'Container: {{container}}\nStack: {{project}}\nLevel: {{level}}\nDetails: {{message}}\nCPU: {{cpu}} | RAM: {{memory}}\nTime: {{time}}';

    const titleTemplate = SettingsDB.get('notification_title_template') || defaultTitleTemplate;
    const bodyTemplate = SettingsDB.get('notification_body_template') || defaultBodyTemplate;

    const finalTitle = this.renderTemplate(titleTemplate, context);
    const finalBody = this.renderTemplate(bodyTemplate, context);

    const results = { discord: false, telegram: false, slack: false };

    // Discord Webhook
    if (discordUrl && (targetChannel === 'all' || targetChannel === 'discord')) {
      try {
        const color =
          level === 'critical'
            ? 0xef4444
            : level === 'warning'
              ? 0xf59e0b
              : level === 'recovered'
                ? 0x10b981
                : 0x3b82f6;
        await axios.post(
          discordUrl,
          {
            embeds: [
              {
                title: finalTitle,
                description: finalBody,
                color: color,
                footer: { text: 'DockTab Monitoring' },
                timestamp: new Date().toISOString()
              }
            ]
          },
          { timeout: 8000 }
        );
        results.discord = true;
      } catch (err) {
        const errorDesc = err.response?.data?.message || err.message;
        console.error('[AlertService] Discord gönderim hatası:', errorDesc);
        results.discord = false;
        results.discordError = errorDesc;
      }
    }

    // Telegram Bot
    if (
      telegramToken &&
      telegramChatId &&
      (targetChannel === 'all' || targetChannel === 'telegram')
    ) {
      try {
        let cleanToken = (telegramToken || '').trim();
        if (cleanToken.toLowerCase().startsWith('bot')) {
          cleanToken = cleanToken.replace(/^bot/i, '');
        }
        const cleanChatId = (telegramChatId || '').trim();

        const botIdFromToken = cleanToken.split(':')[0];
        if (cleanChatId && botIdFromToken && cleanChatId === botIdFromToken) {
          throw new Error(
            "Girdiğiniz Chat ID, Telegram botunun kendi ID'sidir! Telegram'da botlar kendilerine mesaj atamaz. Lütfen kendi kişisel Telegram ID'nizi girin veya Telegram'dan botunuza /start yazıp paneldeki 'Chat ID Bul' butonuna tıklayın."
          );
        }

        const escapeHtml = (str) => {
          if (!str) return '';
          return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
        };

        const safeTitle = escapeHtml(finalTitle);
        const safeBody = escapeHtml(finalBody);

        const htmlText = `<b>${safeTitle}</b>\n\n${safeBody}`;

        await axios.post(
          `https://api.telegram.org/bot${cleanToken}/sendMessage`,
          {
            chat_id: cleanChatId,
            text: htmlText,
            parse_mode: 'HTML'
          },
          { timeout: 8000 }
        );

        results.telegram = true;
      } catch (err) {
        const errorDesc = err.response?.data?.description || err.message;
        console.error('[AlertService] Telegram gönderim hatası:', errorDesc);
        results.telegram = false;
        results.telegramError = errorDesc;
      }
    }

    // Slack Webhook
    if (slackUrl && (targetChannel === 'all' || targetChannel === 'slack')) {
      try {
        await axios.post(
          slackUrl,
          {
            text: `*${finalTitle}*\n${finalBody}`
          },
          { timeout: 8000 }
        );
        results.slack = true;
      } catch (err) {
        const errorDesc = err.response?.data?.message || err.message;
        console.error('[AlertService] Slack gönderim hatası:', errorDesc);
        results.slack = false;
        results.slackError = errorDesc;
      }
    }

    return results;
  }
}

export const alertService = new AlertService();
export default alertService;
