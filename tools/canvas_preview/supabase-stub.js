// The preview's stand-in for supabase-js: no network, nobody signed in.
const empty = { data: [], error: null };
const q = () => { const o = { select: () => o, eq: () => o, order: () => o, then: (f) => Promise.resolve(empty).then(f) }; return o; };
export function createClient() {
  return {
    auth: {
      getSession: async () => ({ data: { session: null } }),
      getUser: async () => ({ data: { user: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
    from: () => q(),
    rpc: async () => ({ error: null }),
    channel: () => ({ on() { return this; }, subscribe() { return this; } }),
    removeChannel() {},
  };
}
