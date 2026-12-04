const configuredApiUrl = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, "");

export const API_BASE_URL = import.meta.env.DEV
  ? configuredApiUrl || "http://localhost:5000"
  : window.location.origin;

const API_REQUEST_TIMEOUT_MS = 20_000;

export class ApiRequestError extends Error {
  constructor(message, code) {
    super(message);
    this.name = "ApiRequestError";
    this.code = code;
  }
}

export function apiUrl(path) {
  if (!API_BASE_URL) {
    throw new Error(
      "VITE_API_URL is not configured. Set it to the URL of your Vercel API deployment."
    );
  }

  const normalizedPath = path.replace(/\/+$/, "") || "/";
  return `${API_BASE_URL}/api${normalizedPath}`;
}

export async function apiFetch(input, options = {}) {
  const controller = new AbortController();
  const externalSignal = options.signal;
  let timedOut = false;
  const timeoutId = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, API_REQUEST_TIMEOUT_MS);
  const abortWithExternalSignal = () => controller.abort(externalSignal.reason);

  if (externalSignal?.aborted) {
    abortWithExternalSignal();
  } else {
    externalSignal?.addEventListener("abort", abortWithExternalSignal, {
      once: true
    });
  }

  try {
    return await fetch(input, {
      ...options,
      signal: controller.signal
    });
  } catch (error) {
    if (externalSignal?.aborted) throw error;
    if (timedOut) {
      throw new ApiRequestError(
        "The server took too long to respond. Check your connection and try again.",
        "TIMEOUT"
      );
    }
    if (error instanceof TypeError) {
      throw new ApiRequestError(
        "Unable to reach the server. Check your connection and try again.",
        "NETWORK"
      );
    }
    throw error;
  } finally {
    window.clearTimeout(timeoutId);
    externalSignal?.removeEventListener("abort", abortWithExternalSignal);
  }
}

export async function authenticatedFetch(input, options = {}) {
  const authorization = new Headers(options.headers).get("Authorization") || "";
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  const response = await apiFetch(input, options);

  if (
    response.status === 401 &&
    token &&
    token === localStorage.getItem("authToken")
  ) {
    window.dispatchEvent(new Event("auth:expired"));
  }

  return response;
}

export function getTokenExpirationTime(token) {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;

    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
    const claims = JSON.parse(decoded);
    return Number.isFinite(claims.exp) ? claims.exp * 1000 : null;
  } catch {
    return null;
  }
}
