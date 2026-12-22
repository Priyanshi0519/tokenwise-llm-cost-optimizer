// All times come from the Redis writer. No application-clock keys or read replicas.
const clock = `
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
`;

export const ingressScript = clock + `
local minute = math.floor(now / 60000)
local retry = math.ceil(((minute + 1) * 60000 - now) / 1000)
local prior = redis.call('GET', KEYS[1])
local count = 0
if prior then
  local window, value = string.match(prior, '^(%d+):(%d+)$')
  assert(window and tonumber(window) <= minute)
  if tonumber(window) == minute then count = tonumber(value) end
end
if count >= tonumber(ARGV[1]) then return {'rate_limited', retry} end
redis.call('SET', KEYS[1], minute .. ':' .. (count + 1), 'PX', 60000)
return {'allowed', 0}
`;

// Ledger hash: reservation ID -> start ms, last accounting ms, state, tokens, micros.
// Admission and settlement each change a single field. Redis Lua does not roll
// back earlier writes on error, so there is no independent refundable counter.
const ledger = clock + `
local log, halt = KEYS[1], KEYS[2]
local day = 86400000
local id = ARGV[1]
local function unpackRow(row)
  local start, last, state, tokens, cost = string.match(row, '^(%d+):(%d+):([%a_]+):(%d+):(%d+)$')
  assert(start and tonumber(start) <= tonumber(last) and tonumber(last) <= now)
  assert(state == 'reserved' or state == 'retained' or state == 'reconciled' or state == 'cancelled_before_dispatch')
  return tonumber(start), tonumber(last), state, tonumber(tokens), tonumber(cost)
end
local function writeRow(start, state, tokens, cost)
  local row = string.format('%.0f:%.0f:%s:%d:%d', start, now, state, tokens, cost)
  redis.call('HSET', log, id, row)
  redis.call('PEXPIRE', log, 3 * day)
end
`;

export const admissionScript = ledger + `
if redis.call('EXISTS', halt) == 1 then return {'blocked', 0} end
if redis.call('HEXISTS', log, id) == 1 then return {'duplicate', 0} end
local tokens, cost = tonumber(ARGV[2]), tonumber(ARGV[3])
local budget, daily, rpm = tonumber(ARGV[4]), tonumber(ARGV[5]), tonumber(ARGV[6])
local tpm, tpd = tonumber(ARGV[7]), tonumber(ARGV[8])
local itpm, otpm, completion = tonumber(ARGV[9]), tonumber(ARGV[10]), tonumber(ARGV[11])
assert(cost > 0 and tokens > 0 and budget <= 5000000 and daily <= 100)
local midnight = math.floor(now / day) * day
local dayRequests, minuteRequests, dayTokens, minuteTokens, spent = 0, 0, 0, 0, 0
local minuteWait, dayWait = 60000, day
local rows = redis.call('HGETALL', log)
for i = 1, #rows, 2 do
  local start, last, state, used, charged = unpackRow(rows[i+1])
  local age = now - last
  if age >= 2 * day then
    redis.call('HDEL', log, rows[i])
  elseif age < day then
    dayRequests = dayRequests + 1
    dayTokens = dayTokens + used
    dayWait = math.min(dayWait, day - age)
    -- Count unresolved prior-day calls for 24h. Settled cross-midnight
    -- calls also consume today's budget, never creating a gap at rollover.
    if last >= midnight or state == 'reserved' or state == 'retained' then
      spent = spent + charged
    end
    if age < 60000 then
      minuteRequests = minuteRequests + 1
      minuteTokens = minuteTokens + used
      minuteWait = math.min(minuteWait, 60000 - age)
    end
  end
end
if dayRequests >= daily then return {'request_quota', math.ceil(dayWait / 1000)} end
if minuteRequests >= rpm then return {'request_quota', math.ceil(minuteWait / 1000)} end
if tokens > tpm or tokens > tpd or tokens > itpm or completion > otpm then return {'token_quota', 0} end
if dayTokens + tokens > tpd then return {'token_quota', math.ceil(dayWait / 1000)} end
if minuteTokens + tokens > tpm or (minuteRequests + 1) * tokens > itpm or
    (minuteRequests + 1) * completion > otpm then
  return {'token_quota', math.ceil(minuteWait / 1000)}
end
if spent + cost > budget then
  return {'budget_exhausted', cost > budget and 0 or math.ceil((midnight + day - now) / 1000)}
end
writeRow(now, 'reserved', tokens, cost)
return {'reserved', id, tokens, cost}
`;

export const settlementScript = ledger + `
local state, tokens, cost = ARGV[2], tonumber(ARGV[3]), tonumber(ARGV[4])
if state == 'violation' then
  -- This interlock has no TTL. Preserve the first numeric incident for review.
  redis.call('SET', halt, id .. ':' .. ARGV[5], 'NX')
  return {'blocked', id}
end
local row = redis.call('HGET', log, id)
if not row then return {'missing', id} end
local start, last, before, reserved, maximum = unpackRow(row)
if before ~= 'reserved' then return {before, id} end
assert(state == 'reconciled' or state == 'retained' or state == 'cancelled_before_dispatch')
assert(tokens >= 0 and tokens <= reserved and cost >= 0 and cost <= maximum)
if state == 'retained' then assert(tokens == reserved and cost == maximum) end
writeRow(start, state, tokens, cost)
return {state, id}
`;
