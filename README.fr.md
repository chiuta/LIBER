[English](README.md) · [Română](README.ro.md) · [**Français**](README.fr.md) · [Italiano](README.it.md) · [Español](README.es.md) · [Português](README.pt.md) · [Deutsch](README.de.md) · [Magyar](README.hu.md)

# LIBER — où y a-t-il une place de parking libre *maintenant* ?

**Version : 1.0.0 · Dernière mise à jour : 29 décembre 2026**

LIBER est une carte communautaire du stationnement, avec un moyen expérimental d’indiquer aux autres conducteurs où une place est *probablement* libre. Elle couvre **la Roumanie, les autres pays de l’Espace économique européen et la Suisse**.

- Les emplacements des parkings viennent d’**OpenStreetMap**. Hors Roumanie, il y en a environ **2,56 millions**, actualisés chaque semaine (chiffres du 29 décembre 2026).
- Dans l'EEE et en Suisse, on peut aussi chercher une ville (GeoNames, CC BY 4.0), voir les zones de stationnement publiées par plus de 120 communes et, à quelques endroits, les places libres en direct avec l'heure de mesure.
- Pour la plupart (**environ 72 %** hors Roumanie), le **tarif est inconnu**. Les données sont partielles et non officielles : vérifiez les panneaux.
- **Les places libres en direct dépendent entièrement des signalements des utilisateurs.** Là où personne ne signale, il n’y a rien en direct.
- **Roumanie uniquement :** données par département, tronçons de rue payants, règles des secteurs de Bucarest et informations locales de paiement.
- L’Irlande du Nord est incluse (via l’extrait Irlande) ; les territoires français d’outre-mer ne le sont pas.

Le site publié n’accepte les signalements du réseau que dans la zone de la carte (un rectangle de 27° à 81° N et de 32° O à 35° E) ; votre propre serveur les accepte partout.

Elle se compose de deux parties qui fonctionnent aussi séparément :

- **`public/index.html`** — une application web progressive (PWA) en un seul
  fichier : une carte, trois grands boutons, un détecteur passif optionnel, huit
  langues, un panneau d'accessibilité, mise à jour automatique. Elle fonctionne
  hors ligne et sans aucun serveur (historique local uniquement), ou se connecte
  au serveur LIBER de votre choix.
- **`server/server.js`** — un serveur Node.js ≥ 24 **sans aucune dépendance**
  qui collecte des signalements anonymes, note chaque cellule de la carte,
  diffuse les mises à jour en direct par Server-Sent Events et conserve un
  historique hebdomadaire pour les prédictions.

Licence : **Apache-2.0**. Auteur : **Alexio**. Trade-free : pas de publicité,
pas de comptes, pas de pistage, pas de données à vendre.

---

## Le problème

Bucarest compte bien plus d’un million de voitures et beaucoup moins de places.
Les applications de stationnement servent surtout à **payer**. Certaines villes
montrent les places libres des parkings qu’elles gèrent (à barrière, par
exemple) ; pour la rue, l’information manque le plus souvent.

LIBER est d’abord une **carte libre du stationnement en Roumanie, dans l’EEE et en Suisse**, avec le
gratuit et le payant quand on le sait. Le signalement des places libres entre
conducteurs est une **expérience** : il ne fonctionne que là où assez de
conducteurs signalent, et un signalement anonyme isolé est « non confirmé ».

Le site publié n’a pas de serveur : ni confirmation, ni infirmation, ni réputation (réservées ci-dessous au serveur auto-hébergé) ; une cellule n’est colorée qu’à partir de deux signalements du réseau. Cela gêne la fraude sans l’empêcher.

## Comment ça marche

1. **Cellules.** La carte est découpée en une grille de cellules de `0,0005°` —
   environ **55 m nord–sud × 37 m est–ouest** à Bucarest, soit un petit côté de
   pâté de maisons ou 8 à 10 places en épi. LIBER ne stocke jamais de
   coordonnées exactes, seulement l'identifiant de cellule
   (`<indexLat>_<indexLon>`).
2. **Signalements actifs.** Trois boutons :
   - **Je pars** (`leaving`) — vous marchez vers la voiture ; la place se libère
     dans une minute ou deux.
   - **Place libre ici** (`free`) — vous voyez une place vide.
   - **Je me suis garé** (`taken`) — la place est maintenant occupée ;
     l'application retient aussi où vous avez laissé la voiture (« Où me
     suis-je garé ? »).
   Toute personne à proximité peut **confirmer** ou **infirmer** un signalement,
   ce qui alimente la réputation de son auteur.
3. **Détection passive (opt-in).** Si vous l'autorisez, l'application observe
   les mouvements du téléphone : conduite puis arrêt prolongé → *garé* ; arrêt
   prolongé puis éloignement à allure de marche → *place libérée*. Les
   signalements passifs sont envoyés avec `auto: true` et comptent 60 % d'un
   signalement manuel. Rien ne quitte le téléphone tant que vous n'activez pas
   l'option.
4. **Décroissance exponentielle.** Chaque signalement a un poids (`free` +1,
   `leaving` +0,7, `taken` −1, `confirm` +0,5, `deny` −0,5), multiplié par la
   réputation de l'auteur, et s'estompe selon `e^(−Δt/τ)` avec **τ = 5
   minutes**. Le *score en direct* d'une cellule est la somme de ses
   signalements en train de s'estomper : vert = probablement libre, rouge =
   probablement occupée, gris = pas de données récentes. Les événements de plus
   d'une heure sont oubliés.
5. **Historique hebdomadaire.** Chaque signalement incrémente aussi l'un des 168
   compartiments « heure de la semaine » (libre ou occupée) de la cellule, dans
   le fuseau `Europe/Bucharest`. Là où il n'y a pas de données en direct, la
   carte affiche la probabilité historique pour *cette heure de ce jour de la
   semaine* (estimation de Laplace), atténuée pour indiquer qu'il s'agit d'une
   prédiction et non d'une observation.
6. **Push en direct.** Les clients s'abonnent à `/api/stream` (SSE) pour la zone
   visible de la carte et reçoivent chaque nouveau signalement en quelques
   centaines de millisecondes.

## Confidentialité

- **Pas de comptes, pas de connexion, pas d'e-mail, pas de numéro de téléphone.**
- **Aucune coordonnée exacte n'est stockée.** Le serveur reçoit `lat/lon`, les
  convertit en identifiant de cellule et jette les coordonnées.
- Le client génère un identifiant d'appareil aléatoire, conservé uniquement sur
  le téléphone ; le serveur en garde un **hachage SHA-256 tronqué**, utilisé
  seulement pour la réputation et la suppression des doublons. Les IP servent à
  la limitation de débit, en mémoire, et ne sont jamais écrites sur disque.
- Les hachages d'appareils non vus depuis 90 jours sont supprimés. Les
  événements en direct sont supprimés après une heure. Ce qui reste est un
  histogramme hebdomadaire par cellule — c'est tout l'intérêt, et il ne contient
  aucune personne.
- La détection passive est **désactivée par défaut** et s'exécute entièrement
  sur le téléphone.
- La position « Où me suis-je garé ? » est stockée uniquement dans le stockage
  local du navigateur et n'est jamais envoyée.

## Démarrage rapide

### Lancer le serveur

```bash
git clone https://github.com/chiuta/LIBER.git
cd LIBER
npm start                # http://localhost:8787
```

C'est tout. Pas de `npm install` puisqu'il n'y a pas de dépendances. Nécessite
**Node.js 24 ou plus récent** (`node --version`).

### Mode démo (données simulées)

```bash
npm run demo             # LIBER_DEMO=1 — faux signalements autour de Piața Universității
```

Ouvrez <http://localhost:8787>, zoomez sur le centre de Bucarest et regardez les
cellules changer de couleur toutes les quelques secondes. N'utilisez jamais le
mode démo en production.

### Docker

```bash
docker build -t liber .
docker run -d --name liber -p 8787:8787 -v liber-data:/app/data liber
# ou
docker compose up -d
```

### systemd (serveur dédié)

Voir les commentaires en tête de [`deploy/liber.service`](deploy/liber.service),
[`deploy/liber.env.example`](deploy/liber.env.example) et le reverse proxy nginx
avec prise en charge SSE dans [`deploy/nginx.conf`](deploy/nginx.conf).
Sur YunoHost : [`deploy/yunohost-notes.md`](deploy/yunohost-notes.md) (en roumain).

### Seulement l'application, sans serveur

Ouvrez directement `public/index.html` ou installez-la depuis
<https://liber.fediverse.ro>. Sans serveur, elle fonctionne quand même : les
signalements restent locaux, l'historique hebdomadaire se construit dans le
navigateur, et vous pourrez la pointer plus tard vers n'importe quel serveur
depuis le panneau des réglages.

## Variables d'environnement

| Variable          | Défaut             | Signification                                                     |
|-------------------|--------------------|-------------------------------------------------------------------|
| `PORT`            | `8787`             | Port TCP                                                          |
| `HOST`            | `0.0.0.0`          | Adresse d'écoute (`127.0.0.1` derrière un reverse proxy)          |
| `LIBER_DATA`      | `<repo>/data`      | Répertoire de `liber-data.json`                                   |
| `LIBER_PUBLIC`    | `<repo>/public`    | Répertoire de l'application statique                              |
| `LIBER_CELL_DEG`  | `0.0005`           | Taille de cellule en degrés                                       |
| `LIBER_TAU`       | `300`              | Constante de décroissance τ, en secondes                          |
| `LIBER_MAX_AGE`   | `3600`             | Secondes après lesquelles un événement en direct est oublié       |
| `LIBER_DEMO`      | non définie        | `1` = génère des signalements simulés autour de Piața Universității |
| `LIBER_TRUST_PROXY` | unset | `1` = `X-Forwarded-For` (reverse proxy) |

## API

Toutes les réponses sont en JSON avec `Access-Control-Allow-Origin: *`.
Référence complète avec exemples `curl` : [`docs/API.md`](docs/API.md).

| Méthode | Chemin                   | Rôle                                                                    |
|---------|--------------------------|-------------------------------------------------------------------------|
| GET     | `/`                      | L'application (`public/index.html`)                                     |
| GET     | `/api/version`           | `{ app, version, cellDeg, tau, demo }`                                  |
| GET     | `/api/cells?bbox=s,w,n,e`| Cellules du rectangle avec `score`, `n`, `last`, `pred`, `predN`        |
| GET     | `/api/cell/:id`          | Une cellule : résumé, limites, 30 derniers événements, historique 336   |
| POST    | `/api/report`            | `{ cell \| lat,lon, type, device?, auto? }` — type : `free`, `taken`, `leaving`, `confirm`, `deny` |
| GET     | `/api/stream?bbox=…`     | Server-Sent Events : `hello`, puis un `report` par nouveau signalement  |
| GET     | `/api/stats`             | Compteurs publics                                                       |
| GET     | `/api/export`            | Instantané anonyme de toutes les cellules avec historique (open data)   |
| GET     | `/health`                | `{ ok, cells, clients, uptime }`                                        |

Limites : 30 signalements par IP et par minute (HTTP 429), corps de requête de
16 Ko, surface du bbox ≤ 0,25 deg², un signalement identique du même appareil
dans la même cellule en moins de 20 s est ignoré (HTTP 202, `reason:
"duplicate"`).

## PWA / hors ligne

`public/` contient le manifeste web et un service worker : l'application
s'installe sur l'écran d'accueil (Android, iOS, bureau) et s'ouvre sans réseau.
Les tuiles de carte ont besoin d'une connexion ; tout le reste — l'historique,
la position de votre voiture, l'interface — est local. Au démarrage,
l'application vérifie `version.json` sur son origine et se recharge quand une
version plus récente est publiée (mise à jour automatique).

## Structure du projet

```
LIBER/
├── server/server.js          # tout le serveur, zéro dépendance
├── public/index.html         # toute l'application, un seul fichier
├── public/manifest.webmanifest, sw.js
├── deploy/                   # systemd, nginx, notes YunoHost
├── docs/API.md, ARCHITECTURE.md, ARHITECTURA.md
├── .github/workflows/ci.yml  # Ubuntu 26.04 + Node 24 : tests, smoke, Docker, Pages
├── Dockerfile, docker-compose.yml
└── README*.md (8 langues), LICENSE, NOTICE, CHANGELOG.md
```

## Feuille de route

- **Capteurs et caméras municipaux.** Un importateur pour les flux d'occupation
  des parkings à barrière de la ville et des arrondissements et, là où ils
  existent, des capteurs de bordure — le même `/api/report` avec un `device` de
  confiance.
- **Import de données ouvertes.** Charger la liste officielle des zones de
  stationnement public payant (zones à lignes bleues, tarifs, applications
  d'arrondissement) comme couche de référence, pour savoir *comment* payer une
  fois garé.
- **Fédération.** Plusieurs serveurs LIBER (un par ville, un par communauté)
  échangeant des résumés de cellules, afin qu'une seule application les affiche
  tous.
- **Widgets natifs.** Widgets d'écran d'accueil Android et iOS montrant les
  cellules probablement libres les plus proches, alimentés par la même API.
- **Agrégation par tronçon de rue.** Regrouper les cellules le long d'une rue
  pour une vue d'ensemble plus lisible en dézoomant.

Idées et pull requests bienvenus.

## Licence

Apache License 2.0 — voir [`LICENSE`](LICENSE) et [`NOTICE`](NOTICE).
Carte : © contributeurs OpenStreetMap (ODbL). Bibliothèque de carte : Leaflet (BSD-2-Clause).

## Auteur

**Alexio** — fait partie de la collection *fără frontiere* / trade-free
d'applications en un seul fichier sur <https://chiuta.ro>.

Si LIBER vous a épargné un tour de pâté de maisons : <https://buymeacoffee.com/echo.of.the.strings>
