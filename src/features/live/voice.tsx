import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { api } from '@/services/api';
import { VoiceNote } from '@/features/chat/voice';
import type { Attachment } from '@/features/chat/chat-state';
import { cachePrivateBlob } from './media';
import { Action, GText } from './ui';
export function PrivateVoice({ file }: {
    file: {
        id: string;
        name: string;
        bytes: number;
        durationMs?: number;
        mime_type?: string;
    };
}) {
    const [uri, setUri] = useState('');
    const [error, setError] = useState('');
    const [retry, setRetry] = useState(0);
    useEffect(() => {
        let active = true;
        void api.media.private(file.id).then(blob => cachePrivateBlob(blob, file.id + '-' + file.name)).then(value => { if (active) setUri(value); }).catch(() => { if (active) setError('Could not load voice note.'); });
        return () => { active = false; };
    }, [file.id, retry]);
    useEffect(() => () => { if (Platform.OS === 'web' && uri)
        URL.revokeObjectURL(uri); }, [uri]);
    if (!uri)
        return error ? <Action title="Retry voice note" secondary run={async () => { setError(''); setRetry(value => value + 1); }}/> : <GText tone="muted">♪ ━━━━━━━</GText>;
    return <VoiceNote showDuration={false} attachment={{ id: file.id, kind: 'voice', uri, name: file.name, mime: file.mime_type || 'audio/mp4', bytes: file.bytes, durationMs: file.durationMs || 0 } as Attachment}/>;
}
