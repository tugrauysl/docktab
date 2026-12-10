<div align="center">
  <img src="client/public/docktab.svg" alt="DockTab Logo" width="110" height="110" />
  <h1>DockTab</h1>
  <p><strong>Hafif, Gerçek Zamanlı Docker İzleme ve Çoklu Sunucu Yönetim Paneli</strong></p>
  <p>
    <a href="README.md">English</a> | <strong>Türkçe</strong>
  </p>
</div>

---

## Genel Bakış

DockTab; Node.js 24 (yerleşik `node:sqlite`), Express, WebSocket ve React ile geliştirilmiş, harici veritabanı gerektirmeyen hafif bir Docker izleme ve konteyner yönetim panelidir. Gerçek zamanlı konteyner metrikleri, Uptime Kuma tarzı heartbeat çubukları, Compose stack gruplama, canlı terminal logları ve çoklu sunucu (Master / Agent) izleme özelliklerini tek konteynerda sunar.

![DockTab Panel Ekran Görüntüsü](docs/screenshot.png)

---

## Temel Özellikler

- **Gerçek Zamanlı CPU, RAM ve Ağ Metrikleri:** 3 saniyelik canlı veri akışı, geçmiş zaman serisi grafikleri, sunucu geneli kaynak katmanı ve ağ trafiği anomali tespiti.
- **Uptime Kuma Tarzı Heartbeat Çubukları:** Kompakt servis listesi, canlı uptime yüzde rozetleri ve renk kodlu geçmiş durum şeritleri.
- **Master / Agent Çoklu Sunucu Mimarisi:** Uzak Linux/VDS sunucularını, gelen Docker portu açmadan giden WebSocket tüneli (`MODE=agent`) üzerinden güvenli şekilde izleme ve yönetme.
- **Durum Geçişli Anti-Spam Alarmlar:** Konteyner durma/çökme, yeniden başlama, CPU/RAM eşik aşımı, ağ anomalisi ve sunucu kopma olaylarında Discord, Telegram, Slack ve SMTP üzerinden bekleme süreli (cooldown) anlık bildirimler.
- **Özelleştirilebilir Bildirim Şablonları:** `{{container}}`, `{{project}}`, `{{level}}`, `{{title}}`, `{{message}}`, `{{cpu}}`, `{{memory}}`, `{{time}}` değişkenleriyle canlı önizlemeli şablon düzenleyici.
- **Yerleşik EN / TR Dil Desteği:** Hem arayüzde hem de backend bildirimlerinde varsayılan İngilizce ve tek tıkla Türkçe geçiş desteği.
- **Harici Veritabanı Gerektirmez:** WAL modunda çalışan Node.js 24 yerleşik SQLite (`node:sqlite`) ile minimum bellek tüketimi ve hızlı kurulum.

---

## Docker Compose ile Hızlı Başlangıç

Bir `docker-compose.yml` dosyası oluşturun (veya depoyu klonlayın) ve DockTab'i başlatın:

```yaml
services:
  docktab:
    image: ghcr.io/tugrauysl/docktab:latest
    container_name: docktab
    restart: unless-stopped
    ports:
      - "3777:3777"
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock:ro
      - docktab_data:/app/server/data
    environment:
      - PORT=3777
      - NODE_ENV=production
      - MODE=master
      - TZ=Europe/Istanbul

volumes:
  docktab_data:
    driver: local
```

Hazır imajı çekip konteyneri ayağa kaldırın:

```bash
docker compose up -d
```

Tarayıcınızdan `http://sunucu-ip-adresiniz:3777` adresine girerek İlk Kurulum Sihirbazı üzerinden yönetici hesabınızı oluşturabilirsiniz.

---

## Docker Run ile Hızlı Başlangıç

DockTab'i GitHub Container Registry üzerinden tek komutla doğrudan başlatabilirsiniz:

```bash
docker run -d \
  --name docktab \
  --restart unless-stopped \
  -p 3777:3777 \
  -v /var/run/docker.sock:/var/run/docker.sock:ro \
  -v docktab_data:/app/server/data \
  -e PORT=3777 \
  -e NODE_ENV=production \
  -e MODE=master \
  ghcr.io/tugrauysl/docktab:latest
```

---

## Uzak Agent Sunucusu (Node) Ekleme

DockTab, hafif bir giden WebSocket ajanı ile birden fazla uzak Docker sunucusunu tek panelden izlemenizi sağlar. Uzak sunucuda `2375` portu açmanıza gerek yoktur.

1. DockTab arayüzünde **Ayarlar -> Sunucular / Nodes** bölümüne gidin.
2. **Sunucu Ekle** seçeneğiyle uzak sunucunuz için benzersiz bir `AGENT_TOKEN` oluşturun.
3. Uzak sunucuda `MASTER_URL` değerini DockTab Master adresinize (`ws://` veya `wss://`) yönlendirerek ajan konteynerını başlatın:

```bash
docker run -d \
  --name docktab-agent \
  --restart unless-stopped \
  -v /var/run/docker.sock:/var/run/docker.sock:ro \
  -e MODE=agent \
  -e MASTER_URL=wss://your-master-domain \
  -e AGENT_TOKEN=dt_agent_uretilen_token \
  ghcr.io/tugrauysl/docktab:latest
```

Bağlantı kurulduğunda uzak sunucu üst menüdeki sunucu seçicisinde görünür; canlı metrikler, loglar ve konteyner aksiyonları Master paneli üzerinden yönetilebilir.

---

## CLI ile Şifre Kurtarma

Yönetici şifrenizi unutursanız ve SMTP tanımlı değilse, sunucu terminalinden yerleşik CLI kurtarma aracını çalıştırarak şifrenizi sıfırlayabilirsiniz:

```bash
docker exec -it docktab npm run reset-password
```

Etkileşimsiz (tek satır) sıfırlama için kullanıcı adı ve yeni şifreyi argüman olarak verebilirsiniz:

```bash
docker exec -it docktab npm run reset-password -- admin YeniGuvenliSifre123
```

---

## Yerel Geliştirme

```bash
# Sunucu ve istemci bağımlılıklarını yükleyin
npm run install:all

# Frontend derlemesini alın ve sunucuyu http://localhost:3777 üzerinde başlatın
npm run build:client
npm start
```

İki ayrı terminalde hot-reload ile geliştirmek için:

```bash
# Terminal 1 - Backend (http://localhost:3777)
npm run dev:server

# Terminal 2 - Frontend (http://localhost:5173, otomatik :3777 proxy)
npm run dev:client
```

---

## Katkıda Bulunma ve Çeviriler

Katkılar, hata bildirimleri ve özellik önerileri her zaman açıktır.

- **Kod Katkıları:** Depoyu fork edin, yeni bir branch açın, `cd client && npm run build` komutunun hatasız geçtiğini doğrulayın ve Pull Request gönderin.
- **Çeviriler (`locales`):** DockTab yerleşik İngilizce (`en`) ve Türkçe (`tr`) dil desteği ile gelir. Yeni bir dil eklemek veya mevcut çevirileri geliştirmek için `client/src/utils/i18n.js` (ve gelecekteki `locales/` dosyaları) ile `server/src/services/alert.service.js` içindeki bildirim metinlerine katkıda bulunabilirsiniz.

---

## Lisans

Bu proje **MIT Lisansı** ile lisanslanmıştır.
