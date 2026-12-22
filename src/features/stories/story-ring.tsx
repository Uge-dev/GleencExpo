import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

export function StoryRing({ size, active, children }: { size: number; active: boolean; children: ReactNode }) {
  const outer = size + 8;
  return <View style={{ width: outer, height: outer, alignItems: 'center', justifyContent: 'center' }}>
    {active ? <Svg width={outer} height={outer} style={{ position: 'absolute' }}><Defs><LinearGradient id="story-ring" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#F43432"/><Stop offset="0.5" stopColor="#FF6334"/><Stop offset="1" stopColor="#FFB234"/></LinearGradient></Defs><Circle cx={outer / 2} cy={outer / 2} r={outer / 2 - 2} stroke="url(#story-ring)" strokeWidth={3.5} fill="none"/></Svg> : null}
    {children}
  </View>;
}
