import { config } from "@remotion/eslint-config-flat";

export default [
  ...config,
  {
    // La UI del editor (React en el navegador) no se renderiza con Remotion:
    // las reglas de media/assets/animación de Remotion no aplican aquí.
    files: ["src/editor/**/*.{ts,tsx}"],
    rules: {
      "@remotion/warn-native-media-tag": "off",
      "@remotion/no-string-assets": "off",
      "@remotion/no-background-image": "off",
      "@remotion/non-pure-animation": "off",
    },
  },
  {
    // Scripts Node ESM (.mjs): globals de Node
    files: ["scripts/**/*.mjs"],
    languageOptions: {
      globals: { process: "readonly", console: "readonly", URL: "readonly", Buffer: "readonly", setTimeout: "readonly" },
    },
  },
  {
    // Servidor Node: sin reglas React/Remotion
    files: ["server/**/*.ts", "scripts/**/*.ts"],
    rules: {
      "@remotion/deterministic-randomness": "off",
      "@remotion/non-pure-animation": "off",
      "@remotion/no-string-assets": "off",
    },
  },
];
