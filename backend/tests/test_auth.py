"""Run: python -m unittest discover -s backend/tests"""

import io
import json
import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
os.environ.setdefault("SUPABASE_URL", "http://localhost:1")
os.environ.setdefault("SUPABASE_SERVICE_KEY", "test")
import auth
from fastapi import HTTPException


def answer(user):
    return mock.patch("urllib.request.urlopen", return_value=io.BytesIO(json.dumps(user).encode()))


class VerifyUser(unittest.TestCase):
    def test_guest_accounts_are_refused(self):
        with answer({"id": "u1", "is_anonymous": True}), self.assertRaises(HTTPException) as e:
            auth.verify_user("Bearer t")
        self.assertEqual(e.exception.status_code, 403)

    def test_real_accounts_pass(self):
        with answer({"id": "u1", "is_anonymous": False}):
            self.assertEqual(auth.verify_user("Bearer t"), "u1")
