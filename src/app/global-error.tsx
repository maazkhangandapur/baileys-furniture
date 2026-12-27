"use client";

import { useEffect } from "react";
import "./globals.css";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error("Global error boundary caught an error:", error);
  }, [error]);

  return (
    <html lang="en-GB">
      <head>
        <title>Something Went Wrong | Baileys Furniture</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body
        className="m-0 flex min-h-screen items-center justify-center bg-[#FAF7F2] px-4 py-16 text-[#1A1816] sm:py-24"
        style={{
          margin: 0,
          backgroundColor: "#FAF7F2",
          color: "#1A1816",
          fontFamily: "Arial, Helvetica, sans-serif",
        }}
      >
        <div
          className="w-full max-w-lg rounded-3xl border border-[#EAE3D6] bg-white p-8 text-center shadow-xs sm:p-10"
          style={{
            maxWidth: "32rem",
            width: "100%",
            borderRadius: "1.5rem",
            border: "1px solid #EAE3D6",
            backgroundColor: "#ffffff",
            padding: "2rem",
            textAlign: "center",
          }}
        >
          <div
            className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full border border-[#EAE3D6] bg-[#F5EFE6] text-[#8C5E35]"
            style={{
              margin: "0 auto 1.5rem auto",
              display: "flex",
              height: "4rem",
              width: "4rem",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: "9999px",
              border: "1px solid #EAE3D6",
              backgroundColor: "#F5EFE6",
              color: "#8C5E35",
            }}
          >
            <svg
              className="h-8 w-8"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
              style={{ width: "2rem", height: "2rem" }}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.75}
                d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
              />
            </svg>
          </div>

          <p
            className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8C5E35]"
            style={{
              fontSize: "0.75rem",
              fontWeight: 600,
              letterSpacing: "0.2em",
              textTransform: "uppercase",
              color: "#8C5E35",
            }}
          >
            British Crafted Living
          </p>
          <h1
            className="mt-2 font-serif text-3xl font-bold tracking-tight text-[#1A1816] sm:text-4xl"
            style={{
              marginTop: "0.5rem",
              fontFamily: "Georgia, Cambria, 'Times New Roman', Times, serif",
              fontSize: "2rem",
              fontWeight: 700,
              letterSpacing: "-0.025em",
              color: "#1A1816",
            }}
          >
            Something Went Wrong
          </h1>
          <p
            className="mt-3 text-sm leading-relaxed text-[#2C2926]/75"
            style={{
              marginTop: "0.75rem",
              fontSize: "0.875rem",
              lineHeight: 1.625,
              color: "rgba(44, 41, 38, 0.75)",
            }}
          >
            A critical system error occurred while rendering the page. Our team
            has been notified. Please try again or return to the main showroom.
          </p>

          <div
            className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center"
            style={{
              marginTop: "2rem",
              display: "flex",
              flexWrap: "wrap",
              gap: "0.75rem",
              justifyContent: "center",
            }}
          >
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#8C5E35] px-6 text-sm font-semibold text-white shadow-xs transition hover:bg-[#724B29]"
              style={{
                display: "inline-flex",
                minHeight: "3rem",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: "0.75rem",
                backgroundColor: "#8C5E35",
                padding: "0 1.5rem",
                fontSize: "0.875rem",
                fontWeight: 600,
                color: "#ffffff",
                border: "none",
                cursor: "pointer",
              }}
            >
              Try Again
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#EAE3D6] bg-white px-6 text-sm font-semibold text-[#1A1816] transition hover:bg-[#FAF7F2]"
              style={{
                display: "inline-flex",
                minHeight: "3rem",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: "0.75rem",
                border: "1px solid #EAE3D6",
                backgroundColor: "#ffffff",
                padding: "0 1.5rem",
                fontSize: "0.875rem",
                fontWeight: 600,
                color: "#1A1816",
                textDecoration: "none",
              }}
            >
              Return to Home
            </a>
          </div>

          <div
            className="mt-8 border-t border-[#EAE3D6] pt-6 text-xs text-[#2C2926]/75"
            style={{
              marginTop: "2rem",
              borderTop: "1px solid #EAE3D6",
              paddingTop: "1.5rem",
              fontSize: "0.75rem",
              color: "rgba(44, 41, 38, 0.75)",
            }}
          >
            <p style={{ margin: 0 }}>
              Need assistance? Please contact our customer support team at{" "}
              <a
                href="mailto:support@baileysfurniture.co.uk"
                className="font-medium text-[#8C5E35] underline underline-offset-2 transition hover:text-[#724B29]"
                style={{
                  fontWeight: 500,
                  color: "#8C5E35",
                  textDecoration: "underline",
                }}
              >
                support@baileysfurniture.co.uk
              </a>
            </p>
            {error.digest ? (
              <p
                className="mt-2 font-mono text-[11px] text-[#2C2926]/50"
                style={{
                  marginTop: "0.5rem",
                  fontFamily: "monospace",
                  fontSize: "11px",
                  color: "rgba(44, 41, 38, 0.5)",
                }}
              >
                Error Reference: {error.digest}
              </p>
            ) : null}
          </div>
        </div>
      </body>
    </html>
  );
}
