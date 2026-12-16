import { useMemo, useState } from 'react';
import { Alert, Box, Chip, Link, Paper, Stack, TextField, Typography } from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import { decodeSignal, parseHexBytes } from '../decode';
import { editUrl, hex } from '../format';
import type { ILookup, IMessage, TStandard } from '../types';
import BitLayout from './BitLayout';
import SignalTable from './SignalTable';

interface IMessageDetailProps {
  message: IMessage;
  lookups: Record<string, ILookup>;
}

const LAYOUT_TEXT = {
  unknown: 'Only the names of this message and its signals are public so far. If you know the bit layout, please contribute it.',
  multiplexed: 'Signal positions in this message depend on a selector value, so some signals share bits.',
};

const Fact = ({ label, value }: { label: string; value?: string | number }) =>
  value === undefined || value === '' ? null : (
    <Box>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="body2">{value}</Typography>
    </Box>
  );

const MessageDetail = ({ message, lookups }: IMessageDetailProps) => {
  const [bytesText, setBytesText] = useState('');
  const signals = useMemo(() => message.signals ?? [], [message]);
  const bytes = useMemo(() => parseHexBytes(bytesText), [bytesText]);
  const standard: TStandard = message.standards.includes('NMEA 2000') ? 'NMEA 2000' : 'J1939';
  const decoded = useMemo(
    () => (bytes && bytes.length > 0 ? signals.map((s) => decodeSignal(s, bytes, standard, s.lookup ? lookups[s.lookup] : undefined)) : undefined),
    [bytes, signals, standard, lookups],
  );
  const lengthBytes = typeof message.lengthBytes === 'number' ? message.lengthBytes : undefined;
  const placedBits = signals.reduce((end, s) => Math.max(end, (s.startBit ?? 0) + (s.bitLength ?? 0)), 0);
  const layoutBytes = lengthBytes ?? Math.ceil(placedBits / 8);

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline', flexWrap: 'wrap' }}>
        <Typography variant="h5" component="h2">
          {message.name}
        </Typography>
        {message.acronym && <Typography color="text.secondary">{message.acronym}</Typography>}
      </Stack>
      <Stack direction="row" spacing={1} sx={{ my: 1, flexWrap: 'wrap' }}>
        {message.standards.map((s) => (
          <Chip key={s} label={s} size="small" />
        ))}
        {message.layout !== 'known' && <Chip label={`Layout ${message.layout}`} size="small" color="warning" variant="outlined" />}
        {message.fallback && <Chip label="Fallback" size="small" variant="outlined" />}
      </Stack>

      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 1.5, my: 2 }}>
        <Fact label="PGN" value={`${message.pgn} (${hex(message.pgn, 5)})`} />
        <Fact label="Priority" value={message.priority} />
        <Fact label="Length" value={message.lengthBytes === undefined ? undefined : message.lengthBytes === 'variable' ? 'Variable' : `${message.lengthBytes} bytes`} />
        <Fact label="Rate" value={message.rate ?? (message.rateMs === undefined ? undefined : `${message.rateMs} ms`)} />
        <Fact label="Transport" value={message.transport} />
        <Fact label="Defined in" value={message.definedIn} />
      </Box>

      {message.explanation && <Typography variant="body2" sx={{ mb: 1 }}>{message.explanation}</Typography>}
      {message.layout !== 'known' && <Alert severity="warning" sx={{ mb: 1 }}>{LAYOUT_TEXT[message.layout]}</Alert>}
      {message.note && <Alert severity="info" sx={{ mb: 1 }}>{message.note}</Alert>}
      {message.complete === false && (
        <Alert severity="info" sx={{ mb: 1 }}>
          canboat marks this definition as incomplete{message.missing?.length ? ` (not yet confirmed: ${message.missing.join(', ')})` : ''}.
        </Alert>
      )}

      {message.layout !== 'unknown' && placedBits > 0 && (
        <>
          <Typography variant="h6" component="h3" sx={{ mt: 2 }}>
            Bit layout
          </Typography>
          <BitLayout signals={signals} lengthBytes={layoutBytes} />
          <TextField
            label="Decode data bytes (hex)"
            placeholder="F0 7D 7D 40 1F 00 F0 7D"
            value={bytesText}
            onChange={(event) => setBytesText(event.target.value)}
            error={bytes === null}
            helperText={bytes === null ? 'Enter whole bytes as hex, e.g. F0 7D or F07D' : 'Paste the data bytes of a frame to decode every signal'}
            size="small"
            fullWidth
            sx={{ mt: 2, '& input': { fontFamily: 'monospace' } }}
          />
        </>
      )}

      <Typography variant="h6" component="h3" sx={{ mt: 2 }}>
        Signals ({signals.length})
      </Typography>
      <SignalTable signals={signals} lookups={lookups} decoded={decoded} />

      <Link href={editUrl(message)} target="_blank" rel="noopener" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, mt: 2 }}>
        <EditIcon fontSize="small" /> Improve this message on GitHub
      </Link>
    </Paper>
  );
};

export default MessageDetail;
