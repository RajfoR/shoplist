import { useHeaderHeight } from "@react-navigation/elements";
import { File } from "expo-file-system";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { Item } from "@shoplist/api-client";
import { groupByCategory, useAuth, useList, useUndoableDelete, type ConnectionStatus } from "@shoplist/core";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AddItemForm } from "../components/AddItemForm";
import { CategoryDot } from "../components/CategoryPicker";
import { InviteSheet } from "../components/InviteSheet";
import { MembersSheet } from "../components/MembersSheet";
import { LiveToasts } from "../components/LiveToasts";
import { Members } from "../components/Members";
import { ItemRow } from "../components/ItemRow";
import { EmptyArt, type EmptyArtKind } from "../components/EmptyArt";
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
    restoreItem,
    deleteList,
    removeMember,
    resetShareToken,
    suggestions,
    clearSuggestions,
    setPhoto,
    removePhoto,
    clearChecked,
    photoUrl,
  } = useList(listId);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  // Usunięcie idzie do serwera od razu (u innych znika w tej samej chwili), „Cofnij” przywraca z kosza.
  const undo = useUndoableDelete<Item>(
    (item) => void deleteItem(item.id),
    (item) => void restoreItem(item),
  );

  // Nagłówek: tytuł nadąża za zmianą nazwy (także zrobioną przez kogoś innego),
  // a po prawej przycisk zaproszenia, gdy lista jest już wczytana.
  const listName = list?.name;
  const loaded = list !== null;
  const confirmDeleteRef = useRef<() => void>(() => undefined);
  const clearSuggestionsRef = useRef<() => void>(() => undefined);
  clearSuggestionsRef.current = () => void clearSuggestions();
  const hasSuggestions = suggestions.length > 0;
  const canDelete = list !== null && user !== null && list.owner_id === user.id;
  useLayoutEffect(() => {
    navigation.setOptions({
      ...(listName ? { title: listName } : {}),
      headerRight: loaded
        ? () => (
            <View style={styles.headerActions}>
              <Pressable onPress={() => setInviteOpen(true)} hitSlop={10} accessibilityRole="button">
                <Text style={[styles.headerButton, { color: c.ink }]}>Zaproś</Text>
              </Pressable>
              {/* Menu „⋯”: rzadkie akcje (usuwanie listy) schowane, żeby nie trafić w nie przypadkiem. */}
              {(canDelete || hasSuggestions) && (
                <Pressable
                  onPress={() =>
                    Alert.alert(listName ?? "Lista", undefined, [
                      ...(hasSuggestions
                        ? [{ text: "Wyczyść podpowiedzi", onPress: () => clearSuggestionsRef.current() }]
                        : []),
                      ...(canDelete
                        ? [{ text: "Usuń listę", style: "destructive" as const, onPress: () => confirmDeleteRef.current() }]
                        : []),
                      { text: "Anuluj", style: "cancel" },
                    ])
                  }
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Więcej opcji listy"
                >
                  <Text style={[styles.headerMore, { color: c.ink }]}>⋯</Text>
                </Pressable>
              )}
            </View>
          )
        : undefined,
    });
  }, [navigation, listName, loaded, canDelete, hasSuggestions, c.ink]);

  // Gdy klawiatura jest otwarta, zasłania pasek nawigacji systemu, więc dolny margines
  // na ten pasek (insets.bottom) robiłby pustą dziurę między polem a klawiaturą.
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const shown = Keyboard.addListener("keyboardDidShow", () => setKeyboardOpen(true));
    const hidden = Keyboard.addListener("keyboardDidHide", () => setKeyboardOpen(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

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
  const items = list.items;
  const toBuy = groupByCategory(items.filter((i) => !i.checked));
  const inCart = items.filter((i) => i.checked);
  const sections = [
    ...toBuy.map(({ category, items }) => ({
      key: category.id,
      title: category.label,
      color: category.color as string | undefined,
      data: items,
    })),
    ...(inCart.length > 0 ? [{ key: "inCart", title: `W koszyku: ${inCart.length}`, color: undefined, data: inCart }] : []),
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
  confirmDeleteRef.current = () =>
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
          <>
            <View style={styles.meta}>
              <LiveBadge status={connection} colors={c} />
              <Members
                members={list.members}
                online={online}
                currentUserId={user.id}
                onPress={() => setMembersOpen(true)}
              />
            </View>
            {list.items.length > 0 && <Progress done={inCart.length} total={list.items.length} colors={c} />}
            {toBuy.length === 0 && inCart.length > 0 && (
              <EmptyCard colors={c} art="done" title="Wszystko kupione!">
                Możesz wyczyścić koszyk albo dopisać coś jeszcze.
              </EmptyCard>
            )}
          </>
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionRow}>
            <View style={styles.sectionLabel}>
              {section.color && <CategoryDot color={section.color} />}
              <Text style={[styles.sectionTitle, { color: c.muted }]}>{section.title}</Text>
            </View>
            {section.key === "inCart" && (
              <Pressable onPress={confirmClear} hitSlop={8} accessibilityRole="button">
                <Text style={[styles.clear, { color: c.muted }]}>Wyczyść kupione</Text>
              </Pressable>
            )}
          </View>
        )}
        // Każda sekcja wygląda jak jedna karta (jak „kartka” na webie): zaokrąglamy
        // górę pierwszego i dół ostatniego wiersza sekcji.
        renderItem={({ item, index, section }) => (
          <View
            style={[
              styles.card,
              { backgroundColor: c.paper },
              index === 0 && styles.cardTop,
              index === section.data.length - 1 && styles.cardBottom,
            ]}
          >
            <ItemRow
              item={item}
              onToggle={(id) => void toggleItem(id)}
              onUpdate={(id, patch) => void updateItem(id, patch)}
              onDelete={() => undo.remove(item)}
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
          <EmptyCard colors={c} art="empty" title="Lista jest pusta">
            Wpisz pierwszą rzecz w polu na dole ekranu, zeskanuj kod produktu albo zaproś znajomych.
          </EmptyCard>
        }
        ListFooterComponent={
          <View style={styles.footer}>
            {list.items.length > 0 && (
              <Text style={[styles.hint, { color: c.muted }]}>
                Dotknij produktu, żeby go odhaczyć. Przytrzymaj, żeby edytować.
              </Text>
            )}
          </View>
        }
      />

      <View
        style={[styles.dock, { paddingBottom: keyboardOpen ? 10 : Math.max(insets.bottom, 12), borderColor: c.line }]}
      >
        {undo.pending && (
          <View style={[styles.toast, styles.undoToast, { backgroundColor: c.ink }]} accessibilityLiveRegion="polite">
            <Text style={[styles.toastText, styles.undoText, { color: c.paper }]} numberOfLines={1}>
              Usunięto: {undo.pending.name}
            </Text>
            <Pressable onPress={undo.undo} hitSlop={10} accessibilityRole="button">
              <Text style={[styles.undoAction, { color: c.live }]}>Cofnij</Text>
            </Pressable>
          </View>
        )}
        {error && (
          <Pressable onPress={clearError} accessibilityRole="alert" style={[styles.toast, { backgroundColor: c.ink }]}>
            <Text style={[styles.toastText, { color: c.paper }]}>{describeError(error)}</Text>
          </Pressable>
        )}
        <AddItemForm
          colors={c}
          suggestions={suggestions}
          onList={items.filter((i) => !i.checked).map((i) => i.name)}
          items={items}
          onMerge={(id, quantity) => void updateItem(id, { quantity })}
          onAdd={(name, qty, category, photoUri) =>
            void addItem(name, qty, category, photoUri ? photoFile(photoUri) : undefined)
          }
          onScan={() => setScannerOpen(true)}
        />
      </View>

      {/* Na końcu, żeby rysowały się nad listą. */}
      <LiveToasts notices={notices} onDismiss={dismissNotice} />

      <MembersSheet
        visible={membersOpen}
        members={list.members}
        online={online}
        ownerId={list.owner_id}
        currentUserId={user.id}
        onRemove={(id) => void removeMember(id)}
        onClose={() => setMembersOpen(false)}
      />
      <InviteSheet
        visible={inviteOpen}
        listName={list.name}
        url={joinUrl(list.share_token)}
        onResetLink={isOwner ? () => void resetShareToken() : undefined}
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

/**
 * Plik zdjęcia do FormData. Expo SDK 58 podmienia globalny `fetch` na `expo/fetch`, który
 * nie obsługuje starego formatu React Native `{uri, name, type}` ("Unsupported FormDataPart
 * implementation"). `File` z expo-file-system ma `bytes()`, `name` i `type`, więc działa.
 */
function photoFile(uri: string): File {
  return new File(uri);
}

/** Pusty stan w karcie: ten sam układ co na webie (ilustracja, pogrubiony tytuł, podpowiedź). */
interface EmptyCardProps {
  colors: Colors;
  art: EmptyArtKind;
  title: string;
  children: string;
}

function EmptyCard({ colors: c, art, title, children }: EmptyCardProps) {
  return (
    <View style={[styles.emptyCard, { backgroundColor: c.paper }]}>
      <EmptyArt kind={art} colors={c} />
      <Text style={[styles.emptyTitle, { color: c.ink }]}>{title}</Text>
      <Text style={[styles.emptyBody, { color: c.muted }]}>{children}</Text>
    </View>
  );
}

/** Pasek postępu zakupów: „3 z 5 kupione” (jak na webie). */
function Progress({ done, total, colors: c }: { done: number; total: number; colors: Colors }) {
  return (
    <View
      style={styles.progress}
      accessibilityRole="progressbar"
      accessibilityLabel="Postęp zakupów"
      accessibilityValue={{ min: 0, max: total, now: done }}
    >
      <View style={[styles.progressTrack, { backgroundColor: c.grid }]}>
        <View style={[styles.progressFill, { backgroundColor: c.accent, width: `${(done / total) * 100}%` }]} />
      </View>
      <Text style={[styles.progressText, { color: c.muted }]}>
        {done} z {total} kupione
      </Text>
    </View>
  );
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
        <Pressable onPress={action.onPress} style={[styles.addButton, { backgroundColor: c.accent }]}>
          <Text style={[styles.addButtonText, { color: c.accentInk }]}>{action.label}</Text>
        </Pressable>
      )}
      <Pressable onPress={onBack} hitSlop={8} accessibilityRole="button">
        <Text style={[styles.metaText, { color: c.muted }]}>Wróć do list</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  progress: { gap: 6, paddingHorizontal: 16, paddingBottom: 6 },
  progressTrack: { height: 6, borderRadius: 3, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 3 },
  progressText: { fontSize: 13, fontWeight: "500" },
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
  // alignItems: center, nie baseline: „Wyczyść kupione” siedzi w Pressable (View), a View
  // nie ma linii bazowej tekstu, więc Android wyrównywał go wyżej niż tytuł sekcji.
  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 8,
  },
  clear: { fontSize: 14, fontWeight: "700" },
  sectionLabel: { flexDirection: "row", alignItems: "center", gap: 8 },
  sectionTitle: { fontSize: 12, fontWeight: "600", letterSpacing: 0.7, textTransform: "uppercase" },
  card: { marginHorizontal: 12, overflow: "hidden" },
  cardTop: { borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  cardBottom: { borderBottomLeftRadius: 16, borderBottomRightRadius: 16 },
  emptyCard: {
    alignItems: "center",
    gap: 4,
    marginHorizontal: 12,
    paddingVertical: 28,
    paddingHorizontal: 20,
    borderRadius: 18,
  },
  emptyTitle: { fontSize: 17, fontWeight: "700", textAlign: "center" },
  emptyBody: { fontSize: 15, lineHeight: 21, textAlign: "center" },
  footer: { alignItems: "center", gap: 18, paddingTop: 20 },
  hint: { fontSize: 13, textAlign: "center", paddingHorizontal: 24 },
  dock: { gap: 10, paddingHorizontal: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  toast: { borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12 },
  undoToast: { flexDirection: "row", alignItems: "center", gap: 12 },
  undoText: { flex: 1 },
  undoAction: { fontSize: 15, fontWeight: "700" },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 18 },
  headerMore: { fontSize: 22, fontWeight: "700", lineHeight: 24 },
  toastText: { fontWeight: "600" },
  addButton: {
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  addButtonText: { fontSize: 16, fontWeight: "700" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14, padding: 24 },
  statusTitle: { fontSize: 22, fontWeight: "700", textAlign: "center" },
  statusBody: { fontSize: 16, textAlign: "center" },
});
