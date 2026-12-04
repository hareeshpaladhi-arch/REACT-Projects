export const DEFAULT_USER_PREFERENCES = {
  theme: "light",
  template: "indigo",
  fontSize: "medium",
  fontFamily: "modern",
  customFontScale: 100,
  customFontFamily: "Arial",
  customRadius: 16,
  customColors: {
    light: {
      primary: "#6262d4",
      secondary: "#23a890",
      page: "#f7f8fc",
      surface: "#ffffff",
      border: "#e5e9f2"
    },
    dark: {
      primary: "#aa9cff",
      secondary: "#63d7bd",
      page: "#111426",
      surface: "#1c2035",
      border: "#343756"
    }
  }
};

export const DESIGN_TEMPLATES = [
  {
    id: "indigo",
    name: "Indigo Garden",
    color: "#6262d4",
    softColor: "#efedff",
    secondary: "#23a890",
    secondarySoft: "#e5f6f1",
    page: "#f7f8fc",
    surface: "#ffffff",
    border: "#e5e9f2",
    radius: "16px",
    dark: {
      name: "Midnight Indigo",
      color: "#aa9cff",
      softColor: "#302b4d",
      secondary: "#63d7bd",
      secondarySoft: "#1f3a3b",
      page: "#111426",
      surface: "#1c2035",
      border: "#343756",
      radius: "16px"
    }
  },
  {
    id: "ocean",
    name: "Ocean Breeze",
    color: "#087eae",
    softColor: "#e2f4fb",
    secondary: "#e29b41",
    secondarySoft: "#fff4e3",
    page: "#eff7fa",
    surface: "#ffffff",
    border: "#d8e7ed",
    radius: "20px",
    dark: {
      name: "Deep Ocean",
      color: "#55c5ec",
      softColor: "#18394a",
      secondary: "#f0b968",
      secondarySoft: "#413322",
      page: "#0d1b27",
      surface: "#142a39",
      border: "#254559",
      radius: "20px"
    }
  },
  {
    id: "emerald",
    name: "Emerald Grove",
    color: "#168b68",
    softColor: "#e5f6ef",
    secondary: "#4276c8",
    secondarySoft: "#edf3ff",
    page: "#f2f8f5",
    surface: "#ffffff",
    border: "#dcebe4",
    radius: "14px",
    dark: {
      name: "Forest Night",
      color: "#53d8a6",
      softColor: "#1d4336",
      secondary: "#83aefa",
      secondarySoft: "#24364e",
      page: "#0f201d",
      surface: "#17332a",
      border: "#2d5144",
      radius: "14px"
    }
  },
  {
    id: "rose",
    name: "Rose Quartz",
    color: "#cc5478",
    softColor: "#fff0f4",
    secondary: "#8b5dc7",
    secondarySoft: "#f4edfb",
    page: "#fcf5f7",
    surface: "#ffffff",
    border: "#f0dfe5",
    radius: "22px",
    dark: {
      name: "Plum Night",
      color: "#ff85ab",
      softColor: "#4b2439",
      secondary: "#c9a0ff",
      secondarySoft: "#392b4b",
      page: "#251522",
      surface: "#351c2d",
      border: "#58354c",
      radius: "22px"
    }
  },
  {
    id: "amber",
    name: "Amber Dusk",
    color: "#c27b17",
    softColor: "#fff5df",
    secondary: "#357eb7",
    secondarySoft: "#eaf5fc",
    page: "#fbf8f1",
    surface: "#ffffff",
    border: "#eee5d2",
    radius: "12px",
    dark: {
      name: "Amber Night",
      color: "#ffbe55",
      softColor: "#49361c",
      secondary: "#74c6ef",
      secondarySoft: "#243b49",
      page: "#241c10",
      surface: "#332717",
      border: "#584426",
      radius: "12px"
    }
  },
  {
    id: "slate",
    name: "Slate & Copper",
    color: "#53657d",
    softColor: "#edf1f6",
    secondary: "#d07850",
    secondarySoft: "#fbf0eb",
    page: "#f4f6f8",
    surface: "#ffffff",
    border: "#dfe4ea",
    radius: "10px",
    dark: {
      name: "Slate Night",
      color: "#91a9c5",
      softColor: "#2a3948",
      secondary: "#ed9b73",
      secondarySoft: "#463129",
      page: "#151b22",
      surface: "#202a35",
      border: "#384756",
      radius: "10px"
    }
  }
];

const USER_PREFERENCES_KEY = "worksync:user-preferences";
const FONT_SIZES = ["small", "medium", "large", "custom"];
const FONT_FAMILIES = ["modern", "system", "classic", "custom"];
const THEMES = ["light", "dark"];
const CUSTOM_COLOR_KEYS = ["primary", "secondary", "page", "surface", "border"];

function getCustomColors(storedColors, mode) {
  const savedModeColors = storedColors?.[mode] || {};
  return CUSTOM_COLOR_KEYS.reduce((colors, key) => {
    const savedColor = savedModeColors[key];
    colors[key] = typeof savedColor === "string" &&
      /^#[\da-f]{6}$/i.test(savedColor)
      ? savedColor
      : DEFAULT_USER_PREFERENCES.customColors[mode][key];
    return colors;
  }, {});
}

function getClampedNumber(value, fallback, minimum, maximum) {
  const number = Number(value);
  return Number.isFinite(number)
    ? Math.min(maximum, Math.max(minimum, number))
    : fallback;
}

function getCustomFontFamily(value) {
  return typeof value === "string" && /^[a-zA-Z0-9 _-]{1,40}$/.test(value.trim())
    ? value.trim()
    : DEFAULT_USER_PREFERENCES.customFontFamily;
}

function getUserPreferencesKey() {
  const employee = JSON.parse(localStorage.getItem("currentEmployee") || "{}");
  const userId = employee.employeeId || employee.email || "guest";
  return `${USER_PREFERENCES_KEY}:${encodeURIComponent(userId)}`;
}

export function loadUserPreferences() {
  try {
    const stored = JSON.parse(
      localStorage.getItem(getUserPreferencesKey()) || "{}"
    );
    const template = stored.template === "custom" ||
      DESIGN_TEMPLATES.some(item => item.id === stored.template)
      ? stored.template
      : DEFAULT_USER_PREFERENCES.template;
    return {
      theme: THEMES.includes(stored.theme)
        ? stored.theme
        : DEFAULT_USER_PREFERENCES.theme,
      template,
      fontSize: FONT_SIZES.includes(stored.fontSize)
        ? stored.fontSize
        : DEFAULT_USER_PREFERENCES.fontSize,
      fontFamily: FONT_FAMILIES.includes(stored.fontFamily)
        ? stored.fontFamily
        : DEFAULT_USER_PREFERENCES.fontFamily,
      customFontScale: getClampedNumber(
        stored.customFontScale,
        DEFAULT_USER_PREFERENCES.customFontScale,
        80,
        140
      ),
      customFontFamily: getCustomFontFamily(stored.customFontFamily),
      customRadius: getClampedNumber(
        stored.customRadius,
        DEFAULT_USER_PREFERENCES.customRadius,
        8,
        24
      ),
      customColors: {
        light: getCustomColors(stored.customColors, "light"),
        dark: getCustomColors(stored.customColors, "dark")
      }
    };
  } catch (error) {
    console.error("Unable to load saved appearance settings:", error);
    return { ...DEFAULT_USER_PREFERENCES };
  }
}

export function saveUserPreferences(preferences) {
  localStorage.setItem(
    getUserPreferencesKey(),
    JSON.stringify(preferences)
  );
}
