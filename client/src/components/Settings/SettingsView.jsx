import React, { useState, useEffect, useCallback } from 'react';
import {
  Settings,
  Palette,
  Clock,
  Users,
  Bell,
  Shield,
  Server,
  Key,
  Save,
  LogOut,
  Info,
  Send,
  Sliders,
  MessageSquare,
  Code2,
  Sparkles,
  RotateCcw,
  Check,
  Copy,
  Globe,
  Monitor,
  Sun,
  Moon,
  UserPlus,
  Trash2,
  Terminal,
  Mail
} from 'lucide-react';
import axios from 'axios';
import { useDock } from '../../context/DockContext';
import { copyToClipboard } from '../../utils/clipboard';
import {
  COMMON_TIMEZONES,
  SERVER_TIMEZONES,
  resolveTimezone,
  formatDateTime,
  getTimezoneOffsetBadge,
  getBrowserTimezone
} from '../../utils/time';

const DEFAULT_TITLE_EN = '[{{level}}] {{title}} - {{container}}';
const DEFAULT_BODY_EN =
  'Container: {{container}}\nStack: {{project}}\nLevel: {{level}}\nDetails: {{message}}\nCPU: {{cpu}} | RAM: {{memory}}\nTime: {{time}}';

const DEFAULT_TITLE_TR = '[{{level}}] {{title}} - {{container}}';
const DEFAULT_BODY_TR =
  'Konteyner: {{container}}\nStack: {{project}}\nSeviye: {{level}}\nDetay: {{message}}\nCPU: {{cpu}} | RAM: {{memory}}\nZaman: {{time}}';

export default function SettingsView() {
  const {
    dockerStatus,
    currentUser,
    smtpConfigured,
    cliResetCommand,
    checkAuthStatus,
    logout,
    showToast,
    nodes = [],
    selectedNodeId,
    selectNode,
    fetchNodes,
    createNode,
    deleteNode,
    setActiveTab,
    settingsSection,
    setSettingsSection,
    appearance,
    updateAppearance,
    timezones,
    updateTimezones,
    fetchGlobalSettings,
    lang,
    t
  } = useDock();

  const isOwner = currentUser?.role === 'owner';
  const isAdminRole = currentUser?.role === 'admin';
  const activeSection =
    !isOwner && settingsSection === 'notifications'
      ? 'appearance'
      : settingsSection || 'appearance';

  // Live clock tick for timezone preview
  const [nowTs, setNowTs] = useState(() => Date.now());
  const [copiedSsh, setCopiedSsh] = useState(false);
  const [copiedCli, setCopiedCli] = useState(false);

  // Multi-Node (Agent Hub) Management State
  const [newNodeName, setNewNodeName] = useState('');
  const [creatingNode, setCreatingNode] = useState(false);
  const [masterUrlInput, setMasterUrlInput] = useState(() => {
    if (typeof window !== 'undefined' && window.location?.host && !window.location.host.includes('localhost')) {
      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      return `${proto}://${window.location.host}`;
    }
    return 'wss://your-server-domain';
  });
  const [activeSetupNode, setActiveSetupNode] = useState(null); // Node whose docker run command is displayed
  const [copiedNodeCmd, setCopiedNodeCmd] = useState(false);

  // Notification & System Settings State
  const [settings, setSettings] = useState({
    discord_webhook_url: '',
    telegram_bot_token: '',
    telegram_chat_id: '',
    slack_webhook_url: '',
    notifications_enabled: 'true',
    notification_lang: 'en',
    cpu_threshold: '85',
    memory_threshold: '85',
    network_anomaly_multiplier: '4',
    metrics_retention_hours: '24',
    notification_title_template: DEFAULT_TITLE_EN,
    notification_body_template: DEFAULT_BODY_EN,
    smtp_host: '',
    smtp_port: '587',
    smtp_user: '',
    smtp_pass: '',
    smtp_from: ''
  });

  const [detectedOsTz, setDetectedOsTz] = useState(timezones?.detectedOsTimezone || 'UTC');
  const [testingChannel, setTestingChannel] = useState(null);
  const [detectingChatId, setDetectingChatId] = useState(false);
  const [savingNotifications, setSavingNotifications] = useState(false);
  const [savingSmtp, setSavingSmtp] = useState(false);
  const [showSmtpForm, setShowSmtpForm] = useState(false);

  // Users Management State (Admin)
  const [usersList, setUsersList] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState('admin');
  const [creatingUser, setCreatingUser] = useState(false);

  // Admin resetting another user's password inline
  const [resetTargetUserId, setResetTargetUserId] = useState(null);
  const [resetTargetPassword, setResetTargetPassword] = useState('');

  // Own Password Change State
  const [currentPassword, setCurrentPassword] = useState('');
  const [ownNewPassword, setOwnNewPassword] = useState('');
  const [ownConfirmPassword, setOwnConfirmPassword] = useState('');
  const [updatingOwnPwd, setUpdatingOwnPwd] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNowTs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const loadSettings = useCallback(async () => {
    try {
      const res = await axios.get('/api/settings');
      const data = res.data || {};
      setSettings((prev) => ({
        ...prev,
        ...data,
        notification_lang: data.notification_lang === 'tr' ? 'tr' : 'en',
        smtp_pass: data.smtp_pass_configured ? '••••••••' : '',
        notification_title_template: data.notification_title_template || DEFAULT_TITLE_EN,
        notification_body_template: data.notification_body_template || DEFAULT_BODY_EN
      }));
      if (data._serverTimeInfo?.detectedOsTimezone) {
        setDetectedOsTz(data._serverTimeInfo.detectedOsTimezone);
      }
    } catch (err) {
      console.warn('Error loading settings:', err);
    }
  }, []);

  const loadUsers = useCallback(async () => {
    if (!isOwner) return;
    setLoadingUsers(true);
    try {
      const res = await axios.get('/api/auth/users');
      setUsersList(res.data?.users || []);
    } catch (err) {
      console.warn('Error loading users:', err);
    } finally {
      setLoadingUsers(false);
    }
  }, [isOwner]);

  useEffect(() => {
    loadSettings();
    loadUsers();
  }, [loadSettings, loadUsers]);

  useEffect(() => {
    if (activeSection === 'users' && isOwner) {
      loadUsers();
    }
    if (activeSection === 'nodes') {
      fetchNodes();
    }
  }, [activeSection, isOwner, loadUsers, fetchNodes]);

  // Create new remote agent node (Admin only)
  const handleCreateNodeSubmit = async (e) => {
    e.preventDefault();
    if (!newNodeName.trim() || newNodeName.trim().length < 2) {
      showToast(t('Sunucu adı en az 2 karakter olmalıdır.', 'Server name must be at least 2 characters.'), 'error');
      return;
    }
    setCreatingNode(true);
    try {
      const res = await createNode(newNodeName.trim());
      if (res.success && res.node) {
        setNewNodeName('');
        setActiveSetupNode(res.node);
      }
    } finally {
      setCreatingNode(false);
    }
  };

  const buildAgentDockerRunCommand = (nodeObj) => {
    const tokenStr = nodeObj?.token || 'GENERATED_TOKEN';
    const masterTarget = (masterUrlInput || 'wss://your-server-domain').trim();
    return `docker run -d --name docktab-agent --restart unless-stopped \\
  -v /var/run/docker.sock:/var/run/docker.sock \\
  -e MODE=agent \\
  -e MASTER_URL=${masterTarget} \\
  -e AGENT_TOKEN=${tokenStr} \\
  docktab:latest`;
  };

  // Create new user from inside panel (Admin only)
  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!newUsername.trim() || newUsername.trim().length < 3) {
      showToast('Kullanıcı adı en az 3 karakter olmalıdır.', 'error');
      return;
    }
    if (!newUserPassword || newUserPassword.length < 4) {
      showToast('Şifre en az 4 karakter olmalıdır.', 'error');
      return;
    }

    setCreatingUser(true);
    try {
      const res = await axios.post('/api/auth/users', {
        username: newUsername.trim(),
        email: newUserEmail.trim(),
        password: newUserPassword,
        role: newUserRole
      });
      showToast(res.data?.message || 'Kullanıcı oluşturuldu!', 'success');
      setNewUsername('');
      setNewUserEmail('');
      setNewUserPassword('');
      setNewUserRole('admin');
      loadUsers();
    } catch (err) {
      showToast(err.response?.data?.error || err.message, 'error');
    } finally {
      setCreatingUser(false);
    }
  };

  // Change user role (Admin only)
  const handleRoleChange = async (userId, nextRole) => {
    try {
      const res = await axios.put(`/api/auth/users/${userId}`, { role: nextRole });
      showToast(res.data?.message || 'Rol güncellendi.', 'success');
      loadUsers();
    } catch (err) {
      showToast(err.response?.data?.error || err.message, 'error');
    }
  };

  // Admin reset password for specific user
  const handleAdminResetUserPassword = async (userId) => {
    if (!resetTargetPassword || resetTargetPassword.length < 4) {
      showToast('Yeni şifre en az 4 karakter olmalıdır.', 'error');
      return;
    }
    try {
      const res = await axios.put(`/api/auth/users/${userId}`, { newPassword: resetTargetPassword });
      showToast(res.data?.message || 'Kullanıcı şifresi güncellendi!', 'success');
      setResetTargetUserId(null);
      setResetTargetPassword('');
    } catch (err) {
      showToast(err.response?.data?.error || err.message, 'error');
    }
  };

  // Delete user (Admin only)
  const handleDeleteUser = async (userObj) => {
    if (!window.confirm(`"${userObj.username}" kullanıcısını silmek istediğinize emin misiniz?`)) return;
    try {
      const res = await axios.delete(`/api/auth/users/${userObj.id}`);
      showToast(res.data?.message || 'Kullanıcı silindi.', 'success');
      loadUsers();
    } catch (err) {
      showToast(err.response?.data?.error || err.message, 'error');
    }
  };

  // Change own password
  const handleChangeOwnPassword = async (e) => {
    e.preventDefault();
    if (ownNewPassword !== ownConfirmPassword) {
      showToast('Yeni şifreler birbiriyle eşleşmiyor!', 'error');
      return;
    }
    if (!ownNewPassword || ownNewPassword.length < 4) {
      showToast('Yeni şifre en az 4 karakter olmalıdır.', 'error');
      return;
    }

    setUpdatingOwnPwd(true);
    try {
      const res = await axios.post('/api/auth/change-password', {
        currentPassword,
        newPassword: ownNewPassword
      });
      showToast(res.data?.message || 'Şifreniz güncellendi!', 'success');
      setCurrentPassword('');
      setOwnNewPassword('');
      setOwnConfirmPassword('');
    } catch (err) {
      showToast(err.response?.data?.error || err.message, 'error');
    } finally {
      setUpdatingOwnPwd(false);
    }
  };

  const handleSaveSmtp = async (e) => {
    e.preventDefault();
    setSavingSmtp(true);
    try {
      await axios.post('/api/settings', {
        smtp_host: settings.smtp_host,
        smtp_port: settings.smtp_port,
        smtp_user: settings.smtp_user,
        smtp_pass: settings.smtp_pass,
        smtp_from: settings.smtp_from
      });
      showToast('SMTP ayarları güncellendi!', 'success');
      checkAuthStatus();
    } catch (err) {
      showToast(err.response?.data?.error || err.message, 'error');
    } finally {
      setSavingSmtp(false);
    }
  };

  const handleSaveNotifications = async () => {
    setSavingNotifications(true);
    try {
      await axios.post('/api/settings', {
        discord_webhook_url: settings.discord_webhook_url,
        telegram_bot_token: settings.telegram_bot_token,
        telegram_chat_id: settings.telegram_chat_id,
        slack_webhook_url: settings.slack_webhook_url,
        notifications_enabled: settings.notifications_enabled,
        notification_lang: settings.notification_lang === 'tr' ? 'tr' : 'en',
        cpu_threshold: settings.cpu_threshold,
        memory_threshold: settings.memory_threshold,
        network_anomaly_multiplier: settings.network_anomaly_multiplier,
        metrics_retention_hours: settings.metrics_retention_hours,
        notification_title_template: settings.notification_title_template,
        notification_body_template: settings.notification_body_template
      });
      showToast(t('Bildirim kuralları ve mesaj şablonu kaydedildi!', 'Notification rules and message template saved!'), 'success');
      fetchGlobalSettings();
    } catch (err) {
      showToast(`${t('Hata:', 'Error:')} ${err.response?.data?.error || err.message}`, 'error');
    } finally {
      setSavingNotifications(false);
    }
  };

  const handleTestNotification = async (channel) => {
    setTestingChannel(channel);
    try {
      await axios.post('/api/settings', {
        discord_webhook_url: settings.discord_webhook_url,
        telegram_bot_token: settings.telegram_bot_token,
        telegram_chat_id: settings.telegram_chat_id,
        slack_webhook_url: settings.slack_webhook_url,
        notification_lang: settings.notification_lang === 'tr' ? 'tr' : 'en',
        notification_title_template: settings.notification_title_template,
        notification_body_template: settings.notification_body_template
      });

      const res = await axios.post('/api/settings/test-notification', { channel });
      if (res.data.results?.[channel]) {
        showToast(`${channel.toUpperCase()} bildirim testi başarıyla gönderildi!`, 'success');
      } else {
        const errorDetail = res.data.results?.[`${channel}Error`];
        showToast(
          errorDetail
            ? `${channel.toUpperCase()} Hatası: ${errorDetail}`
            : `${channel.toUpperCase()} bildirimi gönderilemedi. Bilgileri kontrol edin.`,
          'error'
        );
      }
    } catch (err) {
      showToast(`Test hatası: ${err.message}`, 'error');
    } finally {
      setTestingChannel(null);
    }
  };

  const handleAutoDetectChatId = async () => {
    if (!settings.telegram_bot_token) {
      showToast('Önce Telegram Bot Token alanını doldurmalısınız.', 'error');
      return;
    }
    setDetectingChatId(true);
    try {
      const res = await axios.post('/api/settings/telegram-get-chat-id', {
        botToken: settings.telegram_bot_token
      });
      if (res.data.chatId) {
        setSettings((prev) => ({ ...prev, telegram_chat_id: res.data.chatId }));
        showToast(`Chat ID bulundu (${res.data.senderName}: ${res.data.chatId})!`, 'success');
      }
    } catch (err) {
      showToast(err.response?.data?.error || err.message, 'error');
    } finally {
      setDetectingChatId(false);
    }
  };

  const insertToken = (token) => {
    setSettings((prev) => ({
      ...prev,
      notification_body_template: (prev.notification_body_template || '') + ' ' + token
    }));
  };

  const loadDefaultTemplate = (targetLang = 'en') => {
    const isTr = targetLang === 'tr';
    setSettings((prev) => ({
      ...prev,
      notification_title_template: isTr ? DEFAULT_TITLE_TR : DEFAULT_TITLE_EN,
      notification_body_template: isTr ? DEFAULT_BODY_TR : DEFAULT_BODY_EN
    }));
    showToast(
      isTr
        ? t('Türkçe varsayılan bildirim şablonu yüklendi.', 'Turkish default notification template loaded.')
        : t('İngilizce varsayılan bildirim şablonu yüklendi.', 'English default notification template loaded.'),
      'info'
    );
  };

  const availableTokens = [
    { token: '{{container}}', label: 'Konteyner Adı' },
    { token: '{{project}}', label: 'Stack / Proje' },
    { token: '{{level}}', label: 'Alarm Seviyesi' },
    { token: '{{title}}', label: 'Başlık' },
    { token: '{{message}}', label: 'Detaylı Açıklama' },
    { token: '{{cpu}}', label: 'CPU %' },
    { token: '{{memory}}', label: 'RAM Kullanımı' },
    { token: '{{time}}', label: 'Zaman Damgası' }
  ];

  // Live preview using configured server timezone and notification language
  const resolvedDisplayTz = resolveTimezone(timezones?.displayTimezone);
  const resolvedServerTz = resolveTimezone(timezones?.serverTimezone, detectedOsTz);
  const previewIsTr = settings.notification_lang === 'tr';

  const demoContext = {
    container: 'production-api',
    project: 'backend-stack',
    level: 'CRITICAL',
    title: previewIsTr ? 'Yüksek CPU Tüketimi' : 'High CPU Usage',
    message: previewIsTr
      ? 'Konteyner CPU kullanımı %89 seviyesine ulaştı.'
      : 'Container CPU usage reached 89.4% (Threshold: 85%).',
    cpu: previewIsTr ? '%89.4' : '89.4%',
    memory: previewIsTr ? '412 MB (%80.5)' : '412 MB (80.5%)',
    time: formatDateTime(nowTs, resolvedServerTz, detectedOsTz)
  };

  const previewTitle = (settings.notification_title_template || DEFAULT_TITLE_EN).replace(
    /\{\{\s*(\w+)\s*\}\}/g,
    (_, k) => demoContext[k] || `{{${k}}}`
  );
  const previewBody = (settings.notification_body_template || DEFAULT_BODY_EN).replace(
    /\{\{\s*(\w+)\s*\}\}/g,
    (_, k) => demoContext[k] || `{{${k}}}`
  );

  const sections = [
    { id: 'appearance', label: t('Görünüm & Tema', 'Appearance & Theme'), icon: Palette },
    { id: 'nodes', label: t('Sunucular / Nodes', 'Servers / Nodes'), icon: Server },
    { id: 'timezone', label: t('Saat & Zaman Dilimi', 'Time & Timezone'), icon: Clock },
    { id: 'users', label: t('Kullanıcılar', 'Users'), icon: Users },
    ...(isOwner ? [{ id: 'notifications', label: t('Bildirim Sistemi', 'Notifications'), icon: Bell }] : []),
    { id: 'system', label: t('Docker & Sistem', 'Docker & System'), icon: Shield }
  ];

  const themeOptions = [
    {
      id: 'midnight',
      name: t('Uptime Charcoal', 'Uptime Charcoal'),
      desc: t('Varsayılan Uptime Kuma mat kömür arayüzü (#0E1117 / #161B22)', 'Default Uptime Kuma matte charcoal interface (#0E1117 / #161B22)'),
      previewBg: '#0E1117',
      previewCard: '#161B22',
      previewBorder: '#2D333B',
      icon: Moon
    },
    {
      id: 'oled',
      name: t('OLED Tam Siyah', 'OLED Pitch Black'),
      desc: t('Sıfır parlama, maksimum kontrast (#000000)', 'Zero glare, maximum contrast (#000000)'),
      previewBg: '#000000',
      previewCard: '#121216',
      previewBorder: '#27272A',
      icon: Monitor
    },
    {
      id: 'nord',
      name: 'Nord / Soft Slate',
      desc: t('Uzun izleme seansları için yumuşak gri-mavi ton', 'Soft slate-blue tone for extended monitoring'),
      previewBg: '#19202C',
      previewCard: '#232C3D',
      previewBorder: '#334059',
      icon: Globe
    },
    {
      id: 'light',
      name: t('Açık Mod (Light)', 'Light Mode'),
      desc: t('Ferah ve yüksek okunabilir gündüz teması', 'Crisp and high-readability daytime theme'),
      previewBg: '#F1F5F9',
      previewCard: '#FFFFFF',
      previewBorder: '#CBD5E1',
      icon: Sun
    }
  ];

  const accentOptions = [
    { id: 'blue', name: t('Okyanus Mavisi', 'Ocean Blue'), color: '#2563EB' },
    { id: 'emerald', name: t('Zümrüt Yeşili', 'Emerald Green'), color: '#10B981' },
    { id: 'violet', name: t('Siber Mor', 'Cyber Violet'), color: '#8B5CF6' },
    { id: 'cyan', name: t('Turkuaz', 'Cyan'), color: '#06B6D4' },
    { id: 'amber', name: t('Kehribar', 'Amber'), color: '#F59E0B' },
    { id: 'rose', name: t('Yakut Kırmızı', 'Ruby Rose'), color: '#F43F5E' }
  ];

  const sshSnippet = 'ssh -nNT -L 2375:/var/run/docker.sock root@your-server-ip';
  const resetCmd = cliResetCommand || 'docker exec -it docktab npm run reset-password';

  return (
    <div className="space-y-6 max-w-6xl mx-auto">

      {/* Page Header */}
      <div>
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <Settings className="text-blue-500" />
          <span>{t('Uygulama, Kullanıcı & Sistem Ayarları', 'Application, User & System Settings')}</span>
        </h2>
        <p className="text-sm text-slate-400 mt-1">
          {t(
            'Arayüz görünümünü, zaman dilimlerini, yetkili kullanıcı hesaplarını ve bildirim şablonlarını yönetin.',
            'Manage interface appearance, timezones, authorized user accounts, and notification templates.'
          )}
        </p>
      </div>

      {/* Category Navigation Tabs */}
      <div className="flex items-center gap-1.5 bg-slate-900/80 p-1.5 rounded-2xl border border-slate-800 overflow-x-auto">
        {sections.map((sec) => {
          const Icon = sec.icon;
          const isActive = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => setSettingsSection(sec.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${
                isActive
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Icon size={16} />
              <span>{sec.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==========================================
          1. APPEARANCE / GÖRÜNÜM SECTION
          ========================================== */}
      {activeSection === 'appearance' && (
        <div className="space-y-6 animate-in fade-in duration-150">
          {/* Theme Mode Cards */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
              <Palette className="text-blue-400" size={18} />
              <div>
                <h3 className="font-bold text-white text-base">{t('Tema Modu', 'Theme Mode')}</h3>
                <p className="text-xs text-slate-400">{t('Seçiminiz anında tüm ekranlara uygulanır ve kaydedilir.', 'Your choice is applied immediately across all views.')}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {themeOptions.map((t) => {
                const Icon = t.icon;
                const selected = appearance.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      updateAppearance({ theme: t.id });
                      showToast(`Tema "${t.name}" olarak değiştirildi`, 'success');
                    }}
                    className={`text-left p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 bg-slate-900 ${
                      selected
                        ? 'border-blue-500 ring-2 ring-blue-500/35 shadow-md'
                        : 'border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {/* Mini UI Preview Swatch (Isolated inline colors so each theme preview stays true!) */}
                    <div
                      style={{ backgroundColor: t.previewBg, borderColor: t.previewBorder }}
                      className="w-full h-16 rounded-xl border p-2.5 flex flex-col justify-between overflow-hidden shadow-inner"
                    >
                      <div className="flex items-center justify-between">
                        <span
                          style={{ backgroundColor: t.previewCard, borderColor: t.previewBorder }}
                          className="w-12 h-2.5 rounded-full border"
                        />
                        <span className="w-4 h-2.5 rounded-full bg-blue-500" />
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <div
                          style={{ backgroundColor: t.previewCard, borderColor: t.previewBorder }}
                          className="h-5 rounded-md border"
                        />
                        <div
                          style={{ backgroundColor: t.previewCard, borderColor: t.previewBorder }}
                          className="h-5 rounded-md border"
                        />
                        <div
                          style={{ backgroundColor: t.previewCard, borderColor: t.previewBorder }}
                          className="h-5 rounded-md border"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white text-sm flex items-center gap-1.5">
                          <Icon size={14} className="text-blue-400" />
                          <span>{t.name}</span>
                        </span>
                        {selected && (
                          <span
                            className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center"
                          >
                            <Check size={12} />
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Accent Color & Density */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Accent Color Picker */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
              <div className="pb-3 border-b border-slate-800">
                <h3 className="font-bold text-white text-base">{t('Vurgu Rengi (Accent)', 'Accent Color')}</h3>
                <p className="text-xs text-slate-400 mt-0.5">{t('Butonlar, aktif sekmeler ve vurgu halkalarının ana rengi.', 'Primary color for buttons, active tabs, and focus rings.')}</p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {accentOptions.map((acc) => {
                  const selected = appearance.accent === acc.id;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => updateAppearance({ accent: acc.id })}
                      className={`flex items-center gap-2.5 p-3 rounded-xl border text-xs font-semibold transition-all bg-slate-900 ${
                        selected
                          ? 'border-blue-500 ring-2 ring-blue-500/30 text-white'
                          : 'border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <span
                        data-keep-white="true"
                        style={{ backgroundColor: acc.color }}
                        className="w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-white shadow-sm"
                      >
                        {selected && <Check size={12} />}
                      </span>
                      <span className="truncate">{t(acc.name)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* UI Density */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
              <div className="pb-3 border-b border-slate-800">
                <h3 className="font-bold text-white text-base">{t('Arayüz Yoğunluğu', 'Interface Density')}</h3>
                <p className="text-xs text-slate-400 mt-0.5">{t('Çok sayıda konteyner barındıran sunucular için kompakt görünüm.', 'Compact view for servers hosting many containers.')}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => updateAppearance({ density: 'comfortable' })}
                  className={`p-4 rounded-xl border text-left transition-all bg-slate-900 ${
                    appearance.density !== 'compact'
                      ? 'border-blue-500 ring-2 ring-blue-500/30'
                      : 'border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white text-sm">{t('Standart (Ferah)', 'Standard (Spacious)')}</span>
                    {appearance.density !== 'compact' && <Check size={15} className="text-blue-400" />}
                  </div>
                  <p className="text-xs text-slate-400 mt-1">{t('Varsayılan kart boşlukları ve okuma boyutu.', 'Default card spacing and readable size.')}</p>
                </button>

                <button
                  type="button"
                  onClick={() => updateAppearance({ density: 'compact' })}
                  className={`p-4 rounded-xl border text-left transition-all bg-slate-900 ${
                    appearance.density === 'compact'
                      ? 'border-blue-500 ring-2 ring-blue-500/30'
                      : 'border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white text-sm">{t('Kompakt (Yoğun)', 'Compact (Dense)')}</span>
                    {appearance.density === 'compact' && <Check size={15} className="text-blue-400" />}
                  </div>
                  <p className="text-xs text-slate-400 mt-1">{t('Tek ekrana daha fazla servis ve tablo satırı sığdırır.', 'Fits more services and table rows on a single screen.')}</p>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==========================================
          1.5 SUNUCULAR / NODES (MULTI-NODE AGENT HUB)
          ========================================== */}
      {activeSection === 'nodes' && (
        <div className="space-y-6 animate-in fade-in duration-150">
          {/* Add New Remote Server Card (Owner Only) */}
          {isOwner && (
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2.5">
                  <Server className="text-blue-400" size={19} />
                  <div>
                    <h3 className="font-bold text-white text-base">
                      {t('Yeni Uzak Sunucu (Agent Node) Ekle', 'Add New Remote Server (Agent Node)')}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {t(
                        'Tek bir Docker komutuyla uzak VDS sunucularınızı bu Master panele bağlayın ve tüm konteynerları merkezi olarak yönetin.',
                        'Connect your remote VDS servers to this Master panel with a single Docker command and manage all containers centrally.'
                      )}
                    </p>
                  </div>
                </div>
                <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-[11px] font-mono">
                  ● Watchdog (15s) Aktif
                </span>
              </div>

              <form onSubmit={handleCreateNodeSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-5">
                  <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                    {t('Sunucu Adı', 'Server Name')}
                  </label>
                  <input
                    type="text"
                    value={newNodeName}
                    onChange={(e) => setNewNodeName(e.target.value)}
                    placeholder={t('Örn: EU-Frankfurt-VDS veya Prod-DB-Node', 'e.g. EU-Frankfurt-VDS or Prod-DB-Node')}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="md:col-span-5">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-300">
                      {t('Master WebSocket Adresi (MASTER_URL)', 'Master WebSocket URL (MASTER_URL)')}
                    </label>
                    {typeof window !== 'undefined' && window.location?.host && (
                      <button
                        type="button"
                        onClick={() => {
                          const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
                          setMasterUrlInput(`${proto}://${window.location.host}`);
                        }}
                        className="text-[10px] font-mono text-blue-400 hover:underline"
                      >
                        {t('Mevcut Adresi Kullan', 'Use Current Host')}
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={masterUrlInput}
                    onChange={(e) => setMasterUrlInput(e.target.value)}
                    placeholder="wss://SUNUCU_DOMAIN_ADRESIN"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-cyan-300 font-mono placeholder-slate-500 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="md:col-span-2">
                  <button
                    type="submit"
                    disabled={creatingNode}
                    className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold shadow-md shadow-blue-600/25 transition-all"
                  >
                    <Server size={15} />
                    <span>{creatingNode ? t('Üretiliyor...', 'Creating...') : t('Oluştur', 'Create')}</span>
                  </button>
                </div>
              </form>

              {/* Generated One-Command Install Box */}
              {activeSetupNode && (
                <div className="mt-4 p-4 rounded-xl bg-slate-950 border border-emerald-500/40 space-y-3 animate-in fade-in duration-150">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] font-mono font-bold">
                          AGENT_TOKEN HAZIR
                        </span>
                        <h4 className="font-bold text-white text-sm">
                          {activeSetupNode.name} — {t('Tek Komutla Ajan Kurulumu', 'One-Command Agent Setup')}
                        </h4>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        {t(
                          'Aşağıdaki komutu uzak sunucunuzun terminalinde çalıştırın. Ajan otomatik bağlanacak ve 2-3 saniye içinde veriler akmaya başlayacaktır:',
                          'Run the command below in your remote server terminal. The agent will connect automatically and start streaming within 2-3 seconds:'
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          const cmd = buildAgentDockerRunCommand(activeSetupNode);
                          const ok = await copyToClipboard(cmd);
                          if (ok) {
                            setCopiedNodeCmd(true);
                            showToast(t('Kurulum komutu panoya kopyalandı!', 'Install command copied to clipboard!'), 'success');
                            setTimeout(() => setCopiedNodeCmd(false), 2500);
                          }
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
                      >
                        {copiedNodeCmd ? <Check size={14} /> : <Copy size={14} />}
                        <span>{copiedNodeCmd ? t('Kopyalandı!', 'Copied!') : t('Komutu Kopyala', 'Copy Command')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveSetupNode(null)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
                      >
                        {t('Kapat', 'Close')}
                      </button>
                    </div>
                  </div>

                  <pre className="p-3.5 rounded-lg bg-[#05070D] border border-slate-800 text-emerald-400 font-mono text-xs overflow-x-auto leading-relaxed select-all">
                    {buildAgentDockerRunCommand(activeSetupNode)}
                  </pre>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
                    <span>
                      AGENT_TOKEN: <strong className="text-zinc-200">{activeSetupNode.token}</strong>
                    </span>
                    <span>
                      {t('Oto-Yeniden Bağlanma: 5 sn • Çökme Alarmı (Watchdog): 15 sn', 'Auto-Reconnect: 5s • Crash Watchdog: 15s')}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Registered Nodes Table / Cards */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Globe className="text-cyan-400" size={18} />
                <h3 className="font-bold text-white text-base">
                  {t('Kayıtlı Sunucular (Master & Agent Nodes)', 'Registered Servers (Master & Agent Nodes)')}
                </h3>
              </div>
              <span className="text-xs font-mono text-slate-400">
                {nodes.length} {t('Sunucu', 'Nodes')}
              </span>
            </div>

            <div className="space-y-3">
              {nodes.map((node) => {
                const isOnline = node.status === 'online';
                const isSelected = node.id === (selectedNodeId || 'local');
                return (
                  <div
                    key={node.id}
                    className={`p-4 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      isSelected
                        ? 'bg-slate-950 border-blue-500/50'
                        : 'bg-slate-950/70 border-slate-800'
                    }`}
                  >
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                      <span className="relative flex h-3 w-3 shrink-0 mt-1 sm:mt-0">
                        {isOnline && (
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                        )}
                        <span
                          className={`relative inline-flex rounded-full h-3 w-3 ${
                            isOnline ? 'bg-emerald-400' : 'bg-rose-500'
                          }`}
                        />
                      </span>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-white text-sm">
                            {node.id === 'local'
                              ? t('Local (Ana Sunucu)', 'Local (Master Host)')
                              : node.name}
                          </span>
                          <span
                            className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${
                              isOnline
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/25'
                                : 'bg-rose-500/10 text-rose-400 border border-rose-500/25'
                            }`}
                          >
                            {isOnline ? 'ONLINE' : 'OFFLINE'}
                          </span>
                          {node.isLocal && (
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/25">
                              MASTER
                            </span>
                          )}
                          {isSelected && (
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.07] text-zinc-200">
                              {t('Seçili', 'Active')}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-slate-400 mt-1">
                          {node.hostname && <span>Host: {node.hostname}</span>}
                          <span>
                            {t('Konteyner:', 'Containers:')} {node.runningCount ?? 0}/{node.containersCount ?? 0}
                          </span>
                          {isOnline && (
                            <span>
                              CPU: %{Number(node.cpuPercent || 0).toFixed(1)} • RAM: {Number(node.memoryMb || 0).toFixed(0)} MB
                            </span>
                          )}
                          {!node.isLocal && node.last_seen > 0 && (
                            <span>
                              {t('Son Sinyal:', 'Last Seen:')}{' '}
                              {formatDateTime(node.last_seen, resolvedDisplayTz, detectedOsTz)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => {
                          selectNode(node.id);
                          setActiveTab('dashboard');
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                          isSelected
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                        }`}
                      >
                        {isSelected ? t('Panoya Git', 'View Dashboard') : t('Bu Sunucuya Geç', 'Switch to Node')}
                      </button>

                      {!node.isLocal && isOwner && node.token && (
                        <button
                          type="button"
                          onClick={() => setActiveSetupNode(node)}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700 text-xs font-semibold transition-colors"
                          title={t('Docker Run Kurulum Komutunu Göster', 'Show Docker Run Install Command')}
                        >
                          <Terminal size={13} />
                          <span>{t('Kurulum Komutu', 'Install Cmd')}</span>
                        </button>
                      )}

                      {!node.isLocal && isOwner && (
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              window.confirm(
                                t(
                                  `"${node.name}" sunucusunu silmek istediğinize emin misiniz?`,
                                  `Are you sure you want to delete node "${node.name}"?`
                                )
                              )
                            ) {
                              if (activeSetupNode?.id === node.id) {
                                setActiveSetupNode(null);
                              }
                              deleteNode(node.id);
                            }
                          }}
                          className="p-2 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 text-rose-400 border border-rose-500/30 transition-colors"
                          title={t('Sunucuyu Sil', 'Delete Node')}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==========================================
          2. TIMEZONES / SAAT DİLİMLERİ SECTION
          ========================================== */}
      {activeSection === 'timezone' && (
        <div className="space-y-6 animate-in fade-in duration-150">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-blue-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Monitor size={14} />
                  <span>{t('Ekrandaki Saat Dilimi (Arayüz)', 'Display Timezone (UI)')}</span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300">
                  {getTimezoneOffsetBadge(resolvedDisplayTz)}
                </span>
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-white font-mono tracking-tight">
                {formatDateTime(nowTs, resolvedDisplayTz)}
              </div>
              <p className="text-xs text-slate-400">
                {t('Aktif Bölge:', 'Active Zone:')} <strong className="text-white font-mono">{resolvedDisplayTz}</strong>
                {timezones.displayTimezone === 'auto' && ` (${t('Tarayıcı:', 'Browser:')} ${getBrowserTimezone()})`}
              </p>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Server size={14} />
                  <span>{t('Sunucu Zaman Dilimi (Bildirimler)', 'Server Timezone (Alerts)')}</span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300">
                  {getTimezoneOffsetBadge(resolvedServerTz)}
                </span>
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-white font-mono tracking-tight">
                {formatDateTime(nowTs, resolvedServerTz, detectedOsTz)}
              </div>
              <p className="text-xs text-slate-400">
                {t('Aktif Sunucu Bölgesi:', 'Active Server Zone:')} <strong className="text-white font-mono">{resolvedServerTz}</strong> • {t('Konteyner OS:', 'Container OS:')}{' '}
                <code className="text-amber-400">{detectedOsTz}</code>
              </p>
            </div>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-5">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
              <Clock className="text-blue-400" size={18} />
              <div>
                <h3 className="font-bold text-white text-base">{t('Zaman Dilimi Yapılandırması', 'Timezone Configuration')}</h3>
                <p className="text-xs text-slate-400">
                  {t(
                    'Grafiklerin, uyarı günlüklerinin ve Telegram/Discord bildirimlerinin hangi saat dilimiyle gösterileceğini seçin.',
                    'Configure which timezone is used for charts, alert logs, and Telegram/Discord alerts.'
                  )}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-300 block">
                  {t('Ekrandaki Saat Dilimi (Grafikler & Tablolar)', 'Display Timezone (Charts & Tables)')}
                </label>
                <select
                  value={timezones.displayTimezone || 'auto'}
                  onChange={(e) => {
                    updateTimezones({ displayTimezone: e.target.value });
                    showToast(t('Ekran saat dilimi güncellendi!', 'Display timezone updated!'), 'success');
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-blue-500"
                >
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {t(tz.label)}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500">
                  {t(
                    'Üst çubuk saati, canlı grafiklerin X ekseni ve Uyarı Günlüğü tablosundaki zamanlar bu dilime göre gösterilir.',
                    'Top bar clock, live chart X-axis, and Alert Log timestamps are rendered according to this timezone.'
                  )}
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-300 block">
                  {t('Sunucu Zaman Dilimi (Telegram / Discord / Slack Bildirimleri)', 'Server Timezone (Telegram / Discord / Slack Alerts)')}
                </label>
                <select
                  disabled={!isOwner}
                  value={timezones.serverTimezone || 'Europe/Istanbul'}
                  onChange={(e) => {
                    updateTimezones({ serverTimezone: e.target.value });
                    showToast(t('Sunucu zaman dilimi güncellendi!', 'Server timezone updated!'), 'success');
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-blue-500 disabled:opacity-60"
                >
                  {SERVER_TIMEZONES.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {t(tz.label)}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500">
                  {t('VDS veya Docker imajınız UTC çalışsa bile bildirim şablonundaki', 'Even if your host or Docker image runs on UTC, the')}{' '}
                  <code className="text-blue-400">{'{{time}}'}</code> {t('değişkeni bu saat dilimine göre gönderilir.', 'variable in notifications will use this timezone.')}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==========================================
          3. USERS / KULLANICILAR SECTION
          ========================================== */}
      {activeSection === 'users' && (
        <div className="space-y-6 animate-in fade-in duration-150">
          {/* Role Summary Banner for non-Owner accounts */}
          {!isOwner && (
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 flex items-start gap-3">
              <Shield className={isAdminRole ? 'text-emerald-400 shrink-0 mt-0.5' : 'text-slate-400 shrink-0 mt-0.5'} size={18} />
              <div className="space-y-1">
                <h3 className="font-bold text-white text-sm">
                  {isAdminRole
                    ? t('Yönetici Hesabı (Konteyner Operatörü)', 'Admin Account (Container Operator)')
                    : t('İzleyici Hesabı (Salt Okunur)', 'Viewer Account (Read Only)')}
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {isAdminRole
                    ? t(
                        'Bu hesap konteynerları başlatabilir, durdurabilir ve yeniden başlatabilir. Kullanıcı yönetimi, bildirim kanalları, sunucu (node) ekleme/silme, SMTP ve sistem ayarları yalnızca Kurucu Yönetici (Owner) hesabı tarafından değiştirilebilir.',
                        'This account can start, stop, and restart containers. User management, notification channels, remote node management, SMTP, and system settings are restricted to the Owner account.'
                      )
                    : t(
                        'Bu hesap yalnızca izleme ve log okuma yetkisine sahiptir. Konteyner aksiyonları ve sistem ayarları kilitlidir.',
                        'This account has read-only monitoring and log viewing access. Container actions and system settings are locked.'
                      )}
                </p>
              </div>
            </div>
          )}

          {/* Owner Only: Closed Registration Info + CLI Password Reset Card */}
          {isOwner && (
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Terminal className="text-amber-400" size={18} />
                <div>
                  <h3 className="font-bold text-white text-base">{t('Kurtarma & Kapalı Kayıt Durumu', 'Recovery & Closed Registration Status')}</h3>
                  <p className="text-xs text-slate-400">
                    {t(
                      'Dışarıdan genel kayıt (Registration) kapalıdır. Yeni kullanıcılar yalnızca Kurucu (Owner) tarafından eklenebilir.',
                      'Public registration is closed. New users can only be created by the Owner.'
                    )}
                  </p>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold self-start sm:self-center ${
                  smtpConfigured
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                }`}
              >
                {smtpConfigured
                  ? t('● SMTP Aktif', '● SMTP Active')
                  : t('● SMTP Ayarlı Değil (CLI Kurtarma Aktif)', '● SMTP Not Configured (CLI Recovery Active)')}
              </span>
            </div>

            {!smtpConfigured && (
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                <p className="text-xs text-slate-300 leading-relaxed">
                  <strong>{t('SMTP sunucusu yapılandırılmadığı için', 'Because SMTP is not configured')},</strong>{' '}
                  {t(
                    'şifre unutulması durumunda VDS / sunucu terminalinizden aşağıdaki bağımsız CLI komutunu çalıştırarak herhangi bir kullanıcının şifresini',
                    'in case of a lost password, you can securely reset any user password via bcrypt from your host terminal using this standalone CLI command:'
                  )}{' '}
                  <code className="text-blue-400">bcrypt</code>{' '}
                  {t('ile güvenli şekilde sıfırlayabilirsiniz:', '')}
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 bg-slate-900 border border-slate-800 p-2.5 rounded-xl font-mono text-xs text-cyan-400 overflow-x-auto">
                    {resetCmd}
                  </code>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyToClipboard(resetCmd);
                      if (ok) {
                        setCopiedCli(true);
                        showToast(t('CLI sıfırlama komutu panoya kopyalandı!', 'CLI reset command copied to clipboard!'), 'success');
                        setTimeout(() => setCopiedCli(false), 2000);
                      }
                    }}
                    className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 shrink-0"
                  >
                    {copiedCli ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                    <span>{copiedCli ? t('Kopyalandı', 'Copied') : t('Kopyala', 'Copy')}</span>
                  </button>
                </div>
              </div>
            )}

            {isOwner && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowSmtpForm((v) => !v)}
                  className="text-xs text-blue-400 hover:underline flex items-center gap-1.5 font-semibold"
                >
                  <Mail size={13} />
                  <span>{showSmtpForm ? t('SMTP Ayarlarını Gizle', 'Hide SMTP Settings') : t('İsteğe Bağlı SMTP Sunucusu Yapılandır', 'Configure Optional SMTP Server')}</span>
                </button>

                {showSmtpForm && (
                  <form onSubmit={handleSaveSmtp} className="mt-3 pt-3 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={settings.smtp_host}
                      onChange={(e) => setSettings({ ...settings, smtp_host: e.target.value })}
                      placeholder={t('SMTP Host (örn: smtp.gmail.com)', 'SMTP Host (e.g. smtp.gmail.com)')}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                    <input
                      type="text"
                      value={settings.smtp_port}
                      onChange={(e) => setSettings({ ...settings, smtp_port: e.target.value })}
                      placeholder="Port (587)"
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                    <input
                      type="text"
                      value={settings.smtp_user}
                      onChange={(e) => setSettings({ ...settings, smtp_user: e.target.value })}
                      placeholder={t('SMTP Kullanıcı / E-posta', 'SMTP User / Email')}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                    <input
                      type="password"
                      value={settings.smtp_pass}
                      onChange={(e) => setSettings({ ...settings, smtp_pass: e.target.value })}
                      placeholder={t('SMTP Şifresi / App Password', 'SMTP Password / App Password')}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                    <input
                      type="text"
                      value={settings.smtp_from}
                      onChange={(e) => setSettings({ ...settings, smtp_from: e.target.value })}
                      placeholder={t('Gönderici Adresi (noreply@...)', 'Sender Address (noreply@...)')}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="submit"
                      disabled={savingSmtp}
                      data-keep-white="true"
                      className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
                    >
                      {savingSmtp ? t('Kaydediliyor...', 'Saving...') : t('SMTP Kaydet', 'Save SMTP')}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
          )}

          {/* Owner Only: Registered Users Table & Add New User */}
          {isOwner && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left 2 Cols: Users Table */}
              <div className="lg:col-span-2 bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                  <div className="flex items-center gap-2">
                    <Users className="text-blue-400" size={18} />
                    <h3 className="font-bold text-white text-base">
                      {t('Kayıtlı Kullanıcılar', 'Registered Users')} ({usersList.length})
                    </h3>
                  </div>
                  <span className="text-xs text-slate-400">{t('Yalnızca Kurucu (Owner) Yetkisi', 'Owner Only')}</span>
                </div>

                {loadingUsers && usersList.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">{t('Kullanıcılar yükleniyor...', 'Loading users...')}</div>
                ) : (
                  <div className="space-y-2.5">
                    {usersList.map((u) => {
                      const isSelf = Number(u.id) === Number(currentUser?.id);
                      const isUserOwner = u.role === 'owner';
                      const isResetting = resetTargetUserId === u.id;

                      return (
                        <div
                          key={u.id}
                          className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-white text-sm">{u.username}</span>
                                {isSelf && (
                                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-400 border border-blue-500/30 font-semibold">
                                    {t('Aktif Hesabınız', 'Active Account')}
                                  </span>
                                )}
                                <span
                                  className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                                    isUserOwner
                                      ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                                      : u.role === 'admin'
                                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                        : 'bg-slate-800 text-slate-300'
                                  }`}
                                >
                                  {isUserOwner ? 'OWNER' : u.role === 'admin' ? 'ADMIN' : t('Viewer (İzleyici)', 'Viewer')}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-3 flex-wrap">
                                {u.email && <span>{u.email}</span>}
                                {u.last_login_at && (
                                  <span>{t('Son Giriş:', 'Last Login:')} {formatDateTime(u.last_login_at + 'Z', resolvedDisplayTz)}</span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 self-end sm:self-center">
                              {!isUserOwner && (
                                <select
                                  value={u.role}
                                  disabled={isSelf}
                                  onChange={(e) => handleRoleChange(u.id, e.target.value)}
                                  className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none disabled:opacity-50"
                                  title={t('Kullanıcı Rolü', 'User Role')}
                                >
                                  <option value="admin">{t('Admin (Konteyner Kontrolü - Ayarlar Kilitli)', 'Admin (Container Control - Settings Locked)')}</option>
                                  <option value="viewer">{t('Viewer (Salt Okunur İzleyici)', 'Viewer (Read Only)')}</option>
                                </select>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  setResetTargetUserId(isResetting ? null : u.id);
                                  setResetTargetPassword('');
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1"
                                title={t('Şifreyi Sıfırla', 'Reset Password')}
                              >
                                <Key size={12} />
                                <span>{t('Şifre', 'Password')}</span>
                              </button>

                              {!isSelf && !isUserOwner && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteUser(u)}
                                  className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 transition-colors"
                                  title={t('Kullanıcıyı Sil', 'Delete User')}
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>
                          </div>

                          {isResetting && (
                            <div className="pt-2 border-t border-slate-800 flex items-center gap-2">
                              <input
                                type="password"
                                value={resetTargetPassword}
                                onChange={(e) => setResetTargetPassword(e.target.value)}
                                placeholder={t(`"${u.username}" için yeni şifre girin...`, `Enter new password for "${u.username}"...`)}
                                className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
                              />
                              <button
                                type="button"
                                data-keep-white="true"
                                onClick={() => handleAdminResetUserPassword(u.id)}
                                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
                              >
                                {t('Kaydet', 'Save')}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Col: Create New User Form */}
              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
                <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
                  <UserPlus className="text-emerald-400" size={18} />
                  <h3 className="font-bold text-white text-base">{t('Yeni Kullanıcı Ekle', 'Add New User')}</h3>
                </div>

                <form onSubmit={handleCreateUser} className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-300">{t('Kullanıcı Adı', 'Username')}</label>
                    <input
                      type="text"
                      required
                      value={newUsername}
                      onChange={(e) => setNewUsername(e.target.value)}
                      placeholder={t('Örn: devops_ali', 'e.g. devops_john')}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-300">{t('E-posta (Opsiyonel)', 'Email (Optional)')}</label>
                    <input
                      type="email"
                      value={newUserEmail}
                      onChange={(e) => setNewUserEmail(e.target.value)}
                      placeholder="ali@ekip.com"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-300">{t('Başlangıç Şifresi', 'Initial Password')}</label>
                    <input
                      type="password"
                      required
                      value={newUserPassword}
                      onChange={(e) => setNewUserPassword(e.target.value)}
                      placeholder={t('En az 4 karakter', 'At least 4 characters')}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-300">{t('Yetki Seviyesi', 'Permission / Role')}</label>
                    <select
                      value={newUserRole}
                      onChange={(e) => setNewUserRole(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    >
                      <option value="admin">{t('Admin (Konteyner Kontrolü - Ayarlar Kilitli)', 'Admin (Container Control - Settings Locked)')}</option>
                      <option value="viewer">{t('Viewer (Salt Okunur İzleyici)', 'Viewer (Read Only)')}</option>
                    </select>
                  </div>

                  <button
                    type="submit"
                    disabled={creatingUser}
                    data-keep-white="true"
                    className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-blue-600/20 transition-all mt-2"
                  >
                    <UserPlus size={14} />
                    <span>{creatingUser ? t('Oluşturuluyor...', 'Creating...') : t('Kullanıcıyı Oluştur', 'Create User')}</span>
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* Change Own Password Card (For all users) */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Key className="text-blue-400" size={18} />
                <h3 className="font-bold text-white text-base">
                  {t('Şifremi Değiştir', 'Change My Password')} ({currentUser?.username})
                </h3>
              </div>
              <button
                type="button"
                onClick={logout}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors"
              >
                <LogOut size={13} />
                <span>{t('Oturumu Kapat', 'Log Out')}</span>
              </button>
            </div>

            <form onSubmit={handleChangeOwnPassword} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">{t('Mevcut Şifreniz', 'Current Password')}</label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">{t('Yeni Şifre', 'New Password')}</label>
                <input
                  type="password"
                  required
                  value={ownNewPassword}
                  onChange={(e) => setOwnNewPassword(e.target.value)}
                  placeholder={t('En az 4 karakter', 'At least 4 characters')}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <div className="space-y-1 flex-1">
                  <label className="text-xs font-semibold text-slate-300">{t('Yeni Şifre Tekrar', 'Confirm New Password')}</label>
                  <input
                    type="password"
                    required
                    value={ownConfirmPassword}
                    onChange={(e) => setOwnConfirmPassword(e.target.value)}
                    placeholder={t('Tekrar girin', 'Re-enter')}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={updatingOwnPwd}
                  data-keep-white="true"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs shrink-0"
                >
                  {updatingOwnPwd ? '...' : t('Güncelle', 'Update')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==========================================
          4. NOTIFICATIONS & RULES SECTION (OWNER)
          ========================================== */}
      {activeSection === 'notifications' && isOwner && (
        <div className="space-y-6 animate-in fade-in duration-150">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between sm:justify-start gap-4">
              <div>
                <p className="font-bold text-white text-sm">{t('Otomatik Alarm Bildirimleri', 'Automated Alert Notifications')}</p>
                <p className="text-xs text-slate-400">
                  {t('Eşik aşımı ve ağ anomalilerinde webhook kanallarına mesaj gönderilsin.', 'Send notifications to webhook channels on threshold breaches and network anomalies.')}
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={settings.notifications_enabled === 'true'}
                  onChange={(e) =>
                    setSettings({ ...settings, notifications_enabled: e.target.checked ? 'true' : 'false' })
                  }
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600" />
              </label>

              <div className="flex items-center gap-2 pl-0 sm:pl-4 sm:border-l border-slate-800">
                <span className="text-xs font-semibold text-slate-300 whitespace-nowrap">
                  {t('Bildirim Dili (EN / TR)', 'Notification Language (EN / TR)')}
                </span>
                <div className="inline-flex items-center bg-slate-950 p-0.5 rounded-lg border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setSettings({ ...settings, notification_lang: 'en' })}
                    className={`px-2.5 py-1 rounded text-xs font-mono font-bold transition-colors ${
                      settings.notification_lang !== 'tr'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettings({ ...settings, notification_lang: 'tr' })}
                    className={`px-2.5 py-1 rounded text-xs font-mono font-bold transition-colors ${
                      settings.notification_lang === 'tr'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    TR
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSaveNotifications}
              disabled={savingNotifications}
              data-keep-white="true"
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-lg shadow-blue-600/30 transition-all shrink-0"
            >
              <Save size={15} />
              <span>{savingNotifications ? t('Kaydediliyor...', 'Saving...') : t('Bildirim Ayarlarını Kaydet', 'Save Notification Settings')}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
                <MessageSquare className="text-cyan-400" size={18} />
                <h3 className="font-bold text-white text-base">{t('3. Parti Mesajlaşma Kanalları', '3rd-Party Messaging Channels')}</h3>
              </div>

              {/* Discord */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                  <span>Discord Webhook URL</span>
                  <button
                    type="button"
                    onClick={() => handleTestNotification('discord')}
                    disabled={testingChannel === 'discord' || !settings.discord_webhook_url}
                    className="text-[11px] text-blue-400 hover:text-blue-300 disabled:opacity-40 flex items-center gap-1 font-semibold"
                  >
                    <Send size={11} />
                    <span>{testingChannel === 'discord' ? t('Gönderiliyor...', 'Sending...') : t('Test Et', 'Test')}</span>
                  </button>
                </label>
                <input
                  type="text"
                  value={settings.discord_webhook_url}
                  onChange={(e) => setSettings({ ...settings, discord_webhook_url: e.target.value })}
                  placeholder="https://discord.com/api/webhooks/..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 font-mono"
                />
              </div>

              {/* Telegram */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-300">{t('Telegram Bot Entegrasyonu', 'Telegram Bot Integration')}</label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAutoDetectChatId}
                      disabled={detectingChatId || !settings.telegram_bot_token}
                      className="text-[11px] text-cyan-400 hover:text-cyan-300 disabled:opacity-40 flex items-center gap-1 font-semibold"
                    >
                      <span>{detectingChatId ? t('Aranıyor...', 'Searching...') : t('Chat ID Bul', 'Detect Chat ID')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTestNotification('telegram')}
                      disabled={testingChannel === 'telegram' || !settings.telegram_bot_token || !settings.telegram_chat_id}
                      className="text-[11px] text-blue-400 hover:text-blue-300 disabled:opacity-40 flex items-center gap-1 font-semibold"
                    >
                      <Send size={11} />
                      <span>{testingChannel === 'telegram' ? t('Gönderiliyor...', 'Sending...') : t('Test Et', 'Test')}</span>
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <span className="text-[10px] text-slate-400 block mb-0.5">Bot Token</span>
                    <input
                      type="text"
                      value={settings.telegram_bot_token}
                      onChange={(e) => setSettings({ ...settings, telegram_bot_token: e.target.value })}
                      placeholder="123456:ABC-DEF..."
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 font-mono"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block mb-0.5">{t('Kişisel Chat ID (Bot ID Değil)', 'Personal Chat ID (Not Bot ID)')}</span>
                    <input
                      type="text"
                      value={settings.telegram_chat_id}
                      onChange={(e) => setSettings({ ...settings, telegram_chat_id: e.target.value })}
                      placeholder={t('Örn: 123456789', 'e.g. 123456789')}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 font-mono"
                    />
                  </div>
                </div>

                {/* Warning if user entered the bot ID as the chat ID */}
                {Boolean(
                  settings.telegram_bot_token &&
                  settings.telegram_chat_id &&
                  settings.telegram_bot_token.trim().split(':')[0] === settings.telegram_chat_id.trim()
                ) && (
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[11px] leading-relaxed">
                    {t(
                      "Uyarı: Girdiğiniz Chat ID botun kendi ID'sidir! Telegram'da botlar kendilerine mesaj atamaz. Lütfen kendi kişisel Telegram ID'nizi girin veya botunuza /start yazıp yukarıdaki 'Chat ID Bul' butonuna tıklayın.",
                      "Warning: Entered Chat ID is the bot's own ID. Telegram bots cannot message themselves. Please enter your personal Telegram Chat ID or send /start to your bot and click 'Detect Chat ID'."
                    )}
                  </div>
                )}

                <p className="text-[11px] text-slate-400 bg-slate-950/60 p-2.5 rounded-xl border border-slate-800/60 leading-relaxed">
                  {t(
                    "İpucu: Botunuza Telegram'dan",
                    "Tip: Send"
                  )}{' '}
                  <code className="text-cyan-400">/start</code>{' '}
                  {t(
                    "yazıp 'Chat ID Bul' butonuna basarak kişisel ID'nizi otomatik doldurabilirsiniz.",
                    "to your bot in Telegram and click 'Detect Chat ID' to auto-fill your personal ID."
                  )}
                </p>
              </div>

              {/* Slack */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                  <span>Slack Webhook URL</span>
                  <button
                    type="button"
                    onClick={() => handleTestNotification('slack')}
                    disabled={testingChannel === 'slack' || !settings.slack_webhook_url}
                    className="text-[11px] text-blue-400 hover:text-blue-300 disabled:opacity-40 flex items-center gap-1 font-semibold"
                  >
                    <Send size={11} />
                    <span>{testingChannel === 'slack' ? t('Gönderiliyor...', 'Sending...') : t('Test Et', 'Test')}</span>
                  </button>
                </label>
                <input
                  type="text"
                  value={settings.slack_webhook_url}
                  onChange={(e) => setSettings({ ...settings, slack_webhook_url: e.target.value })}
                  placeholder="https://hooks.slack.com/services/..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 font-mono"
                />
              </div>
            </div>

            {/* Threshold Rules Card */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-5">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
                <Sliders className="text-amber-400" size={18} />
                <h3 className="font-bold text-white text-base">{t('Alarm Eşikleri & Hassasiyet', 'Alert Thresholds & Sensitivity')}</h3>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-semibold text-slate-300">{t('CPU Uyarı Eşiği', 'CPU Warning Threshold')}</span>
                  <span className="font-bold text-blue-400">%{settings.cpu_threshold}</span>
                </div>
                <input
                  type="range"
                  min="30"
                  max="99"
                  value={settings.cpu_threshold}
                  onChange={(e) => setSettings({ ...settings, cpu_threshold: e.target.value })}
                  className="w-full accent-blue-500 cursor-pointer"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  {t(
                    'Konteyner CPU kullanımı bu değerin üzerine çıktığında bildirim gönderilir.',
                    'Notification is sent when container CPU usage exceeds this threshold.'
                  )}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-semibold text-slate-300">{t('RAM (Bellek) Uyarı Eşiği', 'RAM (Memory) Warning Threshold')}</span>
                  <span className="font-bold text-emerald-400">%{settings.memory_threshold}</span>
                </div>
                <input
                  type="range"
                  min="30"
                  max="99"
                  value={settings.memory_threshold}
                  onChange={(e) => setSettings({ ...settings, memory_threshold: e.target.value })}
                  className="w-full accent-emerald-500 cursor-pointer"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  {t(
                    'RAM kullanımı ayrılan limitin bu yüzdesini aşarsa uyarı tetiklenir.',
                    'Alert is triggered if memory usage exceeds this percentage of container limit.'
                  )}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-semibold text-slate-300">{t('Ağ Anomali Sıçrama Eşiği', 'Network Anomaly Spike Threshold')}</span>
                  <span className="font-bold text-amber-400">{settings.network_anomaly_multiplier}x {t('Normal Katı', 'Multiplier')}</span>
                </div>
                <input
                  type="range"
                  min="2"
                  max="10"
                  value={settings.network_anomaly_multiplier}
                  onChange={(e) => setSettings({ ...settings, network_anomaly_multiplier: e.target.value })}
                  className="w-full accent-amber-500 cursor-pointer"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  {t(
                    'Konteynerın Rx/Tx ağ akışı normal geçmiş ortalamasının bu katına fırlarsa anomali alarmı oluşturulur.',
                    'An anomaly alert is created if Rx/Tx network flow surges to this multiple of past average.'
                  )}
                </p>
              </div>
            </div>
          </div>

          {/* UPTIME KUMA STYLE CUSTOM MESSAGE TEMPLATE */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Code2 className="text-purple-400" size={20} />
                <div>
                  <h3 className="font-bold text-white text-base">{t('Özelleştirilebilir Bildirim Şablonu (Uptime Kuma Stili)', 'Customizable Notification Template (Uptime Kuma Style)')}</h3>
                  <p className="text-xs text-slate-400">
                    {t(
                      'Değişken etiketleriyle Telegram, Discord ve Slack bildirim mesajlarınızı özelleştirin.',
                      'Customize Telegram, Discord, and Slack alert messages using variable tags.'
                    )}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap self-start sm:self-center">
                <button
                  type="button"
                  onClick={() => loadDefaultTemplate('en')}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-700 transition-colors"
                >
                  <RotateCcw size={12} />
                  <span>Load EN Default</span>
                </button>
                <button
                  type="button"
                  onClick={() => loadDefaultTemplate('tr')}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-700 transition-colors"
                >
                  <RotateCcw size={12} />
                  <span>TR Varsayılanı Yükle</span>
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-300 block">{t('Kullanılabilir Değişkenler (Tıklayarak mesaja ekleyin):', 'Available Variables (Click to insert):')}</span>
              <div className="flex flex-wrap gap-2">
                {availableTokens.map((item) => (
                  <button
                    key={item.token}
                    type="button"
                    onClick={() => insertToken(item.token)}
                    className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-blue-400 text-xs font-mono font-semibold transition-all flex items-center gap-1"
                  >
                    <span>{item.token}</span>
                    <span className="text-[10px] text-slate-400 font-sans font-normal">({t(item.label)})</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">{t('Bildirim Başlık Şablonu', 'Notification Title Template')}</label>
                  <input
                    type="text"
                    value={settings.notification_title_template}
                    onChange={(e) => setSettings({ ...settings, notification_title_template: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-blue-500 font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">{t('Bildirim Mesaj Gövdesi Şablonu', 'Notification Body Template')}</label>
                  <textarea
                    rows={6}
                    value={settings.notification_body_template}
                    onChange={(e) => setSettings({ ...settings, notification_body_template: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-blue-500 font-mono resize-none leading-relaxed"
                  />
                </div>
              </div>

              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-2 pb-2 border-b border-slate-800/60">
                    <Sparkles size={14} className="text-amber-400" />
                    <span className="text-xs font-bold text-slate-300">{t('Canlı Mesaj Önizlemesi', 'Live Message Preview')}</span>
                    <span className="text-[10px] text-slate-500 ml-auto font-mono">{resolvedServerTz}</span>
                  </div>
                  <div className="space-y-2 text-xs font-mono">
                    <div className="text-amber-500 font-bold break-all">{previewTitle}</div>
                    <div className="text-slate-300 whitespace-pre-wrap break-all leading-relaxed bg-slate-900/70 p-3 rounded-xl border border-slate-800/60">
                      {previewBody}
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 mt-3 pt-2 border-t border-slate-800/40">
                  {t('"Test Et" butonuna bastığınızda mesaj bu şablon ve seçili sunucu saat dilimiyle gönderilir.', 'When clicking "Test", the message is sent using this template and chosen server timezone.')}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==========================================
          5. DOCKER & SYSTEM SECTION
          ========================================== */}
      {activeSection === 'system' && (
        <div className="space-y-6 animate-in fade-in duration-150">
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
              <Server className="text-blue-400" size={18} />
              <h3 className="font-bold text-white text-base">{t('Docker Daemon Bağlantısı', 'Docker Daemon Connection')}</h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl">
                <span className="text-slate-400 block mb-1">{t('Mevcut Durum', 'Current Status')}</span>
                <div className="flex items-center gap-2 font-bold text-sm">
                  <span className={`w-2 h-2 rounded-full ${dockerStatus.connected ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                  <span className={dockerStatus.connected ? 'text-emerald-400' : 'text-amber-400'}>
                    {dockerStatus.connected ? t('Docker Daemon Bağlı', 'Docker Daemon Connected') : t('Önizleme / Mock Modu', 'Preview / Mock Mode')}
                  </span>
                </div>
              </div>

              <div className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl">
                <span className="text-slate-400 block mb-1">{t('Çalışma Platformu', 'Operating Platform')}</span>
                <span className="font-mono text-white text-sm uppercase">
                  {dockerStatus.platform || 'linux'} / Node.js v24 Native SQLite (WAL)
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-300 flex items-start gap-3">
              <Info size={18} className="text-blue-400 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-white">{t('VDS veya Uzak Sunucuya Bağlanmak İçin:', 'To Connect to VDS or Remote Host:')}</p>
                <p className="mt-1 text-slate-400 leading-relaxed">
                  {t(
                    "DockTab'i doğrudan VDS sunucunuza docker compose up -d --build ile deploy edebilir veya SSH soket tüneli kullanabilirsiniz:",
                    "You can deploy DockTab directly to your VDS via docker compose up -d --build or use an SSH socket tunnel:"
                  )}
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <code className="flex-1 bg-slate-900 p-2 rounded-lg font-mono text-[11px] text-cyan-400 border border-slate-800 overflow-x-auto">
                    {sshSnippet}
                  </code>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyToClipboard(sshSnippet);
                      if (ok) {
                        setCopiedSsh(true);
                        showToast(t('SSH komutu kopyalandı!', 'SSH command copied!'), 'success');
                        setTimeout(() => setCopiedSsh(false), 2000);
                      }
                    }}
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 shrink-0"
                    title={t('Komutu Kopyala', 'Copy Command')}
                  >
                    {copiedSsh ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
