// Gera index.html, a versão do painel que funciona sozinha (GitHub Pages).
// Usa o mesmo código de dashboard/index.html, com uma camada pequena que faz
// o papel do runtime do claude.ai: lê os arquivos de out/ e desenha a página.
// Uso: node build-site.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
let page = readFileSync(join(here, 'dashboard/index.html'), 'utf8');

// Tira o que só faz sentido no claude.ai
page = page.replace(/<meta name="dash-[^>]*>\n?/g, '');
// Mapas só tem dados de exemplo: fica fora do site
page = page.replace(/\s*<section class="r6-section" id="mapas">[\s\S]*?<\/section>\n/, '\n');
page = page.replace(/<span class="r6-sample">[\s\S]*?<\/span>/, '<span class="r6-sample">O rank vem da Arenyze quando ela informa; senão, é calculado pelo RP.</span>');
page = page.replace('com o app do Claude aberto.', 'enquanto o PC que roda a atualização estiver ligado.');

const [, style, body] = page.match(/^([\s\S]*?<\/style>)([\s\S]*)$/);

const SOURCES = {
  seasons: 'out/temporadas.json',
  sessoes: 'out/sessoes.json',
  operadores: 'out/operadores.json',
  partidas: 'out/partidas.json',
};

const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>R6 Siege Tracker</title>
<meta name="description" content="Estatísticas ranqueadas do squad no Rainbow Six Siege.">
<meta name="theme-color" content="#0a0b0d" media="(prefers-color-scheme: dark)">
<meta name="theme-color" content="#f5f5f7" media="(prefers-color-scheme: light)">
<style>
  /* Tokens que o runtime do claude.ai fornece, definidos aqui para o site.
     Cores do R6: preto tático, laranja do ataque, azul da defesa. */
  :root {
    --r6-orange: #ff8a1f; --r6-blue: #2e9bff;
    --color-bg: #0a0b0d; --color-panel: #141619; --color-panel-2: #1d2024;
    --color-fg: #f5f5f7; --color-fg-muted: #9a9ca3;
    --color-border-line: rgba(255, 255, 255, .08);
    --color-ok: #30d158; --color-warn: #ffd60a; --color-bad: #ff5a4f;
    --font-anthropic-sans: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", system-ui, "Segoe UI", Roboto, sans-serif;
    --font-display: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", system-ui, "Segoe UI", Roboto, sans-serif;
    --cds-font-size-caption: .8125rem; --cds-font-size-body: 1rem; --cds-font-size-heading: 1.125rem; --cds-font-size-title: 1.5rem;
    --cds-font-weight-medium: 600;
    --cds-gap-xs: .25rem; --cds-gap-sm: .5rem; --cds-gap-md: .75rem; --cds-gap-lg: 1.25rem; --cds-gap-xl: 2rem;
    --cds-pad-xs: .25rem; --cds-pad-sm: .5rem; --cds-pad-md: .75rem; --cds-pad-lg: 1.25rem; --cds-pad-xl: 1.5rem;
    --cds-radius: 10px; --radius-card: 20px;
    --cds-chart-muted: #4a4d55; --cds-chart-grid: rgba(255, 255, 255, .06); --cds-chart-axis: #3a3d44; --cds-chart-reference: #6b6e76;
    --cds-text-secondary: #9a9ca3; --cds-surface-popover: rgba(29, 32, 36, .82); --cds-border: rgba(255, 255, 255, .1);
    --cds-shadow-popover: 0 12px 32px rgba(0, 0, 0, .45);
    --shadow-card: 0 1px 0 rgba(255, 255, 255, .04) inset, 0 8px 24px rgba(0, 0, 0, .25);
    --material: rgba(10, 11, 13, .72); --material-edge: rgba(255, 255, 255, .06);
    --s1: var(--r6-orange); --s2: var(--r6-blue); --s3: #d9dce3; --s4: #ffd60a;
    color-scheme: dark;
  }
  @media (prefers-color-scheme: light) {
    :root {
      --r6-orange: #e06c00; --r6-blue: #0a72d6;
      --color-bg: #f5f5f7; --color-panel: #ffffff; --color-panel-2: #ececf0;
      --color-fg: #1d1d1f; --color-fg-muted: #6e6e73;
      --color-border-line: rgba(0, 0, 0, .08);
      --color-ok: #248a3d; --color-warn: #b25000; --color-bad: #d70015;
      --cds-chart-muted: #c7c7cc; --cds-chart-grid: rgba(0, 0, 0, .045); --cds-chart-axis: #d1d1d6; --cds-chart-reference: #8e8e93;
      --cds-text-secondary: #6e6e73; --cds-surface-popover: rgba(255, 255, 255, .82); --cds-border: rgba(0, 0, 0, .08);
      --cds-shadow-popover: 0 12px 32px rgba(0, 0, 0, .14);
      --shadow-card: 0 1px 2px rgba(0, 0, 0, .04), 0 8px 24px rgba(0, 0, 0, .05);
      --material: rgba(245, 245, 247, .72); --material-edge: rgba(0, 0, 0, .06);
      --s3: #5b5f68; --s4: #b28600;
      color-scheme: light;
    }
  }
  html { background: var(--color-bg); -webkit-text-size-adjust: 100%; }
  html, body { margin: 0; color: var(--color-fg); }
  body { background: var(--color-bg); font: var(--cds-font-size-body)/1.5 var(--font-anthropic-sans);
    -webkit-font-smoothing: antialiased; font-optical-sizing: auto; }
  @media (prefers-reduced-motion: no-preference) { html { scroll-behavior: smooth; } }

  /* Barra translúcida: o conteúdo passa por baixo */
  .site-nav { position: sticky; top: 0; z-index: 10; background: var(--material);
    -webkit-backdrop-filter: blur(20px) saturate(180%); backdrop-filter: blur(20px) saturate(180%);
    box-shadow: 0 1px 0 var(--material-edge); }
  .site-nav-in { max-width: 1200px; margin: 0 auto; display: flex; align-items: center; gap: 1.25rem; height: 3.25rem;
    padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); }
  .site-brand { display: inline-flex; align-items: center; gap: .5rem; font: 700 .9375rem/1 var(--font-display);
    letter-spacing: -.01em; color: var(--color-fg); text-decoration: none; white-space: nowrap; }
  .site-brand i { width: .625rem; height: .625rem; border-radius: 3px; background: var(--r6-orange);
    box-shadow: .75rem 0 0 var(--r6-blue); margin-right: .75rem; }
  .site-links { display: flex; gap: .25rem; overflow-x: auto; scrollbar-width: none; margin-left: auto;
    mask-image: linear-gradient(90deg, #000 85%, transparent); -webkit-mask-image: linear-gradient(90deg, #000 85%, transparent); }
  .site-links::-webkit-scrollbar { display: none; }
  .site-links a { flex: none; font-size: .8125rem; font-weight: 500; color: var(--color-fg-muted); text-decoration: none;
    padding: .375rem .75rem; border-radius: 999px; transition: color 150ms ease, background-color 150ms ease; }
  .site-links a:focus-visible { outline: 2px solid var(--r6-orange); outline-offset: 1px; }
  @media (min-width: 720px) { .site-links { mask-image: none; -webkit-mask-image: none; } }

  #dash-root { max-width: 1200px; margin: 0 auto; padding-block: 2.5rem 3.5rem;
    padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); }
  .dash-select { font: inherit; font-size: var(--cds-font-size-caption); font-weight: 500; color: var(--color-fg);
    background-color: var(--color-panel-2); border: 0; border-radius: var(--cds-radius);
    padding: .4375rem 2rem .4375rem .75rem; appearance: none; cursor: pointer;
    background-image: linear-gradient(45deg, transparent 50%, var(--color-fg-muted) 50%), linear-gradient(135deg, var(--color-fg-muted) 50%, transparent 50%);
    background-position: calc(100% - 16px) 55%, calc(100% - 11px) 55%; background-size: 5px 5px; background-repeat: no-repeat; }
  .dash-select:focus-visible { outline: 2px solid var(--r6-orange); outline-offset: 2px; }
  .dash-skeleton { position: relative; color: transparent !important; }
  .dash-skeleton::after { content: ""; position: absolute; inset: 0; border-radius: var(--cds-radius);
    background: var(--color-panel-2); }
  .dash-skeleton:empty { display: block; min-height: 1.6em; min-width: 4em; }
  .site-foot { margin-top: 2.5rem; font-size: var(--cds-font-size-caption); color: var(--color-fg-muted); }
  .site-foot a { color: inherit; text-underline-offset: 2px; }
</style>
${style.replace(/^\s*/, '')}
<style>
  /* Estilo do site por cima do CSS do painel: cartões, tipografia e toques no estilo Apple */
  .r6 { --r6-display: var(--font-display); gap: 1.25rem; }
  .r6 > header { padding: .5rem 0 1rem; }
  .r6-eyebrow { font-size: .75rem; font-weight: 600; letter-spacing: .08em; color: var(--r6-orange); }
  .r6-title { font-size: clamp(2.25rem, 6vw, 3.5rem); font-weight: 700; line-height: 1.05; letter-spacing: -.03em;
    text-transform: none; margin: .375rem 0 .875rem; }
  .r6-lede { font-size: 1.0625rem; line-height: 1.5; color: var(--color-fg-muted); letter-spacing: -.005em; }
  .r6-lede b { color: var(--color-fg); font-weight: 600; }
  .r6-sample { border: 0; background: var(--color-panel-2); border-radius: 999px; padding: .25rem .75rem; margin-top: .875rem; }
  .r6-bar-top { gap: .75rem; }

  .r6-kpis { grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: .75rem; }
  .r6-kpi { border: 0; border-radius: var(--radius-card); box-shadow: var(--shadow-card); padding: 1.25rem; gap: .25rem; }
  .r6-kpi-label { font-family: var(--font-anthropic-sans); font-size: .8125rem; font-weight: 500; letter-spacing: 0;
    text-transform: none; color: var(--color-fg-muted); }
  .r6-kpi-value { font-size: clamp(1.75rem, 4vw, 2.25rem); font-weight: 700; letter-spacing: -.025em; line-height: 1.1; margin: .125rem 0; }
  #kpi-rank .r6-kpi-value { color: var(--r6-orange); }

  .r6-section { background: var(--color-panel); border-radius: var(--radius-card); box-shadow: var(--shadow-card);
    padding: 1.5rem; gap: .75rem; scroll-margin-top: 4.5rem; }
  .r6 > header, .r6-kpis { scroll-margin-top: 4.5rem; }
  .r6-split { gap: 1.25rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr)); }
  .r6-h { font-size: 1.375rem; font-weight: 700; letter-spacing: -.02em; line-height: 1.2; text-transform: none; }
  .r6-note { font-size: .8125rem; line-height: 1.45; max-width: 70ch; }
  .r6-tag { border: 0; background: var(--color-panel-2); border-radius: 999px; padding: .125rem .5rem; font-size: .6875rem; letter-spacing: .01em; }
  .r6-chart text { font-family: var(--font-anthropic-sans); }

  /* Tooltip como material translúcido */
  .r6-tip { border: 1px solid var(--cds-border); border-radius: 12px; padding: .5rem .75rem; line-height: 1.45;
    -webkit-backdrop-filter: blur(24px) saturate(180%); backdrop-filter: blur(24px) saturate(180%); }

  /* Controle segmentado no estilo iOS */
  .r6-seg { border: 0; background: var(--color-panel-2); border-radius: 10px; padding: 2px; gap: 2px; }
  .r6-seg button { border-radius: 8px; padding: .3125rem .875rem; font-weight: 500;
    transition: background-color 200ms ease, color 200ms ease, box-shadow 200ms ease; }
  .r6-seg button[aria-pressed="true"] { background: var(--color-panel); color: var(--color-fg);
    box-shadow: 0 1px 3px rgba(0, 0, 0, .18), 0 0 0 .5px rgba(0, 0, 0, .06); }
  @media (prefers-color-scheme: dark) { .r6-seg button[aria-pressed="true"] { background: #3a3d44; } }

  .r6-btn { border: 0; border-radius: 999px; background: var(--color-panel-2); font-weight: 500; padding: .4375rem 1rem;
    transition: background-color 150ms ease; }
  .r6-btn:focus-visible, .r6-seg button:focus-visible { outline: 2px solid var(--r6-orange); outline-offset: 2px; }

  /* Resposta no toque: reage no pressionar, não no soltar */
  .r6-btn, .r6-seg button, .dash-select, .site-links a { -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
  .r6-btn:active, .r6-seg button:active, .site-links a:active { transform: scale(.97); transition: transform 100ms ease-out; }
  @media (hover: hover) {
    .r6-btn:hover { background: color-mix(in srgb, var(--color-panel-2) 80%, var(--color-fg)); }
    .site-links a:hover { color: var(--color-fg); background: var(--color-panel-2); }
  }

  .r6-table th { font-size: .75rem; font-weight: 500; padding: .5rem .625rem; border-bottom: 1px solid var(--color-border-line); }
  .r6-table td { padding: .625rem; border-bottom: 1px solid var(--color-border-line); }
  .r6-table tbody tr:last-child td { border-bottom: 0; }
  .r6-me td:first-child { font-weight: 500; }
  #squad .r6-me td { background: color-mix(in srgb, var(--r6-orange) 8%, transparent); }
  #squad .r6-me td:first-child { border-radius: 8px 0 0 8px; color: var(--r6-orange); font-weight: 600; }
  #squad .r6-me td:last-child { border-radius: 0 8px 8px 0; }
  .r6-side { border-radius: 50%; }
  .r6-pill { border: 0; padding: .125rem .625rem; font-size: .75rem; }
  .r6-pill.win { background: color-mix(in srgb, var(--color-ok) 16%, transparent); }
  .r6-pill.loss { background: color-mix(in srgb, var(--color-bad) 16%, transparent); }

  @media (max-width: 520px) {
    .r6-section { padding: 1.125rem; border-radius: 16px; }
    .r6-kpi { padding: 1rem; border-radius: 16px; }
  }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { transition-duration: 1ms !important; }
    .r6-btn:active, .r6-seg button:active, .site-links a:active { transform: none; }
  }
  @media (prefers-reduced-transparency: reduce) {
    .site-nav { background: var(--color-bg); -webkit-backdrop-filter: none; backdrop-filter: none; }
    .r6-tip { background: var(--color-panel); -webkit-backdrop-filter: none; backdrop-filter: none; }
  }
  @media (prefers-contrast: more) {
    :root { --color-border-line: var(--color-fg-muted); --color-fg-muted: var(--color-fg); }
    .r6-section, .r6-kpi { box-shadow: none; border: 1px solid var(--color-fg-muted); }
    .site-nav { background: var(--color-bg); box-shadow: 0 1px 0 var(--color-fg); }
  }
</style>
<script src="https://cdnjs.cloudflare.com/ajax/libs/d3/7.9.0/d3.min.js"></script>
</head>
<body>
<nav class="site-nav" aria-label="Seções">
  <div class="site-nav-in">
    <a class="site-brand" href="#topo"><i aria-hidden="true"></i>R6 Siege Tracker</a>
    <div class="site-links">
      <a href="#resumo">Resumo</a><a href="#squad">Squad</a><a href="#rp-temporadas">Temporadas</a><a href="#operadores">Operadores</a><a href="#sessoes">Sessões</a><a href="#partidas">Partidas</a>
    </div>
  </div>
</nav>
<div id="dash-root">
${body.replace(/<script>[\s\S]*$/, '').trim()}
<p class="site-foot">Dados da API da <a href="https://docs.arenyze.com/r6" rel="noopener">Arenyze</a>, gerados pelo <a href="https://github.com/jppaivasilva/r6-tracker" rel="noopener">r6-tracker</a>.</p>
</div>
<script>
  // Camada mínima no lugar do runtime do claude.ai: lê out/*.json e redesenha
  window.dash = (() => {
    const SRC = ${JSON.stringify(SOURCES)};
    const store = {}, calcs = {}, draws = {};
    let queued = false;
    const redraw = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; runDraws(); });
    };
    function load(id) {
      if (!SRC[id]) return;
      const prev = store[id];
      store[id] = prev && prev.status === 'ok' ? { ...prev, refreshing: true } : { status: 'loading', data: [] };
      fetch(SRC[id] + '?t=' + Date.now(), { cache: 'no-store' })
        .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then((d) => { store[id] = { status: 'ok', data: d }; redraw(); })
        .catch(() => { store[id] = { status: 'error', data: [] }; redraw(); });
    }
    function data(id) {
      const c = calcs[id];
      if (c) {
        const ins = c.inputs.map(data);
        if (ins.some((i) => i.status === 'error')) return { status: 'error', data: null };
        if (ins.some((i) => i.status !== 'ok')) return { status: 'loading', data: null };
        try { return { status: 'ok', data: c.fn(...ins.map((i) => i.data)) }; }
        catch (e) { console.error(id, e); return { status: 'error', data: null }; }
      }
      if (!store[id]) load(id);
      return store[id] || { status: 'missing', data: [] };
    }
    function runOne(name) {
      document.querySelectorAll('[data-draw="' + name + '"]').forEach((el) => {
        try { draws[name](el); } catch (e) { console.error(name, e); }
      });
    }
    function runDraws() { Object.keys(draws).forEach(runOne); }
    return {
      data,
      calc: (id, o) => { calcs[id] = o; },
      draw: (name, fn) => { if (fn) draws[name] = fn; else if (draws[name]) runOne(name); },
      colors: ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)'],
      refresh: (id) => load(id),
      onData: () => {},
      params: () => ({}), setParams: () => {}, setLink: () => {},
      start: () => { Object.keys(SRC).forEach(load); runDraws(); addEventListener('resize', redraw); },
    };
  })();
</script>
${(body.match(/<script>[\s\S]*$/) || [''])[0].trim()}
<script>dash.start();</script>
</body>
</html>
`;

writeFileSync(join(here, 'index.html'), html);
console.log('index.html gerado');
