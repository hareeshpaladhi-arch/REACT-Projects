import { createContext, useContext } from "react";

export const PopupContext = createContext(null);

export function usePopup() {
  const popup = useContext(PopupContext);
  if (!popup) {
    throw new Error("usePopup must be used within a PopupProvider.");
  }
  return popup;
}
