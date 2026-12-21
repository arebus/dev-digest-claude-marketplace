# Examples

Illustrative code for an imaginary shop backend. Source IDs resolve in [README.md](README.md).

Contents: [1. Fat route → rings](#1-fat-route--rings) · [2. Pure rule](#2-pull-the-rule-out-pure-and-tested) · [3. New integration](#3-adding-an-external-integration) · [4. Transaction](#4-atomic-multi-step-write) · [5. Error mapping](#5-errors-meaning-in-the-core-status-at-the-edge) · [6. New module](#6-new-module-labels) · [7. Right-sizing](#7-right-sizing)

## 1. Fat route → rings

**Before:** one handler queries the database, calls a third-party API, upserts rows in a loop, swallows errors, then shapes the response. Adding a filter means more SQL in the presentation ring, untestable without the web server and database.

✅ Split along the rings; behaviour stays the same:

```ts
// routes.ts — presentation: translate
app.get('/shops/:id/orders', { schema: { params: IdParams, querystring: OrdersQuery } }, async (req) => {
  const { tenantId } = await getContext(app.container, req);
  return service.listOrders(tenantId, req.params.id, req.query);
});

// service.ts — application: orchestrate, degrade offline
async listOrders(tenantId: string, shopId: string, q: OrdersQuery): Promise<OrderDto[]> {
  const shop = await this.shops.get(tenantId, shopId);
  if (!shop) throw new NotFoundError('Shop not found');
  await this.trySyncFromProvider(shop);            // uses a port; logs and continues on failure
  const rows = await this.orders.listForShop(tenantId, shop.id, { status: q.status });
  return rows.map(toOrderDto);                     // pure mapping in helpers.ts
}

// repository.ts — infrastructure: the only place with the ORM
async upsertMany(tenantId: string, shopId: string, orders: OrderInput[], tx?: Tx) { … }
async listForShop(tenantId: string, shopId: string, f: { status?: string }) { … }
```
Do this only when the task is already in that code. Otherwise add the filter minimally and note the debt. [O1][O3][F2]

## 2. Pull the rule out, pure and tested

```ts
// ✅ helpers.ts — no container, no db
export const canAutoApprove = (o: { flags: number; score: number | null }, minScore: number) =>
  o.flags === 0 && o.score !== null && o.score >= minScore;

// helpers.test.ts — no mocks, no async
expect(canAutoApprove({ flags: 0, score: 82 }, 80)).toBe(true);
```
```ts
// ❌ the same rule hidden in a query
.where(and(eq(t.orders.flags, 0), gte(t.orders.score, minScore)))
```
If a rule needs the clock or randomness, pass it in as an argument. [O1][O4]

## 3. Adding an external integration

Request: *"post a summary to Slack."*

```
ports.ts                    interface NotificationSink { postSummary(s: Summary): Promise<void> }
adapters/slack/sink.ts      class SlackSink implements NotificationSink   ← the ONLY file importing the SDK
adapters/fakes.ts           class FakeSink implements NotificationSink    ← records calls
container.ts                get notifications() { return this.overrides.notifications ?? (this._n ??= new SlackSink(this.secrets)); }
modules/orders/service.ts   await this.notifications.postSummary(summary)  ← no SDK import
test                        buildApp({ config, overrides: { notifications: new FakeSink() } })
```
❌ Importing the Slack SDK in a service: every application test now needs a token and the network. [H1][H2][O1b]

## 4. Atomic multi-step write

```ts
// service.ts — the use case decides the boundary
await this.db.transaction(async (tx) => {
  const order = await this.orders.insert(input, tx);
  await this.orders.insertLines(order.id, lines, tx);
  await this.stock.reserve(lines, tx);
});

// repository.ts — takes an optional executor
async insert(input: NewOrder, tx?: Tx) {
  const db = tx ?? this.db;
  const [row] = await db.insert(t.orders).values(input).returning();
  return row;
}
```
Keep external calls outside the transaction. [D2][S1][O3]

## 5. Errors: meaning in the core, status at the edge

```ts
// service.ts — no HTTP knowledge beyond the shared error class
const order = await this.orders.find(tenantId, id);
if (!order) throw new NotFoundError('Order not found');

// adapter — translate the vendor error
try { return await this.client.list(); }
catch (e) { throw new ExternalServiceError('Provider request failed', { cause: e }); }
```
`app.ts` is the one place that maps errors to HTTP responses. ❌ `reply.status(404)` inside a service. [O4]

## 6. New module: `labels`

Request: *"add labels; an order can have at most 5."*

```
modules/labels/
├── routes.ts        zod params/body; context; service.add(tenantId, orderId, name)
├── service.ts       loads current labels, applies the rule, persists
├── repository.ts    all ORM code, tenant-scoped
├── helpers.ts       canAddLabel(current: number): boolean   (+ helpers.test.ts)
└── constants.ts     MAX_LABELS
module registry      + labels
labels.it.test.ts    repository and route against a real database
```
No `domain/` folder or `ports.ts`: there is nothing to put in them yet. [G1][K1]

## 7. Right-sizing

❌ Over-built: an entity class, a repository interface with one implementation and no fake, a mapper and a use-case class for a CRUD list with one rule.

✅ `routes → service → repository` plus one pure function. The **direction** of dependencies is non-negotiable; the **amount of structure** follows the logic. [G1][K1]
