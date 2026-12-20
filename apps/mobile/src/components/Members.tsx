import type { User } from "@shoplist/api-client";
import { presenceRoster } from "@shoplist/core";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useColors } from "../theme";
import { Avatar } from "./Avatar";

export interface MembersProps {
  members: User[];
  online: User[];
  currentUserId: string;
  max?: number;
  /** Dotknięcie otwiera listę osób. */
  onPress?: () => void;
}

/** Kto jest na liście i kto ma ją teraz otwartą. Logika (kolejność, stan) z core, jak na webie. */
export function Members({ members, online, currentUserId, max = 4, onPress }: MembersProps) {
  const c = useColors();
  const { people, known, onlineCount } = presenceRoster(members, online);
  const shown = people.slice(0, max);
  const hidden = people.length - shown.length;
  const label = (u: User) => (u.id === currentUserId ? `${u.display_name} (ty)` : u.display_name);
  const onlineNames = people.filter((p) => p.online).map((p) => label(p.user));

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityHint={onPress ? "Pokazuje osoby na liście" : undefined}
      accessibilityLabel={
        known ? `Online: ${onlineNames.join(", ")}` : `Na liście: ${people.map((p) => label(p.user)).join(", ")}`
      }
    >
      {known && (
        <Text style={[styles.count, { color: c.muted }]}>
          Online: {onlineCount}
          {people.length > onlineCount ? ` z ${people.length}` : ""}
        </Text>
      )}
      <View style={styles.avatars}>
        {shown.map(({ user, online: isOnline }) => (
          <Avatar
            key={user.id}
            user={user}
            status={isOnline === null ? undefined : isOnline ? "online" : "away"}
            style={styles.overlap}
          />
        ))}
        {hidden > 0 && (
          <View style={[styles.more, styles.overlap, { backgroundColor: c.line, borderColor: c.bg }]}>
            <Text style={[styles.moreText, { color: c.ink }]}>+{hidden}</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  count: { fontSize: 14, fontWeight: "600" },
  avatars: { flexDirection: "row", paddingLeft: 6 },
  overlap: { marginLeft: -6 }, // kółka nachodzą na siebie, jak na webie
  more: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  moreText: { fontSize: 11, fontWeight: "700" },
});
