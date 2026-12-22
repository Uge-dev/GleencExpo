// Loaded only when a selected story video exceeds 90 seconds. This module
// requires a fresh iOS/Android development build containing video-trim.
function editor(): any {
  try { return require('react-native-video-trim'); }
  catch { throw new Error('Install a new Gleenc development build to trim story videos.'); }
}

export async function firstStoryClip(uri: string): Promise<string> {
  const result = await editor().trim(uri, { startTime: 0, endTime: 90_000, enablePreciseTrimming: true });
  return result.outputPath.startsWith('file://') ? result.outputPath : `file://${result.outputPath}`;
}

export async function trimStoryClip(uri: string, startTime: number, endTime: number): Promise<string> {
  if (startTime < 0 || endTime - startTime < 5_000 || endTime - startTime > 90_000) throw new Error('Choose a clip between 5 and 90 seconds.');
  const result = await editor().trim(uri, { startTime, endTime, enablePreciseTrimming: true });
  return result.outputPath.startsWith('file://') ? result.outputPath : `file://${result.outputPath}`;
}

export function chooseStoryClip(uri: string): Promise<string | null> {
  const module = editor();
  const native = module.default;
  return new Promise((resolve, reject) => {
    let settled = false;
    const subscriptions: { remove(): void }[] = [];
    const finish = (value: string | null, error?: Error) => {
      if (settled) return;
      settled = true;
      subscriptions.forEach(subscription => subscription.remove());
      if (error) reject(error); else resolve(value);
    };
    subscriptions.push(native.onFinishTrimming(({ outputPath }: { outputPath: string }) => finish(outputPath.startsWith('file://') ? outputPath : `file://${outputPath}`)));
    subscriptions.push(native.onCancel(() => finish(null)));
    subscriptions.push(native.onError(({ message }: { message: string }) => finish(null, new Error(message || 'Could not trim video.'))));
    subscriptions.push(native.onHide(() => finish(null)));
    try { module.showEditor(uri, { maxDuration: 90_000, autoplay: true, saveToPhoto: false, enableEditTools: false, enablePreciseTrimming: true, headerText: 'Choose your 90-second clip' }); }
    catch (error) { finish(null, error instanceof Error ? error : new Error('Could not open video editor.')); }
  });
}
