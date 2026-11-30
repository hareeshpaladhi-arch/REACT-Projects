const configuredApiUrl = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, "");

export const API_BASE_URL = import.meta.env.DEV
  ? configuredApiUrl || "http://localhost:5000"
  : window.location.origin;

export function apiUrl(path) {
  if (!API_BASE_URL) {
    throw new Error(
      "VITE_API_URL is not configured. Set it to the URL of your Vercel API deployment."
    );
  }

  const normalizedPath = path.replace(/\/+$/, "") || "/";
  return `${API_BASE_URL}/api${normalizedPath}`;
}
