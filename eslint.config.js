import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "dist-studio-video", "**/dist/**", "packages/monitor-desktop/renderer/**", "packages/monitor-desktop/artifact/**", "packages/edit-helper/artifact/**", ".qa-selectedmedia/**"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": [
        "warn",
        { allowConstantExport: true },
      ],
      "@typescript-eslint/no-unused-vars": "off",
      "@typescript-eslint/no-unused-expressions": "off",
    },
  },
  {
    // Remotion video compositions are rendered frame by frame, never hot-reloaded by Vite.
    files: ["src/features/studio-video/compositions/**/*.{ts,tsx}"],
    rules: { "react-refresh/only-export-components": "off" },
  }
);
