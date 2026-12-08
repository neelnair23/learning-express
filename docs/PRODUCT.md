# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

College students working from their own course materials: lecture notes,
readings and problem sets. The main job is **learning a new concept**:
understanding one idea well enough to use it. The same students also come to it
when they're stuck on a concept mid-homework or mid-reading, and when reviewing a topic
before an exam. Learning new concepts is the case to design for first.

## Product Purpose

A student supplies their study materials and a question, and Learning Express teaches
**one concept** through a short sequence of visual scenes, narration and a
practice question. Success means the student understands the idea, can see
where it comes from in their own materials, and gets the practice
question right for the right reason.

The project is building toward a real product that students will use. The current code is a
prototype (milestone 1: a lesson player rendering one hand-written sample
lesson on how `a` changes `y = ax²`).

## Positioning

- **Grounded in the student's own materials.** Every scene cites the excerpts it
  is based on (source title, locator, quoted text), so the explanation can be
  checked against what the course actually says.
- **Visual explanations computed from the maths itself.** Graphs are calculated in code from
  real parameters the student can manipulate, never generated images.
- **Free, and light on the student's laptop.** Lessons are written by Gemini's free
  tier, which reads PDFs and screenshots directly, so no model runs locally. There are no
  paid AI APIs. The trade-off is that uploads go to Google, and the app says so
  where files are added. Lessons and progress are stored locally.
- **Lessons are validated data, not generated code.** The model writes lesson
  JSON against a strict schema, and fixed, reviewed components render it.

## Operating Context

- Students work through a lesson alongside their course materials, homework or
  notes. **Assumed, not confirmed:** laptop or desktop is the primary setting,
  phone-width layouts must still work, and a lesson takes one sitting.
- A lesson is a linear sequence of scenes: explanation with highlighted text,
  step-by-step equations (KaTeX), an interactive parameterized graph, and a
  practice question with explanatory feedback for every choice. Each scene has
  timed steps with narration that the student can play, pause, step through or jump to
  from the transcript.
- Lessons are generated from a question plus uploaded notes, PDFs, screenshots
  or pasted text (milestone 2, built). Kokoro narration audio comes later (milestone 4).

## Capabilities and Constraints

- Stack: React + TypeScript + Vite frontend, Python + FastAPI backend, local
  file storage. Details and commands are in `CLAUDE.md`.
- The lesson schema (`backend/app/lesson_schema.py`, mirrored in
  `frontend/src/lesson/types.ts`) is product infrastructure. Design work must not
  change it. New presentation needs are met by components, not schema edits.
- Scene types today: `explanation`, `equations`, `graph` (function family
  `quadratic` only), `practice`. Multiple subjects are planned, so the presentation
  must not assume algebra.
- Content length is variable: model-written lessons will have longer
  paragraphs, more steps and denser equations than the sample.
- **Name:** Learning Express (renamed from the working name "Visual Tutor"), in keeping with the transit-line design.

## Brand Commitments

None yet. There is no confirmed name, logo, voice guide or visual identity.

## Evidence on Hand

- One sample lesson: `backend/data/lessons/quadratic-parameter.json`. Its
  sources are placeholder "sample study notes" written for the prototype, not
  real course material.
- There are no users, testimonials, usage data or institutional partners. Don't
  invent any.

## Product Principles

1. **Understanding over coverage.** Teach one concept deeply per lesson rather
   than surveying a topic.
2. **Show the source.** Every claim a lesson makes should be traceable to the
   student's own materials. Make that easy to check, never hidden.
3. **Let the student drive.** Playback, steps, sliders and answers stay under the
   student's control. Automation assists and never forces the pace.
4. **Honest feedback.** Practice explains why an answer is right or wrong rather
   than just scoring it.
5. **Honest about where data goes.** Say plainly, at the point of upload, that study
   materials are sent to Gemini's free tier. Never imply more privacy than the app has.

## Accessibility & Inclusion

These rules are already set in `CLAUDE.md` and are binding:

- native, labelled controls and a visible focus indicator
- every feature works from the keyboard, and shortcuts never fire while focus is in a form control
- `aria-live` announcements for feedback and state changes
- `prefers-reduced-motion` is honoured
- graphs have text descriptions of their current state

**Open (proposed, not confirmed):** target WCAG 2.2 AA for contrast and target sizes.
