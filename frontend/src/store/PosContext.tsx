import React, { createContext, useContext, useMemo, useReducer } from "react";
import type { CartLine, CartState, Customer, DiscountType, HeldOrder } from "../types";

const DEFAULT_TAX_RATE = 0.08;

interface PosState {
  cart: CartState;
  heldOrders: HeldOrder[];
}

type Action =
  | { type: "ADD_LINE"; line: Omit<CartLine, "lineId" | "qty">; qty?: number }
  | { type: "INC_QTY"; lineId: string; delta: number }
  | { type: "SET_QTY"; lineId: string; qty: number }
  | { type: "REMOVE_LINE"; lineId: string }
  | { type: "SET_LINE_NOTE"; lineId: string; note: string }
  | { type: "SET_LINE_DISCOUNT"; lineId: string; percent: number }
  | { type: "SET_CUSTOMER"; customer?: Customer }
  | { type: "SET_ORDER_DISCOUNT"; discountType: DiscountType; value: number }
  | { type: "CLEAR_CART" }
  | { type: "HOLD_ORDER"; note?: string }
  | { type: "RESUME_ORDER"; orderId: string }
  | { type: "DELETE_HELD"; orderId: string };

const emptyCart = (): CartState => ({
  lines: [],
  customer: undefined,
  orderDiscount: { type: "none", value: 0 },
});

const initialState: PosState = {
  cart: emptyCart(),
  heldOrders: [],
};

function reducer(state: PosState, action: Action): PosState {
  switch (action.type) {
    case "ADD_LINE": {
      const qtyToAdd = action.qty ?? 1;
      const hasModifiers = (action.line.modifiers?.length ?? 0) > 0;
      const existing = hasModifiers
        ? undefined
        : state.cart.lines.find(
            (l) =>
              l.productId === action.line.productId &&
              l.variantId === action.line.variantId &&
              !l.note &&
              !(l.modifiers?.length ?? 0)
          );
      if (existing) {
        return {
          ...state,
          cart: {
            ...state.cart,
            lines: state.cart.lines.map((l) =>
              l.lineId === existing.lineId ? { ...l, qty: l.qty + qtyToAdd } : l
            ),
          },
        };
      }
      const newLine: CartLine = {
        ...action.line,
        lineId: `line-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        qty: qtyToAdd,
      };
      return { ...state, cart: { ...state.cart, lines: [...state.cart.lines, newLine] } };
    }
    case "INC_QTY": {
      return {
        ...state,
        cart: {
          ...state.cart,
          lines: state.cart.lines
            .map((l) => (l.lineId === action.lineId ? { ...l, qty: l.qty + action.delta } : l))
            .filter((l) => l.qty > 0),
        },
      };
    }
    case "SET_QTY": {
      return {
        ...state,
        cart: {
          ...state.cart,
          lines: state.cart.lines
            .map((l) => (l.lineId === action.lineId ? { ...l, qty: action.qty } : l))
            .filter((l) => l.qty > 0),
        },
      };
    }
    case "REMOVE_LINE":
      return { ...state, cart: { ...state.cart, lines: state.cart.lines.filter((l) => l.lineId !== action.lineId) } };
    case "SET_LINE_NOTE":
      return {
        ...state,
        cart: {
          ...state.cart,
          lines: state.cart.lines.map((l) => (l.lineId === action.lineId ? { ...l, note: action.note } : l)),
        },
      };
    case "SET_LINE_DISCOUNT":
      return {
        ...state,
        cart: {
          ...state.cart,
          lines: state.cart.lines.map((l) =>
            l.lineId === action.lineId ? { ...l, discountPercent: action.percent } : l
          ),
        },
      };
    case "SET_CUSTOMER":
      return { ...state, cart: { ...state.cart, customer: action.customer } };
    case "SET_ORDER_DISCOUNT":
      return { ...state, cart: { ...state.cart, orderDiscount: { type: action.discountType, value: action.value } } };
    case "CLEAR_CART":
      return { ...state, cart: emptyCart() };
    case "HOLD_ORDER": {
      if (state.cart.lines.length === 0) return state;
      const held: HeldOrder = {
        id: `hold-${Date.now()}`,
        createdAt: Date.now(),
        cart: { ...state.cart, heldNote: action.note },
      };
      return { ...state, heldOrders: [...state.heldOrders, held], cart: emptyCart() };
    }
    case "RESUME_ORDER": {
      const held = state.heldOrders.find((h) => h.id === action.orderId);
      if (!held) return state;
      return {
        ...state,
        cart: held.cart,
        heldOrders: state.heldOrders.filter((h) => h.id !== action.orderId),
      };
    }
    case "DELETE_HELD":
      return { ...state, heldOrders: state.heldOrders.filter((h) => h.id !== action.orderId) };
    default:
      return state;
  }
}

export function lineModifiersTotal(l: CartLine): number {
  return (l.modifiers ?? []).reduce((sum, m) => sum + m.priceDeltaCents / 100, 0);
}

export function lineEffectiveUnitPrice(l: CartLine): number {
  return l.unitPrice + lineModifiersTotal(l);
}

export function computeTotals(cart: CartState, taxRate: number = DEFAULT_TAX_RATE) {
  const lineTotals = cart.lines.map((l) => {
    const gross = lineEffectiveUnitPrice(l) * l.qty;
    const discount = l.discountPercent ? gross * (l.discountPercent / 100) : 0;
    return gross - discount;
  });
  const subtotal = lineTotals.reduce((a, b) => a + b, 0);
  let orderDiscountAmount = 0;
  if (cart.orderDiscount.type === "percent") {
    orderDiscountAmount = subtotal * (cart.orderDiscount.value / 100);
  } else if (cart.orderDiscount.type === "amount") {
    orderDiscountAmount = Math.min(cart.orderDiscount.value, subtotal);
  }
  const discountedSubtotal = subtotal - orderDiscountAmount;
  const taxTotal = discountedSubtotal * taxRate;
  const grandTotal = discountedSubtotal + taxTotal;
  const itemDiscountTotal = cart.lines.reduce((sum, l) => {
    const gross = lineEffectiveUnitPrice(l) * l.qty;
    return sum + (l.discountPercent ? gross * (l.discountPercent / 100) : 0);
  }, 0);
  return {
    subtotal,
    discountTotal: orderDiscountAmount + itemDiscountTotal,
    taxTotal,
    grandTotal,
    itemCount: cart.lines.reduce((a, l) => a + l.qty, 0),
  };
}

interface PosContextValue {
  state: PosState;
  dispatch: React.Dispatch<Action>;
  totals: ReturnType<typeof computeTotals>;
}

const PosContext = createContext<PosContextValue | null>(null);

export function PosProvider({ children, taxRate }: { children: React.ReactNode; taxRate?: number }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const totals = useMemo(() => computeTotals(state.cart, taxRate), [state.cart, taxRate]);
  const value = useMemo(() => ({ state, dispatch, totals }), [state, totals]);
  return <PosContext.Provider value={value}>{children}</PosContext.Provider>;
}

export function usePos() {
  const ctx = useContext(PosContext);
  if (!ctx) throw new Error("usePos must be used within PosProvider");
  return ctx;
}
