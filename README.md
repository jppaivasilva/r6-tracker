# R6 Siege Tracker

Scripts que buscam as estatísticas ranqueadas do squad no Rainbow Six Siege, pela API da [Arenyze](https://docs.arenyze.com/r6), e geram os arquivos do dashboard **R6 Siege Tracker**.

## O que tem aqui

| Arquivo | Para que serve |
|---|---|
| `squad.mjs` | Busca o perfil e os operadores de cada jogador do squad e gera os arquivos em `out/`. É o script principal. |
| `fetch.mjs` | Busca um jogador e salva as respostas brutas em `raw/`. Útil para ver o que a API devolve. |
| `.env.example` | Modelo da configuração. Copie para `.env`. |
| `out/` | Arquivos que vão para o dashboard (veja abaixo). |
| `dashboard/index.html` | A página do dashboard no claude.ai. |
| `build-site.mjs`, `index.html` | O gerador e a versão do painel para o GitHub Pages. |

Arquivos gerados em `out/`:

- `temporadas.json`: uma linha por jogador e temporada ranqueada, com RP, rank, K/D, partidas e vitórias.
- `historico.json`: uma foto dos totais da temporada a cada vez que eles mudam. É a partir dele que saem as sessões.
- `sessoes.json`: o que mudou entre duas fotos seguidas (partidas, vitórias, RP).
- `operadores.json`: rounds, abates, mortes e K/D por operador na temporada mais recente.
- `partidas.json`: o RP depois de cada partida ranqueada, do histórico que a Arenyze traz no perfil. Vitória ou derrota é deduzida pelo RP. A API só devolve as partidas mais recentes, então o script junta com as já salvas. Esse histórico nem sempre vem preenchido.

## Site

O painel também está publicado no GitHub Pages: **https://jppaivasilva.github.io/r6-tracker/**

- `index.html` é gerado por `build-site.mjs` a partir de `dashboard/index.html`. Ele lê os arquivos de `out/` direto do repositório, então cada push da tarefa agendada atualiza o site sozinho (o GitHub leva um ou dois minutos para publicar).
- Mudou a página em `dashboard/index.html`? Rode `node build-site.mjs` e faça commit do `index.html` junto.
- A seção Mapas fica fora do site, porque só tem dados de exemplo.
- O repositório é público: qualquer pessoa vê o código e as estatísticas do squad. A chave da API fica no `.env`, que nunca vai para o git.

## Instalar em um PC novo

1. Instale o Node.js 18 ou mais novo. No Ubuntu:

   ```bash
   sudo apt install nodejs npm
   ```

2. Clone o repositório e entre na pasta.
3. Crie a configuração e preencha:

   ```bash
   cp .env.example .env
   ```

   - `ARENYZE_KEY`: sua chave, criada em [arenyze.com/profile#developer](https://arenyze.com/profile#developer). O plano gratuito dá 2.000 chamadas por mês.
   - `R6_SQUAD`: os jogadores no formato `nick:plataforma`, separados por vírgula. O primeiro é você. Plataformas: `uplay` (PC), `psn`, `xbl`.

   O `.env` nunca vai para o git.

4. Rode:

   ```bash
   node squad.mjs
   ```

   A última linha diz `MUDOU` ou `SEM MUDANÇAS`.

## Atualizar o dashboard

O dashboard não busca dados sozinho: a página não pode chamar a Arenyze. Os arquivos de `out/` precisam ser enviados para ele pelo Claude, que faz isso de duas formas:

- **Na hora:** peça ao Claude para rodar `squad.mjs` e enviar os arquivos para o dashboard.
- **Automático:** uma tarefa agendada no app do Claude ("Atualizar R6 Siege Tracker") roda a cada 30 minutos, das 22h às 2h30. Quando os dados mudam, ela envia os arquivos para o dashboard e faz commit e push da pasta `out/` neste repositório. Ela fica salva só no PC onde foi criada e só roda com o app aberto.

Nos outros PCs, `git pull` traz os dados mais recentes, inclusive o histórico das sessões.

## Cuidados

- **Um PC atualizando por vez.** O `out/historico.json` é a base das sessões. Se dois PCs rodarem a tarefa agendada, cada um monta um histórico diferente e os dois brigam no git. Deixe a tarefa ativa em um PC só. Nos outros, dê `git pull` antes de rodar e `git push` depois.
- **Cota da API.** Cada execução gasta uma chamada por jogador, mais uma de operadores a cada 2 horas. Chamadas que falham por sobrecarga não contam.
- **Sobrecarga.** A Arenyze às vezes responde 503 (`STATS_UPSTREAM_THROTTLED`). O script espera e tenta de novo; se não der, usa a última resposta salva.
- **Histórico de partidas parado.** Se as partidas de alguém não aparecem, o histórico dele na Arenyze pode estar parado (marcado como desatualizado, com atualização na fila). Abrir o perfil do jogador no site r6.arenyze.com destravou a fila em 29/11/2026: uns 10 minutos depois, o histórico veio atualizado.
- **Sem mapas e armas.** A Arenyze não tem estatísticas de mapa nem de arma por jogador.
- **Rank.** Quando o histórico de partidas vem preenchido, o rank é o nome oficial informado pela Arenyze. Senão, é calculado pelo RP, com 500 RP por rank e 100 por divisão.
