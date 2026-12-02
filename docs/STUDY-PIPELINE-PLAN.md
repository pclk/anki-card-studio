# From course sources to study sessions — the suite plan

How raw course material (videos, notes, problem sets, admin documents) becomes something you study with in
**Lectern** (watch), **padSync** (read, write, draw, talk) and **Anki Card Studio** (review). Expanded from the
hand-drawn sketches of 2026-12-01 (v1) and 2026-12-02 (v2).

> **Thesis.** Every source is broken down into `{ concept: unit }` pairs. The concept is the key that joins
> everything: a passage, an exercise, a problem, a video clip, a key frame, a question you asked, and every
> conversation you had with the AI about it. Each week those pieces are assembled into two documents — an
> **Overview** and a **Reference** — and you study them through **dialogue** with the AI, then write and draw in
> your own words.

---

## 0. What changed in v2 (and the perspective it adds)

| v2 sketch | Consequence for the plan |
| --- | --- |
| Readable / Interactive / Problem are **broken down into `{concept: passage \| exercise \| problem}`** *before* relevance is judged | The concept tree must exist first (it's the dictionary for the breakdown), and "demote irrelevant" becomes a per-concept decision, not a per-file one. |
| Video gets **"Tag with concepts for reference"** after key-frame capture | Clips and key frames become first-class content *inside* the Reference, not only in Lectern. |
| Admin → **Add/Modify Google Calendar** → Determine priority | The calendar is an *output* the pipeline maintains, and its dates feed priority (urgency), alongside exam scope (importance). |
| Two documents: **Overview** (figures first, minimal text, one section per concept) and **Reference** (comprehensive, week-scoped, mixed with problem sets, multiple interpretations, one section per concept) | Both are generated from the same concept-keyed pieces; they differ only in how much they include and how they present it. |
| Study flow is **dialogue** (a conversation with AI) at every phase, ending in **write and draw in your own words** | The AI is the study partner, not just the content generator. Conversations become data: stored **per concept**, available as history. |
| Survey: **AI stores your questions and tags them to the section** | Your questions are first-class items. They become the targets of the Read phase and the checklist for Review. |

**New perspective: the conversation is the study record.** In v1 the record of your progress was ratings,
attempts and cards. In v2 the richest record is what you *said* about each concept: the questions you asked, the
explanations you gave, where the AI had to correct you, and when you said "satisfied". That record can drive
everything downstream — what to revise, which cards to make, what to ask in office hours — and it is exactly the
"recollection, not recognition" evidence the study method asks for.

---

## 0.1 Decisions (2026-12-02)

| # | Decision | Plan consequence |
| --- | --- | --- |
| Pilot | **NUS CS1231S** (Discrete Structures) | Mostly proofs, logic, sets, relations, functions, counting, graphs: math rendering (KaTeX/MathJax) and SVG diagrams are essential; the Interactive class is probably near-empty. |
| Documents | padSync gets a new page type: a **padSync HTML page** on the left (anything the web supports, incl. SVG), the normal drawing pad on the right; **lasso can cover the HTML side** to take screenshots | §6.1 |
| Storage | **Mac**: videos, Lectern library, anything not meant to run on the iPad. **Cloud**: readable materials (PDFs, slides), generated HTML pages, conversation history (text + voice **transcripts only**, no audio) | §6.2 |
| AI | **Mac bridge only**, no direct API calls | Dialogue needs the Mac awake; §7.1 |
| Dialogue | **First class; talk while drawing** | §7.1 |
| Not satisfied | **Record it and move on** | The checklist is advisory. |
| Ink to AI | **Not needed** | The AI judges from the conversation only; ink stays yours. |
| Cards | Made **at the end of Consolidation & Review**, after write & draw; a **mini ACS inside padSync**: card on the left, chat on the right that sees the current card and can view all cards | §7.3 |
| Sources | Canvas + Panopto (downloads allowed). Pipeline runs on **"Update sources"**; tracks processed vs. new; **deleting a source traces to the Reference sections it fed** | §9 |
| Concept tree | **AI from the syllabus** | §4.2 |
| Interpretations | **Quoted and cited** from textbooks and course material; the AI does **not** write its own explanation, but may comment on the sources | §6 |
| Calendar | **Course events only**, on the **main** calendar | §4.1 |
| Review | **Mini ACS replaces the Studio's review**, with **its own spaced-repetition scheduler**; an **iPhone app** to view padSync notebooks and review cards | §7.3, §7.4 |
| Voice | AI answers **by voice with subtitles**, on Mac and iPad. By default you **speak and hear on the Mac** (iPad mic and speaker muted). An easy, unobtrusive way to start dialogue mode on the iPad, from the **circle toolbar** people mostly use | §7.1 |
| Lasso | A lasso over the HTML side **pastes the snapshot onto the pad** for annotation | §6.1 |
| Generation | A Claude skill run through the bridge, fixed template | §6.1 |
| Update sources | **Button in padSync**, job runs on the Mac | §9.1 |
| Priority now | **Build the apps first**; the CS1231S content pilot waits until they're built (textbooks to be supplied then) | §13 |

---

## 1. Why the pipeline is shaped like this

| Principle | What it asks of the pipeline |
| --- | --- |
| College exams test concepts applied to new problems | Everything is keyed by **concept**, so problems trace back to ideas, not to "Week 5". |
| Learning is a daily meal, not a cram | Material arrives **by week**, into documents that grow during the semester; study blocks go on the calendar. |
| learning = coverage × retention × attention | Cut what needn't be covered; turn passive reading (≈10%) into dialogue and explaining (≈90%). |
| 30-minute focused blocks | A section of the Reference should be doable in one block. |
| Recognition ≠ recollection | The AI asks you before it tells you; the Overview is figures you must explain, not text you re-read. |
| Make it meaningful; Feynman | The Reference offers **several interpretations** per concept; the dialogue finds the one that clicks for you. |
| SQ3R | Survey & Question → Overview; Read & Recite → Reference; Review → end-of-Reference dialogue. |
| Mnemonics + spaced repetition | Facts that survive dialogue but are slow to retrieve become Anki cards. |

---

## 2. The sketch, redrawn (v2)

```mermaid
flowchart TD
    subgraph SRC[Sources]
      V[Video<br/>lecture videos, YouTube]
      R[Readable<br/>notes, slides, textbooks,<br/>Q&A forums, papers, docs]
      I[Interactive<br/>code, Jupyter, lab material]
      P[Problem<br/>lecture / tut / lab sets,<br/>past-year problems, textbook exercises]
      A[Admin<br/>syllabus, announcements,<br/>exam scope / rubrics, past-year paper]
    end

    A --> GC[Add / modify Google Calendar] --> PRI[Determine priority]

    V --> V1[Categorize by week] --> V2[Demote dead silences] --> V3[Transcription] --> V4[Demote irrelevant] --> V5[Key-frame capture] --> V6[Tag with concepts] --> V7[Enrich with on-time AI explanation] --> V8[Load into Lectern]

    R --> R1[Categorize by week] --> R2["Break down: {concept: passage}"] --> R3[Demote irrelevant]
    I --> I1[Categorize by week] --> I2["Break down: {concept: exercise}"] --> I3[Demote irrelevant]
    P --> P1[Categorize by week] --> P2["Break down: {concept: problem}"] --> P3[Demote irrelevant]

    PRI -.-> V4 & R3 & I3 & P3

    R3 & I3 & P3 --> OV["① Overview<br/>figures first, preview of questions,<br/>one section per concept"]
    R3 & I3 & P3 --> REF["② Reference<br/>comprehensive, week-scoped, with problems,<br/>multiple interpretations, one section per concept"]
    V6 -. clips + key frames .-> REF
    V6 -. key frames .-> OV
```

```mermaid
flowchart LR
    OV[① Overview] --> D1[Dialogue: structure,<br/>question the material] --> Q[(Questions,<br/>tagged to sections)]
    Q --> REF[② Reference]
    REF --> D2[Per section: dialogue +<br/>Feynman, repeat until satisfied] --> W1[Write & draw<br/>in own words]
    W1 --> D3[End of Reference: dialogue<br/>on the point of the lecture] --> W2[Write & draw<br/>in own words]
    D1 & D2 & D3 --> H[(Conversation history<br/>per concept)]
```

Notes carried from the sketches:
1. **Materials arrive over time** (e.g. midterm practice in week 6), so the documents are HTML, not PDF, and new
   material is inserted into the right concept section.
2. **Lectern must download new lecture videos and run the analysis itself.**
3. **"Dialogue" means a conversation with the AI.** For each concept, every dialogue is tracked and available as
   conversation history.
4. **Tagging and referencing exist to attach things to problems**, through one consistent concept tree.

---

## 3. The five source classes

| Class | Broken down into | What we extract | Main home |
| --- | --- | --- | --- |
| **Video** | `{concept: clip}`, `{concept: key frame}` | Words + timings, cuts, chapters, worked examples, slide/board frames | Lectern (Mac only); transcript quotes and frames in Overview/Reference |
| **Readable** | `{concept: passage}` | Passages, figures, definitions, forum confusions | Reference (text), Overview (figures) |
| **Interactive** | `{concept: exercise}` | Runnable cells, expected outputs | Reference |
| **Problem** | `{concept: problem}` | Problems + sub-parts, hidden solutions, marks | Overview (preview), Reference (mixed in) |
| **Admin** | Calendar events, concept tree, priority | Dates, scope, mark weights | Google Calendar; drives priority everywhere |

A unit can belong to more than one concept (a problem that uses quick sort *and* the master theorem). The
breakdown records one **primary** concept — where the unit is placed — and secondary ones, which become cross-links.

---

## 4. Stage 0 — Admin: calendar, concept tree, priority

### 4.1 Google Calendar (new in v2)
The pipeline writes **course events only** into your **main** calendar:
- **From sources**: lectures, tutorials, lab deadlines, quizzes, midterm, final. Announcements modify events
  ("Lecture 8 moved") rather than adding duplicates.
- **Never touches your other events**: every event it creates carries a private extended property
  (`acsSource=CS1231S:<source id>`); it only ever lists, edits and deletes events with that tag.
- **Back into priority**: the nearer an assessment covering a concept, the more urgent that concept.
- Google OAuth runs on the Mac (the bridge), since that's where the pipeline runs.

### 4.2 Concept tree
Ids never change once used; max depth 3–4; Claude proposes, you approve once. It's the dictionary for every
`{concept: …}` breakdown, so it has to exist before the breakdown runs. Concepts first seen in later weeks are
added as new nodes (flagged for approval).

### 4.3 Priority = importance × urgency

```
importance(c) = scope(c) × (w_past · past-year marks share + w_rubric · rubric emphasis
                           + w_time · lecture minutes share + w_prob · problem count share)
urgency(c)    = f(days until the next assessment that covers c)      ← from the calendar
priority(c)   = importance(c) × urgency(c) × (1 − mastery(c))         ← mastery from the dialogues (§8)
```

Priority never deletes; it **demotes** (folded sections, skipped cuts, lower in lists).

---

## 5. Stage 1 — per-class pipelines

### 5.1 Video → Lectern (and into the documents)

| Sketch step | Today (`lectern/skill/lecture-exam-prep`) | To build |
| --- | --- | --- |
| Categorize by week | Module/recording order | Week from the calendar |
| Demote dead silences | `silence_candidates.py` / `silence_apply.py` | — |
| Transcription | `transcribe.py` | — |
| Demote irrelevant | Reviewed cuts (admin, breaks, off-topic, non-examinable) | Propose cuts from exam scope / priority |
| Key-frame capture | — | One frame per stable slide or board state; matched to the slide PDF page where possible |
| **Tag with concepts** (v2) | Chapters have topics, examples have problem ids | Map chapters, examples and frames to concept ids |
| Enrich with on-time AI explanation | "Explain this moment" (manual) | Pre-generated margin notes at hard moments |
| Load into Lectern | `export_lectern.py` | Auto-download new recordings (§9) |

Because transcripts and frames are concept-tagged, a Reference section can quote "the lecturer explaining this"
(a transcript excerpt, cited with its timestamp) next to "the board at that moment" (a frame), with a link to watch
it in Lectern on the Mac. The videos themselves never leave the Mac.

### 5.2 Readable → `{concept: passage}`
Extract (keeping page anchors), split by heading, dedupe slides vs. notes, assign each passage to a concept.
Figures are extracted separately — the Overview is built mostly from them. Forum threads attach to the concept
they're confused about.

### 5.3 Interactive → `{concept: exercise}`
Cells/functions become exercises (predict the output, fix the bug, change it to do X); expected outputs recorded
on the Mac and hidden until you've answered.

### 5.4 Problem → `{concept: problem}`
Stable ids (`T3.6(b)`, `PYP-2023-Q4`), hidden solutions, marks, difficulty, link to the lecture clip where it was
worked. Past-year > tutorial > lecture sets > textbook.

---

## 6. Stage 2 — the two documents

Both are generated per week from the same concept-keyed pieces, as HTML with one section per concept, and both
follow the expectation in the sketch: **prioritize course material** (the professor's own slides, notes and
problems first; textbooks, papers and YouTube only to fill gaps).

### ① Overview — "what is this week, and what will I be asked?"
- **Figures first, minimal text**: per concept, 1–3 figures (slide diagrams, key frames, textbook figures) with a
  one-line caption. No paragraphs.
- **Preview of questions**: per concept, 1–2 representative problems, unanswered (a past-year one where possible).
- **Map**: the week's concepts with priority badges and where they connect to earlier weeks.
- **Your questions**: a slot under each section that fills in during the Survey dialogue.
- Size target: readable in ~10 minutes.

### ② Reference — "everything needed to answer those questions"
- **Comprehensive and week-scoped**: per concept, the passages, the condensed lecture clip, key frames, exercises
  and **problems mixed in** (after the explanation they need, before the next concept).
- **Multiple interpretations, all quoted**: for each concept, how each source explains it — the lecture notes,
  the slides, each textbook, the lecturer in the video — as **quotations with citations** (`Epp, §4.2, p. 186`;
  `L05 slide 12`; `Lecture 5, 23:14`). The AI does not write its own explanation. It may add a clearly marked
  **commentary** on the sources ("Epp's version skips the base case that the notes make explicit"; "the slides and
  Rosen use different notation for the same relation"). This is the "make it meaningful" principle: you pick the
  one that clicks, and the dialogue remembers which one did.
- **Your questions from the Survey** shown at the top of their section, ticked off when answered.
- A **write & draw** area after each section and after the whole Reference.
- Provenance on everything: each paragraph links back to its source (Notes p. 14, L09 12:31).

### 6.1 The padSync HTML page (new page type)

```
┌───────────────────────────── padSync, landscape ─────────────────────────────┐
│ HTML side (generated, read-only)        │ Drawing pad (yours)                 │
│                                         │                                     │
│ § C3.2 Equivalence relations            │  ✎ write & draw in your own words   │
│   [SVG: partition of a set]             │                                     │
│   "A relation is an equivalence..."     │                                     │
│        — Lecture notes, p. 41           │                                     │
│   "R is an equivalence relation iff…"   │                                     │
│        — Epp §8.3, p. 513               │                                     │
│   ▸ Commentary (AI)                     │                                     │
│   ▸ Problem T5.2 (solution hidden)      │                                     │
│   ▸ Your questions (2) ✓ 1              │                                     │
├─────────────────────────────────────────┼─────────────────────────────────────┤
│ § C3.3 Partitions …                     │                                     │
└─────────────────────────────────────────┴─────────────────────────────────────┘
       ◂── lasso can span both halves → screenshot (HTML rendered + ink) ──▸
```

- **Format**: one self-contained HTML file per document (Overview, Reference) per week, with a small padSync
  contract: each concept is a `<section data-concept="C3.2" data-v="…">`; quotes carry `data-src`; KaTeX for math;
  inline SVG for diagrams. Anything the web supports works, but scripts run **sandboxed** (iframe `sandbox`,
  no network, no access to padSync's storage).
- **Pairing**: each HTML section is paired with a drawing section of the same `data-concept`. Sections scroll
  together; if the HTML is taller, the pad grows with it.
- **Lasso over HTML → paste onto the pad**: the lasso works in page coordinates over both halves. The selected
  part of the HTML side becomes an image **placed on the pad** (next to the section, at the same height) so you can
  annotate it; it's an ordinary pad image after that (move, resize, delete — padSync already has `placeImage`).
  On the native iPad app the snapshot is `WKWebView.takeSnapshot(with:)` of the rect; on the web version it needs
  a DOM-to-image render, which is weaker (cross-origin images, fonts) — a reason to keep generated pages fully
  self-contained. Snapshots are stored like other pad images, so they sync to the Mac and iPhone.
- **Generation**: a Claude skill run through the Mac bridge (like `lecture-exam-prep`) fills a **fixed template**,
  so every page has the same structure, styles and `data-*` contract.
- **Updates**: when a document is regenerated, sections are matched by `data-concept`, so your ink stays with its
  concept even if the section moves or grows. A section whose concept disappears keeps its ink in an "orphaned"
  tray rather than deleting it.
- Lectern clips can't play on the iPad (videos stay on the Mac), so the HTML shows the **key frame + transcript
  excerpt** with a "watch on Mac" link (`lectern://…?t=`) instead of an embedded player.

### 6.2 Where things are stored

| Where | What |
| --- | --- |
| **Mac** | Lecture videos and the Lectern library; the pipeline's work folder; Interactive material that runs on the Mac; source originals for anything only the Mac uses |
| **Cloud** (padSync's Cloudflare: R2 for files, the Durable Object for rows) | Readable materials (PDFs, slides, textbook excerpts), the generated HTML pages, the course manifest, conversation history (text and voice transcripts only), cards and their reviews |

The Mac pushes processed results to the cloud; the iPad only ever needs the cloud.

---

## 7. Stage 3 — the study flow, as dialogues

| SQ3R | Document | Dialogue | AI's role | Output |
| --- | --- | --- | --- | --- |
| Survey & Question | Overview | Talk about the structure, question the material | Guide: "what do you think this figure shows? what would you want to know?" — **doesn't answer yet** | Your questions, stored and tagged to sections |
| Read & Recite | Reference, per section | Feynman: you explain, the AI probes, repeat until satisfied | Naive student: asks "why?", catches jargon, wrong claims and gaps; points to the exact passage/clip, never just gives the explanation | A satisfied state per concept + your ink |
| Consolidation & Review | End of Reference | The point of this lecture: how the concepts connect, why it matters | Examiner/peer: "what's the one idea? how does it link to week 3? which preview question can you now do?" | A lecture-level summary in your words + ink |

Design rules for the dialogues:
- **Ask before tell.** The AI never explains a concept you haven't tried to explain first (recollection over recognition).
- **"Satisfied" is your call.** The AI keeps a checklist per concept (key ideas named, no open misconceptions,
  one problem attempted) and says what's missing, but when you move on it **records the gap and moves on**. Open
  gaps feed priority and the end-of-week review.
- **Your questions close the loop.** Each Survey question is shown on its section until it's answered in dialogue.
- **Write & draw is the last word, and it's yours.** The AI doesn't read the ink.
- **The AI never writes its own explanation of the concept** (same rule as the Reference): it asks, points to the
  quoted sources, and comments on them.

### 7.1 Dialogue as a first-class feature

- **Talk while drawing.** The Pencil stays on the pad; talking needs no hands. Today padSync's chat is
  **hold-to-talk** (`useVoice.ts`, audio sent to the Mac bridge and transcribed by Parakeet in `bridge/speech.ts`).
  First-class needs a **hands-free dialogue mode**: an open mic with voice-activity detection that ends a turn on a
  pause, and the AI **answering by voice with subtitles**.
- **Audio routing** — any device can be a mic and any device a speaker, each with its own toggle:

  | | Mac | iPad |
  | --- | --- | --- |
  | Mic (default) | **on** | muted |
  | Speaker (default) | **on** | muted |

  So by default you sit at the desk drawing on the iPad and talk to the Mac: it listens and answers.
  The devices coordinate through the padSync room (the same socket the ink syncs over): one dialogue session, a
  state of `listening / thinking / speaking`, and the mic/speaker toggles of each device.
- **Echo**: with the Mac both listening and speaking, its mic hears the AI. The browser's echo cancellation
  (`getUserMedia({ audio: { echoCancellation: true } })`) handles most of it; on top of that, while the AI is
  speaking every mic ignores input (half-duplex) except a clear interruption — talking over the AI stops its speech
  and starts your turn (barge-in).
- **Speech**: the reply is synthesized once (on the Mac, by the bridge, so the voice is the same everywhere) and
  streamed sentence by sentence to whichever device is the speaker; subtitles show on every device in the dialogue,
  word-timed to the audio, under the section you're on.
- **Starting dialogue mode on the iPad** — easy but not intrusive:
  - a mic button **in the circle toolbar** (`ToolCircle` / `RadialFan`), since that's the toolbar people use most,
    with the same button in the rail toolbar for those who use it; a tap starts/ends dialogue mode, and while it's
    on the circle shows a small listening/thinking/speaking ring, and
  - a Pencil Pro squeeze option, so you don't have to put the Pencil down. While dialogue mode is on, subtitles
    appear as a translucent strip that never covers the pad you're writing on.
- **Scoped to where you are.** The dialogue follows the section you're scrolled to (`data-concept`) and the phase
  (Overview → survey, Reference section → recite, end of Reference → review), so you never pick a context by hand.
- **Mac bridge only.** Every turn goes through the bridge, so the Mac has to be awake. When it isn't, the composer
  says so and queues what you said (as text) for when it's back.
- **Audio is thrown away after transcription.** Only the transcript is stored.

### 7.2 Context the AI gets each turn
The concept's section of the Reference (the quotes and their citations), your Survey questions for it, the
summary of past conversations about it (§8), and the open gaps — not the whole course, which keeps bridge turns fast.

### 7.3 Cards, at the end of Consolidation & Review
After the end-of-Reference dialogue and your write & draw, padSync proposes cards for the week:
- Drawn from the conversations: recorded gaps, misconceptions you corrected, definitions you stumbled on, and
  your Survey questions. Each card cites its source quote and links to the conversation turn.
- **Mini ACS inside padSync**: the **card on the left** (front/back, editable, math + SVG like the HTML pages), the
  **chat on the right**, which sees the current card and can read all the week's cards ("merge these two",
  "this one's ambiguous", "add a mnemonic"). Then review them in the same view on later days.
- **Mini ACS replaces the Studio's review.** Cards live in padSync's room. Card generation through Claude in the
  Studio stays possible, but reviewing happens in padSync.

### 7.4 Spaced repetition and the iPhone app
- **Scheduler**: FSRS (the scheduler modern Anki uses): per card stability/difficulty, four answer buttons
  (Again / Hard / Good / Easy), a target retention (default 90%), the daily new-card limit per course. Review logs
  are stored, so the parameters can be re-fitted to your history later.
- **Mastery link**: a concept's card recall feeds its mastery in priority (§4.3), alongside the dialogue gaps.
- **iPhone app**: view padSync notebooks (HTML side + your ink, read-only) and review due cards; the chat on the
  right becomes a sheet you pull up. Proposed as the same Xcode project made universal (iPhone + iPad, separate
  iPhone UI), so the sync, cards and rendering code are shared. Free Apple ID limits apply per device: 7-day
  re-signing, no push notifications — so "cards due" reminders are local notifications scheduled by the app.

---

## 8. Conversation history per concept (new in v2)

Every dialogue is stored under the concept(s) it was about, with:

```jsonc
{
  "concept": "C2.1.2",
  "phase": "recite",                 // survey | recite | review
  "week": 5,
  "started": "2026-12-02T14:10:00+08:00",
  "turns": [ /* messages, with any ink snapshots or images */ ],
  "questions": ["Why is the worst case n² if the pivot is random?"],   // survey questions raised
  "misconceptions": ["thinks partition is stable"],
  "interpretation": "visual",        // which explanation clicked
  "satisfied": { "user": true, "ai": true }
}
```

What the history makes possible:
- **Continuity**: opening a concept a week later, the AI knows what you said last time and starts from your gaps,
  not from zero. Long histories are summarized into a per-concept "what this student understands" note.
- **Mastery signal** for priority (§4.3): satisfied, recent, no open misconceptions → lower priority.
- **Cards from conversations**: misconceptions and slow recalls become Anki cards in ACS, each linking back to the
  conversation turn and the source passage.
- **Office-hours list**: questions the dialogue couldn't settle, with your attempt, exported per week.
- **Cross-concept links**: when a conversation about C2.1.2 keeps invoking C1.2, the AI proposes the link in the tree.

---

## 9. Sources: add, update, delete

### 9.1 "Update sources"
The pipeline runs when you press **Update sources** (not on a timer):
0. You press the button in padSync (iPad or Mac browser); it sends the job to the Mac bridge and shows progress.
1. Pull Canvas files/announcements and Panopto recordings into the source list; add anything you dropped in by hand.
2. Fingerprint each file. Each source has a state: **new**, **changed** (same name, new content), **processed**,
   **failed**, **deleted**.
3. Process only new and changed ones (videos go through Lectern's steps on the Mac; everything else through the
   breakdown), regenerate only the concept sections they touch, update the calendar.
4. A report: "3 new (L07, T5, Midterm practice), 1 changed (Notes ch. 4), sections updated: C3.2, C3.3, C4.1".

The source list shows the state of each item, so you can see at a glance what has and hasn't been processed.

### 9.2 Provenance and deletion
Every unit records which source it came from, and every Reference/Overview block records which units it uses:

```
source "Epp ch. 8.pdf" ─▶ unit "Epp#p513-1" ─▶ blocks: w06-reference § C3.2 quote #2, w06-overview § C3.2 figure #1
```

Deleting a source shows that trace first ("this removes 4 quotes and 1 figure from 3 sections"), then removes those
blocks. A section left with nothing is removed; its ink and conversations go to an orphaned tray, never deleted. A
changed source does the same diff: units that vanished are removed, new ones added, unchanged ones keep their ids.

### 9.3 Inserting new material
New pieces go into the matching concept section with a "new" marker. If a concept you'd already finished gets new
material (e.g. a midterm practice problem), it reopens with a short dialogue prompt instead of a full redo.

---

## 10. The data model (course manifest)

```jsonc
// <library>/<COURSE>/course.json
{
  "course": "CS2040S",
  "calendarId": "…@group.calendar.google.com",
  "weeks": [{ "n": 5, "from": "2026-09-08", "lectures": ["L09", "L10"], "tutorials": ["T4"] }],
  "concepts": [{ "id": "C2.1.2", "label": "Quick sort", "parent": "C2.1", "importance": 0.82 }],
  "items": [
    { "id": "L09#ch3",  "kind": "clip",     "concepts": ["C2.1.2"], "week": 5, "src": "L09", "t": [1830, 2290] },
    { "id": "L09#kf17", "kind": "keyframe", "concepts": ["C2.1.2"], "week": 5, "slide": "L06 p17" },
    { "id": "N#p14-2",  "kind": "passage",  "concepts": ["C2.1.2"], "week": 5, "src": "notes.pdf", "page": 14 },
    { "id": "T3.6(b)",  "kind": "problem",  "concepts": ["C2.1.2", "C1.2"], "week": 5, "workedAt": "L09#ex2" }
  ],
  "documents": { "5": { "overview": "w05-overview.html", "reference": "w05-reference.html", "version": 7 } }
}
```

Append-only ids; progress (ink, ratings, dialogues, card reviews) stays in each app but keys on these ids.

---

## 11. Where each app fits

| | Lectern | padSync | Anki Card Studio |
| --- | --- | --- | --- |
| Runs on | Mac only | iPad (native), iPhone (native), Mac browser | Web |
| Main job | Watch condensed lectures; supply transcripts + key frames | HTML pages + pad, dialogue, write & draw, **mini ACS** (cards + FSRS review) | Card generation/editing; no longer the review app |
| New pieces | Panopto download, key frames, concept tags, margin notes | HTML page type, lasso → pad, voice dialogue across devices, per-concept history, source list, iPhone app | — |

---

## 12. Brainstorm

- **Concept dashboard**: concepts × (overview done, questions answered, satisfied, problems ✓, cards due).
- **Interpretation memory**: if visual explanations keep clicking for you, the Reference leads with visuals.
- **Dialogue modes**: voice on the iPad while drawing; "quiz me" mode for the bus; study-group mode where two
  people share one dialogue.
- **Exam simulator** from unseen problems matching the past-year topic × marks distribution.
- **Misconception bank** → "spot the error" cards.
- **Forgetting forecast** per concept before the exam, feeding calendar study blocks.

---

## 13. Roadmap

**App building comes first**; the CS1231S content pilot follows once the apps are built. Each app phase is tested
with a hand-written sample page (a CS1231S-style section with KaTeX and SVG), not real course content.

| Phase | Deliverable | Builds on |
| --- | --- | --- |
| A1. HTML page type | padSync page = sandboxed HTML (left) + pad (right), sections paired by `data-concept`; fixed template + sample page | padSync sections, native WKWebView |
| A2. Lasso → pad | Lasso over the HTML side pastes a snapshot onto the pad; works natively and on the web | padSync lasso, `placeImage` |
| A3. Dialogue mode | Hands-free, section-scoped dialogue; voice replies + subtitles; per-device mic/speaker; iPad toggle + squeeze; per-concept history | padSync chat + `useVoice`, bridge Parakeet, room socket |
| A4. Mini ACS | Card (left) + chat (right) view; FSRS scheduler; review logs | ACS card format |
| A5. iPhone app | Universal Xcode target: notebooks read-only + review; local reminders | padSync `ios/` |
| A6. Sources | Source list with states; "Update sources" → Mac job; deletion trace + orphan tray | Mac bridge, padSync Canvas check |
| B1. Pipeline | Concept tree from syllabus, breakdown with provenance, calendar sync, Panopto → Lectern, page generation skill | Lectern skill, `extract_text.py` |
| B2. Pilot | CS1231S, one week end to end, then the semester | everything above |

**Status (2026-12-02):** A1–A6 are built and deployed. B1 is built in padSync (`docs/pipeline.md`): the concept
tree from the syllabus (approved in padSync), the breakdown with every quote checked against its file, the weekly
Overview and Reference rendered by a fixed template into notebooks matched by concept (ink kept, orphans to the
tray), Google Calendar sync (course events only, tagged), Canvas downloads, and Panopto → Lectern: recordings
downloaded with yt-dlp, transcribed on the Mac, broken into concept clips quoted on the pages with a link the Lecture
tab plays, and added to the Lectern library with one chapter per concept; figures cropped from PDFs and key frames
from recordings on the pages; OCR for scans; and priority (§4.3) from the files, the assessments and card recall.
B1 is complete. The dialogue record (§7–§8) is built too (padSync `docs/study.md`): phase-aware dialogues
(Survey, Recite, Review with a Consolidation & Review section per Reference), a per-concept study record read from
the conversations by the Mac (questions, gaps, misconceptions, satisfied, summary), the Study tab, dialogue
mastery in priority, cards from gaps, the office-hours list, and catch-up prompts for reopened concepts. Next: B2,
the CS1231S pilot.

---

## 14. Open questions

Answered 2026-12-02: see §0.1. Still open:

1. Textbooks for CS1231S — to be supplied once the apps are built.
~~Existing ACS projects~~: not migrated; mini ACS starts empty.
