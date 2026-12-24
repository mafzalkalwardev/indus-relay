# Design — INDUS RELAY
A clear communication console styled as a modern peer-to-peer dispatch desk: a warm off-white message canvas enclosed by a deep midnight navy navigation rail, with mint connection signals and amber attention cues. The conversation is central and the consent/device information is a right-hand session ledger. A large, unmistakable session header and persistent participant names make the subject and sharing state apparent. Nothing floats above other apps or hides its presence.
## Type
Manrope bold for headings; DM Sans regular and bold for controls and content; DM Mono for invite codes and timestamps. Locally bundled Google-family fonts with OFL notices. System sans and monospace fallbacks.
## Color
Navy #172638 (navigation, typography), mint #1B8C77 (active/primary), cream #F5F5F0 (work canvas), white #FFFFFF (cards), amber #D98A3C (pending). Tokens in CSS.
## Layout
Desktop rail 230px, flexible middle conversation, context ledger 310px. At 1024 the ledger shifts underneath. At 768 the navigation becomes horizontal. At 320 all primary actions and controls stack, message text wraps. Touch targets >=44px.
## Motion
Short CSS fade/translate on new panels for orientation; connection state dots change instantly. No scroll-linked timeline required for this functional dashboard; no unnecessary runtime dependency. Reduced motion disables transitions.
## Logo
Two interlocking speech brackets, mint and navy, paired with wordmark. Distinct, functional, no generic AI motif.
