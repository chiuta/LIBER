# LIBER pe YunoHost — instalare ca aplicație „custom” (nginx + systemd)

LIBER nu are (încă) un pachet oficial `liber_ynh`. Până atunci se instalează manual,
exact ca orice serviciu Node.js pus în spatele nginx-ului gestionat de YunoHost.
Pașii de mai jos au fost gândiți pentru YunoHost 12 pe Debian 12, dar sunt
identici pe orice Debian/Ubuntu cu nginx.

Presupuneri:

| Element             | Valoare folosită în exemplu             |
|---------------------|-----------------------------------------|
| Domeniu             | `liber.example.ro` (sau un subpath)     |
| Port intern         | `8787` (doar pe `127.0.0.1`)            |
| Cod sursă           | `/opt/liber`                            |
| Date persistente    | `/var/lib/liber/liber-data.json`        |
| Utilizator de sistem| `liber`                                 |

---

## 1. Node.js ≥ 24

YunoHost vine cu un helper (`ynh_nodejs_install`) folosit doar din pachete. Pentru
o instalare manuală, cel mai simplu este NodeSource:

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt-get install -y nodejs
node --version    # trebuie să fie v24.x sau mai nou
```

Alternativ, dacă ai deja `n` sau `nvm` pe server, instalează Node 24 cu ele și
ajustează `ExecStart` din unitatea systemd ca să indice binarul corect.

## 2. Utilizator, cod, date

```bash
sudo useradd --system --home /opt/liber --shell /usr/sbin/nologin liber
sudo git clone https://github.com/chiuta/LIBER.git /opt/liber
sudo chown -R liber:liber /opt/liber
sudo mkdir -p /var/lib/liber
sudo chown liber:liber /var/lib/liber
```

Nu există `npm install`: serverul folosește doar biblioteca standard Node.

## 3. Serviciul systemd

```bash
sudo cp /opt/liber/deploy/liber.env.example /etc/liber.env
sudo nano /etc/liber.env            # HOST=127.0.0.1, PORT=8787, LIBER_DATA=/var/lib/liber
sudo cp /opt/liber/deploy/liber.service /etc/systemd/system/liber.service
sudo systemctl daemon-reload
sudo systemctl enable --now liber
sudo systemctl status liber
curl -s http://127.0.0.1:8787/health
```

Înregistrează serviciul și în YunoHost, ca să apară în panoul de administrare
(Servicii) și în diagnostic:

```bash
sudo yunohost service add liber --description "LIBER — locuri de parcare libere" --log /var/log/syslog
```

## 4. Domeniu în YunoHost

Adaugă domeniul (sau folosește unul existent) din panoul de administrare sau:

```bash
sudo yunohost domain add liber.example.ro
sudo yunohost domain cert install liber.example.ro     # Let's Encrypt
```

YunoHost generează `/etc/nginx/conf.d/liber.example.ro.conf` și include automat
orice fișier din `/etc/nginx/conf.d/liber.example.ro.d/*.conf` în blocul `server`.
**Nu edita fișierul generat**, pune configurarea proprie în directorul `.d`.

## 5. Configurarea nginx (în interiorul blocului server generat de YunoHost)

```bash
sudo mkdir -p /etc/nginx/conf.d/liber.example.ro.d
sudo nano /etc/nginx/conf.d/liber.example.ro.d/liber.conf
```

Conținut (varianta „pe tot domeniul”):

```nginx
# SSE — fără buffering, conexiune lungă
location = /api/stream {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 1h;
    proxy_send_timeout 1h;
    chunked_transfer_encoding off;
    gzip off;
    add_header X-Accel-Buffering no;
    add_header Cache-Control no-store;
}

# restul (API JSON + aplicația statică)
location / {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 30s;
}
```

Dacă vrei LIBER pe un **subpath** (de ex. `https://example.ro/liber/`), folosește
`location /liber/api/stream` și `location /liber/` cu
`proxy_pass http://127.0.0.1:8787/;` (cu slash final, ca să se elimine prefixul).
Aplicația folosește căi relative, deci funcționează și așa.

Apoi:

```bash
sudo nginx -t && sudo systemctl reload nginx
```

## 6. Protecție SSOwat (portal YunoHost)

YunoHost pune implicit domeniile noi în spatele portalului SSO. LIBER trebuie să
fie **public** (altfel aplicația și SSE nu pot fi accesate de telefoane fără cont):

```bash
sudo yunohost app ssowatconf
```

și în `/etc/ssowat/conf.json.persistent` adaugă domeniul (sau subpath-ul) la
`permissions` → `custom_public_urls` / în versiunile vechi `unprotected_urls`:

```json
{
  "permissions": {
    "custom_public_urls": {
      "liber": ["liber.example.ro/"]
    }
  }
}
```

Apoi `sudo yunohost app ssowatconf` din nou. Verifică din exterior:

```bash
curl -sI https://liber.example.ro/health
curl -sN https://liber.example.ro/api/stream | head -n 3    # trebuie să vezi "ev":"hello"
```

## 7. Firewall

Portul 8787 **nu** trebuie deschis în firewall: serverul ascultă doar pe
`127.0.0.1`, iar nginx face proxy. Nu rula `yunohost firewall allow 8787`.

## 8. Actualizare

```bash
cd /opt/liber && sudo -u liber git pull
sudo systemctl restart liber
```

Datele din `/var/lib/liber` rămân neatinse. Serverul salvează datele la `SIGTERM`,
deci restart-ul este sigur.

## 9. Backup

Include în backup:

- `/var/lib/liber/liber-data.json` (celule, istoric, reputația dispozitivelor);
- `/etc/liber.env`;
- `/etc/nginx/conf.d/liber.example.ro.d/liber.conf`;
- `/etc/systemd/system/liber.service`.

Un hook simplu pentru `yunohost backup`:

```bash
sudo tee /etc/yunohost/hooks.d/backup/50-liber >/dev/null <<'EOF'
#!/bin/bash
ynh_backup "/var/lib/liber" "liber/data"
ynh_backup "/etc/liber.env" "liber/liber.env"
ynh_backup "/etc/systemd/system/liber.service" "liber/liber.service"
EOF
sudo chmod +x /etc/yunohost/hooks.d/backup/50-liber
```

## 10. Depanare

| Simptom                                   | Verifică                                                        |
|-------------------------------------------|-----------------------------------------------------------------|
| 502 Bad Gateway                            | `systemctl status liber`, `journalctl -u liber -n 50`           |
| Harta nu se actualizează live             | `proxy_buffering off` pe `/api/stream`; `curl -N` arată „hello”?|
| Pagina cere autentificare YunoHost        | SSOwat: domeniul nu este public (pasul 6)                       |
| Rapoartele dau 429                         | limita de 30/min/IP; în spatele NAT mai multe telefoane = un IP  |
| Datele dispar după restart                | `LIBER_DATA` indică un director scriibil de userul `liber`?      |
| Node prea vechi (`SyntaxError`, `node:`…)  | `node --version` ≥ 24; ajustează `ExecStart`                    |

## 11. Pachet YunoHost (viitor)

Un `liber_ynh` ar conține: `manifest.toml` (arg `domain`, `path`, `is_public`),
`conf/systemd.service` și `conf/nginx.conf` derivate din `deploy/`, și scripturile
`install/upgrade/remove/backup/restore` care fac exact pașii de mai sus cu helperii
`ynh_nodejs_install`, `ynh_add_nginx_config`, `ynh_add_systemd_config`.
Contribuțiile sunt binevenite.
