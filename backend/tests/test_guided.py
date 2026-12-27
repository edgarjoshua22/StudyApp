"""Guided lessons: only usable exercises get through, old lessons are remade in place, and
quizzes ask only about what the lessons taught."""

import copy
import json
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest import mock

import guided
from fastapi import HTTPException
from test_delete_classroom import main

CHOICE = {
    "type": "choice",
    "question": "Where is it made?",
    "choices": ["Leaf", "Root", "Stem", "Seed"],
    "correct_index": 2,
    "hint": "h",
    "explanation": "e",
    "concept": "leaf",
}
ORDER = {"type": "order", "question": "Order", "items": ["a", "b", "c"]}
MATCH = {"type": "match", "question": "Match", "pairs": [["a", "1"], ["b", "2"], ["c", "3"]]}
TRUE = {"type": "truefalse", "question": "Plants eat light.", "answer": False}
BLANK = {
    "type": "blank",
    "question": "Plants need __ .",
    "choices": ["light", "salt", "wax"],
    "correct_index": 0,
}


def card(n, **more):
    return {"title": f"Idea {n}", "teach": f"Teaching {n}.", "exercise": CHOICE, **more}


def lesson_json(**more):
    return {
        "cards": [card(1), card(2), card(3)],
        "practice": [ORDER, MATCH, TRUE, BLANK],
        "key_points": ["One", "Two"],
        **more,
    }


class Shape(unittest.TestCase):
    def test_all_five_types_get_through(self):
        for raw in (CHOICE, ORDER, MATCH, TRUE, BLANK):
            self.assertEqual(guided.clean_exercise(raw)["type"], raw["type"])
        tagged = guided.clean_exercise({**CHOICE, "concept": "The Leaf"})
        self.assertEqual((tagged["concept"], tagged["concept_key"]), ("The Leaf", "leaf"))
        self.assertIn(guided.BLANK, guided.clean_exercise(BLANK)["question"])

    def test_answers_may_differ_by_capitals_only(self):
        genes = {**CHOICE, "choices": ["AA", "Aa", "aa", "aA"]}
        self.assertEqual(guided.clean_exercise(genes)["choices"], genes["choices"])

    def test_broken_exercises_are_dropped_not_repaired(self):
        broken = [
            None,
            "text",
            {**CHOICE, "question": " "},
            {**CHOICE, "type": "essay"},
            {**CHOICE, "correct_index": 4},
            {**CHOICE, "correct_index": -1},
            {**CHOICE, "correct_index": "2"},
            {**CHOICE, "correct_index": True},
            {**CHOICE, "choices": ["Leaf", "Leaf ", "Stem", "Seed"]},
            {**CHOICE, "choices": ["Leaf", "Root"]},
            {**CHOICE, "choices": "Leaf"},
            {**TRUE, "answer": "false"},
            {**BLANK, "question": "No gap here"},
            {**BLANK, "question": "__ and __"},
            {**MATCH, "pairs": [["a", "1"], ["b", "1"], ["c", "3"]]},
            {**MATCH, "pairs": [["a"], ["b", "2"], ["c", "3"]]},
            {**MATCH, "pairs": {"a": "1"}},
            {**ORDER, "items": ["a", "a", "b"]},
            {**ORDER, "items": [{"x": 1}, "a", "b"]},
        ]
        for raw in broken:
            self.assertIsNone(guided.clean_exercise(raw), raw)

    def test_old_app_and_voice_get_the_whole_lesson_as_text(self):
        raw = lesson_json(cards=[card(1, example={"text": "A tree."}), card(2), card(3)])
        out = guided.clean_lesson(raw, from_handout=True, sources=[{"url": "u"}])
        for part in ("Idea 1.", "Teaching 3.", "Kit's example: A tree."):
            self.assertIn(part, out["explanation"])
        self.assertEqual((out["key_points"], out["sources"]), (["One", "Two"], [{"url": "u"}]))

    def test_an_example_from_the_handout_is_not_called_kits(self):
        example = {"text": "A tree.", "by_kit": False}
        out = guided.clean_lesson(
            lesson_json(cards=[card(i, example=example) for i in range(3)]), from_handout=True
        )
        self.assertNotIn("Kit's", out["explanation"])

    def test_too_little_is_no_lesson(self):
        for raw in (
            None,
            [],
            {},
            {"cards": "x"},
            lesson_json(cards=[card(1)]),
            lesson_json(cards=[{"teach": "t"}] * 3, practice=[None, 3]),
        ):
            self.assertIsNone(guided.clean_lesson(raw, from_handout=True))

    def test_more_material_gets_more_cards(self):
        self.assertEqual([guided.card_count("x" * n) for n in (0, 2000, 99999)], [3, 5, 10])


class Db:
    """Enough of the Supabase client for these tests."""

    def __init__(self, **tables):
        self.t = {
            "topics": [],
            "profiles": [],
            "lesson_progress": [],
            "quizzes": [],
            "quiz_questions": [],
            "classrooms": [{"id": "c1", "user_id": "me", "name": "Biology"}],
            **copy.deepcopy(tables),
        }

    def table(self, name):
        return Query(self.t.setdefault(name, []))


class Query:
    def __init__(self, rows):
        self.rows, self.tests, self.change, self.new, self.one = rows, [], None, None, False

    def select(self, *_a, **_k):
        return self

    order = limit = select

    def maybe_single(self):
        self.one = True
        return self

    def eq(self, k, v):
        self.tests.append(lambda r: r.get(k) == v)
        return self

    def in_(self, k, vs):
        self.tests.append(lambda r: r.get(k) in vs)
        return self

    def update(self, change):
        self.change = change
        return self

    def insert(self, new):
        self.new = new if isinstance(new, list) else [new]
        return self

    def execute(self):
        if self.new is not None:
            for r in self.new:
                r.setdefault("id", f"new{len(self.rows)}")
            self.rows.extend(self.new)
            return mock.Mock(data=self.new)
        hit = [r for r in self.rows if all(t(r) for t in self.tests)]
        if self.change:
            for r in hit:
                r.update(self.change)
        hit = copy.deepcopy(hit)
        return mock.Mock(data=(hit[0] if hit else None) if self.one else hit)


def node(id_, unit=0, kind="lesson", **more):
    return {
        "id": id_,
        "classroom_id": "c1",
        "document_id": "d1",
        "topic_id": f"t{unit}",
        "unit_order": unit,
        "kind": kind,
        "title": id_,
        "chunk_ids": [f"chunk-{id_}"],
        "is_bridge": False,
        **more,
    }


def chunk(id_, topic, text):
    return {"id": id_, "topic_id": topic, "content": text, "chunk_index": 0}


def taught(text):
    raw = lesson_json(cards=[{**card(1), "teach": text}, card(2), card(3)])
    return guided.clean_lesson(raw, from_handout=True)


OLD = {"explanation": "Old text.", "key_points": ["Old point"]}


class Lessons(unittest.TestCase):
    def run_with(self, db, fn, *args, answer=None, **kwargs):
        """Runs fn with a fake database and AI. self.asked holds the requests to the AI."""
        self.asked = []

        def generate(_tier, contents, **_k):
            self.asked.append(contents)
            if answer is None:
                raise RuntimeError("secret provider detail")
            return mock.Mock(text=json.dumps(answer)), "model"

        with (
            mock.patch.object(main, "supabase", db),
            mock.patch.object(main.llm, "generate", generate),
            mock.patch.object(main, "_answer_with_web", return_value=None),
        ):
            return fn(*args, **kwargs)

    def test_old_lesson_is_remade_in_place_from_the_whole_handout_part(self):
        text = "x" * 13000 + " LAST PART"
        db = Db(lessons=[node("l1", content=OLD)], document_chunks=[chunk("chunk-l1", "t0", text)])
        out = self.run_with(db, main._ensure_lesson_content, "l1", answer=lesson_json())
        self.assertEqual(len(out["content"]["cards"]), 3)
        self.assertEqual([r["id"] for r in db.t["lessons"]], ["l1"])
        self.assertIn("LAST PART", self.asked[0])
        self.run_with(db, main._ensure_lesson_content, "l1", answer=lesson_json())
        self.assertEqual(self.asked, [])  # stored, so not made twice

    def test_opening_a_lesson_while_it_is_prepared_makes_it_once(self):
        db = Db(lessons=[node("l1")], document_chunks=[chunk("chunk-l1", "t0", "Text")])
        asked = []

        def slow(_tier, contents, **_k):
            asked.append(contents)
            time.sleep(0.1)
            return mock.Mock(text=json.dumps(lesson_json())), "model"

        with mock.patch.object(main, "supabase", db), mock.patch.object(main.llm, "generate", slow):
            with ThreadPoolExecutor() as pool:
                a, b = pool.map(main._ensure_lesson_content, ["l1", "l1"])
        self.assertEqual((len(asked), a), (1, b))

    def test_cards_saved_by_another_server_meanwhile_are_kept(self):
        db = Db(lessons=[node("l1")], document_chunks=[chunk("chunk-l1", "t0", "Text")])
        theirs = taught("THEIRS")

        def other_first(_tier, contents, **_k):
            db.t["lessons"][0]["content"] = theirs
            return mock.Mock(text=json.dumps(lesson_json())), "model"

        with (
            mock.patch.object(main, "supabase", db),
            mock.patch.object(main.llm, "generate", other_first),
        ):
            out = main._ensure_lesson_content("l1")
        self.assertEqual((out["content"], db.t["lessons"][0]["content"]), (theirs, theirs))

    def test_old_text_is_served_when_remaking_fails_or_to_the_old_app(self):
        chunks = [chunk("chunk-l1", "t0", "Text")]
        db = Db(lessons=[node("l1", content=OLD)], document_chunks=chunks)
        for answer, remake in ((None, True), ({"cards": []}, True), (lesson_json(), False)):
            out = self.run_with(db, main._ensure_lesson_content, "l1", remake=remake, answer=answer)
            self.assertEqual(out, {"content": OLD})

    def test_a_failed_new_lesson_does_not_leak_the_providers_error(self):
        db = Db(lessons=[node("l1")], document_chunks=[chunk("chunk-l1", "t0", "Text")])
        out = self.run_with(db, main._ensure_lesson_content, "l1")
        self.assertNotIn("secret", out["error"])

    def test_someone_elses_lesson_is_refused(self):
        db = Db(lessons=[node("l1", content=OLD, user_id="me")])
        with self.assertRaises(HTTPException) as e:
            self.run_with(db, main.lesson_content, "l1", mock.Mock(), user_id="stranger")
        self.assertIn(e.exception.status_code, (403, 404))

    def test_school_level_beats_age_and_may_be_missing(self):
        def level(**profile):
            db = Db(profiles=[{"id": "me", "user_type": "student", **profile}])
            return self.run_with(db, main._learner_level, "me")

        teen = "2010-01-01"
        self.assertIn("junior high", level(school_level="junior_high", birthdate="2000-01-01"))
        self.assertIn("university", level(school_level="university", birthdate=teen))
        self.assertIn("teenager", level(birthdate=teen))  # accounts from before the question
        self.assertIn("university", level(birthdate="2000-01-01"))

    QUIZ = {"questions": [{**CHOICE}, {**CHOICE, "correct_index": 9}]}

    def path(self, *contents):
        ids = [f"l{i}" for i in range(len(contents))]
        return Db(
            lessons=[node(i, content=c) for i, c in zip(ids, contents, strict=True)]
            + [
                node("other", unit=1, content=taught("FROM ANOTHER TOPIC")),
                node("quiz", kind="review", chunk_ids=[f"chunk-{i}" for i in ids]),
                node(
                    "exam",
                    unit=2,
                    kind="exam",
                    topic_id=None,
                    chunk_ids=["chunk-l0", "chunk-other"],
                ),
            ],
            document_chunks=[chunk(f"chunk-{i}", "t0", f"RAW {i}") for i in ids]
            + [chunk("chunk-other", "t1", "RAW other")],
        )

    def test_topic_quiz_asks_about_the_cards_of_all_its_lessons(self):
        db = self.path(taught("FIRST CARD"), taught("SECOND CARD"))
        out = self.run_with(db, main._ensure_lesson_quiz, "quiz", answer=self.QUIZ)
        self.assertIn("FIRST CARD", self.asked[0])
        self.assertIn("SECOND CARD", self.asked[0])
        for wrong in ("RAW", "FROM ANOTHER TOPIC"):
            self.assertNotIn(wrong, self.asked[0])
        # The question with an impossible answer number is dropped, not marked as answer 1.
        self.assertEqual([q["correct_index"] for q in out["questions"]], [2])

    def test_exam_covers_every_topic(self):
        db = self.path(taught("FIRST CARD"))
        self.run_with(db, main._ensure_lesson_quiz, "exam", answer=self.QUIZ)
        self.assertIn("FIRST CARD", self.asked[0])
        self.assertIn("FROM ANOTHER TOPIC", self.asked[0])

    def test_topic_quiz_is_remade_once_more_lessons_have_cards(self):
        db = self.path(taught("FIRST CARD"), None)
        first = self.run_with(db, main._ensure_lesson_quiz, "quiz", answer=self.QUIZ)
        self.assertIn("RAW l1", self.asked[0])  # not opened yet: its handout stands in
        again = self.run_with(db, main._ensure_lesson_quiz, "quiz", answer=self.QUIZ)
        self.assertEqual((self.asked, again["quiz_id"]), ([], first["quiz_id"]))
        db.t["lessons"][1]["content"] = taught("SECOND CARD")
        kept = self.run_with(db, main._ensure_lesson_quiz, "quiz")  # the AI is down
        self.assertEqual(kept["quiz_id"], first["quiz_id"])
        new = self.run_with(db, main._ensure_lesson_quiz, "quiz", answer=self.QUIZ)
        self.assertNotEqual(new["quiz_id"], first["quiz_id"])
        self.assertEqual(len(db.t["quizzes"]), 2)  # the old one stays for past attempts

    def test_course_quiz_covers_the_whole_ai_course(self):
        bridge = {"is_bridge": True, "document_id": None, "chunk_ids": []}
        db = Db(
            lessons=[
                node("l0", content=taught("FIRST CARD"), **bridge),
                node("l1", unit=1, content=taught("SECOND CARD"), **bridge),
                node("end", unit=2, kind="review", **{**bridge, "topic_id": None}),
            ]
        )
        self.run_with(db, main._ensure_lesson_quiz, "end", answer=self.QUIZ)
        self.assertIn("FIRST CARD", self.asked[0])
        self.assertIn("SECOND CARD", self.asked[0])

    def test_preparing_ahead_skips_done_lessons_and_unready_quizzes(self):
        db = self.path(OLD, None)
        db.t["lesson_progress"] = [{"user_id": "me", "lesson_id": "l0"}]
        self.run_with(db, main._prewarm_lessons, "c1", None, 3, answer=lesson_json())
        have = {r["id"]: guided.has_cards(r.get("content")) for r in db.t["lessons"]}
        self.assertEqual((have["l0"], have["l1"]), (False, True))
        self.assertEqual(db.t["quizzes"], [])


if __name__ == "__main__":
    unittest.main()
