# pg_dump 17, wal-g, age and rclone for backups and restore checks (PRD M.2, M.9).
# Build context is the repository root: docker build -f infra/backup/Dockerfile .
# The base digest is shared with infra/postgres/Dockerfile: change both together.
FROM postgres:17@sha256:1b1eb5b6a5814539681da4115da7c68dba070af277f94e0a771b05d3b2ff4b3a AS fetch
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates unzip && rm -rf /var/lib/apt/lists/*
ADD --checksum=sha256:63d2f666efd5456eff86c956449ecb322f2b6eb6c5a5af4714ebb318650867cd \
    https://github.com/FiloSottile/age/releases/download/v1.4.0/age-v1.4.0-linux-amd64.tar.gz /tmp/age.tar.gz
ADD --checksum=sha256:76e009a1d5d9325eeec3f9e0f6140c48f7b06a8cc66cec4d8ce8f1024ffa6c31 \
    https://downloads.rclone.org/v1.76.1/rclone-v1.76.1-linux-amd64.zip /tmp/rclone.zip
RUN tar -xzf /tmp/age.tar.gz -C /tmp && unzip -q /tmp/rclone.zip -d /tmp \
 && mkdir /out && cp /tmp/age/age /tmp/age/age-keygen /tmp/rclone-*/rclone /out/

FROM postgres:17@sha256:1b1eb5b6a5814539681da4115da7c68dba070af277f94e0a771b05d3b2ff4b3a
LABEL org.hsc.project=true
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=fetch /out/ /usr/local/bin/
ADD --chmod=755 --checksum=sha256:481204eec9ca4418be345eea39da8dc6ff9cbcb16c7c259294b50477dc62f377 \
    https://github.com/wal-g/wal-g/releases/download/v3.0.10/wal-g-pg-24.04-amd64 /usr/local/bin/wal-g
COPY --chmod=755 infra/backup/scripts/ /scripts/
COPY scripts/verify-restore.sql scripts/restore-roles.sql /scripts/
# No database server here: scripts are the entry points.
ENTRYPOINT []
CMD ["/scripts/dump.sh"]
