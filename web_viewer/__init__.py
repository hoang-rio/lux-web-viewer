import asyncio
import ssl
import threading
from logging import Logger
from os import path
from typing import Optional

from aiohttp.aiohttp import web

from . import charts
from . import config
from . import db
from . import mobile
from . import modbus_routes
from . import notifications
from . import security
from . import settings_routes
from . import streaming
from . import trigger_routes
from . import tuya_routes
from .db import dict_factory


def create_runner():
    app = web.Application(middlewares=[security.basic_auth_middleware])
    app.add_routes([
        web.get("/", streaming.http_handler),
        web.get("/ws", streaming.websocket_handler),
        web.get("/events", streaming.sse_handler),
        web.get("/state", streaming.state),
        web.get("/mobile/state", mobile.mobile_state),
        web.post("/fcm/register", mobile.register_fcm),
        web.get("/hourly-chart", charts.hourly_chart),
        web.get("/daily-chart", charts.daily_chart),
        web.get("/monthly-chart", charts.monthly_chart),
        web.get("/yearly-chart", charts.yearly_chart),
        web.get("/total", charts.total),
        web.get("/notification-history", notifications.notification_history),
        web.post("/notification-mark-read", notifications.mark_notifications_read),
        web.get("/notification-unread-count", notifications.notification_unread_count),
        web.delete("/notification/{id}", notifications.delete_notification),
        web.get("/settings", settings_routes.get_settings),
        web.get("/has-admin-access", security.has_admin_access),
        web.post("/settings", settings_routes.update_settings),
        web.get("/tuya-devices", tuya_routes.get_tuya_devices),
        web.get("/tuya-devices/mappings", tuya_routes.get_device_mappings),
        web.post("/tuya-devices/scan", tuya_routes.scan_tuya_devices),
        web.get("/tuya-devices/wizard-status", tuya_routes.tuya_wizard_status),
        web.post("/tuya-devices", tuya_routes.add_tuya_device),
        web.put("/tuya-devices/{id}", tuya_routes.update_tuya_device),
        web.delete("/tuya-devices/{id}", tuya_routes.delete_tuya_device),
        web.post("/tuya-devices/{id}/status", tuya_routes.get_device_status),
        web.post("/tuya-devices/batch-status", tuya_routes.batch_device_status),
        web.post("/tuya-devices/{id}/control", tuya_routes.control_device),
        web.get("/triggers", trigger_routes.get_triggers),
        web.post("/triggers", trigger_routes.save_trigger_route),
        web.delete("/triggers/{id}", trigger_routes.delete_trigger_route),
        web.post("/triggers/{id}/test", trigger_routes.test_trigger_route),
        web.get("/triggers/{id}/history", trigger_routes.get_trigger_history_route),
        web.get("/modbus/status", modbus_routes.modbus_status),
        web.get("/modbus/registers", modbus_routes.modbus_registers_route),
        web.get("/modbus/read", modbus_routes.modbus_read),
        web.post("/modbus/write", modbus_routes.modbus_write),
        web.static("/", path.join(path.dirname(__file__), "build"))
    ])
    return web.AppRunner(app, access_log=None)


async def start_server(host="127.0.0.1", port=1337, ssl_context: Optional[ssl.SSLContext] = None):
    runner = create_runner()
    config.logger.info(f"Start server on {host}:{port}")
    await runner.setup()
    site = web.TCPSite(runner, host, port, ssl_context=ssl_context)
    await site.start()


loop: Optional[asyncio.AbstractEventLoop] = None


def _parse_ports(value, label: str) -> list[int]:
    """Parse comma-separated port config. Returns deduped list of valid int ports."""
    ports: list[int] = []
    seen: set[int] = set()
    for raw in str(value).split(","):
        raw = raw.strip()
        if not raw:
            continue
        try:
            port = int(raw)
        except Exception:
            config.logger.error("Invalid %s value '%s'; skipping.", label, raw)
            continue
        if port in seen:
            continue
        seen.add(port)
        ports.append(port)
    return ports


def run_http_server():
    global loop
    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    host = config.config.get("HOST", "127.0.0.1")

    ports_config = config.config.get("PORTS")
    if ports_config is None or str(ports_config).strip() == "":
        ports_config = config.config.get("PORT")
    if ports_config is None or str(ports_config).strip() == "":
        ports_config = "1337"
    http_ports = _parse_ports(ports_config, "PORTS/PORT")
    if not http_ports:
        http_ports = [1337]

    ssl_context = security.get_ssl_context()

    # Start HTTP server(s) on configured PORTS/PORT
    for http_port in http_ports:
        loop.run_until_complete(start_server(host=host, port=http_port, ssl_context=None))

    # If HTTPS is enabled and we successfully created an SSL context, start HTTPS listener(s).
    https_ports: list[int] = []
    https_ports_config = config.config.get("HTTPS_PORTS")
    if https_ports_config is None or str(https_ports_config).strip() == "":
        https_ports_config = config.config.get("HTTPS_PORT")

    if ssl_context is not None:
        if https_ports_config is None or str(https_ports_config).strip() == "":
            config.logger.info("HTTPS_ENABLED set but HTTPS_PORTS/HTTPS_PORT is not configured; HTTPS listener will not start.")
        else:
            for https_port in _parse_ports(https_ports_config, "HTTPS_PORTS/HTTPS_PORT"):
                if https_port in http_ports:
                    config.logger.warning(
                        "HTTPS port %s is the same as an HTTP PORT (%s); HTTPS will not start on this port to avoid conflict.",
                        https_port,
                        https_port,
                    )
                    continue
                loop.run_until_complete(start_server(host=host, port=https_port, ssl_context=ssl_context))
                https_ports.append(https_port)

    # If HOST_IPV6 is configured, also bind to that address for whichever ports are in use.
    host_ipv6 = config.config.get("HOST_IPV6")
    if host_ipv6:
        for http_port in http_ports:
            try:
                loop.run_until_complete(start_server(host=host_ipv6, port=http_port, ssl_context=None))
            except Exception as e:
                config.logger.error(f"Failed to start IPv6 HTTP server on {host_ipv6}:{http_port} - {e}")

        if ssl_context is not None:
            for https_port in https_ports:
                try:
                    loop.run_until_complete(start_server(host=host_ipv6, port=https_port, ssl_context=ssl_context))
                except Exception as e:
                    config.logger.error(f"Failed to start IPv6 HTTPS server on {host_ipv6}:{https_port} - {e}")
    loop.run_forever()


class WebViewer(threading.Thread):
    def __init__(self, _logger: Logger):
        super().__init__()
        config.set_logger(_logger)

    def run(self) -> None:
        run_http_server()

    def stop(self) -> None:
        global loop
        if loop is not None:
            loop.call_soon_threadsafe(loop.stop)


if __name__ == "__main__":
    run_http_server()