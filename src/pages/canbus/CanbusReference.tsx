import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Alert,
  Box,
  CircularProgress,
  InputAdornment,
  Link,
  Paper,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import MessageDetail from './components/MessageDetail';
import MessageList from './components/MessageList';
import { messageKey, REPOSITORY_URL } from './format';
import { searchMessages } from './search';
import type { ICanbusData, TStandard } from './types';
import useCanbusData from './useCanbusData';

const STANDARDS: TStandard[] = ['J1939', 'ISOBUS', 'NMEA 2000', 'Other'];
const PAGE_SIZE = 100;

const Reference = ({ data }: { data: ICanbusData }) => {
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const standards = params.getAll('standard');
  const standardsKey = standards.join(',');
  const selectedKey = params.get('pgn') ?? undefined;
  const [shown, setShown] = useState(PAGE_SIZE);

  const results = useMemo(
    () => searchMessages(data.messages, query, standardsKey ? standardsKey.split(',') : []),
    [data, query, standardsKey],
  );
  const selected = useMemo(
    () => (selectedKey ? data.messages.find((m) => messageKey(m) === selectedKey) : undefined),
    [data, selectedKey],
  );

  const update = (changes: Record<string, string | string[] | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [name, value] of Object.entries(changes)) {
      next.delete(name);
      for (const item of [value ?? []].flat()) if (item !== '') next.append(name, item);
    }
    setParams(next, { replace: true });
  };

  return (
    // minWidth 0 on the grid items stops a wide signal table from stretching the page past the screen.
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(300px, 380px) minmax(0, 1fr)' }, gap: 2, alignItems: 'start', '& > *': { minWidth: 0 } }}>
      <Paper variant="outlined" sx={{ p: 1.5, position: { md: 'sticky' }, top: { md: 16 } }}>
        <TextField
          value={query}
          onChange={(event) => {
            setShown(PAGE_SIZE);
            update({ q: event.target.value });
          }}
          placeholder="PGN, SPN, hex, CAN ID or name"
          size="small"
          fullWidth
          autoFocus
          slotProps={{
            htmlInput: { 'aria-label': 'Search messages' },
            input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> },
          }}
        />
        <ToggleButtonGroup
          value={standards}
          onChange={(_event, value: string[]) => update({ standard: value })}
          size="small"
          fullWidth
          sx={{ my: 1 }}
          aria-label="Filter by standard"
        >
          {STANDARDS.map((standard) => (
            <ToggleButton key={standard} value={standard} sx={{ textTransform: 'none' }}>
              {standard}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <Typography variant="caption" color="text.secondary">
          {results.length} of {data.messages.length} messages
        </Typography>
        <Box sx={{ maxHeight: { xs: '45vh', md: 'calc(100vh - 220px)' }, overflow: 'auto', mt: 0.5 }}>
          <MessageList
            results={results}
            shown={shown}
            selectedKey={selectedKey}
            onSelect={(key) => update({ pgn: key })}
            onShowMore={() => setShown((count) => count + PAGE_SIZE)}
          />
        </Box>
      </Paper>
      <Box>
        {selected ? (
          <MessageDetail key={messageKey(selected)} message={selected} lookups={data.lookups} />
        ) : (
          <Paper variant="outlined" sx={{ p: 3, color: 'text.secondary' }}>
            {selectedKey ? `No message ${selectedKey} in the data.` : 'Pick a message to see its signals, bit layout and value tables.'}
          </Paper>
        )}
      </Box>
    </Box>
  );
};

const CanbusReference = () => {
  const state = useCanbusData();
  return (
    <Box sx={{ maxWidth: 1400, mx: 'auto', p: { xs: 1, sm: 2 } }}>
      <Typography variant="h4" component="h1" gutterBottom>
        CAN Bus Reference
      </Typography>
      <Typography sx={{ mb: 2 }} color="text.secondary">
        Message layouts, scaling and value tables for SAE J1939, ISOBUS and NMEA 2000. Search by PGN, SPN, hex PGN, a
        full 29-bit CAN ID or a name, and paste data bytes to decode a frame. The data is open: every message is a JSON
        file you can fix or extend with a{' '}
        <Link href={`${REPOSITORY_URL}/tree/master/data/canbus`} target="_blank" rel="noopener">
          pull request
        </Link>
        .
      </Typography>
      {state.status === 'loading' && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress aria-label="Loading messages" />
        </Box>
      )}
      {state.status === 'error' && <Alert severity="error">Could not load the message data ({state.message}).</Alert>}
      {state.status === 'ready' && <Reference data={state.data} />}
    </Box>
  );
};

export default CanbusReference;
