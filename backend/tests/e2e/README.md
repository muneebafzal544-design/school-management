# End-to-end write-route tests (throwaway database)

Never run against the live database: every script refuses unless DATABASE_URL points at `127.0.0.1:55432`.
Run all commands from `backend/`.

## One-time setup
```bash
export PW=choose-a-password
docker run -d --name school-ms-testdb -e POSTGRES_PASSWORD=$PW -p 127.0.0.1:55432:5432 postgres:16-alpine
docker exec school-ms-testdb psql -U postgres -c "CREATE DATABASE school_test_db"
export DATABASE_URL="postgresql://postgres:$PW@127.0.0.1:55432/school_test_db"
node tests/e2e/setup.js        # migrations + super admin + demo school "E2E" (admin / E2e-Pass-123)
docker exec school-ms-testdb psql -U postgres -c "CREATE DATABASE school_tpl TEMPLATE school_test_db"   # clean snapshot
```

## Each run
```bash
bash tests/e2e/reset.sh                 # back to the clean snapshot (server must be stopped)
node tests/e2e/server.js &              # port 5063, scheduler/mail/cloudinary off, rate limits off
node tests/e2e/workflow.js              # create/edit/delete + fee/payment workflows with assertions
bash tests/e2e/reset.sh                 # (restart server) then:
node tests/e2e/fuzz.js                  # every write route with an empty body: expects no 500, no hang
```
`node tests/e2e/getsweep.js` calls every GET route and expects no 500 (the 5 `/automation/*/run` routes answer 500 "CRON_SECRET not set" by design).

`fuzz.js` changes the admin credentials on purpose (reset-credentials routes), so reset between runs.
`routes.json` is the list of routes used by the fuzzer; regenerate it when routes are added.

## More checks
- `node tests/e2e/backup.js` — export, change data, restore, verify every table equals the backup; passwords kept; sequences ok.
- `node tests/e2e/ratelimit.js` — login/reset/export limits are shared between two server instances (Postgres store).
