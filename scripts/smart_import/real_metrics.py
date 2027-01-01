#!/usr/bin/env python3
"""Aggregate metrics for the private real-sample eval. Writes no question text."""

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
    inter = max(0.0, ix1 - ix0) * max(0.0, iy1 - iy0)
    area_a = max(0.0, ax1 - ax0) * max(0.0, ay1 - ay0)
    area_b = max(0.0, bx1 - bx0) * max(0.0, by1 - by0)
    union = area_a + area_b - inter
    return inter / union if union else 0.0


def norm(text: str) -> str:
    return " ".join((text or "").lower().split())


def levenshtein(a: str, b: str) -> int:
    if a == b:
        return 0
    if not a:
        return len(b)
    if not b:
        return len(a)
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def similarity(a: str, b: str) -> float:
    left, right = norm(a), norm(b)
    if not left and not right:
        return 1.0
    denom = max(len(left), len(right), 1)
    return max(0.0, 1.0 - levenshtein(left, right) / denom)


def match_questions(pred: list[dict[str, Any]], truth: list[dict[str, Any]]) -> list[tuple[dict, dict]]:
    unused = set(range(len(pred)))
    pairs = []
    for gold in truth:
        best_i = None
        best = -1.0
        for i in unused:
            row = pred[i]
            score = iou(row.get("bboxNorm"), gold.get("bboxNorm"))
            if row.get("questionNumber") == gold.get("questionNumber"):
                score += 2.0
            score += similarity(row.get("stemEn") or "", gold.get("stemEn") or "")
            if score > best:
                best = score
                best_i = i
        if best_i is None:
            continue
        unused.remove(best_i)
        pairs.append((pred[best_i], gold))
    return pairs


def score_page(result: dict[str, Any], truth: dict[str, Any]) -> dict[str, Any]:
    drafts = result.get("drafts") or []
    questions = truth.get("questions") or []
    pairs = match_questions(drafts, questions)
    recall = len(pairs) / len(questions) if questions else (1.0 if not drafts else 0.0)
    precision = len(pairs) / len(drafts) if drafts else (1.0 if not questions else 0.0)

    stem_sims: list[float] = []
    option_sims: list[float] = []
    ious: list[float] = []
    confs: list[float] = []
    wrong_confs: list[float] = []
    right_confs: list[float] = []
    wrong_below_90 = 0
    wrong_total = 0
    missing_answer_ok = 0
    urdu_flagged = 0

    for pred, gold in pairs:
        stem_sim = similarity(pred.get("stemEn") or "", gold.get("stemEn") or "")
        pred_opts = pred.get("optionsEn") or ["", "", "", ""]
        gold_opts = gold.get("optionsEn") or ["", "", "", ""]
        opt_sim = sum(similarity(pred_opts[i] if i < len(pred_opts) else "", gold_opts[i]) for i in range(4)) / 4.0
        stem_sims.append(stem_sim)
        option_sims.append(opt_sim)
        ious.append(iou(pred.get("bboxNorm"), gold.get("bboxNorm")))
        conf = float(pred.get("confidence") or 0)
        confs.append(conf)
        text_ok = stem_sim >= 0.85 and opt_sim >= 0.85
        if text_ok:
            right_confs.append(conf)
        else:
            wrong_total += 1
            wrong_confs.append(conf)
            if conf < 90:
                wrong_below_90 += 1
        if gold.get("correctOptionIndex") is None and pred.get("correctOptionIndex") is None:
            missing_answer_ok += 1
        if pred.get("detectedLanguage") in ("ur", "ar"):
            urdu_flagged += 1

    return {
        "id": truth.get("id"),
        "pageClassification": result.get("pageClassification"),
        "expectedClassification": truth.get("pageClassification"),
        "classificationOk": result.get("pageClassification") == truth.get("pageClassification"),
        "questionRecall": round(recall, 4),
        "questionPrecision": round(precision, 4),
        "stemSimilarity": round(sum(stem_sims) / len(stem_sims), 4) if stem_sims else None,
        "optionSimilarity": round(sum(option_sims) / len(option_sims), 4) if option_sims else None,
        "meanBboxIou": round(sum(ious) / len(ious), 4) if ious else None,
        "meanConfidence": round(sum(confs) / len(confs), 2) if confs else None,
        "wrongRows": wrong_total,
        "wrongRowsBelow90": wrong_below_90,
        "meanConfidenceWrong": round(sum(wrong_confs) / len(wrong_confs), 2) if wrong_confs else None,
        "meanConfidenceRight": round(sum(right_confs) / len(right_confs), 2) if right_confs else None,
        "missingAnswerPreserved": missing_answer_ok,
        "matchedRows": len(pairs),
        "urduFlaggedRows": urdu_flagged,
        "draftCount": len(drafts),
        "truthCount": len(questions),
        "latencyMs": (result.get("cost") or {}).get("latencyMs"),
        "estimatedUsd": (result.get("cost") or {}).get("estimatedUsd"),
    }


def summarize(rows: list[dict[str, Any]]) -> dict[str, Any]:
    def avg(key: str) -> float | None:
        vals = [row[key] for row in rows if row.get(key) is not None]
        return round(sum(vals) / len(vals), 4) if vals else None

    wrong = sum(int(row.get("wrongRows") or 0) for row in rows)
    wrong_low = sum(int(row.get("wrongRowsBelow90") or 0) for row in rows)
    return {
        "pages": len(rows),
        "classificationAccuracy": round(sum(1 for row in rows if row["classificationOk"]) / len(rows), 4) if rows else 0,
        "questionRecall": avg("questionRecall"),
        "questionPrecision": avg("questionPrecision"),
        "stemSimilarity": avg("stemSimilarity"),
        "optionSimilarity": avg("optionSimilarity"),
        "meanBboxIou": avg("meanBboxIou"),
        "meanConfidence": avg("meanConfidence"),
        "wrongRowShareBelow90": round(wrong_low / wrong, 4) if wrong else None,
        "meanLatencyMs": avg("latencyMs"),
        "totalEstimatedUsd": round(sum(float(row.get("estimatedUsd") or 0) for row in rows), 6),
        "urduFlaggedRows": sum(int(row.get("urduFlaggedRows") or 0) for row in rows),
    }


def render_markdown(label: str, rows: list[dict[str, Any]], summary: dict[str, Any]) -> str:
    lines = [
        f"# Smart Import real-sample eval — {label}",
        "",
        "Aggregate metrics only. No question text, options, or page images.",
        "Text accuracy is normalized Levenshtein similarity, not exact match.",
        "",
        "## Overall",
        "",
        f"- Pages: {summary['pages']}",
        f"- Classification accuracy: {summary['classificationAccuracy']}",
        f"- Question recall: {summary['questionRecall']}",
        f"- Question precision: {summary['questionPrecision']}",
        f"- Stem similarity: {summary['stemSimilarity']}",
        f"- Option similarity: {summary['optionSimilarity']}",
        f"- Mean bbox IoU: {summary['meanBboxIou']}",
        f"- Mean confidence: {summary['meanConfidence']}",
        f"- Wrong rows below 90: {summary['wrongRowShareBelow90']}",
        f"- Mean latency (ms): {summary['meanLatencyMs']}",
        f"- Total estimated USD: {summary['totalEstimatedUsd']}",
        f"- Rows flagged Urdu/Arabic: {summary['urduFlaggedRows']}",
        "",
        "## Per page",
        "",
        "| Page | Class | Recall | Precision | Stem | Options | IoU | Conf | Wrong<90 | Latency ms |",
        "|---|---|---|---|---|---|---|---|---|---|",
    ]
    for row in rows:
        wrong = row["wrongRows"]
        calib = None if not wrong else round(row["wrongRowsBelow90"] / wrong, 4)
        lines.append(
            "| {id} | {cls} | {rec} | {prec} | {stem} | {opt} | {iou} | {conf} | {cal} | {lat} |".format(
                id=row["id"],
                cls=row["pageClassification"],
                rec=row["questionRecall"],
                prec=row["questionPrecision"],
                stem=row["stemSimilarity"],
                opt=row["optionSimilarity"],
                iou=row["meanBboxIou"],
                conf=row["meanConfidence"],
                cal=calib,
                lat=row["latencyMs"],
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
    parser.add_argument("--label", default="local_tesseract")
    args = parser.parse_args()

    results = json.loads(Path(args.results).read_text(encoding="utf-8"))
    rows = []
    for item in results["pages"]:
        truth = json.loads((Path(args.truth_dir) / f"{item['id']}.json").read_text(encoding="utf-8"))
        rows.append(score_page(item["result"], truth))
        row = rows[-1]
        print(
            f"{item['id']}: recall={row['questionRecall']} precision={row['questionPrecision']} "
            f"stem={row['stemSimilarity']} options={row['optionSimilarity']} iou={row['meanBboxIou']} "
            f"conf={row['meanConfidence']} latencyMs={row['latencyMs']}"
        )
    summary = summarize(rows)
    print("OVERALL", json.dumps(summary))
    Path(args.out_json).write_text(json.dumps({"label": args.label, "summary": summary, "pages": rows}, indent=2) + "\n", encoding="utf-8")
    Path(args.out_md).write_text(render_markdown(args.label, rows, summary), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
