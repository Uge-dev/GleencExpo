import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { GText } from '@/components/gleenc/text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAuth } from '@/hooks/use-auth';
import { api } from '@/services/api';
import { getApiErrorMessage } from '@/services/api-client';
import { pendingKey } from './pending';
import { useLive, useServerQuery, rows } from './state';
import { Action, Card, Heading, Input, Member, Notice, Page, QueryState, naira } from './ui';

function money(amount: number) {
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(amount / 100);
}

export function WalletPage() {
  const { user } = useAuth();
  const router = useRouter();
  const live = useLive();
  const { colors } = useAppTheme();
  const wallet = useServerQuery(() => api.wallet.get(), 'wallet', !!user);
  const [amount, setAmount] = useState('');
  const [topupId, setTopupId] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const mode = String(live.capabilities.paymentMode || 'unavailable');
  const isTest = mode === 'test';

  async function startTopup() {
    if (!user || busy) return;
    setBusy(true); setNotice('');
    try {
      const value = naira(amount);
      const pending = await pendingKey(user.id, 'topup', { amountKobo: value });
      const result = await live.perform(() => api.wallet.topup(value, pending.key));
      if (!result) { setNotice('Could not start the payment. Please try again.'); return; }
      const address = new URL(String(result.authorizationUrl || ''));
      if (address.protocol !== 'https:' || !['checkout.paystack.com', 'paystack.com'].includes(address.hostname)) throw new Error('The payment address was not trusted.');
      setTopupId(String(result.id));
      await pending.finish();
      await WebBrowser.openBrowserAsync(address.toString());
      await verifyTopup(String(result.id));
    } catch (error) { setNotice(getApiErrorMessage(error)); }
    finally { setBusy(false); }
  }

  async function verifyTopup(id = topupId) {
    if (!id) return;
    const result = await live.perform(() => api.wallet.verifyTopup(id));
    if (result) {
      wallet.refresh();
      if (result.status === 'paid' || result.status === 'success') { setTopupId(''); setAmount(''); setNotice('Payment confirmed. Your wallet has been credited.'); }
      else setNotice(`Payment status: ${String(result.status || 'pending')}. Check again after completing checkout.`);
    } else setNotice('Payment is not confirmed yet. You can check its status again.');
  }

  const entries = rows(wallet.data?.transactions);
  return <Page title="Your wallet"><Member><QueryState query={wallet}>
    <View style={{ borderRadius: 24, backgroundColor: '#171923', padding: 22, gap: 11 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><GText weight="bold" style={{ color: '#fff', fontSize: 17 }}>GLEENC WALLET</GText><Ionicons name="wallet-outline" size={27} color="#fff"/></View>
      <GText style={{ color: '#C7CBD6', marginTop: 12 }}>Available balance</GText>
      <GText weight="bold" style={{ color: '#fff', fontSize: 35 }}>{money(Number(wallet.data?.availableKobo || 0))}</GText>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 7 }}><Ionicons name="lock-closed-outline" size={17} color="#F5C568"/><GText style={{ color: '#F5C568' }}>Held for orders: {money(Number(wallet.data?.heldKobo || 0))}</GText></View>
      {isTest ? <View style={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, backgroundColor: '#39476A' }}><GText style={{ color: '#fff', fontSize: 11 }}>PAYSTACK TEST MODE · NO REAL MONEY</GText></View> : null}
    </View>
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Pressable accessibilityLabel="Withdraw funds" onPress={() => router.push('/withdraw')} style={{ flex: 1, minHeight: 78, borderRadius: 17, backgroundColor: colors.surfaceSecondary, alignItems: 'center', justifyContent: 'center', gap: 5 }}><Ionicons name="arrow-up-circle-outline" size={25} color={colors.text}/><GText weight="bold">Withdraw</GText></Pressable>
      <Pressable accessibilityLabel="Manage bank account" onPress={() => router.push('/bank-accounts')} style={{ flex: 1, minHeight: 78, borderRadius: 17, backgroundColor: colors.surfaceSecondary, alignItems: 'center', justifyContent: 'center', gap: 5 }}><Ionicons name="business-outline" size={24} color={colors.text}/><GText weight="bold">Bank account</GText></Pressable>
      <Pressable accessibilityLabel="Payment history" onPress={() => router.push('/payments')} style={{ flex: 1, minHeight: 78, borderRadius: 17, backgroundColor: colors.surfaceSecondary, alignItems: 'center', justifyContent: 'center', gap: 5 }}><Ionicons name="receipt-outline" size={24} color={colors.text}/><GText weight="bold">Payments</GText></Pressable>
    </View>
    <Card><Heading>Add money</Heading><GText tone="muted">{isTest ? 'Use Paystack test checkout to try the full payment flow.' : mode === 'unavailable' ? 'Payment setup is required before you can add money.' : 'Pay securely with Paystack.'}</GText><Input label="Amount (₦)" value={amount} onChange={setAmount} numeric/><Action title={busy ? 'Opening payment…' : 'Open secure payment'} disabled={busy || !amount.trim() || mode === 'unavailable'} run={startTopup}/>{topupId ? <Action secondary title="Check payment status" run={() => verifyTopup()}/> : null}<Notice text={notice}/></Card>
    <View style={{ gap: 3, marginTop: 8 }}><Heading>Activity</Heading><GText tone="muted">Credits, payments, withdrawals and held funds appear here after the server confirms them.</GText></View>
    {entries.length ? entries.map(entry => { const value = Number(entry.amount_kobo ?? entry.amountKobo ?? 0); const credit = value >= 0; return <View key={entry.id} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1, borderColor: colors.border }}><View style={{ width: 43, height: 43, borderRadius: 14, backgroundColor: colors.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={credit ? 'arrow-down' : 'arrow-up'} size={20} color={credit ? colors.success : colors.text}/></View><View style={{ flex: 1, gap: 3 }}><GText weight="bold" numberOfLines={1}>{String(entry.event_key || entry.kind || 'Wallet transaction').replace(/[-_:]/g, ' ')}</GText><GText tone="muted" style={{ fontSize: 11 }}>{String(entry.bucket || 'wallet')} · {entry.created_at ? new Date(entry.created_at).toLocaleString() : ''}</GText></View><GText weight="bold" style={{ color: credit ? colors.success : colors.text }}>{credit ? '+' : '−'}{money(Math.abs(value))}</GText></View>; }) : <Card><Ionicons name="time-outline" size={25} color={colors.textMuted}/><GText weight="bold">No activity yet</GText><GText tone="muted">Your confirmed wallet transactions will appear here.</GText></Card>}
  </QueryState></Member></Page>;
}
