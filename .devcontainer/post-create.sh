#!/usr/bin/env bash
# Post-create setup script for the dev container

set -e

REPO_ROOT="/workspaces/stock-charts"

echo "🔧 Running post-create setup..."

# Remove Git LFS hooks if present (this repo doesn't use LFS)
echo "🔧 Removing Git LFS hooks (not used by this repo)..."
rm -f "${REPO_ROOT}/.git/hooks/pre-push" 2>/dev/null || true
rm -f "${REPO_ROOT}/.git/hooks/post-checkout" 2>/dev/null || true
rm -f "${REPO_ROOT}/.git/hooks/post-commit" 2>/dev/null || true
rm -f "${REPO_ROOT}/.git/hooks/post-merge" 2>/dev/null || true
if git lfs version &>/dev/null; then
  git lfs uninstall --local 2>/dev/null || true
fi

git config pull.rebase false

echo "🧩 Installing the .NET WebAssembly tools..."
sudo "$(command -v dotnet)" workload install wasm-tools || echo "  (install failed; re-run sudo \"\$(command -v dotnet)\" workload install wasm-tools)"

# Install Node dependencies
echo "📦 Installing Node dependencies..."
pnpm install --frozen-lockfile --loglevel=error --config.confirmModulesPurge=false

echo "🧰 Installing developer tools..."
bash scripts/setup-tools.sh || echo "  (developer tool setup incomplete; re-run bash scripts/setup-tools.sh)"

# cleanup
sudo apt-get autoremove --purge -y
