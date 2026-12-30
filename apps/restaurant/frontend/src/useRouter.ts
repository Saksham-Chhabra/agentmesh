import { useCallback, useEffect, useState } from "react";

export interface RouteLocation {
  pathname: string;
  search: string;
  params: URLSearchParams;
}

function readLocation(): RouteLocation {
  return {
    pathname: window.location.pathname || "/",
    search: window.location.search || "",
    params: new URLSearchParams(window.location.search || ""),
  };
}

export function useRouter() {
  const [location, setLocation] = useState<RouteLocation>(() => readLocation());

  useEffect(() => {
    const onPop = () => setLocation(readLocation());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const navigate = useCallback((to: string, options?: { replace?: boolean }) => {
    if (options?.replace) {
      window.history.replaceState({}, "", to);
    } else {
      window.history.pushState({}, "", to);
    }
    setLocation(readLocation());
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  return { ...location, navigate };
}
