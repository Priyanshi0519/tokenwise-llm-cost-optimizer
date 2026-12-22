import { afterEach, describe, expect, it, vi } from "vitest";
import { calculatePortfolio, calculationFailure, type WorkerReply } from "../src/calculator/calculation";
import { exampleDraft } from "../src/calculator/draft";
import { validateDraft } from "../src/calculator/validation";
import { createCalculationRunner } from "../src/calculator/worker-client";

const submission = validateDraft(exampleDraft()).submission!;

function mockWorker() {
  const worker = {
    onmessage: null as Worker["onmessage"],
    onerror: null as Worker["onerror"],
    onmessageerror: null as Worker["onmessageerror"],
    postMessage: vi.fn(),
    terminate: vi.fn(),
  };
  const instance = worker as unknown as Worker;
  return {
    worker, instance,
    create: vi.fn(() => instance),
    reply(data: WorkerReply | null) { worker.onmessage?.call(instance, new MessageEvent("message", { data })); },
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("runs the worker entry point and posts a structured reply for success and failure", async () => {
  const scope = Object.assign(new EventTarget(), { postMessage: vi.fn() });
  vi.stubGlobal("self", scope);
  await import("../src/calculator/calculator.worker");
  scope.dispatchEvent(new MessageEvent("message", { data: structuredClone(submission) }));
  scope.dispatchEvent(new MessageEvent("message", { data: null }));
  expect(scope.postMessage).toHaveBeenNthCalledWith(1, { calculation: calculatePortfolio(submission) });
  expect(scope.postMessage).toHaveBeenNthCalledWith(2, { error: calculationFailure });
});

describe("calculator worker client", () => {
  it("posts one request during rapid submissions and releases the worker after success", () => {
    const mock = mockWorker();
    const runner = createCalculationRunner(mock.create);
    const success = vi.fn();
    const failure = vi.fn();
    const result = calculatePortfolio(submission);

    runner.run(submission, success, failure);
    runner.run(submission, success, failure);
    expect(mock.create).toHaveBeenCalledTimes(1);
    expect(mock.worker.postMessage).toHaveBeenCalledExactlyOnceWith(submission);
    mock.reply({ calculation: result });

    expect(success).toHaveBeenCalledExactlyOnceWith(result);
    expect(failure).not.toHaveBeenCalled();
    expect(mock.worker.terminate).toHaveBeenCalledTimes(1);
    expect(runner.running).toBe(false);
  });

  it("ignores stale replies and errors after cancellation and resubmission", () => {
    const old = mockWorker();
    const current = mockWorker();
    const runner = createCalculationRunner(vi.fn().mockImplementationOnce(old.create).mockImplementationOnce(current.create));
    const success = vi.fn();
    const failure = vi.fn();
    const calculation = calculatePortfolio(submission);
    runner.run(submission, success, failure);
    runner.cancel();
    runner.run(submission, success, failure);
    old.reply({ calculation });
    old.worker.onmessageerror?.call(old.instance, new MessageEvent("messageerror"));
    expect(old.worker.terminate).toHaveBeenCalledTimes(1);
    expect(current.worker.terminate).not.toHaveBeenCalled();
    expect(success).not.toHaveBeenCalled();
    expect(failure).not.toHaveBeenCalled();
    current.reply({ calculation });
    expect(success).toHaveBeenCalledExactlyOnceWith(calculation);
  });

  it.each(["structured", "runtime", "decode", "malformed", "post", "startup", "timeout"] as const)(
    "clears pending state after a %s failure",
    mode => {
      vi.useFakeTimers();
      const mock = mockWorker();
      const runner = createCalculationRunner(mode === "startup" ? () => { throw new Error(); } : mock.create);
      if (mode === "post") mock.worker.postMessage.mockImplementation(() => { throw new Error(); });
      const success = vi.fn();
      const failure = vi.fn();
      runner.run(submission, success, failure);

      if (mode === "structured") mock.reply({ error: calculationFailure });
      if (mode === "runtime") mock.worker.onerror?.call(mock.instance, new Event("error") as ErrorEvent);
      if (mode === "decode") mock.worker.onmessageerror?.call(mock.instance, new MessageEvent("messageerror"));
      if (mode === "malformed") mock.reply(null);
      if (mode === "timeout") vi.advanceTimersByTime(30_000);

      expect(failure).toHaveBeenCalledExactlyOnceWith(mode === "timeout" ? expect.stringContaining("too long") : calculationFailure);
      expect(success).not.toHaveBeenCalled();
      expect(mock.worker.terminate).toHaveBeenCalledTimes(mode === "startup" ? 0 : 1);
      expect(runner.running).toBe(false);
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it("clears the timer without announcing an error when unmounting", () => {
    vi.useFakeTimers();
    const mock = mockWorker();
    const runner = createCalculationRunner(mock.create);
    const failure = vi.fn();
    runner.run(submission, vi.fn(), failure);
    runner.cancel();
    vi.advanceTimersByTime(30_000);
    expect(mock.worker.terminate).toHaveBeenCalledTimes(1);
    expect(failure).not.toHaveBeenCalled();
  });
});
