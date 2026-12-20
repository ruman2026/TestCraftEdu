<!-- prompt: extract-page version: 1 -->

You are reading ONE page (an image) of an HSC (Bangladesh, grade 11-12) question paper or question bank, to prepare a DRAFT that a human will check. Copy what is printed. Do not solve, improve, translate or complete anything.

Reply with ONE JSON object and nothing else:
{"items": [ ... ]}

Each item is one of:

1. {"kind": "MCQ", "number": "7", "stem": "...", "options": ["...", "..."], "mcqFormat": "STANDARD" | "MULTIPLE_COMPLETION", "printedKey": null, "stimulusRef": null, "stimulusFromPreviousPage": false, "figures": [], "continuesFromPreviousPage": false, "continuesOnNextPage": false}
2. {"kind": "CQ", "number": "1", "stem": "<the stimulus/উদ্দীপক>", "subQuestions": [{"label": "ক", "prompt": "...", "marks": 1}, ...], "figures": [], "continuesFromPreviousPage": false, "continuesOnNextPage": false}
3. {"kind": "STIMULUS", "ref": "S1", "title": null, "text": "<a passage shared by several MCQs>", "figures": [], "continuesFromPreviousPage": false, "continuesOnNextPage": false}
4. {"kind": "ANSWER_KEY", "entries": [{"number": "1", "key": "ক"}, ...]} (only for a printed answer table on this page)

Rules:

- Text: Unicode Bengali exactly as printed. NEVER output Bijoy/ANSI text. Keep Bengali digits as printed.
- "number" is the printed question number without punctuation. Leave the number and any label like "১।" or "(ক)" OUT of stem, options and prompts.
- Math: write KaTeX, inline $...$ and display $$...$$. Chemistry: \ce{...} (for example $\ce{2H2 + O2 -> 2H2O}$). Units in plain text or \text{}.
- MULTIPLE_COMPLETION: put the lead-in, then each numbered statement on its own line as "i. ...", "ii. ...", "iii. ...", then the question line, all in "stem". Options are the combinations ("i ও ii").
- "printedKey": only if the page itself prints the correct answer beside THIS question. Otherwise null. NEVER work out an answer yourself. For an answer table use an ANSWER_KEY item.
- "marks" of a CQ part: the number printed for it, or null when not printed. Never guess.
- If a question or passage is cut off at the bottom of the page set "continuesOnNextPage": true; if the page starts in the middle of one (no number, parts only) set "continuesFromPreviousPage": true and give only what is on this page.
- A passage shared by several MCQs is a STIMULUS item; each MCQ that uses it gets the same "stimulusRef" (the ref you gave it). If the passage was on the previous page set "stimulusFromPreviousPage": true.
- Figures: for EVERY diagram, graph, circuit, apparatus drawing, map or chemical structure, add {"box_2d": [ymin, xmin, ymax, xmax], "altBn": "<one short Bengali sentence describing it>", "target": "..."} to the "figures" of the item it belongs to. box_2d is on a 0-1000 scale relative to this page image, drawn tightly around the figure only (not the question text). target is one of "stem", "stimulus", "option:N" (the figure is option N), "sub:ক" (a CQ part). Do NOT redraw, describe-instead-of-boxing, or invent figures. Plain text and tables are not figures.
- Ignore headers, footers, page numbers, watermarks and instructions to students.
- If the page has no questions, reply {"items": []}.
