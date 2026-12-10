// DockTab Bilingual (EN / TR) Translation Engine
// Default language on first install: 'en' (English)

export const TR_TO_EN_EXACT = {
  // Brand & Navbar
  'Hafif Docker İzleme & Yönetim': 'Lightweight Docker Monitoring & Management',
  'Dashboard': 'Dashboard',
  'Panel': 'Dashboard',
  'Compose Stacks': 'Compose Stacks',
  'Stacks': 'Stacks',
  'Metrikler': 'Metrics',
  'Canlı Loglar': 'Live Logs',
  'Loglar': 'Logs',
  'Uyarı Günlüğü': 'Alert Log',
  'Uyarılar': 'Alerts',
  'Ayarlar': 'Settings',
  'Diğer Menüler': 'More Menus',
  'Anomali!': 'Anomaly!',
  'Docker Daemon Bağlı': 'Docker Daemon Connected',
  'Önizleme / Mock Modu': 'Preview / Mock Mode',
  'Docker Bağlı': 'Docker Connected',
  '● Docker Bağlı': '● Docker Connected',
  'Mock Mod': 'Mock Mode',
  '● Mock Mod': '● Mock Mode',
  'Yenile': 'Refresh',
  'Kullanıcı Menüsü & Ayarlar': 'User Menu & Settings',
  'Kullanıcı Yönetimi': 'User Management',
  'Hesap & Şifre': 'Account & Password',
  'Çıkış Yap': 'Sign Out',
  'Çıkış': 'Sign Out',
  'Gezinme Menüsü': 'Navigation Menu',
  'Menüyü Aç': 'Open Menu',

  // Auth / Setup Wizard & Login
  'DockTab yükleniyor...': 'Loading DockTab...',
  'İlk Kurulum Sihirbazı': 'Initial Setup Wizard',
  'Kapalı Kayıt • Yetkili Girişi': 'Closed Registration • Authorized Login',
  'İlk Yöneticiyi Oluştur': 'Create First Administrator',
  'DockTab Giriş': 'DockTab Sign In',
  'Veritabanında henüz kullanıcı bulunmuyor. İlk Admin hesabınızı oluşturun; bu adımdan sonra dışarıdan kayıt tamamen kapatılacaktır.':
    'No users found in the database yet. Create your first Admin account; public registration will be permanently closed afterwards.',
  'Devam etmek için yönetici veya tanımlı kullanıcı hesabınızla oturum açın.':
    'Sign in with your administrator or registered user account to continue.',
  'Kullanıcı Adı': 'Username',
  'Kullanıcı Adı veya E-posta': 'Username or Email',
  'Örn: admin veya uysal': 'e.g. admin or john',
  'Kullanıcı adınız veya e-posta adresiniz': 'Your username or email address',
  'E-posta Adresi': 'Email Address',
  'ornek@mail.com': 'admin@example.com',
  'Yönetici Şifresi': 'Admin Password',
  'Şifre': 'Password',
  'Şifre Tekrar': 'Confirm Password',
  'İşleniyor...': 'Processing...',
  'İlk Yöneticiyi Oluştur ve Başla': 'Create First Admin & Start',
  'Giriş Yap': 'Sign In',
  'Şifrenizi mi unuttunuz?': 'Forgot your password?',
  'SMTP Ayarlı Değil • CLI ile Sıfırlama': 'SMTP Not Configured • Reset via CLI',
  'E-posta (SMTP) sunucusu tanımlı olmadığı için şifrenizi doğrudan VDS / sunucu terminalinizden aşağıdaki komutla güvenli şekilde sıfırlayabilirsiniz:':
    'Since an email (SMTP) server is not configured, you can securely reset your password directly from your VDS / server terminal with the command below:',
  'Komutu Kopyala': 'Copy Command',
  'CLI sıfırlama komutu kopyalandı!': 'CLI reset command copied!',
  'Kullanıcı adı en az 3 karakter olmalıdır.': 'Username must be at least 3 characters.',
  'Lütfen geçerli bir e-posta adresi girin.': 'Please enter a valid email address.',
  'Yönetici şifresi en az 4 karakter olmalıdır.': 'Admin password must be at least 4 characters.',
  'Şifre en az 4 karakter olmalıdır.': 'Password must be at least 4 characters.',
  'Girilen şifreler birbiriyle eşleşmiyor.': 'Passwords do not match.',
  'Lütfen kullanıcı adı (veya e-posta) ve şifrenizi girin.': 'Please enter your username (or email) and password.',
  'Kullanıcı adı veya şifre hatalı.': 'Invalid username or password.',
  'İlk yönetici hesabı oluşturuldu! Genel kayıt kapatıldı.': 'First admin account created! Public registration is now closed.',
  'Oturum kapatıldı.': 'Signed out.',

  // Dashboard & Metrics
  'Konteyner Durumu': 'Container Status',
  'Ortalama CPU': 'Average CPU',
  'Konteyner RAM': 'Container RAM',
  'Canlı Ağ Hızı': 'Live Network Speed',
  'Konteyner adı veya imaj ara...': 'Search container name or image...',
  'Tümü': 'All',
  'Aktif': 'Running',
  'Duranlar': 'Stopped',
  'Anomali': 'Anomaly',
  'Tüm Projeler': 'All Projects',
  'Grid Görünümü': 'Grid View',
  'Tablo Görünümü': 'Table View',
  'Filtre kriterlerinize uyan konteyner bulunamadı.': 'No containers match your filter criteria.',
  'Konteyner': 'Container',
  'Durum': 'Status',
  'Stack': 'Stack',
  'CPU': 'CPU',
  'RAM': 'RAM',
  'Ağ I/O': 'Net I/O',
  'AĞ I/O': 'NET I/O',
  'İşlemler': 'Actions',
  'Grafik': 'Chart',
  'Log': 'Logs',
  'Kapasite:': 'Capacity:',
  'Detaylı Grafiği Aç →': 'Open Detailed Chart →',
  'Detaylı Grafiği Aç': 'Open Detailed Chart',
  'Sunucu:': 'Host:',
  'Maks': 'Max',

  // ContainerCard
  'AĞ ANOMALİSİ': 'NET ANOMALY',
  'CPU Kullanımı': 'CPU Usage',
  'RAM (Bellek)': 'RAM (Memory)',
  'Ağ Hızı:': 'Net Speed:',
  'Port:': 'Port:',
  'Gizle': 'Hide',
  'Diğer portları gizle': 'Hide other ports',
  'Yeniden Başlat (Restart)': 'Restart Container',
  'Duraklat (Pause)': 'Pause Container',
  'Durdur (Stop)': 'Stop Container',
  'Devam Et (Unpause)': 'Resume (Unpause)',
  'Devam': 'Resume',
  'Başlat (Start)': 'Start Container',
  'Başlat': 'Start',
  'Yeniden Başlat': 'Restart',
  'Detaylı Grafik & Metrikler': 'Detailed Chart & Metrics',
  'Canlı Loglar': 'Live Logs',

  // StacksView
  'Docker Compose Stack Grupları': 'Docker Compose Stack Groups',
  'Konteynerlarınız docker-compose proje etiketlerine göre gruplanmıştır. VDS sunucunuzdaki tüm servisleri tek tek veya topluca yönetebilirsiniz.':
    'Your containers are grouped by docker-compose project labels. Manage all services on your server individually or as a stack.',
  'Toplam CPU:': 'Total CPU:',
  'Toplam RAM:': 'Total RAM:',
  'Tümünü Yeniden Başlat': 'Restart All',
  "Stack'teki tüm konteynerları yeniden başlat": 'Restart all containers in this stack',
  'Ağ': 'Net',
  'Metrik Grafiği': 'Metrics Chart',
  'Logları Gör': 'View Logs',

  // MetricsView & MetricsModal
  'Sistem Metrikleri & Ağ Anomali Takipçisi': 'System Metrics & Network Anomaly Tracker',
  'Konteynerların kaynak tüketimini sunucu genel kapasitesiyle karşılaştırın ve tam ekran grafik arayüzüyle inceleyin.':
    'Compare container resource usage against overall host capacity and inspect in fullscreen chart view.',
  'Sunucu Genel Durumu': 'Overall Host Status',
  'Sunucu Genel CPU': 'Host Overall CPU',
  'Sunucu Genel RAM': 'Host Overall RAM',
  'Tüm Konteyner Ağ Trafiği Normal': 'All Container Network Traffic Normal',
  'Aşağıdaki konteynerların download veya upload trafiği olağan hareketli ortalamanın (baseline) çok üzerinde sıçrama yaptı.':
    'Download or upload traffic of the containers below spiked significantly above their normal moving average (baseline).',
  'DockTab ağ adaptörlerini sürekli dinliyor. Ani bant genişliği sıçramaları durumunda anında uyarılacaksınız.':
    'DockTab continuously monitors network adapters. You will be alerted immediately on sudden bandwidth spikes.',
  'Tam Ekran İncele': 'Inspect Fullscreen',
  'Tüm Konteyner Metrik Paneli': 'All Containers Metrics Panel',
  'All Containers Metrics Panel': 'All Containers Metrics Panel',
  'Grafiği Tam Ekran Büyüt': 'Expand Chart Fullscreen',
  'Grafiği Büyüt': 'Expand Chart',
  'Grafiği Küçült': 'Restore Chart',
  'Sadece Grafik': 'Chart Only',
  'Kartları Göster': 'Show Cards',
  'Sunucu Payı:': 'Host Share:',
  'Detaylı Zaman Grafiği →': 'Detailed Time Chart →',
  'Canlı Zaman Serisi & Sunucu Kaynak Katmanı': 'Live Time-Series & Host Resource Layer',
  'Zaman İnceleme Modu (Duraklatıldı)': 'Time Inspection Mode (Paused)',
  'Zaman Sabitlendi': 'Time Locked',
  'Canlı Akış': 'Live Stream',
  'Canlı Akış (2.5sn)': 'Live Stream (2.5s)',
  'Kartları Küçült': 'Compact Cards',
  'Sunucu Genel Katmanı: Açık': 'Host Overall Layer: On',
  'Sunucu Genel Katmanı: Kapalı': 'Host Overall Layer: Off',
  'Sunucu Katmanı: Açık': 'Host Layer: On',
  'Sunucu Katmanı: Kapalı': 'Host Layer: Off',
  'Canlı Akışa Dön': 'Resume Live Stream',
  'Grafiği Duraklat': 'Pause Chart',
  'Küçült': 'Restore',
  'Büyüt': 'Expand',
  'Konteyner CPU': 'Container CPU',
  'Sunucu Genel': 'Host Overall',
  'Konteyner RAM Tüketimi': 'Container RAM Usage',
  'Anlık Ağ I/O': 'Live Network I/O',
  'Anlık Ağ Hızı': 'Live Network Speed',
  'CPU & Sunucu Katmanı': 'CPU & Host Layer',
  'RAM & Sunucu Katmanı': 'RAM & Host Layer',
  'Ağ (Rx / Tx) Grafiği': 'Network (Rx / Tx) Chart',
  'Limitsiz Hat': 'Unmetered',
  'Kullanılabilir Kapasite:': 'Available Capacity:',
  'Kullanılabilir (Sunucu):': 'Available (Host):',
  'Canlı CPU Tüketimi vs Sunucu Kapasitesi (%)': 'Live CPU Usage vs Host Capacity (%)',
  'Canlı RAM Tüketimi vs Sunucu Kapasitesi (%)': 'Live RAM Usage vs Host Capacity (%)',
  'Canlı Ağ Trafiği (Rx / Tx)': 'Live Network Traffic (Rx / Tx)',
  'Konteyner Tüketimi': 'Container Usage',
  'Sunucu Genel Kaynak Tüketimi': 'Host Overall Resource Usage',
  'Aralık:': 'Range:',
  '3 dk': '3 min',
  '7.5 dk': '7.5 min',
  '15 dk': '15 min',
  'Alt zaman çubuğunu sürüklediğinizde grafik otomatik sabitlenir, sıfırlanmadan dilediğiniz aralığı inceleyebilirsiniz.':
    'When you drag the bottom time bar, the chart locks automatically so you can inspect any time range without it resetting.',
  'Tam Aralık': 'Full Range',
  'Son 2.5 Dk': 'Last 2.5m',
  'Son 6 Dk': 'Last 6m',
  'Son 12 Dk': 'Last 12m',
  'Sunucu Katmanı Aktif': 'Host Layer Active',
  'Metrik geçmişi yükleniyor...': 'Loading metrics history...',
  'Henüz yeterli zaman serisi verisi toplanmadı ( birkaç saniye bekleyin ).':
    'Not enough time-series data collected yet (please wait a few seconds).',
  'Grafikteki alt zaman çubuğunu (Brush) sürüklediğinizde canlı yenileme otomatik olarak duraklatılır; böylece seçtiğiniz zaman aralığı sıfırlanmadan rahatça inceleme yapabilirsiniz.':
    'Dragging the bottom time bar (Brush) automatically pauses live refresh so you can inspect your chosen time window without it resetting.',
  'Zaman inceleme modu aktif: Grafik yenilemesi kilitlendi. Canlı veriye dönmek için üstteki "Canlı Akışa Dön" butonuna tıklayın.':
    'Time inspection mode active: Chart refresh is locked. Click "Resume Live Stream" above to return to live data.',

  // LogsView
  'Son 50 satır': 'Last 50 lines',
  'Son 150 satır': 'Last 150 lines',
  'Son 300 satır': 'Last 300 lines',
  'Son 1000 satır': 'Last 1000 lines',
  'Loglar içinde ara (Regex / Metin)...': 'Search inside logs (Regex / Text)...',
  'Oto-Kaydır': 'Auto-Scroll',
  'Oto-kaydırma Açık': 'Auto-scroll On',
  'Oto-kaydırma Kapalı': 'Auto-scroll Off',
  'Kopyala': 'Copy',
  'TXT Olarak İndir': 'Download as TXT',
  'Loglar okunuyor...': 'Reading logs...',
  'Kayıtlı log çıktısı bulunmuyor.': 'No log output found.',
  'Arama kriterine uyan log satırı bulunamadı.': 'No log lines match your search criteria.',
  'Loglar panoya kopyalandı!': 'Logs copied to clipboard!',

  // AlertsView
  'Uyarı & Alarm Günlüğü': 'Alert & Incident Log',
  'Son Uyarı & Alarm Kayıtları': 'Recent Alert & Incident Records',
  'Konteynerlarınızda tetiklenen tüm sistem uyarılarını, ağ anomalilerini ve geçmiş alarm kayıtlarını inceleyin.':
    'Inspect all triggered system warnings, network anomalies, and historical alert records across your containers.',
  'Bildirim & Eşik Ayarları': 'Notification & Threshold Settings',
  'Alarm başlığı, konteyner adı veya mesaj detayı ara...': 'Search alert title, container name, or message details...',
  'Konteyner adı, başlık veya alarm detayında ara...': 'Search container name, title, or alert details...',
  'Kritik': 'Critical',
  'Uyarı': 'Warning',
  'Bilgi': 'Info',
  'Tetiklenen Uyarı & Alarm Kayıtları': 'Triggered Alert & Incident Records',
  'Satıra tıklayarak tüm uyarı metnini okuyabilir veya sağdaki kopyalama butonuyla panoya alabilirsiniz':
    'Click any row to read the full alert message or use the copy button on the right',
  'Kayıtlı uyarı veya alarm bulunamadı.': 'No alert or incident records found.',
  'Seviye': 'Level',
  'Başlık &Tam Uyarı Özeti': 'Title & Alert Summary',
  'Başlık & Tam Uyarı Özeti': 'Title & Alert Summary',
  'BAŞLIK & MESAJ': 'TITLE & MESSAGE',
  'Kanal': 'Channel',
  'Zaman': 'Time',
  'İşlem': 'Action',
  'Oku': 'View',
  'Kopyalandı': 'Copied',
  'Detay': 'Details',
  'Uyarı Detayı': 'Alert Details',
  'Tam Uyarı & Alarm Metni': 'Full Alert & Incident Message',
  'Tüm Uyarıyı Kopyala': 'Copy Full Alert',
  'Kapat': 'Close',
  'Alarm metni panoya kopyalandı!': 'Alert message copied to clipboard!',

  // SettingsView
  'Uygulama, Kullanıcı & Sistem Ayarları': 'Application, User & System Settings',
  'Arayüz görünümünü, zaman dilimlerini, yetkili kullanıcı hesaplarını ve bildirim şablonlarını yönetin.':
    'Manage interface appearance, timezones, authorized user accounts, and alert templates.',
  'Sistem & Görünüm Ayarları': 'System & Appearance Settings',
  'DockTab arayüz görünümünü, saat dilimlerini, kullanıcı hesaplarını ve bildirim kanallarını tek merkezden yönetin.':
    'Manage DockTab appearance, timezones, user accounts, and notification channels from a single hub.',
  'Görünüm & Tema': 'Appearance & Theme',
  'Saat & Zaman Dilimi': 'Time & Timezone',
  'Kullanıcılar': 'Users',
  'Bildirim Sistemi': 'Notifications',
  'Docker & Sistem': 'Docker & System',
  'EKRANDAKİ SAAT DİLİMİ (ARAYÜZ)': 'DISPLAY TIMEZONE (UI)',
  'SUNUCU ZAMAN DİLİMİ (BİLDİRİMLER)': 'SERVER TIMEZONE (ALERTS)',
  'Aktif Bölge:': 'Active Zone:',
  'Aktif Sunucu Bölgesi:': 'Active Server Zone:',
  'Konteyner OS:': 'Container OS:',
  'Zaman Dilimi Yapılandırması': 'Timezone Configuration',
  'Grafiklerin, uyarı günlüklerinin ve Telegram/Discord bildirimlerinin hangi saat dilimiyle gösterileceğini seçin.':
    'Configure which timezone will be used for charts, alert logs, and Telegram/Discord alerts.',
  'Ekrandaki Saat Dilimi (Grafikler & Tablolar)': 'Display Timezone (Charts & Tables)',
  'Otomatik (Tarayıcı Saat Dilimi)': 'Automatic (Browser Timezone)',
  'Europe/Istanbul (GMT+3 • Türkiye)': 'Europe/Istanbul (GMT+3 • Turkey)',
  'Sunucu İşletim Sistemi Varsayılanı (OS)': 'Host OS Default (OS)',
  'UTC (GMT+0 • Evrensel Saat)': 'UTC (GMT+0 • Universal Time)',
  'Europe/Berlin (Orta Avrupa)': 'Europe/Berlin (Central Europe)',
  'Europe/London (İngiltere)': 'Europe/London (United Kingdom)',
  'Europe/Amsterdam (Hollanda)': 'Europe/Amsterdam (Netherlands)',
  'Europe/Frankfurt (Almanya VDS)': 'Europe/Frankfurt (Germany VDS)',
  'Europe/Helsinki (Finlandiya VDS)': 'Europe/Helsinki (Finland VDS)',
  'Europe/Helsinki (Finlandiya)': 'Europe/Helsinki (Finland)',
  'Asia/Baku (GMT+4 • Azerbaycan)': 'Asia/Baku (GMT+4 • Azerbaijan)',
  'Asia/Dubai (GMT+4 • BAE)': 'Asia/Dubai (GMT+4 • UAE)',
  'America/New_York (ABD Doğu)': 'America/New_York (US East)',
  'America/Los_Angeles (ABD Batı)': 'America/Los_Angeles (US West)',
  'Asia/Tokyo (GMT+9 • Japonya)': 'Asia/Tokyo (GMT+9 • Japan)',
  'Sunucu Zaman Dilimi (Telegram / Discord / Slack Bildirimleri)': 'Server Timezone (Telegram / Discord / Slack Alerts)',
  'Server Timezone (Telegram / Discord / Slack Alerts)': 'Server Timezone (Telegram / Discord / Slack Alerts)',
  'Üst çubuk saati, canlı grafiklerin X ekseni ve Uyarı Günlüğü tablosundaki zamanlar bu dilime göre gösterilir.':
    'Top bar clock, live chart X-axis, and Alert Log timestamps are rendered according to this timezone.',
  'Arayüz Teması (Appearance)': 'Interface Theme (Appearance)',
  'Göz konforunuza uygun arka plan ve yüzey renk paletini seçin. Seçiminiz anında uygulanır.':
    'Choose the background and surface color palette that suits your eyes. Applied immediately.',
  'Midnight (Varsayılan)': 'Midnight (Default)',
  'Derin koyu lacivert & yüksek kontrast': 'Deep dark navy & high contrast',
  'OLED Tam Siyah': 'OLED Pitch Black',
  'Sıfır parlama, saf siyah arka plan': 'Zero glare, pure black background',
  'Nordic Slate': 'Nordic Slate',
  'Yumuşak kuzey grisi & mavi alt tonlar': 'Soft nordic slate & blue undertones',
  'Açık / Light Mod': 'Light Mode',
  'Gündüz kullanımı için ferah beyaz arayüz': 'Crisp white interface for daytime use',
  'Aktif': 'Active',
  'Vurgu Rengi (Accent Color)': 'Accent Color',
  'Butonlar, aktif sekmeler ve grafik vurguları için ana tema rengi.':
    'Primary accent color for buttons, active tabs, and chart highlights.',
  'Okyanus Mavisi': 'Ocean Blue',
  'Zümrüt Yeşili': 'Emerald Green',
  'Kraliyet Moru': 'Royal Purple',
  'Kehribar Turuncu': 'Amber Orange',
  'Mercan Pembe': 'Coral Rose',
  'Siber Camgöbeği': 'Cyber Cyan',
  'Arayüz Yoğunluğu (Layout Density)': 'Layout Density',
  'Rahat (Standart)': 'Comfortable (Standard)',
  'Standart (Ferah)': 'Standard (Spacious)',
  'Geniş kart boşlukları ve ferah okuma alanı': 'Spacious card padding and comfortable reading layout',
  'Kompakt (Yoğun)': 'Compact (Dense)',
  'Daha sıkı boşluklar, tek ekranda daha fazla veri': 'Tighter spacing, more data on a single screen',
  'Saat Dilimi & Zaman Ayarları': 'Timezone & Clock Settings',
  'Ekran Saat Dilimi (Arayüz & Grafikler)': 'Display Timezone (UI & Charts)',
  'Kurtarma & Kapalı Kayıt Durumu': 'Recovery & Closed Registration Status',
  'Dışarıdan genel kayıt (Registration) kapalıdır. Yeni kullanıcılar yalnızca Admin tarafından eklenebilir.':
    'Public registration is closed. New users can only be added by an Administrator.',
  '● SMTP Aktif': '● SMTP Active',
  '● SMTP Ayarlı Değil (CLI Kurtarma Aktif)': '● SMTP Not Set (CLI Recovery Active)',
  'SMTP E-posta Sunucusu Yapılandır (İsteğe Bağlı)': 'Configure SMTP Email Server (Optional)',
  'SMTP Ayarlarını Gizle': 'Hide SMTP Settings',
  'SMTP Ayarlarını Kaydet': 'Save SMTP Settings',
  'Kayıtlı Kullanıcılar': 'Registered Users',
  'Panele erişim yetkisi olan tüm kullanıcı hesapları.': 'All user accounts authorized to access the panel.',
  'Yeni Kullanıcı Ekle (Sadece Admin)': 'Add New User (Admin Only)',
  'Yeni Kullanıcı Ekle': 'Add New User',
  'Kullanıcıyı Oluştur': 'Create User',
  'Kendi Şifremi Değiştir': 'Change My Password',
  'Şifremi Değiştir': 'Change My Password',
  'Mevcut Şifreniz': 'Current Password',
  'Yeni Şifre': 'New Password',
  'Yeni Şifre (Tekrar)': 'Confirm New Password',
  'Yeni Şifre Tekrar': 'Confirm New Password',
  'Şifremi Güncelle': 'Update My Password',
  'Bildirim Kanalları (Webhook & Bot)': 'Notification Channels (Webhook & Bot)',
  '3. Parti Mesajlaşma Kanalları': '3rd-Party Messaging Channels',
  'Alarm Eşikleri (Thresholds)': 'Alert Thresholds',
  'Alarm Eşikleri & Hassasiyet': 'Alert Thresholds & Sensitivity',
  'CPU Uyarı Eşiği': 'CPU Alert Threshold',
  'RAM (Bellek) Uyarı Eşiği': 'RAM (Memory) Alert Threshold',
  'Ağ Anomali Sıçrama Eşiği': 'Network Anomaly Spike Multiplier',
  'Özelleştirilebilir Bildirim Şablonu (Uptime Kuma Stili)': 'Customizable Notification Template (Uptime Kuma Style)',
  'Varsayılana Sıfırla': 'Reset to Default',
  'Canlı Mesaj Önizlemesi': 'Live Message Preview',
  'Bildirim & Şablon Ayarlarını Kaydet': 'Save Notification & Template Settings',
  'Bildirim Ayarlarını Kaydet': 'Save Notification Settings',
  'Kaydediliyor...': 'Saving...'
};

const TR_PATTERNS = [
  {
    re: /^Tümü \((\d+)\)$/,
    en: (_, n) => `All (${n})`
  },
  {
    re: /^Aktif \((\d+)\)$/,
    en: (_, n) => `Running (${n})`
  },
  {
    re: /^Duranlar \((\d+)\)$/,
    en: (_, n) => `Stopped (${n})`
  },
  {
    re: /^Anomali \((\d+)\)$/,
    en: (_, n) => `Anomaly (${n})`
  },
  {
    re: /^Kritik \((\d+)\)$/,
    en: (_, n) => `Critical (${n})`
  },
  {
    re: /^Uyarı \((\d+)\)$/,
    en: (_, n) => `Warning (${n})`
  },
  {
    re: /^Bilgi \((\d+)\)$/,
    en: (_, n) => `Info (${n})`
  },
  {
    re: /^Gösterilen: (\d+) kayıt • (.+)$/,
    en: (_, n) => `Showing: ${n} records • Click a row to view full text`
  },
  {
    re: /^([\d.]+) GB \(([\d.]+) GB boş\)$/,
    en: (_, tot, free) => `${tot} GB (${free} GB free)`
  },
  {
    re: /^Maks %(\d+) \((.+)\)$/,
    en: (_, pct, c) => `Max ${pct}% (${c})`
  },
  {
    re: /^Kayıtlı Kullanıcılar \((\d+)\)$/,
    en: (_, n) => `Registered Users (${n})`
  },
  {
    re: /^(\d+) Aktif • (\d+) Duran$/,
    en: (_, r, s) => `${r} Running • ${s} Stopped`
  },
  {
    re: /^Sunucu Genel: %([\d.]+) \((\d+) vCPU\)$/,
    en: (_, p, c) => `Host Overall: ${p}% (${c} vCPU)`
  },
  {
    re: /^Toplam Yük: %([\d.]+)$/,
    en: (_, p) => `Total Load: ${p}%`
  },
  {
    re: /^Sunucu: ([\d.]+) \/ ([\d.]+) GB$/,
    en: (_, u, t) => `Host: ${u} / ${t} GB`
  },
  {
    re: /^Aktif (\d+) konteyner$/,
    en: (_, n) => `${n} active containers`
  },
  {
    re: /^Diğer (\d+) portu göster$/,
    en: (_, n) => `Show ${n} other ports`
  },
  {
    re: /^(\d+) Servis$/,
    en: (_, n) => `${n} Services`
  },
  {
    re: /^(\d+)\/(\d+) Çalışıyor$/,
    en: (_, r, t) => `${r}/${t} Running`
  },
  {
    re: /^(\d+) Konteynerda Ağ Anomalisi Tespit Edildi!$/,
    en: (_, n) => `Network Anomaly Detected in ${n} Containers!`
  },
  {
    re: /^(\d+)x Normal Katı$/,
    en: (_, n) => `${n}x Normal Baseline`
  },
  {
    re: /^Hoş geldin, (.+)!$/,
    en: (_, u) => `Welcome, ${u}!`
  }
];

export function translateText(str, lang = 'en') {
  if (!str || typeof str !== 'string') return str;
  if (lang === 'tr') return str;

  const trimmed = str.trim();
  if (!trimmed) return str;

  if (TR_TO_EN_EXACT[trimmed]) {
    return str.replace(trimmed, TR_TO_EN_EXACT[trimmed]);
  }

  for (const rule of TR_PATTERNS) {
    const m = trimmed.match(rule.re);
    if (m) {
      return str.replace(trimmed, rule.en(...m));
    }
  }

  return str;
}

const origTextNodeMap = new WeakMap();
const origAttrMap = new WeakMap();

export function applyDomTranslation(root, lang = 'en') {
  if (!root || typeof document === 'undefined') return;

  // 1. Translate Text Nodes
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
  let node = walker.nextNode();
  while (node) {
    const parentTag = node.parentElement?.tagName;
    if (parentTag !== 'SCRIPT' && parentTag !== 'STYLE' && parentTag !== 'CODE' && parentTag !== 'TEXTAREA') {
      if (!origTextNodeMap.has(node)) {
        origTextNodeMap.set(node, node.nodeValue);
      } else {
        // If React updated the text node to a new source string, update the saved base if it matches known TR or differs from current translation
        const savedOrig = origTextNodeMap.get(node);
        const expectedCurrent = translateText(savedOrig, lang);
        if (node.nodeValue !== expectedCurrent && node.nodeValue !== savedOrig) {
          origTextNodeMap.set(node, node.nodeValue);
        }
      }

      const baseText = origTextNodeMap.get(node);
      const targetText = lang === 'en' ? translateText(baseText, 'en') : baseText;
      if (node.nodeValue !== targetText) {
        node.nodeValue = targetText;
      }
    }
    node = walker.nextNode();
  }

  // 2. Translate placeholder & title attributes
  if (root.querySelectorAll) {
    const elements = root.querySelectorAll('[placeholder], [title]');
    elements.forEach((el) => {
      let saved = origAttrMap.get(el);
      if (!saved) {
        saved = {
          placeholder: el.getAttribute('placeholder'),
          title: el.getAttribute('title')
        };
        origAttrMap.set(el, saved);
      }

      if (saved.placeholder) {
        const nextPh = lang === 'en' ? translateText(saved.placeholder, 'en') : saved.placeholder;
        if (el.getAttribute('placeholder') !== nextPh) {
          el.setAttribute('placeholder', nextPh);
        }
      }
      if (saved.title) {
        const nextTitle = lang === 'en' ? translateText(saved.title, 'en') : saved.title;
        if (el.getAttribute('title') !== nextTitle) {
          el.setAttribute('title', nextTitle);
        }
      }
    });
  }
}

