# NMEA 2000 data: canboat attribution

The message layouts, field definitions and lookup tables in this folder come from
[canboat](https://github.com/canboat/canboat) version 6.1.9:

> CANboat version v6.1.9
> (C) 2009-2025, Kees Verruijt, Harlingen, The Netherlands.
> Licensed under the Apache License, Version 2.0.

The full license text is in [LICENSE-canboat.txt](LICENSE-canboat.txt).

Changes from canboat's `canboat.json`:

- Each message is a separate file, named `{pgn}-{name}.json`.
- Field and message descriptions are rewritten.
- Field names and properties are renamed to the format in `../schema/message.schema.json`
  (for example `BitOffset` became `startBit`, `Resolution` became `scale`).
- Lookup tables are separate files in `lookups/`, referenced by name.
