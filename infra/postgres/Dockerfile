# postgres:17 plus the wal-g binary (PRD M.9, DEPLOYMENT §2.1). Built in CI only, never on the VPS.
# The base digest is shared with infra/backup/Dockerfile: change both together.
FROM postgres:17@sha256:1b1eb5b6a5814539681da4115da7c68dba070af277f94e0a771b05d3b2ff4b3a
LABEL org.hsc.project=true
ADD --chmod=755 --checksum=sha256:481204eec9ca4418be345eea39da8dc6ff9cbcb16c7c259294b50477dc62f377 \
    https://github.com/wal-g/wal-g/releases/download/v3.0.10/wal-g-pg-24.04-amd64 /usr/local/bin/wal-g
# wal-g talks to R2 over HTTPS; the postgres image ships no CA certificates of its own guarantee.
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
