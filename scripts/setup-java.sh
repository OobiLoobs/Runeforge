#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -d .tools/jdtls/plugins ]]; then echo 'JDT LS already installed.'; exit 0; fi
if [[ $# -ne 1 ]]; then
  echo 'Download a milestone tar.gz from https://download.eclipse.org/jdtls/milestones/ and run:'
  echo 'npm run setup:java -- /path/to/jdt-language-server.tar.gz'
  exit 1
fi
mkdir -p .tools
stage=$(mktemp -d .tools/jdtls-stage.XXXXXX)
trap 'rm -rf "$stage"' EXIT
tar -xzf "$1" -C "$stage"
[[ -d "$stage/plugins" ]] || { echo 'Archive does not contain JDT LS plugins'; exit 1; }
[[ ! -e .tools/jdtls ]] || { echo 'Remove incomplete .tools/jdtls manually'; exit 1; }
mv "$stage" .tools/jdtls
echo 'JDT LS installed. Restart Runeforge.'
