"""guided.py: the shape of a guided lesson. No database and no AI calls in here.

A lesson teaches before it asks: every card explains, shows an example and lets the
student try with a hint; the `practice` exercises at the end are done alone.
Stored in lessons.content as:
  { explanation, key_points, sources?,          <- also read by app 1.0.4 and by Kit's voice
    cards: [{ title, teach, example?: {text, by_kit}, exercise? }],
    practice: [exercise] }
"""

import math
import re

MIN_CARDS, MAX_CARDS = 3, 10
MIN_EXERCISES = 4
BLANK = "____"
_BLANK_RE = re.compile(r"_{2,}")

_SHAPE = """{
  "cards": [
    {
      "title": "2-6 words",
      "teach": "40-80 words that explain ONE idea",
      "example": { "text": "one short worked example", "by_kit": true },
      "exercise": { ...one exercise... }
    }
  ],
  "practice": [ ...3 to 5 exercises... ],
  "key_points": ["string", "string", "string"]
}

An exercise is one of these five:
{ "type": "choice", "question": "string", "choices": ["four", "different", "short", "options"], "correct_index": 0 }
{ "type": "truefalse", "question": "a statement", "answer": true }
{ "type": "blank", "question": "a sentence with ____ where one word or short phrase is missing", "choices": ["three", "or", "four"], "correct_index": 0 }
{ "type": "match", "question": "what to match", "pairs": [["term", "its meaning"], ["term", "its meaning"], ["term", "its meaning"]] }
{ "type": "order", "question": "what to put in order", "items": ["first", "second", "third"] }
Every exercise also has:
  "hint": "a nudge that helps without giving the answer away",
  "explanation": "one sentence saying why the answer is right",
  "concept": "the 1-4 word idea it tests, worded the same way each time" """


def card_count(source_text: str) -> int:
    """How many cards the material needs: about one per 450 letters."""
    return max(MIN_CARDS, min(MAX_CARDS, math.ceil(len(source_text or "") / 450)))


def lesson_prompt(title: str, *, source_text=None, course=None, level="", research=False) -> str:
    """The request for one guided lesson, from a handout's text or from a topic alone."""
    if source_text:
        about = f'Teach the lesson "{title}" using ONLY the course material at the end.'
        count = f"Write about {card_count(source_text)} cards. Together they must cover EVERYTHING the material teaches, in its order."
        facts = (
            "Every fact must come from the material. Your own examples are allowed when they help; "
            'set "by_kit" to true for those, and to false when the example is in the material. '
            "Skip page headers, names and schedules that teach nothing."
        )
    else:
        about = f'Teach "{title}"' + (
            f' as part of a short course on "{course}".' if course else "."
        )
        count = "Write 5 to 7 cards that cover the topic well, simplest idea first."
        facts = "Use standard, widely accepted knowledge and keep it accurate."
        if research:
            facts = (
                "Research this from REPUTABLE educational sources: universities and their open courseware, "
                "Khan Academy, OpenStax, Britannica, government and scientific bodies. Avoid forums, blogs "
                "and low-quality sites. Teach what those sources say, and keep it accurate."
            )
    prompt = f"""You are Kit, a warm and encouraging tutor. {about}
{level}
This is GUIDED learning: explain first, then show, then let the student try.
- {count}
- Each card teaches one idea in plain language, building on the cards before it.
- Each card's exercise checks only that card. "practice" mixes ideas from different cards.
- Ask ONLY what the cards teach, in words the student has already seen. Never ask about something the cards do not say.
- Use at least three different exercise types over the lesson, and vary which option is correct.
- Give "key_points" 3 or 4 items worth remembering.
- {facts}

Return ONLY valid JSON in this shape, nothing else:
{_SHAPE}"""
    if source_text:
        prompt += f"\n\nCourse material:\n{source_text}"
    return prompt


_ARTICLE_RE = re.compile(r"^(the|a|an)\s+", re.IGNORECASE)


def concept_key(label: str) -> str:
    """Canonical identity for a concept label, so the same concept from separate
    generation calls merges into ONE mastery row. Handles the drift the LLM
    actually produces across calls: casing, a leading article ("The Calvin cycle"
    vs "Calvin cycle"), surrounding punctuation, and repeated whitespace.
    Returns "" for empty/blank labels (caller stores NULL → doesn't contribute).
    """
    k = (label or "").strip().lower()
    k = _ARTICLE_RE.sub("", k)
    k = re.sub(r"\s+", " ", k).strip(" .,:;!?\"'()[]")
    return k


def _text(value) -> str:
    return value.strip() if isinstance(value, str) else ""


def _different(values, low, high):
    """The list as clean text, or None unless it holds low..high items that all differ."""
    if not isinstance(values, list) or not low <= len(values) <= high:
        return None
    out = [str(v).strip() if isinstance(v, (str, int, float)) else "" for v in values]
    # Capitals count: AA, Aa and aa are three different answers in biology.
    return out if all(out) and len(set(out)) == len(out) else None


def clean_choice(q, low=4, high=4):
    """(choices, correct_index), or None. A bad index is never guessed: that would mark a wrong answer right."""
    choices, idx = _different(q.get("choices"), low, high), q.get("correct_index")
    if not choices or type(idx) is not int or not 0 <= idx < len(choices):
        return None
    return choices, idx


def clean_exercise(raw):
    """One usable exercise, or None. Broken ones are dropped, never repaired."""
    if not isinstance(raw, dict) or not _text(raw.get("question")):
        return None
    kind, question = raw.get("type"), _text(raw["question"])
    if kind in ("choice", "blank"):
        picked = clean_choice(raw, 4 if kind == "choice" else 3, 4)
        if not picked:
            return None
        answer = {"choices": picked[0], "correct_index": picked[1]}
        if kind == "blank":
            question = _BLANK_RE.sub(BLANK, question)
            if question.count(BLANK) != 1:
                return None
    elif kind == "truefalse":
        if not isinstance(raw.get("answer"), bool):
            return None
        answer = {"answer": raw["answer"]}
    elif kind == "match":
        pairs = raw.get("pairs")
        if not isinstance(pairs, list) or not all(
            isinstance(p, list) and len(p) == 2 for p in pairs
        ):
            return None
        left, right = (_different([p[i] for p in pairs], 3, 5) for i in (0, 1))
        if not left or not right:
            return None
        answer = {"pairs": [list(p) for p in zip(left, right, strict=True)]}
    elif kind == "order":
        items = _different(raw.get("items"), 3, 5)
        if not items:
            return None
        answer = {"items": items}
    else:
        return None
    return {
        "type": kind,
        "question": question,
        **answer,
        **{k: _text(raw.get(k)) for k in ("hint", "explanation", "concept")},
        "concept_key": concept_key(_text(raw.get("concept"))),
    }


def _example(raw, from_handout):
    text = _text(raw.get("text")) if isinstance(raw, dict) else ""
    if not text:
        return None
    # Unmarked examples count as Kit's own, so nothing is passed off as the handout's.
    return {"text": text, "by_kit": from_handout and raw.get("by_kit") is not False}


def clean_lesson(raw, *, from_handout, sources=None):
    """The AI's answer as lessons.content, or None when too little of it is usable."""
    if not isinstance(raw, dict) or not isinstance(raw.get("cards"), list):
        return None
    cards = []
    for c in raw["cards"][:MAX_CARDS]:
        if not isinstance(c, dict) or not _text(c.get("teach")):
            continue
        card = {"title": _text(c.get("title")), "teach": _text(c["teach"])}
        for key, value in (
            ("example", _example(c.get("example"), from_handout)),
            ("exercise", clean_exercise(c.get("exercise"))),
        ):
            if value:
                card[key] = value
        cards.append(card)
    alone = raw.get("practice") if isinstance(raw.get("practice"), list) else []
    practice = [e for e in map(clean_exercise, alone) if e][:5]
    if (
        len(cards) < MIN_CARDS
        or len(practice) + sum("exercise" in c for c in cards) < MIN_EXERCISES
    ):
        return None
    points = raw.get("key_points") if isinstance(raw.get("key_points"), list) else []
    out = {
        "explanation": "\n\n".join(map(_card_text, cards)),
        "key_points": [p for p in map(_text, points) if p][:4],
        "cards": cards,
        "practice": practice,
    }
    if sources:
        out["sources"] = sources
    return out


def _card_text(card) -> str:
    parts = [f"{card['title'].rstrip('.')}." if card["title"] else "", card["teach"]]
    example = card.get("example")
    if example:
        label = "Kit's example" if example["by_kit"] else "For example"
        parts.append(f"{label}: {example['text']}")
    return "\n".join(p for p in parts if p)


def has_cards(content) -> bool:
    return isinstance(content, dict) and bool(content.get("cards"))


def taught_text(content) -> str:
    """Everything a stored lesson told the student: the only thing its quizzes may ask about."""
    if not isinstance(content, dict):
        return ""
    points = "\n".join(f"- {k}" for k in content.get("key_points") or [])
    return "\n".join(t for t in (content.get("explanation") or "", points) if t)
