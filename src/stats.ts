/** Commits to one repo, with that repo's primary language. */
type Commits = { language: string | null; count: number };

/** How much one account did, over the last year and in each calendar year. */
export type Activity = {
  lastYear: { total: number; weeks: { start: string; days: number[] }[] };
  /** `commits` is missing when we have no token for the account. */
  years: { year: number; total: number; commits?: Commits[] }[];
};

/** What we read from GitHub. It never holds repo names or work logins, so they cannot leak. */
export type Profile = {
  name: string;
  joinedYear: number;
  publicRepos: number;
  lastYear: Activity['lastYear'];
  years: { year: number; total: number; commits: Commits[] }[];
  /** One entry per work account. */
  work: Activity[];
};

/** A combined total, and how much of it came from work accounts. */
export type Split = { total: number; work: number };

export type Stats = {
  name: string;
  joinedYear: number;
  publicRepos: number;
  /** Whether any work accounts were read, and so whether to show the split. */
  hasWork: boolean;
  allTime: Split;
  lastYear: Split;
  weeks: ({ start: string } & Split)[];
  years: ({ year: number } & Split)[];
  /** Whether `languages` includes work, which needs a work account's token. */
  hasWorkLanguages: boolean;
  /** Percentages of all commits; `work` is the part of `total` done at work. */
  languages: ({ name: string } & Split)[];
};

const TOP_LANGUAGES = 5;

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

export function summarise(profile: Profile): Stats {
  const { name, joinedYear, publicRepos, lastYear, years, work } = profile;
  const weekly = ({ weeks }: Activity['lastYear']) =>
    weeks.map((w): [string, number] => [w.start, sum(w.days)]);
  const yearly = (list: Activity['years']) => list.map((y): [number, number] => [y.year, y.total]);

  const byYear = combine(yearly(years), work.flatMap((w) => yearly(w.years)));
  const workCommits = work.flatMap((w) => w.years.flatMap((y) => y.commits ?? []));
  const workLastYear = sum(work.map((w) => w.lastYear.total));
  return {
    name,
    joinedYear,
    publicRepos,
    hasWork: work.length > 0,
    allTime: { total: sum(byYear.map(([, y]) => y.total)), work: sum(byYear.map(([, y]) => y.work)) },
    lastYear: { total: lastYear.total + workLastYear, work: workLastYear },
    weeks: combine(weekly(lastYear), work.flatMap((w) => weekly(w.lastYear))).map(([start, split]) => ({ start, ...split })),
    years: byYear.map(([year, split]) => ({ year, ...split })),
    hasWorkLanguages: work.some((w) => w.years.some((y) => y.commits)),
    languages: rankLanguages(years.flatMap((y) => y.commits), workCommits),
  };
}

/** Adds up counts that share a key, and sorts by key. Either side may have keys the other lacks. */
function combine<K extends string | number>(personal: [K, number][], work: [K, number][]): [K, Split][] {
  const splits = new Map<K, Split>();
  const add = (key: K, total: number, fromWork: number) => {
    const split = splits.get(key) ?? { total: 0, work: 0 };
    splits.set(key, { total: split.total + total, work: split.work + fromWork });
  };
  for (const [key, count] of personal) add(key, count, 0);
  for (const [key, count] of work) add(key, count, count);
  return [...splits].sort(([a], [b]) => (a < b ? -1 : 1));
}

function rankLanguages(personal: Commits[], work: Commits[]): Stats['languages'] {
  const known = (commits: Commits[]) =>
    commits.flatMap(({ language, count }): [string, number][] => (language ? [[language, count]] : []));
  const ranked = combine(known(personal), known(work)).sort(
    ([a, x], [b, y]) => y.total - x.total || a.localeCompare(b),
  );
  const rows = ranked.slice(0, TOP_LANGUAGES);
  const rest = ranked.slice(TOP_LANGUAGES).map(([, split]) => split);
  const other = { total: sum(rest.map((r) => r.total)), work: sum(rest.map((r) => r.work)) };
  if (other.total > 0) rows.push(['Other', other]);

  const all = sum(rows.map(([, { total }]) => total));
  const percent = (count: number) => (count / all) * 100;
  return rows.map(([name, { total, work }]) => ({ name, total: percent(total), work: percent(work) }));
}
