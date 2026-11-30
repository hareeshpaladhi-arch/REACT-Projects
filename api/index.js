import app from "../backend/server.js";

export default function handler(request, response) {
  const requestUrl = new URL(request.url || "/", "http://vercel.local");
  const routePath = requestUrl.searchParams.get("__vercel_route");

  if (routePath !== null) {
    requestUrl.searchParams.delete("__vercel_route");
    request.url = `/api/${routePath}${requestUrl.search}`;
  }

  return app(request, response);
}
