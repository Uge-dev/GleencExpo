import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform, Pressable, View } from 'react-native';
import { usePathname } from 'expo-router';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { Ionicons } from '@expo/vector-icons';
import type { useAudioPlayerStatus } from 'expo-audio';
import { GText } from '@/components/gleenc/text';
import { useAppTheme } from '@/hooks/use-app-theme';

type Playback = {
  key: string | null;
  status: ReturnType<typeof useAudioPlayerStatus>;
  speed: number;
  speedFor: (key: string) => number;
  start: (key: string, uri: string) => void;
  toggle: () => void;
  seek: (seconds: number) => void;
  changeSpeed: (key: string, uri: string) => void;
  close: () => void;
};
const Context = createContext<Playback | null>(null);
const positions = new Map<string, number>();
const speeds = new Map<string, number>();

export function useVoicePlayback() { return useContext(Context); }

export function VoicePlaybackProvider({ children }: { children: ReactNode }) {
  if (Platform.OS !== 'web' && !requireOptionalNativeModule('ExpoAudio')) return <>{children}</>;
  return <AvailablePlayback>{children}</AvailablePlayback>;
}

function AvailablePlayback({ children }: { children: ReactNode }) {
  const module = require('expo-audio') as typeof import('expo-audio');
  const player = module.useAudioPlayer(null, { updateInterval: 200 });
  const status = module.useAudioPlayerStatus(player);
  const [key, setKey] = useState<string | null>(null);
  const [speed, setSpeed] = useState(1);
  const [, setSpeedVersion] = useState(0);
  const current = useRef<string | null>(null);
  const pending = useRef<string | null>(null);
  const lastTime = useRef(0);

  useEffect(() => {
    if (status.isLoaded && current.current && pending.current === current.current) {
      const resumeAt = positions.get(current.current) || 0;
      const playingKey = current.current;
      pending.current = null;
      void (async () => {
        try {
          if (resumeAt > 0 && resumeAt < status.duration - 0.3) await player.seekTo(resumeAt);
          if (current.current !== playingKey) return;
          player.setPlaybackRate(speeds.get(playingKey) || 1);
          player.play();
        } catch { /* The note still has its inline play control for retry. */ }
      })();
    }
    if (status.didJustFinish && current.current) positions.delete(current.current);
    else if (current.current && status.currentTime > 0 && (!status.duration || status.currentTime < status.duration - 0.1)) positions.set(current.current, status.currentTime);
    lastTime.current = status.currentTime;
  }, [status, player]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') player.pause();
    });
    return () => subscription.remove();
  }, [player]);

  const start = (nextKey: string, uri: string) => {
    if (current.current === nextKey) {
      if (status.playing) player.pause();
      else {
        if (status.didJustFinish) void player.seekTo(0);
        player.play();
      }
      return;
    }
    if (current.current && lastTime.current > 0) positions.set(current.current, lastTime.current);
    player.pause();
    current.current = nextKey;
    pending.current = nextKey;
    setKey(nextKey);
    const noteSpeed = speeds.get(nextKey) || 1;
    player.setPlaybackRate(noteSpeed);
    setSpeed(noteSpeed);
    player.replace(uri);
  };
  const toggle = () => {
    if (status.playing) player.pause();
    else {
      if (status.didJustFinish) void player.seekTo(0);
      player.play();
    }
  };
  const close = () => {
    player.pause();
    pending.current = null;
    current.current = null;
    setKey(null);
  };
  const changeSpeed = (nextKey: string, uri: string) => {
    const previous = speeds.get(nextKey) || 1;
    const next = previous === 1 ? 1.5 : previous === 1.5 ? 2 : 1;
    speeds.set(nextKey, next);
    if (current.current === nextKey) { player.setPlaybackRate(next); setSpeed(next); }
    else setSpeedVersion(version => version + 1);
  };
  return <Context.Provider value={{ key, status, speed, speedFor: noteKey => speeds.get(noteKey) || 1, start, toggle, seek: seconds => { void player.seekTo(seconds); }, changeSpeed, close }}>
    {children}<MiniPlayer/>
  </Context.Provider>;
}

function MiniPlayer() {
  const playback = useVoicePlayback();
  const pathname = usePathname();
  const { colors } = useAppTheme();
  if (!playback?.key || pathname === '/chat' || /^(file:|content:|blob:)/.test(playback.key)) return null;
  return <View style={{ position: 'absolute', left: 12, right: 12, bottom: 82, borderRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12, elevation: 5 }}>
    <Pressable accessibilityLabel={playback.status.playing ? 'Pause voice note' : 'Resume voice note'} onPress={playback.toggle}><Ionicons name={playback.status.playing ? 'pause-circle' : 'play-circle'} color={colors.primary} size={31}/></Pressable>
    <View style={{ flex: 1 }}><GText weight="bold" numberOfLines={1}>Voice message</GText><GText tone="muted" style={{ fontSize: 11 }}>{Math.floor(playback.status.currentTime)}s / {Math.round(playback.status.duration)}s</GText></View>
    <Pressable accessibilityLabel="Close voice playback" onPress={playback.close}><Ionicons name="close" color={colors.text} size={22}/></Pressable>
  </View>;
}
