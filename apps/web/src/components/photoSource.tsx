import { useRef, type ChangeEvent, type ReactElement } from "react";

/**
 * Czy warto proponować „Zrób zdjęcie”. Ekran dotykowy (telefon, tablet) ma aparat
 * i obsługuje `capture`. Na laptopie `capture` jest ignorowany i otwiera się zwykły
 * wybór pliku, więc tam zostaje jedna opcja.
 */
export function canTakePhoto(): boolean {
  return typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches ?? false);
}

export interface PhotoInputs {
  /** Ukryte inputy: trzeba je wyrenderować w komponencie, który używa hooka. */
  inputs: ReactElement;
  openCamera: () => void;
  openGallery: () => void;
}

/**
 * Dwa źródła zdjęcia, jak w mobilce („Zrób zdjęcie” / „Z galerii”).
 *
 * Sam `accept="image/*"` na nowszym Androidzie otwiera systemowy wybór zdjęć,
 * w którym nie ma aparatu. Dlatego aparat ma osobny input z `capture="environment"`
 * (od razu tylny aparat), a galeria zostaje bez `capture`.
 */
export function usePhotoInputs(onPick: (file: File) => void, label: string): PhotoInputs {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  const handle = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // ten sam plik wybrany drugi raz też wywoła onChange
    if (file) onPick(file);
  };

  const inputs = (
    <>
      <input ref={galleryRef} type="file" accept="image/*" hidden aria-label={label} onChange={handle} />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        aria-label={`${label} (aparat)`}
        onChange={handle}
      />
    </>
  );

  return {
    inputs,
    openCamera: () => cameraRef.current?.click(),
    openGallery: () => galleryRef.current?.click(),
  };
}
