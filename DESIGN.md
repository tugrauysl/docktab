# DockTab Design Constitution (`DESIGN.md`)

Bu doküman, **DockTab** kullanıcı arayüzünün kalıcı görsel dilini, renk paletini, tipografi kurallarını, yerleşim mimarisini ve negatif kısıtlarını tanımlar. Tüm bileşenler (`Dashboard`, `Compose Stacks`, `Metrics`, `Live Logs`, `Alert Log`, `Settings`, `Auth`) bu kurallara sıkı sıkıya bağlıdır.

---

## 1. Tasarım Felsefesi (Uptime Kuma Engineering Aesthetic)

DockTab; yüksek kontrastlı, dikkat dağıtmayan, tek bakışta servis sağlığını (`Up` / `Down`), geçmiş nabız izini (**Heartbeat**) ve anlık telemetriyi gösteren mat kömür zeminli bir mühendislik panelidir.

### Negatif Kısıtlar (Kesinlikle Yasaklı Öğeler)
1. **Gradient Yasak:** Arka planlarda, kartlarda, rozetlerde veya butonlarda `bg-gradient-*` renk geçişleri kesinlikle kullanılmaz. Tüm yüzeyler ve butonlar düz (flat) renktedir.
2. **Dekoratif Emoji Yasak:** Başlıklarda, logoda, kartlarda, tablolarda veya butonlarda hiçbir dekoratif emoji kullanılmaz. Yalnızca tek renkli, net SVG ikonlar (`lucide-react`) kullanılır.
3. **Aşırı Yuvarlatılmış Köşeler Yasak:** `rounded-2xl`, `rounded-3xl` gibi balon/mobil uygulama hissi veren köşeler kullanılmaz. Tüm kartlar, paneller, inputlar ve butonlar keskin/minimalist (`4px` – `6px`, Tailwind `rounded` veya `rounded-md`) köşe yapısına sahiptir.
4. **Neon / Parlayan Gölgeler Yasak:** `shadow-lg`, `shadow-2xl`, `shadow-blue-500/20` gibi renkli ve ağır gölgeler kullanılmaz. Yüzey ayrımı yalnızca zemin kontrastı ve `1px` ince kenarlıklarla sağlanır.
5. **Çoklu Vurgu Rengi Karmaşası Yasak:** Arayüzde yalnızca tek bir birincil vurgu rengi kullanılır: **Uptime Kuma Yeşili (`#5CDD8B` / `#2ECC71`)**. Hata, çökme ve durma (`Down` / `Critical`) durumlarında ise yalnızca düz **Kırmızı (`#DC3545`)** kullanılır.

---

## 2. Renk Paleti ve Yüzey Tokenları

| Rol | Hex / Değer | Açıklama |
| :--- | :--- | :--- |
| **Ana Zemin (Canvas)** | `#0E1117` | Sayfa arka planı (mat koyu kömür) |
| **Kart & Liste Yüzeyi** | `#161B22` | Paneller, sol konteyner listesi, sağ detay kartları, tablolar |
| **İç / Gömülü Yüzey (Input & Terminal)** | `#0B0E14` | Arama kutuları, kod/log terminali, form elemanları |
| **Kenarlık & Ayırıcı Çizgi (Border)** | `1px solid rgba(255, 255, 255, 0.08)` | Tüm kart, tablo ve satır ayırıcıları (`border-white/[0.08]`) |
| **Birincil Vurgu (Uptime Green)** | `#5CDD8B` (Hover: `#2ECC71`) | `Up` rozetleri, aktif sekme/butonlar, sağlıklı heartbeat çubukları |
| **Hata / Çökme (Flat Red)** | `#DC3545` | `Down` / `Critical` rozetleri, durdurma aksiyonu, çökmüş heartbeat çubukları |
| **Uyarı / Duraklatma (Amber)** | `#F59E0B` | `Paused` / `Warning` durumu |
| **Birincil Metin** | `#F0F6FC` | Ana başlıklar, konteyner isimleri, aktif metrik değerleri |
| **İkincil Metin** | `#8B949E` | Etiketler, tablo başlıkları, zaman damgaları, imaj adları |

---

## 3. Tipografi Kuralları

- **Başlıklar ve Arayüz Etiketleri:** Standart sans-serif (`Inter`, `-apple-system`, `BlinkMacSystemFont`, `sans-serif`), net ağırlıklar (`font-medium`, `font-semibold`).
- **Sayısal Veriler ve Teknik Değerler:** Tüm yüzdeler (`100%`, `%0.4`), CPU/RAM/Ağ metrikleri, port numaraları, konteyner ID'leri, tarih/saat sütunları ve uptime süreleri için `font-mono` ve `tabular-nums` (`font-variant-numeric: tabular-nums`) zorunludur. Sayılar değişirken satır içi kayma (layout jitter) yaşanmaz.

---

## 4. Yerleşim Mimarisi (Uptime Kuma Split-Pane Layout)

### A. Üst Gezinme Çubuğu (`Navbar`)
- **Sol:** Düz `#5CDD8B` canlı sinyal/radar SVG ikonu ve `DockTab` başlığı (emoji yok).
- **Sağ / Orta:** Düz tasarımlı gezinme bağlantıları (`Dashboard`, `Compose Stacks`, `Metrics`, `Live Logs`, `Alert Log`). Aktif sekme `bg-[#5CDD8B] text-[#0E1117] font-semibold rounded` stilindedir. Yanında `EN/TR` dil anahtarı ve kullanıcı menüsü yer alır.

### B. Sol Panel (Servis / Konteyner Listesi)
- `#161B22` zeminli, `1px solid rgba(255, 255, 255, 0.08)` kenarlıklı dikey panel.
- **Üst Filtre Şeridi:** `Status` filtresi, `Nodes` (Çoklu Sunucu) seçicisi ve `Search...` arama kutusu.
- **Kompakt Liste Satırları:**
  - **Sol:** Düz yeşil (`#5CDD8B` zemin, `#0E1117` koyu metin) veya düz kırmızı (`#DC3545` zemin, beyaz metin) uptime yüzde rozeti (`100%`, `99.9%`, `0%`).
  - **Orta:** Konteyner adı (`text-sm font-medium text-[#F0F6FC]`).
  - **Sağ:** Yan yana dizilmiş ince dikey **Heartbeat** durum çizgileri (`20-24` adet).

### C. Sağ Panel (Detay & Quick Stats Görünümü)
- **Genel Özet (`Quick Stats` & Olay Tablosu):**
  - Üstte `Quick Stats` başlığı ve yatay istatistik kutusu (`Up`, `Down`, `Paused`, `CPU`, `RAM`, `Network`).
  - Altta `Name | Status | DateTime | Message` sütunlarından oluşan olay/uyarı tablosu (`Up` yeşil `#5CDD8B` rozet, `Down` kırmızı `#DC3545` rozet). `Name` sütunundaki konteyner adına tıklandığında doğrudan o konteynerin detay görünümüne geçilir.
- **Seçili Konteyner Detay Görünümü:**
  - Soldan bir konteyner seçildiğinde sağ panelde:
    1. **Büyük Konteyner Başlığı**, imaj/port bilgisi, hızlı kontrol butonları (`Pause/Stop`, `Restart`, `Genel Özete Dön`) ve sağda büyük durum rozeti (`Up` / `Down`).
    2. **Geniş Heartbeat Çubuğu:** Seçili konteynerin son kontrollerini gösteren büyük dikey nabız çizgileri.
    3. **Tek Satır Özet İstatistikler:** `CPU`, `RAM`, `Ağ (Net I/O)` ve `Uptime (%)` kartları.
    4. **Canlı Metrik Grafiği & Terminal Log Alanı:** Recharts zaman serisi grafiği (`#5CDD8B` çizgi/dolgu) ve hemen altında canlı konteyner terminal log konsolu.

---

## 5. Mikro-Animasyonlar

1. **Number Ticker:** Sayısal metrik değişimlerinde değerler anlık sıçrama yerine yumuşak `tabular-nums` geçişiyle güncellenir.
2. **Canlı Durum Noktası (Pulse):** Aktif servislerin durum göstergesinde hafif, göz yormayan `pulse` animasyonu çalışır.
3. **Stagger Geçişi:** Liste satırları ve paneller ekrana gelirken kısa (`15ms-25ms` gecikmeli) `fade-slide` stagger geçişi uygulanır.
