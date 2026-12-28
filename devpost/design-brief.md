---
status: approved
---

# Design brief: LineWatch, the malaria test training game

A hands-on game in which the player performs a malaria rapid diagnostic test (RDT) on a practice hand, then reads the result. It is a simulated training game, not a diagnostic device, and its timers are compressed. Nigeria has the world's highest malaria burden, and reading errors are a known problem.

The earlier timer-and-buttons version of LineWatch is kept in a separate backup copy of the project.

## The one spatial moment
The player picks up the cassette they prepared themselves, brings it close, and finds a faint second line they would have missed.

## Why it belongs on glasses
- Uses: both hands and the space in front of the player. The steps are learned by doing them, at real size, on a table.
- Why it beats a phone: a phone screen cannot be handled like a lancet, dropper and cassette.

## Scene
A small clinic table at seated height, about 55 cm away. The player looks down at it.
On it, all recognisable 3D objects: patient tray with a practice hand, lancet, blood dropper, buffer bottle, cassette, sharps bin, Positive tray, Negative tray, small Invalid bin.
Above the back of the table: a patient card, and one instruction at a time below it. Nothing follows the head.

## Play (one patient at a time)
1. A patient card arrives with a name and "Fever". A practice hand appears.
2. Pick up the lancet and touch the fingertip. A drop of blood appears.
3. Drag the used lancet into the sharps bin.
4. Pick up the dropper, touch the blood to collect it, then hold it over the sample well until a drop falls.
5. Pick up the buffer bottle and tilt or hold it over the well. Drops fall and the timer starts.
6. A countdown ring sits on the cassette. Picking it up too early makes it shake and show "Not yet".
7. When ready, pick it up and bring it closer. It grows so the lines can be inspected. The player has 20 seconds to read.
8. Place it in Positive, Negative or Invalid.

## Patients
| Patient | Truth | Guidance |
|---|---|---|
| 1 | Clear positive | Full instructions and hints |
| 2 | Negative | Less guidance |
| 3 | Faint positive | No hints |

Instructions fade after the first patient. The game ends with a score card and "Play again".

## Feedback
- Every action gets an immediate visual and sound response.
- Objects highlight when they can be grabbed and snap gently into the right place.
- Correct: green check and a streak counter.
- Missed faint positive: the cassette enlarges, the faint line flashes, big "MISSED".

## Look and feel
Calm, readable, uncluttered, within the SPECS field of view. Light colours only: the display is additive. Quiet sounds.

## Hands and input
Pinch and drag to pick up and carry; release to put down. Everything works with a mouse in the Lens Studio preview. No voice.

## Stages and done criteria
Each stage is built, tested and approved before the next starts.

### Stage 1: steps 1 to 3 (built)
| Criterion | LEAF scenario |
|---|---|
| Patient card, practice hand, all table objects, training label and first instruction show | `stage1_scene` |
| Releasing the lancet before it touches the finger returns it home; touching the fingertip makes a drop of blood | `stage1_prick` |
| A used lancet dropped away from the bin stays out with a nudge; dropped on the bin it is disposed | `stage1_sharps` |

Run each scenario from a freshly reset preview.

### Stage 2: steps 4 and 5
Blood collected, dropped in the well, buffer added, timer started.

### Stage 3: steps 6 to 8
Countdown ring, early pick-up blocked, inspection, 20-second read window, placing the result.

### Stage 4: progression and score
Three patients, fading guidance, streak, "MISSED" replay, score card, "Play again".

## Out of scope
- Recognising real cassettes or reading lines with the camera.
- Diagnosis. Real samples or real patient details.
- Voice, saving records between sessions, recording or identifying people.

## Risks and open questions
- Comfort and accuracy of real hand tracking while carrying small objects is unproven without glasses.
- The game skips gloves and skin cleaning; it should not be read as a full procedure.
- Check read times against the instructions for the RDT kit used in training.
