import type { Category } from "@shoplist/api-client";
import { DEFAULT_CATEGORY, guessCategory } from "@shoplist/core";
import { useRef, useState, type ComponentRef } from "react";
import { Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import type { Colors } from "../theme";
import { CategoryPicker } from "./CategoryPicker";
import { PhotoCapture } from "./PhotoCapture";

/**
 * Dolny pasek dodawania: skaner, kategoria, nazwa (z aparatem w środku), ilość, „+”.
 * Osobny plik, bo ListScreen robił się za długi, a formularz da się testować w izolacji.
 */
export interface AddItemFormProps {
  colors: Colors;
  /** `photoUri`: lokalny plik zdjęcia z aparatu, jeśli użytkownik je dołączył. */
  onAdd: (name: string, qty: string | null, category: Category, photoUri?: string) => void;
  onScan: () => void;
}

export function AddItemForm({ colors: c, onAdd, onScan }: AddItemFormProps) {
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("");
  const [category, setCategory] = useState<Category>(DEFAULT_CATEGORY);
  // Po ręcznym wyborze przestajemy zgadywać: wybór użytkownika wygrywa (tak samo jak na webie).
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  const nameRef = useRef<ComponentRef<typeof TextInput>>(null);

  const changeName = (value: string) => {
    setName(value);
    if (!categoryTouched) setCategory(guessCategory(value));
  };

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (photoUri) onAdd(trimmed, quantity.trim() || null, category, photoUri);
    else onAdd(trimmed, quantity.trim() || null, category);
    setName("");
    setQuantity("");
    setCategory(DEFAULT_CATEGORY);
    setCategoryTouched(false);
    setPhotoUri(null);
    // Fokus zostaje w polu nazwy: kilka produktów pod rząd bez dotykania ekranu.
    nameRef.current?.focus();
  };

  const field = [styles.field, { color: c.ink, backgroundColor: c.paper, borderColor: c.line }];

  return (
    <View style={styles.addRow}>
      <Pressable
        onPress={onScan}
        accessibilityRole="button"
        accessibilityLabel="Skanuj kod kreskowy produktu"
        style={({ pressed }) => [styles.scanButton, { borderColor: c.line, opacity: pressed ? 0.6 : 1 }]}
      >
        <BarcodeGlyph color={c.ink} />
      </Pressable>
      <CategoryPicker
        variant="compact"
        value={category}
        onChange={(picked) => {
          setCategory(picked);
          setCategoryTouched(true);
        }}
      />
      {/* Aparat w polu nazwy (jak w komunikatorach): rząd i tak jest pełny na wąskim telefonie. */}
      <View style={styles.flex}>
        <TextInput
          ref={nameRef}
          value={name}
          onChangeText={changeName}
          onSubmitEditing={submit}
          submitBehavior="submit"
          returnKeyType="done"
          placeholder="Co kupić?"
          placeholderTextColor={c.muted}
          maxLength={120}
          accessibilityLabel="Co kupić?"
          style={[field, styles.nameWithCamera]}
        />
        {photoUri ? (
          <Pressable
            onPress={() => setPhotoUri(null)}
            accessibilityRole="button"
            accessibilityLabel="Usuń dołączone zdjęcie"
            style={styles.attach}
          >
            <Image source={{ uri: photoUri }} style={[styles.attachThumb, { backgroundColor: c.line }]} />
            <View style={styles.attachX}>
              <Text style={styles.attachXText}>×</Text>
            </View>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => setCapturing(true)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Dołącz zdjęcie"
            style={({ pressed }) => [styles.attach, { opacity: pressed ? 0.5 : 1 }]}
          >
            <Text style={styles.attachIcon}>📷</Text>
          </Pressable>
        )}
      </View>
      <TextInput
        value={quantity}
        onChangeText={setQuantity}
        onSubmitEditing={submit}
        placeholder="ile?"
        placeholderTextColor={c.muted}
        maxLength={40}
        accessibilityLabel="Ilość"
        style={[field, styles.qty]}
      />
      <Pressable
        onPress={submit}
        disabled={!name.trim()}
        accessibilityRole="button"
        accessibilityLabel="Dodaj"
        style={({ pressed }) => [
          styles.addButton,
          styles.addSquare,
          { backgroundColor: c.ink, opacity: !name.trim() ? 0.45 : pressed ? 0.85 : 1 },
        ]}
      >
        {/* „+” zamiast „Dodaj”: w jednym rzędzie są skaner, kategoria, nazwa i ilość,
            a na wąskim telefonie (360 dp) pole nazwy musi zostać czytelne. */}
        <Text style={[styles.plus, { color: c.paper }]}>+</Text>
      </Pressable>

      <PhotoCapture
        visible={capturing}
        itemName={name.trim() || "nowy produkt"}
        onTaken={(uri) => {
          setCapturing(false);
          setPhotoUri(uri);
        }}
        onClose={() => setCapturing(false)}
      />
    </View>
  );
}

/** Ikona kodu kreskowego z pionowych kresek: bez biblioteki ikon. */
function BarcodeGlyph({ color }: { color: string }) {
  const bars = [2, 1, 3, 1, 2, 1, 1, 3, 1, 2];
  return (
    <View style={styles.glyph}>
      {bars.map((width, i) => (
        <View key={i} style={{ width, height: 18, backgroundColor: i % 2 === 0 ? color : "transparent" }} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  addRow: { flexDirection: "row", gap: 8 },
  scanButton: {
    width: 48,
    minHeight: 48,
    borderWidth: 1.5,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  glyph: { flexDirection: "row", alignItems: "center", gap: 1 },
  field: { minHeight: 48, borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 12, fontSize: 16 },
  qty: { width: 64 },
  nameWithCamera: { flex: 1, paddingRight: 44 },
  // Aparat albo miniatura dołączonego zdjęcia, przyklejone do prawej krawędzi pola nazwy.
  attach: {
    position: "absolute",
    right: 6,
    top: 0,
    bottom: 0,
    width: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  attachIcon: { fontSize: 20 },
  attachThumb: { width: 34, height: 34, borderRadius: 8 },
  attachX: {
    position: "absolute",
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  attachXText: { color: "#fff", fontSize: 18, fontWeight: "700" },
  addButton: {
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: 999,
    justifyContent: "center",
    alignItems: "center",
  },
  addSquare: { width: 48, paddingHorizontal: 0 },
  plus: { fontSize: 28, fontWeight: "500", lineHeight: 30 },
});
