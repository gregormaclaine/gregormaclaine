// Renders the cards from made-up data into preview/, with no token needed.
import { writeFile } from 'node:fs/promises';
import { renderCards } from './cards.ts';
import { writeCards } from './generate.ts';
import { summarise } from './stats.ts';

const DAY = 24 * 60 * 60 * 1000;
const cards = renderCards(
  summarise({
    name: 'Ada Lovelace',
    joinedYear: 2018,
    publicRepos: 31,
    lastYear: {
      total: 2352,
      weeks: Array.from({ length: 53 }, (_, i) => ({
        start: new Date(Date.UTC(2025, 11, 28) + i * 7 * DAY).toISOString().slice(0, 10),
        days: [i % 9 === 0 ? 0 : (i * 37) % 120, i === 36 ? 550 : 0],
      })),
    },
    years: [12, 186, 143, 0, 321, 286, 658, 423, 2352].map((total, i) => ({
      year: 2018 + i,
      total,
      commits: [
        { language: 'TypeScript', count: total * 6 },
        { language: 'Jupyter Notebook', count: total * 2 },
        { language: 'Python', count: total },
        { language: 'HTML', count: 90 },
        { language: 'Rust', count: 60 },
        { language: 'Go', count: 20 },
      ],
    })),
    work: [
      {
        lastYear: {
          total: 1950,
          weeks: Array.from({ length: 53 }, (_, i) => ({
            start: new Date(Date.UTC(2025, 11, 28) + i * 7 * DAY).toISOString().slice(0, 10),
            days: [i < 14 || i === 31 ? 0 : 25 + ((i * 23) % 55)],
          })),
        },
        years: [
          { year: 2024, total: 400, commits: [{ language: 'TypeScript', count: 800 }, { language: 'Go', count: 400 }] },
          { year: 2025, total: 980, commits: [{ language: 'TypeScript', count: 1960 }, { language: 'Go', count: 980 }] },
          { year: 2026, total: 1950, commits: [{ language: 'TypeScript', count: 3900 }, { language: 'Go', count: 1950 }] },
        ],
      },
    ],
  }),
);
await writeCards(cards, 'preview');

const section = (theme: string, background: string) =>
  `<section style="background:${background};padding:24px;max-width:840px">` +
  ['activity', 'languages', 'years'].map((c) => `<img src="${c}-${theme}.svg" alt="">`).join('\n') +
  '</section>';
await writeFile(
  'preview/index.html',
  `<!doctype html><meta charset="utf-8"><title>Card preview</title>` +
    `<style>body{margin:0}img{max-width:100%}</style>` +
    section('dark', '#0d1117') +
    section('light', '#ffffff'),
);
console.log('Open preview/index.html');
