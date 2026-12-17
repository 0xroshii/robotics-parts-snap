# Robotics Parts Snap — PCB & Robotics Hardware Lab

An interactive browser game for mastering **86 real-world PCB & robotics hardware components** across **8 progressive workbench levels** — in **English**, **Simplified Chinese (`中文`)**, and **Japanese (`日本語`)**.

## Play Live
- **English (US):** https://0xroshii.github.io/robotics-parts-snap/
- **Simplified Chinese (`中文`):** https://0xroshii.github.io/robotics-parts-snap/?lang=zh-CN
- **Japanese (`日本語`):** https://0xroshii.github.io/robotics-parts-snap/?lang=ja-JP

## Highlights
- **86 real-world hardware photographs** (`384×384` WebP, zero emojis, zero clipart) across 8 progressive workbench levels:
  1. **PCB Passive Basics (12):** resistor, SMD resistor, ceramic capacitor, electrolytic capacitor, inductor, diode, LED, potentiometer, crystal oscillator, fuse, tactile switch, DIP switch
  2. **Semiconductors & Power (12):** MOSFET, BJT transistor, voltage regulator/LDO, buck converter, boost converter, bridge rectifier, op-amp IC, optocoupler, LiPo battery, 18650 cell, BMS board, toggle switch
  3. **Brains, Chips & Modules (12):** microcontroller dev board, single-board computer (SBC), DIP microchip, QFP surface-mount MCU, flash/EEPROM, H-bridge motor driver, stepper driver, Wi-Fi/BLE module, CAN transceiver, logic level shifter, OLED display, ADC module
  4. **Ports, Connectors & Wiring (12):** USB-C port, DC barrel jack, JST connector, XT60 connector, DuPont jumper wires, pin header strip, flat flex/ribbon cable, screw terminal block, breadboard, perfboard, solder joints & PCB vias, heat-shrink tubing
  5. **Robotics Sensors (14):** ultrasonic distance sensor, 2D scanning LiDAR, IMU (gyro/accel), rotary encoder, Hall effect sensor, micro limit switch, IR proximity sensor, photoresistor (LDR), thermistor, load cell, embedded camera module, GPS/GNSS module, Time-of-Flight (ToF) laser sensor, current sensor
  6. **Actuators & Motion (12):** servo motor, brushless DC motor (BLDC), brushed DC gear motor, stepper motor, ESC, linear actuator, solenoid actuator, electromechanical relay, axial cooling fan, piezo buzzer, vibration motor, micro diaphragm pump
  7. **Mechanical & Chassis Hardware (12):** mecanum/omni wheel, timing belt & pulley, spur gear, ball bearing, aluminum T-slot extrusion, hex standoff & spacer, flexible shaft coupler, finned heatsink, thermal pad/paste, electrical slip ring, linear guide rail, mechanical robot gripper
  8. **Full-Robot Boss Rush (all 86):** spaced-repetition workbench challenge prioritizing missed and unmastered components across both hardware boards.
- **Interactive SVG PCB & Autonomous Rover Boards:** 48 clickable hotspots (24 on the Controller PCB + 24 on the Autonomous Rover Chassis) for free exploration on the home screen and masked-designator **Board Spotter** rounds with highlight glow and magic-smoke animations.
- **5 Playable Modes:** Full Shift (Mixed), Definition → Photo, Photo → Name, Bench Scenario, and Board Spotter.
- **Spaced-Repetition & Real EE Debriefs:** Missed parts resurface faster, higher streaks pull visually confusable distractors, and every answer unlocks practical **Spot it by** visual cues and **Watch for** real-world engineering gotchas.
- **Bilingual Tech + Language Learning Mode (`Dual`):** Learn robotics hardware and Chinese or Japanese vocabulary at the same time — keep UI, Settings, definitions, bench scenarios, and EE gotchas in English while pairing every component with **tone-marked Pinyin** (`zh-CN`) or **Hepburn Romaji** (`ja-JP`), toggleable native script (`汉字` / `日本語`), optional **Vocab Challenge** (hide English on quiz cards), and **dual EN + native audio**! Switch to **Full Immersion (`全中文` / `日本語UI`)** anytime with one click.
- **Decoupled i18n Pack Architecture:** `data/components.json` is 100% language-agnostic. Adding another language is drop-in via `data/packs/<lang>.json` with automatic field-by-field fallback to `en-US` and native `speechSynthesis` audio.
- **Controls:** Touch/Mouse + Keyboard (`1`–`6` pick card, `Space` replay audio, `Enter` next part, `Escape` close dialog), Dark ESD Mat & Light Drafting Bench themes, `localStorage` persistence, and Markdown progress export.

## Local Development & Offline Build
```bash
# Serve locally (no build step required)
python -m http.server 8080

# Run the 29 automated engine, curriculum & 3-language parity tests
node --test tests/engine.test.mjs

# Build a single-file, zero-network offline HTML edition (embeds all 86 WebP photos + all 3 packs)
python scripts/build_offline.py
```

## Licenses
- Game code: [MIT License](LICENSE)
- Real-world hardware photography attributions & open licenses: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
