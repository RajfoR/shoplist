import type { Item, ItemUpdate, User } from "@shoplist/api-client";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Animated, Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { useColors, type Colors } from "../theme";
import { Avatar } from "./Avatar";
import { CategoryPicker } from "./CategoryPicker";
import { PhotoCapture } from "./PhotoCapture";
import { PhotoViewer } from "./PhotoViewer";

export interface ItemRowProps {
  item: Item;
  onToggle: (id: string) => void;
  onUpdate: (id: string, patch: ItemUpdate) => void;
  onDelete: (id: string) => void;
  /** Kto dodał produkt (tylko cudze produkty na wspólnej liście). */
  author?: User;
  /** Pełny adres zdjęcia albo null. */
  photoUri?: string | null;
  /** Wysyła zdjęcie zrobione aparatem (lokalny plik `uri`). */
  onPhoto?: (id: string, uri: string) => Promise<unknown>;
  onRemovePhoto?: (id: string) => void;
}

/** Jeden produkt: dotknięcie odhacza, przytrzymanie otwiera edycję. */
export function ItemRow(props: ItemRowProps) {
  const { item, onToggle, onUpdate, onDelete, author, photoUri, onPhoto, onRemovePhoto } = props;
  const c = useColors();
  const [editing, setEditing] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [viewing, setViewing] = useState(false);
  const [uploading, setUploading] = useState(false);

  const sendPhoto = async (uri: string) => {
    setCapturing(false);
    if (!onPhoto) return;
    setUploading(true);
    try {
      await onPhoto(item.id, uri);
    } finally {
      setUploading(false);
    }
  };

  const capture = (
    <PhotoCapture
      visible={capturing}
      itemName={item.name}
      onTaken={(uri) => void sendPhoto(uri)}
      onClose={() => setCapturing(false)}
    />
  );

  if (editing) {
    return (
      <>
        <ItemEditor
          item={item}
          colors={c}
          hasPhoto={Boolean(photoUri)}
          onCancel={() => setEditing(false)}
          onSave={(patch) => {
            setEditing(false);
            if (Object.keys(patch).length > 0) onUpdate(item.id, patch);
          }}
          onDelete={() => onDelete(item.id)}
          onPhoto={
            onPhoto
              ? () => {
                  setEditing(false);
                  setCapturing(true);
                }
              : undefined
          }
        />
        {capture}
      </>
    );
  }

  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => onToggle(item.id)}
        onLongPress={() => setEditing(true)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: item.checked }}
        accessibilityLabel={item.quantity ? `${item.name}, ${item.quantity}` : item.name}
        accessibilityHint="Dotknij, żeby odhaczyć. Przytrzymaj, żeby edytować."
        style={({ pressed }) => [styles.main, pressed && { backgroundColor: c.grid }]}
      >
        <View
          style={[
            styles.box,
            item.checked
              ? { backgroundColor: c.marker, borderColor: c.marker }
              : { backgroundColor: c.paper, borderColor: c.muted },
          ]}
        >
          {item.checked && <Text style={styles.tick}>✓</Text>}
        </View>

        <View style={styles.textWrap}>
          <View style={styles.text}>
            <Text style={[styles.name, { color: item.checked ? c.muted : c.ink }]}>{item.name}</Text>
            {item.quantity ? <Text style={[styles.qty, { color: c.muted }]}>{item.quantity}</Text> : null}
            <Strike checked={item.checked} color={c.marker} />
          </View>
        </View>
      </Pressable>

      {author && <Avatar user={author} size={22} />}
      {uploading ? (
        <View style={[styles.thumb, styles.center, { backgroundColor: c.line }]} accessibilityLabel="Wysyłam zdjęcie">
          <ActivityIndicator color={c.ink} />
        </View>
      ) : (
        photoUri && (
          <Pressable
            onPress={() => setViewing(true)}
            accessibilityRole="imagebutton"
            accessibilityLabel={`Pokaż zdjęcie: ${item.name}`}
          >
            <Image source={{ uri: photoUri }} style={[styles.thumb, { backgroundColor: c.line }]} />
          </Pressable>
        )
      )}

      {photoUri && (
        <PhotoViewer
          visible={viewing}
          uri={photoUri}
          name={item.name}
          onClose={() => setViewing(false)}
          onRemove={
            onRemovePhoto
              ? () => {
                  setViewing(false);
                  onRemovePhoto(item.id);
                }
              : undefined
          }
        />
      )}
      {capture}
    </View>
  );
}

/** Skreślenie flamastrem: rośnie od lewej przy odhaczeniu, cofa się przy odznaczeniu. */
function Strike({ checked, color }: { checked: boolean; color: string }) {
  // Wartość 0..1 żyje poza stanem Reacta: animacja nie wywołuje renderów.
  const progress = useRef(new Animated.Value(checked ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: checked ? 1 : 0,
      duration: 260,
      useNativeDriver: true, // animację liczy natywny wątek UI, nie JavaScript
    }).start();
  }, [checked, progress]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.strike, { backgroundColor: color, transform: [{ scaleX: progress }] }]}
    />
  );
}

interface ItemEditorProps {
  item: Item;
  colors: Colors;
  hasPhoto: boolean;
  onPhoto?: () => void;
  onSave: (patch: ItemUpdate) => void;
  onCancel: () => void;
  onDelete: () => void;
}

function ItemEditor({ item, colors: c, hasPhoto, onPhoto, onSave, onCancel, onDelete }: ItemEditorProps) {
  const [name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState(item.quantity ?? "");
  const [category, setCategory] = useState(item.category);

  // Wysyłamy tylko pola, które naprawdę się zmieniły.
  const save = () => {
    const patch: ItemUpdate = {};
    const trimmedName = name.trim();
    const trimmedQty = quantity.trim();
    if (trimmedName && trimmedName !== item.name) patch.name = trimmedName;
    if (trimmedQty !== (item.quantity ?? "")) patch.quantity = trimmedQty || null;
    if (category !== item.category) patch.category = category;
    onSave(patch);
  };

  const field = [styles.field, { color: c.ink, backgroundColor: c.paper, borderColor: c.line }];

  return (
    <View style={[styles.editor, { backgroundColor: c.grid }]}>
      <View style={styles.editorFields}>
        <TextInput
          value={name}
          onChangeText={setName}
          onSubmitEditing={save}
          maxLength={120}
          autoFocus
          accessibilityLabel="Nazwa"
          style={[field, styles.fieldName]}
        />
        <TextInput
          value={quantity}
          onChangeText={setQuantity}
          onSubmitEditing={save}
          maxLength={40}
          placeholder="ile?"
          placeholderTextColor={c.muted}
          accessibilityLabel="Ilość"
          style={[field, styles.fieldQty]}
        />
      </View>
      <CategoryPicker value={category} onChange={setCategory} />
      {onPhoto && (
        <Pressable
          onPress={onPhoto}
          accessibilityRole="button"
          style={({ pressed }) => [styles.photoButton, { borderColor: c.line, opacity: pressed ? 0.6 : 1 }]}
        >
          <Text style={[styles.action, { color: c.ink }]}>📷 {hasPhoto ? "Zmień zdjęcie" : "Zrób zdjęcie"}</Text>
        </Pressable>
      )}
      <View style={styles.editorActions}>
        <Pressable onPress={onDelete} hitSlop={8} accessibilityRole="button">
          <Text style={[styles.action, { color: c.marker }]}>Usuń</Text>
        </Pressable>
        <View style={styles.spacer} />
        <Pressable onPress={onCancel} hitSlop={8} accessibilityRole="button">
          <Text style={[styles.action, { color: c.muted }]}>Anuluj</Text>
        </Pressable>
        <Pressable onPress={save} accessibilityRole="button" style={[styles.saveButton, { backgroundColor: c.ink }]}>
          <Text style={[styles.action, { color: c.paper }]}>Zapisz</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8, paddingRight: 14 },
  main: { flex: 1, flexDirection: "row", alignItems: "center", gap: 14, minHeight: 52, paddingLeft: 18 },
  thumb: { width: 40, height: 40, borderRadius: 8 },
  center: { alignItems: "center", justifyContent: "center" },
  photoButton: {
    alignSelf: "flex-start",
    minHeight: 42,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderRadius: 999,
    justifyContent: "center",
  },
  box: {
    width: 24,
    height: 24,
    borderWidth: 2,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  tick: { color: "#fff", fontSize: 15, fontWeight: "800", lineHeight: 18 },
  textWrap: { flex: 1, paddingVertical: 12 },
  // alignSelf: kontener ma szerokość tekstu, więc skreślenie kończy się na tekście.
  text: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 10, alignSelf: "flex-start" },
  name: { fontSize: 18 },
  qty: { fontSize: 15 },
  strike: {
    position: "absolute",
    left: -5,
    right: -5,
    top: "50%",
    height: 9,
    marginTop: -3,
    borderRadius: 999,
    opacity: 0.75,
    transformOrigin: "left",
  },
  editor: { paddingHorizontal: 16, paddingVertical: 12, gap: 10 },
  editorFields: { flexDirection: "row", gap: 8 },
  field: { minHeight: 46, borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 12, fontSize: 16 },
  fieldName: { flex: 1 },
  fieldQty: { width: 88 },
  editorActions: { flexDirection: "row", alignItems: "center", gap: 18 },
  action: { fontSize: 16, fontWeight: "600" },
  spacer: { flex: 1 },
  saveButton: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999 },
});
