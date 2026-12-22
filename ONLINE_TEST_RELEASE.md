# Gleenc online Android test release

## Publish the source

From the Mac's normal terminal, with access to both GitHub repositories:

```sh
cd ~/Desktop/GleencExpo
bash scripts/publish-gleenc-github.sh
```

Review the staged paths and type PUBLISH. This commits source into temporary
clones and pushes without force, preserving branch history. It excludes actual
.env files, databases, private upload files and Android signing keys. Use the
GitHub repositories' real default branches; if a branch is protected, open a
pull request rather than overriding protection. If authentication is needed,
sign in to GitHub first (e.g. `gh auth login` with Git HTTPS credentials).
Record the backend commit SHA from GitHub.

## Update the existing Render test backend

Use the same Render service if it is test-only and already has its own data.
If it is live, do not switch it. Take a backup before a schema migration.
Open the service's Settings, check the linked repository, switch it to
Uge-dev/Gleenc-Backend if necessary and select the published branch. For a
repository whose root contains package.json and src/server.js, use a blank
Root Directory, Node 24, build command `npm ci --omit=dev`, start command
`npm start`, and health check path `/api/health`. Keep the existing working
provider credentials, persistent data volume and database connection rather
than replacing them with the local .env. Verify NODE_ENV=production.
If a functional scanner is not configured, use the optional Docker runtime
documented in the backend's deploy/render-test/README.md, after reviewing costs.

Inspect the environment for test-only payment keys, Cloudinary and email
settings. Keep WhatsApp automation disabled initially. If the previous backend
contains real users, production keys or irreplaceable records, stop and use a
separate test backend instead. Apply the migration only to the test database.
Deploy the latest commit and ensure the health endpoint reports the new SHA.

## Build the standalone APK

Use the actual HTTPS backend origin provided by Render:

```sh
cd ~/Desktop/GleencExpo
bash scripts/build-shareable-android.sh https://YOUR-RENDER-SERVICE.onrender.com
```

The script checks both API endpoints, prints the deployed release and feature
availability, and requests confirmation before setting the EAS preview variable
and starting a new build. The preview profile is an internal-distribution
standalone APK; it does not need Metro or your Mac's Wi-Fi. Your existing .env
remains configured for local development.

If the build is already complete, retrieve it without rebuilding:

```sh
npx eas-cli@latest build:list --platform android --build-profile preview --status finished --limit 1
```

Share the Application Archive URL ending in .apk. Verify the build date/profile
before sharing, and run DELIVERY_TEST_CHECKLIST.md on an Android device using
mobile data away from the Mac's Wi-Fi. Do not test sensitive real user data or
real payments on the test backend.
