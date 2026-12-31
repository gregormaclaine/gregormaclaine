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
    { name: 'TypeScript', total: 50, work: 0 },
    { name: 'Python', total: 15, work: 0 },
    { name: 'Go', total: 12, work: 0 },
    { name: 'Rust', total: 10, work: 0 },
    { name: 'HTML', total: 8, work: 0 },
    { name: 'Other', total: 5, work: 0 },
  ]);
});

test('has no Other row when there are five languages or fewer', () => {
  const commits = [
    { language: 'Go', count: 3 },
    { language: 'Rust', count: 1 },
  ];
  const { languages } = summarise(profile({ years: [{ year: 2026, total: 4, commits }] }));
  assert.deepEqual(languages, [
    { name: 'Go', total: 75, work: 0 },
    { name: 'Rust', total: 25, work: 0 },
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

test('ranks personal and work commits together, keeping the work share', () => {
  const lastYear = { total: 0, weeks: [] };
  const personal = [{ year: 2026, total: 0, commits: [{ language: 'Rust', count: 40 }, { language: 'Go', count: 10 }] }];
  const commits = [{ language: 'Go', count: 50 }, { language: null, count: 9 }];
  const stats = summarise(profile({ years: personal, work: [{ lastYear, years: [{ year: 2026, total: 0, commits }] }] }));
  assert.equal(stats.hasWorkLanguages, true);
  assert.deepEqual(stats.languages, [
    { name: 'Go', total: 60, work: 50 },
    { name: 'Rust', total: 40, work: 0 },
  ]);

  const countsOnly = summarise(profile({ years: personal, work: [{ lastYear, years: [{ year: 2026, total: 5 }] }] }));
  assert.equal(countsOnly.hasWorkLanguages, false);
});
