# Production env files

Templates for `/srv/hsc/env/` on the VPS. Fill them in **there**; never put real values in this folder.

```bash
# on the VPS, as root, with infra/ copied to /opt/hsc. -n never overwrites a file you already filled in.
install -d -m 700 /srv/hsc/env
for f in /opt/hsc/env/*.env.example; do
  cp -n "$f" "/srv/hsc/env/$(basename "${f%.example}")"
done
# The database owner password, also used in migrate.env (hex, so it is safe inside a URL).
[ -e /srv/hsc/env/pg_owner_password ] || openssl rand -hex 32 > /srv/hsc/env/pg_owner_password
chmod 600 /srv/hsc/env/*
```

Then edit each file and replace every `CHANGE_` value. DEPLOYMENT.md §2.6 and §5 say where each one comes from.
