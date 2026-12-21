# Fastify = the presentation ring

Contents: [What a route may do](#what-a-route-may-do) · [Plugins and encapsulation](#plugins-and-encapsulation) · [Request context and tenancy](#request-context-and-tenancy) · [Errors](#errors) · [Streaming/SSE](#streamingsse) · [Anti-patterns](#anti-patterns)

API details (hooks, serialization, performance) are in `fastify-best-practices`. This file only says **what belongs in a route and what must not**.

## What a route may do

A route handler is a thin translator: [F2][Z3][B2]
1. **Declare** the contract with zod in the route `schema`, so the same schemas are the runtime validator and the static types.
2. **Resolve context** (user, tenant) from the request.
3. **Call one service method** with plain values (not `req`/`reply`).
4. **Map the result** to the response shape; let errors propagate to the error handler.

```ts
export default async function ordersRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const service = new OrdersService(app.container);

  app.get('/orders/:id', { schema: { params: IdParams } }, async (req) => {
    const { tenantId } = await getContext(app.container, req);
    const order = await service.get(tenantId, req.params.id);
    if (!order) throw new NotFoundError('Order not found');
    return order;
  });
}
```

A route must **not**: import the ORM or schema, build SQL, call external APIs, contain business rules, loop over writes, or pick statuses outside the shared error mapping. If you are scrolling in a handler, extract.

## Plugins and encapsulation

- One feature module = one Fastify plugin, registered in one place. [F3]
- Each `register` creates an **encapsulated context**; `fastify-plugin` breaks encapsulation only for the plugin it wraps. Keep a module's hooks and decorators inside the module. [F2][F3]
- Expose the container as a decoration (`app.container`) as a hand-off point for the composition root, not a place to hang services for routes to grab. [F4]
- Because plugins get everything through the container, tests build the app with overrides and pass fakes. [E4]

## Request context and tenancy

Resolve identity and tenant in one helper used by every module, so scoping is never forgotten:
- presentation resolves them and passes them **down as arguments**;
- services and repositories take the tenant id explicitly and scope every query by it;
- domain code never reads `req`, headers or sessions.

## Errors

Map errors in **one** place (`app.setErrorHandler`, registered before the modules): validation failures to 4xx, application errors to their status, anything else to a logged 500. [O4][O1]
- Services and domain throw the project's error types; they never build a reply.
- Repositories and adapters **translate** library errors into those types.

## Streaming/SSE

Streaming is a **presentation** concern. The route owns the stream and connection lifecycle; the application ring publishes events to a bus without knowing who listens. Services never receive `reply`.

## Anti-patterns

- A handler with database queries in it.
- A handler that calls an external API and loops over results to upsert rows: that is a service using a repository.
- Passing `req`/`reply`/`app.log` into a service. Pass values; inject a logger interface.
- Validating the same body again in the service. [Z2]
- Returning a database row straight from a handler: the response then silently depends on the table.
