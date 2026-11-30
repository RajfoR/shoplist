import { useHeaderHeight } from "@react-navigation/elements";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { Category } from "@shoplist/api-client";
import {
  DEFAULT_CATEGORY,
  groupByCategory,
  guessCategory,
  useAuth,
  useList,
  type ConnectionStatus,
} from "@shoplist/core";
import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AddItemForm } from "../components/AddItemForm";
import { InviteSheet } from "../components/InviteSheet";
import { LiveToasts } from "../components/LiveToasts";
import { Members } from "../components/Members";
import { ItemRow } from "../components/ItemRow";
import { ProductScanner } from "../components/ProductScanner";
import { joinUrl } from "../config";
import { describeError } from "../errors";
import type { RootStackParamList } from "../navigation";
import { useColors, type Colors } from "../theme";

type Props = NativeStackScreenProps<RootStackParamList, "List">;

const TOAST_MS = 5000;

export function ListScreen({ route, navigation }: Props) {
  const { listId } = route.params;
  const { user } = useAuth();
  const c = useColors();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();

  // Cała logika: snapshot, WebSocket, optimistic update, rollback.
  const {
    list,
    status,
    connection,
    error,
    clearError,
    resync,
    online,
    notices,
    dismissNotice,
    uploading,
    addItem,
    toggleItem,
    updateItem,
    deleteItem,
    deleteList,
    setPhoto,
    removePhoto,
    clearChecked,
    photoUrl,
  } = useList(listId);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  // Nagłówek: tytuł nadąża za zmianą nazwy (także zrobioną przez kogoś innego),
  // a po prawej przycisk zaproszenia, gdy lista jest już wczytana.
  const listName = list?.name;
  const loaded = list !== null;
  useLayoutEffect(() => {
    navigation.setOptions({
      ...(listName ? { title: listName } : {}),
      headerRight: loaded
        ? () => (
            <Pressable onPress={() => setInviteOpen(true)} hitSlop={10} accessibilityRole="button">
              <Text style={[styles.headerButton, { color: c.ink }]}>Zaproś</Text>
            </Pressable>
          )
        : undefined,
    });
  }, [navigation, listName, loaded, c.ink]);

  // Toast z błędem znika sam po kilku sekundach.
  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(clearError, TOAST_MS);
    return () => clearTimeout(timer);
  }, [error, clearError]);

  if (status === "loading" || (status === "error" && !list)) {
    return (
      <StatusView
        colors={c}
        title={status === "loading" ? undefined : "Nie udało się wczytać listy"}
        body={status === "loading" ? undefined : "Sprawdź połączenie z internetem."}
        action={status === "error" ? { label: "Spróbuj ponownie", onPress: () => void resync() } : undefined}
        onBack={() => navigation.goBack()}
      />
    );
  }
  if (status === "not_found") {
    return (
      <StatusView
        colors={c}
        title="Nie masz dostępu do tej listy"
        body="Lista nie istnieje albo nie jesteś jej członkiem."
        onBack={() => navigation.goBack()}
      />
    );
  }
  if (status === "deleted" || !list || !user) {
    return (
      <StatusView
        colors={c}
        title="Ta lista została usunięta"
        body="Właściciel usunął ją dla wszystkich."
        onBack={() => navigation.goBack()}
      />
    );
  }

  // Do kupienia na górze, pogrupowane według alejek w sklepie (kolejność z core).
  // Kupione zjeżdżają niżej do jednej sekcji „W koszyku”.
  const toBuy = groupByCategory(list.items.filter((i) => !i.checked));
  const inCart = list.items.filter((i) => i.checked);
  const sections = [
    ...toBuy.map(({ category, items }) => ({
      key: category.id,
      title: `${category.emoji} ${category.label}`,
      data: items,
    })),
    ...(inCart.length > 0 ? [{ key: "inCart", title: `W koszyku: ${inCart.length}`, data: inCart }] : []),
  ];

  const isOwner = list.owner_id === user.id;
  // „Kto dodał”: tylko cudze produkty i tylko na wspólnej liście (jak na webie).
  const members = new Map(list.members.map((m) => [m.id, m]));
  const authorOf = (createdBy: string | null) =>
    list.members.length > 1 && createdBy && createdBy !== user.id ? members.get(createdBy) : undefined;

  const confirmClear = () => {
    const n = inCart.length;
    Alert.alert("Wyczyścić kupione?", `${n} ${n === 1 ? "produkt zniknie" : "produkty znikną"} z listy u wszystkich.`, [
      { text: "Anuluj", style: "cancel" },
      { text: "Wyczyść", style: "destructive", onPress: () => void clearChecked() },
    ]);
  };
  const confirmDelete = () =>
    Alert.alert("Usunąć listę?", `„${list.name}” zniknie u wszystkich osób.`, [
      { text: "Anuluj", style: "cancel" },
      { text: "Usuń", style: "destructive", onPress: () => void deleteList() },
    ]);

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: c.bg }]}
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
    >
      <SectionList
        style={styles.flex}
        contentContainerStyle={styles.listContent}
        sections={sections}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          <View style={styles.meta}>
            <LiveBadge status={connection} colors={c} />
            <Members members={list.members} online={online} currentUserId={user.id} />
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionRow}>
            <Text style={[styles.sectionTitle, { color: c.muted }]}>{section.title}</Text>
            {section.key === "inCart" && (
              <Pressable onPress={confirmClear} hitSlop={8} accessibilityRole="button">
                <Text style={[styles.clear, { color: c.muted }]}>Wyczyść kupione</Text>
              </Pressable>
            )}
          </View>
        )}
        renderItem={({ item }) => (
          <View style={{ backgroundColor: c.paper }}>
            <ItemRow
              item={item}
              onToggle={(id) => void toggleItem(id)}
              onUpdate={(id, patch) => void updateItem(id, patch)}
              onDelete={(id) => void deleteItem(id)}
              author={authorOf(item.created_by)}
              photoUri={item.photo ? photoUrl(item.photo) : null}
              // React Native wysyła plik z dysku jako {uri, name, type} w FormData.
              onPhoto={(id, uri) => void setPhoto(id, photoFile(uri))}
              onRemovePhoto={(id) => void removePhoto(id)}
              uploading={uploading.includes(item.id)}
            />
          </View>
        )}
        ListEmptyComponent={
          <Text style={[styles.empty, { color: c.muted }]}>
            🛒 Lista jest pusta. Wpisz pierwszą rzecz w polu na dole ekranu albo zeskanuj kod produktu.
          </Text>
        }
        ListFooterComponent={
          <View style={styles.footer}>
            {list.items.length > 0 && (
              <Text style={[styles.hint, { color: c.muted }]}>
                Dotknij produktu, żeby go odhaczyć. Przytrzymaj, żeby edytować.
              </Text>
            )}
            {isOwner && (
              <Pressable onPress={confirmDelete} hitSlop={8} accessibilityRole="button">
                <Text style={[styles.deleteList, { color: c.muted }]}>Usuń listę</Text>
              </Pressable>
            )}
          </View>
        }
      />

      <View style={[styles.dock, { paddingBottom: Math.max(insets.bottom, 12), borderColor: c.line }]}>
        {error && (
          <Pressable onPress={clearError} accessibilityRole="alert" style={[styles.toast, { backgroundColor: c.ink }]}>
            <Text style={[styles.toastText, { color: c.paper }]}>{describeError(error)}</Text>
          </Pressable>
        )}
        <AddItemForm
          colors={c}
          onAdd={(name, qty, category, photoUri) =>
            void addItem(name, qty, category, photoUri ? photoFile(photoUri) : undefined)
          }
          onScan={() => setScannerOpen(true)}
        />
      </View>

      {/* Na końcu, żeby rysowały się nad listą. */}
      <LiveToasts notices={notices} onDismiss={dismissNotice} />

      <InviteSheet
        visible={inviteOpen}
        listName={list.name}
        url={joinUrl(list.share_token)}
        onClose={() => setInviteOpen(false)}
      />
      <ProductScanner
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onAdd={(name, qty, category) => void addItem(name, qty, category)}
      />
    </KeyboardAvoidingView>
  );
}

/** React Native wysyła plik z dysku jako {uri, name, type} w FormData (w przeglądarce byłby to File). */
function photoFile(uri: string) {
  return { uri, name: "photo.jpg", type: "image/jpeg" };
}

const LIVE_LABEL: Record<ConnectionStatus, string> = {
  open: "Na żywo",
  connecting: "Łączę…",
  closed: "Brak połączenia",
};

function LiveBadge({ status, colors: c }: { status: ConnectionStatus; colors: Colors }) {
  return (
    <View style={styles.live} accessibilityRole="text" accessibilityLiveRegion="polite">
      <View style={[styles.dot, { backgroundColor: status === "open" ? c.live : c.pending }]} />
      <Text style={[styles.metaText, { color: c.muted }]}>{LIVE_LABEL[status]}</Text>
    </View>
  );
}

interface StatusViewProps {
  colors: Colors;
  title?: string;
  body?: string;
  action?: { label: string; onPress: () => void };
  onBack: () => void;
}

function StatusView({ colors: c, title, body, action, onBack }: StatusViewProps) {
  if (!title) {
    return (
      <View style={[styles.center, { backgroundColor: c.bg }]}>
        <ActivityIndicator color={c.ink} />
      </View>
    );
  }
  return (
    <View style={[styles.center, { backgroundColor: c.bg }]}>
      <Text style={[styles.statusTitle, { color: c.ink }]}>{title}</Text>
      {body && <Text style={[styles.statusBody, { color: c.muted }]}>{body}</Text>}
      {action && (
        <Pressable onPress={action.onPress} style={[styles.addButton, { backgroundColor: c.ink }]}>
          <Text style={[styles.addButtonText, { color: c.paper }]}>{action.label}</Text>
        </Pressable>
      )}
      <Pressable onPress={onBack} hitSlop={8} accessibilityRole="button">
        <Text style={[styles.metaText, { color: c.muted }]}>Wróć do list</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerButton: { fontSize: 16, fontWeight: "700" },
  listContent: { paddingBottom: 24 },
  meta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 14,
  },
  metaText: { fontSize: 14, fontWeight: "600" },
  live: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  sectionRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingRight: 18 },
  clear: { fontSize: 14, fontWeight: "700" },
  sectionTitle: { fontSize: 14, fontWeight: "700", paddingHorizontal: 18, paddingTop: 20, paddingBottom: 6 },
  empty: { paddingHorizontal: 18, paddingVertical: 32, fontSize: 16 },
  footer: { alignItems: "center", gap: 18, paddingTop: 20 },
  hint: { fontSize: 13, textAlign: "center", paddingHorizontal: 24 },
  deleteList: { fontSize: 15, textDecorationLine: "underline" },
  dock: { gap: 10, paddingHorizontal: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  toast: { borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12 },
  toastText: { fontWeight: "600" },
  addButton: {
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: 999,
    justifyContent: "center",
    alignItems: "center",
  },
  addButtonText: { fontSize: 16, fontWeight: "700" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14, padding: 24 },
  statusTitle: { fontSize: 22, fontWeight: "700", textAlign: "center" },
  statusBody: { fontSize: 16, textAlign: "center" },
});
