import { calculationFailure, type Calculation, type WorkerReply } from "./calculation";
import type { CalculatorSubmission } from "./validation";

const RESPONSE_TIMEOUT_MS = 30_000;
const timeoutFailure = "Calculation took too long. Try again or edit your workloads.";

export function createCalculationRunner(createWorker: () => Worker) {
  let cancelActive: (() => void) | undefined;

  return {
    get running() { return cancelActive !== undefined; },
    cancel() { cancelActive?.(); },
    run(submission: CalculatorSubmission, onSuccess: (calculation: Calculation) => void, onFailure: (message: string) => void) {
      if (cancelActive) return;

      let worker: Worker | undefined;
      let timer: ReturnType<typeof setTimeout> | undefined;
      function cancel() {
        // Each run owns one worker and one timer. Late events cannot settle a later run.
        if (cancelActive !== cancel) return false;
        cancelActive = undefined;
        clearTimeout(timer);
        worker?.terminate();
        return true;
      }
      function fail(message = calculationFailure) {
        if (cancel()) onFailure(message);
      }

      cancelActive = cancel;
      try {
        worker = createWorker();
        worker.onmessage = ({ data }: MessageEvent<WorkerReply | null>) => {
          if (cancelActive !== cancel) return;
          if (data && typeof data === "object" && "calculation" in data && data.calculation?.result) {
            if (cancel()) onSuccess(data.calculation);
          } else {
            fail(data && typeof data === "object" && "error" in data && typeof data.error === "string" ? data.error : undefined);
          }
        };
        worker.onerror = event => {
          event.preventDefault();
          fail();
        };
        worker.onmessageerror = () => fail();
        timer = setTimeout(() => fail(timeoutFailure), RESPONSE_TIMEOUT_MS);
        worker.postMessage(submission);
      } catch {
        fail();
      }
    },
  };
}
