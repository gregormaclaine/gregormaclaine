import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderCards } from '../src/cards.ts';
import type { Stats } from '../src/stats.ts';
import { assertWellFormed, textOf } from './svg.ts';

const stats = (over: Partial<Stats> = {}): Stats => ({
  name: 'Ada Lovelace',
  joinedYear: 2018,
  publicRepos: 31,
  hasWork: false,
  hasWorkLanguages: false,
  allTime: { total: 4586, work: 0 },
  lastYear: { total: 2352, work: 0 },
  weeks: [
    { start: '2026-08-30', total: 314, work: 0 },
    { start: '2026-09-06', total: 1673, work: 0 },
    { start: '2026-09-13', total: 0, work: 0 },
  ],
  years: [
    { year: 2025, total: 0, work: 0 },
    { year: 2026, total: 2352, work: 0 },
  ],
  languages: [
    { name: 'TypeScript', total: 72.6, work: 0 },
    { name: 'Rust', total: 27, work: 0 },
    { name: 'Go', total: 0.4, work: 0 },
  ],
  ...over,
});

const includesAll = (svg: string | undefined, expected: string[]) => {
  const text = textOf(svg!);
  for (const value of expected) assert.ok(text.includes(value), `${value} not in ${text}`);
};

test('renders exactly the six files the README uses, as well-formed SVG', () => {
  const cards = renderCards(stats());
  assert.deepEqual(Object.keys(cards).sort(), [
    'activity-dark.svg',
    'activity-light.svg',
    'languages-dark.svg',
    'languages-light.svg',
    'years-dark.svg',
    'years-light.svg',
  ]);
  for (const svg of Object.values(cards)) assertWellFormed(svg);
  assert.match(cards['activity-dark.svg']!, /#1e1e1e/);
  assert.match(cards['activity-light.svg']!, /#ffffff/);
});

test('shows the headline stats and labels the peak week', () => {
  includesAll(renderCards(stats())['activity-dark.svg'], [
    'Ada Lovelace', '4,586', '2,352', '31', '2018', '1,673',
  ]);
});

test('shows each language with its percentage', () => {
  includesAll(renderCards(stats())['languages-dark.svg'], [
    'TypeScript', '73%', 'Rust', '27%', 'Go', '&lt;1%',
  ]);
});

test('labels every year, including years with no contributions', () => {
  assert.deepEqual(textOf(renderCards(stats())['years-dark.svg']!), [
    'Contributions by year', '0', '2025', '2,352', '2026',
  ]);
});

test('shows only the latest ten years', () => {
  const years = Array.from({ length: 12 }, (_, i) => ({ year: 2018 + i, total: 5, work: 0 }));
  const text = textOf(renderCards(stats({ years }))['years-dark.svg']!);
  assert.ok(!text.includes('2019'));
  assert.ok(text.includes('2020') && text.includes('2029'));
});

test('escapes text from GitHub', () => {
  const cards = renderCards(stats({ name: 'A <b> & "C"' }));
  for (const svg of Object.values(cards)) assertWellFormed(svg);
  includesAll(cards['activity-dark.svg'], ['A &lt;b&gt; &amp; &quot;C&quot;']);
});

test('renders an account with no activity', () => {
  const cards = renderCards(
    stats({
      weeks: [{ start: '2026-01-04', total: 0, work: 0 }],
      years: [{ year: 2026, total: 0, work: 0 }],
      languages: [],
    }),
  );
  for (const svg of Object.values(cards)) {
    assertWellFormed(svg);
    assert.doesNotMatch(svg, /NaN|Infinity/);
  }
});

const PERSONAL = '#a06cb0';
const WORK = '#c9793a';

test('splits work from personal when there are work accounts', () => {
  const cards = renderCards(
    stats({
      hasWork: true,
      allTime: { total: 4586, work: 1200 },
      lastYear: { total: 2352, work: 900 },
      weeks: [
        { start: '2026-08-30', total: 10, work: 4 },
        { start: '2026-09-06', total: 5, work: 5 },
      ],
      years: [{ year: 2026, total: 2352, work: 900 }],
    }),
  );
  for (const svg of Object.values(cards)) assertWellFormed(svg);
  includesAll(cards['activity-dark.svg'], ['4,586', '1,200 at work', '2,352', '900 at work', 'Personal', 'Work']);
  includesAll(cards['years-dark.svg'], ['2,352', 'Personal', 'Work']);
  includesAll(cards['languages-dark.svg'], ['Personal languages by commits']);
  assert.match(cards['years-dark.svg']!, /aria-label="[^"]*2026: 2,352 \(900 at work\)"/);
});

test('splits languages when a work account shares them', () => {
  const languages = [
    { name: 'Go', total: 80, work: 20 },
    { name: 'Rust', total: 20, work: 20 },
  ];
  const svg = renderCards(stats({ hasWork: true, hasWorkLanguages: true, languages }))['languages-dark.svg']!;
  assertWellFormed(svg);
  assert.deepEqual(textOf(svg), ['Languages by commits', 'Personal', 'Work', 'Go', '80%', 'Rust', '20%']);
  // Go's bar is 200 wide: 150 personal, a 1.5 gap, then work. Rust is all work.
  assert.match(svg, new RegExp(`x="144" y="58" width="150" height="12" rx="3" fill="${PERSONAL}"`));
  assert.match(svg, new RegExp(`x="295.5" y="58" width="48.5" height="12" rx="3" fill="${WORK}"`));
  assert.match(svg, new RegExp(`x="144" y="82" width="50" height="12" rx="3" fill="${WORK}"`));
  assert.match(svg, /Go 80% \(20% at work\)/);
});

test('stacks work on personal to the same height as the total', () => {
  const years = [{ year: 2026, total: 100, work: 25 }];
  const svg = renderCards(stats({ hasWork: true, years }))['years-dark.svg']!;
  // The chart is 108 tall and stands on y=174, so 75% personal is 81 tall.
  assert.match(svg, new RegExp(`y="93" width="22" height="81" fill="${PERSONAL}"`));
  assert.match(svg, new RegExp(`<path d="[^"]*,66H[^"]*" fill="${WORK}"`));
});

test('shows no sign of work when there are no work accounts', () => {
  for (const svg of Object.values(renderCards(stats()))) {
    assert.doesNotMatch(svg, /work|personal/i);
    assert.ok(!svg.includes(WORK));
  }
});
