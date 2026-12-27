# Tickets for 1.0.5

Spec: `stages/01-spec/output/release-1-0-5-spec.md`. AFK: an agent can finish it alone. HITL: needs the owner.

- [x] **T1 Lesson cards on the server** (feature, AFK). `backend/guided.py`, `backend/main.py`. Proof: `backend/tests/test_guided.py`.
- [ ] **T2 Guided lesson screen** with all five exercises, XP and mastery (ui, AFK, after T1). `lib/guided.js`, `components/GuidedLesson.js`, `components/Exercise.js`, `components/LessonScreen.js`. Proof: `tests/guided.test.mjs`, browser run at phone width.
- [ ] **T3 Guided or transcript choice** (ui, AFK, after T2). `components/LessonScreen.js`. Proof: browser run, both ways end with the same exercises.
- [x] **T4 Topic quizzes and exams from taught cards** (feature, AFK, after T1). `backend/main.py`. Proof: `backend/tests/test_guided.py`.
- [ ] **T5 School level** (feature, AFK; the SQL is HITL). `backend/sql/school_level.sql`, `components/Onboarding.js`, `backend/main.py`. Proof: server test, setup still ends when the column is missing.
- [ ] **T6 Loading page with the voice download** (ui, AFK). `App.js`, `components/VoiceSetup.js`. Proof: browser run of downloading, failed, ready and unsupported.
- [ ] **T7 First-subject guide** (ui, AFK, after T6). `components/FirstSubject.js`, `components/SettingsScreen.js`. Proof: browser run, skip and replay.
- [ ] **T8 Pronunciation** (bugfix, AFK). `lib/speechText.js`. Proof: before and after counts from the word test.
- [ ] **T9 Real AI check** (test, HITL: uses the owner's Gemini key). One handout and one topic, read by a person.
- [x] **T10 Release** (HITL): run the SQL, merge, deploy the server, build the APK, test on a phone.

Order: T1, T2, T3, T4, T5, T6, T7. T8 runs beside them.
