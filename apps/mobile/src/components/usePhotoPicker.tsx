import * as ImagePicker from "expo-image-picker";
import { useState, type ReactElement } from "react";
import { Alert } from "react-native";

import { PhotoCapture } from "./PhotoCapture";

export interface PhotoPicker {
  /** Otwiera nasz aparat (PhotoCapture). */
  takePhoto: () => void;
  /** Otwiera systemową galerię (Android Photo Picker). */
  pickFromGallery: () => Promise<void>;
  /** Pyta „Zrób zdjęcie / Z galerii”, gdy w interfejsie jest miejsce tylko na jedną ikonę. */
  choose: () => void;
  /** Modal aparatu: trzeba go wyrenderować w komponencie, który używa hooka. */
  cameraModal: ReactElement;
}

/**
 * Wspólne źródło zdjęć dla edycji produktu i formularza dodawania:
 * aparat albo galeria, a na końcu zawsze lokalny plik `uri`.
 */
export function usePhotoPicker(itemName: string, onPicked: (uri: string) => void): PhotoPicker {
  const [capturing, setCapturing] = useState(false);

  const takePhoto = () => setCapturing(true);

  const pickFromGallery = async () => {
    try {
      // Na Androidzie 13+ to systemowy Photo Picker: aplikacja dostaje tylko wybrane
      // zdjęcie i nie potrzebuje uprawnienia do całej galerii.
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7 });
      const asset = result.canceled ? null : result.assets[0];
      if (asset) onPicked(asset.uri);
    } catch {
      Alert.alert("Nie udało się otworzyć galerii", "Spróbuj jeszcze raz albo zrób zdjęcie aparatem.");
    }
  };

  const choose = () =>
    Alert.alert("Zdjęcie produktu", undefined, [
      { text: "Anuluj", style: "cancel" },
      { text: "Z galerii", onPress: () => void pickFromGallery() },
      { text: "Zrób zdjęcie", onPress: takePhoto },
    ]);

  const cameraModal = (
    <PhotoCapture
      visible={capturing}
      itemName={itemName}
      onTaken={(uri) => {
        setCapturing(false);
        onPicked(uri);
      }}
      onClose={() => setCapturing(false)}
    />
  );

  return { takePhoto, pickFromGallery, choose, cameraModal };
}
