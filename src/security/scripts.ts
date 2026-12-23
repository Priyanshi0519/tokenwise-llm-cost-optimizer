// All times come from the Redis writer. No application-clock keys or read replicas.
const clock = `
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
`;

const ingressWindow = `
local minute = math.floor(now / 60000)
local retry = math.ceil(((minute + 1) * 60000 - now) / 1000)
local function ingressCount(key)
  local prior = redis.call('GET', key)
  if prior then
    local window, value = string.match(prior, '^(%d+):(%d+)$')
    assert(window and tonumber(window) <= minute and tonumber(value) > 0)
    if tonumber(window) == minute then return tonumber(value) end
  end
  return 0
end
`;

export const ingressScript = clock + ingressWindow + `
local count = ingressCount(KEYS[1])
if count >= tonumber(ARGV[1]) then return {'rate_limited', retry} end
redis.call('SET', KEYS[1], minute .. ':' .. (count + 1), 'PX', 60000)
return {'allowed', minute}
`;

// Keep the existing ledger and halt keys. Legacy fields store only total
// tokens and cost. Admission reads both formats without rewriting active rows.
const ledger = clock + `
local log, halt = KEYS[1], KEYS[2]
local day, context, generation, previousGeneration = 86400000, 131072, 2048, 6144
local id = ARGV[1]
local function unpackRow(row)
  local start, last, state, input, output, total, cost =
    string.match(row, '^v2:(%d+):(%d+):([%a_]+):(%d+):(%d+):(%d+):(%d+)$')
  local legacy = not start
  local generatedLimit = generation
  if legacy then
    start, last, state, total, cost = string.match(row, '^(%d+):(%d+):([%a_]+):(%d+):(%d+)$')
    assert(start, 'Unsupported ledger row')
    -- Settled legacy cost does not identify the original generation limit.
    if (state ~= 'reserved' and state ~= 'retained') or tonumber(cost) ~= 22672 then
      generatedLimit = previousGeneration
    end
    input, output = tonumber(total), math.min(tonumber(total), generatedLimit)
  end
  start, last, input, output, total, cost =
    tonumber(start), tonumber(last), tonumber(input), tonumber(output), tonumber(total), tonumber(cost)
  assert(start <= last and last <= now and total <= context and cost <= 5000000)
  assert(input <= total and output <= total and output <= generatedLimit)
  assert(state == 'reserved' or state == 'retained' or state == 'reconciled' or state == 'cancelled_before_dispatch')
  if state == 'cancelled_before_dispatch' then
    assert(total == 0 and cost == 0)
  else
    assert(input > 0 and cost > 0)
  end
  if not legacy then
    if state == 'retained' then
      assert(input == context and output == generation and total == context)
    else
      assert(input + output == total)
    end
  end
  return start, last, state, input, output, total, cost, legacy, generatedLimit
end
local function writeRow(start, state, input, output, total, cost, legacy)
  local row
  if legacy then
    row = string.format('%.0f:%.0f:%s:%d:%d', start, now, state, total, cost)
  else
    row = string.format('v2:%.0f:%.0f:%s:%d:%d:%d:%d', start, now, state, input, output, total, cost)
  end
  redis.call('HSET', log, id, row)
  redis.call('PEXPIRE', log, 3 * day)
end
`;

export const admissionScript = ledger + ingressWindow + `
if redis.call('EXISTS', halt) == 1 then return {'blocked', 0} end
-- Ingress charged this attempt before reading the HTTP body. Recheck that
-- window here alongside all global limits without charging the attempt twice.
local receiptMinute, perIp = tonumber(ARGV[13]), tonumber(ARGV[14])
assert(receiptMinute <= minute and perIp > 0)
if receiptMinute ~= minute then return {'rate_limited', 1} end
local attempts = ingressCount(KEYS[3])
assert(attempts > 0)
if attempts > perIp then return {'rate_limited', retry} end
if redis.call('HEXISTS', log, id) == 1 then return {'duplicate', 0} end

local input, output, total, cost = tonumber(ARGV[2]), tonumber(ARGV[3]), tonumber(ARGV[4]), tonumber(ARGV[5])
local budget, daily, rpm = tonumber(ARGV[6]), tonumber(ARGV[7]), tonumber(ARGV[8])
local tpm, tpd, itpm, otpm = tonumber(ARGV[9]), tonumber(ARGV[10]), tonumber(ARGV[11]), tonumber(ARGV[12])
assert(cost > 0 and cost <= 5000000 and input > 0 and output >= 0 and output <= generation and input + output == total)
assert(budget > 0 and budget <= 5000000 and daily > 0 and daily <= 100)
local midnight = math.floor(now / day) * day
local dayRequests, minuteRequests, dayTokens, minuteTokens, spent = 0, 0, 0, 0, 0
local minuteInput, minuteOutput = 0, 0
local minuteWait, dayWait = 60000, day
local rows = redis.call('HGETALL', log)
local expired = {}
for i = 1, #rows, 2 do
  local _, last, state, usedInput, usedOutput, usedTotal, charged = unpackRow(rows[i+1])
  local age = now - last
  if age >= 2 * day then
    expired[#expired + 1] = rows[i]
  elseif age < day then
    dayRequests = dayRequests + 1
    dayTokens = dayTokens + usedTotal
    dayWait = math.min(dayWait, day - age)
    -- Unresolved prior-day calls count for 24h. A late settlement also
    -- counts in the new UTC day, so rollover cannot leave an accounting gap.
    if last >= midnight or state == 'reserved' or state == 'retained' then
      spent = spent + charged
    end
    if age < 60000 then
      minuteRequests = minuteRequests + 1
      minuteTokens = minuteTokens + usedTotal
      minuteInput = minuteInput + usedInput
      minuteOutput = minuteOutput + usedOutput
      minuteWait = math.min(minuteWait, 60000 - age)
    end
  end
end
for _, expiredId in ipairs(expired) do redis.call('HDEL', log, expiredId) end

if dayRequests >= daily then return {'request_quota', math.ceil(dayWait / 1000)} end
if minuteRequests >= rpm then return {'request_quota', math.ceil(minuteWait / 1000)} end
if total > tpm then return {'description_too_large', 0, 'combined_minute', minuteTokens, total, tpm} end
if total > tpd then return {'description_too_large', 0, 'combined_daily', dayTokens, total, tpd} end
if itpm > 0 and input > itpm then
  return {'description_too_large', 0, 'input_minute', minuteInput, input, itpm}
end
if otpm > 0 and output > otpm then
  return {'description_too_large', 0, 'output_minute', minuteOutput, output, otpm}
end
if dayTokens + total > tpd then
  return {'token_quota', math.ceil(dayWait / 1000), 'combined_daily', dayTokens, total, tpd}
end
local minuteRetry = math.ceil(minuteWait / 1000)
if minuteTokens + total > tpm then
  return {'token_quota', minuteRetry, 'combined_minute', minuteTokens, total, tpm}
end
if itpm > 0 and minuteInput + input > itpm then
  return {'token_quota', minuteRetry, 'input_minute', minuteInput, input, itpm}
end
if otpm > 0 and minuteOutput + output > otpm then
  return {'token_quota', minuteRetry, 'output_minute', minuteOutput, output, otpm}
end
if spent + cost > budget then
  return {'budget_exhausted', cost > budget and 0 or math.ceil((midnight + day - now) / 1000)}
end
writeRow(now, 'reserved', input, output, total, cost)
return {'reserved', id, input, output, total, cost}
`;

export const settlementScript = ledger + `
local state = ARGV[2]
if state == 'violation' then
  -- Keep the first incident without a TTL, even if the reservation is missing.
  redis.call('SET', halt, id .. ':' .. ARGV[7], 'NX')
  return {'blocked', id}
end
local row = redis.call('HGET', log, id)
if not row then return {'missing', id} end
local start, _, before, _, _, previousTotal, maximum, legacy, generatedLimit = unpackRow(row)
if before ~= 'reserved' then return {before, id} end

local input, output, total, cost = tonumber(ARGV[3]), tonumber(ARGV[4]), tonumber(ARGV[5]), tonumber(ARGV[6])
assert(cost >= 0 and cost <= maximum)
if state == 'retained' then
  assert(cost == maximum)
  if legacy then
    total = previousTotal
  else
    assert(input == context and output == generation and total == context)
  end
elseif state == 'reconciled' then
  assert(input > 0 and output >= 0 and output <= generatedLimit and total == input + output and cost > 0)
  assert(total <= (legacy and previousTotal or context))
else
  assert(state == 'cancelled_before_dispatch' and input == 0 and output == 0 and total == 0 and cost == 0)
end
writeRow(start, state, input, output, total, cost, legacy)
return {state, id}
`;
