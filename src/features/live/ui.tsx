import { AppSpinner } from '@/features/experience/app-spinner';
import { useRef, useState, type ReactNode } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Page, Card, Heading, Button, Input, Row, Notice, Chips, Toggle } from '@/features/studio/ui';
import { GText } from '@/components/gleenc/text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAuth } from '@/hooks/use-auth';
import { useRouter } from 'expo-router';
import { getApiErrorMessage } from '@/services/api-client';
export { Page, Card, Heading, Button, Input, Row, Notice, Chips, Toggle, GText };
export function Action({ title, run, secondary = false, disabled = false, successMessage }: {
    title: string;
    run: () => Promise<unknown>;
    secondary?: boolean;
    disabled?: boolean;
    successMessage?: string;
}) {
    const lock = useRef(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [success, setSuccess] = useState('');
    async function submit() { if (lock.current)
        return; lock.current = true; setBusy(true); setError(''); setSuccess(''); try {
        const result = await run();
        if (result !== undefined && successMessage) setSuccess(successMessage);
    }
    catch (e) {
        setError(getApiErrorMessage(e));
    }
    finally {
        lock.current = false;
        setBusy(false);
    } }
    return <View style={{ gap: 6 }}>{busy ? <View accessibilityLiveRegion="polite" style={{flexDirection:'row',alignItems:'center',gap:8}}><AppSpinner/><GText>Please wait…</GText></View> : null}<Button title={busy ? 'Please wait…' : title} disabled={busy || disabled} secondary={secondary} onPress={() => void submit()}/><Notice text={error}/>{success ? <Feedback message={success} success/> : null}</View>;
}
export function Feedback({message,success=false}:{message:string;success?:boolean}) {
    const {colors}=useAppTheme();
    return message ? <View accessibilityLiveRegion="polite" style={{padding:14,borderRadius:14,backgroundColor:success?colors.successLight:colors.errorLight,flexDirection:'row',gap:10,alignItems:'center'}}><Ionicons name={success?'checkmark-circle':'alert-circle'} size={21} color={success?colors.success:colors.error}/><GText style={{flex:1,lineHeight:21,color:colors.text}}>{message}</GText></View> : null;
}
export function QueryState({ query, empty = 'Nothing here yet', children }: {
    query: {
        loading: boolean;
        refreshing?: boolean;
        error: string;
        data: unknown;
        refresh: () => void;
    };
    empty?: string;
    children: ReactNode;
}) {
    const { colors } = useAppTheme();
    if (query.loading)
        return <View style={{ alignItems: 'center', justifyContent: 'center', padding: 24 }}><AppSpinner color={colors.primary}/></View>;
    if (query.error && query.data !== null)
        return <><Notice text={query.error}/><Button secondary title="Try again" onPress={query.refresh}/>{children}</>;
    if (query.error)
        return <Card><Notice text={query.error}/><Button secondary title="Try again" onPress={query.refresh}/></Card>;
    if (query.data === null || (Array.isArray(query.data) && query.data.length === 0))
        return <GText tone="muted">{empty}</GText>;
    return <>{children}</>;
}
export function Member({ children }: {
    children: ReactNode;
}) { const { user, isLoading } = useAuth(), router = useRouter(); if (isLoading)
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><AppSpinner /></View>; return user ? <>{children}</> : <Card><Heading>Sign in to continue</Heading><GText>Keep your purchases, messages and selling activity together.</GText><Button title="Sign in" onPress={() => router.push('/login')}/></Card>; }
export function Avatar({ uri, name, size = 44 }: {
    uri?: string | null;
    name: string;
    size?: number;
}) { const { colors } = useAppTheme(); return uri ? <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }}/> : <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="person-outline" size={size / 2} color={colors.text}/></View>; }
export function Money({ amount }: {
    amount: unknown;
}) { const n = typeof amount === 'number' ? amount : 0; return <GText weight="bold">{new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(n / 100)}</GText>; }
export function naira(value: string) { if (!/^\d{1,11}(\.\d{1,2})?$/.test(value.trim()))
    throw new Error('Enter a valid amount, with up to two decimal places.'); const result = Math.round(Number(value) * 100); if (!Number.isSafeInteger(result) || result > 1000000000000)
    throw new Error('The amount is outside the supported limit.'); return result; }
