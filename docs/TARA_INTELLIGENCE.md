# TARA intelligence and latency update

TARA now streams Gemini chat output through the existing authenticated `/api/aira` route. Older clients and OpenAI JSON responses remain supported. Only finished responses enter the conversation history. Cancelling a reply aborts the upstream request; an incomplete stream is not reported as a successful answer. The configured Gemini model is retained, and compatible fallback models are cached independently for chat, action planning and transcription.

Routine short spoken requests use low-latency reasoning settings on compatible Flash models. Longer, analytical and coding tasks retain default reasoning; optionally set `GEMINI_REASONING_MODEL` to a model you independently choose and have quota for. Leave it blank (default) to avoid introducing another model or changing provider costs. No paid model or subscription is selected automatically.

## Language, context and actions

- The current conversation remembers up to 12 recent exchanges under an 18,000-character budget. It includes verified routes and reversible accessibility actions. Clear Conversation removes this context. It is not a permanent memory or a cross-account profile.
- English, Telugu script and common Roman Telugu spellings are recognized; short ambiguous follow-ups can retain the preceding language. The model receives current conversational context and is asked to honor explicit language switches.
- A verified font-size or spacing step can be followed by a request such as “a little more” or “decrease it again.” No sensitive or destructive action is inferred from a previous action.
- Clearly unrelated questions do not query course passages. AccessLearn course questions and lesson-specific requests continue to use authorized groundings. Local navigation and accessibility actions still go through approved routes and Redux verification.

## Voice

Automatic language mode continues to use Gemini audio transcription so that code-switching is possible. When the user explicitly selects English or Telugu, the browser/local recognizer can respond without an audio-upload round trip; if its speech service fails, the next attempt can use consented Gemini recording. The central female-voice service warms its voice list before playback, does not wait for that list when mixed-language Gemini speech is already selected, and chunks long cloud speech within the existing service's input limit. Browser speech recognition, regional voices, microphone permission and external provider latency are platform-dependent.

### Gemini Live voice responses (opt-in)

Sign in, enable Gemini AI, then check **Gemini Live voice (uses Live model quota)**. This enables Read replies; you can also start the normal continuous voice conversation. For ordinary conversational turns, the backend uses the existing Gemini key to connect to the real Live WebSocket API with `gemini-live-1` (or the server's optional `GEMINI_LIVE_MODEL`). The model streams its audio and matching transcript in one response. TARA plays 24 kHz PCM as it arrives, using the selected Kore voice; it does not make a separate speech-synthesis request for a successful Live reply. The server reports measured first-audio latency in that reply. That number is not microphone-to-speaker latency and is not a guarantee of provider speed.

This is turn-based native Live response streaming, not an always-on microphone stream or full-duplex voice model. The existing speech recognizer still converts the user's voice to text; the verified local action system still handles website controls first. Complex coding/reasoning tasks retain the standard model route. If Live fails before output, normal streamed Gemini plus female speech is used and retries are suppressed for two minutes. If audio/text has already begun, TARA stops the incomplete turn instead of playing a duplicate reply. Stop, interruption and closing the assistant abort the active Live request and playback.

Google offers Free and Paid tiers for Gemini Live 1; actual availability and quota depend on the user's project. Enable the mode only if it is available under the project's intended quota. The app does not enable billing or change the key. Documentation: https://aistudio.google.com/docs/models/gemini-live-1 and https://aistudio.google.com/docs/live-api/capabilities.

## Test commands

From the project folder:

```powershell
npm.cmd test
npm.cmd run build
node scripts/tara-intelligence-check.mjs
node scripts/aira-conversation-check.mjs
node scripts/tara-voice-check.mjs
node scripts/tara-live-browser-check.mjs
```

The integration tests use an isolated practice database, a controlled AI provider stream, and controlled microphone/speech playback fixtures. They exercise the real HTTP/UI/action paths without sending private information or incurring API charges. To test real speech, start the demo, sign in, enable Gemini AI, and use a working microphone. The provider must be reachable and the user's existing model/key and quota must be valid. No compiler, account, database, OAuth, or Gemini credential changes are required for this update.

To measure the actual Google Live API using the installed project's `.env`, run `node scripts/tara-live-provider-check.mjs` from that project. This makes up to three short provider requests; it prints only latency and audio-frame counts, not the private key or contents of the conversation. It does not change the database or configuration.
