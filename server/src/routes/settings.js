import express from 'express';
import { SettingsDB, AlertsDB } from '../db/database.js';
import { alertService } from '../services/alert.service.js';
import { authService } from '../services/auth.service.js';

const router = express.Router();

// Get settings (filtered for security) + server timezone metadata
router.get('/', (req, res) => {
  try {
    const all = SettingsDB.getAll();
    const smtpPassConfigured = Boolean(all.smtp_pass && all.smtp_pass.trim());
    delete all.admin_password; // Never leak hashed password
    delete all.jwt_secret;
    delete all.smtp_pass;

    const isOwner = req.user?.role === 'owner';
    if (!isOwner) {
      delete all.discord_webhook_url;
      delete all.telegram_bot_token;
      delete all.telegram_chat_id;
      delete all.slack_webhook_url;
      delete all.smtp_host;
      delete all.smtp_port;
      delete all.smtp_user;
      delete all.smtp_from;
    }

    const detectedOsTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const configuredServerTimezone = all.server_timezone || 'Europe/Istanbul';

    res.json({
      ...all,
      notification_lang: all.notification_lang === 'tr' ? 'tr' : 'en',
      smtp_pass_configured: smtpPassConfigured,
      _serverTimeInfo: {
        detectedOsTimezone,
        configuredServerTimezone,
        serverTimestamp: Date.now(),
        offsetMinutes: -new Date().getTimezoneOffset()
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update settings
router.post('/', (req, res) => {
  try {
    const uiOnlyKeys = [
      'display_timezone',
      'appearance_theme',
      'appearance_accent',
      'appearance_density'
    ];

    const ownerOnlyKeys = [
      'discord_webhook_url',
      'telegram_bot_token',
      'telegram_chat_id',
      'slack_webhook_url',
      'notifications_enabled',
      'cpu_threshold',
      'memory_threshold',
      'network_anomaly_multiplier',
      'metrics_retention_hours',
      'notification_lang',
      'notification_title_template',
      'notification_body_template',
      'server_timezone',
      'smtp_host',
      'smtp_port',
      'smtp_user',
      'smtp_pass',
      'smtp_from'
    ];

    const isOwner = req.user?.role === 'owner';
    const allowedKeys = isOwner ? [...uiOnlyKeys, ...ownerOnlyKeys] : uiOnlyKeys;

    const hasForbiddenAttempt = !isOwner && ownerOnlyKeys.some((k) => req.body[k] !== undefined);
    if (hasForbiddenAttempt) {
      return res.status(403).json({ error: 'Sistem ve bildirim ayarlarını yalnızca Kurucu Yönetici (Owner) değiştirebilir.' });
    }

    const updates = {};
    for (const key of allowedKeys) {
      if (req.body[key] !== undefined) {
        if (key === 'smtp_pass' && req.body[key] === '••••••••') continue;
        updates[key] = req.body[key];
      }
    }

    SettingsDB.setMultiple(updates);

    // Sync alert_rules thresholds with updated slider settings
    if (updates.cpu_threshold !== undefined) {
      const val = parseFloat(updates.cpu_threshold);
      if (!Number.isNaN(val)) AlertsDB.updateRule('rule_cpu_high', { threshold: val });
    }
    if (updates.memory_threshold !== undefined) {
      const val = parseFloat(updates.memory_threshold);
      if (!Number.isNaN(val)) AlertsDB.updateRule('rule_ram_high', { threshold: val });
    }
    if (updates.network_anomaly_multiplier !== undefined) {
      const val = parseFloat(updates.network_anomaly_multiplier);
      if (!Number.isNaN(val)) AlertsDB.updateRule('rule_net_anomaly', { threshold: val });
    }

    res.json({ success: true, message: 'Ayarlar güncellendi' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Send test webhook notification (Owner only)
router.post('/test-notification', authService.requireOwner(), async (req, res) => {
  try {
    const { channel } = req.body; // 'discord', 'telegram', 'slack', or 'all'
    const results = await alertService.sendTestNotification(channel || 'all');
    res.json({ success: true, results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Auto-detect Telegram Chat ID from recent messages sent to the bot (Owner only)
router.post('/telegram-get-chat-id', authService.requireOwner(), async (req, res) => {
  const { botToken } = req.body;
  if (!botToken) {
    return res.status(400).json({ error: 'Önce bot tokeninizi girmelisiniz.' });
  }

  let cleanToken = botToken.trim();
  if (cleanToken.toLowerCase().startsWith('bot')) {
    cleanToken = cleanToken.replace(/^bot/i, '');
  }

  try {
    const axios = (await import('axios')).default;
    const response = await axios.get(`https://api.telegram.org/bot${cleanToken}/getUpdates`, { timeout: 8000 });
    const updates = response.data.result || [];
    if (updates.length === 0) {
      return res.status(404).json({
        error: 'Henüz bota bir mesaj bulunamadı. Lütfen önce Telegram uygulamasından botunuza /start veya bir mesaj gönderin, sonra tekrar tıklayın.'
      });
    }

    // Get the latest update with a message or channel post
    const lastUpdate = [...updates].reverse().find(u => u.message?.chat?.id || u.channel_post?.chat?.id);
    const chatId = lastUpdate?.message?.chat?.id || lastUpdate?.channel_post?.chat?.id;
    const senderName = lastUpdate?.message?.from?.first_name || lastUpdate?.channel_post?.chat?.title || 'Kullanıcı';

    if (!chatId) {
      return res.status(404).json({ error: 'Chat ID bulunamadı. Lütfen botunuza Telegram\'dan bir mesaj gönderin.' });
    }

    res.json({ success: true, chatId: String(chatId), senderName });
  } catch (err) {
    const errorDesc = err.response?.data?.description || err.message;
    res.status(500).json({ error: `Telegram Hatası: ${errorDesc}` });
  }
});

export default router;

