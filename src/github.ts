import type { Activity, Profile } from './stats.ts';

const REQUIRED_SCOPES = ['repo', 'read:user'];

const OVERVIEW = `{
  viewer {
    name
    login
    createdAt
    repositories(ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) { totalCount }
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks { firstDay contributionDays { contributionCount } }
      }
    }
  }
}`;

// One calendar year per query, because a contributions query covers at most a year.
const YEAR = `query ($from: DateTime!, $to: DateTime!) {
  viewer {
    contributionsCollection(from: $from, to: $to) {
      contributionCalendar { totalContributions }
      commitContributionsByRepository(maxRepositories: 100) {
        repository { primaryLanguage { name } }
        contributions { totalCount }
      }
    }
  }
}`;

// Another account's calendar includes its private work only if that account has
// "Include private contributions on my profile" turned on.
const WORK_OVERVIEW = `query ($login: String!) {
  user(login: $login) {
    isViewer
    createdAt
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks { firstDay contributionDays { contributionCount } }
      }
    }
  }
}`;

const WORK_YEAR = `query ($login: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $login) {
    contributionsCollection(from: $from, to: $to) {
      restrictedContributionsCount
      contributionCalendar { totalContributions }
    }
  }
}`;

/**
 * Reads the token owner's profile, or throws if any part of it is missing.
 *
 * `account` says whose token it is in errors, without naming them.
 * Actions logs are public, so errors never repeat anything GitHub sent back
 * except its status and error types: its messages can name private repos.
 */
export async function fetchProfile(
  token: string,
  account: string,
  now: Date,
  fetch: typeof globalThis.fetch,
): Promise<Omit<Profile, 'work'> & { login: string }> {
  const overview = await request(token, fetch, `${account} overview`, OVERVIEW, {}, ({ viewer }) => ({
    login: string(viewer.login),
    name: string(viewer.name || viewer.login),
    joinedYear: yearOf(viewer.createdAt),
    publicRepos: number(viewer.repositories.totalCount),
    lastYear: calendar(viewer.contributionsCollection.contributionCalendar),
  }));

  const years: Profile['years'] = [];
  for (const year of yearsSince(overview.joinedYear, now)) {
    years.push(
      await request(token, fetch, `${account} in ${year}`, YEAR, rangeOf(year), ({ viewer }) => ({
        year,
        total: number(viewer.contributionsCollection.contributionCalendar.totalContributions),
        commits: viewer.contributionsCollection.commitContributionsByRepository.map((entry: any) => ({
          language: entry.repository.primaryLanguage?.name ?? null,
          count: number(entry.contributions.totalCount),
        })),
      })),
    );
  }
  return { ...overview, years };
}

/**
 * Reads another account's contribution counts, or throws if private work is left out.
 * Languages need that account's own token, so use `fetchProfile` when there is one.
 *
 * `label` stands in for the login in errors, which must never name the account.
 */
export async function fetchWorkActivity(
  token: string,
  login: string,
  label: string,
  now: Date,
  fetch: typeof globalThis.fetch,
): Promise<Activity> {
  const { isViewer, joinedYear, lastYear } = await request(
    token, fetch, label, WORK_OVERVIEW, { login },
    ({ user }) => ({
      isViewer: user.isViewer,
      joinedYear: yearOf(user.createdAt),
      lastYear: calendar(user.contributionsCollection.contributionCalendar),
    }),
  );
  if (isViewer) throw new Error(`The ${label} is the personal account, so it would count twice`);

  const years: Activity['years'] = [];
  let restricted = 0;
  for (const year of yearsSince(joinedYear, now)) {
    const result = await request(
      token, fetch, `${label} in ${year}`, WORK_YEAR, { login, ...rangeOf(year) },
      ({ user: { contributionsCollection: contributions } }) => ({
        total: number(contributions.contributionCalendar.totalContributions),
        restricted: number(contributions.restrictedContributionsCount),
      }),
    );
    years.push({ year, total: result.total });
    restricted += result.restricted;
  }
  if (!restricted) {
    throw new Error(
      `The ${label} shows no private contributions. ` +
        'Turn on "Include private contributions on my profile" for it',
    );
  }
  return { lastYear, years };
}

function yearsSince(first: number, now: Date): number[] {
  return Array.from({ length: now.getUTCFullYear() - first + 1 }, (_, i) => first + i);
}

const rangeOf = (year: number) => ({ from: `${year}-01-01T00:00:00Z`, to: `${year}-12-31T23:59:59Z` });

const yearOf = (date: unknown) => number(new Date(string(date)).getUTCFullYear());

function calendar({ totalContributions, weeks }: any): Activity['lastYear'] {
  return {
    total: number(totalContributions),
    weeks: nonEmpty(weeks).map((week: any) => ({
      start: string(week.firstDay),
      days: week.contributionDays.map((day: any) => number(day.contributionCount)),
    })),
  };
}

async function request<T>(
  token: string,
  fetch: typeof globalThis.fetch,
  label: string,
  document: string,
  variables: Record<string, string>,
  parse: (data: any) => T,
): Promise<T> {
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: document, variables }),
    signal: AbortSignal.timeout(30_000),
  }).catch(() => {
    throw new Error(`Could not reach GitHub for ${label}`);
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${label}`);

  // Without these scopes GitHub leaves private work out rather than failing.
  const scopes = (response.headers.get('x-oauth-scopes') ?? '').split(',').map((s) => s.trim());
  const missing = REQUIRED_SCOPES.filter((s) => !scopes.includes(s) && !(s === 'read:user' && scopes.includes('user')));
  if (missing.length) throw new Error(`The token for ${label} is missing scopes: ${missing.join(', ')}`);

  const body: any = await response.json().catch(() => {
    throw new Error(`GitHub sent an unreadable reply for ${label}`);
  });
  if (body.errors) {
    const types = body.errors.map((e: any) => e.type ?? 'UNKNOWN').join(', ');
    throw new Error(`GitHub returned errors for ${label}: ${types}`);
  }
  try {
    return parse(body.data);
  } catch {
    throw new Error(`GitHub's reply for ${label} has missing data`);
  }
}

function number(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('Not a number');
  return value;
}

function string(value: unknown): string {
  if (typeof value !== 'string' || !value) throw new Error('Not a string');
  return value;
}

function nonEmpty(value: any[]): any[] {
  if (!value.length) throw new Error('Empty');
  return value;
}
