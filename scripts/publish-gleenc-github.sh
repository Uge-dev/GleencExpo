#!/usr/bin/env bash
# Publish source only, preserving each target repository's existing history.
# Run interactively from a Mac terminal with GitHub access and authenticated Git.
set -euo pipefail
# Always print Git output in the terminal instead of opening less.
export GIT_PAGER=cat
export PAGER=cat
FRONTEND="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND="${GLEENC_BACKEND_DIR:-$HOME/Desktop/Gleenc-Review/Backend}"
die() { printf '%s\n' "$*" >&2; exit 1; }
case "${GLEENC_GITHUB_TRANSPORT:-https}" in
  https)
    FRONTEND_REPO=https://github.com/Uge-dev/GleencExpo.git
    BACKEND_REPO=https://github.com/Uge-dev/Gleenc-Backend.git
    ;;
  ssh)
    FRONTEND_REPO=ssh://git@ssh.github.com:443/Uge-dev/GleencExpo.git
    BACKEND_REPO=ssh://git@ssh.github.com:443/Uge-dev/Gleenc-Backend.git
    if [ -z "${GIT_SSH_COMMAND:-}" ]; then
      test -f "$HOME/.ssh/gleenc_github_ed25519" || die 'Create and register the Gleenc GitHub SSH key first.'
      export GIT_SSH_COMMAND="ssh -i \"$HOME/.ssh/gleenc_github_ed25519\" -o IdentitiesOnly=yes -o ConnectTimeout=15 -o ServerAliveInterval=15 -o ServerAliveCountMax=3"
    fi
    ;;
  api)
    FRONTEND_REPO=https://github.com/Uge-dev/GleencExpo.git
    BACKEND_REPO=https://github.com/Uge-dev/Gleenc-Backend.git
    command -v node >/dev/null || die 'Node.js is required for API publishing.'
    ;;
  *) die 'GLEENC_GITHUB_TRANSPORT must be https, ssh, or api.' ;;
esac
case "${1:-all}" in
  all) targets=(frontend backend) ;;
  --frontend-only|frontend) targets=(frontend) ;;
  --backend-only|backend) targets=(backend) ;;
  *) die 'Usage: bash scripts/publish-gleenc-github.sh [--frontend-only|--backend-only]' ;;
esac
command -v git >/dev/null || die 'Git is required.'
command -v rsync >/dev/null || die 'rsync is required.'
for repo in "${targets[@]}"; do
  if [ "$repo" = frontend ]; then
    test -f "$FRONTEND/src/features/live/product-delivery-picker.tsx" || die 'Frontend changes not found.'
  else
    test -f "$BACKEND/src/shared/data/nigeria-lgas.json" || die 'Apply the backend product/LGA patch first.'
    grep -q 'export function stateOnlyRestriction' "$BACKEND/src/shared/delivery-coverage.js" || die 'Apply backend-state-only-delivery.patch first.'
  fi
done
work=$(mktemp -d "${TMPDIR:-/tmp}/gleenc-github.XXXXXXXX")
preserve_snapshot=false
cleanup() {
  local status=$?
  if [ "$status" -ne 0 ] && [ "$preserve_snapshot" = true ]; then
    printf '\nThe sanitized publishing snapshot has been retained for retry at:\n%s\n' "$work" >&2
  else
    rm -rf "$work"
  fi
}
trap cleanup EXIT
git_network() {
  git -c http.version=HTTP/1.1 -c http.lowSpeedLimit=1 -c http.lowSpeedTime=60 "$@"
}
prepare_remote() {
  local url=$1 destination=$2 refs
  if [ "${GLEENC_GITHUB_TRANSPORT:-https}" = api ]; then
    echo 'Preparing a local source snapshot for the GitHub file API.'
    git init --initial-branch=main "$destination"
    git -C "$destination" remote add origin "$url"
    return
  fi
  printf 'Checking %s ...\n' "$url"
  refs=$(git_network ls-remote "$url") || die "Cannot access $url. Check GitHub authentication and your internet connection."
  if [ -z "$refs" ]; then
    echo 'Empty repository detected. Initializing a new source snapshot without cloning.'
    git init --initial-branch=main "$destination"
    git -C "$destination" remote add origin "$url"
  else
    echo 'Existing repository history detected. Cloning to preserve it.'
    git_network clone --progress --no-tags "$url" "$destination"
  fi
}
echo 'Preparing the selected repositories without modifying the original repositories.'
copy_source() {
  local source=$1 target=$2; shift 2
  local entry
  for entry in "$@"; do
    if [ -e "$source/$entry" ]; then
      rsync -a --exclude=.git --exclude=.DS_Store --exclude=node_modules --exclude=.expo --exclude=.env --exclude='.env.*' --exclude='*.jks' --exclude='*.keystore' --exclude='*.p8' --exclude='*.p12' --exclude='*.pem' --exclude='*.key' --exclude='*.mobileprovision' --exclude='*.sqlite*' --exclude='*.db' --exclude='*.zip' --exclude='*.apk' --exclude='*.aab' --exclude='*.ipa' --exclude='*.log' --exclude='*.local' --exclude='*.save' --exclude='*.bak' --exclude='*~' --exclude='.publish-check.*' --exclude=coverage --exclude=uploads --exclude=uploads-mobile-test --exclude=google-services.json --exclude=GoogleService-Info.plist "$source/$entry" "$target/"
    fi
  done
}
for repo in "${targets[@]}"; do
  if [ "$repo" = frontend ]; then
    prepare_remote "$FRONTEND_REPO" "$work/frontend"
    copy_source "$FRONTEND" "$work/frontend" src assets scripts test app.json eas.json package.json package-lock.json tsconfig.json global.css babel.config.js metro.config.js README.md LICENSE AGENTS.md .gitignore DELIVERY_TEST_CHECKLIST.md ONLINE_TEST_RELEASE.md
    mkdir -p "$work/frontend/deploy" "$work/frontend/patches"
    copy_source "$FRONTEND/deploy" "$work/frontend/deploy" render-backend
    copy_source "$FRONTEND/patches" "$work/frontend/patches" backend-release-capabilities.patch
  else
    prepare_remote "$BACKEND_REPO" "$work/backend"
    copy_source "$BACKEND" "$work/backend" src client test package.json package-lock.json README-SHARED-START-HERE.md .gitignore
    # Optional Docker configuration; existing Render runtime and data are unchanged.
    mkdir -p "$work/backend/deploy/render-test"
    copy_source "$FRONTEND/deploy/render-backend" "$work/backend/deploy/render-test" Dockerfile Dockerfile.dockerignore start-render.sh render-test.env.example README.md
    if grep -q 'maxResharePercent: 20,' "$work/backend/src/routes/shared/api.routes.js"; then
      (cd "$work/backend" && git apply --check "$FRONTEND/patches/backend-release-capabilities.patch" && git apply "$FRONTEND/patches/backend-release-capabilities.patch")
    fi
    grep -q 'maxResharePercent: MAX_MARKUP_BPS / 100,' "$work/backend/src/routes/shared/api.routes.js" || die 'Check the backend public markup capability before publishing.'
  fi
done
append_guard() {
  local file=$1
  cat >> "$file" <<'GUARD'

# Local secrets and artifacts (Gleenc deployment)
.env
.env.*
!.env.example
!.env.production.example
!.env.shared.example
*.jks
*.keystore
*.p8
*.p12
*.pem
*.key
*.mobileprovision
*.sqlite*
*.apk
*.aab
*.ipa
*.zip
.DS_Store
node_modules/
GUARD
}
for repo in "${targets[@]}"; do
  append_guard "$work/$repo/.gitignore"
  cd "$work/$repo"
  if ! git rev-parse --verify HEAD >/dev/null 2>&1; then git symbolic-ref HEAD refs/heads/main; fi
  git add -A
  # Never stage likely credential/production-data paths, even when a remote's
  # existing ignore rules are missing or incomplete.
  if git diff --cached --name-only --diff-filter=ACMR | grep -Ei '(^|/)(\.env($|\.)|node_modules/|uploads(-mobile-test)?/|.*\.(jks|keystore|p8|p12|pem|key|mobileprovision|sqlite[0-9]*|apk|aab|ipa|zip)$)' | grep -Ev '^(.*/)?\.env\.(example|production\.example|shared\.example)$'; then
    die 'Potential secret or generated file staged; review source before publishing.'
  fi
  echo
  echo "=== $repo: $(git remote get-url origin) ==="
  git diff --cached --stat
  git status --short
done
echo 'Review the staged file lists above. Existing remote files and history are preserved; no force push.'
printf 'Type PUBLISH to commit and push the selected project(s): '
read -r confirmed
[ "$confirmed" = PUBLISH ] || die 'Cancelled without pushing.'
if [ "${GLEENC_GITHUB_TRANSPORT:-https}" = api ]; then
  printf 'Paste your GitHub fine-grained token (input is hidden), then press Enter: '
  read -rs github_token
  printf '\n'
  [ -n "$github_token" ] || die 'Token was empty.'
fi
for repo in "${targets[@]}"; do
  cd "$work/$repo"
  if ! git diff --cached --quiet; then
    git commit -m "Update Gleenc guest access and product delivery coverage"
    preserve_snapshot=true
    printf '\nUploading %s to GitHub ...\n' "$repo"
    if [ "${GLEENC_GITHUB_TRANSPORT:-https}" = api ]; then
      remote_name=GleencExpo
      [ "$repo" != backend ] || remote_name=Gleenc-Backend
      printf '%s\n' "$github_token" | node "$FRONTEND/scripts/publish-github-api.mjs" "$work/$repo" "$remote_name"
      continue
    fi
    branch=$(git symbolic-ref --short HEAD)
    expected=$(git rev-parse HEAD)
    if ! git_network push --progress -u origin "HEAD:refs/heads/$branch"; then
      echo 'Push reported a disconnect or error. Checking whether GitHub received the commit.'
    fi
    actual=$(git_network ls-remote --heads origin "refs/heads/$branch" | awk '{print $1}') || die "Could not verify $repo upload. Check GitHub before retrying."
    [ "$actual" = "$expected" ] || die "$repo upload is not confirmed. Expected $expected, remote reports ${actual:-no commit}."
    printf 'Verified %s on GitHub: %s\n' "$repo" "$actual"
  else
    echo "$repo is already up to date."
  fi
done
unset github_token
printf 'Finished publishing the selected project(s).\n'
