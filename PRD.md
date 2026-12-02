# InnerLens: first release PRD

**Updated:** 1 December 2026  
**Status:** Working local prototype; first-release plan  
**Promise:** Live your day. Understand yourself tomorrow.

## User, problem and intended outcome

The first user is an adult who wants to reflect on how they communicate, ho, but finds journalling difficult or forgets the details of a conversation by the time they have space to think. They want a useful starting point without being judged, diagnosed or given a personality score.

InnerLens lets them describe themselves in three short answers, record a spoken reflection, and receive a concise report grounded in words they actually said. The desired outcome is that they can recognise or correct one useful observation and feel able to reflect further. The report must make uncertainty clear: one recording cannot establish a lasting pattern, motive or emotion.

## Assumptions to test

- Three baseline questions provide enough context to make the first reflection feel relevant without making onboarding feel like an assessment.
- Users find a spoken report more engaging than text alone, and the wait for local generation is acceptable.
- A short, single-speaker recording produces at least one specific, verifiable observation; users understand that other interpretations are possible.
- People trust the experience when they can edit their baseline and transcript, see the supporting quote, and mark an insight Accurate, Not accurate or Unsure.
- Sample Apple Health data helps explain a possible future connection without misleading people into thinking it influenced the current report.

Test these with a small set of permissioned live demos. Ask users what felt accurate, what felt overconfident, whether they understood which data was real, and whether they would use it again.

## Main user journey

1. **Welcome:** The user sees the purpose, the local processing claim and a reminder to record only where appropriate.
2. **Baseline:** They answer three questions about conversations, what matters to them, and situations they want to understand. They can speak each answer or type it. Local Whisper transcribes spoken answers.
3. **Initial reflection:** The app generates a tentative reflection from those answers. The user can edit it and listen to it via voice playback or read it.
4. **Health preview:** The user also connect Apple health data for a more wholistic picture. Health data like heart rate and sleep can further help in analysing how specific conversations and behaviours are reflected physiologically.
5. **First recording:** They record through their phone's mic, giving details on specific interactions they want to understand from their day and then submit it for a detailed analysis.
6. **First report:** The app produced up to 3 key observations with quotes checked against the transcript, tentative possible meanings and alternative explanations. The user can read or play the report, then rate each insight.

## First release and why

The first release is aimed at proving the core experience with audio and which can be processed locally for maximum privacy. The feedback can be played back for enhanced accessibility for users with neurodivergent and other needs. Raw audio is used temporarily during transcription; the app does not save a copy.

This scope tests whether the reflection itself is valuable before investing further in to next phase which includes a custom hardware.


## Out of scope for this release

No standalone wearable, device pairing, docking, automatic sync, overnight processing, emotion detection from voice, stress inference, reliable speaker separation for audio recordings, long-term memory. The prototype is intended for one speaker and short, permissioned recordings.

## Checks that show it works

1. A new user can finish all three questions and hear an initial reflection that refers to their  answers.
2. The final report contains at least one quote that appears in that transcript.
3. Each insight separates observation, possible meaning and another explanation; it does not claim a diagnosis, proven emotion or stable personality trait.
4. Both Play buttons produce AI generated (Kokoro) audio locally and support Pause/Resume; the on device TTS voice works if AI voice fails.


## Publishing and next steps

After user testing, refine the questions and report language, measure transcription quality and generation time, and decide on the next release accordingly. Explore a standalone recorder and day-to-next-morning workflow only after the first reflection proves useful.
