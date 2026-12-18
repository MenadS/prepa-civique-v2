#!/usr/bin/env bash
# Vide l'émulateur et recrée les comptes de test oa / jsk.
set -euo pipefail
AUTH=http://127.0.0.1:9099; FS=http://127.0.0.1:8080
curl -sf -X DELETE "$FS/emulator/v1/projects/demo-prepa/databases/(default)/documents" > /dev/null
curl -sf -X DELETE "$AUTH/emulator/v1/projects/demo-prepa/accounts" > /dev/null
for who in oa jsk; do
  curl -sf -H 'Content-Type: application/json' \
    -d "{\"email\":\"$who@joueurs.invalid\",\"password\":\"test-$who-2026\",\"returnSecureToken\":true}" \
    "$AUTH/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo" > /dev/null
done
