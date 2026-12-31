import type { Stats } from './stats.ts';

const THEMES = {
  dark: {
    background: '#272822',
    border: '#3e3d32',
    text: '#f8f8f2',
    muted: '#b3b1a2',
    bar: '#9a78e8',
    title: '#ff6595',
    grid: '#3e3f37',
  },
  light: {
    background: '#ffffff',
    border: '#d8d6cc',
    text: '#272822',
    muted: '#66645a',
    bar: '#7a4fd0',
    title: '#c2185b',
    grid: '#e9e7de',
  },
};
type Theme = (typeof THEMES)['dark'];

const FONT = "-apple-system,'Segoe UI',Ubuntu,'Helvetica Neue',sans-serif";
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MAX_YEARS = 10;
const BOLD = 'font-weight="600"';
const CENTRED = 'text-anchor="middle"';

/** Renders every card in every theme, keyed by file name. */
export function renderCards(stats: Stats): Record<string, string> {
  const files: Record<string, string> = {};
  for (const [name, theme] of Object.entries(THEMES)) {
    files[`activity-${name}.svg`] = activityCard(stats, theme);
    files[`languages-${name}.svg`] = languagesCard(stats, theme);
    files[`years-${name}.svg`] = yearsCard(stats, theme);
  }
  return files;
}

function activityCard(stats: Stats, theme: Theme): string {
  const headline = [
    [format(stats.allTime), 'contributions all time'],
    [format(stats.lastYear), 'in the last year'],
    [format(stats.publicRepos), 'public repos'],
    [String(stats.joinedYear), 'on GitHub since'],
  ] as const;

  let body = text(24, 38, stats.name, 20, theme.title, BOLD);
  headline.forEach(([value, label], i) => {
    const x = 24 + (i % 2) * 128;
    const y = 88 + Math.floor(i / 2) * 66;
    body += text(x, y, value, 24, theme.text, BOLD) + text(x, y + 18, label, 11.5, theme.muted);
  });
  body += text(318, 38, 'Contributions per week', 13, theme.text, BOLD) + weeklyBars(stats.weeks, theme);

  const summary =
    `${stats.name}: ${format(stats.allTime)} contributions all time, ` +
    `${format(stats.lastYear)} in the last year`;
  return card(832, 216, theme, summary, body);
}

function weeklyBars(weeks: Stats['weeks'], theme: Theme): string {
  const left = 318;
  const width = 470;
  const base = 182;
  const height = 112;
  const step = width / weeks.length;
  const peak = Math.max(0, ...weeks.map((w) => w.total));
  const gridStep = niceStep(peak / 2);
  const scale = height / (gridStep * 2);

  let body = '';
  for (const value of [0, gridStep, gridStep * 2]) {
    const y = base - value * scale;
    body += line(left, left + width, y, theme.grid);
    body += text(left + width + 6, y + 4, format(value), 11, theme.muted);
  }

  let labelled = -Infinity;
  weeks.forEach((week, i) => {
    const x = left + i * step;
    body += bar(x + 1, base, step - 2, week.total * scale, theme.bar);

    const month = monthOf(week.start);
    const startsMonth = i > 0 && month !== monthOf(weeks[i - 1]!.start);
    // Leave room between labels, and at the right-hand edge.
    if (startsMonth && i - labelled >= 7 && i < weeks.length - 2) {
      body += text(x, base + 18, MONTHS[month]!, 11, theme.muted);
      labelled = i;
    }
  });

  if (peak > 0) {
    const i = weeks.findIndex((w) => w.total === peak);
    // Near the right-hand edge, a centred label would run into the axis.
    const nearEdge = i >= weeks.length - 2;
    const x = left + (i + (nearEdge ? 1 : 0.5)) * step;
    const anchor = nearEdge ? 'text-anchor="end"' : CENTRED;
    body += text(x, base - peak * scale - 6, format(peak), 11, theme.text, anchor);
  }
  return body;
}

function languagesCard({ languages }: Stats, theme: Theme): string {
  const title = 'Languages by commits';
  const largest = Math.max(...languages.map((l) => l.percent));
  let body = text(24, 36, title, 15, theme.title, BOLD);
  languages.forEach(({ name, percent }, i) => {
    const y = 64 + i * 24;
    const width = (percent / largest) * 200;
    body += text(24, y + 4, name, 13, theme.text);
    body += `<rect x="144" y="${y - 6}" width="${round(width)}" height="12" rx="3" fill="${theme.bar}"/>`;
    body += text(152 + width, y + 4, formatPercent(percent), 12, theme.muted);
  });
  const summary = languages.map((l) => `${l.name} ${formatPercent(l.percent)}`).join(', ');
  return card(412, 208, theme, `${title}: ${summary}`, body);
}

function yearsCard(stats: Stats, theme: Theme): string {
  const title = 'Contributions by year';
  const years = stats.years.slice(-MAX_YEARS);
  const left = 24;
  const width = 364;
  const base = 174;
  const step = width / years.length;
  const scale = 108 / Math.max(1, ...years.map((y) => y.total));

  let body = text(left, 36, title, 15, theme.title, BOLD) + line(left, left + width, base, theme.grid);
  years.forEach(({ year, total }, i) => {
    const centre = left + (i + 0.5) * step;
    const barWidth = Math.min(22, step - 14);
    body += bar(centre - barWidth / 2, base, barWidth, total * scale, theme.bar);
    body += text(centre, base - total * scale - 6, format(total), 11, theme.text, CENTRED);
    body += text(centre, base + 17, String(year), 11, theme.muted, CENTRED);
  });
  const summary = years.map((y) => `${y.year}: ${format(y.total)}`).join(', ');
  return card(412, 208, theme, `${title}. ${summary}`, body);
}

function card(width: number, height: number, theme: Theme, label: string, body: string): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ` +
    `viewBox="0 0 ${width} ${height}" role="img" aria-label="${escape(label)}" font-family="${FONT}">` +
    `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="8" ` +
    `fill="${theme.background}" stroke="${theme.border}"/>${body}</svg>\n`
  );
}

function text(x: number, y: number, value: string, size: number, fill: string, extra = ''): string {
  const attributes = `x="${round(x)}" y="${round(y)}" font-size="${size}" fill="${fill}"`;
  return `<text ${attributes}${extra && ` ${extra}`}>${escape(value)}</text>`;
}

function line(x1: number, x2: number, y: number, stroke: string): string {
  return `<line x1="${x1}" x2="${x2}" y1="${round(y)}" y2="${round(y)}" stroke="${stroke}"/>`;
}

/** A bar standing on `base`, with only its top corners rounded. */
function bar(x: number, base: number, width: number, height: number, fill: string): string {
  if (height <= 0) return '';
  const r = Math.min(3, width / 2, height);
  const [left, right, top] = [round(x), round(x + width), round(base - height)];
  const shoulder = round(base - height + r);
  return (
    `<path d="M${left},${base}V${shoulder}Q${left},${top} ${round(x + r)},${top}` +
    `H${round(x + width - r)}Q${right},${top} ${right},${shoulder}V${base}Z" fill="${fill}"/>`
  );
}

/** Rounds up to a whole number that reads well on an axis: 1, 2, 4, 5, 10, 20, 40… */
function niceStep(value: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, value)));
  return [1, 2, 4, 5, 10].map((n) => n * magnitude).find((n) => n >= value)!;
}

const monthOf = (date: string) => Number(date.slice(5, 7)) - 1;
const round = (n: number) => Math.round(n * 100) / 100;
const format = (n: number) => n.toLocaleString('en-GB');
const formatPercent = (n: number) => (n < 1 ? '<1%' : `${Math.round(n)}%`);

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escape = (value: string) => value.replace(/[&<>"]/g, (c) => ENTITIES[c]!);
