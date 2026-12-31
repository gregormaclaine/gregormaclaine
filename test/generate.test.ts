import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { generate } from '../src/generate.ts';
import { textOf } from './svg.ts';

const SCOPES = 'read:user, repo';
const now = new Date('2026-06-15T12:00:00Z');

const overview = {
  viewer: {
    name: 'Ada Lovelace',
    login: 'ada',
    createdAt: '2025-03-01T00:00:00Z',
    repositories: { totalCount: 31 },
    contributionsCollection: {
      contributionCalendar: {
        totalContributions: 9,
        weeks: [
          { firstDay: '2026-06-07', contributionDays: [{ contributionCount: 4 }, { contributionCount: 3 }] },
          { firstDay: '2026-06-14', contributionDays: [{ contributionCount: 2 }] },
        ],
      },
    },
  },
};

const year = (total: number, commits: [string | null, number][]) => ({
  viewer: {
    contributionsCollection: {
      contributionCalendar: { totalContributions: total },
      commitContributionsByRepository: commits.map(([language, totalCount]) => ({
        repository: { primaryLanguage: language && { name: language } },
        contributions: { totalCount },
      })),
    },
  },
});

const reply = (body: unknown, { status = 200, scopes = SCOPES } = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'x-oauth-scopes': scopes } });

/** Stands in for GitHub: an overview, then one answer per calendar year asked for. */
const github = (years: Record<string, () => Response>, first = () => reply({ data: overview })) =>
  (async (_url, init) => {
    const { variables } = JSON.parse(String(init?.body));
    return variables?.from ? years[variables.from.slice(0, 4)]!() : first();
  }) as typeof fetch;

const healthy = {
  2025: () => reply({ data: year(100, [['Rust', 1]]) }),
  2026: () => reply({ data: year(50, [['Go', 3], [null, 7]]) }),
};

async function outputDir(t: TestContext) {
  const dir = await mkdtemp(join(tmpdir(), 'cards-'));
  t.after(() => rm(dir, { recursive: true }));
  return dir;
}

test('writes the six cards from GitHub data for every year since joining', async (t) => {
  const outDir = await outputDir(t);
  await generate({ token: 't', outDir, now, fetch: github(healthy) });

  assert.equal((await readdir(outDir)).length, 6);
  const read = async (file: string) => textOf(await readFile(join(outDir, file), 'utf8'));
  const activity = await read('activity-dark.svg');
  for (const value of ['Ada Lovelace', '150', '9', '31', '2025', '7']) {
    assert.ok(activity.includes(value), `${value} not in ${activity}`);
  }
  assert.deepEqual(await read('years-dark.svg'), ['Contributions by year', '100', '2025', '50', '2026']);
  assert.deepEqual(await read('languages-dark.svg'), ['Languages by commits', 'Go', '75%', 'Rust', '25%']);
});

test('falls back to the login when the profile has no name', async (t) => {
  const outDir = await outputDir(t);
  const data = { viewer: { ...overview.viewer, name: null } };
  await generate({ token: 't', outDir, now, fetch: github(healthy, () => reply({ data })) });
  assert.ok(textOf(await readFile(join(outDir, 'activity-dark.svg'), 'utf8')).includes('ada'));
});

const { viewer } = overview;
const calendar = viewer.contributionsCollection.contributionCalendar;
const withViewer = (over: object) => github(healthy, () => reply({ data: { viewer: { ...viewer, ...over } } }));
const withWeeks = (weeks: object[]) =>
  withViewer({ contributionsCollection: { contributionCalendar: { ...calendar, weeks } } });

const SECRET = 'ada/secret-project';
const failures: [string, typeof fetch, RegExp][] = [
  ['the token lacks read:user', github(healthy, () => reply({ data: overview }, { scopes: 'repo' })), /read:user/],
  ['the token lacks repo', github(healthy, () => reply({ data: overview }, { scopes: 'read:user, public_repo' })), /scope.*repo/],
  ['the token is rejected', github(healthy, () => reply({ message: 'Bad credentials' }, { status: 401 })), /401/],
  [
    'one year comes back with errors',
    github({
      ...healthy,
      2026: () =>
        reply({ data: year(50, []), errors: [{ type: 'FORBIDDEN', message: `No access to ${SECRET}` }] }),
    }),
    /2026.*FORBIDDEN/,
  ],
  ['data is missing', github({ ...healthy, 2026: () => reply({ data: { viewer: null } }) }), /2026.*missing/],
  ['the join date is missing', withViewer({ createdAt: null }), /overview.*missing/],
  ['the name and login are missing', withViewer({ name: null, login: undefined }), /overview.*missing/],
  ['there are no weeks', withWeeks([]), /overview.*missing/],
  ['a week has no date', withWeeks([{ contributionDays: [] }]), /overview.*missing/],
  ['the reply is not JSON', github({ ...healthy, 2026: () => new Response(SECRET, { headers: { 'x-oauth-scopes': SCOPES } }) }), /2026/],
  ['the network fails', (async () => { throw new Error(`failed near ${SECRET}`); }) as typeof fetch, /reach GitHub/],
];

for (const [reason, fetch, message] of failures) {
  test(`writes nothing and names no repo when ${reason}`, async (t) => {
    const outDir = await outputDir(t);
    await assert.rejects(generate({ token: 't', outDir, now, fetch }), (error: Error) => {
      assert.match(error.message, message);
      assert.doesNotMatch(`${error.stack} ${error.cause}`, /secret-project/);
      return true;
    });
    assert.deepEqual(await readdir(outDir), []);
  });
}

type WorkAccount = { isViewer?: boolean; restricted?: number };

/** Adds work accounts to the healthy personal one, each with 7 this week and 20 in 2026. */
const withWork = (accounts: Record<string, WorkAccount>) =>
  (async (url, init) => {
    const { variables } = JSON.parse(String(init?.body));
    if (!variables?.login) return github(healthy)(url, init);
    const account = accounts[variables.login];
    if (!account) {
      const message = `Could not resolve to a User with the login of '${variables.login}'`;
      return reply({ data: { user: null }, errors: [{ type: 'NOT_FOUND', message }] });
    }
    const contributionsCollection = variables.from
      ? { restrictedContributionsCount: account.restricted ?? 15, contributionCalendar: { totalContributions: 20 } }
      : {
          contributionCalendar: {
            totalContributions: 7,
            weeks: [{ firstDay: '2026-06-14', contributionDays: [{ contributionCount: 7 }] }],
          },
        };
    const user = { isViewer: account.isViewer ?? false, createdAt: '2026-01-01T00:00:00Z', contributionsCollection };
    return reply({ data: { user } });
  }) as typeof fetch;

test('adds each listed work account once, and never names it', async (t) => {
  const outDir = await outputDir(t);
  const fetch = withWork({ 'ada-corp': {}, 'ada-inc': {} });
  await generate({ token: 't', outDir, now, fetch, workLogins: ' ada-corp, Ada-Inc,,ADA-CORP ' });

  const activity = await readFile(join(outDir, 'activity-dark.svg'), 'utf8');
  for (const value of ['190', '40 at work', '23', '14 at work']) {
    assert.ok(textOf(activity).includes(value), `${value} not in ${textOf(activity)}`);
  }
  for (const file of await readdir(outDir)) {
    assert.doesNotMatch(await readFile(join(outDir, file), 'utf8'), /ada-(corp|inc)/i);
  }
});

test('treats a blank list of work accounts as none', async (t) => {
  const outDir = await outputDir(t);
  await generate({ token: 't', outDir, now, fetch: withWork({}), workLogins: ' , ' });
  assert.doesNotMatch(await readFile(join(outDir, 'activity-dark.svg'), 'utf8'), /work/i);
});

const workFailures: [string, Record<string, WorkAccount>, RegExp][] = [
  ['cannot be found', { 'ada-corp': {} }, /work account 2: NOT_FOUND/],
  ['hides its private contributions', { 'ada-corp': {}, 'ada-inc': { restricted: 0 } }, /work account 2 shows no private/],
  ['is the personal account', { 'ada-corp': {}, 'ada-inc': { isViewer: true } }, /work account 2 is the personal/],
];

for (const [reason, accounts, message] of workFailures) {
  test(`writes nothing and names no account when a work account ${reason}`, async (t) => {
    const outDir = await outputDir(t);
    const run = generate({ token: 't', outDir, now, fetch: withWork(accounts), workLogins: 'ada-corp,ada-inc' });
    await assert.rejects(run, (error: Error) => {
      assert.match(error.message, message);
      assert.doesNotMatch(`${error.stack} ${error.cause}`, /ada-(corp|inc)/);
      return true;
    });
    assert.deepEqual(await readdir(outDir), []);
  });
}

/** A work token for ada-corp, alongside the personal token 't'. */
const withWorkToken = (login = 'ada-corp', scopes = SCOPES) =>
  (async (url, init) => {
    const { variables } = JSON.parse(String(init?.body));
    const token = new Headers(init?.headers).get('authorization');
    if (token !== 'bearer work') return withWork({ 'ada-corp': {}, 'ada-inc': {} })(url, init);
    if (variables.from) return reply({ data: year(20, [['Go', 4]]) }, { scopes });
    return reply({ data: { viewer: { ...viewer, login, createdAt: '2026-01-01T00:00:00Z' } } }, { scopes });
  }) as typeof fetch;

test('reads a work account by token once, even when its login is listed too', async (t) => {
  const outDir = await outputDir(t);
  await generate({
    token: 't', outDir, now, fetch: withWorkToken(), workLogins: 'Ada-Corp,ada-inc', workTokens: ' work, work,',
  });
  const read = async (file: string) => textOf(await readFile(join(outDir, file), 'utf8'));
  // 20 from the token, and 20 from the account that has only a login.
  assert.ok((await read('activity-dark.svg')).includes('40 at work'));
  assert.deepEqual(await read('languages-dark.svg'), [
    'Languages by commits', 'Personal', 'Work', 'Go', '88%', 'Rust', '13%',
  ]);
});

const tokenFailures: [string, typeof fetch, RegExp][] = [
  ['lacks a scope', withWorkToken('ada-corp', 'repo'), /work token 1 overview is missing scopes: read:user/],
  ['is for the personal account', withWorkToken('ada'), /work token 1 is for the personal account/],
];

for (const [reason, fetch, message] of tokenFailures) {
  test(`writes nothing when a work token ${reason}`, async (t) => {
    const outDir = await outputDir(t);
    await assert.rejects(generate({ token: 't', outDir, now, fetch, workTokens: 'work' }), message);
    assert.deepEqual(await readdir(outDir), []);
  });
}
