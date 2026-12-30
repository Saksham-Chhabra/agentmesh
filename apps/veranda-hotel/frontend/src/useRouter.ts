import { useCallback, useEffect, useState } from "react";

export function useRouter() {
  const read = () => ({ pathname: window.location.pathname || "/", params: new URLSearchParams(window.location.search || "") });
  const [loc, setLoc] = useState(read);
  useEffect(() => {
    const onPop = () => setLoc(read());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const navigate = useCallback((to: string) => {
    window.history.pushState({}, "", to);
    setLoc(read());
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);
  return { ...loc, navigate };
}
