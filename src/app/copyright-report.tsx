import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { api } from '@/services/api';
import { Page, Card, Heading, GText, Input, Chips, Action, Notice, Toggle } from '@/features/live/ui';

export default function CopyrightReportPage() {
  const params = useLocalSearchParams<{ kind?: string; targetId?: string; contentUrl?: string }>();
  const [claimantName, setClaimantName] = useState('');
  const [claimantEmail, setClaimantEmail] = useState('');
  const [workTitle, setWorkTitle] = useState('');
  const [workDetails, setWorkDetails] = useState('');
  const [targetKind, setTargetKind] = useState(['product', 'post', 'story'].includes(params.kind || '') ? params.kind! : 'product');
  const [targetId, setTargetId] = useState(params.targetId || '');
  const [contentUrl, setContentUrl] = useState(params.contentUrl || '');
  const [signature, setSignature] = useState('');
  const [declaration, setDeclaration] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const valid = claimantName.trim().length >= 2 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(claimantEmail.trim()) && workTitle.trim().length >= 2 && workDetails.trim().length >= 20 && !!targetId.trim() && /^https?:\/\//.test(contentUrl.trim()) && signature.trim().length >= 2 && declaration;

  return <Page title="Copyright notice"><Card>
    <Heading>Report your work</Heading>
    <GText tone="muted">Use this form if you own the rights or are authorised to act for the rights holder. The team will review the notice.</GText>
    {submitted ? <Notice text="Your notice was submitted for review."/> : <>
      <Input label="Your legal name" value={claimantName} onChange={setClaimantName} maxLength={160}/>
      <Input label="Contact email" value={claimantEmail} onChange={setClaimantEmail} maxLength={254}/>
      <Input label="Original work title" value={workTitle} onChange={setWorkTitle} maxLength={240}/>
      <Input label="Describe the original work and your rights" value={workDetails} onChange={setWorkDetails} multiline maxLength={4000}/>
      <GText weight="bold">Where is the content?</GText>
      <Chips items={['product', 'post', 'story']} value={targetKind} onChange={setTargetKind}/>
      <Input label="Content ID" value={targetId} onChange={setTargetId} maxLength={100}/>
      <Input label="Content URL" value={contentUrl} onChange={setContentUrl} maxLength={1000}/>
      <Input label="Your electronic signature" value={signature} onChange={setSignature} maxLength={160}/>
      <Toggle title="I am the rights holder or authorised agent, and I believe this use is unauthorised." value={declaration} onChange={setDeclaration}/>
      <Action title="Submit copyright notice" disabled={!valid} run={async () => {
        await api.request('/copyright/notices', { method: 'POST', body: { claimantName: claimantName.trim(), claimantEmail: claimantEmail.trim(), workTitle: workTitle.trim(), workDetails: workDetails.trim(), targetKind, targetId: targetId.trim(), contentUrl: contentUrl.trim(), declaration: true, signature: signature.trim() } });
        setSubmitted(true);
      }}/>
    </>}
  </Card></Page>;
}
