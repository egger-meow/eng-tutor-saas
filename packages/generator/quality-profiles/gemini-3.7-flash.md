---
profileVersion: "2.1.0"
modelId: "gemini-3.7-flash"
modelPatterns:
  - "gemini-"
  - "gemini-3.7-flash"
  - "gemini-3-7-flash"
  - "models/gemini-3.7-flash"
  - "models/gemini-3-7-flash"
  - "gemini-2.5-flash"
  - "models/gemini-2.5-flash"
description: "Family-wide semantic quality profile for Gemini model authoring (version-independent)"
updatedAt: "2026-12-22"
---

# Gemini Family Quality Profile

## Active Quality Rules

### 1. English Naturalness
- **Target Area:** `english-naturalness`
- **Rule ID:** `gemini-nat-01`
- **Description:** Fix unnatural collocations, translated-Chinese phrasing, and robotic dialogue; prefer natural junior-high English.

### 2. Agreement & Collocations
- **Target Area:** `grammar-collocations`
- **Rule ID:** `gemini-gram-02`
- **Description:** Verify 3rd-person `-s`, tense consistency, articles, possessives, and prepositions (`interested in`, `good at`, `listen to`).

### 3. Taiwanese Chinese Naturalness
- **Target Area:** `chinese-naturalness`
- **Rule ID:** `gemini-zh-03`
- **Description:** Fluent Taiwanese Traditional Chinese (正體中文); remove translationese and Mainland terms (`初中` -> `國中`).

### 4. Causal Explanations
- **Target Area:** `explanation-causality`
- **Rule ID:** `gemini-exp-04`
- **Description:** Cite passage evidence/rules and eliminate key MCQ distractors with clear causality for solo study.

### 5. Textual Entailment
- **Target Area:** `answer-entailment`
- **Rule ID:** `gemini-entail-05`
- **Description:** Every MC key and rationale must be entailed by the source; never fuse separate facts into unsupported composites.

### 6. Reading Evidence Boundary
- **Target Area:** `evidence-boundary`
- **Rule ID:** `gemini-evid-06`
- **Description:** Reading/CAP items draw evidence strictly from `studentLesson.reading.blocks` with verbatim anchors.

### 7. Epistemic Modality
- **Target Area:** `answer-entailment`
- **Rule ID:** `gemini-modality-07`
- **Description:** Preserve qualifiers; never turn hypotheticals into asserted facts.

### 8. Task Topology
- **Target Area:** `task-topology`
- **Rule ID:** `gemini-topology-08`
- **Description:** Mix retrieval, condition-result, causal deduction, and lexical transfer; avoid template collapse.
