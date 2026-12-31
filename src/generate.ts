import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { renderCards } from './cards.ts';
import { fetchProfile, fetchWorkActivity } from './github.ts';
import { summarise, type Profile } from './stats.ts';

type Options = {
  token: string;
  outDir: string;
  /** Comma-separated logins of work accounts. Blank means personal contributions only. */
  workLogins?: string;
  now?: Date;
  fetch?: typeof globalThis.fetch;
};

/** Fetches everything first, so a failure leaves the existing cards untouched. */
export async function generate({
  token,
  outDir,
  workLogins = '',
  now = new Date(),
  fetch = globalThis.fetch,
}: Options) {
  const profile = await fetchProfile(token, now, fetch);
  const work: Profile['work'] = [];
  for (const [i, login] of parseLogins(workLogins).entries()) {
    work.push(await fetchWorkActivity(token, login, `work account ${i + 1}`, now, fetch));
  }
  await writeCards(renderCards(summarise({ ...profile, work })), outDir);
}

/** Logins ignore case, so a repeat in another case is still a repeat. */
function parseLogins(list: string): string[] {
  const logins = list.split(',').map((login) => login.trim().toLowerCase());
  return [...new Set(logins.filter(Boolean))];
}

export async function writeCards(cards: Record<string, string>, outDir: string) {
  await mkdir(outDir, { recursive: true });
  for (const [file, svg] of Object.entries(cards)) await writeFile(join(outDir, file), svg);
}
