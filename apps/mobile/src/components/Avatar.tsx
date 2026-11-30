import type { User } from "@shoplist/api-client";
import { initials, personColor } from "@shoplist/core";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { useColors } from "../theme";

export interface AvatarProps {
  user: User;
  /** online: zielona kropka, away: wyszarzone, undefined: bez statusu. */
  status?: "online" | "away";
  /** Średnica w punktach (domyślnie 32; „kto dodał” przy produkcie: 22). */
  size?: number;
  style?: StyleProp<ViewStyle>;
}

/** Kółko z inicjałami w stałym kolorze osoby: ten sam kolor co na webie. */
export function Avatar({ user, status, size = 32, style }: AvatarProps) {
  const c = useColors();
  return (
    <View
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: personColor(user.id), borderColor: c.bg },
        status === "away" && styles.away,
        style,
      ]}
      accessible={false}
    >
      <Text style={[styles.text, { fontSize: Math.round(size * 0.38) }]}>{initials(user.display_name)}</Text>
      {status === "online" && <View style={[styles.dot, { backgroundColor: c.live, borderColor: c.bg }]} />}
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  // React Native nie ma filtra „grayscale”, więc „poza listą” to sama przezroczystość.
  away: { opacity: 0.35 },
  text: { color: "#ffffff", fontSize: 12, fontWeight: "700" },
  dot: {
    position: "absolute",
    right: -3,
    bottom: -3,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
  },
});
