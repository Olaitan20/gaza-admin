"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { X, Check, AlertTriangle } from "lucide-react";

export async function api(path: string, method = "GET", data?: object, signal?: AbortSignal) {
  const form = data instanceof FormData;
  const response = await fetch("/api/admin/" + path, {
    method,
    cache: "no-store",
    signal,
    headers: {
      "X-Gaza-Admin": "1",
      ...(!form && data ? { "Content-Type": "application/json" } : {}),
    },
    body: form ? data : data ? JSON.stringify(data) : undefined,
  });
  if (response.status === 401) {
    window.location.replace("/login");
    throw new Error("Session expired.");
  }
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.error || "Could not complete the request. Please try again.");
  }
  return response;
}
export function issue(e: unknown) {
  return e instanceof Error ? e.message : "Please try again.";
}
export function Modal({
  title,
  onClose,
  children,
  busy = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className="desk-dialog"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      aria-labelledby="modal-title"
    >
      <div className="d-modal-bar">
        <h2 id="modal-title">{title}</h2>
        <button
          type="button"
          className="d-icon"
          aria-label="Close"
          disabled={busy}
          onClick={onClose}
        >
          <X />
        </button>
      </div>
      <div className="d-modal-content">{children}</div>
    </dialog>
  );
}
export function ErrorText({ message }: { message: string }) {
  return message ? (
    <div role="alert" className="d-error">
      <AlertTriangle size={17} />
      {message}
    </div>
  ) : null;
}
export function useNotice() {
  const [message, notify] = useState("");
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => notify(""), 4000);
    return () => clearTimeout(t);
  }, [message]);
  const toast = message && (
    <div className="d-toast" role="status">
      <Check size={17} />
      {message}
    </div>
  );
  return { toast, notify };
}
