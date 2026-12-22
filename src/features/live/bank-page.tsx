import { AppSpinner } from '@/features/experience/app-spinner';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { GText } from '@/components/gleenc/text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAuth } from '@/hooks/use-auth';
import { api } from '@/services/api';
import { useLive, useServerQuery } from './state';
import { Button, Card, Heading, Input, Member, Notice, Page, QueryState } from './ui';

type Bank = { name: string; code: string };
type Resolved = { accountName: string; bankCode: string; last4: string };

export function BankPage() {
  const { user } = useAuth();
  const live = useLive();
  const router = useRouter();
  const { colors } = useAppTheme();
  const banks = useServerQuery(() => api.wallet.banks(), 'payout-banks', !!user);
  const recipient = useServerQuery(() => api.wallet.recipient(), 'payout-recipient', !!user);
  const [search, setSearch] = useState('');
  const [bank, setBank] = useState<Bank | null>(null);
  const [number, setNumber] = useState('');
  const [password, setPassword] = useState('');
  const [resolved, setResolved] = useState<Resolved | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const filtered = useMemo(() => (banks.data || []).filter(item => item.name.toLowerCase().includes(search.trim().toLowerCase())), [banks.data, search]);

  async function verify() {
    if (!bank || !/^\d{10}$/.test(number) || busy) return;
    setBusy(true); setNotice(''); setResolved(null);
    try {
      const result = await live.perform(() => api.wallet.resolveRecipient({ bankCode: bank.code, accountNumber: number }));
      if (result) setResolved(result);
      else setNotice('Could not verify this account. Check the bank and account number.');
    } finally { setBusy(false); }
  }

  async function save() {
    if (!bank || !resolved || !password || busy) return;
    setBusy(true); setNotice('');
    try {
      const result = await live.perform(() => api.wallet.saveRecipient({ bankCode: bank.code, accountNumber: number, password }));
      if (result) {
        setPassword(''); setNumber(''); setResolved(null); setEditing(false); recipient.refresh();
        router.replace({ pathname: '/completion-success' as any, params: { kind: 'bank' } });
      } else setNotice('The account was not saved. Please review the details and try again.');
    } finally { setBusy(false); }
  }

  return <Page title="Payout bank account"><Member>
    <Notice text={recipient.error}/>
    {recipient.data && !editing ? <Card><Ionicons name="shield-checkmark" size={29} color={colors.success}/><Heading>{recipient.data.accountName}</Heading><GText tone="muted">Bank code {recipient.data.bankCode} · Account ending {recipient.data.last4}</GText><Button title="Change payout account" secondary onPress={() => setEditing(true)}/></Card> : null}
    {recipient.loading ? <AppSpinner color={colors.primary}/> : !recipient.data || editing ? <Card>
      <Heading>Choose your bank</Heading>
      <GText tone="muted">Search the current list supplied by the payout provider.</GText>
      <GText tone="muted">Your legal name must match the account name. You can link an account while your identity review is pending; live withdrawals begin after approval.</GText>
      <Button title="Seller identity verification" secondary onPress={() => router.push('/verification')}/>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surfaceSecondary, borderRadius: 14, paddingHorizontal: 13 }}><Ionicons name="search-outline" size={20} color={colors.textMuted}/><TextInput accessibilityLabel="Search banks" value={search} onChangeText={value => { setSearch(value); setBank(null); setResolved(null); }} placeholder="Search banks" placeholderTextColor={colors.textMuted} style={{ flex: 1, color: colors.text, minHeight: 48 }}/></View>
      <QueryState query={banks} empty="No banks available. Configure the payout provider and try again."><ScrollView nestedScrollEnabled style={{ maxHeight: 240 }}>{filtered.length ? filtered.map(item => <Pressable key={item.code} accessibilityLabel={`Select ${item.name}`} onPress={() => { setBank(item); setSearch(item.name); setResolved(null); }} style={{ minHeight: 48, borderBottomWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><GText weight={bank?.code === item.code ? 'bold' : 'medium'}>{item.name}</GText>{bank?.code === item.code ? <Ionicons name="checkmark-circle" size={22} color={colors.primary}/> : null}</Pressable>) : <GText tone="muted" style={{ paddingVertical: 14 }}>No bank matches your search.</GText>}</ScrollView></QueryState>
      {bank ? <GText weight="bold" style={{ color: colors.primary }}>Selected: {bank.name}</GText> : null}
      <Input label="Account number" value={number} onChange={value => { setNumber(value.replace(/\D/g, '').slice(0, 10)); setResolved(null); }} numeric maxLength={10}/>
      <Button title={busy ? 'Checking account…' : 'Verify account'} disabled={!bank || !/^\d{10}$/.test(number) || busy} onPress={() => void verify()}/>
      {resolved ? <View style={{ gap: 9, padding: 15, borderRadius: 16, backgroundColor: colors.surfaceSecondary }}><GText weight="bold">Account found</GText><GText style={{ fontSize: 19 }}>{resolved.accountName}</GText><GText tone="muted">{bank?.name} · •••• {resolved.last4}</GText><GText tone="muted">Confirm that this matches your verified legal name before saving.</GText><Input label="Confirm account password" value={password} onChange={setPassword} secure/><Button title={busy ? 'Saving…' : 'Confirm and save payout account'} disabled={!password || busy} onPress={() => void save()}/></View> : null}
      <Notice text={notice}/>
      {editing ? <Button title="Cancel" secondary onPress={() => { setEditing(false); setResolved(null); setPassword(''); }}/>: null}
    </Card> : null}
  </Member></Page>;
}
