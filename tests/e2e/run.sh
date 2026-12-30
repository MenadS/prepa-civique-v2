#!/usr/bin/env bash
# Tests de bout en bout à deux joueurs (OA sur un iPhone simulé, JSK sur un Android simulé),
# contre les émulateurs Firebase locaux : rien n'est envoyé au vrai projet.
#
# Prérequis : Java 21+ (25+ pour firebase-tools 16), Playwright avec Chromium
#   (npm i -g playwright && npx playwright install chromium).
# Dans un premier terminal :   npm run emulators
# Dans un second terminal  :   npm run test:e2e            (ou : npm run test:e2e -- daily)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/tests/e2e/out"
mkdir -p "$OUT/shots"
AUTH=http://127.0.0.1:9099
FS=http://127.0.0.1:8080
curl -sf "$AUTH/" > /dev/null || { echo "Émulateurs absents : lancer « npm run emulators » d'abord."; exit 1; }

# Base vide et comptes de test (mots de passe propres à l'émulateur).
curl -sf -X DELETE "$FS/emulator/v1/projects/demo-prepa/databases/(default)/documents" > /dev/null
curl -sf -X DELETE "$AUTH/emulator/v1/projects/demo-prepa/accounts" > /dev/null
for who in oa jsk; do
  curl -sf -H 'Content-Type: application/json' \
    -d "{\"email\":\"$who@joueurs.invalid\",\"password\":\"test-$who-2026\",\"returnSecureToken\":true}" \
    "$AUTH/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo" > /dev/null
done

# Version de l'application branchée sur les émulateurs.
(cd "$ROOT" && VITE_FIREBASE_EMULATOR=127.0.0.1 npx vite build --outDir "$OUT/dist" --emptyOutDir > /dev/null)

cd "$ROOT/tests/e2e"
FILTER="${1:-}"
status=0
if [ -z "$FILTER" ]; then
  node battle.cjs "$OUT/dist" "$OUT/shots" || status=1
  node more.cjs "$OUT/dist" "$OUT/shots" || status=1
  node regress.cjs "$OUT/dist" "$OUT/shots" || status=1
  node games21.cjs "$OUT/dist" "$OUT/shots" || status=1
  # 3.0 « Réviser ensemble » (révision, réponse commune, un seul écran, progression, examens, jeux coopératifs)
  bash ./reset.sh && node v3.cjs "$OUT/dist" "$OUT/shots" || status=1
  # 3.2 « Mises en situation » (accueil, rubriques, série corrigée, règle à retenir, sources)
  node situations.cjs "$OUT/dist" "$OUT/shots" chromium || status=1
  # 3.3 Mises en situation à deux (rubriques, séance à deux, progression, Quiz Battle, préréglages)
  bash ./reset.sh && node duosit.cjs "$OUT/dist" "$OUT/shots" || status=1
  # Moteur de Safari (WebKitGTK) si disponible : apt install webkit2gtk-driver xvfb
  if command -v WebKitWebDriver > /dev/null && command -v xvfb-run > /dev/null; then
    bash ./reset.sh && xvfb-run -a node duo-webkit.cjs "$OUT/dist" "$OUT/shots" chromium || status=1
    bash ./reset.sh && xvfb-run -a node duo-webkit.cjs "$OUT/dist" "$OUT/shots" webkit || status=1
    bash ./reset.sh && xvfb-run -a node v3-webkit.cjs "$OUT/dist" "$OUT/shots" chromium 300 || status=1
    bash ./reset.sh && xvfb-run -a node v3-webkit.cjs "$OUT/dist" "$OUT/shots" webkit || status=1
    xvfb-run -a node situations.cjs "$OUT/dist" "$OUT/shots" webkit || status=1
    bash ./reset.sh && xvfb-run -a node duosit-webkit.cjs "$OUT/dist" "$OUT/shots" chromium || status=1
    bash ./reset.sh && xvfb-run -a node duosit-webkit.cjs "$OUT/dist" "$OUT/shots" webkit || status=1
  else
    echo "(WebKit absent : test Safari/iPhone ignoré)"
  fi
else
  node more.cjs "$OUT/dist" "$OUT/shots" "$FILTER" || status=1
fi
exit $status
