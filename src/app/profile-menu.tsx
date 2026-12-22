import { useRouter } from 'expo-router';
import { Action, Card, Heading, Page, Row } from '@/features/live/ui';
import { useAuth } from '@/hooks/use-auth';

export default function ProfileMenuPage() {
  const router = useRouter();
  const { signOut } = useAuth();
  return <Page title="More details">
    <Card>
      <Heading>Your selling tools</Heading>
      <Row title="Selling details" detail="Store profile, selling preferences and verification" icon="storefront-outline" onPress={() => router.push('/selling-settings')}/>
      <Row title="My products" detail="Manage listings, stock and availability" icon="grid-outline" onPress={() => router.push('/manage-products')}/>
      <Row title="Product orders" detail="Review and fulfil orders from your customers" icon="bag-check-outline" onPress={() => router.push('/seller-orders')}/>
      <Row title="Menu and prices" detail="Manage reusable item, pack and menu prices" icon="restaurant-outline" onPress={() => router.push({ pathname: '/catalogue', params: { manage: '1' } })}/>
      <Row title="Price offers" detail="Review private proposals and accepted prices" icon="pricetag-outline" onPress={() => router.push('/offers')}/>
    </Card>
    <Card>
      <Heading>Account</Heading>
      <Row title="Edit profile" detail="Name, bio, location and storefront" icon="person-outline" onPress={() => router.push('/edit-profile')}/>
      <Row title="Settings" detail="Privacy, notifications and appearance" icon="settings-outline" onPress={() => router.push('/settings')}/>
      <Row title="Orders" detail="Your purchases" icon="receipt-outline" onPress={() => router.push('/orders')}/>
      <Row title="Cart" detail="Review products you added" icon="bag-handle-outline" onPress={() => router.push('/cart')}/>
      <Row title="Wallet" detail="Balance and transactions" icon="wallet-outline" onPress={() => router.push('/wallet')}/>
      <Row title="Payments" detail="Payment activity and receipts" icon="card-outline" onPress={() => router.push('/payments')}/>
      <Row title="Delivery addresses" detail="Manage saved delivery locations" icon="location-outline" onPress={() => router.push('/addresses')}/>
      <Row title="Purchased downloads" detail="Your digital files and licences" icon="document-outline" onPress={() => router.push('/digital-library')}/>
      <Row title="Reshare earnings" detail="Analytics, pending commission and payouts" icon="repeat-outline" onPress={() => router.push('/reshare-earnings')}/>
      <Row title="Alerts and messages" detail="Notifications and conversations" icon="notifications-outline" onPress={() => router.push('/alerts')}/>
    </Card>
    <Card><Action title="Sign out" secondary run={async () => { await signOut(); router.replace('/home'); }}/></Card>
  </Page>;
}
