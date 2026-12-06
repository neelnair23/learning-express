| retriever | hit@1 | hit@k | precision | mrr | ms |
|---|---|---|---|---|---|
| bm25 / window | 0.56 | 0.88 | 0.545 | 0.665 | 85 |
| minilm / page | 0.84 | 0.96 | 0.696 | 0.9 | 5987 |
| minilm / window | 0.72 | 1.0 | 0.69 | 0.841 | 16956 |
| bge-small / page | 0.8 | 0.96 | 0.696 | 0.861 | 36858 |
| bge-small / window | 0.72 | 1.0 | 0.678 | 0.843 | 69144 |
| bge-small / window + rerank | 0.68 | 1.0 | 0.679 | 0.815 | 71411 |
| minilm / window + rerank | 0.72 | 1.0 | 0.676 | 0.829 | 30364 |
| bm25 / window + rerank | 0.64 | 0.92 | 0.627 | 0.773 | 2382 |
