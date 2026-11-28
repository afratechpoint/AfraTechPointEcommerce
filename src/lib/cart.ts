import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface CartCustomFieldAnswer {
  label: string;
  value: string;
}

export interface CartItem {
  id: string;
  name: string;
  price: number;
  image: string;
  quantity: number;
  variantName?: string;
  productKind?: "physical" | "virtual";
  virtualType?: "social" | "account" | "license" | "software";
  customFieldAnswers?: CartCustomFieldAnswer[];
}

interface CartStore {
  items: CartItem[];
  addItem: (product: CartItem) => void;
  updateCustomFieldAnswers: (
    id: string,
    variantName: string | undefined,
    answers: CartCustomFieldAnswer[]
  ) => void;
  removeItem: (id: string, variantName?: string) => void;
  updateQuantity: (id: string, variantName: string | undefined, quantity: number) => void;
  syncCatalog: (products: any[]) => void;
  clearCart: () => void;
}

export const useCart = create<CartStore>()(
  persist(
    (set) => ({
      items: [],
      addItem: (product) => set((state) => {
        const existing = state.items.find((i) => i.id === product.id && i.variantName === product.variantName);
        if (existing) {
          const addQty = Math.max(1, product.quantity || 1);
          const nextAnswers =
            product.customFieldAnswers && product.customFieldAnswers.length > 0
              ? product.customFieldAnswers
              : existing.customFieldAnswers;
          return {
            items: state.items.map((i) =>
              i.id === product.id && i.variantName === product.variantName
                ? {
                    ...i,
                    quantity: i.quantity + addQty,
                    price: product.price,
                    productKind: product.productKind ?? i.productKind,
                    virtualType: product.virtualType ?? i.virtualType,
                    customFieldAnswers: nextAnswers,
                  }
                : i
            ),
          };
        }
        return { items: [...state.items, { ...product, quantity: Math.max(1, product.quantity || 1) }] };
      }),
      updateCustomFieldAnswers: (id, variantName, answers) =>
        set((state) => ({
          items: state.items.map((i) =>
            i.id === id && i.variantName === variantName
              ? { ...i, customFieldAnswers: answers }
              : i
          ),
        })),
      removeItem: (id, variantName) => set((state) => ({
        items: state.items.filter((i) => !(i.id === id && i.variantName === variantName)),
      })),
      updateQuantity: (id, variantName, quantity) => set((state) => ({
        items: state.items.map((i) =>
          (i.id === id && i.variantName === variantName) ? { ...i, quantity } : i
        ),
      })),
      syncCatalog: (products) => set((state) => {
        if (!Array.isArray(products) || state.items.length === 0) return state;
        const map = new Map(products.map((p: any) => [p.id, p]));
        let changed = false;
        const nextItems = state.items
          .filter((item) => {
            if (!map.has(item.id)) {
              changed = true;
              return false;
            }
            return true;
          })
          .map((item) => {
            const p = map.get(item.id)!;
            let livePrice = p.salePrice ?? p.regularPrice ?? p.price ?? item.price;
            if (item.variantName && Array.isArray(p.variants)) {
              const v = p.variants.find((vr: any) => vr.name === item.variantName);
              if (v) {
                livePrice = v.salePrice ?? v.regularPrice ?? livePrice;
              }
            }
            const nextKind = p.productKind || item.productKind;
            const nextVirtualType = p.virtualType ?? item.virtualType;
            if (
              livePrice !== item.price ||
              p.name !== item.name ||
              (p.image && p.image !== item.image) ||
              nextKind !== item.productKind ||
              nextVirtualType !== item.virtualType
            ) {
              changed = true;
              return {
                ...item,
                price: livePrice,
                name: p.name,
                image: p.image || item.image,
                productKind: nextKind,
                virtualType: nextVirtualType,
              };
            }
            return item;
          });
        return changed ? { items: nextItems } : state;
      }),
      clearCart: () => set({ items: [] }),
    }),
    {
      name: 'cart-storage',
    }
  )
);
