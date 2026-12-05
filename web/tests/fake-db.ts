// A tiny stand-in for the Supabase query builder, for tests that must not touch a database.
// Every chain is recorded; `respond` decides what each finished query returns.
export interface Query {
  table: string;
  op: 'select' | 'insert' | 'update' | 'delete';
  payload?: unknown;
  filters: Array<[string, string, unknown]>;
}

export type Responder = (q: Query) => { data?: unknown; error?: { code?: string; message?: string } | null; count?: number };

export function fakeDb(respond: Responder) {
  const queries: Query[] = [];
  const from = (table: string) => {
    const q: Query = { table, op: 'select', filters: [] };
    queries.push(q);
    const run = () => {
      const r = respond(q);
      return { data: r.data ?? null, error: r.error ?? null, count: r.count ?? null };
    };
    const b: Record<string, unknown> = {};
    const chain = (name: string) => (...args: unknown[]) => {
      if (name === 'insert' || name === 'update' || name === 'delete') {
        q.op = name;
        q.payload = args[0];
      } else if (['eq', 'neq', 'in', 'is', 'not', 'or', 'lt', 'gt'].includes(name)) {
        q.filters.push([name, String(args[0]), args[1]]);
      }
      return b;
    };
    for (const m of ['select', 'insert', 'update', 'delete', 'eq', 'neq', 'in', 'is', 'not', 'or', 'lt', 'gt', 'order', 'limit']) b[m] = chain(m);
    b.maybeSingle = async () => {
      const r = run();
      return { ...r, data: Array.isArray(r.data) ? (r.data[0] ?? null) : r.data };
    };
    b.single = b.maybeSingle;
    b.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(run()).then(ok, bad);
    return b;
  };
  return { db: { from }, queries };
}

/** The value of a filter on a recorded query, e.g. filter(q, 'eq', 'id'). */
export function filter(q: Query, kind: string, column: string): unknown {
  return q.filters.find(([k, c]) => k === kind && c === column)?.[2];
}
