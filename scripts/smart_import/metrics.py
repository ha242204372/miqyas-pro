#!/usr/bin/env python3
"""Eval metrics for Smart Import: recall/precision, option/answer accuracy, IoU."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any


def iou(a: list[float] | None, b: list[float] | None) -> float:
    if not a or not b or len(a) != 4 or len(b) != 4:
        return 0.0
    ax0, ay0, ax1, ay1 = a
    bx0, by0, bx1, by1 = b
    ix0, iy0 = max(ax0, bx0), max(ay0, by0)
    ix1, iy1 = min(ax1, bx1), min(ay1, by1)
    iw, ih = max(0.0, ix1 - ix0), max(0.0, iy1 - iy0)
    inter = iw * ih
    area_a = max(0.0, ax1 - ax0) * max(0.0, ay1 - ay0)
    area_b = max(0.0, bx1 - bx0) * max(0.0, by1 - by0)
    union = area_a + area_b - inter
    return inter / union if union else 0.0


def _norm(text: str) -> str:
    return " ".join((text or "").lower().split())


def match_questions(pred: list[dict[str, Any]], truth: list[dict[str, Any]]) -> list[tuple[dict, dict, float]]:
    unused = set(range(len(pred)))
    pairs = []
    for t in truth:
        best_i = None
        best_score = -1.0
        for i in unused:
            p = pred[i]
            score = 0.0
            if p.get("questionNumber") == t.get("questionNumber"):
                score += 2.0
            score += iou(p.get("bboxNorm"), t.get("bboxNorm"))
            if _norm(p.get("stemEn") or "") and _norm(p.get("stemEn") or "") == _norm(t.get("stemEn") or ""):
                score += 1.5
            if score > best_score:
                best_score = score
                best_i = i
        if best_i is None:
            continue
        unused.remove(best_i)
        pairs.append((pred[best_i], t, iou(pred[best_i].get("bboxNorm"), t.get("bboxNorm"))))
    return pairs


def score_fixture(result: dict[str, Any], truth: dict[str, Any]) -> dict[str, Any]:
    drafts = result.get("drafts") or []
    questions = truth.get("questions") or []
    pairs = match_questions(drafts, questions)
    matched = len(pairs)
    recall = matched / len(questions) if questions else (1.0 if not drafts else 0.0)
    precision = matched / len(drafts) if drafts else (1.0 if not questions else 0.0)

    option_hits = 0
    option_total = 0
    answer_hits = 0
    answer_total = 0
    ious = []
    confs = []
    for pred, gold, box_iou in pairs:
        ious.append(box_iou)
        confs.append(float(pred.get("confidence") or 0))
        gold_opts = gold.get("optionsEn") or ["", "", "", ""]
        pred_opts = pred.get("optionsEn") or ["", "", "", ""]
        if any(gold_opts):
            for i in range(4):
                option_total += 1
                if _norm(pred_opts[i] if i < len(pred_opts) else "") == _norm(gold_opts[i]):
                    option_hits += 1
        if gold.get("correctOptionIndex") is not None:
            answer_total += 1
            if pred.get("correctOptionIndex") == gold.get("correctOptionIndex"):
                answer_hits += 1
        elif gold.get("correctOptionIndex") is None and truth.get("kind") not in ("urdu",):
            answer_total += 1
            if pred.get("correctOptionIndex") is None:
                answer_hits += 1

    class_ok = result.get("pageClassification") == truth.get("pageClassification")
    lang_ok = True
    if truth.get("language") in ("ur", "ar"):
        langs = {d.get("detectedLanguage") for d in drafts} or {truth.get("language")}
        lang_ok = any(lang in ("ur", "ar", "mixed") for lang in langs) or result.get("pageClassification") in (
            "unreadable",
            "questions_found",
        )

    return {
        "id": truth.get("id"),
        "kind": truth.get("kind"),
        "pageClassification": result.get("pageClassification"),
        "expectedClassification": truth.get("pageClassification"),
        "classificationOk": class_ok,
        "languageOk": lang_ok,
        "questionRecall": round(recall, 4),
        "questionPrecision": round(precision, 4),
        "optionAccuracy": round(option_hits / option_total, 4) if option_total else None,
        "answerAccuracy": round(answer_hits / answer_total, 4) if answer_total else None,
        "meanBboxIou": round(sum(ious) / len(ious), 4) if ious else None,
        "meanConfidence": round(sum(confs) / len(confs), 2) if confs else None,
        "latencyMs": (result.get("cost") or {}).get("latencyMs"),
        "estimatedUsd": (result.get("cost") or {}).get("estimatedUsd"),
        "draftCount": len(drafts),
        "truthCount": len(questions),
    }


def summarize(rows: list[dict[str, Any]]) -> dict[str, Any]:
    def avg(key: str) -> float | None:
        vals = [row[key] for row in rows if row.get(key) is not None]
        return round(sum(vals) / len(vals), 4) if vals else None

    return {
        "fixtures": len(rows),
        "classificationAccuracy": round(sum(1 for r in rows if r["classificationOk"]) / len(rows), 4) if rows else 0,
        "questionRecall": avg("questionRecall"),
        "questionPrecision": avg("questionPrecision"),
        "optionAccuracy": avg("optionAccuracy"),
        "answerAccuracy": avg("answerAccuracy"),
        "meanBboxIou": avg("meanBboxIou"),
        "meanConfidence": avg("meanConfidence"),
        "meanLatencyMs": avg("latencyMs"),
        "totalEstimatedUsd": round(sum(float(r.get("estimatedUsd") or 0) for r in rows), 6),
    }


def render_markdown(provider: str, rows: list[dict[str, Any]], summary: dict[str, Any]) -> str:
    lines = [
        f"# Smart Import eval — {provider}",
        "",
        "Synthetic fixtures only. Cloud adapters were not called live.",
        "",
        "## Overall",
        "",
        f"- Fixtures: {summary['fixtures']}",
        f"- Classification accuracy: {summary['classificationAccuracy']}",
        f"- Question recall: {summary['questionRecall']}",
        f"- Question precision: {summary['questionPrecision']}",
        f"- Option accuracy: {summary['optionAccuracy']}",
        f"- Answer accuracy: {summary['answerAccuracy']}",
        f"- Mean bbox IoU: {summary['meanBboxIou']}",
        f"- Mean confidence: {summary['meanConfidence']}",
        f"- Mean latency (ms): {summary['meanLatencyMs']}",
        f"- Total estimated USD: {summary['totalEstimatedUsd']}",
        "",
        "## Per fixture",
        "",
        "| Fixture | Class | Recall | Precision | Options | Answers | IoU | Conf | Latency ms | USD |",
        "|---|---|---|---|---|---|---|---|---|---|",
    ]
    for row in rows:
        lines.append(
            "| {id} | {cls} | {rec} | {prec} | {opt} | {ans} | {iou} | {conf} | {lat} | {usd} |".format(
                id=row["id"],
                cls=row["pageClassification"],
                rec=row["questionRecall"],
                prec=row["questionPrecision"],
                opt=row["optionAccuracy"],
                ans=row["answerAccuracy"],
                iou=row["meanBboxIou"],
                conf=row["meanConfidence"],
                lat=row["latencyMs"],
                usd=row["estimatedUsd"],
            )
        )
    lines.append("")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--results", required=True)
    parser.add_argument("--truth-dir", required=True)
    parser.add_argument("--out-json", required=True)
    parser.add_argument("--out-md", required=True)
    parser.add_argument("--provider", default="local_tesseract")
    args = parser.parse_args()

    results = json.loads(Path(args.results).read_text(encoding="utf-8"))
    rows = []
    for item in results["fixtures"]:
        truth = json.loads((Path(args.truth_dir) / f"{item['id']}.json").read_text(encoding="utf-8"))
        rows.append(score_fixture(item["result"], truth))
        print(
            f"{item['id']}: recall={rows[-1]['questionRecall']} precision={rows[-1]['questionPrecision']} "
            f"options={rows[-1]['optionAccuracy']} answers={rows[-1]['answerAccuracy']} "
            f"iou={rows[-1]['meanBboxIou']} conf={rows[-1]['meanConfidence']} "
            f"latencyMs={rows[-1]['latencyMs']} usd={rows[-1]['estimatedUsd']}"
        )
    summary = summarize(rows)
    print("OVERALL", json.dumps(summary))
    payload = {"provider": args.provider, "summary": summary, "fixtures": rows}
    Path(args.out_json).write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    Path(args.out_md).write_text(render_markdown(args.provider, rows, summary), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
