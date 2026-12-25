export const curriculumStyles = `
  @page {
    size: A4;
    margin: 14mm 15mm 16mm;
    @bottom-center {
      content: "紙屬英文  ·  " counter(page);
      font-size: 8pt;
      color: #6c645c;
      font-family: "Noto Sans TC", "Microsoft JhengHei", Arial, sans-serif;
    }
  }

  * {
    box-sizing: border-box;
  }

  body {
    margin: 0;
    color: #1f2421;
    background: #ffffff;
    font-family: "Noto Sans TC", "Microsoft JhengHei", -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif;
    font-size: 10pt;
    line-height: 1.6;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  /* Structural Typography & Headings */
  h1, h2, h3, h4 {
    color: #172d29;
    break-after: avoid;
    page-break-after: avoid;
    margin-top: 0;
  }

  h1 {
    font-family: "Noto Serif TC", Georgia, serif;
    font-size: 22pt;
    line-height: 1.25;
    letter-spacing: 0.01em;
    margin-bottom: 2mm;
    font-weight: 700;
  }

  h2 {
    font-size: 13.5pt;
    font-weight: 700;
    color: #173e37;
    border-bottom: 1.5px solid #d8cdbd;
    padding-bottom: 1.5mm;
    margin: 6mm 0 2.5mm;
  }

  h3 {
    font-size: 11pt;
    font-weight: 700;
    color: #282420;
    margin: 4mm 0 2mm;
  }

  p {
    margin: 0 0 2.5mm;
  }

  ul, ol {
    margin: 0 0 3mm;
    padding-left: 5.5mm;
  }

  li {
    margin-bottom: 1.2mm;
  }

  .muted {
    color: #6c645c;
  }

  .small {
    font-size: 8.5pt;
    color: #6c645c;
  }

  /* Header & Banner */
  header {
    border-bottom: 1.5px solid #b7aa98;
    padding-bottom: 4mm;
    margin-bottom: 5mm;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .brand-bar {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    margin-bottom: 1.5mm;
  }

  .brand-title {
    color: #765d42;
    font-size: 9pt;
    font-weight: 700;
    letter-spacing: 0.15em;
  }

  .brand-edition {
    display: inline-block;
    font-size: 8pt;
    font-weight: 700;
    padding: 0.5mm 2.5mm;
    border-radius: 2px;
    letter-spacing: 0.05em;
  }

  .brand-edition.student {
    background: #eaf1ec;
    color: #173e37;
    border: 1px solid #c2d5c7;
  }

  .brand-edition.parent {
    background: #fbf0e4;
    color: #8b4f26;
    border: 1px solid #e7ceb7;
  }

  .header-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 2mm 6mm;
    color: #5c564e;
    font-size: 9pt;
    margin-top: 1.5mm;
  }

  .header-meta-item {
    display: inline-flex;
    align-items: center;
    gap: 1.5mm;
  }

  .header-meta-badge {
    background: #f4ede2;
    color: #765d42;
    padding: 0.5mm 2mm;
    border-radius: 2px;
    font-weight: 600;
    font-size: 8.5pt;
  }

  /* Orientation Callout & Goal Panel */
  .orientation-card {
    border: 1px solid #d8cdbd;
    background: #faf7f2;
    border-left: 4.5px solid #8b4f26;
    padding: 3.5mm 4.5mm;
    margin: 3.5mm 0 5mm;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .kicker {
    color: #8b4f26;
    font-size: 8.5pt;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    margin-bottom: 1.5mm;
  }

  .goals-list {
    margin: 1.5mm 0 2.5mm;
    padding-left: 4.5mm;
    color: #24201c;
  }

  .goals-list li {
    margin-bottom: 1mm;
    font-weight: 500;
  }

  .guide-tip {
    border-top: 1px dashed #d5cbbe;
    padding-top: 2mm;
    margin-top: 2.5mm;
    font-size: 8.5pt;
    color: #5c564e;
    display: flex;
    flex-wrap: wrap;
    gap: 1.5mm 4mm;
  }

  .guide-step {
    display: inline-flex;
    align-items: center;
    gap: 1mm;
  }

  .guide-step-num {
    background: #e5ddd0;
    color: #4a423a;
    width: 4mm;
    height: 4mm;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 7.5pt;
    font-weight: 700;
  }

  /* Warm-Up Section */
  .warmup-box {
    border: 1px solid #d8cdbd;
    background: #ffffff;
    padding: 3.5mm 4.5mm;
    margin: 3mm 0 5mm;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .warmup-prompt {
    font-weight: 600;
    color: #173e37;
    margin-bottom: 2mm;
  }

  .opening-examples {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 3mm;
    margin: 2mm 0 3mm;
  }
  .opening-example { border-left: 2px solid #8c8275; padding: 2mm 3mm; overflow-wrap: anywhere; }
  .opening-notice { margin-bottom: 0; }
  .opening-purpose { border-left: 3px solid #8c8275; padding: 1mm 4mm; margin: 3mm 0 5mm; break-inside: avoid; }
  .opening-purpose h2 { margin-top: 0; }

  /* Reading Section & Genres */
  .reading-container {
    margin: 4mm 0 6mm;
  }

  .reading-header {
    margin-bottom: 3mm;
  }

  .reading-meta-bar {
    background: #f6f2ea;
    border-left: 3px solid #765d42;
    padding: 2mm 3.5mm;
    margin: 2mm 0 3.5mm;
    font-size: 9pt;
    color: #4a433c;
  }

  .reading-meta-bar.illustrated {
    display: grid;
    grid-template-columns: 1fr 40mm;
    align-content: center;
    column-gap: 4mm;
    break-inside: avoid;
    break-after: avoid;
  }
  .reading-meta-bar.illustrated img {
    grid-area: 1 / 2 / 3 / 3;
    width: 40mm;
    height: auto;
    align-self: center;
    filter: grayscale(1) brightness(1.15);
  }

  .reading-tips {
    color: #6b6256;
    font-size: 8.5pt;
    margin-top: 1mm;
  }

  .reading-content {
    font-family: "Noto Serif TC", Georgia, "Times New Roman", serif;
    font-size: 11pt;
    line-height: 1.8;
    color: #1a1e1b;
  }

  .reading-paragraph {
    margin-bottom: 3.5mm;
    text-align: left;
  }

  .target-vocab {
    font-weight: 600;
    color: #173e37;
    border-bottom: 1px dotted #8c7355;
  }

  .target-grammar {
    font-weight: 600;
    color: #765d42;
    background: rgba(118, 93, 66, 0.08);
    padding: 0 1.5px;
    border-radius: 2px;
  }

  /* Dialogue Genre */
  .dialogue-container {
    margin: 3mm 0 4mm;
    padding: 1mm 0;
  }

  .dialogue-turn {
    display: flex;
    margin-bottom: 2.5mm;
    gap: 3mm;
    break-inside: avoid;
    page-break-inside: avoid;
    font-family: "Noto Serif TC", Georgia, serif;
    font-size: 10.5pt;
    line-height: 1.65;
  }

  .dialogue-speaker {
    flex-shrink: 0;
    width: 22mm;
    font-family: "Noto Sans TC", sans-serif;
    font-weight: 700;
    color: #173e37;
    text-align: right;
    font-size: 9.5pt;
    padding-top: 0.2mm;
  }

  .dialogue-text {
    flex-grow: 1;
    border-left: 2px solid #e2d9cd;
    padding-left: 3mm;
    color: #22201d;
  }

  /* Notice / Bulletin Genre */
  .notice-card {
    border: 1.5px solid #765d42;
    background: #fdfbf7;
    padding: 4.5mm 5.5mm;
    margin: 3.5mm 0 4.5mm;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .notice-heading {
    text-align: center;
    font-family: "Noto Sans TC", sans-serif;
    font-size: 11.5pt;
    font-weight: 700;
    color: #765d42;
    letter-spacing: 0.08em;
    border-bottom: 1px solid #d8cdbd;
    padding-bottom: 2mm;
    margin-bottom: 3mm;
  }

  .notice-body {
    font-family: "Noto Sans TC", sans-serif;
    font-size: 10pt;
    line-height: 1.65;
    color: #25231f;
  }

  /* Schedule / Table Genre */
  .schedule-table-wrap {
    margin: 3.5mm 0 4.5mm;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .schedule-table {
    width: 100%;
    border-collapse: collapse;
    font-family: "Noto Sans TC", sans-serif;
    font-size: 9.5pt;
    border: 1px solid #cfc3b1;
  }

  .schedule-table th {
    background: #ece5d9;
    color: #3d3730;
    font-weight: 700;
    text-align: left;
    padding: 2mm 3mm;
    border: 1px solid #cfc3b1;
    font-size: 9pt;
  }

  .schedule-table td {
    padding: 2mm 3mm;
    border: 1px solid #cfc3b1;
    vertical-align: top;
    line-height: 1.5;
  }

  .schedule-table tr:nth-child(even) {
    background: #faf7f2;
  }

  .schedule-time {
    font-weight: 700;
    color: #173e37;
    white-space: nowrap;
    width: 25%;
  }

  .schedule-event {
    font-weight: 600;
    color: #24201c;
  }

  .schedule-detail {
    color: #5c564e;
    font-size: 8.5pt;
    margin-top: 0.5mm;
  }

  /* Vocabulary Reference Panel */
  .vocab-section {
    margin: 5mm 0 6mm;
  }

  .vocab-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 3mm 3.5mm;
    margin-top: 2.5mm;
  }

  .vocab-entry {
    border: 1px solid #dcd3c6;
    background: #fdfbf7;
    padding: 2.5mm 3.5mm;
    break-inside: avoid;
    page-break-inside: avoid;
    border-radius: 2px;
  }

  .vocab-header {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    margin-bottom: 1mm;
  }

  .vocab-word-group {
    display: inline-flex;
    align-items: baseline;
    gap: 2mm;
  }

  .vocab-word {
    font-size: 11.5pt;
    font-weight: 800;
    color: #173e37;
    letter-spacing: 0.01em;
  }

  .vocab-pos {
    font-size: 8.5pt;
    color: #765d42;
    font-style: italic;
  }

  .vocab-ipa {
    font-size: 8pt;
    color: #6b6b6b;
    font-family: "Lucida Sans Unicode", "Arial Unicode MS", sans-serif;
  }

  .vocab-meaning {
    font-size: 9.5pt;
    font-weight: 600;
    color: #282420;
  }

  .vocab-example-en {
    font-size: 9pt;
    color: #3a342e;
    margin-top: 1mm;
    line-height: 1.45;
  }

  .vocab-example-zh {
    font-size: 8.5pt;
    color: #6c645c;
    margin-top: 0.5mm;
  }

  /* Instruction & Concept Architecture */
  .instruction-section {
    border-top: 2.5px solid #173e37;
    padding-top: 3.5mm;
    margin-top: 5mm;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .concept-explanation {
    font-size: 10pt;
    color: #24201c;
    margin-bottom: 3mm;
  }

  .pattern-box {
    background: #edf3ee;
    border: 1px solid #c2d5c7;
    border-left: 4px solid #173e37;
    padding: 2.5mm 3.5mm;
    margin: 2.5mm 0 3.5mm;
    font-family: "Noto Serif TC", Georgia, serif;
    font-size: 10pt;
    color: #13332c;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .pattern-label {
    font-family: "Noto Sans TC", sans-serif;
    font-weight: 700;
    font-size: 8pt;
    color: #173e37;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    margin-bottom: 1mm;
  }

  .pattern-formula {
    font-weight: 700;
    font-size: 10.5pt;
  }

  /* Structured lessons may flow across pages; keep individual rows and examples together. */
  .instruction-structured { break-inside: auto; page-break-inside: auto; }
  .instruction-block { margin: 2.5mm 0 3.5mm; }
  .instruction-block-steps, .instruction-block-bullets { break-inside: avoid; page-break-inside: avoid; }
  .instruction-prose { white-space: pre-line; orphans: 3; widows: 3; }
  .instruction-bullets li, .instruction-steps li { break-inside: avoid; }
  .instruction-steps li { padding-left: 1.5mm; margin-bottom: 2mm; }
  .instruction-comparison { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 9.5pt; }
  .instruction-comparison th, .instruction-comparison td {
    border: 1px solid #8c8275;
    padding: 2.5mm 3mm;
    text-align: left;
    vertical-align: top;
    overflow-wrap: anywhere;
  }
  .instruction-comparison th { background: #f2eee8; }
  .instruction-comparison thead { display: table-header-group; }
  .instruction-comparison tr { break-inside: avoid; }
  .instruction-takeaway { margin-top: 2mm; font-weight: 600; }

  /* Worked Examples */
  .worked-examples-group {
    margin: 3mm 0;
  }

  .worked-card {
    border: 1px solid #d8cdbd;
    background: #fefefe;
    padding: 3mm 4mm;
    margin-bottom: 2.5mm;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .worked-target {
    font-family: "Noto Serif TC", Georgia, serif;
    font-weight: 700;
    font-size: 10.5pt;
    color: #173e37;
    margin-bottom: 1.5mm;
  }

  .worked-walkthrough {
    font-size: 9.5pt;
    color: #4a433c;
    border-top: 1px dashed #e2d9cd;
    padding-top: 1.5mm;
    margin-top: 1.5mm;
  }

  /* Common Mistakes / Traps (Grayscale-Safe) */
  .mistakes-group {
    margin: 3mm 0;
  }

  .mistake-card {
    border: 1px solid #d8cdbd;
    background: #faf8f5;
    padding: 3mm 4mm;
    margin-bottom: 2.5mm;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .mistake-comparison {
    display: flex;
    flex-direction: column;
    gap: 1.5mm;
    margin-bottom: 2mm;
  }

  .mistake-wrong-row {
    display: flex;
    align-items: baseline;
    gap: 2mm;
    color: #8b342a;
    font-size: 9.5pt;
  }

  .mistake-tag-wrong {
    display: inline-block;
    border: 1px solid #8b342a;
    background: #fdf2f0;
    color: #8b342a;
    font-size: 7.5pt;
    font-weight: 700;
    padding: 0.2mm 1.5mm;
    border-radius: 2px;
    flex-shrink: 0;
  }

  .mistake-wrong-text {
    text-decoration: line-through;
    font-family: "Noto Serif TC", Georgia, serif;
  }

  .mistake-correct-row {
    display: flex;
    align-items: baseline;
    gap: 2mm;
    color: #174d41;
    font-size: 9.5pt;
    font-weight: 600;
  }

  .mistake-tag-correct {
    display: inline-block;
    border: 1px solid #174d41;
    background: #eaf3ed;
    color: #174d41;
    font-size: 7.5pt;
    font-weight: 700;
    padding: 0.2mm 1.5mm;
    border-radius: 2px;
    flex-shrink: 0;
  }

  .mistake-correct-text {
    font-family: "Noto Serif TC", Georgia, serif;
  }

  .mistake-why {
    font-size: 9pt;
    color: #4a433c;
    border-top: 1px dashed #e2d9cd;
    padding-top: 1.5mm;
    margin-top: 1.5mm;
  }

  /* Practice Progression & Stages */
  .stage-container {
    margin-top: 6mm;
  }

  .stage-header {
    display: flex;
    align-items: baseline;
    gap: 2.5mm;
    margin-bottom: 2mm;
    break-after: avoid;
    page-break-after: avoid;
  }

  .stage-badge {
    display: inline-block;
    padding: 0.8mm 2.5mm;
    font-size: 8pt;
    font-weight: 700;
    letter-spacing: 0.06em;
    border-radius: 2px;
    text-transform: uppercase;
  }

  .stage-badge.guided { background: #eaf1ec; color: #173e37; border: 1px solid #c2d5c7; }
  .stage-badge.independent { background: #eef1f6; color: #233b5c; border: 1px solid #ccd6e6; }
  .stage-badge.cap-transfer { background: #fdf2e9; color: #8b4f26; border: 1px solid #e9d0bd; }
  .stage-badge.production { background: #f3eff9; color: #522d7a; border: 1px solid #d7c9eb; }
  .stage-badge.retrieval { background: #f9f3ea; color: #765d42; border: 1px solid #dcd0bf; }

  .stage-title {
    font-size: 12pt;
    font-weight: 700;
    color: #173e37;
    margin: 0;
  }

  .reading-container:has(.illustrated) ~ .stage-container .stage-instructions,
  .reading-container:has(.illustrated) ~ .stage-container .stage-hint-box {
    break-after: avoid;
  }

  .stage-instructions {
    font-size: 9.5pt;
    color: #5c564e;
    margin-bottom: 2.5mm;
  }

  .stage-hint-box {
    border-left: 3.5px solid #765d42;
    background: #faf7f2;
    padding: 2.5mm 3.5mm;
    margin: 2mm 0 3.5mm;
    font-size: 9pt;
    color: #4a433c;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  /* Question Component */
  .question-card {
    border: 1px solid #dcd3c6;
    background: #ffffff;
    padding: 3mm 4mm;
    margin: 2.5mm 0 3.5mm;
    break-inside: avoid;
    page-break-inside: avoid;
    border-radius: 2px;
  }

  .question-header {
    display: flex;
    align-items: baseline;
    gap: 2.5mm;
    margin-bottom: 1.5mm;
  }

  .question-qid {
    font-family: "Noto Sans TC", sans-serif;
    font-weight: 800;
    font-size: 9pt;
    color: #765d42;
    letter-spacing: 0.05em;
  }

  .question-prompt {
    font-size: 10pt;
    color: #1f2421;
    line-height: 1.55;
    margin: 0 0 2mm;
  }

  /* Options Layout */
  .options-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1.5mm 4mm;
    margin: 2mm 0 1mm 2mm;
    font-size: 9.5pt;
  }

  .options-stack {
    display: flex;
    flex-direction: column;
    gap: 1.5mm;
    margin: 2mm 0 1mm 2mm;
    font-size: 9.5pt;
  }

  .option-item {
    display: flex;
    align-items: baseline;
    gap: 1.5mm;
    color: #2d2926;
  }

  .option-marker {
    font-weight: 700;
    color: #173e37;
    flex-shrink: 0;
  }

  /* Writing Lines */
  .writing-lines-container {
    margin-top: 2.5mm;
  }

  .writing-line {
    border-bottom: 1px solid #b8aea1;
    height: 8.5mm;
  }

  /* Response Organizer Table */
  .response-organizer-container {
    margin-top: 3mm;
    margin-bottom: 2mm;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .response-organizer-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 9pt;
    background: #ffffff;
    border: 1.5px solid #8c8275;
  }

  .response-organizer-table th {
    background: #f2eee8;
    color: #173e37;
    font-weight: 700;
    text-align: center;
    padding: 2mm 2.5mm;
    border: 1px solid #b8aea1;
  }

  .response-organizer-table td {
    border: 1px solid #b8aea1;
    padding: 2mm 2.5mm;
    min-height: 9mm;
    height: 9mm;
    vertical-align: middle;
  }

  .response-organizer-table td.organizer-row-label {
    background: #faf8f5;
    font-weight: 600;
    color: #282420;
    width: 25%;
    text-align: left;
  }

  .response-organizer-table td.organizer-cell {
    background: #ffffff;
    min-height: 10mm;
    height: 10mm;
  }

  .response-organizer-table td.organizer-response-slot {
    background: #fdfdfd;
    min-height: 12mm;
    height: 12mm;
    position: relative;
    vertical-align: top;
    padding: 2mm;
  }

  .unit-badge {
    font-family: "Noto Sans TC", sans-serif;
    font-weight: 700;
    font-size: 7.5pt;
    color: #765d42;
    background: #f4eee6;
    padding: 0.2mm 1.5mm;
    border-radius: 2px;
    margin-right: 1.5mm;
    display: inline-block;
  }

  .unit-placeholder {
    font-size: 8pt;
    font-style: italic;
    color: #9c9489;
  }

  /* Sequence Layout */
  .response-sequence-container {
    margin-top: 3mm;
    margin-bottom: 2mm;
    display: flex;
    gap: 2mm;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .sequence-horizontal {
    flex-direction: row;
    align-items: stretch;
    flex-wrap: wrap;
  }

  .sequence-vertical {
    flex-direction: column;
  }

  .sequence-node-wrapper {
    display: flex;
    align-items: center;
    gap: 2mm;
    flex: 1;
    min-width: 0;
  }

  .sequence-vertical .sequence-node-wrapper {
    flex-direction: column;
    align-items: stretch;
  }

  .sequence-node {
    flex: 1;
    border: 1px solid #b8aea1;
    background: #ffffff;
    padding: 2.5mm 3mm;
    border-radius: 3px;
    min-width: 0;
  }

  .sequence-node-header {
    display: flex;
    align-items: center;
    gap: 2mm;
    margin-bottom: 1.5mm;
  }

  .sequence-step-num {
    background: #765d42;
    color: #ffffff;
    font-weight: 700;
    font-size: 7.5pt;
    width: 4.5mm;
    height: 4.5mm;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .sequence-label {
    font-weight: 600;
    font-size: 8.5pt;
    color: #282420;
  }

  .sequence-content {
    font-size: 9pt;
    color: #3d3730;
    line-height: 1.4;
  }

  .sequence-response-slot {
    border: 1px dashed #b8aea1;
    background: #fdfdfd;
    min-height: 10mm;
    padding: 2mm;
    border-radius: 2px;
    display: flex;
    align-items: flex-start;
  }

  .sequence-relation {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .relation-badge {
    font-size: 7.5pt;
    font-weight: 600;
    color: #5c564e;
    background: #eee8de;
    padding: 0.5mm 2mm;
    border-radius: 3px;
  }

  .relation-arrow {
    font-size: 11pt;
    color: #765d42;
    font-weight: 700;
  }

  /* Unit Answers & Structured Layout in Parent Answer Key */
  .parent-structured-answer-wrapper {
    margin: 2.5mm 0;
  }

  .parent-structured-title {
    font-size: 8.5pt;
    color: #4a433c;
    margin-bottom: 1.5mm;
  }

  .response-organizer-table td.organizer-filled-slot {
    background: #fdfcf9;
    min-height: 10mm;
    vertical-align: top;
    padding: 2mm;
    border-left: 2px solid #765d42;
  }

  .unit-filled-answer {
    font-size: 9.5pt;
    color: #173e37;
    font-weight: 700;
  }

  .unit-accepted-variants {
    font-size: 8pt;
    color: #6b6256;
    margin-top: 0.8mm;
  }

  .unit-explanation {
    font-size: 8pt;
    color: #555047;
    margin-top: 0.8mm;
    font-style: italic;
  }

  .sequence-filled-slot {
    border: 1px solid #765d42;
    background: #fdfcf9;
    min-height: 9mm;
    padding: 2mm;
    border-radius: 2px;
  }

  .sequence-filled-answer {
    font-size: 9.5pt;
    color: #173e37;
    font-weight: 700;
  }

  .sequence-accepted-variants {
    font-size: 8pt;
    color: #6b6256;
    margin-top: 0.8mm;
  }

  .sequence-explanation {
    font-size: 8pt;
    color: #555047;
    margin-top: 0.8mm;
    font-style: italic;
  }

  .unit-answers-card {
    margin-top: 2mm;
    margin-bottom: 2mm;
    padding: 2mm 3mm;
    background: #f9f7f4;
    border: 1px solid #e0d8cc;
    border-radius: 2px;
  }

  .unit-answers-title {
    font-size: 8.5pt;
    color: #173e37;
    margin-bottom: 1mm;
  }

  .unit-answers-list {
    margin: 0;
    padding-left: 4mm;
    font-size: 9pt;
    line-height: 1.5;
  }

  .unit-answers-list li {
    margin-bottom: 0.5mm;
  }

  /* Self-Check Checklist */
  .selfcheck-section {
    margin: 6mm 0 5mm;
    border: 1px solid #dcd3c6;
    background: #fdfbf7;
    padding: 3.5mm 4.5mm;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .selfcheck-list {
    list-style: none;
    padding: 0;
    margin: 2mm 0 3mm;
  }

  .selfcheck-item {
    display: flex;
    align-items: baseline;
    gap: 2.5mm;
    margin-bottom: 1.5mm;
    font-size: 9.5pt;
    color: #24201c;
  }

  .selfcheck-box {
    display: inline-block;
    width: 3.8mm;
    height: 3.8mm;
    border: 1.5px solid #765d42;
    border-radius: 1px;
    flex-shrink: 0;
    margin-top: 0.5mm;
  }

  /* Homework Section */
  .homework-section {
    margin-top: 6mm;
  }

  .homework-banner {
    background: #f6f1e8;
    border-left: 4px solid #765d42;
    padding: 2.5mm 3.5mm;
    margin-bottom: 3.5mm;
    font-size: 9pt;
    color: #4a4239;
  }

  /* Parent Answer Projection */
  .parent-guidance-card {
    border: 1px solid #e7ceb7;
    background: #fdfaf6;
    border-left: 4.5px solid #8b4f26;
    padding: 3.5mm 4.5mm;
    margin: 3.5mm 0 5mm;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .parent-guidance-title {
    color: #8b4f26;
    font-weight: 700;
    font-size: 9pt;
    letter-spacing: 0.08em;
    margin-bottom: 1.5mm;
  }

  .answer-card {
    border: 1px solid #d8cdbd;
    border-left: 4px solid #173e37;
    background: #ffffff;
    padding: 2.5mm 3.5mm;
    margin: 2.5mm 0 3mm;
    break-inside: avoid;
    page-break-inside: avoid;
    border-radius: 2px;
  }

  .answer-header {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    margin-bottom: 1.5mm;
    gap: 2mm;
  }

  .answer-qid-row {
    display: flex;
    align-items: baseline;
    gap: 2mm;
    flex-wrap: wrap;
  }

  .answer-qid {
    font-weight: 800;
    color: #765d42;
    font-size: 9.5pt;
    flex-shrink: 0;
  }

  .answer-question-context {
    font-size: 8.5pt;
    color: #5c564e;
    font-weight: 500;
    line-height: 1.35;
  }

  .answer-key {
    font-size: 10.5pt;
    font-weight: 700;
    color: #173e37;
    margin-bottom: 1mm;
  }

  .answer-alternatives {
    font-size: 8.5pt;
    color: #5c564e;
    margin-bottom: 1mm;
  }

  .answer-reason {
    font-size: 9pt;
    color: #2d2926;
    line-height: 1.45;
    margin-top: 1mm;
  }

  .answer-misconception {
    font-size: 8.5pt;
    color: #8b342a;
    background: #fdf5f4;
    border-left: 2px solid #8b342a;
    padding: 1mm 2mm;
    margin-top: 1.5mm;
    line-height: 1.4;
  }

  /* Adaptive Extension Card */
  .adaptive-extension-card {
    border: 1.5px dashed #173e37;
    background: #fbfdfc;
    border-radius: 4px;
    padding: 3.5mm 4.5mm;
    margin: 4.5mm 0 5.5mm;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .adaptive-extension-header {
    display: flex;
    align-items: center;
    gap: 2mm;
    margin-bottom: 2mm;
  }

  .adaptive-extension-badge {
    display: inline-block;
    font-size: 8.5pt;
    font-weight: 700;
    color: #173e37;
    background: #e8f2ef;
    border: 1px solid #c2ded7;
    border-radius: 3px;
    padding: 0.5mm 2mm;
    letter-spacing: 0.04em;
  }

  .adaptive-extension-title {
    font-size: 11pt;
    font-weight: 700;
    color: #173e37;
    margin: 0;
  }

  .adaptive-extension-content {
    font-size: 9.5pt;
    line-height: 1.6;
    color: #242b28;
    margin-bottom: 2.5mm;
  }

  .adaptive-extension-task {
    border-top: 1px solid #d8e8e3;
    padding-top: 2.5mm;
    margin-top: 2.5mm;
  }

  .adaptive-task-kicker {
    font-size: 8.5pt;
    font-weight: 700;
    color: #765d42;
    margin-bottom: 1mm;
  }

  .adaptive-task-prompt {
    font-size: 9pt;
    color: #282420;
    line-height: 1.5;
  }

  /* Phase 2 Magazine Reading Blocks & Parent 30s Overview */
  .reading-subheading {
    font-size: 11pt;
    font-weight: 700;
    color: #173e37;
    margin: 4mm 0 1.5mm;
    padding-left: 2.5mm;
    border-left: 3px solid #173e37;
  }

  .reading-fact-box {
    border: 1px solid #9aa8a0;
    background: #f5f7f5;
    border-radius: 3px;
    padding: 2.5mm 3.5mm;
    margin: 3mm 0;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .reading-fact-box-title {
    font-size: 9pt;
    font-weight: 700;
    color: #173e37;
    margin-bottom: 1mm;
  }

  .reading-fact-box ul {
    margin: 0;
    padding-left: 4.5mm;
    font-size: 9.2pt;
  }

  .reading-quote {
    margin: 3mm 0;
    padding: 2mm 3.5mm;
    border-left: 3px solid #765d42;
    background: #faf8f3;
    font-style: italic;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .reading-quote p {
    margin: 0 0 1mm;
  }

  .reading-quote cite {
    font-size: 8.5pt;
    font-style: normal;
    color: #5b554e;
  }

  .reading-diagram {
    margin: 3.5mm 0;
    text-align: center;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .reading-diagram img {
    max-width: 100%;
    height: auto;
    display: block;
    margin: 0 auto;
  }

  .reading-egg-box {
    margin: 3mm 0 2mm;
    padding: 2.5mm 3.5mm;
    border: 1px dashed #765d42;
    background: #faf8f3;
    border-radius: 3px;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .reading-egg-title {
    font-size: 8.5pt;
    font-weight: 700;
    color: #765d42;
    margin-bottom: 0.8mm;
  }

  .reading-egg-box p {
    margin: 0;
    font-size: 9.2pt;
  }

  .reading-source-card {
    margin-top: 2.5mm;
    padding-top: 1.5mm;
    border-top: 1px dotted #b7aa98;
  }

  .parent-overview-grid {
    display: flex;
    flex-direction: column;
    gap: 1mm;
  }

  .parent-overview-item {
    font-size: 9.2pt;
  }

  /* Utility Break Classes */
  .page-break {
    break-before: page;
    page-break-before: always;
  }

  .avoid-break {
    break-inside: avoid;
    page-break-inside: avoid;
  }
`
