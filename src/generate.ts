import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { renderCards } from './cards.ts';
import { fetchProfile } from './github.ts';
import { summarise } from './stats.ts';

type Options = { token: string; outDir: string; now?: Date; fetch?: typeof globalThis.fetch };

/** Fetches everything first, so a failure leaves the existing cards untouched. */
export async function generate({ token, outDir, now = new Date(), fetch = globalThis.fetch }: Options) {
  const profile = await fetchProfile(token, now, fetch);
  await writeCards(renderCards(summarise(profile)), outDir);
}

export async function writeCards(cards: Record<string, string>, outDir: string) {
  await mkdir(outDir, { recursive: true });
  for (const [file, svg] of Object.entries(cards)) await writeFile(join(outDir, file), svg);
}
