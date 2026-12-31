import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderCards } from '../src/cards.ts';
import type { Stats } from '../src/stats.ts';
import { assertWellFormed, textOf } from './svg.ts';

const stats = (over: Partial<Stats> = {}): Stats => ({
  name: 'Ada Lovelace',
  joinedYear: 2018,
  publicRepos: 31,
  allTime: 4586,
  lastYear: 2352,
  weeks: [
    { start: '2026-08-30', total: 314 },
    { start: '2026-09-06', total: 1673 },
    { start: '2026-09-13', total: 0 },
  ],
  years: [
    { year: 2025, total: 0 },
    { year: 2026, total: 2352 },
  ],
  languages: [
    { name: 'TypeScript', percent: 72.6 },
    { name: 'Rust', percent: 27 },
    { name: 'Go', percent: 0.4 },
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
  assert.match(cards['activity-dark.svg']!, /#272822/);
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
  const years = Array.from({ length: 12 }, (_, i) => ({ year: 2018 + i, total: 5 }));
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
      weeks: [{ start: '2026-01-04', total: 0 }],
      years: [{ year: 2026, total: 0 }],
      languages: [],
    }),
  );
  for (const svg of Object.values(cards)) {
    assertWellFormed(svg);
    assert.doesNotMatch(svg, /NaN|Infinity/);
  }
});
