export type Env = { DB: D1Database; HASH_TEST?: string };
export type Auth = {
  id: number; username: string; displayName: string; roleId: number;
  mustChange: boolean; perms: Set<string>;
};
export type AppEnv = { Bindings: Env; Variables: { auth: Auth } };
