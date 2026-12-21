---
profileVersion: "2.1.0"
modelId: "gpt-editorial"
modelPatterns:
  - "gpt-"
  - "chatgpt"
  - "o3"
  - "o4"
description: "Anti-conservative editorial quality profile for OpenAI GPT/ChatGPT/reasoning model families (version-independent)"
updatedAt: "2026-12-22"
---

# GPT Editorial Quality Profile

## Active Quality Rules

### 1. Hook-First Opening
- **Target Area:** `english-naturalness`
- **Rule ID:** `gpt-hook-01`
- **Description:** Ban Wikipedia/essay openings ("In today's world...", "X is very popular...", "Have you ever wondered..."). Open in a concrete moment, verified number, or contrast.
- **Check Points:**
  - BAD: "Basketball is a very popular sport." / GOOD: "Before tip-off, Steph Curry only counts swishes—rim bounces score zero."

### 2. Non-Preachy Ending
- **Target Area:** `english-naturalness`
- **Rule ID:** `gpt-ending-02`
- **Description:** Ban moralizing closings ("This teaches us that..."). End on a real consequence, surprising detail, or open curiosity hook.
- **Check Points:**
  - BAD: "Practice helps us succeed." / GOOD: "When defenders step out to the logo, the lane opens wide."

### 3. Magazine Pacing
- **Target Area:** `english-naturalness`
- **Rule ID:** `gpt-voice-03`
- **Description:** Mix short + medium sentences with concrete verbs; cut filler transitions ("Moreover", "In conclusion").

### 4. Taiwanese Traditional Chinese
- **Target Area:** `chinese-naturalness`
- **Rule ID:** `gpt-zh-04`
- **Description:** Use natural Taiwanese Traditional Chinese (正體中文); no translationese or Mainland terms (`初中` -> `國中`).

### 5. Exact Attribution & Causality
- **Target Area:** `explanation-causality`
- **Rule ID:** `gpt-grounding-05`
- **Description:** Keep exact entity/mode attribution, control conditions, and causal answer explanations without fusing separate facts.

### 6. S3 Feedback & Serial Continuity
- **Target Area:** `level-calibration`
- **Rule ID:** `gpt-loop-06`
- **Description:** Address verified `incorrect` items gently with fresh scenarios (never penalize `unanswered`/`open_review`), and make EP.02/03 serial packets organically recycle prior-arc vocabulary instead of rebooting cold.
