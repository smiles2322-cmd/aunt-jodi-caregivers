import { useEffect, useState } from "react";
import { TZ } from "../tz";

/** Live Aunt Jodi time (America/Chicago), e.g. "7:35 AM CST". */
export default function ChicagoClock({ className = "ct-clock" }: { className?: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000 * 15); return () => clearInterval(t); }, []);
  const txt = now.toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit", timeZoneName: "short" });
  return <span className={className} title="Aunt Jodi's time (America/Chicago)" aria-label={`Aunt Jodi's time ${txt}`}>{txt}</span>;
}
