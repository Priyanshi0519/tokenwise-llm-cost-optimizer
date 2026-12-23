import { LuaFactory } from "wasmoon";
import type { RedisEval } from "../../src/security/redis";

const factory = new LuaFactory();

// Execute the production script text synchronously. Only TIME, key storage and
// the handful of Redis commands are simulated. This cannot establish server atomicity.
export async function fakeRedis() {
  const lua = await factory.createEngine({ enableProxy: false });
  lua.doStringSync(`
    data, expires = {}, {}
    redis = {}
    function redis.call(cmd, key, a, b, c, d)
      if cmd == 'TIME' then return {math.floor(ms / 1000), (ms % 1000) * 1000} end
      if expires[key] and ms >= expires[key] then data[key], expires[key] = nil, nil end
      local row = data[key]
      if cmd == 'GET' then return row or false end
      if cmd == 'PTTL' then return expires[key] and expires[key] - ms or (row and -1 or -2) end
      if cmd == 'INCR' then data[key] = tostring((tonumber(row) or 0) + 1) return tonumber(data[key]) end
      if cmd == 'SET' then
        if b == 'NX' and row then return false end
        data[key] = a
        if b == 'PX' then expires[key] = ms + c end
        return 'OK'
      end
      if cmd == 'PEXPIRE' then expires[key] = ms + a return 1 end
      if cmd == 'EXISTS' then return row and 1 or 0 end
      if cmd == 'HEXISTS' then return row and row[a] and 1 or 0 end
      if cmd == 'HGET' then return row and row[a] or false end
      if cmd == 'HSET' then
        data[key] = row or {}
        data[key][a] = b
        return 1
      end
      if cmd == 'HDEL' then row[a] = nil return 1 end
      if cmd == 'HGETALL' then
        local result = {}
        for id, value in pairs(row or {}) do
          table.insert(result, id)
          table.insert(result, value)
        end
        return result
      end
      error('Unexpected command ' .. cmd)
    end
  `);
  let now = Date.UTC(2026, 11, 22);
  const run: RedisEval = async (script, keys, args) => {
    lua.global.set("ms", now);
    lua.global.set("KEYS", keys);
    lua.global.set("ARGV", args.map(String));
    return lua.doStringSync(script);
  };
  return {
    run, advance: (ms: number) => { now += ms; }, close: () => lua.global.close(),
    rows: () => lua.doStringSync("return data['tokenwise:{ai-intake}:ledger'] or {}") as Record<string, string>,
    expiry: () => Number(lua.doStringSync("return expires['tokenwise:{ai-intake}:ledger']")) - now,
  };
}
