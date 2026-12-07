"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

/*
 * Cloudflare Turnstile, the invisible bot check, for "আমার জেলা": one widget per page, shared by
 * whatever needs a token (saving a list, ❤). A token is good once: getToken() hands out the current
 * one and asks for the next. Without a site key (local development) it hands out null, and the
 * server, without its secret, doesn't ask.
 */

type Turnstile = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id?: string) => void;
  remove: (id?: string) => void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

type Ctx = { getToken: () => Promise<string | null>; ready: boolean; failed: boolean };
const TurnstileContext = createContext<Ctx>({ getToken: async () => null, ready: true, failed: false });
export const useTurnstile = () => useContext(TurnstileContext);

const SCRIPT_ID = "cf-turnstile";

export function TurnstileProvider({ siteKey, action, children }: { siteKey: string | null; action: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const token = useRef<string | null>(null);
  const waiting = useRef<((t: string | null) => void)[]>([]);
  const [ready, setReady] = useState(!siteKey);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!siteKey) return;
    let gone = false;
    const mount = () => {
      if (gone || !box.current || !window.turnstile || widget.current) return;
      widget.current = window.turnstile.render(box.current, {
        sitekey: siteKey,
        action,
        appearance: "interaction-only",
        language: "bn",
        callback: (t: string) => {
          setFailed(false);
          const next = waiting.current.shift();
          if (next) next(t);
          else {
            token.current = t;
            setReady(true);
          }
        },
        "expired-callback": () => {
          token.current = null;
          setReady(false);
        },
        "error-callback": () => {
          setFailed(true);
          waiting.current.splice(0).forEach((w) => w(null));
        },
      });
    };
    if (window.turnstile) mount();
    else {
      let s = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
      if (!s) {
        s = document.createElement("script");
        s.id = SCRIPT_ID;
        s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        s.async = true;
        document.head.appendChild(s);
      }
      s.addEventListener("load", mount);
    }
    return () => {
      gone = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [siteKey, action]);

  const getToken = useCallback(async (): Promise<string | null> => {
    if (!siteKey) return null;
    const ask = () => {
      token.current = null;
      setReady(false);
      if (widget.current) window.turnstile?.reset(widget.current);
    };
    if (token.current) {
      const t = token.current;
      ask();
      return t;
    }
    // Not ready yet: wait for the next one (at most 15 s).
    return new Promise((resolve) => {
      const done = (t: string | null) => {
        clearTimeout(timer);
        resolve(t);
        if (t) ask();
      };
      const timer = setTimeout(() => {
        waiting.current = waiting.current.filter((w) => w !== done);
        resolve(null);
      }, 15_000);
      waiting.current.push(done);
    });
  }, [siteKey]);

  return (
    <TurnstileContext.Provider value={{ getToken, ready, failed }}>
      {children}
      <div ref={box} className="flex justify-center" />
    </TurnstileContext.Provider>
  );
}
