import { useEffect, useRef } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';
import { useAppTheme } from '@/hooks/use-app-theme';

export function AppSpinner({ color, size = 'small', style }: { color?: string; size?: 'small' | 'large' | number; style?: StyleProp<ViewStyle> }) {
  const { colors } = useAppTheme();
  const turn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.loop(Animated.timing(turn, { toValue: 1, duration: 750, useNativeDriver: true }));
    animation.start();
    return () => animation.stop();
  }, [turn]);
  const diameter = typeof size === 'number' ? size : size === 'large' ? 28 : 18;
  const tint = color || colors.primary;
  return <Animated.View accessibilityRole="progressbar" accessibilityLabel="Loading" style={[{ width: diameter, height: diameter, borderRadius: diameter / 2, borderWidth: Math.max(2, diameter / 10), borderColor: tint, borderTopColor: 'transparent', transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }, style]}/>;
}
