# Snake x 2048: credits and licence

- Original work written for the Mergeyard hackathon (self-made). The author grants the project an MIT-style licence to use, share and modify it.
- No third-party code, fonts, images or sounds. No network requests, no storage, no cookies.
- Inspired by the classic game Snake and by 2048. Game mechanics are not copyrightable and no code from either was copied.

## Rules
Eat numbered tiles; each becomes a numbered tail segment. Adjacent equal segments in the tail merge into one doubled segment (chains allowed) and add the merged value to the score. Wall or self collision ends the game. The game waits in a ready state and does not move until the first direction input (arrow key, WASD, swipe or D-pad button) or Space; Restart returns to the ready state.

## Known rough edge (deliberate, harmless, for the agent tester)
Pressing P pauses the game and also hides the score (shows "--") until the first move after resuming. Gameplay and best score are unaffected. Trigger: start a game, press P, look at the score box.
