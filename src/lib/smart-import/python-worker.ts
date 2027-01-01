import { spawn } from "node:child_process";
import { join } from "node:path";
import { pythonCandidates } from "@/lib/python-bin";
import { ingestPythonEnv } from "@/lib/ingest/python";
import { ProviderError, abortSignalForTimeout, mapAbortToTimeout } from "@/lib/smart-import/provider";

export type WorkerRequest = Record<string, unknown>;
export type WorkerResponse = {
  ok: boolean;
  code?: string;
  retryable?: boolean;
  message?: string;
  detail?: string;
  [key: string]: unknown;
};

function workerScript() {
  return join(process.cwd(), "scripts", "smart_import", "worker.py");
}

export async function runSmartImportWorker(payload: WorkerRequest, timeoutMs: number): Promise<WorkerResponse> {
  const signal = abortSignalForTimeout(timeoutMs);
  let lastError = "Python OCR worker did not run.";

  for (const bin of pythonCandidates()) {
    const prefix = bin === "py" ? ["-3"] : [];
    try {
      const result = await spawnWorker(bin, [...prefix, workerScript()], payload, signal);
      return result;
    } catch (err) {
      if (err instanceof ProviderError) throw err;
      const code = err && typeof err === "object" && "code" in err ? String((err as { code?: string }).code) : "";
      if (code === "ENOENT") {
        lastError = `Python was not found (${bin}).`;
        continue;
      }
      throw err;
    }
  }

  throw new ProviderError("PROVIDER_DOWN", true, lastError);
}

function spawnWorker(
  bin: string,
  args: string[],
  payload: WorkerRequest,
  signal: AbortSignal,
): Promise<WorkerResponse> {
  return new Promise<WorkerResponse>((resolve, reject) => {
    const child = spawn(bin, args, {
      env: { ...ingestPythonEnv(), OMP_THREAD_LIMIT: process.env.OMP_THREAD_LIMIT ?? "1" },
      stdio: ["pipe", "pipe", "pipe"],
      detached: process.platform !== "win32",
    });

    let stdout = "";
    let stderr = "";
    const killWorker = () => {
      if (!child.pid) return;
      try {
        if (process.platform === "win32") {
          spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
        } else {
          process.kill(-child.pid, "SIGKILL");
        }
      } catch {
        try {
          child.kill("SIGKILL");
        } catch {
          // The worker may already have exited.
        }
      }
    };
    const onAbort = () => {
      killWorker();
      reject(new ProviderError("TIMEOUT", true, "OCR provider timed out."));
    };
    if (signal.aborted) {
      onAbort();
      return;
    }
    signal.addEventListener("abort", onAbort, { once: true });

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdin.on("error", () => {
      // Killing the worker on timeout closes stdin; ignore the resulting EPIPE.
    });
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", (err) => {
      signal.removeEventListener("abort", onAbort);
      reject(err);
    });
    child.on("close", (status) => {
      signal.removeEventListener("abort", onAbort);
      if (signal.aborted) {
        reject(new ProviderError("TIMEOUT", true, "OCR provider timed out."));
        return;
      }
      const trimmed = stdout.trim();
      if (!trimmed) {
        reject(new ProviderError("PROVIDER_DOWN", true, stderr.trim() || `OCR worker exited ${status}`));
        return;
      }
      try {
        resolve(JSON.parse(trimmed) as WorkerResponse);
      } catch {
        reject(new ProviderError("PROVIDER_DOWN", true, "OCR worker returned invalid JSON."));
      }
    });

    child.stdin.write(JSON.stringify(payload));
    child.stdin.end();
  }).catch((err) => {
    mapAbortToTimeout(err);
  });
}

export function workerErrorToProvider(response: WorkerResponse): ProviderError {
  const code = response.code;
  if (code === "BAD_IMAGE") return new ProviderError("BAD_IMAGE", false, response.message || "Bad image.");
  if (code === "TIMEOUT") return new ProviderError("TIMEOUT", true, response.message || "OCR provider timed out.");
  if (code === "AUTH_ERROR") return new ProviderError("AUTH_ERROR", false, response.message || "Auth error.");
  if (code === "RATE_LIMITED") return new ProviderError("RATE_LIMITED", true, response.message || "Rate limited.");
  if (code === "BUDGET_EXCEEDED") {
    return new ProviderError("BUDGET_EXCEEDED", false, response.message || "Budget exceeded.");
  }
  return new ProviderError("PROVIDER_DOWN", true, response.message || "OCR provider is down.");
}
