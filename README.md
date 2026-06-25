# Sedentary Time Interactive Demo — Version 7

This version keeps the Version 6 calculation model and adds dynamic movement-bin controls.

## Run in VS Code

1. Unzip the project.
2. Open the `sedentary-time-demo-v7` folder in VS Code.
3. Install the **Live Server** extension if needed.
4. Open `index.html`.
5. Right-click the file and choose **Open with Live Server**.

No npm installation or build step is required.

## Version 7 additions

- Starts with six protected one-minute movement bins.
- Adds one bin at a time with **+ Add bin**.
- Supports up to 20 bins.
- Bins added after the original six can be deleted.
- New bins receive a suggested time after the latest bin and before sync, plus a randomized step count.
- If there is no room before sync, sync is moved later automatically to create space.
- Input cards are smaller and use a responsive grid.
- The timeline uses compact pointers and text rather than full cards.
- Gap brackets use thinner strokes and numeric minute labels.
- A trailing `c` identifies the current gap.
- Calculations update immediately after every change.

## Calculation rules

- Each bin lasts exactly one minute.
- 100 or more steps = active movement.
- 1–99 steps = casual movement.
- Gaps of 90 minutes or more = invalid time.
- Sedentary time = daily window − logged movement − invalid time.
