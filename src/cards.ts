import type { Split, Stats } from './stats.ts';

// Monokai Dimmed, with the purple and orange strengthened to stay distinct in thin bars.
const THEMES = {
  dark: {
    background: '#1e1e1e',
    border: '#383838',
    text: '#c5c8c6',
    muted: '#9a9b99',
    personal: '#a06cb0',
    work: '#c9793a',
    title: '#d9626a',
    grid: '#333333',
  },
  light: {
    background: '#ffffff',
    border: '#d6d6d6',
    text: '#303030',
    muted: '#636463',
    personal: '#7d4f8a',
    work: '#b8642a',
    title: '#a8343a',
    grid: '#e8e8e8',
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
  const headline: [value: string, label: string, work?: number][] = [
    [format(stats.allTime.total), 'contributions all time', stats.allTime.work],
    [format(stats.lastYear.total), 'in the last year', stats.lastYear.work],
    [format(stats.publicRepos), 'public repos'],
    [String(stats.joinedYear), 'on GitHub since'],
  ];
  // The work line needs room between the two rows.
  const [top, rowHeight] = stats.hasWork ? [80, 78] : [88, 66];

  let body = text(24, 38, stats.name, 20, theme.title, BOLD);
  headline.forEach(([value, label, work], i) => {
    const x = 24 + (i % 2) * 128;
    const y = top + Math.floor(i / 2) * rowHeight;
    body += text(x, y, value, 24, theme.text, BOLD) + text(x, y + 18, label, 11.5, theme.muted);
    if (stats.hasWork && work !== undefined) {
      body += swatch(x, y + 33, 8, theme.work) + text(x + 13, y + 33, `${format(work)} at work`, 11, theme.muted);
    }
  });
  body += weeklyBars(stats, theme);

  const summary =
    `${stats.name}: ${describe(stats.allTime)} contributions all time, ` +
    `${describe(stats.lastYear)} in the last year`;
  return card(832, 216, theme, summary, body);
}

function weeklyBars({ weeks, hasWork }: Stats, theme: Theme): string {
  const left = 318;
  const width = 470;
  const base = 182;
  const height = 112;
  const step = width / weeks.length;
  const peak = Math.max(0, ...weeks.map((w) => w.total));
  const gridStep = niceStep(peak / 2);
  const scale = height / (gridStep * 2);

  let body = text(left, 38, 'Contributions per week', 13, theme.text, BOLD);
  if (hasWork) body += legend(left + width, 38, theme);
  for (const value of [0, gridStep, gridStep * 2]) {
    const y = base - value * scale;
    body += line(left, left + width, y, theme.grid);
    body += text(left + width + 6, y + 4, format(value), 11, theme.muted);
  }

  let labelled = -Infinity;
  weeks.forEach((week, i) => {
    const x = left + i * step;
    body += stackedBar(x + 1, base, step - 2, week, scale, theme);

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

function languagesCard({ languages, hasWork, hasWorkLanguages }: Stats, theme: Theme): string {
  const title = hasWork && !hasWorkLanguages ? 'Personal languages by commits' : 'Languages by commits';
  const largest = Math.max(...languages.map((l) => l.total));
  let body = text(24, 36, title, 15, theme.title, BOLD);
  if (hasWorkLanguages) body += legend(388, 36, theme);
  languages.forEach(({ name, total, work }, i) => {
    const y = 64 + i * 24;
    const scale = 200 / largest;
    const personalWidth = (total - work) * scale;
    // A gap separates the two parts, unless work is the whole bar.
    const gap = personalWidth ? Math.min(1.5, (work * scale) / 2) : 0;
    body += text(24, y + 4, name, 13, theme.text);
    body += rowBar(144, y - 6, personalWidth, theme.personal);
    body += rowBar(144 + personalWidth + gap, y - 6, work * scale - gap, theme.work);
    body += text(152 + total * scale, y + 4, formatPercent(total), 12, theme.muted);
  });
  const summary = languages
    .map((l) => `${l.name} ${formatPercent(l.total)}` + (l.work ? ` (${formatPercent(l.work)} at work)` : ''))
    .join(', ');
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
  if (stats.hasWork) body += legend(left + width, 36, theme);
  years.forEach(({ year, ...split }, i) => {
    const centre = left + (i + 0.5) * step;
    const barWidth = Math.min(22, step - 14);
    body += stackedBar(centre - barWidth / 2, base, barWidth, split, scale, theme);
    body += text(centre, base - split.total * scale - 6, format(split.total), 11, theme.text, CENTRED);
    body += text(centre, base + 17, String(year), 11, theme.muted, CENTRED);
  });
  const summary = years.map((y) => `${y.year}: ${describe(y)}`).join(', ');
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

/** The key to the two bar colours, ending near `right`. */
function legend(right: number, y: number, theme: Theme): string {
  const entry = (x: number, fill: string, label: string) =>
    swatch(x, y, 10, fill) + text(x + 15, y, label, 11.5, theme.muted);
  return entry(right - 118, theme.personal, 'Personal') + entry(right - 44, theme.work, 'Work');
}

/** A small square of colour, standing on a line of text. */
function swatch(x: number, y: number, size: number, fill: string): string {
  return `<rect x="${x}" y="${y - size + 1}" width="${size}" height="${size}" rx="2" fill="${fill}"/>`;
}

function rowBar(x: number, y: number, width: number, fill: string): string {
  if (width <= 0) return '';
  return `<rect x="${round(x)}" y="${y}" width="${round(width)}" height="12" rx="${round(Math.min(3, width / 2))}" fill="${fill}"/>`;
}

/** Work on top of personal, with a thin gap between them. */
function stackedBar(x: number, base: number, width: number, split: Split, scale: number, theme: Theme): string {
  const work = split.work * scale;
  const personal = (split.total - split.work) * scale;
  if (!work) return bar(x, base, width, personal, theme.personal);
  if (!personal) return bar(x, base, width, work, theme.work);

  const top = round(base - personal);
  const gap = Math.min(1.5, work / 2);
  return (
    `<rect x="${round(x)}" y="${top}" width="${round(width)}" height="${round(personal)}" fill="${theme.personal}"/>` +
    bar(x, round(top - gap), width, work - gap, theme.work)
  );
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
const describe = ({ total, work }: Split) => format(total) + (work ? ` (${format(work)} at work)` : '');
const formatPercent = (n: number) => (n < 1 ? '<1%' : `${Math.round(n)}%`);

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escape = (value: string) => value.replace(/[&<>"]/g, (c) => ENTITIES[c]!);
