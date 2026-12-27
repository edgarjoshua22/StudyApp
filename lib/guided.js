// How a guided lesson runs: its steps, its exercises and its XP. No phone code
// here, so it can be tested with plain Node: npm test.
// The lesson itself is made by backend/guided.py.

export const hasCards = (content) => !!content?.cards?.length;

// Kit explains, the student tries with a hint in view, and only then works alone.
// After the transcript the teaching steps are left out: it was all read already.
export function lessonSteps(content, way = 'guided') {
  const steps = content.cards.flatMap((card) => [
    { kind: 'teach', card },
    ...(card.exercise ? [{ kind: 'try', exercise: card.exercise }] : []),
  ]);
  const alone = content.practice.map((exercise) => ({ kind: 'alone', exercise }));
  return [...steps, ...alone].filter((s) => way !== 'transcript' || s.exercise);
}

// What is left after this step. A miss goes to the end, to be tried again.
export function nextQueue([step, ...rest], right = true) {
  return right ? rest : [...rest, { ...step, again: true }];
}

export function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// The exercise as it is shown this time, in a fresh order.
export function prepare(ex) {
  if (ex.type === 'choice' || ex.type === 'blank') {
    const order = shuffle(ex.choices.map((_, i) => i));
    return {
      ...ex,
      choices: order.map((i) => ex.choices[i]),
      correct_index: order.indexOf(ex.correct_index),
    };
  }
  if (ex.type === 'match') {
    return { ...ex, left: ex.pairs.map((p) => p[0]), right: shuffle(ex.pairs.map((p) => p[1])) };
  }
  if (ex.type === 'order') {
    let shown = shuffle(ex.items);
    if (shown.every((x, i) => x === ex.items[i])) shown = [...shown.slice(1), shown[0]];
    return { ...ex, shown };
  }
  return ex;
}

// Answers: a choice's number, true or false, the right-hand number for each
// left-hand item, or the shown numbers in the order they were tapped.
export function isComplete(ex, answer) {
  if (ex.type === 'match')
    return answer?.length === ex.pairs.length && answer.every((x) => x != null);
  if (ex.type === 'order') return answer?.length === ex.items.length;
  return answer != null;
}

export function isRight(ex, answer) {
  if (ex.type === 'truefalse') return answer === ex.answer;
  if (ex.type === 'match') return ex.pairs.every((p, i) => ex.right[answer[i]] === p[1]);
  if (ex.type === 'order') return ex.items.every((x, i) => ex.shown[answer[i]] === x);
  return answer === ex.correct_index;
}

export function answerText(ex) {
  if (ex.type === 'truefalse') return ex.answer ? 'True' : 'False';
  if (ex.type === 'match') return ex.pairs.map((p) => p.join(': ')).join('\n');
  if (ex.type === 'order') return ex.items.join(', ');
  return ex.choices[ex.correct_index];
}

// 10 for each exercise right on the first try and 5 for finishing, up to what
// the old five-question lesson could pay.
export const lessonXp = (firstTries) => Math.min(55, firstTries * 10 + 5);
