# Lux Web Viewer

[Tiếng Việt](README-vi.md) | English

[![GitHub Release](https://img.shields.io/github/v/release/hoang-rio/lux-web-viewer)](https://github.com/hoang-rio/lux-web-viewer/releases) [![License](https://img.shields.io/github/license/hoang-rio/lux-web-viewer?color=blue)](LICENSE) [![Commit activity](https://img.shields.io/github/commit-activity/m/hoang-rio/lux-web-viewer)](https://github.com/hoang-rio/lux-web-viewer/commits/main/) [![GitHub last commit](https://img.shields.io/github/last-commit/hoang-rio/lux-web-viewer?color=blue)](https://github.com/hoang-rio/lux-web-viewer)

[![Docker publish action status](https://img.shields.io/github/actions/workflow/status/hoang-rio/lux-web-viewer/docker-publish.yml?label=docker%20publish%20action)](https://github.com/hoang-rio/lux-web-viewer/actions/workflows/docker-publish.yml) [![Docker Image Latest](https://ghcr-badge.egpl.dev/hoang-rio/lux-web-viewer/latest_tag?trim=major&label=latest%20image%20tag)](https://github.com/hoang-rio/lux-web-viewer/pkgs/container/lux-web-viewer) [![Docker Image Latest](https://ghcr-badge.egpl.dev/hoang-rio/lux-web-viewer/tags?trim=major)](https://github.com/hoang-rio/lux-web-viewer/pkgs/container/lux-web-viewer) [![Docker Image Size](https://ghcr-badge.egpl.dev/hoang-rio/lux-web-viewer/size)](https://github.com/hoang-rio/lux-web-viewer/pkgs/container/lux-web-viewer)

## About
<p align="center">
    <img src="misc/lux-viewer-logo.png" alt="Lux Viewer Logo"/>
</p>
A python script allow watch Luxpower SNA inverter in realtime. Tested in Luxpower SNA 6K with old wifi dongle (BAxxxxxx wifi name)

## Inverter setup
See wiki from `lxp-bridge` [here](https://github.com/celsworth/lxp-bridge/wiki/Inverter-Setup). _(You can ignore AC charge setup)_

## Configuration
* Copy `.env.example` to `.env`
* Update configuration in `.env` with your info

### ReadInput Mode (DONGLE/SERVER)
You can control which inverter input frame is requested by setting `READ_INPUT_MODE` in `.env`:

* `READ_INPUT_MODE=INPUT1` (aliases: `INPUT1`, `READINPUT1`, `READ_INPUT1`): request only ReadInput1 (register `0`, count `40`)
* `READ_INPUT_MODE=ALL` : request ReadInput1 -> ReadInput4 sequentially (registers `0`, `40`, `80`, `120`)

`ALL` provides the most complete data set by combining ReadInput1-4, while `INPUT1` uses smaller payloads.

## Installation and run
* Sync gitsubmodule with `git submodule init && git submodule update`
* Python 3 required
* Setup python venv with `python -m venv venv`
* Active python venv `source venv/Scripts/activate` on git-bash Windows or `source venv/bin/active` on Unix/Linux
* Install dependencies with `pip install -r requirements.txt` or `./pip-binary-install.sh` on low-end device (example: OpenWrt router)
* Run application with `python app.py`
> If you can't install and run you can use docker method bellow

## Locking for docker? Here is step
* cd to `docker` folder
* run command `docker compose up -d` to run docker container

## Mobile Application
You can implement your own notification app for Android/iOS and save tokens to `devices.json` to receive push alerts when grid connection state changes.

The author also provides a **Lux App Viewer (Android/iOS)**. If you need it, feel free to contact for more support.

The built-in web server exposes mobile-friendly APIs:
* `POST /fcm/register` with JSON (or form body) `token=<firebase_device_token>` to register a device token
* `GET /mobile/state` to read current grid connection state and state-change history

## Web Viewer
* Build FE with command `cd web_viewer/fe_src && yarn install && yarn build` (Ignore this step if you run via docker)
* Now you can see LuxPower realtime web viewer in http://localhost:88 (or other ports if you changed `PORTS` in `.env`; `PORTS` is comma-separated and falls back to `PORT`).
* HTTPS is also supported; enable it by setting `HTTPS_ENABLED=true` and providing `HTTPS_PORTS` (comma-separated, falls back to `HTTPS_PORT`), `HTTPS_CERT_FILE`, and `HTTPS_KEY_FILE` in `.env`.

## Tuya Device Automation
The app includes a built-in trigger/automation system that can control Tuya smart devices and send push notifications based on inverter data conditions.

### How it works
Each trigger follows a **When → Conditions → Action** model:
* **When**: Optional time window and day-of-week filter (e.g. only on weekdays from 08:00–18:00)
* **Conditions**: One or more conditions that must all be met (e.g. SOC < 30%, PV power > 2000W, or a Tuya device DPS value)
* **Action**: Execute one or more actions when all conditions are met (e.g. turn on a relay, set a DPS value, or send a push notification)
* **Execute failed action**: When the main action is a Tuya device control, you can configure one fallback action to run if any Tuya control fails — do nothing (default), send a notification, or retry the failed control(s) up to 10 times. Legacy empty-notification configs are migrated to do nothing.

### Setup
1. Run tinytuya wizard (`python -m tinytuya wizard`) to discover Tuya devices on your network and generate `devices.json`
2. Add devices in **Settings → Devices** tab (or they are auto-imported from `devices.json`)
3. Create triggers in **Settings → Triggers** tab
4. Set `ADMIN_ALLOWED_CIDR` in `.env` to allow remote access to trigger configuration

### Features
* Control any local Tuya device (on/off, toggle, set value) via Wi-Fi
* Conditions based on inverter data (SOC, PV power, grid power, battery temperature, etc.) or Tuya device DPS values
* Support for multiple actions per trigger
* Failure handling for Tuya controls: do nothing (default), notification, or configurable retry of the failed action(s)
* Cooldown period to prevent rapid re-triggering
* Execution history with detailed action logs (last 10 per trigger)
* Push notifications via Firebase Cloud Messaging (FCM)
* Test triggers manually from the UI

> **Note**: Tuya devices must be on the same local network. The app uses `tinytuya` for direct local device control — no cloud API required.

## Modbus Register Read/Write
The app can read and write inverter registers over the Modbus protocol through the existing dongle connection (SERVER mode) — no extra hardware or configuration is required. Modbus requests are seamlessly interleaved with the normal ReadInput polling so real-time monitoring keeps running.

### Features
* Read/write Modbus registers (fc 3/4 read, fc 6/16 write) via the dongle
* ~60 settings grouped into categories: Beep/Audio, Application, Charge, Discharge, Battery
* Admin dashboard (Settings → Modbus) to browse, read, and apply register values
* Reading works with both the built-in dongle and modbus-controller (client mode)

### REST APIs (admin-gated)
* `GET /modbus/status` — controller status
* `GET /modbus/registers` — register catalog grouped by category
* `GET /modbus/read?category=<key>` — read current values (omit `category` to read all)
* `POST /modbus/write` with JSON `{ "key": <register key>, "value": <new value> }` to write a register

Access is restricted to clients within `ADMIN_ALLOWED_CIDR`.

<center>
<picture style="max-width: 800px">
    <source srcset="misc/screenshot-light.png" media="(prefers-color-scheme: light)"/>
    <source srcset="misc/screenshot-dark.png"  media="(prefers-color-scheme: dark)"/>
    <img src="misc/screenshot-light.png"/>
</picture>
</center>

## License

This project is dual-licensed by **Hoàng Rio**:

- **AGPL-3.0-or-later** (open source): You may use, modify, and distribute this project under the terms of the GNU Affero General Public License v3.0 or later. If you run a modified version and let users interact with it over a network, you must provide the corresponding source code under AGPL-3.0-or-later. See [LICENSE](LICENSE).
- **Commercial license**: If you want to use this project without AGPL obligations (for example, proprietary/SaaS use without releasing modified source), contact **hi@hoangnguyendong.dev**. See [COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md).

## Third-party

Thanks to [@celsworth](https://github.com/celsworth) by awesome project [celsworth/lxp-packet](https://github.com/celsworth/lxp-packet) *(has been deleted)* and [celsworth/lxp-bridge](https://github.com/celsworth/lxp-bridge) (under MIT License)

This project includes code from `aiohttp` (https://github.com/aio-libs/aiohttp) which is licensed under Apache-2.0 AND MIT.