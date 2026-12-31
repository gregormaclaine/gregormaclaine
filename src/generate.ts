import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { renderCards } from './cards.ts';
import { fetchProfile, fetchWorkActivity } from './github.ts';
import { summarise, type Profile } from './stats.ts';

type Options = {
  token: string;
  outDir: string;
  /** Comma-separated logins of work accounts, for their contribution counts. */
  workLogins?: string;
  /** Comma-separated tokens of work accounts, for their counts and languages. */
  workTokens?: string;
  now?: Date;
  fetch?: typeof globalThis.fetch;
};

/** Fetches everything first, so a failure leaves the existing cards untouched. */
export async function generate({
  token,
  outDir,
  workLogins = '',
  workTokens = '',
  now = new Date(),
  fetch = globalThis.fetch,
}: Options) {
  const profile = await fetchProfile(token, 'personal account', now, fetch);
  const work: Profile['work'] = [];
  const read = new Set<string>();
  for (const [i, workToken] of parseList(workTokens).entries()) {
    const { login, lastYear, years } = await fetchProfile(workToken, `work token ${i + 1}`, now, fetch);
    if (login === profile.login) {
      throw new Error(`The work token ${i + 1} is for the personal account, so it would count twice`);
    }
    if (!read.has(login.toLowerCase())) work.push({ lastYear, years });
    read.add(login.toLowerCase());
  }
  for (const [i, login] of parseList(workLogins.toLowerCase()).entries()) {
    if (read.has(login)) continue;
    work.push(await fetchWorkActivity(token, login, `work account ${i + 1}`, now, fetch));
  }
  await writeCards(renderCards(summarise({ ...profile, work })), outDir);
}

/** Splits a comma-separated list, dropping blanks and repeats. */
function parseList(list: string): string[] {
  return [...new Set(list.split(',').map((item) => item.trim()).filter(Boolean))];
}

export async function writeCards(cards: Record<string, string>, outDir: string) {
  await mkdir(outDir, { recursive: true });
  for (const [file, svg] of Object.entries(cards)) await writeFile(join(outDir, file), svg);
}
