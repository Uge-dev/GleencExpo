import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, View } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { Ionicons } from '@expo/vector-icons';
import { GText } from '@/components/gleenc/text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { retainMedia } from '@/features/media/retain-media';
import { explain } from '@/features/account/guards';
import { fileBytes } from './attachments';
import type { Attachment } from './chat-state';
import { useVoicePlayback } from './voice-playback';
function audio() {
    if (Platform.OS !== 'web' && !requireOptionalNativeModule('ExpoAudio'))
        throw new Error('Voice messages need the new development build containing expo-audio.');
    return require('expo-audio') as typeof import('expo-audio');
}
export function VoiceNote({ attachment, showDuration = true }: {
    attachment: Attachment;
    showDuration?: boolean;
}) {
    try {
        audio();
    }
    catch {
        return <GText>Voice note · Install the updated app to listen.</GText>;
    }
    return <VoicePlayer attachment={attachment} showDuration={showDuration}/>;
}
function VoicePlayer({ attachment, showDuration }: {
    attachment: Attachment;
    showDuration: boolean;
}) {
    const playback = useVoicePlayback();
    const { colors } = useAppTheme();
    const [error, setError] = useState('');
    if (!playback) return <GText>Voice note · Install the updated app to listen.</GText>;
    const key = 'id' in attachment && typeof attachment.id === 'string' ? attachment.id : attachment.uri;
    const active = playback.key === key;
    const status = playback.status;
    const duration = (active && status.duration) || (attachment.durationMs || 0) / 1000;
    const time = active ? status.currentTime : 0;
    const seconds = Math.max(0, Math.round(duration));
    const durationLabel = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    return <View style={{ minWidth: 244, gap: 3 }}><View style={{ flexDirection: 'row', gap: 9, alignItems: 'center', minHeight: 48 }}><Pressable accessibilityRole="button" accessibilityLabel={active && status.playing ? 'Pause voice message' : 'Play voice message'} onPress={() => {
            try {
                setError('');
                playback.start(key, attachment.uri);
            }
            catch (e) {
                setError(explain(e));
            }
        }}><Ionicons name={active && status.playing ? 'pause-circle' : 'play-circle'} size={36} color={colors.primary}/></Pressable><View style={{ flex: 1, gap: 3 }}><Pressable accessibilityLabel="Seek voice message" onPress={event => { if (active && duration > 0) playback.seek(Math.min(duration, Math.max(0, event.nativeEvent.locationX / 150 * duration))); }} style={{ flexDirection: 'row', gap: 2, alignItems: 'center', height: 24 }}>{[8, 14, 22, 12, 18, 9, 23, 15, 20, 10, 17, 13, 19, 8, 16, 11, 22, 13, 18, 9].map((height, i) => <View key={i} style={{ width: 3, height, backgroundColor: i / 20 <= time / Math.max(1, duration) ? colors.primary : colors.textMuted, borderRadius: 2 }}/>)}</Pressable>{showDuration ? <GText tone="muted" style={{ fontSize: 11 }}>{seconds ? durationLabel : 'Voice note'}</GText> : null}</View><Pressable accessibilityLabel={`Playback speed ${playback.speedFor(key)} times`} onPress={() => playback.changeSpeed(key, attachment.uri)} style={{ minWidth: 48, minHeight: 36, borderRadius: 12, backgroundColor: colors.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }}><GText weight="bold" style={{ fontSize: 14, color: colors.text }}>{playback.speedFor(key)}×</GText></Pressable></View>{error || (active && status.error) ? <GText style={{ fontSize: 11, color: colors.error }}>{error || status.error}</GText> : null}</View>;
}
export function VoiceRecorder({ open, close, onSend, draft, onDraft }: {
    open: boolean;
    close: () => void;
    onSend: (a: Attachment) => Promise<void> | void;
    draft?: { uri: string; durationMs: number } | null;
    onDraft?: (draft: { uri: string; durationMs: number } | null) => void;
}) {
    if (!open) return null;
    try { audio(); }
    catch (e) { return <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}><GText style={{ flex: 1 }}>{explain(e)}</GText><Pressable accessibilityLabel="Close voice recorder" onPress={close}><Ionicons name="close" size={24}/></Pressable></View>; }
    return <Recorder close={close} onSend={onSend} draft={draft} onDraft={onDraft}/>;
}
function Recorder({ close, onSend, draft, onDraft }: { close: () => void; onSend: (a: Attachment) => Promise<void> | void; draft?: { uri: string; durationMs: number } | null; onDraft?: (draft: { uri: string; durationMs: number } | null) => void }) {
    const module = audio();
    const playback = useVoicePlayback();
    const recorder = module.useAudioRecorder({ ...module.RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64000, isMeteringEnabled: true });
    const status = module.useAudioRecorderState(recorder, 200);
    const [levels, setLevels] = useState<number[]>(Array(20).fill(5));
    useEffect(() => { if (status.isRecording && typeof status.metering === 'number') setLevels(current => [...current.slice(1), Math.max(4, Math.min(25, Math.round((status.metering! + 60) / 2.4)))]); }, [status.metering, status.isRecording]);
    const { colors } = useAppTheme();
    const [phase, setPhase] = useState<'preparing' | 'recording' | 'paused' | 'preview' | 'error'>(draft ? 'preview' : 'preparing');
    const [error, setError] = useState('');
    const [uri, setUri] = useState(draft?.uri || '');
    const [durationMs, setDurationMs] = useState(draft?.durationMs || 0);
    const alive = useRef(true);
    const started = useRef(false);
    const busy = useRef(false);
    const sendRequested = useRef(false);
    const preparedAttachment = useRef<Attachment | null>(null);
    async function start() {
        if (busy.current) return;
        busy.current = true; setPhase('preparing'); setError('');
        try {
            const permission = await module.AudioModule.requestRecordingPermissionsAsync();
            if (!permission.granted) throw new Error('Allow microphone access in device Settings, then tap Retry.');
            if (playback?.status.playing) playback.toggle();
            await module.setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, shouldPlayInBackground: false });
            await recorder.prepareToRecordAsync();
            if (!alive.current || AppState.currentState !== 'active') return;
            recorder.record(); started.current = true; setPhase('recording');
        } catch (cause) {
            if (alive.current) { setError(cause instanceof Error && /permission|access/i.test(cause.message) ? cause.message : 'Could not start recording. Check the microphone input and tap Retry.'); setPhase('error'); }
        } finally { busy.current = false; }
    }
    async function preview(forSend = false): Promise<{ uri: string; durationMs: number } | null> {
        if (!started.current || busy.current) return null;
        busy.current = true;
        try {
            const length = Math.max(1, status.durationMillis);
            await recorder.stop(); started.current = false;
            await module.setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
            if (!recorder.uri) throw new Error('No voice note was recorded.');
            const retained = await retainMedia(recorder.uri);
            onDraft?.({ uri: retained, durationMs: length });
            if (alive.current && !forSend) { setUri(retained); setDurationMs(length); setPhase('preview'); }
            return { uri: retained, durationMs: length };
        } catch (cause) { if (alive.current) { setError(explain(cause)); setPhase('error'); } return null; }
        finally { busy.current = false; }
    }
    async function discard() {
        if (started.current) { try { await recorder.stop(); } catch { /* Already stopped. */ } started.current = false; }
        await module.setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
        if (playback?.key === uri) playback.close();
        onDraft?.(null);
        close();
    }
    async function send(uriOverride = uri, durationOverride = durationMs) {
        if (!uriOverride || busy.current) return;
        busy.current = true;
        try {
            if (!preparedAttachment.current) {
                const bytes = await fileBytes(uriOverride);
                const retained = await retainMedia(uriOverride);
                preparedAttachment.current = { kind: 'voice', uri: retained, name: 'Voice-message.m4a', mime: 'audio/mp4', bytes, durationMs: durationOverride };
            }
            const attachment = preparedAttachment.current;
            if (alive.current && attachment) await onSend(attachment);
            if (playback?.key === uri) playback.close();
            onDraft?.(null);
            close();
        } catch (cause) { sendRequested.current = false; if (alive.current) setError(explain(cause)); }
        finally { busy.current = false; }
    }
    useEffect(() => {
        alive.current = true;
        if (!draft) void start();
        const sub = AppState.addEventListener('change', state => { if (state !== 'active' && started.current) void preview(); });
        return () => {
            alive.current = false; sub.remove();
            if (started.current) void (async () => { try { const length = Math.max(1, recorder.getStatus().durationMillis); await recorder.stop(); if (recorder.uri) onDraft?.({ uri: await retainMedia(recorder.uri), durationMs: length }); } catch { /* Keep an earlier draft if available. */ } })();
            void module.setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
        };
    }, [recorder]);
    return <View style={{ flex: 1, gap: 3, paddingVertical: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 46, gap: 5 }}>
        <Pressable accessibilityLabel="Discard voice message" onPress={() => void discard()} style={{ width: 42, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="trash-outline" size={23} color={colors.error}/></Pressable>
        <View style={{ flex: 1, minHeight: 44, borderRadius: 23, backgroundColor: colors.surfaceSecondary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 9 }}>
          {phase === 'preview' && uri ? <VoiceNote attachment={{ kind: 'voice', uri, name: 'Voice-message.m4a', mime: 'audio/mp4', bytes: 0, durationMs }}/> : <Pressable accessibilityLabel={phase === 'recording' ? 'Pause recording' : phase === 'paused' ? 'Resume recording' : 'Start recording'} onPress={() => { if (phase === 'recording') { recorder.pause(); setPhase('paused'); } else if (phase === 'paused') { recorder.record(); setPhase('recording'); } else if (phase === 'error') void start(); }} style={{ width: '100%', flexDirection: 'row', alignItems: 'center', gap: 5 }}><Ionicons name={phase === 'recording' ? 'pause' : phase === 'paused' ? 'play' : 'mic'} size={18} color={colors.primary}/><View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2, height: 28 }}>{levels.map((height,i) => <View key={i} style={{ width: 3, height, borderRadius: 2, backgroundColor: colors.primary }}/>)}</View><GText style={{ fontSize: 12 }}>{Math.floor(status.durationMillis / 60000)}:{String(Math.floor(status.durationMillis / 1000) % 60).padStart(2, '0')}</GText></Pressable>}
        </View>
        <Pressable accessibilityLabel={phase === 'error' ? 'Retry recording' : 'Send voice note'} onPress={() => { if (phase === 'error') { void start(); return; } if (sendRequested.current) return; sendRequested.current = true; if (phase === 'recording' || phase === 'paused') void preview(true).then(result => { if (result) void send(result.uri, result.durationMs); else sendRequested.current = false; }); else void send(); }} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary }}><Ionicons name={phase === 'error' ? 'refresh' : 'send'} size={20} color="#fff"/></Pressable>
      </View>
      {error ? <GText style={{ fontSize: 11, color: colors.error }}>{error}</GText> : null}
    </View>;
}
