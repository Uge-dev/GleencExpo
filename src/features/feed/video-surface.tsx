import { AppSpinner } from '@/features/experience/app-spinner';
import { sampleVideoSource } from './sample-videos';
import type { FeedItem } from './data';
import { Component, useEffect, useState, type ReactNode } from 'react';
import { AppState, Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { GText } from '@/components/gleenc/text';

type VideoPackage = typeof import('expo-video');
let videoPackage: VideoPackage | null = null;
try {
  if (Platform.OS === 'web' || requireOptionalNativeModule('ExpoVideo')) videoPackage = require('expo-video') as VideoPackage;
} catch { /* The installed client may predate expo-video. */ }
if (videoPackage && Platform.OS !== 'web') void videoPackage.setVideoCacheSizeAsync(256 * 1024 * 1024).catch(() => undefined);

type Props = { asset?: FeedItem['videoAsset']; uri?: string; poster: string; active: boolean; muted: boolean; paused?: boolean; loop?: boolean; fit?: 'cover' | 'contain'; cache?: boolean; onProgress?: (current: number, duration: number) => void; onEnded?: () => void };
// Image does not expose pointerEvents in React Native's ImageProps.
// Let its View container keep posters from intercepting feed interactions.
function Poster({ uri, fit = 'cover' }: { uri: string; fit?: 'cover' | 'contain' }) {
  if (!uri) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode={fit} />
    </View>
  );
}
export function VideoSurface(props: Props) {
  const [attempt, setAttempt] = useState(0);
  // FlatList can keep several pages mounted. Only the visible page owns a player.
  if (!props.active) return <Poster uri={props.poster} fit={props.fit} />;
  if ((!props.uri && !props.asset) || !videoPackage) return <View pointerEvents="box-none" style={styles.surface}><Poster uri={props.poster} /><Failure message={(!props.uri && !props.asset) ? 'This post has no video attached.' : 'Video playback is missing from this installed app. Install the new development build containing expo-video.'} /></View>;
  return <VideoBoundary key={(props.asset || props.uri) + ':' + attempt} poster={props.poster} onRetry={() => setAttempt(v => v + 1)}>
    <NativeVideoSurface {...props} uri={props.uri ?? ''} module={videoPackage} onRetry={() => setAttempt(v => v + 1)} />
  </VideoBoundary>;
}
// Buffer one upcoming feed video while the current card is visible. The
// temporary player is released when the user scrolls away or leaves the feed.
export function useVideoPreload(uri?: string) {
  useEffect(() => {
    if (!uri || !videoPackage || Platform.OS === 'web') return;
    let player: ReturnType<VideoPackage['createVideoPlayer']> | undefined;
    try { player = videoPackage.createVideoPlayer({ uri, useCaching: true }); player.muted = true; }
    catch { return; }
    return () => { try { player?.release(); } catch { /* A released player needs no second cleanup. */ } };
  }, [uri]);
}
function Failure({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <View style={styles.error}><GText weight="bold" style={{ color: '#FFFFFF', textAlign: 'center' }}>Video unavailable</GText><GText selectable style={{ color: '#E5E5E5', fontSize: 12, textAlign: 'center' }}>{message.slice(0, 240)}</GText>{onRetry ? <Pressable onPress={onRetry} accessibilityRole="button" accessibilityLabel="Retry video playback" style={styles.retry}><GText weight="bold" style={{ color: '#111111' }}>Retry video</GText></Pressable> : null}</View>;
}
class VideoBoundary extends Component<{ poster: string; onRetry: () => void; children: ReactNode }, { error: string }> {
  state = { error: '' };
  static getDerivedStateFromError(error: unknown) { return { error: error instanceof Error ? error.message : 'The native video player could not start.' }; }
  render() { return this.state.error ? <View pointerEvents="box-none" style={styles.surface}><Poster uri={this.props.poster} /><Failure message={this.state.error} onRetry={this.props.onRetry} /></View> : this.props.children; }
}
function NativeVideoSurface({ asset, uri, poster, active, muted, paused = false, loop = true, fit = 'cover', cache = true, onProgress, onEnded, module, onRetry }: Props & { uri: string; module: VideoPackage; onRetry: () => void }) {
  const player = module.useVideoPlayer(sampleVideoSource(asset) ?? { uri, useCaching: cache && /^https?:\/\//i.test(uri) }, instance => { instance.loop = loop; instance.muted = muted; instance.timeUpdateEventInterval = 0.1; });
  const [status, setStatus] = useState(player.status);
  const [error, setError] = useState('');
  const [firstFrame, setFirstFrame] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');

  useEffect(() => {
    let mounted = true;
    const subscription = player.addListener('statusChange', event => {
      if (!mounted) return;
      setStatus(event.status);
      setError(event.status === 'error' ? event.error?.message || 'The source could not be played. Check your connection and try again.' : '');
    });
    // A bundled clip can become ready between render and listener attachment.
    setStatus(player.status);
    const app = AppState.addEventListener('change', state => { if (mounted) setForeground(state === 'active'); });
    return () => { mounted = false; try { subscription.remove(); } catch { /* The hook may already have released its shared object. */ } app.remove(); };
    // The hook owns player release. Never call player.pause/release in cleanup.
  }, [player]);

  useEffect(() => {
    const progress = player.addListener('timeUpdate', event => onProgress?.(event.currentTime, player.duration));
    const ended = player.addListener('playToEnd', () => onEnded?.());
    return () => { progress.remove(); ended.remove(); };
  }, [player, onProgress, onEnded]);

  useEffect(() => {
    try {
      player.loop = loop;
      player.muted = muted;
      if (active && foreground && !paused && status === 'readyToPlay') player.play();
      else if (status === 'readyToPlay') player.pause();
    } catch (e) { setError(e instanceof Error ? e.message : 'The video player stopped. Tap retry.'); }
  }, [active, paused, foreground, muted, loop, status, player]);

  useEffect(() => {
    if (status !== 'loading' && status !== 'idle') return;
    const timeout = setTimeout(() => setError('Loading is taking too long. Check mobile data or Wi-Fi and retry.'), 25000);
    return () => clearTimeout(timeout);
  }, [status]);

  const VideoView = module.VideoView;
  return <View pointerEvents="box-none" style={styles.surface}>
    <VideoView pointerEvents="none" style={StyleSheet.absoluteFill} player={player} nativeControls={false} contentFit={fit} surfaceType="textureView" onFirstFrameRender={() => setFirstFrame(true)} />
    {!firstFrame || error ? <Poster uri={poster} /> : null}
    {!error && !firstFrame ? <View pointerEvents="none" accessibilityLabel="Loading video" style={styles.loading}><AppSpinner size="large" color="#FFFFFF" /></View> : null}
    {error ? <Failure message={error} onRetry={onRetry} /> : null}
  </View>;
}
const styles = StyleSheet.create({ surface: { ...StyleSheet.absoluteFill, zIndex: 1 }, loading: { position: 'absolute', top: '44%', alignSelf: 'center', alignItems: 'center' }, error: { position: 'absolute', top: '24%', left: 20, right: 76, backgroundColor: 'rgba(0,0,0,.8)', borderRadius: 17, padding: 15, gap: 10, zIndex: 3 }, retry: { backgroundColor: '#FFFFFF', borderRadius: 12, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 } });
