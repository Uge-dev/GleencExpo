import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GText } from '@/components/gleenc/text';
import { useAppTheme } from '@/hooks/use-app-theme';

const groups = [
  ['Faces', '😀 😃 😄 😁 😆 😅 😂 🤣 😊 🙂 🙃 😉 😇 🥰 😍 🤩 😘 😗 😋 😛 😜 🤪 😎 🥸 🤔 🤗 🤭 🫢 🤫 🤥 😶 😐 😑 🙄 😏 😣 😥 😮 🤯 😴 🥱 😪 😵 😭 😢 😤 😡 🤬 😱 😨 😰 🥶 🥵 🤢 🤮 🤧 😷 🤒 🤕 🥳 🥹 🫠'],
  ['Hands', '👍 👎 👌 🤌 🤏 ✌️ 🤞 🫰 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 🤝 🙏 👏 🙌 🫶 💪 🫵 ✍️ 💅'],
  ['Hearts', '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 🩷 🩵 🩶 💔 ❤️‍🔥 ❤️‍🩹 💕 💞 💓 💗 💖 💘 💝 💟 ❣️ 💯 ✨ ⭐ 🌟 💫 🔥'],
  ['People', '👶 🧒 👦 👧 🧑 👩 👨 👴 👵 👨‍🦰 👩‍🦱 👩‍🦳 👨‍🦲 👩‍🎓 👨‍🎓 👩‍💻 👨‍💻 👩‍🍳 👨‍🍳 👩‍⚕️ 👨‍⚕️ 👸 🤴 🦸 🦹 🧙 🧚 🧜 👼'],
  ['Animals', '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦋 🐝 🐞 🐢 🐍 🦎 🐙 🦀 🐬 🐳 🦈 🦓 🐘 🦒 🦘'],
  ['Food', '🍎 🍊 🍋 🍌 🍉 🍇 🍓 🫐 🍒 🍑 🥭 🍍 🥑 🍅 🥕 🌽 🍞 🥐 🧀 🍔 🍟 🍕 🌭 🌮 🌯 🍗 🍖 🍝 🍜 🍣 🍤 🍩 🍪 🎂 ☕ 🧃'],
  ['Places', '🌍 🌎 🌏 🌈 ☀️ 🌤️ 🌧️ ⛈️ ❄️ 🌊 🌴 🌵 🌺 🌻 🌸 🌹 🌃 🌆 🏠 🏡 🏫 🏥 🏪 🏝️ 🏖️ ⛰️ 🚗 🚕 🚌 🚆 ✈️ 🚀 🚢'],
  ['Activities', '⚽ 🏀 🏈 ⚾ 🎾 🏐 🏓 🥊 🎮 🎲 🎯 🎨 🎭 🎤 🎧 🎵 🎶 🎸 🎹 🥁 🎬 📷 📱 💻 📚 🎁 🎉 🎊 🎈 🏆 🥇'],
  ['Symbols', '✅ ❌ ❗ ❓ ⚠️ 💬 💭 🗨️ 🔔 🔕 🔒 🔓 📌 📍 📣 📢 ➕ ➖ ➡️ ⬅️ ⬆️ ⬇️ 🔄 🔁 ✔️ ☑️ ♻️ ⏰ ⌛ 💡 💰 🛒'],
] as const;

export function StickerPicker({ onPick, onClose }: { onPick: (sticker: string) => void; onClose: () => void }) {
  const { colors } = useAppTheme();
  const [selected, setSelected] = useState<number>(0);
  return <View style={{ maxHeight: 265, backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.border }}>
    <View style={{ flexDirection: 'row', alignItems: 'center' }}><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5, padding: 8 }}>
      {groups.map(([label], index) => <Pressable key={label} accessibilityLabel={`${label} stickers`} onPress={() => setSelected(index)} style={{ paddingVertical: 7, paddingHorizontal: 11, borderRadius: 16, backgroundColor: index === selected ? colors.primary : colors.surfaceSecondary }}><GText style={{ fontSize: 12, color: index === selected ? '#fff' : colors.text }}>{label}</GText></Pressable>)}
    </ScrollView><Pressable accessibilityLabel="Close sticker picker" onPress={onClose} style={{ padding: 10 }}><Ionicons name="close" size={20} color={colors.text}/></Pressable></View>
    <ScrollView keyboardShouldPersistTaps="always" contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', padding: 6, paddingBottom: 15 }}>
      {groups[selected][1].split(' ').map((emoji, index) => <Pressable key={`${emoji}-${index}`} accessibilityLabel={`Insert ${emoji}`} onPress={() => onPick(emoji)} style={{ width: '12.5%', minHeight: 46, alignItems: 'center', justifyContent: 'center' }}><GText style={{ fontSize: 26 }}>{emoji}</GText></Pressable>)}
    </ScrollView>
  </View>;
}
