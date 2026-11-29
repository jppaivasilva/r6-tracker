// Busca seus dados do R6 na API da Arenyze e salva as respostas em raw/.
// Uso: node fetch.mjs   (lê a configuração de .env nesta pasta)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

function loadEnv() {
  let text;
  try { text = readFileSync(join(here, '.env'), 'utf8'); }
  catch { throw new Error('Arquivo .env não encontrado. Copie .env.example para .env e preencha.'); }
  const env = {};
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return env;
}

const env = loadEnv();
// Variáveis passadas no comando têm prioridade: R6_NAME=X R6_PLATFORM=psn node fetch.mjs
for (const k of ['R6_NAME', 'R6_PLATFORM', 'R6_SEASON']) if (process.env[k]) env[k] = process.env[k];
for (const k of ['ARENYZE_KEY', 'R6_NAME', 'R6_PLATFORM']) {
  if (!env[k]) throw new Error(`Falta ${k} no .env`);
}
if (!['uplay', 'psn', 'xbl'].includes(env.R6_PLATFORM)) {
  throw new Error('R6_PLATFORM deve ser uplay (PC), psn ou xbl');
}
const season = env.R6_SEASON || 'Y11S3';
const BASE = 'https://public-api.arenyze.com/r6/api';
const who = { nameOnPlatform: env.R6_NAME, platformType: env.R6_PLATFORM };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(path, params, tries = 5) {
  const url = `${BASE}${path}?${new URLSearchParams(params)}`;
  for (let i = 1; ; i++) {
    const res = await fetch(url, { headers: { 'api-key': env.ARENYZE_KEY } });
    const body = await res.text();
    if (res.ok) return JSON.parse(body);
    if ((res.status === 503 || res.status === 429) && i < tries) {
      let wait = 30;
      try { wait = JSON.parse(body).retryAfter || wait; } catch {}
      console.log(`${path}: serviço ocupado (${res.status}), tentando de novo em ${wait}s (${i}/${tries - 1})`);
      await sleep(wait * 1000);
      continue;
    }
    throw new Error(`${path} respondeu ${res.status}: ${body.slice(0, 300)}`);
  }
}

const out = join(here, 'raw');
mkdirSync(out, { recursive: true });
const calls = {
  profile: ['/v2/profile', who],
  fullstats: ['/v2/fullstats', { ...who, seasonYear: season, modes: 'ranked' }],
  operators: ['/v2/operators', { ...who, seasonYear: season, modes: 'ranked' }],
};
for (const [name, [path, params]] of Object.entries(calls)) {
  const data = await get(path, params);
  writeFileSync(join(out, `${name}.json`), JSON.stringify(data, null, 2));
  console.log(`ok  raw/${name}.json`);
}
