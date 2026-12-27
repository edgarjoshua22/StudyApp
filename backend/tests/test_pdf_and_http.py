"""PDF reading and basic web behaviour, so a pypdf or FastAPI update that breaks them is caught."""

import os
import sys
import unittest
from types import SimpleNamespace
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
os.environ.update(
    SUPABASE_URL="http://localhost:1",
    SUPABASE_SERVICE_KEY="test",
    GEMINI_API_KEY="test",
    SENTRY_DSN="",
)
with mock.patch("supabase.create_client", return_value=mock.MagicMock()):
    import main
from fastapi.testclient import TestClient

LINE = "Photosynthesis turns light, water and carbon dioxide into sugar and oxygen."


def make_pdf(line):
    """A one-page PDF. An empty line gives a page with no text, like a scan."""
    text = f"BT /F1 12 Tf 40 700 Td ({line}) Tj ET".encode()
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R"
        b" /Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length %d >>\nstream\n%s\nendstream" % (len(text), text),
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    pdf, offsets = b"%PDF-1.4\n", []
    for number, body in enumerate(objects, 1):
        offsets.append(len(pdf))
        pdf += b"%d 0 obj\n%s\nendobj\n" % (number, body)
    start = len(pdf)
    pdf += b"xref\n0 6\n0000000000 65535 f \n" + b"".join(b"%010d 00000 n \n" % o for o in offsets)
    return pdf + b"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % start


class PdfText(unittest.TestCase):
    def test_a_pdf_with_text_is_read_without_the_ai(self):
        with mock.patch.object(main.llm, "generate") as ai:
            text, error = main.get_pdf_text(make_pdf(LINE))
        self.assertEqual(text.strip(), LINE)
        self.assertIsNone(error)
        ai.assert_not_called()

    def test_a_scan_goes_to_the_ai(self):
        answer = (SimpleNamespace(text="Text from the scan"), "model")
        with mock.patch.object(main.llm, "generate", return_value=answer):
            self.assertEqual(main.get_pdf_text(make_pdf("")), ("Text from the scan", None))

    def test_a_cut_off_pdf_gives_a_clear_message(self):
        with mock.patch.object(main.llm, "generate", side_effect=RuntimeError("no quota")):
            text, error = main.get_pdf_text(b"%PDF-1.4\n1 0 obj\n<< /Type")
        self.assertEqual(text, "")
        self.assertIn("arrived incomplete", error)


class Http(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(main.app)

    def test_replies_carry_a_request_id(self):
        reply = self.client.get("/")
        self.assertEqual(reply.status_code, 200)
        self.assertEqual(len(reply.headers["X-Request-ID"]), 8)

    def test_student_routes_need_a_sign_in(self):
        reply = self.client.post("/delete-account")
        self.assertIn(reply.status_code, (401, 422))

    def test_a_web_page_may_call_the_server(self):
        reply = self.client.options(
            "/ask",
            headers={
                "Origin": "https://example.com",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "authorization,content-type",
            },
        )
        self.assertEqual(reply.status_code, 200)
        self.assertEqual(reply.headers["access-control-allow-origin"], "*")
