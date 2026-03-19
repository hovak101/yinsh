"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

function ProgressBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(null);
  const isFirst = useRef(true);

  useEffect(() => {
    if (isFirst.current) {
      isFirst.current = false;
      return;
    }

    // Start loading
    setVisible(true);
    setProgress(0);

    // Animate to 90% quickly
    requestAnimationFrame(() => setProgress(90));

    // Complete after a short delay
    timerRef.current = setTimeout(() => {
      setProgress(100);
      setTimeout(() => setVisible(false), 200);
    }, 300);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [pathname, searchParams]);

  if (!visible && progress === 0) return null;

  return (
    <div
      className="fixed bottom-0 left-0 z-50 h-1 bg-primary rounded-r-full transition-all duration-300 ease-out"
      style={{
        width: `${progress}%`,
        opacity: progress === 100 ? 0 : 1,
        transition: "width 300ms ease-out, opacity 200ms ease-out 100ms",
      }}
    />
  );
}

export function RouteProgressBar() {
  return (
    <Suspense>
      <ProgressBar />
    </Suspense>
  );
}
