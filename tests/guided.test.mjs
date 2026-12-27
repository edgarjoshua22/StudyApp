import assert from 'node:assert/strict';
import test from 'node:test';
import {
  answerText,
  isComplete,
  isRight,
  lessonSteps,
  lessonXp,
  nextQueue,
  prepare,
} from '../lib/guided.js';

const choice = { type: 'choice', question: 'q', choices: ['a', 'b', 'c', 'd'], correct_index: 1 };
const blank = { type: 'blank', question: 'x ____', choices: ['a', 'b', 'c'], correct_index: 2 };
const truth = { type: 'truefalse', question: 'q', answer: false };
const match = {
  type: 'match',
  question: 'q',
  pairs: [
    ['a', '1'],
    ['b', '2'],
    ['c', '3'],
  ],
};
const order = { type: 'order', question: 'q', items: ['one', 'two', 'three'] };
const content = {
  cards: [
    { title: 'A', teach: 'a', exercise: choice },
    { title: 'B', teach: 'b' },
    { title: 'C', teach: 'c', exercise: truth },
  ],
  practice: [match, order],
};

test('a guided lesson teaches before it asks, and helps before it lets go', () => {
  const steps = lessonSteps(content);
  assert.deepEqual(
    steps.map((s) => s.kind),
    ['teach', 'try', 'teach', 'teach', 'try', 'alone', 'alone'],
  );
});

test('after reading the transcript come the same exercises', () => {
  const all = lessonSteps(content).filter((s) => s.kind !== 'teach');
  assert.deepEqual(
    lessonSteps(content, 'transcript').map((s) => s.exercise),
    all.map((s) => s.exercise),
  );
});

test('shuffling never changes which answer is right', () => {
  for (let i = 0; i < 200; i++) {
    for (const ex of [choice, blank]) {
      const p = prepare(ex);
      assert.equal(p.choices[p.correct_index], ex.choices[ex.correct_index]);
    }
    const m = prepare(match);
    const pairing = m.left.map((l) => m.right.indexOf(match.pairs.find((p) => p[0] === l)[1]));
    assert.ok(isRight(m, pairing));
    assert.ok(!isRight(m, [pairing[1], pairing[0], pairing[2]]));
    const o = prepare(order);
    assert.notDeepEqual(o.shown, order.items); // never handed over already solved
    const picked = order.items.map((x) => o.shown.indexOf(x));
    assert.ok(isRight(o, picked));
    assert.ok(!isRight(o, [...picked].reverse()));
  }
});

test('"false" is an answer too', () => {
  const t = prepare(truth);
  assert.ok(!isComplete(t, null));
  assert.ok(isComplete(t, false));
  assert.ok(isRight(t, false));
  assert.ok(!isRight(t, true));
});

test('matching and ordering need every item before checking', () => {
  assert.ok(!isComplete(prepare(match), [0, null, 1]));
  assert.ok(isComplete(prepare(match), [0, 2, 1]));
  assert.ok(!isComplete(prepare(order), [0, 1]));
});

test('a miss comes back at the end, once per miss', () => {
  let queue = lessonSteps(content, 'transcript');
  const first = queue[0];
  queue = nextQueue(queue, false);
  assert.equal(queue.length, 4);
  assert.equal(queue[3].exercise, first.exercise);
  assert.ok(queue[3].again);
  queue = nextQueue(nextQueue(nextQueue(queue, true), true), true);
  assert.equal(queue.length, 1);
  assert.equal(nextQueue(queue, true).length, 0);
});

test('XP is never more than a lesson paid before', () => {
  assert.equal(lessonXp(0), 5);
  assert.equal(lessonXp(3), 35);
  assert.equal(lessonXp(14), 55);
});

test('the right answer can be said in words', () => {
  assert.equal(answerText(prepare(choice)), 'b');
  assert.equal(answerText(prepare(truth)), 'False');
  assert.equal(answerText(order), 'one, two, three');
  assert.match(answerText(match), /a: 1/);
});
