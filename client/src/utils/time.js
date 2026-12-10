export const COMMON_TIMEZONES = [
  { value: 'auto', label: 'Otomatik (Tarayıcı Saat Dilimi)' },
  { value: 'Europe/Istanbul', label: 'Europe/Istanbul (GMT+3 • Türkiye)' },
  { value: 'UTC', label: 'UTC (GMT+0 • Evrensel Saat)' },
  { value: 'Europe/Berlin', label: 'Europe/Berlin (Orta Avrupa)' },
  { value: 'Europe/London', label: 'Europe/London (İngiltere)' },
  { value: 'Europe/Amsterdam', label: 'Europe/Amsterdam (Hollanda)' },
  { value: 'Europe/Frankfurt', label: 'Europe/Frankfurt (Almanya VDS)' },
  { value: 'Europe/Helsinki', label: 'Europe/Helsinki (Finlandiya VDS)' },
  { value: 'Europe/Moscow', label: 'Europe/Moscow (GMT+3)' },
  { value: 'Asia/Baku', label: 'Asia/Baku (GMT+4 • Azerbaycan)' },
  { value: 'Asia/Dubai', label: 'Asia/Dubai (GMT+4 • BAE)' },
  { value: 'America/New_York', label: 'America/New_York (ABD Doğu)' },
  { value: 'America/Los_Angeles', label: 'America/Los_Angeles (ABD Batı)' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore (GMT+8)' },
  { value: 'Asia/Tokyo', label: 'Asia/Tokyo (GMT+9 • Japonya)' }
];

export const SERVER_TIMEZONES = [
  { value: 'Europe/Istanbul', label: 'Europe/Istanbul (GMT+3 • Türkiye)' },
  { value: 'os', label: 'Sunucu İşletim Sistemi Varsayılanı (OS)' },
  { value: 'UTC', label: 'UTC (GMT+0 • Evrensel Saat)' },
  { value: 'Europe/Berlin', label: 'Europe/Berlin (Orta Avrupa)' },
  { value: 'Europe/London', label: 'Europe/London (İngiltere)' },
  { value: 'Europe/Amsterdam', label: 'Europe/Amsterdam (Hollanda)' },
  { value: 'Europe/Helsinki', label: 'Europe/Helsinki (Finlandiya)' },
  { value: 'Asia/Baku', label: 'Asia/Baku (GMT+4 • Azerbaycan)' },
  { value: 'Asia/Dubai', label: 'Asia/Dubai (GMT+4 • BAE)' },
  { value: 'America/New_York', label: 'America/New_York (ABD Doğu)' },
  { value: 'America/Los_Angeles', label: 'America/Los_Angeles (ABD Batı)' },
  { value: 'Asia/Tokyo', label: 'Asia/Tokyo (GMT+9)' }
];

export function getBrowserTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Istanbul';
  } catch {
    return 'Europe/Istanbul';
  }
}

export function resolveTimezone(tzSetting, fallbackTz = null) {
  if (!tzSetting || tzSetting === 'auto') {
    return getBrowserTimezone();
  }
  if (tzSetting === 'os') {
    return fallbackTz || 'UTC';
  }
  return tzSetting;
}

export function formatDateTime(timestamp, tzSetting = 'auto', fallbackTz = null) {
  if (!timestamp) return '-';
  const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '-';

  const resolvedTz = resolveTimezone(tzSetting, fallbackTz);
  try {
    return date.toLocaleString('tr-TR', {
      timeZone: resolvedTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  } catch {
    return date.toLocaleString('tr-TR');
  }
}

export function formatTimeOnly(timestamp, tzSetting = 'auto', fallbackTz = null) {
  if (!timestamp) return '-';
  const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '-';

  const resolvedTz = resolveTimezone(tzSetting, fallbackTz);
  try {
    return date.toLocaleTimeString('tr-TR', {
      timeZone: resolvedTz,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  } catch {
    return date.toLocaleTimeString('tr-TR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }
}

export function getTimezoneOffsetBadge(tz) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      timeZoneName: 'shortOffset'
    }).formatToParts(new Date());
    const offsetPart = parts.find(p => p.type === 'timeZoneName');
    return offsetPart ? offsetPart.value : tz;
  } catch {
    return tz;
  }
}

