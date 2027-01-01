# Smart Import real-sample eval — before

Aggregate metrics only. No question text, options, or page images.
Text accuracy is normalized Levenshtein similarity, not exact match.

## Overall

- Pages: 11
- Classification accuracy: 0.5455
- Question recall: 0.0501
- Question precision: 0.5455
- Stem similarity: 0.0469
- Option similarity: 0.0
- Mean bbox IoU: 0.0268
- Mean confidence: 13.7217
- Wrong rows below 90: 1.0
- Mean latency (ms): 1530.0
- Total estimated USD: 0.0
- Rows flagged Urdu/Arabic: 0

## Per page

| Page | Class | Recall | Precision | Stem | Options | IoU | Conf | Wrong<90 | Latency ms |
|---|---|---|---|---|---|---|---|---|---|
| 01 | unreadable | 0.0 | 0.0 | None | None | None | None | None | 916 |
| 02 | questions_found | 0.1667 | 1.0 | 0.0825 | 0.0 | 0.0482 | 18.59 | 1.0 | 2103 |
| 03 | unreadable | 0.0 | 0.0 | None | None | None | None | None | 1235 |
| 04 | questions_found | 0.0833 | 1.0 | 0.1006 | 0.0 | 0.0 | 22.81 | 1.0 | 1322 |
| 05 | unreadable | 0.0 | 0.0 | None | None | None | None | None | 561 |
| 06 | questions_found | 0.0833 | 1.0 | 0.0 | 0.0 | 0.0634 | 0.0 | 1.0 | 2303 |
| 07 | unreadable | 0.0 | 0.0 | None | None | None | None | None | 1316 |
| 08 | questions_found | 0.0588 | 1.0 | 0.0 | 0.0 | 0.0492 | 0.0 | 1.0 | 3266 |
| 09 | unreadable | 0.0 | 0.0 | None | None | None | None | None | 1048 |
| 10 | questions_found | 0.1 | 1.0 | 0.0615 | 0.0 | 0.0 | 20.2 | 1.0 | 1126 |
| 11 | questions_found | 0.0588 | 1.0 | 0.0366 | 0.0 | 0.0 | 20.73 | 1.0 | 1634 |
