import { Fragment, useState } from 'react';
import {
  Alert,
  Box,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import type { IDecoded } from '../decode';
import { stateRanges } from '../stateRanges';
import { bytePosition, lengthText, rangeText, scalingText } from '../format';
import type { ILookup, ISignal, TStates } from '../types';

interface ISignalTableProps {
  signals: ISignal[];
  lookups: Record<string, ILookup>;
  decoded?: IDecoded[]; // same order as signals, when the reader has pasted data bytes
}

// Only long tables (canboat's manufacturer list has hundreds of codes) get their own scroll box.
const SCROLL_AFTER_ROWS = 32;

const ValueTable = ({ states, title }: { states: TStates; title?: string }) => (
  <Box sx={{ maxHeight: Object.keys(states).length > SCROLL_AFTER_ROWS ? 480 : undefined, overflow: 'auto', mt: 1 }}>
    {title && <Typography variant="subtitle2">{title}</Typography>}
    <Table size="small">
      <TableBody>
        {stateRanges(states).map(([key]) => (
          <TableRow key={key}>
            <TableCell sx={{ width: 100, fontFamily: 'monospace' }}>{key}</TableCell>
            <TableCell>{states[key]}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </Box>
);

const LookupTable = ({ lookup, dependsOn }: { lookup: ILookup; dependsOn?: string }) => {
  if (lookup.kind !== 'indirect') {
    return <ValueTable states={lookup.values as TStates} title={lookup.kind === 'flags' ? 'Bit flags' : undefined} />;
  }
  return (
    <>
      {Object.entries(lookup.values as Record<string, TStates>).map(([outer, inner]) => (
        <ValueTable key={outer} states={inner} title={`When ${dependsOn ?? 'the selector'} is ${outer}`} />
      ))}
    </>
  );
};

const SignalDetail = ({ signal, lookups }: { signal: ISignal; lookups: Record<string, ILookup> }) => {
  const lookup = signal.lookup ? lookups[signal.lookup] : undefined;
  return (
    <Box sx={{ py: 1 }}>
      {signal.description && <Typography variant="body2">{signal.description}</Typography>}
      {signal.match !== undefined && (
        <Typography variant="body2">
          This message variant has {signal.name} = {signal.match}
          {signal.matchLabel !== undefined ? ` (${signal.matchLabel})` : ''}.
        </Typography>
      )}
      {signal.note && (
        <Alert severity="info" sx={{ mt: 1 }}>
          {signal.note}
        </Alert>
      )}
      {signal.verify && (
        <Alert severity="warning" sx={{ mt: 1 }}>
          Check before relying on this signal: {signal.verify}.
        </Alert>
      )}
      {signal.states && <ValueTable states={signal.states} />}
      {lookup && <LookupTable lookup={lookup} dependsOn={signal.lookupDependsOn} />}
    </Box>
  );
};

function hasDetail(signal: ISignal): boolean {
  return Boolean(signal.description || signal.note || signal.verify || signal.states || signal.lookup || signal.match !== undefined);
}

const SignalTable = ({ signals, lookups, decoded }: ISignalTableProps) => {
  const [open, setOpen] = useState<Set<number>>(new Set());
  const toggle = (index: number) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  const showSpn = signals.some((s) => s.spn !== undefined);
  const columns = 6 + (showSpn ? 1 : 0) + (decoded ? 1 : 0);

  return (
    <Box sx={{ overflowX: 'auto' }}>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell padding="checkbox" />
            {showSpn && <TableCell>SPN</TableCell>}
            <TableCell>Name</TableCell>
            <TableCell>Position</TableCell>
            <TableCell>Length</TableCell>
            <TableCell>Scaling</TableCell>
            <TableCell>Range</TableCell>
            {decoded && <TableCell>Decoded</TableCell>}
          </TableRow>
        </TableHead>
        <TableBody>
          {signals.map((signal, index) => {
            const expandable = hasDetail(signal);
            const isOpen = open.has(index);
            return (
              <Fragment key={`${signal.spn ?? ''}-${signal.name}-${index}`}>
                <TableRow hover={expandable} onClick={expandable ? () => toggle(index) : undefined} sx={{ cursor: expandable ? 'pointer' : 'default', '& > td': { borderBottom: isOpen ? 'none' : undefined } }}>
                  <TableCell padding="checkbox">
                    {expandable && (
                      <IconButton size="small" aria-label={isOpen ? `Hide ${signal.name}` : `Show ${signal.name}`}>
                        {isOpen ? <KeyboardArrowUpIcon fontSize="small" /> : <KeyboardArrowDownIcon fontSize="small" />}
                      </IconButton>
                    )}
                  </TableCell>
                  {showSpn && <TableCell>{signal.spn}</TableCell>}
                  <TableCell>
                    {signal.name}
                    {signal.verify && <WarningAmberIcon color="warning" fontSize="inherit" sx={{ ml: 0.5, verticalAlign: 'middle' }} titleAccess="Check before relying on this signal" />}
                  </TableCell>
                  <TableCell>{signal.startBit === undefined ? '' : bytePosition(signal.startBit)}</TableCell>
                  <TableCell>{signal.bitLength === undefined ? '' : lengthText(signal.bitLength)}</TableCell>
                  <TableCell>{scalingText(signal)}</TableCell>
                  <TableCell>{rangeText(signal)}</TableCell>
                  {decoded && <TableCell sx={{ fontFamily: 'monospace' }}>{decoded[index]?.text}</TableCell>}
                </TableRow>
                {isOpen && (
                  <TableRow>
                    <TableCell colSpan={columns} sx={{ pt: 0 }}>
                      <SignalDetail signal={signal} lookups={lookups} />
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
    </Box>
  );
};

export default SignalTable;
