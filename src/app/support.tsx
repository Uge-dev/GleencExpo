import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useAuth } from '@/hooks/use-auth';
import { useAppTheme } from '@/hooks/use-app-theme';
import { apiRequest, getApiErrorMessage } from '@/services/api-client';
import { Page, Card, Heading, GText, Input, Button, Member, Notice } from '@/features/live/ui';

type SupportMessage = { id: string; senderId: string; body: string; createdAt: string };
type ConversationResponse = { conversation: { id: string } };
type MessagesResponse = { messages: SupportMessage[] };

export default function SupportPage() {
  const { user } = useAuth();
  const { colors } = useAppTheme();
  const [conversationId, setConversationId] = useState('');
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sendLock = useRef(false);

  const refresh = useCallback(async (id: string) => {
    const result = await apiRequest<MessagesResponse>(`/messages/conversations/${encodeURIComponent(id)}/messages`);
    setMessages(result.messages || []);
  }, []);

  useEffect(() => {
    let active = true;
    setConversationId('');
    setMessages([]);
    if (!user?.id) return;
    setBusy(true);
    apiRequest<ConversationResponse>('/messages/conversations', {
      method: 'POST', body: JSON.stringify({ contextType: 'support' }),
    }).then(async result => {
      if (!active) return;
      setConversationId(result.conversation.id);
      await refresh(result.conversation.id);
    }).catch(cause => { if (active) setError(getApiErrorMessage(cause)); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [user?.id, refresh]);

  async function send() {
    const body = draft.trim();
    if (!conversationId || !body || sendLock.current) return;
    sendLock.current = true;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/messages/conversations/${encodeURIComponent(conversationId)}/messages`, {
        method: 'POST', body: JSON.stringify({ body }),
      });
      setDraft('');
      await refresh(conversationId);
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    } finally {
      sendLock.current = false;
      setBusy(false);
    }
  }

  return <Page title="Gleenc support"><Member>
    <Card><Heading>How can we help?</Heading><GText tone="muted">Your messages go to the Gleenc support team.</GText></Card>
    <Notice text={error}/>
    {messages.map(message => <View key={message.id} style={{ alignSelf: message.senderId === user?.id ? 'flex-end' : 'flex-start', maxWidth: '86%', padding: 12, borderRadius: 14, backgroundColor: message.senderId === user?.id ? colors.surfaceSecondary : colors.surface, borderColor: colors.border, borderWidth: 1 }}><GText>{message.body}</GText><GText tone="muted" style={{ fontSize: 11, marginTop: 5 }}>{new Date(message.createdAt).toLocaleString()}</GText></View>)}
    {!messages.length && !busy && !error ? <GText tone="muted">Start a conversation with support.</GText> : null}
    <Input label="Message support" value={draft} onChange={setDraft} multiline maxLength={1600}/>
    <Button title={busy ? 'Please wait…' : 'Send message'} disabled={busy || !conversationId || !draft.trim()} onPress={() => void send()}/>
    <Button title="Refresh conversation" secondary disabled={!conversationId || busy} onPress={() => void refresh(conversationId).catch(cause => setError(getApiErrorMessage(cause)))}/>
  </Member></Page>;
}
