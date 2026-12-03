#!/usr/bin/env bash
# Build arguments for the extra images when the shared image workflow rebuilds them for every
# platform (SCRUM-107). Prints "<local-tag> ARG=value" lines; the versions are the ones in
# node_modules, exactly as ci/container-test.sh passes them for the tested amd64 build.
set -euo pipefail
ver() { node -p "JSON.parse(require('fs').readFileSync('node_modules/$1/package.json','utf8')).version"; }
echo "picklemypaddle-site-smoke:test PW_VERSION=$(ver @playwright/test)"
echo "picklemypaddle-site-smoke:test AXE_VERSION=$(ver @axe-core/playwright)"
