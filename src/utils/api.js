const configuredApiUrl = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, "");

export const API_BASE_URL = configuredApiUrl ||
  (import.meta.env.DEV ? "http://localhost:5000" : "");

export function apiUrl(path) {
  if (!API_BASE_URL) {
    throw new Error(
      "VITE_API_URL is not configured. Set it in Vercel to your deployed Render API URL."
    );
  }

  return `${API_BASE_URL}/api${path}`;
}
