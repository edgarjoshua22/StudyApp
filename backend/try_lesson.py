"""Makes one guided lesson with the real AI and prints it, to be read by a person.
Nothing is saved, and the database is not used. From the backend folder:

  python try_lesson.py "The water cycle"
  python try_lesson.py "Barangays" handout.pdf
"""

import json
import os
import sys

import guided
import llm
from google import genai
from google.genai import types
from pypdf import PdfReader

title, *pdf = sys.argv[1:]
source = None
if pdf:
    pages = PdfReader(pdf[0]).pages
    source = "\n\n".join(p.extract_text() or "" for p in pages)[:4000]  # about one lesson
llm.init(genai.Client(api_key=os.environ["GEMINI_API_KEY"]))
response, model = llm.generate(
    "standard",
    contents=guided.lesson_prompt(title, source_text=source),
    config=types.GenerateContentConfig(response_mime_type="application/json"),
)
raw = json.loads(response.text)
lesson = guided.clean_lesson(raw, from_handout=bool(source))
print(json.dumps(lesson, indent=2, ensure_ascii=False))
asked = [c.get("exercise") for c in raw.get("cards", [])] + raw.get("practice", [])
kept = lesson and [c for c in lesson["cards"] if "exercise" in c] + lesson["practice"]
print(f"\nModel: {model}. Exercises kept: {len(kept or [])} of {len(asked)}.")
