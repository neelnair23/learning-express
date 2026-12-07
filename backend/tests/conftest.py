"""Test-wide settings: no model warm-up and no real text-to-speech (tests never load models).

AI attribution: written with Claude Code (Anthropic).
"""

import os

os.environ.setdefault("VT_NO_WARMUP", "1")
os.environ.setdefault("NARRATION", "off")
