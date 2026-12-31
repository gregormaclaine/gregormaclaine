import { generate } from './generate.ts';

const token = process.env.STATS_TOKEN;
if (!token) {
  console.error('Set STATS_TOKEN to a classic token with the repo and read:user scopes');
  process.exit(1);
}

try {
  await generate({ token, outDir: 'cards', workLogins: process.env.WORK_LOGINS });
  console.log('Wrote cards/');
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Failed');
  process.exitCode = 1;
}
