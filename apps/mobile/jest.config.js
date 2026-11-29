/** @type {import('jest').Config} */
module.exports = {
  // Gotowy zestaw od Expo: Babel z babel-preset-expo, atrapy modułów natywnych,
  // środowisko React Native zamiast przeglądarki.
  preset: "jest-expo",
  roots: ["<rootDir>/test"],
  // Dopasowania matcherów RNTL (toBeOnTheScreen, toBeChecked…) w każdym teście.
  setupFilesAfterEnv: ["@testing-library/react-native/matchers"],
  // Domyślne 5 s to za mało na serwerze CI: maszyna GitHuba ma 2 rdzenie, a `pnpm -r test`
  // uruchamia testy weba, core i mobilki równolegle. userEvent symuluje każde naciśnięcie
  // klawisza osobno, więc wpisanie kilku słów w React Native trwa tam kilka sekund.
  testTimeout: 20000,
};
