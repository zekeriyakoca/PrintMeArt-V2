#!/usr/bin/env bash
# Empties the storefront's kept (server-rendered) pages on every pod, after a change that pages show
# (prices, product texts, images). Pages are kept for 24 hours otherwise; a deploy also starts with none kept.
#   scripts/flush-page-cache.sh                 all pages
#   scripts/flush-page-cache.sh /products/791-  one product, in every language
set -euo pipefail
export KUBECONFIG="${KUBECONFIG:-$HOME/.kube/ecommbone-k3s.yaml}"
match="${1:-}"
for pod in $(kubectl -n printmeart get pods -l app=storefront -o name); do
  printf '%s: ' "$pod"
  kubectl -n printmeart exec "$pod" -- node -e "
    fetch('http://127.0.0.1:' + (process.env.PORT || 4000) + '/internal/page-cache/flush?match=' + encodeURIComponent(process.argv[1]), { method: 'POST' })
      .then((r) => r.text()).then((t) => process.stdout.write(t))" "$match"
done
