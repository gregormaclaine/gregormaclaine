import assert from 'node:assert/strict';
import { test } from 'node:test';
import { summarise, type Profile } from '../src/stats.ts';

const profile = (over: Partial<Profile> = {}): Profile => ({
  name: 'Ada',
  joinedYear: 2024,
  publicRepos: 3,
  lastYear: { total: 0, weeks: [] },
  years: [],
  work: [],
  ...over,
});

test('adds up each week and all years, keeping years with no contributions', () => {
  const stats = summarise(
    profile({
      lastYear: {
        total: 12,
        weeks: [
          { start: '2026-01-04', days: [1, 0, 4, 0, 0, 0, 2] },
          { start: '2026-01-11', days: [5] },
        ],
      },
      years: [
        { year: 2024, total: 30, commits: [] },
        { year: 2025, total: 0, commits: [] },
        { year: 2026, total: 12, commits: [] },
      ],
    }),
  );
  assert.deepEqual(stats.weeks, [
    { start: '2026-01-04', total: 7, work: 0 },
    { start: '2026-01-11', total: 5, work: 0 },
  ]);
  assert.deepEqual(stats.allTime, { total: 42, work: 0 });
  assert.deepEqual(stats.lastYear, { total: 12, work: 0 });
  assert.deepEqual(stats.years, [
    { year: 2024, total: 30, work: 0 },
    { year: 2025, total: 0, work: 0 },
    { year: 2026, total: 12, work: 0 },
  ]);
});

test('ranks languages by commits across all years and groups the rest as Other', () => {
  const { languages } = summarise(
    profile({
      years: [
        {
          year: 2025,
          total: 0,
          commits: [
            { language: 'Rust', count: 10 },
            { language: 'TypeScript', count: 20 },
            { language: null, count: 500 },
            { language: 'C++', count: 2 },
            { language: 'TeX', count: 3 },
          ],
        },
        {
          year: 2026,
          total: 0,
          commits: [
            { language: 'TypeScript', count: 30 },
            { language: 'Python', count: 15 },
            { language: 'Go', count: 12 },
            { language: 'HTML', count: 8 },
          ],
        },
      ],
    }),
  );
  assert.deepEqual(languages, [
    { name: 'TypeScript', percent: 50 },
    { name: 'Python', percent: 15 },
    { name: 'Go', percent: 12 },
    { name: 'Rust', percent: 10 },
    { name: 'HTML', percent: 8 },
    { name: 'Other', percent: 5 },
  ]);
});

test('has no Other row when there are five languages or fewer', () => {
  const commits = [
    { language: 'Go', count: 3 },
    { language: 'Rust', count: 1 },
  ];
  const { languages } = summarise(profile({ years: [{ year: 2026, total: 4, commits }] }));
  assert.deepEqual(languages, [
    { name: 'Go', percent: 75 },
    { name: 'Rust', percent: 25 },
  ]);
});

test('adds every work account to the totals, including years before the personal account', () => {
  const week = (count: number) => [{ start: '2026-01-04', days: [count] }];
  const stats = summarise(
    profile({
      lastYear: { total: 5, weeks: week(5) },
      years: [{ year: 2026, total: 6, commits: [] }],
      work: [
        { lastYear: { total: 10, weeks: week(10) }, years: [{ year: 2025, total: 20 }, { year: 2026, total: 11 }] },
        { lastYear: { total: 1, weeks: week(1) }, years: [{ year: 2026, total: 2 }] },
      ],
    }),
  );
  assert.equal(stats.hasWork, true);
  assert.deepEqual(stats.weeks, [{ start: '2026-01-04', total: 16, work: 11 }]);
  assert.deepEqual(stats.years, [
    { year: 2025, total: 20, work: 20 },
    { year: 2026, total: 19, work: 13 },
  ]);
  assert.deepEqual(stats.lastYear, { total: 16, work: 11 });
  assert.deepEqual(stats.allTime, { total: 39, work: 33 });
});
