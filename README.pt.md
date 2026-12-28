[English](README.md) · [Română](README.ro.md) · [Français](README.fr.md) · [Italiano](README.it.md) · [Español](README.es.md) · [**Português**](README.pt.md) · [Deutsch](README.de.md) · [Magyar](README.hu.md)

# LIBER — onde há um lugar de estacionamento livre *agora*?

**Versão: 1.0.0 · Última atualização: 29 de dezembro de 2026**

O LIBER é um mapa comunitário do estacionamento, com uma forma experimental de avisar outros condutores de onde há *provavelmente* um lugar livre. Abrange **a Roménia, os outros países do Espaço Económico Europeu e a Suíça**.

- As localizações dos parques vêm do **OpenStreetMap**. Fora da Roménia são cerca de **2,56 milhões**, atualizadas semanalmente (números de 29 de dezembro de 2026).
- No EEE e na Suíça também pode procurar cidades (GeoNames, CC BY 4.0), ver as zonas de estacionamento publicadas por mais de 120 municípios e, em alguns locais, os lugares livres em tempo real com a hora da medição.
- Na maioria (**cerca de 72%** fora da Roménia) o **tarifário é desconhecido**. Os dados são parciais e não oficiais: veja a sinalização.
- **Os lugares livres em tempo real dependem totalmente dos avisos dos utilizadores.** Onde ninguém avisa, não há nada em direto.
- **Apenas para a Roménia:** dados por distrito, troços de rua pagos, regras dos setores de Bucareste e informações locais de pagamento.
- A Irlanda do Norte está incluída (através do extrato da Irlanda); os territórios ultramarinos franceses não.

O site publicado só aceita avisos da rede dentro da zona do mapa (um retângulo de 27° a 81° N e de 32° O a 35° E); um servidor próprio aceita-os em qualquer lugar.

É composta por duas partes que também funcionam sozinhas:

- **`public/index.html`** — uma aplicação web progressiva (PWA) num único
  ficheiro: um mapa, três botões grandes, um detetor passivo opcional, oito
  línguas, um painel de acessibilidade, atualização automática. Funciona offline
  e sem qualquer servidor (apenas histórico local), ou liga-se a um servidor
  LIBER à sua escolha.
- **`server/server.js`** — um servidor Node.js ≥ 24 **sem dependências** que
  recolhe avisos anónimos, pontua cada célula do mapa, envia atualizações em
  direto por Server-Sent Events e guarda um histórico semanal para previsões.

Licença: **Apache-2.0**. Autor: **Alexio**. Trade-free: sem anúncios, sem
contas, sem rastreio, sem dados à venda.

---

## O problema

Bucareste tem bem mais de um milhão de carros e muito menos lugares. As
aplicações de estacionamento servem sobretudo para **pagar**. Algumas cidades
mostram os lugares livres dos parques que gerem (por exemplo, com cancela); na
rua a informação costuma faltar.

O LIBER é antes de mais um **mapa livre do estacionamento na Roménia, no EEE e na Suíça**, com
grátis e pago quando se sabe. Os avisos de lugares livres entre condutores são
uma **experiência**: só funcionam onde há condutores suficientes, e um único
aviso anónimo aparece “por confirmar”.

O site publicado não tem servidor: não há confirmação, desmentido nem reputação (descritos abaixo só para o servidor próprio); uma célula só se colore a partir de dois avisos da rede. Dificulta os falsos, não os impede.

## Como funciona

1. **Células.** O mapa é dividido numa grelha de células de `0,0005°` — cerca de
   **55 m norte–sul × 37 m este–oeste** em Bucareste, ou seja, um lado curto de
   quarteirão ou 8–10 lugares em fila. O LIBER nunca guarda coordenadas exatas,
   apenas o id da célula (`<índiceLat>_<índiceLon>`).
2. **Avisos ativos.** Três botões:
   - **Vou sair** (`leaving`) — está a caminhar para o carro; o lugar liberta-se
     dentro de um ou dois minutos.
   - **Lugar livre aqui** (`free`) — vê um lugar vazio.
   - **Estacionei** (`taken`) — o lugar está agora ocupado; a aplicação também
     memoriza onde deixou o carro («Onde estacionei?»).
   Qualquer pessoa por perto pode **confirmar** ou **desmentir** um aviso, o que
   alimenta a reputação de quem o enviou.
3. **Deteção passiva (opt-in).** Se o permitir, a aplicação observa o movimento
   do telemóvel: condução e depois paragem prolongada → *estacionado*; paragem
   prolongada e depois afastamento a passo de peão → *lugar libertado*. Os
   avisos passivos são enviados com `auto: true` e valem 60 % de um aviso
   manual. Nada sai do telemóvel enquanto não ativar a opção.
4. **Decaimento exponencial.** Cada aviso tem um peso (`free` +1, `leaving`
   +0,7, `taken` −1, `confirm` +0,5, `deny` −0,5), multiplicado pela reputação
   do autor, e desvanece-se segundo `e^(−Δt/τ)` com **τ = 5 minutos**. A
   *pontuação em direto* de uma célula é a soma dos seus avisos em
   desvanecimento: verde = provavelmente livre, vermelho = provavelmente
   ocupada, cinzento = sem dados recentes. Os eventos com mais de uma hora são
   esquecidos.
5. **Histórico semanal.** Cada aviso incrementa também um dos 168 compartimentos
   «hora da semana» (livre ou ocupado) da célula, no fuso `Europe/Bucharest`.
   Onde não há dados em direto, o mapa mostra a probabilidade histórica para
   *esta hora deste dia da semana* (estimativa de Laplace), esbatida para
   indicar que é uma previsão e não uma observação.
6. **Push em direto.** Os clientes subscrevem `/api/stream` (SSE) para a área
   visível do mapa e recebem cada novo aviso em poucas centenas de
   milissegundos.

## Privacidade

- **Sem contas, sem login, sem e-mail, sem número de telemóvel.**
- **Não são guardadas coordenadas exatas.** O servidor recebe `lat/lon`,
  converte-as num id de célula e descarta as coordenadas.
- O cliente gera um id de dispositivo aleatório, guardado apenas no telemóvel;
  o servidor conserva um **hash SHA-256 truncado**, usado apenas para reputação
  e supressão de duplicados. Os IP servem para limitar a taxa, em memória, e
  nunca são escritos em disco.
- Os hashes de dispositivos não vistos há 90 dias são eliminados. Os eventos em
  direto são eliminados ao fim de uma hora. O que resta é um histograma semanal
  por célula — que é o objetivo, e não contém nenhuma pessoa.
- A deteção passiva está **desligada por defeito** e corre inteiramente no
  telemóvel.
- A posição «Onde estacionei?» é guardada apenas no armazenamento local do
  navegador e nunca é enviada.

## Início rápido

### Executar o servidor

```bash
git clone https://github.com/chiuta/LIBER.git
cd LIBER
npm start                # http://localhost:8787
```

É tudo. Não há `npm install` porque não há dependências. Requer **Node.js 24
ou mais recente** (`node --version`).

### Modo demo (dados simulados)

```bash
npm run demo             # LIBER_DEMO=1 — avisos falsos à volta de Piața Universității
```

Abra <http://localhost:8787>, aproxime o mapa do centro de Bucareste e veja as
células mudarem de cor a cada poucos segundos. Nunca use o modo demo em
produção.

### Docker

```bash
docker build -t liber .
docker run -d --name liber -p 8787:8787 -v liber-data:/app/data liber
# ou
docker compose up -d
```

### systemd (servidor próprio)

Veja os comentários no início de [`deploy/liber.service`](deploy/liber.service),
[`deploy/liber.env.example`](deploy/liber.env.example) e o proxy inverso nginx
com suporte SSE em [`deploy/nginx.conf`](deploy/nginx.conf).
No YunoHost: [`deploy/yunohost-notes.md`](deploy/yunohost-notes.md) (em romeno).

### Só a aplicação, sem servidor

Abra diretamente `public/index.html` ou instale-a a partir de
<https://liber.fediverse.ro>. Sem servidor funciona na mesma: os avisos ficam
locais, o histórico semanal constrói-se no navegador e mais tarde pode
apontá-la para qualquer servidor no painel de definições.

## Variáveis de ambiente

| Variável          | Predefinição       | Significado                                                       |
|-------------------|--------------------|-------------------------------------------------------------------|
| `PORT`            | `8787`             | Porta TCP                                                         |
| `HOST`            | `0.0.0.0`          | Endereço de escuta (`127.0.0.1` atrás de um proxy inverso)        |
| `LIBER_DATA`      | `<repo>/data`      | Pasta de `liber-data.json`                                        |
| `LIBER_PUBLIC`    | `<repo>/public`    | Pasta da aplicação estática                                       |
| `LIBER_CELL_DEG`  | `0.0005`           | Tamanho da célula em graus                                        |
| `LIBER_TAU`       | `300`              | Constante de decaimento τ, em segundos                            |
| `LIBER_MAX_AGE`   | `3600`             | Segundos após os quais um evento em direto é esquecido            |
| `LIBER_DEMO`      | não definida       | `1` = gera avisos simulados à volta de Piața Universității        |
| `LIBER_TRUST_PROXY` | unset | `1` = `X-Forwarded-For` (reverse proxy) |

## API

Todas as respostas são JSON com `Access-Control-Allow-Origin: *`. Referência
completa com exemplos `curl`: [`docs/API.md`](docs/API.md).

| Método | Caminho                  | Finalidade                                                              |
|--------|--------------------------|-------------------------------------------------------------------------|
| GET    | `/`                      | A aplicação (`public/index.html`)                                       |
| GET    | `/api/version`           | `{ app, version, cellDeg, tau, demo }`                                  |
| GET    | `/api/cells?bbox=s,w,n,e`| Células no retângulo com `score`, `n`, `last`, `pred`, `predN`          |
| GET    | `/api/cell/:id`          | Uma célula: resumo, limites, últimos 30 eventos, histórico de 336       |
| POST   | `/api/report`            | `{ cell \| lat,lon, type, device?, auto? }` — type: `free`, `taken`, `leaving`, `confirm`, `deny` |
| GET    | `/api/stream?bbox=…`     | Server-Sent Events: `hello`, depois um `report` por cada novo aviso     |
| GET    | `/api/stats`             | Contadores públicos                                                     |
| GET    | `/api/export`            | Instantâneo anónimo de todas as células com histórico (dados abertos)   |
| GET    | `/health`                | `{ ok, cells, clients, uptime }`                                        |

Limites: 30 avisos por IP por minuto (HTTP 429), corpo do pedido de 16 KB, área
do bbox ≤ 0,25 graus², um aviso idêntico do mesmo dispositivo na mesma célula
em menos de 20 s é ignorado (HTTP 202, `reason: "duplicate"`).

## PWA / offline

`public/` contém o manifesto web e um service worker, por isso a aplicação pode
ser instalada no ecrã inicial (Android, iOS, desktop) e abre sem rede. Os
mosaicos do mapa precisam de ligação; tudo o resto — histórico, posição do
carro, interface — é local. Ao arrancar, a aplicação verifica `version.json` na
sua origem e recarrega-se quando é publicada uma versão mais recente
(atualização automática).

## Estrutura do projeto

```
LIBER/
├── server/server.js          # todo o servidor, zero dependências
├── public/index.html         # toda a aplicação, um único ficheiro
├── public/manifest.webmanifest, sw.js
├── deploy/                   # systemd, nginx, notas YunoHost
├── docs/API.md, ARCHITECTURE.md, ARHITECTURA.md
├── .github/workflows/ci.yml  # Ubuntu 26.04 + Node 24: testes, smoke, Docker, Pages
├── Dockerfile, docker-compose.yml
└── README*.md (8 línguas), LICENSE, NOTICE, CHANGELOG.md
```

## Roteiro

- **Sensores e câmaras municipais.** Um importador para os fluxos de ocupação
  dos parques com cancela da câmara e dos setores e, onde existam, dos sensores
  de lancil — o mesmo `/api/report` com um `device` de confiança.
- **Importação de dados abertos.** Carregar a lista oficial das zonas de
  estacionamento público pago (zonas de linha azul, tarifas, aplicações de
  setor) como camada de referência, para saber *como* pagar depois de
  estacionar.
- **Federação.** Vários servidores LIBER (um por cidade, um por comunidade) a
  trocar resumos de células, para que uma única aplicação os mostre a todos.
- **Widgets nativos.** Widgets de ecrã inicial para Android e iOS com as células
  provavelmente livres mais próximas, alimentados pela mesma API.
- **Agregação por troço de rua.** Agrupar as células ao longo de uma rua para
  uma visão geral mais limpa ao afastar o zoom.

Ideias e pull requests são bem-vindos.

## Licença

Apache License 2.0 — ver [`LICENSE`](LICENSE) e [`NOTICE`](NOTICE).
Mapa: © colaboradores do OpenStreetMap (ODbL). Biblioteca de mapas: Leaflet (BSD-2-Clause).

## Autor

**Alexio** — parte da coleção *fără frontiere* / trade-free de aplicações num
único ficheiro em <https://chiuta.ro>.

Se o LIBER lhe poupou uma volta ao quarteirão: <https://buymeacoffee.com/echo.of.the.strings>
