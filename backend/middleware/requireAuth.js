import jwt from "jsonwebtoken";
import process from "node:process";

export default function requireAuth(request, response, next) {
  const authorization = request.get("authorization") || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!token) {
    return response.status(401).json({ message: "Authentication required" });
  }

  try {
    const claims = jwt.verify(token, process.env.JWT_SECRET);
    if (!claims || typeof claims !== "object" || !claims.employeeId) {
      return response.status(401).json({ message: "Invalid or expired token" });
    }

    request.auth = claims;
    return next();
  } catch {
    return response.status(401).json({ message: "Invalid or expired token" });
  }
}
