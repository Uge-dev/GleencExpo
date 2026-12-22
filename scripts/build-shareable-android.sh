#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
command -v node >/dev/null || { echo 'Node.js is required.' >&2; exit 1; }
command -v curl >/dev/null || { echo 'curl is required.' >&2; exit 1; }
if [ "$#" -ne 1 ]; then
  echo "Usage: bash scripts/build-shareable-android.sh https://YOUR-RENDER-SERVICE.onrender.com" >&2
  exit 1
fi
origin=$(node --input-type=module -e '
  import net from "node:net";
  const u = new URL(process.argv[1]);
  if (u.protocol !== "https:" || u.username || u.password || u.search || u.hash || u.pathname !== "/" ||
      net.isIP(u.hostname.replace(/^\[|\]$/g, "")) || !u.hostname.includes(".") || /\.(local|localhost|internal)$/.test(u.hostname)) {
    console.error("Use the public HTTPS origin, without a path, credentials, or query.");
    process.exit(1);
  }
  console.log(u.origin);
' "$1")
echo "Checking $origin ..."
health=$(curl --fail --silent --show-error --max-time 120 "$origin/api/health")
capabilities=$(curl --fail --silent --show-error --max-time 120 "$origin/api/v2/capabilities")
node --input-type=module -e '
  const health=JSON.parse(process.argv[1]);
  const response=JSON.parse(process.argv[2]);
  const c=response.data;
  if(health.status!=="ok" || health.service!=="gleank-api" || health.fulfillmentModel!=="seller-managed-buyer-confirmed-v1" ||
     !health.release || health.release==="local" || !response.success || c?.maxResharePercent!==10){
    console.error("The server is unavailable or is not the updated Gleenc backend. Deploy the latest backend commit first.");
    process.exit(1);
  }
  if(!["test","unavailable"].includes(c.paymentMode)){
    console.error("The selected backend may accept real payments. Use a test backend.");
    process.exit(1);
  }
  console.log(JSON.stringify({release:health.release, paymentMode:c.paymentMode, emails:c.emailAvailable, uploads:c.uploadsAvailable},null,2));
  if(c.paymentMode==="unavailable" || !c.emailAvailable || !c.uploadsAvailable)
    console.warn("Some features are not configured. Test checkout, registration or uploads may not work until enabled.");
' "$health" "$capabilities"
printf 'Verify the release SHA above matches the new backend commit. Type BUILD to update EAS preview and start the APK build: '
read -r confirmation
[ "$confirmation" = BUILD ] || { echo 'Cancelled.'; exit 1; }
# EAS stores the API origin only for standalone preview builds; local .env remains unchanged.
npx eas-cli@latest env:set preview --name EXPO_PUBLIC_API_URL --value "$origin" --visibility plaintext --non-interactive
npx eas-cli@latest build --platform android --profile preview
