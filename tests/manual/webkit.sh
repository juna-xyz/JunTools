#!/bin/sh
# Starts Playwright's WebKit on Fedora, for example:
#   PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 E2E_WEBKIT="$PWD/tests/manual/webkit.sh" npm run test:e2e
#
# Same as Playwright's own launcher, plus two libraries that only Ubuntu has: extract libicu74 and libjpeg-turbo8
# of Ubuntu 24.04 (compare the SHA-256 with the package index) into $LIBS. Nothing has to be installed.
LIBS="${WEBKIT_LIBS:-$HOME/.cache/juntools-webkit-libs}"
W=$(ls -d "$HOME"/.cache/ms-playwright/webkit-*/minibrowser-wpe | tail -1)
export WEBKIT_EXEC_PATH="$W/bin" WEBKIT_INJECTED_BUNDLE_PATH="$W/lib" WEBKIT_INSPECTOR_RESOURCES_PATH="$W/share"
export LD_LIBRARY_PATH="$W/lib:$W/sys/lib:$LIBS" WEBKIT_FORCE_COMPLEX_TEXT=1
exec "$W/bin/MiniBrowser" "$@"
