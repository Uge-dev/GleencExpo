const { EAS_BUILD_PLATFORM: platform, EAS_BUILD_PROFILE: profile, EXPO_PUBLIC_API_URL: apiUrl } =
  process.env;

if (platform === 'android' && ['preview', 'production'].includes(profile)) {
  const value = apiUrl?.trim() ?? '';
  const url = URL.canParse(value) ? new URL(value) : null;

  if (!url || url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    console.error(
      `Set EXPO_PUBLIC_API_URL in the EAS ${profile} environment to the app's HTTPS backend URL, without credentials, a query string, or a fragment.`,
    );
    process.exitCode = 1;
  }
}
