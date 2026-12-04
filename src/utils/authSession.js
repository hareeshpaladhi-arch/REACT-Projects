export function clearAuthSession() {
  localStorage.removeItem("authToken");
  localStorage.removeItem("mustChangePassword");
  localStorage.removeItem("currentEmployee");
  sessionStorage.clear();
}
