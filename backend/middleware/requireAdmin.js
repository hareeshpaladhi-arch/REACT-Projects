export default function requireAdmin(request, response, next) {
  if (String(request.auth?.role || "").trim().toLowerCase() !== "admin") {
    return response.status(403).json({ message: "Administrator access required" });
  }

  return next();
}
