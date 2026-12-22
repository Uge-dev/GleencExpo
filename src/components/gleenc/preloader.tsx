import * as SplashScreen from "expo-splash-screen";
import { useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  Platform,
  StyleSheet,
  View,
} from "react-native";

import { Colors } from "@/constants/theme";
import { useExperience } from "@/features/experience/experience";

/** The native splash holds the same mark in the same position until this view is laid out. */
export function BrandPreloader({ onComplete }: { onComplete: () => void }) {
  const { reducedMotion } = useExperience();
  const started = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const markScale = useRef(new Animated.Value(1)).current;
  const markTilt = useRef(new Animated.Value(0)).current;
  const halves = useRef(new Animated.Value(0)).current;
  const nameOpacity = useRef(new Animated.Value(1)).current;
  const nameRise = useRef(new Animated.Value(0)).current;
  const haloScale = useRef(new Animated.Value(0.7)).current;
  const haloOpacity = useRef(new Animated.Value(0)).current;
  const screenOpacity = useRef(new Animated.Value(1)).current;
  const animation = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => () => animation.current?.stop(), []);

  function start() {
    if (started.current) return;
    started.current = true;
    // The view is already painted, so the native splash can be removed without a blank frame.
    if (Platform.OS !== "web") void SplashScreen.hideAsync().catch(() => {});
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((reduce) => run(reduce || reducedMotion))
      .catch(() => run(reducedMotion));
  }

  function run(reduceMotion: boolean) {
    const reveal = reduceMotion
      ? Animated.delay(120)
      : Animated.parallel([
          Animated.sequence([
            Animated.timing(halves, {
              toValue: 1,
              duration: 250,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.spring(halves, {
              toValue: 0,
              speed: 17,
              bounciness: 4,
              useNativeDriver: true,
            }),
          ]),
          Animated.sequence([
            Animated.timing(markScale, {
              toValue: 1.12,
              duration: 360,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.spring(markScale, {
              toValue: 1,
              speed: 18,
              bounciness: 5,
              useNativeDriver: true,
            }),
          ]),
          Animated.sequence([
            Animated.timing(markTilt, {
              toValue: -1,
              duration: 230,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.spring(markTilt, {
              toValue: 0,
              speed: 18,
              bounciness: 5,
              useNativeDriver: true,
            }),
          ]),
          Animated.sequence([
            Animated.delay(190),
            Animated.parallel([
              Animated.sequence([
                Animated.timing(nameOpacity, {
                  toValue: 0.72,
                  duration: 160,
                  useNativeDriver: true,
                }),
                Animated.timing(nameOpacity, {
                  toValue: 1,
                  duration: 300,
                  easing: Easing.out(Easing.cubic),
                  useNativeDriver: true,
                }),
              ]),
              Animated.sequence([
                Animated.timing(nameRise, {
                  toValue: -5,
                  duration: 180,
                  useNativeDriver: true,
                }),
                Animated.spring(nameRise, {
                  toValue: 0,
                  speed: 17,
                  bounciness: 3,
                  useNativeDriver: true,
                }),
              ]),
            ]),
          ]),
          Animated.parallel([
            Animated.timing(haloScale, {
              toValue: 1.45,
              duration: 720,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.sequence([
              Animated.timing(haloOpacity, {
                toValue: 0.28,
                duration: 250,
                useNativeDriver: true,
              }),
              Animated.timing(haloOpacity, {
                toValue: 0,
                duration: 470,
                useNativeDriver: true,
              }),
            ]),
          ]),
        ]);
    animation.current = Animated.sequence([
      reveal,
      Animated.delay(reduceMotion ? 90 : 250),
      Animated.timing(screenOpacity, {
        toValue: 0,
        duration: reduceMotion ? 120 : 260,
        useNativeDriver: true,
      }),
    ]);
    animation.current.start(({ finished }) => {
      if (finished) onCompleteRef.current();
    });
  }

  const rotation = markTilt.interpolate({
    inputRange: [-1, 0],
    outputRange: ["-3deg", "0deg"],
  });
  const leftShift = halves.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -10],
  });
  const rightShift = halves.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 10],
  });
  return (
    <Animated.View
      accessible
      accessibilityLabel="Gleenc"
      onLayout={start}
      style={[styles.screen, { opacity: screenOpacity }]}
    >
      <View style={styles.center}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.halo,
            { opacity: haloOpacity, transform: [{ scale: haloScale }] },
          ]}
        />
        <Animated.View
          style={[
            styles.mark,
            { transform: [{ scale: markScale }, { rotate: rotation }] },
          ]}
        >
          <Animated.View
            style={[styles.half, { transform: [{ translateX: leftShift }] }]}
          >
            <Image
              source={require("../../assets/images/gleenc-logo.png")}
              style={styles.halfImage}
              resizeMode="stretch"
            />
          </Animated.View>
          <Animated.View
            style={[styles.half, { transform: [{ translateX: rightShift }] }]}
          >
            <Image
              source={require("../../assets/images/gleenc-logo.png")}
              style={[styles.halfImage, { left: -65 }]}
              resizeMode="stretch"
            />
          </Animated.View>
        </Animated.View>
        <Animated.Text
          style={[
            styles.name,
            { opacity: nameOpacity, transform: [{ translateY: nameRise }] },
          ]}
        >
          Gleenc
        </Animated.Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 1000,
    elevation: 1000,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.light.red,
  },
  center: {
    width: 220,
    height: 134,
    alignItems: "center",
    justifyContent: "center",
  },
  mark: { width: 130, height: 130, flexDirection: "row" },
  half: { width: 65, height: 130, overflow: "hidden" },
  halfImage: { position: "absolute", left: 0, top: 0, width: 130, height: 130 },
  halo: {
    position: "absolute",
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: "#FFE76A",
  },
  name: {
    position: "absolute",
    top: 118,
    alignSelf: "center",
    color: "#FFFFFF",
    fontFamily: "ReoSans-Bold",
    fontSize: 38,
    letterSpacing: -1.8,
    includeFontPadding: false,
  },
});
