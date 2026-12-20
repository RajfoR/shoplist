import type { Category, Item } from "@shoplist/api-client";
import {
  categoryInfo,
  DEFAULT_CATEGORY,
  findDuplicate,
  guessCategory,
  mergeQuantity,
  nameKey,
  parseItemInput,
  suggest,
  type Suggestion,
} from "@shoplist/core";
import { useRef, useState, type ComponentRef } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import type { Colors } from "../theme";
import { CategoryDot, CategoryPicker } from "./CategoryPicker";
import { CameraIcon } from "./Icons";
import { usePhotoPicker } from "./usePhotoPicker";

/**
 * Dolny pasek dodawania. Górny rząd: kategoria (pigułka) i skaner.
 * Dolny rząd: nazwa (z aparatem w środku) i „+”. Ilość piszesz w nazwie („2 kg jabłek”).
 * Osobny plik, bo ListScreen robił się za długi, a formularz da się testować w izolacji.
 */
export interface AddItemFormProps {
  colors: Colors;
  /** `photoUri`: lokalny plik zdjęcia z aparatu, jeśli użytkownik je dołączył. */
  onAdd: (name: string, qty: string | null, category: Category, photoUri?: string) => void;
  onScan: () => void;
  /** Historia listy: chipy „Często kupujesz” i autouzupełnianie (jak na webie). */
  suggestions?: Suggestion[];
  /** Nazwy produktów, które już czekają na liście (tych nie podpowiadamy). */
  onList?: string[];
  /** Produkty na liście: ten sam produkt („piwo” przy „Piwa 8”) dokłada ilość zamiast duplikatu. */
  items?: Item[];
  onMerge?: (id: string, quantity: string) => void;
}

export function AddItemForm(props: AddItemFormProps) {
  const { colors: c, onAdd, onScan, suggestions = [], onList = [], items = [], onMerge } = props;
  const [name, setName] = useState("");
  const [category, setCategory] = useState<Category>(DEFAULT_CATEGORY);
  // Po ręcznym wyborze przestajemy zgadywać: wybór użytkownika wygrywa (tak samo jak na webie).
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const photo = usePhotoPicker(name.trim() || "nowy produkt", setPhotoUri);
  const nameRef = useRef<ComponentRef<typeof TextInput>>(null);

  // Ten sam parser co na webie (@shoplist/core): „2 kg pomidorów” → Pomidory · 2 kg.
  // Historia listy uczy parser: poprawione nazwy i kategorie wracają same.
  const parsed = parseItemInput(name, suggestions);
  const single = parsed.length === 1 ? parsed[0]! : null;
  const chips = suggest(name, suggestions, onList);
  const found = single && onMerge && !photoUri ? findDuplicate(single.name, items) : undefined;
  const merged = found ? mergeQuantity(found.quantity, single!.quantity) : null;
  // Niezgodne jednostki („3 szt.” przy „2 kg”): osobna pozycja, zwykłe „Dodaj” (jak na webie).
  const duplicate = found && (merged !== null || single!.quantity === null) ? found : undefined;
  const mergeOrAdd = (p: { name: string; quantity: string | null; category: Category }) => {
    const dup = onMerge ? findDuplicate(p.name, items) : undefined;
    const next = dup ? mergeQuantity(dup.quantity, p.quantity) : null;
    if (dup && next !== null) onMerge?.(dup.id, next);
    else if (dup && p.quantity === null) return; // już jest, nic nie robimy
    else onAdd(p.name, p.quantity, p.category);
  };
  const showPreview = single !== null && (single.quantity !== null || nameKey(single.name) !== nameKey(name));

  const changeName = (value: string) => {
    setName(value);
    if (!categoryTouched) {
      const items = parseItemInput(value, suggestions);
      setCategory(items.length === 1 ? items[0]!.category : guessCategory(value));
    }
  };

  const addSuggestion = (s: Suggestion) => {
    onAdd(s.name, s.quantity, s.category);
    setName("");
    setCategory(DEFAULT_CATEGORY);
    setCategoryTouched(false);
  };

  const submit = () => {
    if (parsed.length === 0) return;
    if (parsed.length > 1) {
      for (const p of parsed) mergeOrAdd(p);
    } else {
      const item = single!;
      if (photoUri) onAdd(item.name, item.quantity, category, photoUri);
      else mergeOrAdd({ ...item, category });
    }
    setName("");
    setCategory(DEFAULT_CATEGORY);
    setCategoryTouched(false);
    setPhotoUri(null);
    // Fokus zostaje w polu nazwy: kilka produktów pod rząd bez dotykania ekranu.
    nameRef.current?.focus();
  };

  const field = [styles.field, { color: c.ink, backgroundColor: c.paper, borderColor: c.line }];

  return (
    <View style={styles.wrap}>
      {/* Dwa rzędy zamiast jednego: na telefonie 360 dp pięć kontrolek w rzędzie zostawiało
          na nazwę produktu ~70 dp. Teraz pole nazwy ma prawie całą szerokość ekranu. */}
      {(chips.length > 0 || showPreview || parsed.length > 1 || duplicate) && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.chips}
        >
          {parsed.length > 1 && (
            <View style={[styles.preview, { backgroundColor: c.accentSoft }]}>
              <Text style={[styles.previewText, { color: c.accent }]}>
                Dodasz {parsed.length} {parsed.length < 5 ? "produkty" : "produktów"}
              </Text>
            </View>
          )}
          {duplicate && single && (
            <View style={[styles.preview, { backgroundColor: c.grid }]} accessibilityLiveRegion="polite">
              <Text style={[styles.previewText, { color: c.pending }]}>
                Już na liście: {duplicate.name}
                {merged !== null
                  ? ` · ${duplicate.quantity ?? "bez ilości"} → ${merged}`
                  : duplicate.quantity
                    ? ` · ${duplicate.quantity}`
                    : ""}
              </Text>
            </View>
          )}
          {!duplicate && showPreview && single && (
            <View style={[styles.preview, { backgroundColor: c.accentSoft }]} accessibilityLiveRegion="polite">
              <Text style={[styles.previewText, { color: c.accent }]}>
                {single.name}
                {single.quantity && ` · ${single.quantity}`}
              </Text>
            </View>
          )}
          {!name.trim() && chips.length > 0 && <Text style={[styles.chipsLabel, { color: c.muted }]}>Często:</Text>}
          {chips.map((s) => (
            <Pressable
              key={s.name}
              onPress={() => addSuggestion(s)}
              accessibilityRole="button"
              accessibilityLabel={`Dodaj ${s.name}${s.quantity ? `, ${s.quantity}` : ""}`}
              style={({ pressed }) => [
                styles.chip,
                { backgroundColor: c.paper, borderColor: c.line, transform: [{ scale: pressed ? 0.95 : 1 }] },
              ]}
            >
              <CategoryDot color={categoryInfo(s.category).color} />
              <Text style={[styles.chipText, { color: c.ink }]}>{s.name}</Text>
              {s.quantity && <Text style={[styles.chipText, { color: c.muted }]}>{s.quantity}</Text>}
            </Pressable>
          ))}
        </ScrollView>
      )}
      <View style={styles.tools}>
        <CategoryPicker
          variant="pill"
          value={category}
          onChange={(picked) => {
            setCategory(picked);
            setCategoryTouched(true);
          }}
        />
        <Pressable
          onPress={onScan}
          accessibilityRole="button"
          accessibilityLabel="Skanuj kod kreskowy produktu"
          style={({ pressed }) => [
            styles.scanButton,
            { borderColor: c.line, backgroundColor: c.paper, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <BarcodeGlyph color={c.ink} />
          <Text style={[styles.scanText, { color: c.ink }]}>Skanuj kod</Text>
        </Pressable>
      </View>
      <View style={styles.addRow}>
        {/* Aparat w polu nazwy (jak w komunikatorach): nie zabiera miejsca w rzędzie. */}
        <View style={styles.flex}>
          <TextInput
            ref={nameRef}
            value={name}
            onChangeText={changeName}
            onSubmitEditing={submit}
            submitBehavior="submit"
            returnKeyType="done"
            placeholder="np. 2 kg jabłek"
            placeholderTextColor={c.muted}
            maxLength={600}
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
              onPress={photo.choose}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Dołącz zdjęcie"
              style={({ pressed }) => [styles.attach, { opacity: pressed ? 0.5 : 1 }]}
            >
              <CameraIcon color={c.muted} size={22} />
            </Pressable>
          )}
        </View>
        <Pressable
          onPress={submit}
          disabled={!name.trim()}
          accessibilityRole="button"
          accessibilityLabel={duplicate ? (merged !== null ? "Dołóż" : "OK") : "Dodaj"}
          style={({ pressed }) => [
            styles.addButton,
            styles.addSquare,
            { backgroundColor: c.accent, opacity: !name.trim() ? 0.45 : pressed ? 0.85 : 1 },
          ]}
        >
          {/* Okrągły „+”, tak samo jak na webie na telefonie. */}
          <Text style={[styles.plus, { color: c.accentInk }]}>+</Text>
        </Pressable>
      </View>

      {photo.cameraModal}
    </View>
  );
}

/** Ikona kodu kreskowego z pionowych kresek: bez biblioteki ikon. */
function BarcodeGlyph({ color }: { color: string }) {
  const bars = [2, 1, 3, 1, 2, 1, 1, 3, 1, 2];
  return (
    <View style={styles.glyph}>
      {bars.map((width, i) => (
        <View key={i} style={{ width, height: 14, backgroundColor: i % 2 === 0 ? color : "transparent" }} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", alignItems: "center", gap: 6, paddingBottom: 2 },
  chipsLabel: { fontSize: 13, fontWeight: "500" },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 999,
  },
  chipText: { fontSize: 14, fontWeight: "500" },
  preview: { minHeight: 36, paddingHorizontal: 12, borderRadius: 999, justifyContent: "center" },
  previewText: { fontSize: 14, fontWeight: "600" },
  flex: { flex: 1, minWidth: 0 },
  wrap: { gap: 8 },
  tools: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  addRow: { flexDirection: "row", gap: 8 },
  scanButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 36,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 999,
  },
  scanText: { fontSize: 14, fontWeight: "600" },
  glyph: { flexDirection: "row", alignItems: "center", gap: 1 },
  field: { minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, fontSize: 16 },
  nameWithCamera: { flex: 1, minWidth: 0, paddingRight: 44 },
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
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  addSquare: { width: 48, paddingHorizontal: 0, borderRadius: 24 },
  plus: { fontSize: 28, fontWeight: "500", lineHeight: 30 },
});
