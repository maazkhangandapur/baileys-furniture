"use client";

import {
  createContext,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import {
  addBasketLine,
  basketItemCount,
  BASKET_STORAGE_KEY,
  emptyBasket,
  parseStoredBasketJson,
  removeBasketLine,
  updateBasketLineQuantity,
  type BasketLineInput,
  type StoredBasket,
} from "@/lib/basket/model";

type BasketSnapshot = Readonly<{
  basket: StoredBasket;
  hydrated: boolean;
}>;

type BasketContextValue = BasketSnapshot &
  Readonly<{
    itemCount: number;
    add: (line: BasketLineInput) => void;
    updateQuantity: (signature: string, quantity: number) => void;
    remove: (signature: string) => void;
    clear: () => void;
  }>;

const serverSnapshot: BasketSnapshot = {
  basket: emptyBasket(),
  hydrated: false,
};
let currentSnapshot = serverSnapshot;
let initialized = false;
let storageListening = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function setBasket(basket: StoredBasket, persist = true): void {
  currentSnapshot = { basket, hydrated: true };
  if (persist && typeof window !== "undefined") {
    window.localStorage.setItem(BASKET_STORAGE_KEY, JSON.stringify(basket));
  }
  emit();
}

function onStorage(event: StorageEvent): void {
  if (event.storageArea !== window.localStorage || event.key !== BASKET_STORAGE_KEY) {
    return;
  }
  setBasket(parseStoredBasketJson(event.newValue), false);
}

function initialize(): void {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  currentSnapshot = {
    basket: parseStoredBasketJson(window.localStorage.getItem(BASKET_STORAGE_KEY)),
    hydrated: true,
  };
  if (!storageListening) {
    window.addEventListener("storage", onStorage);
    storageListening = true;
  }
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  initialize();
  return () => listeners.delete(listener);
}

function getSnapshot(): BasketSnapshot {
  return currentSnapshot;
}

function getServerSnapshot(): BasketSnapshot {
  return serverSnapshot;
}

const BasketContext = createContext<BasketContextValue | null>(null);

export function BasketProvider({ children }: Readonly<{ children: ReactNode }>) {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const value = useMemo<BasketContextValue>(
    () => ({
      ...snapshot,
      itemCount: basketItemCount(snapshot.basket),
      add: (line) => setBasket(addBasketLine(currentSnapshot.basket, line)),
      updateQuantity: (signature, quantity) =>
        setBasket(
          updateBasketLineQuantity(currentSnapshot.basket, signature, quantity),
        ),
      remove: (signature) =>
        setBasket(removeBasketLine(currentSnapshot.basket, signature)),
      clear: () => setBasket(emptyBasket()),
    }),
    [snapshot],
  );
  return <BasketContext.Provider value={value}>{children}</BasketContext.Provider>;
}

export function useBasket(): BasketContextValue {
  const context = useContext(BasketContext);
  if (!context) throw new Error("useBasket must be used within BasketProvider.");
  return context;
}
