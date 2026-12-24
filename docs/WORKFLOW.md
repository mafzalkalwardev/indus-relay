# Runtime workflow
```mermaid
flowchart TD
  Setup[Owner setup] --> License[Issue enrollment license]
  License --> Member[Member enrolls and signs in]
  Setup --> Room[Host creates visible room]
  Room --> Invite[Host shares short-lived invitation]
  Member --> Request[Guest requests to join]
  Invite --> Request
  Request --> Approve[Host explicitly approves]
  Approve --> Relay[Two-way visible messaging]
  Relay --> End[Either participant ends session]
  End --> Purge[Delete text and retain audit metadata]
```
