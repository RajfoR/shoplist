import type { User } from "@shoplist/api-client";
import { presenceRoster } from "@shoplist/core";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "../theme";
import { Avatar } from "./Avatar";

export interface MembersSheetProps {
  visible: boolean;
  members: User[];
  online: User[];
  ownerId: string;
  currentUserId: string;
  onRemove: (userId: string) => void;
  onClose: () => void;
}

/** „Osoby na liście” (jak na webie): kto jest członkiem, kto online; właściciel może kogoś usunąć. */
export function MembersSheet({
  visible,
  members,
  online,
  ownerId,
  currentUserId,
  onRemove,
  onClose,
}: MembersSheetProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { people, known } = presenceRoster(members, online);
  const isOwner = currentUserId === ownerId;

  const confirmRemove = (user: User) => {
    // Systemowy dialog Androida: operacja ważna, więc wymaga potwierdzenia.
    Alert.alert(
      `Usunąć ${user.display_name}?`,
      "Ta osoba od razu straci dostęp do listy.",
      [
        { text: "Anuluj", style: "cancel" },
        {
          text: "Usuń",
          style: "destructive",
          onPress: () => onRemove(user.id),
        },
      ],
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityLabel="Zamknij"
      >
        <Pressable
          style={[
            styles.sheet,
            {
              backgroundColor: c.paper,
              paddingBottom: Math.max(insets.bottom, 20),
            },
          ]}
          onPress={() => undefined}
        >
          <Text style={[styles.title, { color: c.ink }]}>Osoby na liście</Text>
          <ScrollView style={styles.list}>
            {people.map(({ user, online: isOnline }) => {
              const status = [
                user.id === ownerId ? "właściciel" : null,
                known ? (isOnline ? "online" : "offline") : null,
              ]
                .filter(Boolean)
                .join(" · ");
              return (
                <View key={user.id} style={styles.row}>
                  <Avatar
                    user={user}
                    size={36}
                    status={isOnline ? "online" : undefined}
                  />
                  <View style={styles.text}>
                    <Text
                      style={[styles.name, { color: c.ink }]}
                      numberOfLines={1}
                    >
                      {user.display_name}
                      {user.id === currentUserId ? " (ty)" : ""}
                    </Text>
                    {status ? (
                      <Text style={[styles.status, { color: c.muted }]}>
                        {status}
                      </Text>
                    ) : null}
                  </View>
                  {isOwner && user.id !== ownerId && (
                    <Pressable
                      onPress={() => confirmRemove(user)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Usuń ${user.display_name} z listy`}
                      style={({ pressed }) => [
                        styles.remove,
                        { borderColor: c.line, opacity: pressed ? 0.6 : 1 },
                      ]}
                    >
                      <Text style={[styles.removeText, { color: c.marker }]}>
                        Usuń
                      </Text>
                    </Pressable>
                  )}
                </View>
              );
            })}
          </ScrollView>
          {isOwner && (
            <Text style={[styles.hint, { color: c.muted }]}>
              Usunięta osoba od razu traci dostęp. Może wrócić tylko przez link
              lub kod QR zaproszenia.
            </Text>
          )}
          <Pressable
            onPress={onClose}
            hitSlop={8}
            accessibilityRole="button"
            style={styles.closeWrap}
          >
            <Text style={[styles.close, { color: c.muted }]}>Zamknij</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(10,12,16,0.5)",
  },
  sheet: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 22,
    gap: 12,
    maxHeight: "80%",
  },
  title: { fontSize: 22, fontWeight: "700" },
  list: { flexGrow: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60 },
  text: { flex: 1, minWidth: 0 },
  name: { fontSize: 16, fontWeight: "600" },
  status: { fontSize: 13 },
  remove: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: 999,
    justifyContent: "center",
  },
  removeText: { fontSize: 14, fontWeight: "600" },
  hint: { fontSize: 13, lineHeight: 18 },
  closeWrap: { alignSelf: "center" },
  close: { fontSize: 15, fontWeight: "600", paddingVertical: 4 },
});
