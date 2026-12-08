---
name: Learning Express
description: A lesson player drawn as a midnight transit diagram; the lesson is a line you ride.
colors:
  enamel: "#0b1230"
  porcelain: "#f3f3ef"
  scarlet: "#d11f2e"
  scarlet-hover: "#b51926"
  line-scarlet: "#e21d2d"
  line-scarlet-night: "#ff4b55"
  line-cobalt: "#1e5bff"
  line-cobalt-night: "#6f98ff"
  amber: "#ffc20e"
  amber-ink: "#8a6400"
  green: "#1e9e46"
  green-night: "#39c46a"
  ground: "#f3f3ef"
  ground-night: "#0b1230"
  plate: "#ffffff"
  plate-night: "#111b42"
  ink: "#0b1230"
  ink-night: "#f3f3ef"
  ink-2: "#4b526b"
  ink-2-night: "#b9bed0"
  rule: "#cdd0da"
  rule-night: "#2b3767"
  grid: "#e7e9ef"
  grid-night: "#1d2853"
  tint: "#eef2ff"
  tint-night: "#1b2a5e"
  highlight: "rgb(255 194 14 / 0.42)"
  mark-ink-night: "#ffd24d"
  masthead-rule: "#22305f"
  line-ahead: "#4a2a4d"
  stop-ahead-ring: "#6b3d63"
  station-label: "#d6daea"
  station-label-ahead: "#a3abc8"
typography:
  display:
    fontFamily: "Barlow Condensed, sans-serif"
    fontSize: "2.1rem"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.005em"
  headline:
    fontFamily: "Barlow Condensed, sans-serif"
    fontSize: "1.55rem"
    fontWeight: 600
    lineHeight: 1.15
  title:
    fontFamily: "Barlow Condensed, sans-serif"
    fontSize: "1.12rem"
    fontWeight: 600
    lineHeight: 1.2
  numeral:
    fontFamily: "Barlow Condensed, sans-serif"
    fontSize: "2rem"
    fontWeight: 700
    lineHeight: 1.1
    fontFeature: "tnum"
  body:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.5
  body-plate:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "1.32rem"
    fontWeight: 400
    lineHeight: 1.5
  button:
    fontFamily: "Barlow Condensed, sans-serif"
    fontSize: "1.05rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.06em"
  label:
    fontFamily: "Barlow Condensed, sans-serif"
    fontSize: "0.9rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.08em"
rounded:
  hair: "2px"
  control: "3px"
  plate: "4px"
  stop: "50%"
spacing:
  gap-tight: "10px"
  gap: "12px"
  panel-gap: "18px"
  gutter-phone: "16px"
  pad-phone: "20px"
  gutter: "24px"
  panel-pad: "26px"
  stage: "28px"
components:
  button-primary:
    backgroundColor: "{colors.scarlet}"
    textColor: "#ffffff"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "0 1.1rem"
    height: "3rem"
  button-primary-hover:
    backgroundColor: "{colors.scarlet-hover}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "0 1.1rem"
    height: "3rem"
  button-secondary-hover:
    backgroundColor: "{colors.tint}"
  button-toggle-pressed:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.plate}"
  plate:
    backgroundColor: "{colors.plate}"
    rounded: "{rounded.plate}"
    padding: "{spacing.stage}"
  panel:
    backgroundColor: "{colors.plate}"
    rounded: "{rounded.plate}"
    padding: "{spacing.panel-pad}"
  masthead:
    backgroundColor: "{colors.enamel}"
    textColor: "{colors.porcelain}"
    padding: "18px 24px 22px"
  line-bullet:
    backgroundColor: "{colors.line-scarlet}"
    textColor: "#ffffff"
    rounded: "{rounded.stop}"
    size: "1.9rem"
  locator-tag:
    backgroundColor: "{colors.line-cobalt}"
    textColor: "#ffffff"
    rounded: "{rounded.hair}"
    padding: "0.15rem 0.5rem"
  choice:
    backgroundColor: "transparent"
    rounded: "{rounded.control}"
    padding: "0.8rem 1rem"
---

# Design System: Learning Express

## Overview

**Creative North Star: "Midnight Line"**

The lesson is a line you ride. Every scene is a station on one route drawn across a midnight-enamel masthead; the concept's own curves wear the line inks; and the reader always knows where they are and what comes next. The world is a transit diagram, not a course player: porcelain plates with thin outlines hold the content, stops sit on lines, the current position wears an amber interchange ring, and the stretch already travelled is bright while the line ahead stays dimmed.

Density is calm and placard-like. One dominant plate carries the live visual or the worked reasoning; a narrower panel carries the station title, one short placard of narration, the step ticks, the controls, the transcript and the student's own sources. Type is a condensed transit sans for anything that names or signs (stations, titles, buttons, labels) and its regular-width sibling for reading. Mathematics is set in KaTeX's Computer Modern, because lesson data carries TeX; that face is product truth, not a styling choice.

Light and dark are both first-class and follow the device setting. In light, the enamel band sits over a porcelain ground with white plates; in dark, the ground itself becomes enamel and the plates a deeper midnight, with the line inks lifted so they still read as lit signal colours. The system rejects the course-player default of white cards, pill tabs and a blue primary button.

**Key Characteristics:**
- An enamel masthead band carrying the whole-lesson route, always visible above the stage.
- Four line inks with fixed meanings: scarlet (your line, primary action), cobalt (reference, sources), amber (where you are, "not quite"), green (correct).
- Outlined porcelain plates, flat, with 4px corners; no filled cards, no drop shadows.
- Condensed uppercase signage for controls and labels; regular-width Barlow for reading.
- Stops on lines everywhere position matters: the masthead route, the step ticks, and the explanation and equation plates.
- Drawn 24px / 2px-stroke round-cap icons in currentColor.

## Colors

Midnight enamel and porcelain carry the field; four saturated line inks carry every meaning, and each ink means one thing.

### Primary
- **Signal Scarlet** (scarlet / scarlet-hover): the fill of the one primary action, Continue (and Finish), with white text; also the accent colour of the slider and radio inputs. Darkens on hover.
- **Line Scarlet** (line-scarlet, line-scarlet-night): the line itself. The travelled stretch of the route, passed step ticks, the line bullet beside the lesson title, the student's curve on the graph (4.5px stroke), the phone control bar's top rule, the caret. Lifted in dark so it reads as lit.

### Secondary
- **Reference Cobalt** (line-cobalt, line-cobalt-night): the reference line and everything that points back to source. The vertical route on explanation and equation plates, the dashed reference curve on the graph (2.5px, 7/6 dash), the 2px top rules of the transcript and sources blocks, and the locator tags on cited excerpts.

### Tertiary
- **Interchange Amber** (amber): where you are. The ring on the current station and current plate stop, the fill of the current step tick, text selection, highlighted terms in light mode (as a 42% wash, highlight), the "no sources" dot and the "not quite" dot.
- **Amber Ink** (amber-ink): amber that holds 3:1 on porcelain. Borders of "not quite" choices, feedback and skipped-practice notes in light mode; in dark it becomes full amber.
- **Correct Green** (green, green-night): correct answers only, as a border, inset ring and feedback dot, always alongside words.

### Neutral
- **Midnight Enamel** (enamel): the masthead band in both themes, the light-mode ink, the dark-mode ground, and the halo around the current station ring.
- **Porcelain** (porcelain): the light ground, masthead text, and dark-mode ink.
- **Plate** (plate, plate-night): content surfaces. White in light; deep midnight in dark.
- **Ink 2** (ink-2, ink-2-night): secondary text, labels, step-tick outlines, graph tick labels, quoted excerpts. Tinted from the enamel, not grey.
- **Rule** (rule, rule-night): the 1.5px outlines of plates, panels, choices and the Auto-play toggle.
- **Grid** (grid, grid-night): graph gridlines only.
- **Cobalt Wash** (tint, tint-night): the current transcript line and hover on secondary and toggle buttons.
- **Masthead dims** (masthead-rule, line-ahead, stop-ahead-ring, station-label, station-label-ahead): the fixed on-enamel values for the route: the band's bottom rule, the dimmed line ahead (a scarlet steeped in enamel), the ring of stops ahead, and station names passed and ahead. They do not change with theme because the masthead is always enamel.

### Named Rules
**The One Meaning Per Ink Rule.** Scarlet is your line and the action that moves you along it; cobalt is reference and source; amber is where you are or "not quite"; green is correct. A new element takes the ink of its meaning or stays neutral.

**The Lit Line Rule.** Position is shown by brightness on a line: passed is full ink, current wears the amber ring, ahead is dimmed (32% opacity on plates; the line-ahead and stop-ahead-ring values on the masthead). State follows position; visit history changes only the accessible name.

**The Words Too Rule.** Correct and "not quite" are never colour alone; each pairs its ink with written feedback.

**The Dark Mark Rule.** In dark mode a highlighted term is amber ink with a 2px amber underline (mark-ink-night), never a wash; a wash goes muddy on enamel.

## Typography

**Display Font:** Barlow Condensed 500/600/700 (fallback sans-serif), self-hosted
**Body Font:** Barlow 400/600 (fallback system-ui, sans-serif), self-hosted
**Math:** KaTeX Computer Modern, set at 1.4rem on equation plates

**Character:** A condensed transit sign face for anything that names a place or an action, paired with its regular-width sibling for reading. One family, two widths: signage and placard.

### Hierarchy
- **Display** (700, 2.1rem, 1.05): the station (scene) title heading the panel. The end-state heading runs larger (2.3rem); the practice question legend sits between (700, 1.65rem, 1.15).
- **Headline** (600, 1.55rem, 1.15): the lesson title in the masthead beside its line bullet (1.3rem at 760px and below). Sources heading uses 700 at 1.35rem.
- **Title** (600, 1.12rem, 1.2): station names under the route stops, in porcelain tints; the current station steps up to 700 at 1.28rem in white.
- **Numeral** (700, 2rem, 1.1, tabular): the live slider value on the graph scene.
- **Body** (400, 17px root, 1.5): base reading size. Narration captions run 1.125rem and clamp at five lines behind a "Show more" link; transcript lines 0.98rem/1.45.
- **Body on the plate** (400, 1.32rem, 1.5, max 58ch, text-wrap pretty): explanation text on the plate, the largest reading size, because the plate is the content.
- **Button** (600, 1.05rem, 0.06em, uppercase): all filled and outlined buttons.
- **Label** (600, 0.9rem, 0.08em, uppercase, ink-2): functional labels only: the step counter (tabular), the transcript disclosure, the slider label, transcript line numbers (0.8rem).

### Named Rules
**The Two Widths Rule.** Condensed Barlow signs and names; regular Barlow is read. Running text is never condensed, and controls and station names are never regular width (the text-link button is the one exception: regular Barlow 600, underlined).

**The TeX Is Truth Rule.** Mathematics renders in KaTeX's own face from lesson TeX; never restyle it into the UI fonts.

## Layout

A full-bleed enamel masthead (18px 24px 22px padding) holds a three-column row (wordmark, lesson title, Restart) and, 22px beneath, the route: an evenly divided grid of stations, one per scene, capped at 1280px. Below it, `main` is capped at 1280px with 28px / 24px / 56px padding and holds the stage: a two-column grid, plate at 3fr and panel at minmax(320px, 2fr), with a 28px gap. The plate stretches to at least the panel's height so it stays the one dominant field.

The panel is sticky (20px from the top) and stacks with an 18px gap: station title, narration, step ticks, then the Back / Continue / Auto-play row (auto / 1fr / auto, 10px gap), then transcript and sources. Continue therefore sits mid-panel, directly under the narration and ticks, which keeps it in the first viewport on desktop; this is an accepted adaptation of the original "panel foot" placement.

Responsive steps:
- **900px and below:** the stage collapses to one column, the plate padding drops to 20px and gutters to 16px. The panel dissolves (`display: contents`) so the station title, narration and step ticks sit above the plate, keeping the words with the picture, and the transcript and sources follow it. The Back / Continue / Auto-play row becomes a bar fixed to the viewport bottom (plate background, 2px line-scarlet top rule, safe-area padding), and `main` reserves matching bottom padding so nothing hides under it.
- **760px and below:** the masthead row becomes title-under-wordmark; station names hide and stops show numbers, with the current scene's name on its own centred line beneath the route.
- **560px and below:** the graph's slider and readout stack.
- **480px and below, or whenever the panel is narrower than 420px** (a container query, e.g. 1024px windows): Auto-play goes icon-only (its label stays as visually-hidden text, so the accessible name is unchanged) so Continue keeps its width.

## Elevation & Depth

Flat. Depth comes from tone (an enamel band over a porcelain ground; white plates on porcelain, or midnight plates on enamel) and from 1.5px outlines, not from shadows. The only box-shadows are spread-only halos and inset rings that draw shapes, never lift them.

### Shadow Vocabulary
- **Interchange halo** (`box-shadow: 0 0 0 4px var(--enamel)` on the route; `0 0 0 3px var(--plate)` on plates): separates the current stop's amber ring from the line beneath it.
- **Selected ring** (`box-shadow: inset 0 0 0 1.5px <ink>`): doubles a choice's border to 3px when selected, in ink, green or amber-ink.
- **Mark underline** (`box-shadow: inset 0 -2px 0 var(--mark-line)`): the dark-mode amber underline on highlighted terms.

### Named Rules
**The Outline Not Lift Rule.** Surfaces separate by tone and a 1.5px rule. Nothing floats.

## Shapes

Near-square corners on every rectangle: 2px for inline items (text links, transcript lines, locator tags), 3px for controls (buttons, choices, readouts, feedback), 4px for plates and panels. Circles are reserved for stops: route stations (30px, 5px ring; current 40px, 7px amber ring), plate stops (16px, 4px ring; current 24px, 6px amber ring), step ticks (12px; current 18px), the line bullet and the status dots. Lines are straight and run at 90 degrees: an 8px horizontal route with 4px-radius ends, 4px vertical plate lines ending in a 26 by 6px terminus bar, 2.5px tick connectors, 2px section rules. Icons are drawn on a 24px grid at 2px round stroke.

## Components

### Buttons
Signage you press: condensed, uppercase, near-square.
- **Shape:** 3px corners, 3rem minimum height, 0 1.1rem padding, 1.5px border, icon and label 0.45rem apart.
- **Primary (Continue / Finish):** Signal Scarlet fill and border, white text, trailing chevron; darker scarlet on hover. There is one per view.
- **Secondary (Back, Start again):** transparent with an ink border; Cobalt Wash on hover; leading chevron on Back.
- **Toggle (Auto-play):** rule-coloured border, play/pause icon; when pressed it inverts to an ink fill with plate-coloured text.
- **Text link (Restart, Show more, go-to-scene):** regular Barlow 600 at 0.95rem, underlined with 0.22em offset, thicker underline on hover.
- **Focus:** a 3px solid outline offset 2px, enamel in light and porcelain in dark and on the masthead. Disabled is 40% opacity.

### Route (signature)
The masthead's station row. An 8px dimmed line runs between the first and last stops; the travelled stretch overlays it in Line Scarlet and grows with a 0.6s ease-out. Passed stops are porcelain discs with a scarlet ring and an enamel numeral; stops ahead are enamel discs with the dimmed ring; the current stop is larger with an amber interchange ring and enamel halo. Stops scale to 1.1 on hover. Each station is a button.

### Plate stops (signature)
Explanation and equation plates are routes: one step per stop on a vertical 4px cobalt line. Reached stops are filled cobalt, the current stop wears the amber ring and its text turns to full ink, stops still ahead remain as dimmed empty stops so the line runs the plate's full height, and a cobalt terminus bar ends the line at the plate's foot. Highlighted terms are marked only on the current stop.

### Step ticks
A miniature line in the panel: 12px outlined dots joined by 14px connectors in ink-2, passed dots and connectors in Line Scarlet, the current dot an 18px amber disc with a 4px ink ring, followed by the uppercase tabular step counter.

### Plates and panel
- **Corner Style:** 4px.
- **Background:** Plate.
- **Shadow Strategy:** none (see Elevation & Depth).
- **Border:** 1.5px Rule.
- **Internal Padding:** 28px on the plate, 26px 26px 22px on the panel; 20px each at 900px and below.

### Transcript and sources
Each opens with a 2px cobalt top rule and 14px of space. Transcript lines are full-width text buttons with an uppercase line number above; the current line takes the Cobalt Wash. Sources ("From your notes") list each excerpt with a cobalt locator tag (condensed 700, uppercase, white on cobalt in light, enamel on cobalt in dark) and the quote in ink-2.

### Practice choices and feedback
Choices are outlined rows (1.5px rule border, 3px corners, 0.8rem 1rem padding, native radio in scarlet accent). Hover darkens the border to ink; selected doubles it with an inset ring. After answering, the right choice takes green and a wrong pick takes amber ink. Feedback is an outlined box with a 12px status dot inset on the left, green for correct, amber with an amber-ink ring for "not quite", always with the explanation in words.

### Graph
Computed SVG on the plate: grid in Grid, axes in ink at 1.5px, the student's curve in Line Scarlet at 4.5px, the reference curve in dashed cobalt at 2.5px, a plate-filled marker with a 3px ink ring and a dotted guide, tick labels in condensed 500 at 13px. A legend uses matching line swatches. Height is capped at min(47vh, 470px).

## Do's and Don'ts

### Do:
- **Do** give every new element the ink of its meaning (scarlet = your line / act, cobalt = reference / source, amber = here / not quite, green = correct) or keep it neutral.
- **Do** show position as stops on a line: passed full ink, current with the amber interchange ring, ahead dimmed.
- **Do** separate surfaces with a 1.5px Rule outline on Plate, with 4px corners.
- **Do** set signage (titles, station names, buttons, functional labels) in Barlow Condensed and reading text in Barlow.
- **Do** keep exactly one Signal Scarlet primary action per view, and keep it in the first viewport.
- **Do** draw new icons on the 24px grid at 2px round stroke in currentColor, decorative behind a text name.
- **Do** keep lines at 90 degrees and chevrons at 45 degrees.
- **Do** define both themes for any new colour, and honour prefers-reduced-motion by dropping the arrive animation and route transitions.

### Don't:
- **Don't** fill panels as cards or lift them with drop shadows; the only shadows are halos and inset rings.
- **Don't** make cobalt the action colour or use pill-shaped tabs; the primary action is scarlet and corners stay near-square.
- **Don't** signal correct or "not quite" with colour alone.
- **Don't** use an amber wash for highlights in dark mode; use amber ink with an amber underline.
- **Don't** set running text in the condensed face, or restyle KaTeX output into the UI fonts.
- **Don't** put uppercase labels above headings as decoration; uppercase is for functional labels and controls only.
