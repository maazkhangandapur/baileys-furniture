"use client";

import {
  createContext,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import {
  emptyWishlist,
  isItemSaved,
  parseStoredWishlistJson,
  removeWishlistItem,
  toggleWishlistItem,
  WISHLIST_STORAGE_KEY,
  type StoredWishlist,
  type WishlistItem,
} from "@/lib/wishlist/model";

type WishlistSnapshot = Readonly<{
  wishlist: StoredWishlist;
  hydrated: boolean;
}>;

export type WishlistContextValue = Readonly<{
  items: readonly WishlistItem[];
  itemCount: number;
  hydrated: boolean;
  isSaved: (slug: string) => boolean;
  toggleItem: (item: WishlistItem) => void;
  removeItem: (slug: string) => void;
  clear: () => void;
}>;

const serverSnapshot: WishlistSnapshot = {
  wishlist: emptyWishlist(),
  hydrated: false,
};

let currentSnapshot = serverSnapshot;
let initialized = false;
let storageListening = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function setWishlist(wishlist: StoredWishlist, persist = true): void {
  currentSnapshot = { wishlist, hydrated: true };
  if (persist && typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        WISHLIST_STORAGE_KEY,
        JSON.stringify(wishlist),
      );
    } catch {
      // Ignore quota/storage failure gracefully
    }
  }
  emit();
}

function onStorage(event: StorageEvent): void {
  if (
    event.storageArea !== window.localStorage ||
    event.key !== WISHLIST_STORAGE_KEY
  ) {
    return;
  }
  setWishlist(parseStoredWishlistJson(event.newValue), false);
}

function initialize(): void {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  currentSnapshot = {
    wishlist: parseStoredWishlistJson(
      window.localStorage.getItem(WISHLIST_STORAGE_KEY),
    ),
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
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): WishlistSnapshot {
  return currentSnapshot;
}

function getServerSnapshot(): WishlistSnapshot {
  return serverSnapshot;
}

const WishlistContext = createContext<WishlistContextValue | null>(null);

export function WishlistProvider({
  children,
}: Readonly<{ children: ReactNode }>) {
  const snapshot = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const value = useMemo<WishlistContextValue>(() => {
    const items = snapshot.wishlist.items;
    return {
      items,
      itemCount: items.length,
      hydrated: snapshot.hydrated,
      isSaved: (slug: string) => isItemSaved(snapshot.wishlist, slug),
      toggleItem: (item: WishlistItem) =>
        setWishlist(toggleWishlistItem(currentSnapshot.wishlist, item)),
      removeItem: (slug: string) =>
        setWishlist(removeWishlistItem(currentSnapshot.wishlist, slug)),
      clear: () => setWishlist(emptyWishlist()),
    };
  }, [snapshot]);

  return (
    <WishlistContext.Provider value={value}>
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist(): WishlistContextValue {
  const context = useContext(WishlistContext);
  if (!context) {
    throw new Error("useWishlist must be used within WishlistProvider.");
  }
  return context;
}
