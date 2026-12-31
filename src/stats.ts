/** What we read from GitHub. It never holds repo names, so they cannot leak. */
export type Profile = {
  name: string;
  joinedYear: number;
  publicRepos: number;
  lastYear: { total: number; weeks: { start: string; days: number[] }[] };
  years: {
    year: number;
    total: number;
    /** Commits per repo, with that repo's primary language. */
    commits: { language: string | null; count: number }[];
  }[];
};

export type Stats = {
  name: string;
  joinedYear: number;
  publicRepos: number;
  allTime: number;
  lastYear: number;
  weeks: { start: string; total: number }[];
  years: { year: number; total: number }[];
  languages: { name: string; percent: number }[];
};

const TOP_LANGUAGES = 5;

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

export function summarise(profile: Profile): Stats {
  const { name, joinedYear, publicRepos, lastYear, years } = profile;
  return {
    name,
    joinedYear,
    publicRepos,
    allTime: sum(years.map((y) => y.total)),
    lastYear: lastYear.total,
    weeks: lastYear.weeks.map((w) => ({ start: w.start, total: sum(w.days) })),
    years: years.map(({ year, total }) => ({ year, total })),
    languages: rankLanguages(years.flatMap((y) => y.commits)),
  };
}

function rankLanguages(commits: Profile['years'][number]['commits']): Stats['languages'] {
  const counts = new Map<string, number>();
  for (const { language, count } of commits) {
    if (language) counts.set(language, (counts.get(language) ?? 0) + count);
  }
  const ranked = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const rows = ranked.slice(0, TOP_LANGUAGES);
  const other = sum(ranked.slice(TOP_LANGUAGES).map(([, count]) => count));
  if (other > 0) rows.push(['Other', other]);

  const total = sum(rows.map(([, count]) => count));
  return rows.map(([name, count]) => ({ name, percent: (count / total) * 100 }));
}
