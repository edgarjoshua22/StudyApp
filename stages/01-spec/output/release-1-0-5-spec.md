# Release 1.0.5: guided lessons and first start

Agreed with the owner on 2026-12-28. Where an answer was "go with yours", the recommended answer is what stands here.

## Problem

- A lesson is one block of about 200 words, and its quiz asks things the lesson never taught.
- Topic quizzes and exams read only the first 12,000 characters of their material, so later pages are never tested.
- A new student lands in an empty app, and Kit's voice is a separate download that is easy to miss.

## Users

Students aged 13 and up, in high school or university, and people learning for themselves. Under 13 stays out of 1.0.5: children's accounts raise parental consent and privacy law questions that must be checked first.

## Must-haves

### Guided lessons
1. A lesson is a stored set of 3 to 10 short cards that together cover all of the lesson's material. The number follows the amount of material.
2. The lesson teaches before it asks. Each card goes: Kit explains, Kit shows an example, then the student tries one exercise with Kit's hint in view. After the cards, 3 to 5 exercises are done alone, with the hint only on request. No lesson opens with a question.
3. Exercise types: multiple choice, true or false, tap the missing word, match pairs, put in order.
4. A wrong answer is explained and comes back at the end. No hearts or lives.
5. Lessons from a handout use only facts from that handout. Kit may add examples, labelled "Kit's example".
6. Start lesson has a choice, remembered on the phone: Guided (default) or Transcript. Transcript shows the same cards as text with Kit's voice, then the same exercises for the same XP.
7. The exercises finish the lesson; there is no separate quiz after it. XP uses first tries only and is capped at 55, today's most for a lesson.
8. Topic quizzes, exams and the course quiz ask only what the cards taught, across all their lessons. Ones made earlier are remade when opened after more of their lessons have cards.
9. Lessons made before 1.0.5 are remade when next opened. Progress and XP stay. If remaking fails, the old text is still served.
10. App version 1.0.4 keeps working with the new server.

### First start
11. New accounts: consent, name and birthdate, use, school level (students only), then the loading page, then the first-subject guide.
12. The loading page is part of setup and is required on a phone that can run the voice. The download starts after consent, behind the setup questions, and its size is shown. While it runs, Kit shows what the app does.
13. Existing accounts on a phone without the voice see only the loading page.
14. A phone that cannot run the voice skips the page. If the download fails there is "Try again" and, only after a failure, a way into the app; the page returns at the next start.
15. The first-subject guide makes a real subject, from a handout or a typed topic. It can be skipped, and replayed from Settings.
16. School level (junior high, senior high, university) shapes how lessons are written.

### Kit's voice
17. English pronunciation is measured on about 5,000 common English words plus school terms, and the words found wrong are fixed. The remaining rate is reported. "Every English word" cannot be proven and is not promised.

## Out of scope

Accounts under 13, hearts or lives, spoken answers inside guided lessons, splitting `backend/main.py`, the Expo upgrade.

## Data

- Cards live in `lessons.content` (jsonb, exists already): `explanation`, `key_points` and `sources` stay for 1.0.4, `cards` and `practice` are new. No migration.
- A topic quiz or exam row keeps `{"taught": n}` in its own `content`: how many of its lessons had cards when its questions were made.
- `profiles.school_level` is a new column: `backend/sql/school_level.sql`. The app saves it apart from the rest of the setup, so a missing column cannot block a new account.
- Loading page: decided by the voice files on the phone, not by the account. The guide's "seen" mark and the lesson choice are kept on the phone.

## Security

| Item | Status |
|------|--------|
| 3 Authorization | No new routes. `/lesson-content` keeps its owner check; test as another user |
| 4 Input validated | The AI's cards are checked field by field; bad exercises are dropped, never repaired. Tests with malformed data |
| 5 Output encoded | React Native text only, no HTML |
| 7 Secrets | None added; `check-rules` |
| 9 Rate limits | `/lesson-content` gets a limit, because it now does more AI work |
| 11 Dependencies | None added; npm-audit and pip-audit |
| 12 Logs | No lesson text or names logged |
| 15 Errors | Lesson errors give a plain message, without the AI provider's text |
| 1, 2, 6, 8, 10, 13, 14 | Not touched: sign-in is Supabase's, no new SQL strings, pages, uploads or origins |

## Risks

- One lesson now asks more of the AI on a free plan. Only the next lesson is prepared ahead, and stored lessons are not made again.
- Quality of the cards depends on the AI. Checked by reading real output, not only by tests.
- Order of release: SQL, then server, then app. Each needs the owner's go-ahead.

## Success checks

1. `python -m pytest backend/tests`: malformed exercises dropped, old lessons remade, old text kept on failure, quizzes built from cards of every lesson, another user refused.
2. `npm test`: step order never starts with an exercise, misses come back once per miss, XP capped.
3. The guided lesson, transcript, loading page and guide shown in a browser build at phone width, then on a phone.
4. One real handout and one typed topic turned into lessons with the real AI, read by a person.
5. Pronunciation test result file with counts.
