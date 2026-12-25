# Prompt Suite v3.3.0 (`rel_3.2.0`)

Consolidated prompt suite incorporating findings from real `3.2.0` production material audits:
- Prioritizes genuinely difficult useful passage words over elementary `new` vocabulary filler.
- Enforces Read-First ordering in `opening.howToUseZh` and forbids hardcoded total-minute numbers.
- Forbids raw internal question/unit IDs, schema tokens (`fact-box`, `supported`), and unexplained diagram acronyms in student/parent prose and `answers`.
- Adds pre-Critic advisory dossier inspection and balanced MCQ option distribution across 3+ MCQs.
- Deduplicates boilerplate across Constitution and stage prompts to keep the compiled bundle `<= 33,000` chars.
