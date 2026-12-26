"""Unit & security tests for locomo.vision BFF."""
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import AsyncMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient

from app import auth
from app.config import settings
from app.main import app


class TestLocomoVisionBFF(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        settings.DATA_DIR = Path(self.tmp.name)
        auth.reset_auth_state_for_tests()
        self.client = TestClient(app)

    def tearDown(self):
        self.tmp.cleanup()

    def test_fail_closed_unauthenticated_and_security_headers(self):
        r_health = self.client.get("/health")
        self.assertEqual(r_health.status_code, 200)
        self.assertEqual(r_health.headers.get("X-Frame-Options"), "DENY")
        self.assertEqual(r_health.headers.get("X-Content-Type-Options"), "nosniff")
        self.assertIn("default-src 'self'", r_health.headers.get("Content-Security-Policy", ""))

        r_mf = self.client.get("/.well-known/locomo-service.json")
        self.assertEqual(r_mf.status_code, 200)
        self.assertEqual(r_mf.json()["service_kind"], "app_ui")

        r_ov = self.client.get("/api/gateway/overview")
        self.assertEqual(r_ov.status_code, 401)

    def test_setup_login_csrf_and_env_switch(self):
        st0 = self.client.get("/api/auth/status").json()
        self.assertFalse(st0["initialized"])
        self.assertFalse(st0["authenticated"])

        # Short passphrase rejected
        bad_setup = self.client.post("/api/auth/setup", json={"passphrase": "short"})
        self.assertEqual(bad_setup.status_code, 422)

        ok_setup = self.client.post("/api/auth/setup", json={"passphrase": "super-secret-passphrase"})
        self.assertEqual(ok_setup.status_code, 200)
        csrf = ok_setup.json()["csrf_token"]
        self.assertTrue(csrf)

        # POST without CSRF blocked with 403
        no_csrf = self.client.post("/api/env", json={"env": "dev"})
        self.assertEqual(no_csrf.status_code, 403)

        # POST with CSRF succeeds
        with_csrf = self.client.post("/api/env", json={"env": "dev"}, headers={"X-CSRF-Token": csrf})
        self.assertEqual(with_csrf.status_code, 200)
        self.assertEqual(with_csrf.json()["active_env"], "dev")

        # Path traversal query & segment blocked with 400
        bad_query = self.client.get("/api/gateway/memory/status?project_code=..%2Fetc")
        self.assertEqual(bad_query.status_code, 400)
        bad_seg = self.client.get("/api/gateway/projects/..etc/cortex")
        self.assertEqual(bad_seg.status_code, 400)

    def test_passphrase_rotation_and_proxy_payload_contracts(self):
        ok_setup = self.client.post("/api/auth/setup", json={"passphrase": "initial-passphrase-123"})
        self.assertEqual(ok_setup.status_code, 200)
        csrf = ok_setup.json()["csrf_token"]

        # Wrong current passphrase -> 401
        bad_rot = self.client.post(
            "/api/auth/rotate",
            json={"current_passphrase": "wrong-pass", "new_passphrase": "new-passphrase-456"},
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(bad_rot.status_code, 401)

        # Create a second independent session before rotation
        second_client = TestClient(app)
        s2_login = second_client.post("/api/auth/login", json={"passphrase": "initial-passphrase-123"})
        self.assertEqual(s2_login.status_code, 200)
        self.assertTrue(second_client.get("/api/auth/status").json()["authenticated"])

        # Valid rotation -> 200 and revokes second session
        ok_rot = self.client.post(
            "/api/auth/rotate",
            json={"current_passphrase": "initial-passphrase-123", "new_passphrase": "new-passphrase-456"},
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(ok_rot.status_code, 200)
        self.assertEqual(ok_rot.json()["revoked_other_sessions"], 1)
        self.assertFalse(second_client.get("/api/auth/status").json()["authenticated"])
        self.assertTrue(self.client.get("/api/auth/status").json()["authenticated"])

        # Verify contract payloads sent to upstream locomo.agent
        mock_proxy = AsyncMock(return_value={"status": "ok"})
        with patch("app.proxy._proxy_json", mock_proxy):
            r1 = self.client.put("/api/gateway/personas/antigravity", headers={"X-CSRF-Token": csrf})
            self.assertEqual(r1.status_code, 200)
            self.assertEqual(mock_proxy.call_args.kwargs["json_body"], {"is_active": True})

            r2 = self.client.put(
                "/api/gateway/configs/default_model",
                json={"config_value": "qwen2.5:1.5b"},
                headers={"X-CSRF-Token": csrf},
            )
            self.assertEqual(r2.status_code, 200)
            self.assertEqual(mock_proxy.call_args.kwargs["json_body"], {"config_value": "qwen2.5:1.5b"})

            r3 = self.client.post("/api/gateway/models/test", headers={"X-CSRF-Token": csrf})
            self.assertEqual(r3.status_code, 200)
            self.assertIsNone(mock_proxy.call_args.kwargs.get("json_body"))


if __name__ == "__main__":
    unittest.main()
