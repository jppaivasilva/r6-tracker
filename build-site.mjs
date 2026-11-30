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
<style>
  /* Tokens que o runtime do claude.ai fornece, definidos aqui para o site */
  :root {
    --color-bg: #f6f7f9; --color-panel: #ffffff; --color-fg: #16181d; --color-fg-muted: #5d6470;
    --color-border-line: #dde1e7; --color-ok: #1d8a4e; --color-warn: #b7791f; --color-bad: #c4382f;
    --font-anthropic-sans: "Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    --cds-font-size-caption: 12px; --cds-font-size-body: 15px; --cds-font-size-heading: 18px; --cds-font-size-title: 24px;
    --cds-font-weight-medium: 600;
    --cds-gap-xs: 4px; --cds-gap-sm: 8px; --cds-gap-md: 12px; --cds-gap-lg: 20px; --cds-gap-xl: 32px;
    --cds-pad-xs: 4px; --cds-pad-sm: 8px; --cds-pad-md: 12px; --cds-pad-lg: 16px; --cds-pad-xl: 24px;
    --cds-radius: 8px;
    --cds-chart-muted: #b7bec9; --cds-chart-grid: #e6e9ee; --cds-chart-axis: #c7cdd6; --cds-chart-reference: #9aa3b0;
    --cds-text-secondary: #5d6470; --cds-surface-popover: #ffffff; --cds-border: #dde1e7;
    --cds-shadow-popover: 0 6px 24px rgba(15, 20, 30, .14);
    --s1: #3b6fd8; --s2: #d8792b; --s3: #2a9d8f; --s4: #9b5de5;
    color-scheme: light;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --color-bg: #0f1115; --color-panel: #171a20; --color-fg: #e8eaee; --color-fg-muted: #9aa2ae;
      --color-border-line: #2a2f38; --color-ok: #5cc98a; --color-warn: #e0b354; --color-bad: #ef7a70;
      --cds-chart-muted: #4a515d; --cds-chart-grid: #232831; --cds-chart-axis: #3a404b; --cds-chart-reference: #6b7380;
      --cds-text-secondary: #9aa2ae; --cds-surface-popover: #1d2128; --cds-border: #2f3540;
      --cds-shadow-popover: 0 6px 24px rgba(0, 0, 0, .5);
      --s1: #7aa2f7; --s2: #f0a35e; --s3: #5cc8b8; --s4: #c39bf0;
      color-scheme: dark;
    }
  }
  html, body { margin: 0; background: var(--color-bg); color: var(--color-fg); }
  body { font: var(--cds-font-size-body)/1.5 var(--font-anthropic-sans); }
  #dash-root { max-width: 1200px; margin: 0 auto;
    padding-block: 28px 48px;
    padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); }
  .dash-select { font: inherit; font-size: var(--cds-font-size-caption); color: var(--color-fg);
    background-color: var(--color-panel); border: 1px solid var(--color-border-line); border-radius: var(--cds-radius);
    padding: 5px 28px 5px 10px; appearance: none; cursor: pointer;
    background-image: linear-gradient(45deg, transparent 50%, var(--color-fg-muted) 50%), linear-gradient(135deg, var(--color-fg-muted) 50%, transparent 50%);
    background-position: calc(100% - 15px) 55%, calc(100% - 10px) 55%; background-size: 5px 5px; background-repeat: no-repeat; }
  .dash-select:focus-visible { outline: 2px solid var(--color-fg); outline-offset: 2px; }
  .dash-skeleton { position: relative; color: transparent !important; }
  .dash-skeleton::after { content: ""; position: absolute; inset: 0; border-radius: var(--cds-radius);
    background: var(--color-border-line); opacity: .6; }
  .dash-skeleton:empty { display: block; min-height: 1.6em; min-width: 4em; }
  .site-foot { margin-top: 40px; font-size: var(--cds-font-size-caption); color: var(--color-fg-muted); }
  .site-foot a { color: inherit; }
</style>
${style.replace(/^\s*/, '')}
<script src="https://cdnjs.cloudflare.com/ajax/libs/d3/7.9.0/d3.min.js"></script>
</head>
<body>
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
