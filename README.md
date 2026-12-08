![](https://img.shields.io/badge/Foundry-v13-informational)
![](https://img.shields.io/badge/Foundry-v14-informational)
![Latest Release Download Count](https://img.shields.io/github/downloads/jconabree/foundry-wled/module.zip)


# FoundryVTT Module - WLED Integration

This module integrates Foundry VTT with WLED to control real-world LEDs.

## Usage

Set the WLED address in the module settings and enable Auto Encounter. In combat the active turn is highlighted, each character's segment shows its health, and the GM area dims when it is not the GM's turn. Only the active GM's browser talks to WLED.

### Setting LED ranges

Open a character sheet you own, open the sheet's header menu (the controls toggle) and choose **WLED Configuration**. Enter the first LED and the end LED (the first LED after the range; the end must be greater than the start), or leave both blank to clear the range. A player-owned character without a range is skipped; any other actor without a range (NPCs, GM-owned characters) uses the GM area.

### Ignored Owner Accounts

A character owned by a player account normally needs its own LED range. List shared accounts (for example a `Table` user, comma-separated, case-insensitive) in **Ignored Owner Accounts** and actors owned only by them are treated like GM actors. Monk's Common Display accounts are already ignored.

## Roadmap
- Future Release
  - Control general (segment 0) effects
  - Option to disable using WLED freeze/unfreeze