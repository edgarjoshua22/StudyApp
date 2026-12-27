# Feature map

Every user-facing feature, how to reach it in the running app, and how to check it. Agents read this before verifying and update it when a feature is added, moved or removed.

| Feature | Where (URL, screen, command) | How to reach it (clicks or keys) | Selector or test id | How to check it works |
|---------|------------------------------|-----------------------------------|---------------------|-----------------------|
| Sign in | `Auth` | Open the app signed out | label "Continue with Google" | Lands on Home; the Google account picker shows |
| First-time setup | `Onboarding` | Sign in with a new account | text "Tell us about you" | After the last step, Home opens |
| Subjects | Home tab, `Classrooms` | Open the app | text "Hi, <name>" | The student's subjects are listed |
| Learn without handouts | Home tab | Tap "Learn a topic without handouts" | label "Learn a topic without handouts" | A learning path is made for the topic |
| Handouts | `ClassroomDetail`, Handouts section | Open a subject, tap + | text "Handouts" | The PDF is listed and finishes processing |
| Learning path | `LessonPath` | Open a subject, tap "Your learning path" | label "XP today" | Lessons are shown and open |
| Lesson with Kit's voice | `Lesson` | Open a lesson on the path | text "Listen to this lesson" | Text loads; sound plays |
| Quiz | `Quiz` | In a lesson, tap "Start quiz" | label "Read the question aloud" | Answers are marked; a result shows at the end |
| Practice quiz, flashcards, match-up | `Quiz`, `Flashcards`, `MatchGame` | Open a subject, Practice section | text "New practice quiz", "Flashcards", "Match-up" | Each opens with questions or cards from the subject |
| Notes from photos | `Notes` | Open a subject, tap "Notes from class" | label "Take a photo of your notes" | The text Kit read is shown |
| Concept map | `KnowledgeMap` | Open a subject, tap its concept map | text "Practice your gaps" | Concepts show as known, learning or gap |
| Ask Kit | Chat tab, `Chat` | Tap the Chat tab | label "Your question" | The answer uses the student's handouts |
| Streak | `Streak` | Tap the flame on Home | text "Streak goal" | Matches the number on Home |
| Quests | `Quests` | On the learning path, tap the star or the flag | text "Quests" | Progress matches the XP on the path |
| Progress | More tab, `Profile` | Tap More, "Your progress" | text "Your concept map" | Totals and the concept map load |
| Settings | More tab, `Settings` | Tap More, "Settings" | label "Log out" | Log out returns to the sign-in screen |

The app has no test ids. The labels and texts above come from the code; this map has not been walked through on a phone yet.
