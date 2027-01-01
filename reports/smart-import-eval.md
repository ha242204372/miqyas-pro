# Smart Import eval — local_tesseract

Synthetic fixtures only. Cloud adapters were not called live.

## Overall

- Fixtures: 11
- Classification accuracy: 1.0
- Question recall: 1.0
- Question precision: 1.0
- Option accuracy: 1.0
- Answer accuracy: 1.0
- Mean bbox IoU: 0.9495
- Mean confidence: 82.4222
- Mean latency (ms): 1001.2727
- Total estimated USD: 0.0

## Per fixture

| Fixture | Class | Recall | Precision | Options | Answers | IoU | Conf | Latency ms | USD |
|---|---|---|---|---|---|---|---|---|---|
| scan-single-col | questions_found | 1.0 | 1.0 | 1.0 | 1.0 | 0.9469 | 92.7 | 1184 | 0 |
| scan-two-col | questions_found | 1.0 | 1.0 | 1.0 | 1.0 | 0.9282 | 93.86 | 1303 | 0 |
| scan-answer-key | questions_found | 1.0 | 1.0 | 1.0 | 1.0 | 0.9601 | 92.25 | 1186 | 0 |
| scan-missing-answer | questions_found | 1.0 | 1.0 | 1.0 | 1.0 | 0.952 | 88.87 | 1142 | 0 |
| photo-perspective | questions_found | 1.0 | 1.0 | 1.0 | 1.0 | 0.9474 | 93.71 | 821 | 0 |
| photo-exif-rotate | questions_found | 1.0 | 1.0 | 1.0 | 1.0 | 0.9411 | 93.41 | 900 | 0 |
| photo-uneven-light | questions_found | 1.0 | 1.0 | 1.0 | 1.0 | 0.9269 | 93.16 | 891 | 0 |
| photo-blurry | questions_found | 1.0 | 1.0 | 1.0 | 1.0 | 0.9426 | 93.84 | 729 | 0 |
| page-blank | blank | 1.0 | 1.0 | None | None | None | None | 876 | 0 |
| page-watermark | watermark_only | 1.0 | 1.0 | None | None | None | None | 948 | 0 |
| page-urdu | questions_found | 1.0 | 1.0 | None | None | 1.0 | 0.0 | 1034 | 0 |
