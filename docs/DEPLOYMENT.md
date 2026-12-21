# DEPLOYMENT.md

Version 1.0.1 · Derived from PRD v1.0.1 section M (and L.5, C.1 email). Target: **4 GB RAM and 60 GB disk allocated to this project on a shared 8 GB / 160 GB SSD Nodes VPS** that also hosts other websites. The PRD is authoritative.

Values marked `# ADJUST` depend on facts about the host that must be confirmed (CPU count, existing reverse proxy, disk layout).

## 1. Host preparation (once, by the host admin)

### 1.1 Aggregate resource cap with a systemd slice

`/etc/systemd/system/hsc.slice`:

```ini
[Unit]
Description=HSC EdTech project resource slice (4G RAM cap)

[Slice]
MemoryAccounting=yes
MemoryHigh=3800M
MemoryMax=4096M
MemorySwapMax=0
CPUAccounting=yes
CPUQuota=200%        # ADJUST: 50% of host vCPUs (200% = 2 cores on a 4-core host)
IOAccounting=yes
IOWeight=50
TasksMax=2048
```

```bash
sudo systemctl daemon-reload
sudo systemctl start hsc.slice
# Docker must use the systemd cgroup driver (default on cgroup v2 hosts):
docker info | grep -i "cgroup driver"   # expect: systemd
```

Every service in Compose sets `cgroup_parent: hsc.slice`. If the host cannot use slices, keep the per-container limits (their sum is ≤ 4 GB) and rely on alerts.

### 1.2 Dedicated 60 GB data volume

Preferred: an LVM logical volume. Fallback: a loop-mounted ext4 image.

```bash
# Fallback example (ADJUST if LVM or XFS project quotas are available)
sudo fallocate -l 60G /var/lib/hsc-volume.img
sudo mkfs.ext4 -m 1 /var/lib/hsc-volume.img
sudo mkdir -p /srv/hsc
echo '/var/lib/hsc-volume.img /srv/hsc ext4 loop,noatime 0 2' | sudo tee -a /etc/fstab
sudo mount /srv/hsc
sudo mkdir -p /srv/hsc/{pgdata,staging,env}
sudo chmod 700 /srv/hsc/env
```

PostgreSQL data, WAL and backup staging live under `/srv/hsc`, so they cannot exceed 60 GB. Docker images live in the shared `/var/lib/docker` and are bounded by pruning (section 6).

### 1.3 Reverse proxy

- **Option A (shared host Nginx exists):** add a server block proxying `hsc.example` to `127.0.0.1:3100`, with Cloudflare Origin Certificate and Cloudflare IP allow-list. The Compose `nginx` service is not started.
- **Option B (no shared proxy):** start the Compose `nginx` service (profile `ownproxy`), which binds 80/443.

## 2. docker-compose.yml (production)

```yaml
name: hsc

x-defaults: &defaults
  restart: unless-stopped
  cgroup_parent: hsc.slice
  logging:
    driver: json-file
    options: { max-size: "10m", max-file: "3" }
  ulimits:
    nofile: { soft: 65536, hard: 65536 }

services:
  db:
    <<: *defaults
    image: postgres:17
    command: ["postgres", "-c", "config_file=/etc/postgresql/postgresql.conf"]
    environment:
      POSTGRES_DB: hsc
      POSTGRES_USER: hsc_owner
      POSTGRES_PASSWORD_FILE: /run/secrets/pg_owner_password
    volumes:
      - /srv/hsc/pgdata:/var/lib/postgresql/data
      - ./postgres/postgresql.conf:/etc/postgresql/postgresql.conf:ro
    env_file: /srv/hsc/env/walg.env   # WAL-G settings so archive_command can push (PRD M.9)
    secrets: [pg_owner_password]
    shm_size: 256m
    mem_limit: 1280m
    memswap_limit: 1280m
    cpus: 1.5                     # ADJUST
    pids_limit: 256
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U hsc_owner -d hsc"]
      interval: 15s
      timeout: 5s
      retries: 5
    networks: [internal]

  web:
    <<: *defaults
    image: ghcr.io/OWNER/hsc-app:${IMAGE_TAG}
    command: ["node", "apps/web/server.js"]
    env_file: /srv/hsc/env/web.env
    environment:
      NODE_ENV: production
      NODE_OPTIONS: --max-old-space-size=512
      PORT: "3000"
      IMPORT_TMP_DIR: /srv/hsc/staging/imports # §2.5
    volumes:
      - /srv/hsc/staging/imports:/srv/hsc/staging/imports
    ports:
      - "127.0.0.1:3100:3000"     # host proxy (Option A) connects here
    tmpfs:
      - /tmp:size=64m
      - /app/apps/web/.next/cache:size=128m,uid=1001,gid=1001   # Next.js data cache (path and uid verified in P1-S1)
      - /app/apps/web/.next/server/route-cache:size=32m,uid=1001,gid=1001   # ISR regeneration writes here (found in P1-S1)
    read_only: true
    mem_limit: 768m
    memswap_limit: 768m
    cpus: 1.5                     # ADJUST
    pids_limit: 256
    stop_grace_period: 30s
    depends_on: { db: { condition: service_healthy }, worker: { condition: service_healthy } }   # §2.4: worker creates the pgboss schema
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:3000/api/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
      interval: 30s
      timeout: 5s
      retries: 3
    networks: [internal]

  worker:
    <<: *defaults
    image: ghcr.io/OWNER/hsc-app:${IMAGE_TAG}
    command: ["node", "apps/worker/dist/worker.js"]
    env_file: /srv/hsc/env/worker.env
    environment:
      NODE_ENV: production
      NODE_OPTIONS: --max-old-space-size=256
    tmpfs:
      - /tmp:size=256m
    read_only: true
    mem_limit: 384m
    memswap_limit: 384m
    cpus: 0.5
    pids_limit: 128
    stop_grace_period: 30s
    depends_on: { db: { condition: service_healthy } }
    networks: [internal]

  pdf-worker:
    <<: *defaults
    profiles: ["pdf"]             # Phase 3 only
    image: ghcr.io/OWNER/hsc-pdf-worker:${IMAGE_TAG}
    env_file: /srv/hsc/env/pdf-worker.env   # DATABASE_URL uses the pdf_worker role
    environment:
      NODE_OPTIONS: --max-old-space-size=256
      PDF_CONCURRENCY: "1"
      BROWSER_RECYCLE_JOBS: "50"
      BROWSER_RECYCLE_RSS_MB: "700"
      JOB_TIMEOUT_MS: "90000"
    tmpfs:
      - /tmp:size=256m
    shm_size: 256m
    mem_limit: 900m
    memswap_limit: 900m
    cpus: 1.0
    pids_limit: 256
    depends_on: { db: { condition: service_healthy } }
    networks: [internal]

  migrate:
    <<: *defaults
    profiles: ["deploy"]
    restart: "no"
    image: ghcr.io/OWNER/hsc-app:${IMAGE_TAG}
    command: ["sh", "-c", "pnpm --filter db migrate:deploy"]
    env_file: /srv/hsc/env/migrate.env
    mem_limit: 256m
    memswap_limit: 256m
    cpus: 0.5
    depends_on: { db: { condition: service_healthy } }
    networks: [internal]

  backup:
    <<: *defaults
    profiles: ["ops"]
    restart: "no"
    image: ghcr.io/OWNER/hsc-backup:${BACKUP_TAG}
    env_file:
      - /srv/hsc/env/walg.env         # same WAL-G settings as db; not duplicated
      - /srv/hsc/env/backup.env       # age public key, rclone R2 settings, backup role password
    volumes:
      - /srv/hsc/staging:/staging
    mem_limit: 256m
    memswap_limit: 256m
    cpus: 0.5
    depends_on: { db: { condition: service_healthy } }
    networks: [internal]

  nginx:
    <<: *defaults
    profiles: ["ownproxy"]        # Option B only
    image: nginx:1.27-alpine
    ports: ["80:80", "443:443"]
    volumes:
      - ./nginx/conf.d:/etc/nginx/conf.d:ro
      - /srv/hsc/env/certs:/etc/nginx/certs:ro
    mem_limit: 64m
    memswap_limit: 64m
    cpus: 0.25
    networks: [internal]

networks:
  internal: {}

secrets:
  pg_owner_password:
    file: /srv/hsc/env/pg_owner_password
```

### 2.1 Compose notes
- **Verified in P1-S1 (PRD R.4):** with `read_only: true`, ISR regeneration needs two writable paths in the standalone image: `/app/apps/web/.next/cache` and `/app/apps/web/.next/server/route-cache`. The Dockerfile creates both as uid 1001 mount points. With only the first mounted, regeneration logs `ENOENT … route-cache` and never persists.
- The `migrate` service runs the pinned Prisma CLI shipped in the app image: `node packages/db/node_modules/prisma/build/index.js migrate deploy --config packages/db/prisma.config.ts`.
- `db` runs `archive_mode = off` until P1-S9 adds the `wal-g` image; `backup` and `pdf-worker` services are added by P1-S9 and Phase 3.
- The PostgreSQL port is not published to the host. Admin access goes through `docker compose exec db psql` or an SSH tunnel.
- `web` and `worker` share one image (different entrypoints) to save disk.
- WAL archiving runs inside the `db` container (`archive_command` calls `wal-g wal-push`); the `db` image is `postgres:17` extended with the `wal-g` binary (`infra/postgres/Dockerfile`), built in CI. In the final file the `db` service's `image:` points at that built image (e.g. `ghcr.io/OWNER/hsc-db:${DB_TAG}`) instead of plain `postgres:17`.
- `walg.env` holds only WAL-G settings: `WALG_S3_PREFIX=s3://hsc-backups/wal`, `AWS_ENDPOINT=https://<account>.r2.cloudflarestorage.com`, `AWS_REGION=auto`, `AWS_S3_FORCE_PATH_STYLE=true`, `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` (backup-bucket-only R2 token), `WALG_LIBSODIUM_KEY`, `WALG_COMPRESSION_METHOD=brotli`. Owner root, `chmod 600`. Values are checked with `wal-g st ls` during the P1-S9 deploy check.
- The `web` root filesystem is read-only; the Next.js cache is the only writable app path (a 128 MB tmpfs counted inside the 768 MB limit). It empties on restart, which is acceptable: ISR pages regenerate on first request and Cloudflare keeps serving cached copies meanwhile.

### 2.2 Reverse proxy headers and Better Auth (PRD L.5)

Chain: Cloudflare → host Nginx (Option A) or Compose `nginx` (Option B) → `web:3000`. Only the proxy may set forwarding headers; it overwrites anything the client sent:

```nginx
# inside the location block that proxies to web
real_ip_header CF-Connecting-IP;              # with set_real_ip_from <Cloudflare ranges>
proxy_set_header Host              $host;
proxy_set_header X-Forwarded-Host  $host;
proxy_set_header X-Forwarded-Proto https;
proxy_set_header X-Forwarded-For   $remote_addr;   # the real client IP after real_ip, not appended
proxy_set_header X-Real-IP         $remote_addr;
```

The origin accepts connections only from Cloudflare IP ranges (Option A and B) and the `web` port is bound to `127.0.0.1`, so forwarding headers cannot be forged from outside. The app reads the client IP (rate limits, guest /24 ceiling) only from `X-Forwarded-For` as set above.

`web.env` (auth part):

| Variable | Value |
| --- | --- |
| `BETTER_AUTH_URL` | `https://<production domain>` (Better Auth `baseURL`) |
| `BETTER_AUTH_SECRET` | random 32+ bytes |
| `BETTER_AUTH_TRUSTED_ORIGINS` | `https://<production domain>` plus `https://www.<production domain>` if used (comma-separated; passed to `trustedOrigins`) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth client; authorized redirect URI `https://<production domain>/api/auth/callback/google` |

Verified in P1-S2 with a Google OAuth round trip behind the proxy (PRD R.4).

### 2.3 Transactional email (PRD C.1, I.4)

The provider is **open for the founder** (for example Resend, Brevo or Amazon SES). Whichever is chosen, it is called only by the worker's `email` queue and configured only through `worker.env`:

| Variable | Purpose |
| --- | --- |
| `EMAIL_PROVIDER` | provider adapter name |
| `EMAIL_API_KEY` (or `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`) | credentials, scoped to sending only |
| `EMAIL_FROM` | e.g. `"<brand> <no-reply@mail.<domain>>"` |
| `EMAIL_REPLY_TO` | support address |

DNS checklist (Cloudflare DNS), done before the first real email:

- [ ] Send from a subdomain such as `mail.<domain>` so the root domain's reputation is separate.
- [ ] **SPF:** one TXT record on the sending domain including the provider (`v=spf1 include:<provider> ~all`); never two SPF records.
- [ ] **DKIM:** the provider's CNAME/TXT selector records added and shown as verified in the provider dashboard.
- [ ] **DMARC:** `_dmarc.<domain>` TXT `v=DMARC1; p=none; rua=mailto:<reports address>` at launch; move to `p=quarantine` after two clean weeks of reports.
- [ ] Return-path / bounce domain set up if the provider offers it.
- [ ] Test mail to Gmail and Outlook shows SPF, DKIM and DMARC `pass` in the headers.
- [ ] Bounce and complaint webhooks (or polling) mark the address so the worker stops sending; failures > 5% in an hour alert (PRD M.12).

### 2.4 pg-boss schema ownership and start order (found in P1-S2)

- The **worker owns the `pgboss` schema and every queue**: it runs `boss.start()` (which migrates the schema) and `createQueue(...)` with the PRD M.7 limits (`retentionSeconds`, `deleteAfterSeconds`, `expireInSeconds`, `warningQueueSize`). The `web` service only **enqueues** (for example the `email` queue from Better Auth hooks), using `new PgBoss({ supervise: false, schedule: false, migrate: false })`. On a database where the worker has never started, `web` cannot send: the schema and queue do not exist.
- **Start order: `db` → `migrate` → `worker` → `web`.** The `web` service therefore has `depends_on: worker: condition: service_healthy`. This is reliable because the worker healthcheck reads the `SystemHealth` heartbeat, which the worker writes only after `boss.start()` has returned.
- **Deploy and rollback (§8):** run `migrate`, then restart `worker`, wait until it is healthy, then restart `web`. A new queue added in a release exists only after the new worker has started.
- **Database roles (`0007_roles`, §2.6):** `app_web` can `send()` and cannot create anything; `app_worker` owns `pgboss` and starts pg-boss with `createSchema: false`. Covered by `apps/worker/src/db-roles.int.test.ts`.

### 2.5 Import pipeline (P1-S6)

- **Upload path.** `POST /api/admin/imports` takes the file as the request body: JSON ≤ 20 MB, or a ZIP package of ≤ 20 MB JSON + ≤ 200 MB of images (each ≤ 2 MB), 230 MB in all. Nginx raises `client_max_body_size` to 230 MB for that one path only (`infra/nginx/conf.d/hsc.conf`). The app streams the body to a temp file, never holds it whole, and deletes the file in a `finally`. The route checks the session, then the `Origin` header against `BETTER_AUTH_URL` / `BETTER_AUTH_TRUSTED_ORIGINS` (it is a cookie-authenticated POST outside the server-action CSRF protection).
- **Temp space (intentional deviation from "temp files go to tmpfs").** The upload is streamed to a temp file under `IMPORT_TMP_DIR`, a directory on the 60 GB data volume, `/srv/hsc/staging/imports` (create it once, owner uid 1001; mounted into `web` only, see `infra/docker-compose.yml`). A 256 MB tmpfs would count against the 768 MB `web` limit, and the founder decided not to raise that limit. The route deletes each temp file in a `finally`; directories left by a crash are swept by the next upload once they are 6 hours old.
- **Image storage (P1-S9).** R2 in production, a directory in development (`ASSET_STORE_DIR`). Staging `imports/<batchId>/…`; the commit inserts `MediaAsset` rows and copies to `media/<2 hex>/<sha>.<ext>`; unreferenced `assets/original/` files go to `originals/…`. **Two buckets:** `R2_MEDIA_BUCKET` (only `media/`; the only one that may ever get a public domain) and `R2_PRIVATE_BUCKET` (`imports/`, `originals/`). Both `web.env` and `worker.env` need `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_MEDIA_BUCKET`, `R2_PRIVATE_BUCKET` (`R2_REGION` defaults to `auto`). The token is scoped to these two buckets with object read, write **and delete**; it is not the backup token. Production refuses to use a directory.
- **Public delivery** is not set up yet: `/media/…` is served by the app to staff only. Before Phase 2 makes it public, SVG responses need the same `Content-Security-Policy` the app route sends, because the server does not sanitize SVG (the content CLI does).
- **Clean-up** (worker, at start and every 6 hours): staged files of discarded, failed and rolled-back batches, and of committed batches after 30 days; staged files with no batch once 24 hours old. Library files with no `MediaAsset` row are only counted and logged, never deleted.
- **One set of buckets per environment.** Staging runs locally with Docker Compose (PRD M.14), not on the VPS, and uses its own two buckets and token. Never point it at the production buckets.
- **Queues** (created by the worker, §2.4): `import-validate` (standard; retry 1, expire 30 min, retention 1 h, delete after 24 h, warning at 10) and `import-write` (`singleton` policy; expire 1 h, retention 1 h, delete after 24 h, warning at 5). In pg-boss 12, `singleton` means one active job with any number queued: it never rejects. The limits PRD E.8 states (at most 3 waiting validations, one commit at a time) are therefore enforced in the database: the admission count in `createBatch` and the partial unique index `import_batch_one_committing`.
- **Worker bundle.** The worker imports the web import code through `tsconfig` paths (`@/*` → `../web/src/*`) and esbuild aliases, so it carries `@hsc/content-format`, `ajv`, `katex`, `markdown-it` and `sanitize-html`. One record is processed at a time and the payload is read once per job (≤ 20 MB), inside the worker's 384 MB budget.
- **Retention.** `ImportPayload` (the uploaded file) is deleted when a batch is discarded, rolled back, or committed with no failed rows. When rows failed, it is replaced by the small "failed rows" file behind the download button and stays until the batch is rolled back.

### 2.6 Database role passwords (P1-S9)

The `migrate` service connects as `hsc_owner`; `web` as `app_web`; `worker` as `app_worker`. The roles migration creates them without passwords, so set them once after the first `migrate` and before starting `worker`:

```bash
docker compose exec db psql -U hsc_owner -d hsc
hsc=# \password app_web
hsc=# \password app_worker
hsc=# \password backup
```

`\password` keeps the value out of shell history and server logs. Then put it in `web.env` / `worker.env` `DATABASE_URL`.

## 3. postgresql.conf (1,280 MB container)

```conf
listen_addresses = '*'
max_connections = 40
shared_buffers = 320MB
effective_cache_size = 768MB
work_mem = 8MB
maintenance_work_mem = 64MB
wal_compression = on
max_wal_size = 1GB
min_wal_size = 256MB
checkpoint_completion_target = 0.9
archive_mode = on
archive_command = 'wal-g wal-push %p'
archive_timeout = 300
random_page_cost = 1.1
effective_io_concurrency = 100
autovacuum_max_workers = 2
idle_in_transaction_session_timeout = 60s
log_min_duration_statement = 500ms
log_line_prefix = '%m [%p] %u@%d '
shared_preload_libraries = 'pg_stat_statements'
huge_pages = off
timezone = 'UTC'
```

**P1-S1 note:** Prisma 7 uses a driver adapter, so pool size is set in code (`createPrismaClient(url, max)`: web 10, worker 5), not by `connection_limit` in the URL. The values below are the intended pool sizes.

Prisma connection strings (legacy form): web `?connection_limit=10&pool_timeout=10`, worker `?connection_limit=5`, pdf-worker `?connection_limit=2`.

## 4. Memory budget check

| Phase | Running services | Sum of limits | Headroom in 4,096 MB |
| --- | --- | --- | --- |
| 1–2 (Option A) | db 1280 + web 768 + worker 384 | 2,432 MB | 1,664 MB (backup 256, migrate 256 fit) |
| 1–2 (Option B) | + nginx 64 | 2,496 MB | 1,600 MB |
| 3 (Option A) | + pdf-worker 900 | 3,332 MB | 764 MB (backup or migrate fit; not both at once with heavy load) |
| 3 (Option B) | + nginx 64 | 3,396 MB | 700 MB |

Page cache used by PostgreSQL counts toward the cgroup but is reclaimable; `MemoryHigh=3800M` makes the kernel reclaim before the hard cap.

## 5. Backups

Schedule (host systemd timers or cron; times Asia/Dhaka):

| Job | When | Command |
| --- | --- | --- |
| WAL push | continuous | `archive_command` in PostgreSQL |
| Base backup | Sun 03:30 | `docker compose exec -T db wal-g backup-push /var/lib/postgresql/data` (see departure 2) |
| Logical dump | daily 03:45 | `docker compose --profile ops run --rm backup /scripts/dump.sh` |
| Retention | by R2 | lifecycle rules only (departure 1) |
| Health record | after each job | script writes `SystemHealth` row via the app's internal endpoint |
| WAL archiver check | every minute | worker job reads `pg_stat_archiver`; any increase in `failed_count` alerts immediately; `pg_wal` > 1.5 GB alerts (see §7) |

**Approved departures (P1-S9; scripts arrive in PR B):**

1. **No `wal-g delete`.** The backup token cannot delete (PRD M.9), so R2 lifecycle rules expire objects. `WALG_S3_PREFIX=s3://hsc-backups/wal` puts both WAL (`wal/wal_005/`) and base backups (`wal/basebackups_005/`) under `wal/`: one rule on that prefix with a TTL of **at least 21 days**, the same for both. A weekly base is then never removed while the WAL after it is still needed, and the 14-day PITR window holds. The margin assumes weekly bases succeed: the "base backup older than 8 days" alert (PRD M.10) must be acted on, or the last base can expire.
2. **Base backup runs inside `db`** (`docker compose exec -T db wal-g backup-push …`), which already has `wal-g`, `walg.env` and `PGDATA`. `pgdata` is not mounted into `backup`, and the `backup` role needs no replication.
3. **Resource samples are piped into the worker container** by the host cron, instead of the internal web endpoint of §7, so nothing new is exposed.

`dump.sh` (outline):

```bash
set -euo pipefail
TS=$(date -u +%Y%m%dT%H%M%SZ)
F=/staging/hsc-$TS.dump.age
pg_dump -Fc -h db -U backup hsc | age -r "$AGE_PUBLIC_KEY" > "$F"
sha256sum "$F" | awk '{print $1}' > "$F.sha256"
rclone copyto "$F" "r2:hsc-backups/dumps/daily/$(basename "$F")"
rclone copyto "$F.sha256" "r2:hsc-backups/dumps/daily/$(basename "$F").sha256"
REMOTE=$(rclone cat "r2:hsc-backups/dumps/daily/$(basename "$F").sha256")
[ "$REMOTE" = "$(cat "$F.sha256")" ] && rclone size --json "r2:hsc-backups/dumps/daily/$(basename "$F")" >/dev/null
rm -f "$F" "$F.sha256"
```

Weekly and monthly copies: on Sundays copy to `dumps/weekly/`, on the 1st to `dumps/monthly/`; R2 lifecycle deletes `daily/` after 7 days, `weekly/` after 28 days, `monthly/` after 180 days.

**Keys:** the `age` private key and WAL-G encryption key are held offline by the founder (password manager + printed copy) and as GitHub Actions secrets for the restore test. They are never on the VPS except the public `age` key and the WAL-G key needed to push (WAL-G libsodium uses one key for both; store it in `walg.env` with `chmod 600`, which both `db` and `backup` read).

## 6. Disk hygiene

- Weekly: `docker image prune -af --filter "until=168h" --filter "label=org.hsc.project=true"` (all project images carry this label); keep the current and previous tags by pulling them before pruning.
- Never `docker system prune` on the shared host (it would affect other sites).
- Daily check script reports `/srv/hsc` usage, project image sizes and PostgreSQL database size; alerts at 70% and 85% of the 60 GB.

## 7. Monitoring

- **Resource sampler:** host cron every minute: `docker stats --no-stream --format '{{json .}}' $(docker ps -q --filter label=org.hsc.project=true)` | `docker compose exec -T worker node <sample script>`, which stores `ResourceSample` rows and raises alerts (departure 3, §5). Charts on Admin → System are Phase 2 (P2-S9).
- **OOM and restarts:** `docker events --filter event=oom --filter event=die` watched by a small systemd service that posts alerts.
- **External uptime check** on `https://<domain>/api/health` every minute.
- **WAL archiving:** the worker runs every minute

  ```sql
  SELECT archived_count, failed_count, last_failed_time, last_archived_time FROM pg_stat_archiver;
  SELECT sum(size) FROM pg_ls_waldir();   -- needs pg_monitor, granted to app_worker
  ```

  and stores the previous `failed_count`. Any increase raises an **immediate** alert (archiving failures make PostgreSQL keep WAL locally and can fill the 60 GB volume); a second alert fires when `pg_wal` exceeds 1.5 GB. Deploy check (P1-S9): point `walg.env` at a wrong bucket on staging, force `SELECT pg_switch_wal();`, and confirm the alert within 2 minutes.
- **Search reconciliation:** alert when the nightly `reconcile-question-search` job corrects rows two nights in a row.
- **Email:** alert when transactional email failures exceed 5% in an hour.
- **Alert channel:** a Telegram bot (founder decision, P1-S9); token and chat id from env.

## 8. Deploy and rollback

```bash
# on the VPS, in /opt/hsc
export IMAGE_TAG=<git-sha>
docker compose pull web worker
docker compose --profile deploy run --rm migrate
docker compose up -d web worker            # add pdf-worker with --profile pdf in Phase 3
docker compose ps                           # verify healthy
echo "$IMAGE_TAG" >> deploy-history.txt
```

Rollback:

```bash
export IMAGE_TAG=$(tail -n 2 deploy-history.txt | head -n 1)
docker compose up -d web worker
```

Migrations are expand/contract only, so rollback never needs a down-migration.

## 9. Restore runbook (RTO ≤ 4 hours)

1. Provision Docker on the target host; create the slice and `/srv/hsc` volume (sections 1.1–1.2).
2. Copy `infra/` and the env files from the founder's secure storage.
3. Start `db` with an empty data directory and `restore_command = 'wal-g wal-fetch %f %p'`; run `wal-g backup-fetch /var/lib/postgresql/data LATEST`; create `recovery.signal`; set `recovery_target_time` if a point in time is needed; start PostgreSQL and wait for recovery to finish.
4. If WAL-G restore fails: create an empty database and `pg_restore` the latest decrypted dump.
5. Run integrity queries (`scripts/verify-restore.sql`).
6. Start `web` and `worker`; switch Cloudflare DNS if the host changed.
7. Record the incident and timings.

## 10. Upgrade triggers

See PRD M.12. Recommend more resources only when a trigger persists for two weeks in the resource samples.

## Academic seed (P1-S3)

Reference data (HSC Science down to papers, and the exam bodies incl. `ALL_BOARDS`) is seeded by a worker script, not by a migration (rows need application-generated UUIDv7 ids, PRD D.1). It is **insert-only and idempotent**: re-running never overwrites an admin's rename, order or status change.

- Local: `pnpm db:seed-academic` (needs `DATABASE_URL`).
- Production: from the worker image, `node dist/scripts/seed-academic.js` with the same environment as the worker. Run it once after the first `migrate deploy`; it is safe to run again after any deploy.
- It prints `N created, M already present` and writes one `academic.seed` AuditLog row (null actor) only when something was created.
