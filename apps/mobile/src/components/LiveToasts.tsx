import type { Notice } from "@shoplist/core";
import { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";

import { useColors } from "../theme";
import { Avatar } from "./Avatar";

/** Po ilu ms powiadomienie znika samo (tak samo jak na webie). */
export const NOTICE_MS = 4000;

export interface LiveToastsProps {
  notices: Notice[];
  onDismiss: (id: number) => void;
}

/** Powiadomienia o tym, co robią inni („Ania dodaje „Mleko””), u góry ekranu listy. */
export function LiveToasts({ notices, onDismiss }: LiveToastsProps) {
  return (
    // box-none: pusty obszar nie blokuje dotyku listy pod spodem, same toasty tak.
    // accessibilityLiveRegion: TalkBack przeczyta nowe powiadomienie bez przerywania.
    <View style={styles.wrap} pointerEvents="box-none" accessibilityLiveRegion="polite">
      {notices.map((notice) => (
        <LiveToast key={notice.id} notice={notice} onDismiss={onDismiss} />
      ))}
    </View>
  );
}

function LiveToast({ notice, onDismiss }: { notice: Notice; onDismiss: (id: number) => void }) {
  const c = useColors();
  // Wjazd z góry: wartość 0..1 poza stanem Reacta, animuje ją natywny wątek UI.
  const appear = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(appear, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    const timer = setTimeout(() => onDismiss(notice.id), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [appear, notice.id, onDismiss]);

  return (
    <Animated.View
      style={{
        opacity: appear,
        transform: [{ translateY: appear.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) }],
      }}
    >
      <Pressable
        onPress={() => onDismiss(notice.id)}
        accessibilityRole="button"
        accessibilityHint="Zamyka powiadomienie"
        style={[styles.toast, { backgroundColor: c.paper, borderColor: c.line }]}
      >
        <Avatar user={notice.actor} />
        <Text style={[styles.text, { color: c.ink }]} numberOfLines={1}>
          {notice.text}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", top: 8, left: 12, right: 12, alignItems: "center", gap: 8 },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    maxWidth: "100%",
    paddingVertical: 6,
    paddingLeft: 6,
    paddingRight: 16,
    borderWidth: 1,
    borderRadius: 999,
    elevation: 4, // cień na Androidzie
  },
  text: { flexShrink: 1, fontSize: 15, fontWeight: "600" },
});
