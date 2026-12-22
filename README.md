# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Build an Android APK for testers

For local testing against the backend on your Mac, build a development APK:

```bash
eas build --platform android --profile development
```

Install the APK from that build's EAS page. Then set `EXPO_PUBLIC_API_URL` in your local `.env` to your Mac's current LAN address and start Metro with `npx expo start --dev-client --lan`. The phone and Mac need to be on the same network. Check `http://<mac-lan-ip>:4000/api/health` in the phone's browser to verify backend access. The scanner's port 3310 checks the scanner separately.

### Standalone preview APK

Set `EXPO_PUBLIC_API_URL` in the project's EAS `preview` environment to the HTTPS backend URL. Then build the standalone APK:

```bash
eas build --platform android --profile preview
```

Download the APK from the completed EAS build page. On an Android device, confirm the app opens with Metro stopped and can connect to the preview backend.

Android builds increment the remote version code for `com.gleenc.app`. To install over an existing copy, Android requires a compatible signing certificate and a version code at least as high as the installed copy. If installation fails, capture the installer error with `adb install -r /path/to/gleenc.apk`. Check the signing key before changing EAS credentials or removing the installed app, since uninstalling clears local app data.

Use the `development` profile for a developer build with `npx expo start --dev-client`. The `production` profile builds an Android App Bundle for Google Play and reads its API URL from the EAS `production` environment.

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
