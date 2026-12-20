import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { ListSummary } from "@shoplist/api-client";
import { plural, relativeTime, useAuth, useLists } from "@shoplist/core";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { AccountSheet } from "../components/AccountSheet";
import { EmptyArt } from "../components/EmptyArt";
import type { RootStackParamList } from "../navigation";
import { useColors } from "../theme";

type Props = NativeStackScreenProps<RootStackParamList, "Lists">;

export function ListsScreen({ navigation }: Props) {
  const { user, logout } = useAuth();
  const { lists, loading, error, refresh, createList } = useLists();
  const c = useColors();
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const isGuest = user?.is_guest ?? false;

  // Gość nie ma hasła: po wylogowaniu nie wróci już do tego profilu ani jego list.
  const confirmLogout = () => {
    if (!isGuest) {
      void logout();
      return;
    }
    Alert.alert("Wylogować?", "Jesteś gościem. Po wylogowaniu stracisz dostęp do swoich list.", [
      { text: "Zapisz konto", onPress: () => setAccountOpen(true) },
      { text: "Anuluj", style: "cancel" },
      { text: "Wyloguj", style: "destructive", onPress: () => void logout() },
    ]);
  };

  // Listy nie mają kanału na żywo: odświeżamy przy każdym powrocie na ekran.
  // Pierwsze wejście pomijamy, bo useLists pobiera listy przy starcie.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void refresh();
    }, [refresh]),
  );

  const create = async () => {
    const trimmed = name.trim();
    if (!trimmed || creating) return;
    setCreating(true);
    setCreateError(null);
    try {
      const list = await createList(trimmed);
      setName("");
      Keyboard.dismiss();
      navigation.navigate("List", { listId: list.id, name: list.name });
    } catch {
      setCreateError("Nie udało się utworzyć listy. Sprawdź połączenie.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <>
      <FlatList
        style={{ backgroundColor: c.bg }}
        contentContainerStyle={styles.content}
        data={lists}
        keyExtractor={(list) => list.id}
        refreshing={loading && lists.length > 0}
        onRefresh={() => void refresh()}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.topRow}>
              <Text style={[styles.hello, { color: c.muted }]}>
                Cześć, {user?.display_name}
                {user?.username ? ` · @${user.username}` : ""}
              </Text>
              <Pressable onPress={confirmLogout} hitSlop={12} accessibilityRole="button">
                <Text style={[styles.link, { color: c.muted }]}>Wyloguj</Text>
              </Pressable>
            </View>

            {isGuest && (
              <View style={[styles.banner, { backgroundColor: c.accentSoft }]}>
                <Text style={[styles.bannerText, { color: c.ink }]}>
                  <Text style={styles.bold}>Jesteś gościem.</Text> Zapisz konto, żeby wejść na swoje listy z innego
                  telefonu.
                </Text>
                <Pressable
                  onPress={() => setAccountOpen(true)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.bannerButton, { borderColor: c.line, opacity: pressed ? 0.6 : 1 }]}
                >
                  <Text style={[styles.link, { color: c.ink }]}>Zapisz konto</Text>
                </Pressable>
              </View>
            )}

            <View style={styles.newRow}>
              <TextInput
                value={name}
                onChangeText={setName}
                onSubmitEditing={create}
                placeholder="Nowa lista, np. Biedronka"
                placeholderTextColor={c.muted}
                maxLength={80}
                returnKeyType="done"
                accessibilityLabel="Nazwa nowej listy"
                style={[styles.input, { color: c.ink, backgroundColor: c.paper, borderColor: c.line }]}
              />
              <Pressable
                onPress={create}
                disabled={!name.trim() || creating}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.button,
                  { backgroundColor: c.accent, opacity: !name.trim() || creating ? 0.45 : pressed ? 0.85 : 1 },
                ]}
              >
                <Text style={[styles.buttonText, { color: c.accentInk }]}>Utwórz</Text>
              </Pressable>
            </View>

            {createError && <Text style={[styles.error, { color: c.marker }]}>{createError}</Text>}

            <Pressable
              onPress={() => {
                Keyboard.dismiss();
                navigation.navigate("Scan");
              }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.scanButton, { borderColor: c.line, opacity: pressed ? 0.6 : 1 }]}
            >
              <Text style={[styles.buttonText, { color: c.ink }]}>Dołącz do listy kodem QR</Text>
            </Pressable>
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={c.ink} style={styles.empty} />
          ) : error ? (
            <View style={styles.empty}>
              <Text style={{ color: c.ink }}>Nie udało się wczytać list. Sprawdź połączenie.</Text>
              <Pressable onPress={() => void refresh()} accessibilityRole="button">
                <Text style={[styles.link, { color: c.ink }]}>Spróbuj ponownie</Text>
              </Pressable>
            </View>
          ) : (
            // Ta sama karta pustego stanu co na webie: ilustracja, pogrubiony tytuł, podpowiedź.
            <View style={[styles.emptyCard, { backgroundColor: c.paper }]}>
              <EmptyArt kind="lists" colors={c} />
              <Text style={[styles.emptyTitle, { color: c.ink }]}>Nie masz jeszcze żadnej listy</Text>
              <Text style={[styles.emptyBody, { color: c.muted }]}>
                Utwórz pierwszą powyżej albo zeskanuj kod QR od znajomego.
              </Text>
            </View>
          )
        }
        renderItem={({ item }) => (
          // Lista jako karta (jak na webie): nazwa, „kiedy zmieniona” i strzałka „otwórz”.
          <Pressable
            onPress={() => navigation.navigate("List", { listId: item.id, name: item.name })}
            accessibilityRole="button"
            accessibilityLabel={`${item.name}, ${listMeta(item)}`}
            style={({ pressed }) => [
              styles.row,
              { backgroundColor: c.paper, borderColor: c.line, transform: [{ scale: pressed ? 0.98 : 1 }] },
            ]}
          >
            {/* Inicjał listy w kwadraciku w kolorze akcentu (jak na webie). */}
            <View style={[styles.initial, { backgroundColor: c.accentSoft }]}>
              <Text style={[styles.initialText, { color: c.accent }]}>
                {item.name.trim().charAt(0).toUpperCase() || "?"}
              </Text>
            </View>
            <View style={styles.rowText}>
              <Text style={[styles.rowName, { color: c.ink }]} numberOfLines={1}>
                {item.name}
              </Text>
              <Text style={[styles.rowMeta, { color: c.muted }]} numberOfLines={1}>
                {listMeta(item)}
              </Text>
              {item.item_count > 0 && (
                <View style={[styles.progress, { backgroundColor: c.grid }]}>
                  <View
                    style={[
                      styles.progressFill,
                      { backgroundColor: c.accent, width: `${(item.checked_count / item.item_count) * 100}%` },
                    ]}
                  />
                </View>
              )}
            </View>
            <Text style={[styles.chevron, { color: c.muted }]}>›</Text>
          </Pressable>
        )}
      />
      <AccountSheet visible={accountOpen} onClose={() => setAccountOpen(false)} />
    </>
  );
}

/** „2/5 kupione · 3 osoby · 5 min temu” (jak na webie). */
function listMeta(list: ListSummary): string {
  const parts = [list.item_count === 0 ? "pusta" : `${list.checked_count}/${list.item_count} kupione`];
  if (list.member_count > 1) parts.push(`${list.member_count} ${plural(list.member_count, "osoba", "osoby", "osób")}`);
  parts.push(relativeTime(list.updated_at));
  return parts.join(" · ");
}

const styles = StyleSheet.create({
  initial: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  initialText: { fontSize: 18, fontWeight: "700" },
  content: { padding: 16, paddingBottom: 48 },
  header: { gap: 14, marginBottom: 16 },
  topRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  hello: { fontSize: 15, fontWeight: "600" },
  link: { fontSize: 15, fontWeight: "600" },
  newRow: { flexDirection: "row", gap: 8 },
  input: { flex: 1, minWidth: 0, minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, fontSize: 16 },
  button: { minHeight: 48, paddingHorizontal: 18, borderRadius: 14, justifyContent: "center" },
  buttonText: { fontSize: 16, fontWeight: "700" },
  scanButton: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  error: { fontWeight: "600" },
  banner: { borderRadius: 16, padding: 14, gap: 10 },
  bannerText: { fontSize: 15, lineHeight: 21 },
  bold: { fontWeight: "700" },
  bannerButton: {
    alignSelf: "flex-start",
    minHeight: 40,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: 999,
    justifyContent: "center",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 72,
    marginBottom: 10,
    paddingVertical: 12,
    paddingLeft: 14,
    paddingRight: 14,
    gap: 12,
    borderWidth: 1,
    borderRadius: 18,
    // Delikatny cień jak --shadow na webie (Android rysuje go przez elevation).
    elevation: 1,
    shadowColor: "#17231d",
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  rowName: { fontSize: 18, fontWeight: "600" },
  rowMeta: { fontSize: 13 },
  progress: { height: 4, borderRadius: 2, overflow: "hidden", marginTop: 4 },
  progressFill: { height: "100%", borderRadius: 2 },
  chevron: { fontSize: 26, marginLeft: 12 },
  empty: { paddingVertical: 32, gap: 8 },
  emptyCard: { alignItems: "center", gap: 4, paddingVertical: 28, paddingHorizontal: 20, borderRadius: 18 },
  emptyTitle: { fontSize: 17, fontWeight: "700", textAlign: "center" },
  emptyBody: { fontSize: 15, lineHeight: 21, textAlign: "center" },
});
