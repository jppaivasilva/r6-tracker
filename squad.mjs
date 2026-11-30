// Busca o perfil de cada jogador do squad na Arenyze e gera, em out/:
//   temporadas.json  uma linha por jogador e temporada ranqueada
//   historico.json   uma foto dos totais da temporada a cada vez que eles mudam
//   sessoes.json     o que mudou entre duas fotos seguidas (partidas, vitórias, RP)
//   operadores.json  operadores da temporada ranqueada mais recente de cada jogador
//   partidas.json    RP partida a partida, quando a Arenyze traz o histórico
// Uso: node squad.mjs
// Jogadores: R6_SQUAD no .env, nick:plataforma separados por vírgula. O primeiro é você.
//   R6_SQUAD=JP__PS:psn,VITOR_MN7:psn,XxChaves_Tx7:psn
// A última linha impressa é "MUDOU" ou "SEM MUDANÇAS".
import { readFileSync, writeFileSync, mkdirSync, statSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const env = {};
for (const line of readFileSync(join(here, '.env'), 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}
for (const k of ['R6_SQUAD', 'R6_FRIENDS_EVERY_H']) if (process.env[k]) env[k] = process.env[k];
if (!env.ARENYZE_KEY) throw new Error('Falta ARENYZE_KEY no .env');
const squad = (env.R6_SQUAD || `${env.R6_NAME}:${env.R6_PLATFORM}`)
  .split(',').map((s) => s.trim()).filter(Boolean)
  .map((s) => { const [name, platform = 'psn'] = s.split(':'); return { name, platform }; });

// Com que frequência buscar cada um: você a cada execução (30 min), os amigos a cada 6 h.
// Mantém o total abaixo das 2.000 chamadas por mês do plano gratuito.
// O perfil traz o histórico das temporadas e o RP partida a partida; muda pouco, então vai a cada 2 h.
// Os totais da temporada atual vêm do fullstats a cada execução (cache de 25 min).
const MAIN_MAX_AGE_MS = 2 * 60 * 60 * 1000 - 5 * 60 * 1000;
const FULLSTATS_MAX_AGE_MS = 25 * 60 * 1000;
const FRIEND_MAX_AGE_MS = (Number(env.R6_FRIENDS_EVERY_H) || 6) * 60 * 60 * 1000 - 5 * 60 * 1000;

const BASE = 'https://public-api.arenyze.com/r6/api';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MAX_WAIT_S = 120; // se a API pedir mais que isso, desiste e usa a última resposta salva
const DEADLINE = Date.now() + 6 * 60 * 1000; // depois de 6 min, para de tentar e grava o que tem

async function get(path, params, tries = 8) {
  const url = `${BASE}${path}?${new URLSearchParams(params)}`;
  for (let i = 1; ; i++) {
    const res = await fetch(url, { headers: { 'api-key': env.ARENYZE_KEY } });
    const body = await res.text();
    if (res.ok) return JSON.parse(body);
    if ((res.status === 503 || res.status === 429) && i < tries) {
      let wait = 30;
      try { wait = JSON.parse(body).retryAfter || wait; } catch {}
      if (wait > MAX_WAIT_S || Date.now() + wait * 1000 > DEADLINE) {
        throw new Error(`serviço ocupado e pediu ${wait}s de espera; pulando esta busca`);
      }
      console.log(`${params.nameOnPlatform}: serviço ocupado, tentando de novo em ${wait}s (${i}/${tries - 1})`);
      await sleep(wait * 1000);
      continue;
    }
    throw new Error(`${params.nameOnPlatform}: ${path} respondeu ${res.status}: ${body.slice(0, 300)}`);
  }
}

// Faixas de rank da ranqueada atual: cada rank cobre 500 RP, em 5 divisões de 100
const RANKS = ['Cobre', 'Bronze', 'Prata', 'Ouro', 'Platina', 'Esmeralda', 'Diamante'];
function rankName(rp) {
  if (rp >= 4500) return 'Campeão';
  if (rp < 1000) return 'Sem rank';
  const i = Math.floor((rp - 1000) / 500);
  const div = 5 - Math.floor(((rp - 1000) % 500) / 100);
  return `${RANKS[i]} ${div}`;
}

const raw = join(here, 'raw');
const out = join(here, 'out');
mkdirSync(raw, { recursive: true });
mkdirSync(out, { recursive: true });
const readJson = (f, dflt) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return dflt; } };
const writeRows = (f, rows) => writeFileSync(f, '[\n' + rows.map((r) => JSON.stringify(r)).join(',\n') + (rows.length ? '\n' : '') + ']\n');

const RANK_PT = { Copper: 'Cobre', Bronze: 'Bronze', Silver: 'Prata', Gold: 'Ouro', Platinum: 'Platina',
  Emerald: 'Esmeralda', Diamond: 'Diamante', Champion: 'Campeão', Champions: 'Campeão', Unranked: 'Sem rank' };
const ptRank = (r) => r.replace(/^[A-Za-z]+/, (w) => RANK_PT[w] ?? w);

// Temporada atual pelo /v2/fullstats, com cache próprio de 25 minutos
async function currentSeason(p, season) {
  if (!season) return null;
  const file = join(raw, `fullstats-${p.platform}-${p.name}-${season}.json`);
  let data;
  if (existsSync(file) && Date.now() - statSync(file).mtimeMs < FULLSTATS_MAX_AGE_MS) {
    data = readJson(file);
  } else {
    try {
      data = await get('/v2/fullstats', { nameOnPlatform: p.name, platformType: p.platform, seasonYear: season, modes: 'ranked' });
      writeFileSync(file, JSON.stringify(data, null, 2));
      console.log(`${p.name}: temporada atual ok`);
    } catch (e) {
      console.log(`${p.name}: temporada atual falhou (${e.message})`);
      data = readJson(file);
    }
  }
  const seg = (data?.fullStats?.data?.segments ?? []).find((x) => x.type === 'season'
    && x.attributes?.gamemode === 'pvp_ranked' && x.metadata?.rankType === 'rp');
  if (!seg) return null;
  return { ...seg, fetchedAt: data?.fullStats?._cache?.fetchedAt ?? new Date(statSync(file).mtimeMs).toISOString() };
}

const rows = [];
const failed = [];
const matchPoints = [];
for (const [idx, p] of squad.entries()) {
  const file = join(raw, `profile-${p.platform}-${p.name}.json`);
  const maxAge = idx === 0 ? MAIN_MAX_AGE_MS : FRIEND_MAX_AGE_MS;
  let data;
  if (existsSync(file) && Date.now() - statSync(file).mtimeMs < maxAge) {
    data = readJson(file);
    console.log(`${p.name}: usando resposta salva`);
  } else {
    try {
      data = await get('/v2/profile', { nameOnPlatform: p.name, platformType: p.platform });
      writeFileSync(file, JSON.stringify(data, null, 2));
      console.log(`${p.name}: ok`);
    } catch (e) {
      console.log(`${p.name}: falhou (${e.message})`);
      failed.push(p.name);
      data = readJson(file); // usa a última resposta boa, se houver
      if (!data) continue;
    }
  }
  const fetchedAt = data?.seasons?._cache?.fetchedAt ?? new Date(statSync(file).mtimeMs).toISOString();
  const segs = data?.seasons?.data?.segments ?? [];
  const ranked = segs.filter((s) => s.type === 'season'
    && s.attributes?.gamemode === 'pvp_ranked' && !s.attributes?.region
    && s.metadata?.rankType === 'rp');
  if (!ranked.length) { console.log(`${p.name}: nenhuma temporada ranqueada encontrada`); failed.push(p.name); continue; }
  ranked.sort((a, b) => a.attributes.season - b.attributes.season);
  for (const s of ranked) {
    const v = (k) => s.stats?.[k]?.value ?? null;
    const played = v('matchesPlayed') ?? 0;
    const rp = v('rankPoints');
    rows.push({
      player: data.player?.nameOnPlatform ?? p.name,
      season: s.metadata.shortName,
      season_name: s.metadata.seasonName ?? '',
      season_num: s.attributes.season,
      rp,
      max_rp: v('maxRankPoints'),
      rank: rp == null ? '' : rankName(rp),
      kd: v('kdRatio') == null ? null : Math.round(v('kdRatio') * 100) / 100,
      kills: v('kills'),
      deaths: v('deaths'),
      matches: played,
      wins: v('matchesWon'),
      winrate: played ? Math.round((v('matchesWon') / played) * 1000) / 10 : null,
      fetched_at: fetchedAt,
    });
  }

  // Totais da temporada atual pelo /v2/fullstats: o /v2/profile pode ficar preso
  // num cache antigo da Arenyze, e o fullstats vem atualizado na hora
  const player = data.player?.nameOnPlatform ?? p.name;
  const latest = rows.filter((r) => r.player === player).reduce((a, b) => (!a || b.season_num > a.season_num ? b : a), null);
  const fresh = await currentSeason(p, env.R6_CURRENT_SEASON || latest?.season);
  if (fresh) {
    const v = (k) => fresh.stats?.[k]?.value ?? null;
    const num = fresh.attributes?.season;
    let cur = rows.find((r) => r.player === player && r.season_num === num);
    if (!cur) {
      cur = { player, season: fresh.metadata?.shortName ?? '', season_name: fresh.metadata?.seasonName ?? '', season_num: num };
      rows.push(cur);
    }
    const played = v('matchesPlayed') ?? 0;
    Object.assign(cur, {
      rp: v('rankPoints'),
      max_rp: v('maxRankPoints'),
      kd: v('kdRatio') == null ? null : Math.round(v('kdRatio') * 100) / 100,
      kills: v('kills'),
      deaths: v('deaths'),
      matches: played,
      wins: v('matchesWon'),
      winrate: played ? Math.round((v('matchesWon') / played) * 1000) / 10 : null,
      fetched_at: fresh.fetchedAt,
    });
    cur.rank = cur.rp == null ? '' : rankName(cur.rp);
  }

  // Histórico de RP partida a partida (nem sempre vem preenchido pela Arenyze)
  const hist = (data?.history?.data?.history?.data ?? [])
    .map(([at, v]) => ({ at: new Date(at).toISOString(), rp: v?.value, rank: v?.metadata?.rank ?? '' }))
    .filter((h) => Number.isFinite(h.rp) && !Number.isNaN(Date.parse(h.at)));
  for (const h of hist) matchPoints.push({ player, ...h });
  // Corrige o rank da temporada atual com o nome oficial, quando o RP bate
  if (hist.length) {
    const newest = hist.reduce((a, b) => (b.at > a.at ? b : a));
    const cur = rows.filter((r) => r.player === player).reduce((a, b) => (b.season_num > a.season_num ? b : a));
    if (cur.rp === newest.rp && newest.rank) cur.rank = ptRank(newest.rank);
  }
}

// Operadores da temporada ranqueada mais recente de cada jogador, no máximo a cada 2 h
const OPS_MAX_AGE_MS = 2 * 60 * 60 * 1000 - 5 * 60 * 1000;
const SIDE = { Attacker: 'Ataque', Defender: 'Defesa' };
const opRows = [];
for (const p of squad) {
  const mine = rows.filter((r) => r.player.toLowerCase() === p.name.toLowerCase());
  if (!mine.length) continue;
  const season = mine.reduce((a, b) => (b.season_num > a.season_num ? b : a)).season;
  const file = join(raw, `operators-${p.platform}-${p.name}-${season}.json`);
  let data;
  if (existsSync(file) && Date.now() - statSync(file).mtimeMs < OPS_MAX_AGE_MS) {
    data = readJson(file);
  } else {
    try {
      data = await get('/v2/operators', { nameOnPlatform: p.name, platformType: p.platform, seasonYear: season, modes: 'ranked' });
      writeFileSync(file, JSON.stringify(data, null, 2));
      console.log(`${p.name}: operadores ok`);
    } catch (e) {
      console.log(`${p.name}: operadores falharam (${e.message})`);
      data = readJson(file);
      if (!data) continue;
    }
  }
  const list = data?.operators?.operators ?? (Array.isArray(data?.operators) ? data.operators : []);
  for (const o of list) {
    const rounds = Number(o.roundsPlayed) || 0;
    if (!rounds) continue;
    const kills = Number(o.kills) || 0, deaths = Number(o.deaths) || 0;
    opRows.push({
      player: mine[0].player, season, operator: o.operator, side: SIDE[o.side] ?? o.side,
      rounds, kills, deaths, kd: deaths ? Math.round((kills / deaths) * 100) / 100 : null,
    });
  }
}

// Fotos: guarda os totais da temporada mais recente de cada jogador quando eles mudam
const histFile = join(out, 'historico.json');
const hist = readJson(histFile, []);
const latest = new Map();
for (const r of rows) {
  const cur = latest.get(r.player);
  if (!cur || r.season_num > cur.season_num) latest.set(r.player, r);
}
for (const r of latest.values()) {
  const prev = [...hist].reverse().find((h) => h.player === r.player);
  const same = prev && prev.season_num === r.season_num && prev.matches === r.matches && prev.rp === r.rp;
  if (!same) hist.push({ at: r.fetched_at, player: r.player, season: r.season, season_num: r.season_num,
    matches: r.matches, wins: r.wins, rp: r.rp, kills: r.kills, deaths: r.deaths });
}

// Sessões: diferença entre fotos seguidas do mesmo jogador na mesma temporada
const sessions = [];
const byPlayer = new Map();
for (const h of hist) {
  const prev = byPlayer.get(h.player);
  byPlayer.set(h.player, h);
  if (!prev || prev.season_num !== h.season_num) continue;
  const m = h.matches - prev.matches;
  if (m <= 0) continue;
  const wins = h.wins - prev.wins;
  const k = h.kills - prev.kills, d = h.deaths - prev.deaths;
  sessions.push({
    id: `${h.player}@${h.at}`, at: h.at, since: prev.at, player: h.player, season: h.season,
    matches: m, wins, losses: m - wins, rp_delta: h.rp - prev.rp, rp: h.rp,
    kills: k, deaths: d, kd: d > 0 ? Math.round((k / d) * 100) / 100 : null,
  });
}
sessions.sort((a, b) => (a.at < b.at ? 1 : -1));

// Partidas: junta o histórico novo com o já salvo (a API só devolve as mais recentes)
// e calcula o RP ganho ou perdido em cada uma, comparando com a anterior do mesmo jogador
const partFile = join(out, 'partidas.json');
const pointsByKey = new Map();
for (const r of readJson(partFile, [])) pointsByKey.set(`${r.player}@${r.at}`, { player: r.player, at: r.at, rp: r.rp, rank: r.rank_en ?? '' });
for (const m of matchPoints) pointsByKey.set(`${m.player}@${m.at}`, m);
const matches = [];
const byP = new Map();
for (const m of pointsByKey.values()) { if (!byP.has(m.player)) byP.set(m.player, []); byP.get(m.player).push(m); }
for (const [player, list] of byP) {
  list.sort((a, b) => (a.at < b.at ? -1 : 1));
  list.forEach((m, i) => {
    const prev = list[i - 1];
    const delta = prev ? m.rp - prev.rp : null;
    // Uma diferença grande demais indica troca de temporada ou reset, não uma partida
    const valid = delta != null && Math.abs(delta) <= 100;
    matches.push({
      id: `${player}@${m.at}`, at: m.at, player, rp: m.rp,
      rp_delta: valid ? delta : null,
      result: !valid ? '' : delta > 0 ? 'Vitória' : delta < 0 ? 'Derrota' : 'Empate',
      rank: m.rank ? ptRank(m.rank) : rankName(m.rp), rank_en: m.rank,
    });
  });
}
matches.sort((a, b) => (a.at < b.at ? 1 : -1));
const partidas = matches.slice(0, 300);

const before = ['temporadas.json', 'sessoes.json', 'operadores.json', 'partidas.json'].map((f) => readJson(join(out, f), null));
const strip = (rs) => JSON.stringify((rs || []).map(({ fetched_at, ...r }) => r));
opRows.sort((a, b) => a.player.localeCompare(b.player) || b.rounds - a.rounds);
writeRows(join(out, 'temporadas.json'), rows);
writeRows(histFile, hist);
writeRows(join(out, 'sessoes.json'), sessions.slice(0, 60));
writeRows(join(out, 'operadores.json'), opRows);
writeRows(partFile, partidas);

console.log(`\n${rows.length} temporadas, ${hist.length} fotos, ${sessions.length} sessões, ${opRows.length} operadores, ${partidas.length} partidas`);
if (failed.length) console.log(`Sem resposta nova: ${failed.join(', ')}`);
const changed = !before[0] || strip(before[0]) !== strip(rows)
  || JSON.stringify(before[1]) !== JSON.stringify(sessions.slice(0, 60))
  || JSON.stringify(before[2]) !== JSON.stringify(opRows)
  || JSON.stringify(before[3]) !== JSON.stringify(partidas);
console.log(changed ? 'MUDOU' : 'SEM MUDANÇAS');
