<div align="center">
  <img src="client/public/docktab.svg" alt="DockTab Logo" width="110" height="110" />
  <h1>DockTab</h1>
  <p><strong>Lightweight, Real-Time Docker Monitoring and Multi-Node Management Dashboard</strong></p>
  <p>
    <strong>English</strong> | <a href="README.tr.md">Türkçe</a>
  </p>
</div>

---

## Overview

DockTab is a self-hosted, lightweight Docker monitoring and container management dashboard built with Node.js 24 (native `node:sqlite`), Express, WebSockets, and React. It delivers real-time container telemetry, Uptime Kuma-style heartbeat strips, Compose stack grouping, live terminal logs, and multi-node remote monitoring without external database dependencies.

![DockTab Dashboard Screenshot](docs/screenshot.png)

---

## Key Features

- **Real-Time CPU, RAM, and Network Metrics:** Live 3-second polling and historical time-series charts with host-level resource overlays and network anomaly spike detection.
- **Uptime Kuma-Style Heartbeat Bars:** Compact container list and detail views with live uptime percentage badges and color-coded heartbeat history strips.
- **Master / Agent Multi-Node Architecture:** Monitor remote Linux servers and VDS hosts over outbound WebSocket tunnels (`MODE=agent`) without opening inbound Docker daemon ports.
- **State-Transition Anti-Spam Alerts:** Instant notifications on container crash/stop, recovery/start, CPU/RAM threshold breaches, network anomalies, and node disconnects with built-in cooldowns for Discord, Telegram, Slack, and SMTP.
- **Customizable Alert Templates:** Uptime Kuma-style variable templates (`{{container}}`, `{{project}}`, `{{level}}`, `{{title}}`, `{{message}}`, `{{cpu}}`, `{{memory}}`, `{{time}}`) with live preview and per-language defaults.
- **Built-In EN / TR Localization:** Full English (default) and Turkish support across both the web interface and backend alert notifications.
- **Zero External Database:** Powered by Node.js 24 built-in SQLite (`node:sqlite`) in WAL mode for minimal memory footprint and single-container deployment.

---

## Quick Start with Docker Compose

Create a `docker-compose.yml` file (or clone this repository) and start DockTab:

```yaml
services:
  docktab:
    build:
      context: .
      dockerfile: Dockerfile
    image: docktab:latest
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
      - TZ=UTC

volumes:
  docktab_data:
    driver: local
```

Build and launch the container:

```bash
docker compose up -d --build
```

Open DockTab in your browser at `http://your-server-ip:3777` and complete the Initial Setup Wizard to create your administrator account.

---

## Quick Start with Docker Run

If you already built the `docktab:latest` image, you can start DockTab with a single command:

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
  docktab:latest
```

---

## Adding Remote Agent Nodes

DockTab supports monitoring multiple remote Docker hosts using a lightweight outbound WebSocket agent. Remote nodes do not need to expose port `2375` or accept inbound connections.

1. In the DockTab web UI, go to **Settings -> Servers / Nodes**.
2. Click **Add Server** to generate a unique `AGENT_TOKEN` for your remote host.
3. Run the agent container on the remote server, pointing `MASTER_URL` to your DockTab Master instance (`ws://` or `wss://`):

```bash
docker run -d \
  --name docktab-agent \
  --restart unless-stopped \
  -v /var/run/docker.sock:/var/run/docker.sock:ro \
  -e MODE=agent \
  -e MASTER_URL=wss://your-master-domain \
  -e AGENT_TOKEN=dt_agent_your_generated_token \
  docktab:latest
```

Once connected, the remote server appears in the node switcher and streams live container metrics, logs, and container actions through the Master dashboard.

---

## Password Recovery via CLI

If you lose access to your administrator account and SMTP is not configured, you can reset any user's password directly from the host terminal using the built-in CLI recovery tool:

```bash
docker exec -it docktab npm run reset-password
```

For non-interactive resets, pass the username and new password as arguments:

```bash
docker exec -it docktab npm run reset-password -- admin NewSecurePassword123
```

---

## Local Development

```bash
# Install dependencies for both server and client
npm run install:all

# Build frontend and start production server on http://localhost:3777
npm run build:client
npm start
```

For hot-reload development in two terminals:

```bash
# Terminal 1 - Backend (http://localhost:3777)
npm run dev:server

# Terminal 2 - Frontend (http://localhost:5173, proxied to :3777)
npm run dev:client
```

---

## Contributing & Translations

Contributions, bug reports, and feature requests are welcome.

- **Code Contributions:** Fork the repository, create a feature branch, verify `cd client && npm run build`, and open a Pull Request.
- **Translations (`locales`):** DockTab ships with built-in English (`en`) and Turkish (`tr`) translations. If you would like to add a new language or improve existing translations, you can contribute locale dictionaries under `client/src/utils/i18n.js` (and future `locales/` files) as well as backend alert message templates in `server/src/services/alert.service.js`.

---

## License

This project is licensed under the **MIT License**.
