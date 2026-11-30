import { CameraView, useCameraPermissions } from "expo-camera";
import { useRef, useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "../theme";

export interface PhotoCaptureProps {
  visible: boolean;
  /** Nazwa produktu w nagłówku: wiadomo, do czego robimy zdjęcie. */
  itemName: string;
  onTaken: (uri: string) => void;
  onClose: () => void;
}

/**
 * Zdjęcie produktu aparatem telefonu. Korzysta z expo-camera, którego już używa skaner,
 * więc nie potrzebujemy nowej biblioteki natywnej ani nowego buildu APK.
 */
export function PhotoCapture({ visible, itemName, onTaken, onClose }: PhotoCaptureProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [taking, setTaking] = useState(false);

  const take = async () => {
    if (!camera.current || !ready || taking) return;
    setTaking(true);
    try {
      // quality 0.7: plik i tak zmniejszy serwer, a mniejszy szybciej się wyśle przez LTE.
      const photo = await camera.current.takePictureAsync({ quality: 0.7, shutterSound: false });
      if (photo?.uri) onTaken(photo.uri);
    } finally {
      setTaking(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.header}>
          <Text style={styles.title} numberOfLines={1}>
            Zdjęcie: {itemName}
          </Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button">
            <Text style={styles.close}>Anuluj</Text>
          </Pressable>
        </View>

        {!permission ? (
          <ActivityIndicator color="#fff" style={styles.flex} />
        ) : !permission.granted ? (
          <View style={[styles.flex, styles.center]}>
            <Text style={styles.body}>
              {permission.canAskAgain
                ? "Aparat jest potrzebny tylko do zrobienia zdjęcia produktu."
                : "Dostęp do aparatu jest zablokowany. Włącz go w ustawieniach telefonu."}
            </Text>
            {permission.canAskAgain && (
              <Pressable
                onPress={() => void requestPermission()}
                accessibilityRole="button"
                style={[styles.permissionButton, { backgroundColor: c.paper }]}
              >
                <Text style={[styles.permissionText, { color: c.ink }]}>Zezwól na aparat</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <>
            <CameraView ref={camera} style={styles.flex} facing="back" onCameraReady={() => setReady(true)} />
            <View style={styles.controls}>
              <Pressable
                onPress={() => void take()}
                disabled={!ready || taking}
                accessibilityRole="button"
                accessibilityLabel="Zrób zdjęcie"
                style={({ pressed }) => [styles.shutter, { opacity: !ready || taking ? 0.5 : pressed ? 0.7 : 1 }]}
              >
                {taking ? <ActivityIndicator color="#000" /> : <View style={styles.shutterInner} />}
              </Pressable>
            </View>
          </>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#000" },
  flex: { flex: 1 },
  center: { alignItems: "center", justifyContent: "center", gap: 16, padding: 24 },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  title: { flex: 1, color: "#fff", fontSize: 18, fontWeight: "700" },
  close: { color: "#fff", fontSize: 16, fontWeight: "600" },
  body: { color: "#fff", fontSize: 16, textAlign: "center", lineHeight: 22 },
  permissionButton: { minHeight: 48, paddingHorizontal: 20, borderRadius: 999, justifyContent: "center" },
  permissionText: { fontSize: 16, fontWeight: "700" },
  controls: { alignItems: "center", paddingTop: 16 },
  // Duży okrągły spust migawki, jak w systemowym aparacie: od razu wiadomo, co nacisnąć.
  shutter: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 4,
    borderColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  shutterInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: "#fff" },
});
