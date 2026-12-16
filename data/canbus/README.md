# CAN bus reference data

These are the message and signal definitions behind the [CAN reference page](https://jlaustill.github.io/canbus).
It covers SAE J1939, ISOBUS (ISO 11783) and NMEA 2000. Each message is a JSON file you can read,
fix or add to with a pull request.

## Layout

| Folder | What it holds | File name |
| --- | --- | --- |
| `j1939/` | J1939 parameter groups (ISOBUS uses many of them too) | `{pgn}.json` |
| `isobus/` | Parameter groups defined by ISO 11783 | `{pgn}.json` |
| `nmea2000/` | NMEA 2000 messages from [canboat](nmea2000/NOTICE.md) | `{pgn}-{name}.json` |
| `nmea2000/lookups/` | Value tables shared by several NMEA 2000 fields | `{NAME}.json` |
| `other/` | Parameter groups from other standards that share the bus (ISO 11992, DIN 4630, ...), tagged `Other` | `{pgn}.json` |
| `schema/` | JSON Schemas for the files above | |

Several NMEA 2000 messages can share one PGN. Manufacturer-specific ones are told apart by a field
with a `match` value, usually the manufacturer code.

## A message file

```json
{
  "$schema": "../schema/message.schema.json",
  "pgn": 65262,
  "name": "Engine Temperature 1",
  "acronym": "ET1",
  "standards": ["J1939"],
  "definedIn": "J1939-71",
  "priority": 6,
  "lengthBytes": 8,
  "rate": "1s",
  "layout": "known",
  "signals": [
    {
      "spn": 110,
      "name": "Engine Coolant Temperature",
      "startBit": 0,
      "bitLength": 8,
      "kind": "scaled",
      "scale": 1,
      "offset": -40,
      "unit": "deg C",
      "min": -40,
      "max": 210,
      "description": "Temperature of the liquid in the engine cooling system."
    }
  ]
}
```

- `startBit` counts from 0 at the first bit of the first data byte, little-endian. J1939 documents
  write positions as `byte.bit` counting from 1, so position `2.1` is `startBit` 8 and `4.5` is 28.
- The engineering value is `raw × scale + offset`.
- `states` maps raw values to meanings. Keys are decimal (`"14"`) or ranges (`"4-13"`).
- `layout` is `known` when every signal has a position, `unknown` when only names are public so far,
  and `multiplexed` when positions depend on a selector value (see the file's `note`).
- `verify` on a signal means an automatic check found a problem with it. Treat that signal with care,
  and send a fix if you can confirm the right value.

The `$schema` line lets editors such as VS Code check the file and suggest field names while you type.

## Contributing

1. Edit or add a file. Keep the format above; the schema lists every allowed field.
2. Run `npm run canbus:check`. It checks every file against the schema, checks that signals fit in
   their message without sharing bits, that value tables fit the field width, and that file names
   match their PGN.
3. Open a pull request. The same check runs there.

The most useful contributions are bit layouts for the `layout: "unknown"` messages, value tables
the data is missing, and corrections to anything marked `verify`.

**Facts only.** Positions, lengths, scaling, ranges, units and value codes are facts, and they are
welcome from any source. Descriptions must be in your own words: do not paste text from a
standard or a vendor document. Leave out pointers into documents a reader cannot see, such as
"see Appendix D" or "Figure 12".

## Sources

- J1939 layouts, scaling and value codes are the facts published in SAE J1939-71. Every description
  and value label is written in our own words.
- ISOBUS parameter group and signal names and layouts follow the public listing at
  [isobus.net](https://www.isobus.net). Descriptions are written in our own words.
- NMEA 2000 definitions come from [canboat](https://github.com/canboat/canboat) (Apache-2.0).
  See [nmea2000/NOTICE.md](nmea2000/NOTICE.md).
