"use client";

import Script from "next/script";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

const TURNSTILE_SCRIPT_URL =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type TurnstileApi = Readonly<{
  render: (
    container: HTMLElement,
    options: Readonly<{
      sitekey: string;
      action: string;
      callback: (token: string) => void;
      "expired-callback": () => void;
      "timeout-callback": () => void;
      "error-callback": () => void;
      "response-field": boolean;
    }>,
  ) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
}>;

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export type TurnstileWidgetHandle = Readonly<{
  reset: () => void;
}>;

type TurnstileWidgetProps = Readonly<{
  siteKey: string;
  action: string;
  onTokenChange: (token: string | null) => void;
  onUnavailable: () => void;
}>;

export const TurnstileWidget = forwardRef<
  TurnstileWidgetHandle,
  TurnstileWidgetProps
>(function TurnstileWidget(
  { siteKey, action, onTokenChange, onUnavailable },
  ref,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetId = useRef<string | null>(null);
  const [scriptReady, setScriptReady] = useState(false);

  const clearToken = useCallback(() => onTokenChange(null), [onTokenChange]);
  const refreshExpiredToken = useCallback(() => {
    clearToken();
    if (widgetId.current !== null && window.turnstile) {
      window.turnstile.reset(widgetId.current);
    }
  }, [clearToken]);

  const renderWidget = useCallback(() => {
    if (!scriptReady || !window.turnstile || !containerRef.current) return;
    if (widgetId.current !== null) return;

    widgetId.current = window.turnstile.render(containerRef.current, {
      sitekey: siteKey,
      action,
      callback: (token) => onTokenChange(token),
      "expired-callback": refreshExpiredToken,
      "timeout-callback": refreshExpiredToken,
      "error-callback": () => {
        clearToken();
        onUnavailable();
      },
      "response-field": false,
    });
  }, [
    action,
    clearToken,
    onTokenChange,
    onUnavailable,
    refreshExpiredToken,
    scriptReady,
    siteKey,
  ]);

  useEffect(() => {
    renderWidget();
  }, [renderWidget]);

  useEffect(
    () => () => {
      if (widgetId.current !== null && window.turnstile) {
        window.turnstile.remove(widgetId.current);
      }
      widgetId.current = null;
    },
    [],
  );

  useImperativeHandle(
    ref,
    () => ({
      reset() {
        clearToken();
        if (widgetId.current !== null && window.turnstile) {
          window.turnstile.reset(widgetId.current);
        }
      },
    }),
    [clearToken],
  );

  return (
    <div className="mt-5" aria-label="Anti-bot verification">
      <Script
        src={TURNSTILE_SCRIPT_URL}
        strategy="afterInteractive"
        onReady={() => setScriptReady(true)}
        onError={() => onUnavailable()}
      />
      <div ref={containerRef} />
      {!scriptReady ? (
        <p className="mt-2 text-xs text-neutral-500" role="status">
          Loading secure verification…
        </p>
      ) : null}
    </div>
  );
});
