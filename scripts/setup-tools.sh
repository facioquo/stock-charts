#!/usr/bin/env bash
# Installs the .NET local tools, ShellCheck, actionlint, and Playwright's Chromium. Node.js, pnpm,
# gh, and Go must already be installed. A failed step is reported, the rest continue, and the exit
# status is then non-zero.

set -uo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1

missing=0
report_install() { printf "   ✅ %s installed.\n" "$1"; }
report_present() { printf "   ℹ️  %s already installed.\n" "$1"; }
report_failed() { printf "   ❌ %s install failed.\n" "$1"; missing=$((missing + 1)); }

is_windows=false
case "${OS:-} $(uname -s 2>/dev/null || true)" in
  *Windows_NT* | *MINGW* | *MSYS* | *CYGWIN*) is_windows=true ;;
esac

# Root containers often lack sudo.
apt_run() {
  if [[ "$(id -u)" -eq 0 ]]; then apt-get "$@"; else sudo apt-get "$@"; fi
}

# Takes a brew formula, an apt package, and a winget id. An empty one means that manager has none.
apt_updated=false
try_install() {
  if ${is_windows}; then
    [[ -n "$3" ]] && winget install --id "$3" --exact --silent \
      --accept-package-agreements --accept-source-agreements > /dev/null
  elif command -v brew > /dev/null 2>&1; then
    [[ -n "$1" ]] && brew install "$1" > /dev/null
  elif command -v apt-get > /dev/null 2>&1; then
    ${apt_updated} || apt_run update -qq > /dev/null
    apt_updated=true
    [[ -n "$2" ]] && apt_run install -y -qq "$2" > /dev/null
  else
    return 1
  fi
}

# Takes a command, then try_install's arguments.
install() {
  if command -v "$1" > /dev/null 2>&1; then
    report_present "$1"
  elif try_install "$2" "$3" "$4"; then
    report_install "$1"
    ! ${is_windows} || printf "      Restart the terminal to pick up PATH.\n"
  else
    report_failed "$1"
  fi
}

# Built from main: released v1.7.12 hangs on a run: script over 64 KiB. Rebuilt each time to update.
install_actionlint() {
  local go
  go=$(command -v go || true)
  [[ -n "${go}" || ! -x /usr/local/go/bin/go ]] || go=/usr/local/go/bin/go
  if [[ -n "${go}" ]] && "${go}" install github.com/rhysd/actionlint/cmd/actionlint@main; then
    report_install "actionlint (main)"
    if ! command -v actionlint > /dev/null 2>&1; then
      printf "   ⚠️  actionlint is in Go's bin directory, which is not on PATH; add it.\n"
    elif grep -qE '^v?[0-9]+\.[0-9]+\.[0-9]+$' < <(actionlint -version 2> /dev/null); then
      printf "   ⚠️  %s comes first on PATH and is a release build; remove it.\n" "$(command -v actionlint)"
    fi
  else
    report_failed "actionlint (needs Go to build main)"
  fi
}

printf """
╔════════════════════════════════════╗
║  SETTING UP DEVELOPER TOOLS ...    ║
╚════════════════════════════════════╝
"""

if dotnet tool restore > /dev/null; then
  report_install ".NET local tools"
else
  report_failed ".NET local tools"
fi

install shellcheck shellcheck shellcheck koalaman.shellcheck

install_actionlint

if pnpm --filter @stock-charts/playwright-tests exec playwright install --only-shell chromium > /dev/null; then
  report_install "Playwright Chromium (headless shell)"
else
  report_failed "Playwright Chromium"
fi

if ((missing > 0)); then
  printf "\n%d step(s) failed; see the ❌ lines above.\n\n" "${missing}"
  exit 1
fi
printf """
╭────────────────────────────────────╮
   🚀 tool setup complete!
╰────────────────────────────────────╯

"""
