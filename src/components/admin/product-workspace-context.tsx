"use client";

import { createContext, useContext } from "react";

export type ProductWorkspaceBridge = Readonly<{
  onConfigDirtyChange: (dirty: boolean) => void;
  onConfigSavingChange: (saving: boolean) => void;
  onConfigSaved: (fromPricePence?: number) => void;
}>;

export const ProductWorkspaceContext =
  createContext<ProductWorkspaceBridge | null>(null);

export function useProductWorkspaceBridge(): ProductWorkspaceBridge | null {
  return useContext(ProductWorkspaceContext);
}
