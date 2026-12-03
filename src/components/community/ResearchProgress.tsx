"use client";
import { useElapsedSeconds } from "../../web/hooks";
import { Notice } from "../ui";

/** Shown while a real research call (Keenable + Claude) runs; it can take a minute or more. */
export function ResearchProgress({ pending, what }: { pending: boolean; what: string }) {
  const secs = useElapsedSeconds(pending);
  if (!pending) return null;
  return (
    <Notice tone="info">
      {what}: researching the web, this can take a minute or more ({secs} s). The previous result stays visible until the new one arrives; nothing is replaced if the run fails.
    </Notice>
  );
}
