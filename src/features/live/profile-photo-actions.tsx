import { AppSpinner } from '@/features/experience/app-spinner';
import { useRef, useState, type ReactNode } from 'react';
import { Image, Modal, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAuth } from '@/hooks/use-auth';
import { api } from '@/services/api';
import { getApiErrorMessage } from '@/services/api-client';
import { useLive } from './state';
import { pickUpload } from './media';
import { GText } from '@/components/gleenc/text';

export function ProfilePhotoActions({ kind, uri, children }: {
  kind: 'avatar' | 'cover'; uri?: string | null; children: ReactNode;
}) {
  const { colors } = useAppTheme();
  const { refreshSession } = useAuth();
  const live = useLive();
  const lock = useRef(false);
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [success, setSuccess] = useState(false);
  const label = kind === 'avatar' ? 'profile photo' : 'cover photo';
  async function change() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true); setNotice(''); setSuccess(false);
    try {
      if (!(await live.ensure())) return;
      // Dismiss the sheet before presenting the system picker on iOS.
      setOpen(false);
      await new Promise(resolve => setTimeout(resolve, 350));
      const media = await pickUpload(kind);
      if (!media) return;
      await api.account.editProfile(kind === 'avatar' ? { avatarId: media.id } : { coverId: media.id });
      await refreshSession();
      await live.reload();
      live.changed();
      setSuccess(true);
      setNotice(kind === 'avatar' ? 'Profile photo updated.' : 'Cover photo updated.');
    } catch (failure) { setNotice(getApiErrorMessage(failure)); }
    finally { lock.current = false; setBusy(false); }
  }
  return <View style={{ gap: 8 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${label} options`} disabled={busy} onPress={() => {setNotice('');setOpen(true);}}>
      {children}
      {busy ? <View style={[StyleSheet.absoluteFill, styles.overlay]}><AppSpinner color="#fff"/><GText tone="white">Updating photo…</GText></View> : null}
    </Pressable>
    {notice ? <GText accessibilityLiveRegion="polite" style={{color: success ? colors.success : colors.error}}>{notice}</GText> : null}
    <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
      <View style={styles.modal}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close photo options" onPress={() => setOpen(false)}/>
        <View style={[styles.sheet, {backgroundColor: colors.surface}]}>
          <GText weight="bold" style={{fontSize:20}}>Your {label}</GText>
          {uri ? <Pressable style={styles.option} onPress={() => {setOpen(false);setPreview(true);}} accessibilityRole="button"><Ionicons name="expand-outline" size={23} color={colors.text}/><GText>View {label}</GText></Pressable> : null}
          <Pressable style={styles.option} onPress={() => void change()} accessibilityRole="button"><Ionicons name="image-outline" size={23} color={colors.text}/><GText>Change {label}</GText></Pressable>
          <Pressable style={styles.option} onPress={() => setOpen(false)} accessibilityRole="button"><GText tone="muted">Cancel</GText></Pressable>
        </View>
      </View>
    </Modal>
    <Modal visible={preview} animationType="fade" onRequestClose={() => setPreview(false)}>
      <View style={styles.viewer}>
        {uri ? <Image source={{uri}} resizeMode="contain" style={{width:'100%',height:'80%'}}/> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Close photo" onPress={() => setPreview(false)} style={styles.close}><Ionicons name="close" size={28} color="#fff"/></Pressable>
      </View>
    </Modal>
  </View>;
}
const styles = StyleSheet.create({
  overlay:{backgroundColor:'rgba(0,0,0,.6)',justifyContent:'center',alignItems:'center',gap:8,borderRadius:16},
  modal:{flex:1,backgroundColor:'rgba(0,0,0,.45)',justifyContent:'flex-end'},
  sheet:{padding:24,paddingBottom:36,borderTopLeftRadius:28,borderTopRightRadius:28,gap:8},
  option:{minHeight:52,flexDirection:'row',alignItems:'center',gap:14},
  viewer:{flex:1,backgroundColor:'#090909',justifyContent:'center'},
  close:{position:'absolute',top:60,right:20,width:48,height:48,alignItems:'center',justifyContent:'center'},
});
