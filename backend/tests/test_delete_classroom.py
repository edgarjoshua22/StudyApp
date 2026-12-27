"""Run: python -m unittest discover -s backend/tests"""

import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
os.environ.update(
    SUPABASE_URL="http://localhost:1",
    SUPABASE_KEY="test",
    SUPABASE_SERVICE_KEY="test",
    SUPABASE_SERVICE_ROLE_KEY="test",
    GEMINI_API_KEY="test",
    SENTRY_DSN="",
)
with mock.patch("supabase.create_client", return_value=mock.MagicMock()):
    import main
from fastapi import HTTPException

ROWS = {
    "classrooms": [{"id": "c1", "user_id": "me"}, {"id": "c2", "user_id": "me"}],
    "documents": [{"classroom_id": "c1", "storage_path": f"me/{i}.pdf"} for i in range(130)]
    + [{"classroom_id": "c2", "storage_path": "me/keep.pdf"}],
    "lesson_plans": [
        {"classroom_id": "c1", "storage_path": "me/plan.pdf"},
        {"classroom_id": "c1", "storage_path": None},
    ],
}


class FakeDb:
    def __init__(self, storage_fails=False):
        self.log, self.storage, self.fails = [], self, storage_fails

    def from_(self, bucket):
        return self

    def remove(self, paths):
        if self.fails:
            raise RuntimeError("storage down")
        self.log.append(("files", list(paths)))

    def table(self, name):
        return Query(self, name)


class Query:
    def __init__(self, db, name):
        self.db, self.name, self.where, self.one, self.deleting = db, name, {}, False, False

    def select(self, *_):
        return self

    def delete(self):
        self.deleting = True
        return self

    def eq(self, k, v):
        self.where[k] = v
        return self

    def maybe_single(self):
        self.one = True
        return self

    def execute(self):
        if self.deleting:
            self.db.log.append(("row", self.name, self.where))
        rows = [r for r in ROWS[self.name] if all(r.get(k) == v for k, v in self.where.items())]
        return mock.Mock(data=(rows[0] if rows else None) if self.one else rows)


class DeleteClassroom(unittest.TestCase):
    def run_it(self, db, user="me"):
        with (
            mock.patch.object(main, "supabase", db),
            mock.patch.object(main, "recompute_connections"),
        ):
            return main.delete_classroom("c1", user)

    def test_removes_every_file_of_that_subject_then_the_row(self):
        db = FakeDb()
        self.assertEqual(self.run_it(db), {"deleted": True})
        files = [p for e in db.log if e[0] == "files" for p in e[1]]
        self.assertEqual(len(files), 131)
        self.assertNotIn("me/keep.pdf", files)
        self.assertEqual(db.log[-1], ("row", "classrooms", {"id": "c1"}))

    def test_other_peoples_subject_is_refused(self):
        db = FakeDb()
        with self.assertRaises(HTTPException) as e:
            self.run_it(db, "stranger")
        self.assertEqual((e.exception.status_code, db.log), (403, []))

    def test_keeps_the_subject_when_files_cannot_be_removed(self):
        db = FakeDb(storage_fails=True)
        with self.assertRaises(HTTPException):
            self.run_it(db)
        self.assertEqual(db.log, [])


if __name__ == "__main__":
    unittest.main()
