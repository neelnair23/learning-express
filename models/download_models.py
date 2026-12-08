"""Download the local models ahead of time, so the first lesson doesn't wait on them.

The app downloads them on first use anyway; this just front-loads it (useful before a demo
or on a slow connection). Models go into the Hugging Face cache, not this folder.

    python models/download_models.py          # the two models the app uses (~420 MB)
    python models/download_models.py --all    # plus the evaluation-only models (~640 MB)

AI attribution: written with Claude Code (Anthropic).
"""

from __future__ import annotations

import argparse
import sys

APP = ["sentence-transformers/all-MiniLM-L6-v2", "hexgrad/Kokoro-82M"]
EVALUATION_ONLY = ["BAAI/bge-small-en-v1.5", "cross-encoder/ms-marco-MiniLM-L-6-v2"]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--all", action="store_true", help="also fetch the models only the evaluation uses")
    args = parser.parse_args()

    try:
        from huggingface_hub import snapshot_download
    except ImportError:
        print("Install the requirements first:  pip install -r requirements.txt", file=sys.stderr)
        return 1

    for repo in APP + (EVALUATION_ONLY if args.all else []):
        print(f"Fetching {repo} ...", flush=True)
        path = snapshot_download(repo)
        print(f"  ready: {path}")
    print("Done. See models/models.yaml for what each model does.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
