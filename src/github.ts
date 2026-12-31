import type { Profile } from './stats.ts';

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

/**
 * Reads the token owner's profile, or throws if any part of it is missing.
 *
 * Actions logs are public, so errors never repeat anything GitHub sent back
 * except its status and error types: its messages can name private repos.
 */
export async function fetchProfile(token: string, now: Date, fetch: typeof globalThis.fetch): Promise<Profile> {
  const overview = await request(token, fetch, 'overview', OVERVIEW, {}, ({ viewer }) => ({
    name: string(viewer.name || viewer.login),
    joinedYear: number(new Date(string(viewer.createdAt)).getUTCFullYear()),
    publicRepos: number(viewer.repositories.totalCount),
    lastYear: {
      total: number(viewer.contributionsCollection.contributionCalendar.totalContributions),
      weeks: nonEmpty(viewer.contributionsCollection.contributionCalendar.weeks).map((week: any) => ({
        start: string(week.firstDay),
        days: week.contributionDays.map((day: any) => number(day.contributionCount)),
      })),
    },
  }));

  const years: Profile['years'] = [];
  for (let year = overview.joinedYear; year <= now.getUTCFullYear(); year++) {
    const range = { from: `${year}-01-01T00:00:00Z`, to: `${year}-12-31T23:59:59Z` };
    years.push(
      await request(token, fetch, String(year), YEAR, range, ({ viewer }) => ({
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
  if (missing.length) throw new Error(`The token is missing scopes: ${missing.join(', ')}`);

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
