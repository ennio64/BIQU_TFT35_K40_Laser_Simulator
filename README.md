# K40 Laser Controller Simulator

Interactive web emulator and integrated English operator manual for the K40 Laser touchscreen firmware, running original BMP assets on a pixel-accurate 480×320 virtual TFT display paired with a virtual **grblHAL / FluidNC** controller bench.

> **Firmware Availability**: Firmware builds are available for both **BIQU TFT35 v1.2** and **MKS TFT35 v1.0**, and can be downloaded from [https://github.com/ennio64/K40_Laser_Simulator](https://github.com/ennio64/K40_Laser_Simulator).
> **Controller Compatibility**: Compatible with **grblHAL** and **FluidNC**. Operation with **classic Grbl** (e.g. Grbl 0.9 / 1.1h) is **not guaranteed**.

## Features
- **Interactive User Guide (EN)**: Built-in split-screen English operator manual organized into 7 chapters (`Overview & Main Menu`, `Homing, Jog & Origin`, `Air, Exhaust & Interlocks`, `Test Laser Protocol`, `Auto-Focus & Lenses`, `Material Test Matrix`, `SD Jobs, Settings & G-Code`), featuring keyword/command search, one-click screen jumpers to the live TFT35 canvas, an interactive Z-Focus calculator (`G53`), and a live Material Test cell inspector.
- **MAIN 1 / MAIN 2**: Tap the K40 Logo box to toggle between MAIN 1 (`HOME`, `JOG`, `ORIGIN`, `CABIN LIGHT`, `FOCUS`, `TEST LASER`, `STOP`) and MAIN 2 (`CABIN LIGHT`, `AIR/EXHAUST`, `JOB`, `MATERIAL TEST`, `HOLD/RESUME`, `LOCK/UNLOCK`). Tap the Coordinates panel to switch `MPos`/`WPos`. Tapping `JOB` or `MATERIAL TEST` on MAIN 2 verifies `$32=1` at entry (if `$32 != 1`, blocks access on `MAIN` with the `LASER MODE REQUIRED / Set controller parameter $32=1` warning popup).
- **grblHAL & FluidNC Homing Compatibility (`Home`)**: Boot queries `$110–$132`, `$30`, `$32`, and `$I` across all controllers, and additionally caches `$22` & `$44–$46` on grblHAL without auto-modifying EEPROM (FluidNC skips `$22/$44–$46`). If `$22 != 3` on grblHAL, tapping `HOME` opens a warning popup on `MAIN` (dismissible via `OK`) and blocks the `HOMING` scene; if `$44 != 3`, only `HOME XY` is hidden; `HOME XY` sends `$H` on grblHAL and `$HXY` on FluidNC, while `HOME X/Y/Z` send `$HX`/`$HY`/`$HZ`.
- **JOB Scene (`Job.c`)**: Complete 4-stage SD job pipeline (`JOB FILE BROWSER` → `G-CODE PREVIEW` with toolpath bounds → `JOB IN PROGRESS` monitor with `PAUSE`/`RESUME` & `ABORT` confirmation → `JOB RESULT`) with built-in Cut (`M3`), Engrave (`M4`), and hybrid examples. Upload custom `.nc`/`.gcode` files from the Controller Bench.
- **Material Test & Parameters (`MaterialTest.c` / `MaterialParameters.c`)**: Interactive 3×3 / 5×5 / 7×7 Cut (`M3`) / Engrave (`M4`) matrix with 7-segment fixed-height axis scales, vertical `SPEED` and horizontal `POWER (%)` labels (`M4`), numeric keypad (`09_P_Tastierino`), Defaults editor, boundary `FRAME` with automatic blue `INFO` completion popup, `$32=1` safety check blocking `START JOB` with an explicit warning popup before G-code preparation when `$32 != 1`, duration estimate modal, live `Material Test Monitor`, and G-code burn simulation (`M3` reserved exclusively for CUT cells and perimeter CUT).
- **Focus, Lens Setup & Thickness (`Focus.c`)**: 3 persisted lens zero-focus profiles, Z-axis step positioning (`0.01`, `0.1`, `1.0 mm`), thickness adjustment, and `GO TO FOCUS` (`G21 G53 G1 Z... F300`).
- **Jog, Origin, Air/Exhaust, Test Laser & Settings**: Step & continuous jog with `0x85` cancel on release, `G92` origin zeroing, `M7`/`M8`/`M9` coolant control, 2.0-second safety hold laser test pulse with 5.0-second cooldown, and diagnostic/debug settings.

## Local Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## Hardware Virtualization Notes
- Hardware peripherals from the STM32F103VC firmware (W25Q64 SPI flash, STM32 FSMC TFT LCD, resistive touch controller, FatFs SD card, and UART serial link to FluidNC) are simulated in browser TypeScript (`src/firmware/`) using `localStorage` persistence and an interactive 2D K40 laser bed + UART console.

## Credits
**ENNIO SESANA 2026**
