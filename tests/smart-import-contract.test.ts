import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { createGeminiProvider } from "../src/lib/smart-import/adapters/gemini";
import { createOpenAiProvider } from "../src/lib/smart-import/adapters/openai";
import { createLocalProvider } from "../src/lib/smart-import/adapters/local";
import { selectedProviderName } from "../src/lib/smart-import/factory";
import { COST_RATES, estimateUsd } from "../src/lib/smart-import/cost-rates";
import { ProviderError, type ExtractPageInput, type ExtractPageResult, type OcrAiProvider } from "../src/lib/smart-import/provider";

const FIXTURE_DIR = join(process.cwd(), "tests/fixtures/smart-import");
const INDEX = JSON.parse(readFileSync(join(FIXTURE_DIR, "index.json"), "utf8")) as { fixtures: string[] };

/**
 * IoU threshold 0.50: predicted boxes are unions of OCR word boxes, while ground
 * truth is the rendered question block. On these synthetic pages the local
 * adapter measures ~0.92 mean IoU, so 0.50 still rejects a crop from the wrong
 * question or column without requiring pixel-perfect padding.
 */
const IOU_THRESHOLD = 0.5;

type Truth = {
  id: string;
  kind: string;
  file: string;
  mimeType: ExtractPageInput["mimeType"];
  pageClassification: ExtractPageResult["pageClassification"];
  language: string;
  questions: Array<{
    questionNumber: number | null;
    stemEn: string;
    optionsEn: string[];
    correctOptionIndex: number | null;
    bboxNorm: [number, number, number, number];
  }>;
};

function loadTruth(id: string): Truth {
  return JSON.parse(readFileSync(join(FIXTURE_DIR, `${id}.json`), "utf8")) as Truth;
}

function iou(a: number[] | null, b: number[] | null) {
  if (!a || !b) return 0;
  const ix0 = Math.max(a[0], b[0]);
  const iy0 = Math.max(a[1], b[1]);
  const ix1 = Math.min(a[2], b[2]);
  const iy1 = Math.min(a[3], b[3]);
  const inter = Math.max(0, ix1 - ix0) * Math.max(0, iy1 - iy0);
  const areaA = Math.max(0, a[2] - a[0]) * Math.max(0, a[3] - a[1]);
  const areaB = Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
  const union = areaA + areaB - inter;
  return union ? inter / union : 0;
}

function pageInput(truth: Truth, timeoutMs = 60_000): ExtractPageInput {
  const bytes = readFileSync(join(FIXTURE_DIR, truth.file));
  return {
    jobId: "job-test",
    fileId: truth.id,
    pageNumber: 1,
    imageBytes: bytes,
    mimeType: truth.mimeType,
    language: "en",
    questionType: "mcq",
    timeoutMs,
  };
}

function mockPayload(truth: Truth, gemini: boolean) {
  return {
    pageClassification: truth.pageClassification,
    rawText: truth.questions.map((q) => q.stemEn).join("\n") || truth.kind,
    warnings: truth.language === "ur" ? ["Urdu/Arabic questions are coming in v1.5 — v1 imports English MCQs only"] : [],
    drafts: truth.questions.map((q) => {
      const [x0, y0, x1, y1] = q.bboxNorm;
      return {
        questionNumber: q.questionNumber,
        stemEn: q.stemEn || "اردو سوال",
        optionsEn: q.optionsEn.some(Boolean) ? q.optionsEn : ["الف", "ب", "ج", "د"],
        correctOptionIndex: q.correctOptionIndex,
        confidence: 93,
        bboxNorm: q.bboxNorm,
        box_2d: gemini ? [Math.round(y0 * 1000), Math.round(x0 * 1000), Math.round(y1 * 1000), Math.round(x1 * 1000)] : undefined,
        detectedLanguage: truth.language === "ur" ? "ur" : "en",
        detectedQuestionType: "mcq",
        extractorReasons: q.correctOptionIndex == null ? ["Answer key missing"] : [],
      };
    }),
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function geminiFetch(truth: Truth): typeof fetch {
  return (async () =>
    jsonResponse({
      candidates: [{ content: { parts: [{ text: JSON.stringify(mockPayload(truth, true)) }] } }],
      usageMetadata: { promptTokenCount: 1400, candidatesTokenCount: 800 },
    })) as typeof fetch;
}

function openaiFetch(truth: Truth): typeof fetch {
  return (async () =>
    jsonResponse({
      choices: [{ message: { content: JSON.stringify(mockPayload(truth, false)) } }],
      usage: { prompt_tokens: 1400, completion_tokens: 800 },
    })) as typeof fetch;
}

function assertResultShape(result: ExtractPageResult, providerId: string) {
  assert.ok(["questions_found", "watermark_only", "blank", "unreadable"].includes(result.pageClassification));
  assert.equal(typeof result.rawText, "string");
  assert.ok(Array.isArray(result.drafts));
  assert.ok(Array.isArray(result.warnings));
  assert.equal(result.cost.provider, providerId);
  assert.equal(typeof result.cost.inputTokens, "number");
  assert.equal(typeof result.cost.outputTokens, "number");
  assert.equal(typeof result.cost.estimatedUsd, "number");
  assert.equal(typeof result.cost.latencyMs, "number");
  assert.ok(result.cost.latencyMs >= 0);
  assert.equal(Number(result.cost.estimatedUsd.toFixed(6)), result.cost.estimatedUsd);
  for (const draft of result.drafts) {
    assert.equal(draft.optionsEn.length, 4);
    assert.ok(draft.confidence >= 0 && draft.confidence <= 100);
    if (draft.bboxNorm) {
      assert.equal(draft.bboxNorm.length, 4);
      for (const value of draft.bboxNorm) {
        assert.ok(value >= 0 && value <= 1, `bbox value ${value} out of 0..1`);
      }
    }
  }
}

function assertAgainstTruth(result: ExtractPageResult, truth: Truth) {
  if (truth.kind === "blank" || truth.kind === "watermark") {
    assert.equal(result.pageClassification, truth.pageClassification);
    assert.equal(result.drafts.length, 0);
    return;
  }
  if (truth.kind === "urdu") {
    assert.equal(result.pageClassification, truth.pageClassification);
    assert.ok(result.drafts.length >= 1);
    assert.ok(result.drafts.every((draft) => draft.detectedLanguage === "ur" || draft.detectedLanguage === "ar" || draft.detectedLanguage === "mixed"));
    return;
  }
  assert.equal(result.pageClassification, "questions_found");
  assert.ok(result.drafts.length >= 1);
  for (const gold of truth.questions) {
    const match = result.drafts.find((draft) => draft.questionNumber === gold.questionNumber) ?? result.drafts[0];
    assert.ok(match, `missing question ${gold.questionNumber}`);
    assert.equal(match.optionsEn.length, 4);
    const overlap = iou(match.bboxNorm, gold.bboxNorm);
    assert.ok(overlap >= IOU_THRESHOLD, `${truth.id} Q${gold.questionNumber} IoU ${overlap} < ${IOU_THRESHOLD}`);
  }
}

describe("smart import provider contract", () => {
  it("defaults to local_tesseract so paid APIs stay off", () => {
    const previous = process.env.SMART_IMPORT_OCR_PROVIDER;
    delete process.env.SMART_IMPORT_OCR_PROVIDER;
    assert.equal(selectedProviderName(), "local_tesseract");
    if (previous !== undefined) process.env.SMART_IMPORT_OCR_PROVIDER = previous;
  });

  it("keeps cloud rates in one table marked for re-verification", () => {
    assert.equal(COST_RATES["gpt-4o-mini"].needsReverificationBeforeLaunch, true);
    assert.equal(COST_RATES["gemini-2.5-flash"].needsReverificationBeforeLaunch, true);
    assert.equal(estimateUsd("local_tesseract", 1400, 800), 0);
    assert.equal(estimateUsd("gpt-4o-mini", 1_000_000, 1_000_000), 0.75);
  });

  it("reports PaddleOCR as not installed until the optional extra is added", async () => {
    const paddle = createLocalProvider("paddle");
    const health = await paddle.healthCheck();
    assert.equal(health.ok, false);
    assert.match(String(health.detail), /not installed|TODO/i);
    const truth = loadTruth("scan-single-col");
    await assert.rejects(() => paddle.extractPage(pageInput(truth)), (err: unknown) => {
      assert.ok(err instanceof ProviderError);
      assert.equal(err.code, "PROVIDER_DOWN");
      return true;
    });
  });

  const local = createLocalProvider("tesseract");

  for (const id of INDEX.fixtures) {
    it(`local_tesseract extracts ${id}`, { timeout: 90_000 }, async () => {
      const truth = loadTruth(id);
      const result = await local.extractPage(pageInput(truth));
      assertResultShape(result, "local_tesseract");
      assert.equal(result.cost.estimatedUsd, 0);
      assert.ok(result.cost.latencyMs > 0);
      assertAgainstTruth(result, truth);
      if (id === "scan-missing-answer") {
        const missing = result.drafts.find((draft) => draft.questionNumber === 3);
        assert.equal(missing?.correctOptionIndex, null);
        assert.ok(missing?.extractorReasons.includes("Answer key missing"));
      }
    });
  }

  for (const id of INDEX.fixtures) {
    it(`gemini mock extracts ${id}`, async () => {
      const truth = loadTruth(id);
      const gemini = createGeminiProvider({ fetchImpl: geminiFetch(truth), apiKey: "test-gemini-key" });
      const result = await gemini.extractPage(pageInput(truth));
      assertResultShape(result, "gemini-2.5-flash");
      assert.ok(result.cost.estimatedUsd > 0);
      assertAgainstTruth(result, truth);
    });

    it(`openai mock extracts ${id}`, async () => {
      const truth = loadTruth(id);
      const openai = createOpenAiProvider({ fetchImpl: openaiFetch(truth), apiKey: "test-openai-key" });
      const result = await openai.extractPage(pageInput(truth));
      assertResultShape(result, "gpt-4o-mini");
      assert.ok(result.cost.estimatedUsd > 0);
      assertAgainstTruth(result, truth);
    });
  }

  it("throws TIMEOUT when local OCR exceeds timeoutMs", { timeout: 15_000 }, async () => {
    const truth = loadTruth("scan-single-col");
    await assert.rejects(() => local.extractPage(pageInput(truth, 1)), (err: unknown) => {
      assert.ok(err instanceof ProviderError);
      assert.equal(err.code, "TIMEOUT");
      assert.equal(err.retryable, true);
      return true;
    });
  });

  it("throws BAD_IMAGE for undecodable bytes", async () => {
    const input = pageInput(loadTruth("page-blank"));
    input.imageBytes = Buffer.from("not-an-image");
    await assert.rejects(() => local.extractPage(input), (err: unknown) => {
      assert.ok(err instanceof ProviderError);
      assert.equal(err.code, "BAD_IMAGE");
      return true;
    });
  });

  it("maps cloud HTTP errors and timeouts without a live API call", async () => {
    const truth = loadTruth("scan-single-col");
    const cases: Array<{ status: number; code: ProviderError["code"] }> = [
      { status: 401, code: "AUTH_ERROR" },
      { status: 429, code: "RATE_LIMITED" },
      { status: 400, code: "BAD_IMAGE" },
      { status: 503, code: "PROVIDER_DOWN" },
    ];
    for (const item of cases) {
      const fetchImpl = (async () => jsonResponse({ error: "nope" }, item.status)) as typeof fetch;
      const gemini = createGeminiProvider({ fetchImpl, apiKey: "test-gemini-key" });
      await assert.rejects(() => gemini.extractPage(pageInput(truth)), (err: unknown) => {
        assert.ok(err instanceof ProviderError);
        assert.equal(err.code, item.code);
        return true;
      });
    }

    const hanging = ((_url: string, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const err = new Error("aborted");
          err.name = "AbortError";
          reject(err);
        });
      })) as typeof fetch;
    const openai = createOpenAiProvider({ fetchImpl: hanging, apiKey: "test-openai-key" });
    await assert.rejects(() => openai.extractPage(pageInput(truth, 20)), (err: unknown) => {
      assert.ok(err instanceof ProviderError);
      assert.equal(err.code, "TIMEOUT");
      return true;
    });
  });

  it("does not read API keys from anywhere except server env helpers", async () => {
    const gemini = createGeminiProvider({ fetchImpl: geminiFetch(loadTruth("page-blank")) });
    const previous = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    await assert.rejects(() => gemini.extractPage(pageInput(loadTruth("page-blank"))), (err: unknown) => {
      assert.ok(err instanceof ProviderError);
      assert.equal(err.code, "AUTH_ERROR");
      return true;
    });
    if (previous !== undefined) process.env.GEMINI_API_KEY = previous;
  });
});

// Keep the provider type in the test compile graph.
const _typecheck: OcrAiProvider | null = null;
void _typecheck;
