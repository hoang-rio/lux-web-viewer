import asyncio
import sys
import types
import unittest
from unittest import mock


def _stub_module(name, attrs=None):
    mod = types.ModuleType(name)
    for k, v in (attrs or {}).items():
        setattr(mod, k, v)
    sys.modules[name] = mod
    return mod


# Stub heavy external deps only if missing (keeps real modules when available).
for _name, _attrs in [
    ("dotenv", {"dotenv_values": lambda *a, **k: {}}),
    ("multidict", {"istr": str}),
]:
    if _name not in sys.modules:
        try:
            __import__(_name)
        except Exception:
            _stub_module(_name, _attrs)

if "aiohttp.aiohttp.web" not in sys.modules:
    try:
        __import__("aiohttp.aiohttp.web")
    except Exception:
        aiohttp_mod = sys.modules.get("aiohttp") or _stub_module("aiohttp")
        aiohttp_pkg = sys.modules.get("aiohttp.aiohttp") or _stub_module("aiohttp.aiohttp")
        web_mod = _stub_module("aiohttp.aiohttp.web")
        web_mod.Application = mock.MagicMock
        web_mod.AppRunner = mock.MagicMock
        web_mod.TCPSite = mock.MagicMock
        web_mod.middleware = lambda f: f
        web_mod.Request = object
        web_mod.Response = mock.MagicMock
        web_mod.json_response = mock.MagicMock
        web_mod.get = lambda *a, **k: ("GET", a, k)
        web_mod.post = lambda *a, **k: ("POST", a, k)
        web_mod.put = lambda *a, **k: ("PUT", a, k)
        web_mod.delete = lambda *a, **k: ("DELETE", a, k)
        web_mod.static = lambda *a, **k: ("STATIC", a, k)
        aiohttp_pkg.web = web_mod
        aiohttp_mod.aiohttp = aiohttp_pkg

# Stub web_viewer sibling modules imported by __init__ only when unavailable.
for _m in [
    "web_viewer.charts", "web_viewer.db", "web_viewer.mobile", "web_viewer.modbus_routes",
    "web_viewer.notifications", "web_viewer.settings_routes", "web_viewer.streaming",
    "web_viewer.trigger_routes", "web_viewer.tuya_routes",
]:
    if _m not in sys.modules:
        try:
            __import__(_m)
        except Exception:
            _stub_module(_m)
if "web_viewer.db" in sys.modules and not hasattr(sys.modules["web_viewer.db"], "dict_factory"):
    sys.modules["web_viewer.db"].dict_factory = lambda cursor, row: {}

import web_viewer.__init__ as web_init


class TestParsePorts(unittest.TestCase):
    def test_parses_comma_separated_ports(self):
        self.assertEqual(web_init._parse_ports("88,8080,8443", "PORTS"), [88, 8080, 8443])

    def test_trims_whitespace_and_skips_empty(self):
        self.assertEqual(web_init._parse_ports(" 88 , , 8080 ,, ", "PORTS"), [88, 8080])

    def test_dedupes_preserving_order(self):
        self.assertEqual(web_init._parse_ports("88,8080,88,8080,9090", "PORTS"), [88, 8080, 9090])

    def test_invalid_entries_are_skipped(self):
        with mock.patch.object(web_init.config.logger, "error"):
            ports = web_init._parse_ports("88,abc,8080", "PORTS")
        self.assertEqual(ports, [88, 8080])

    def test_empty_value_returns_empty_list(self):
        self.assertEqual(web_init._parse_ports("", "PORTS"), [])
        self.assertEqual(web_init._parse_ports(" , , ", "PORTS"), [])


class TestRunHttpServerPorts(unittest.TestCase):
    def _run(self, cfg, ssl_context=None):
        calls = []

        async def fake_start_server(host="127.0.0.1", port=1337, ssl_context=None):
            calls.append((host, port, ssl_context))

        real_loop = asyncio.new_event_loop()
        orig_run_forever = real_loop.run_forever
        orig_run_until_complete = real_loop.run_until_complete

        def _run_until_complete(coro):
            real_loop.run_forever = orig_run_forever
            try:
                return orig_run_until_complete(coro)
            finally:
                real_loop.run_forever = mock.Mock()

        real_loop.run_until_complete = _run_until_complete
        real_loop.run_forever = mock.Mock()

        with mock.patch.object(web_init, "start_server", side_effect=fake_start_server), \
             mock.patch.object(web_init.security, "get_ssl_context", return_value=ssl_context), \
             mock.patch.object(web_init.config, "config", cfg), \
             mock.patch("asyncio.new_event_loop", return_value=real_loop), \
             mock.patch("asyncio.set_event_loop"):
            web_init.run_http_server()

        real_loop.close()
        return calls

    def test_ports_takes_precedence_over_port(self):
        calls = self._run({"HOST": "127.0.0.1", "PORTS": "8080,8081", "PORT": "9999"})
        self.assertEqual(calls, [
            ("127.0.0.1", 8080, None),
            ("127.0.0.1", 8081, None),
        ])

    def test_falls_back_to_port_when_ports_missing(self):
        calls = self._run({"HOST": "127.0.0.1", "PORT": "8888"})
        self.assertEqual(calls, [("127.0.0.1", 8888, None)])

    def test_defaults_to_1337_when_no_port_config(self):
        calls = self._run({"HOST": "127.0.0.1"})
        self.assertEqual(calls, [("127.0.0.1", 1337, None)])

    def test_https_ports_fallback_to_https_port(self):
        ssl_ctx = object()
        calls = self._run(
            {"HOST": "127.0.0.1", "PORTS": "8080", "HTTPS_PORT": "8443"},
            ssl_context=ssl_ctx,
        )
        self.assertEqual(calls, [
            ("127.0.0.1", 8080, None),
            ("127.0.0.1", 8443, ssl_ctx),
        ])

    def test_https_ports_takes_precedence_over_https_port(self):
        ssl_ctx = object()
        calls = self._run(
            {
                "HOST": "127.0.0.1",
                "PORTS": "8080",
                "HTTPS_PORTS": "8443,9443",
                "HTTPS_PORT": "9999",
            },
            ssl_context=ssl_ctx,
        )
        self.assertEqual(calls, [
            ("127.0.0.1", 8080, None),
            ("127.0.0.1", 8443, ssl_ctx),
            ("127.0.0.1", 9443, ssl_ctx),
        ])

    def test_https_port_same_as_http_port_is_skipped(self):
        ssl_ctx = object()
        with mock.patch.object(web_init.config.logger, "warning") as warn:
            calls = self._run(
                {"HOST": "127.0.0.1", "PORTS": "8080,8443", "HTTPS_PORTS": "8443,9443"},
                ssl_context=ssl_ctx,
            )
        self.assertEqual(calls, [
            ("127.0.0.1", 8080, None),
            ("127.0.0.1", 8443, None),
            ("127.0.0.1", 9443, ssl_ctx),
        ])
        warn.assert_called()

    def test_no_https_when_ssl_context_missing(self):
        calls = self._run(
            {"HOST": "127.0.0.1", "PORTS": "8080", "HTTPS_PORTS": "8443"},
            ssl_context=None,
        )
        self.assertEqual(calls, [("127.0.0.1", 8080, None)])

    def test_ipv6_binds_all_http_and_started_https_ports(self):
        ssl_ctx = object()
        calls = self._run(
            {
                "HOST": "0.0.0.0",
                "PORTS": "8080,8081",
                "HTTPS_PORTS": "8443",
                "HOST_IPV6": "::",
            },
            ssl_context=ssl_ctx,
        )
        self.assertEqual(calls, [
            ("0.0.0.0", 8080, None),
            ("0.0.0.0", 8081, None),
            ("0.0.0.0", 8443, ssl_ctx),
            ("::", 8080, None),
            ("::", 8081, None),
            ("::", 8443, ssl_ctx),
        ])

    def test_https_ports_not_configured_logs_info(self):
        ssl_ctx = object()
        with mock.patch.object(web_init.config.logger, "info") as info:
            calls = self._run({"HOST": "127.0.0.1", "PORTS": "8080"}, ssl_context=ssl_ctx)
        self.assertEqual(calls, [("127.0.0.1", 8080, None)])
        self.assertTrue(any("HTTPS_PORTS/HTTPS_PORT is not configured" in str(c.args[0]) for c in info.call_args_list))


class TestAppWebSocketClientPortResolution(unittest.TestCase):
    def test_uses_first_port_from_ports(self):
        # Mirrors app.initialize_web_socket_client resolution logic
        config = {"PORTS": "8080,8081", "PORT": "9999"}
        ports_config = config.get("PORTS") or config.get("PORT") or "1337"
        ws_port = int(str(ports_config).split(",")[0].strip())
        self.assertEqual(ws_port, 8080)

    def test_falls_back_to_port(self):
        config = {"PORT": "8888"}
        ports_config = config.get("PORTS") or config.get("PORT") or "1337"
        ws_port = int(str(ports_config).split(",")[0].strip())
        self.assertEqual(ws_port, 8888)

    def test_defaults_to_1337(self):
        config = {}
        ports_config = config.get("PORTS") or config.get("PORT") or "1337"
        ws_port = int(str(ports_config).split(",")[0].strip())
        self.assertEqual(ws_port, 1337)


if __name__ == "__main__":
    unittest.main()
