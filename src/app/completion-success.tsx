import { useEffect } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CompletionScreen } from '@/features/experience/completion-screen';

export default function CompletionSuccess() {
  const { kind, orderId } = useLocalSearchParams<{ kind?: string; orderId?: string }>();
  const router = useRouter();
  const selling = kind === 'selling';
  const delivery = kind === 'delivery';
  const dispatch = kind === 'dispatch';
  const address = kind === 'address';
  const issue = kind === 'issue';
  const bank = kind === 'bank';
  useEffect(() => {
    if (!selling) return;
    const timer = setTimeout(() => router.replace('/verification'), 2500);
    return () => clearTimeout(timer);
  }, [selling, router]);
  return <CompletionScreen
    title={selling ? 'Selling details saved' : delivery ? 'Delivery confirmed' : dispatch ? 'Product dispatched' : address ? 'Address saved' : issue ? 'Issue submitted' : bank ? 'Bank account saved' : 'Profile complete'}
    message={selling ? 'Your store details are saved. Continuing to your verification steps…' : delivery ? 'Handover is verified. View the order for its inspection deadline and report any issue before funds become eligible for release.' : dispatch ? 'The buyer has been notified. They can verify handover when they receive the complete product group.' : address ? 'Your delivery address is ready for your next checkout.' : issue ? 'Your request has been sent for review. A submitted issue is not an approved refund.' : bank ? 'Your verified payout account has been saved.' : 'Your profile is ready. You can now add a profile picture and cover photo from your profile page.'}
    primary={selling ? 'Continue to verification' : delivery || dispatch ? 'View order' : address ? 'View addresses' : issue ? 'View issues' : bank ? 'View bank account' : 'View my profile'}
    onPrimary={() => delivery || dispatch ? router.replace({ pathname: '/order-details', params: { id: orderId || '' } }) : router.replace(selling ? '/verification' : address ? '/addresses' : issue ? '/issues' : bank ? '/bank-accounts' : '/profile')}
    secondary="Start browsing"
    onSecondary={() => router.replace('/home')}
  />;
}
