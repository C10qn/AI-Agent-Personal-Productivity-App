import { useEffect } from "react";

import { useTheme } from "../../theme/ThemeProvider";

const styleId = "ai-productivity-web-autofill-theme";

/** Keeps browser-managed saved credentials aligned with the active app theme. */
export function WebAutofillTheme() {
  const { colors } = useTheme();

  useEffect(() => {
    let style = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement("style");
      style.id = styleId;
      document.head.appendChild(style);
    }

    style.textContent = `
      :root {
        --app-autofill-background: ${colors.surfaceMuted};
        --app-autofill-text: ${colors.text};
      }

      input:-webkit-autofill,
      input:-webkit-autofill:hover,
      input:-webkit-autofill:focus,
      input:-webkit-autofill:active {
        -webkit-text-fill-color: var(--app-autofill-text) !important;
        caret-color: var(--app-autofill-text) !important;
        -webkit-box-shadow: 0 0 0 1000px var(--app-autofill-background) inset !important;
        box-shadow: 0 0 0 1000px var(--app-autofill-background) inset !important;
        transition: background-color 9999s ease-out 0s;
      }
    `;
  }, [colors.surfaceMuted, colors.text]);

  return null;
}
