# Examples

Illustrative code for an imaginary shop app. Source IDs resolve in [README.md](README.md).

Contents: [1. Constant scope](#1-where-does-this-constant-go) · [2. Helper vs hook](#2-helper-vs-hook) · [3. Thin page](#3-making-a-page-thin) · [4. New route](#4-adding-a-new-route) · [5. Premature abstraction](#5-premature-abstraction) · [6. Business logic out of JSX](#6-business-logic-out-of-jsx)

## 1. Where does this constant go?

`OrdersPanel/constants.ts` holds `STATUS_ORDER`. `OrderCard` (a sibling) now needs the same order.

❌ Copy it (two sources of truth), or push it to `src/lib/constants.ts` (only two siblings of one route use it). [R1][R7]

✅ One level up, at the scope that covers both consumers:

```
orders/[orderId]/
├── constants.ts                 ← STATUS_ORDER lives here (route level)
├── page.tsx
└── _components/
    ├── OrdersPanel/
    └── OrderCard/               imports from "../../constants"
```
Promote one level per new consumer group.

## 2. Helper vs hook

```ts
// ✅ helpers.ts — pure: data in, data out, no React
export function countByStatus(orders: Pick<Order, "status">[]) { … }

// ✅ lib/hooks/orders.ts — touches the cache/network, so it's a hook
export function useOrders(shopId: string) {
  return useQuery({ queryKey: ["orders", shopId], queryFn: () => api.get(…) });
}
```
```ts
// ❌ named like a hook, calls none
export function useStatusCounts(orders) { return countByStatus(orders); }
```
[D3][R15]

## 3. Making a page thin

A `page.tsx` has grown to ~185 lines with many data hooks, derived data and tab/drawer state.

❌ Add one more hook and derivation to the page.

✅ Push orchestration into one hook, rendering into a view:
```
orders/[orderId]/
├── page.tsx                      reads params → <OrderDetailView orderId=… />
└── _components/
    └── OrderDetailView/
        ├── OrderDetailView.tsx   tabs, layout, local UI state
        ├── useOrderDetail.ts     queries, mutations, refetch
        ├── helpers.ts            pure derivations (+ test)
        └── index.ts
```
Do this only when the task already touches the page. [M1][P1][R12]

## 4. Adding a new route

Request: "add `/shops/[shopId]/insights` with a chart and filters."

```
app/shops/[shopId]/insights/
├── page.tsx                      thin: params → <InsightsView />
├── constants.ts                  FILTER_KEYS, DEFAULT_RANGE (no sentences)
├── helpers.ts                    pure: bucketByDay(), applyFilters()  (+ helpers.test.ts)
└── _components/
    ├── InsightsView/
    ├── FilterBar/
    └── TrendChart/
lib/hooks/insights.ts             useInsights(shopId, filters)
messages/en/insights.json         labels and titles, if the app is translated
```
Filters live in the **URL**, data in the query cache, only transient UI in `useState`. No `fetch` in components. [D4][K2][N1]

## 5. Premature abstraction

Two cards look alike: `OrderCard` and `InvoiceCard`.

❌ Immediately build `<GenericCard variant=… showFooter compact onAction renderBody … />`.

✅ Keep both. Extract only the part that is *the same concept* (e.g. a `StatusIcon`) once it appears a second time. The cost of the wrong abstraction exceeds the cost of duplication. [R6][R7][R10]

## 6. Business logic out of JSX

❌
```tsx
<button onClick={async () => {
  if (o.total > 1000 || o.status !== "draft") return;   // rule buried in a handler
  await api.post(`/orders/${o.id}/confirm`);
  notify("Confirmed");                                  // hard-coded string
}}>Confirm</button>
```

✅
```ts
// helpers.ts — pure rule, unit-tested
export const canConfirm = (o: Pick<Order, "total" | "status">) =>
  o.total <= AUTO_CONFIRM_LIMIT && o.status === "draft";

// lib/hooks/orders.ts — mutation, invalidation, translated toast
export function useConfirmOrder(shopId: string) { … }
```
```tsx
<button disabled={!canConfirm(o)} onClick={() => confirm(o.id)}>{t("confirm")}</button>
```
[M1][P1][D5]
