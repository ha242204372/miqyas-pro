import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { matchChapter, type ChapterCandidate } from "../src/lib/chapter-match";

const chapters: ChapterCandidate[] = [
  { id: "c1", slug: "science-of-biology", nameEn: "The Science of Biology", sortOrder: 1 },
  { id: "c2", slug: "biodiversity", nameEn: "Biodiversity", sortOrder: 2 },
  { id: "c3", slug: "the-cell", nameEn: "The Cell", sortOrder: 3 },
  { id: "c10", slug: "reproduction", nameEn: "Reproduction in Plants", sortOrder: 10 },
];

describe("deterministic auto-chapter matching", () => {
  it("maps ch1.pdf to chapter 1", () => {
    const match = matchChapter({ filename: "ch1.pdf", chapters });
    assert.equal(match.chapterId, "c1");
    assert.equal(match.source, "filename");
    assert.equal(match.needsReview, false);
  });

  it("maps Chapter 10.pdf to chapter 10", () => {
    const match = matchChapter({ filename: "Chapter 10.pdf", chapters });
    assert.equal(match.chapterId, "c10");
    assert.equal(match.needsReview, false);
  });

  it("maps ch_02.pdf and unit-4.pdf patterns", () => {
    assert.equal(matchChapter({ filename: "ch_02.pdf", chapters }).chapterId, "c2");
    const numbered = [
      ...chapters,
      { id: "c4", slug: "cell-cycle", nameEn: "Cell Cycle", sortOrder: 4 },
    ];
    assert.equal(matchChapter({ filename: "unit-4.pdf", chapters: numbered }).chapterId, "c4");
  });

  it("matches a chapter title from the filename or header", () => {
    const match = matchChapter({
      filename: "notes.pdf",
      headerText: "Class 9 Biology\nThe Cell\nShort Questions",
      chapters,
    });
    assert.equal(match.chapterId, "c3");
    assert.equal(match.source, "title");
  });

  it("flags ambiguous filename versus header mismatch", () => {
    const match = matchChapter({
      filename: "ch1.pdf",
      headerText: "Chapter 3 The Cell",
      chapters,
    });
    assert.equal(match.source, "ambiguous");
    assert.equal(match.needsReview, true);
    assert.equal(match.chapterId, "c1");
  });

  it("falls back when the file cannot be matched", () => {
    const match = matchChapter({ filename: "random-notes.pdf", headerText: "Practice sheet", chapters });
    assert.equal(match.chapterId, null);
    assert.equal(match.source, "unmatched");
    assert.equal(match.needsReview, true);
  });
});
