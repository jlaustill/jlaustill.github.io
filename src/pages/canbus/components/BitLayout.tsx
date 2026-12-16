import { Box, Tooltip, Typography } from '@mui/material';
import type { ISignal } from '../types';

// Distinct, readable fills for neighbouring signals; repeats after ten.
const COLORS = ['#bbdefb', '#c8e6c9', '#ffe0b2', '#e1bee7', '#b2ebf2', '#f8bbd0', '#dcedc8', '#ffccbc', '#d1c4e9', '#fff9c4'];
const MAX_BYTES = 8;

interface IBitLayoutProps {
  signals: ISignal[];
  lengthBytes: number;
}

// One row per byte, bits 8 to 1 from left to right as J1939 documents draw them.
const BitLayout = ({ signals, lengthBytes }: IBitLayoutProps) => {
  const placed = signals.filter((s) => s.startBit !== undefined && s.bitLength !== undefined);
  const owner = new Map<number, number>();
  placed.forEach((signal, index) => {
    for (let bit = signal.startBit!; bit < signal.startBit! + signal.bitLength!; bit++) {
      if (!owner.has(bit)) owner.set(bit, index);
    }
  });
  const bytes = Array.from({ length: Math.min(lengthBytes, MAX_BYTES) }, (_, byte) => byte);

  return (
    <Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'auto repeat(8, 1fr)', gap: '2px', fontSize: 12 }}>
        <Box />
        {[8, 7, 6, 5, 4, 3, 2, 1].map((bit) => (
          <Box key={bit} sx={{ textAlign: 'center', color: 'text.secondary' }}>
            {bit}
          </Box>
        ))}
        {bytes.map((byte) => [
          <Box key={`label-${byte}`} sx={{ pr: 1, color: 'text.secondary', alignSelf: 'center' }}>
            Byte {byte + 1}
          </Box>,
          ...[7, 6, 5, 4, 3, 2, 1, 0].map((bitInByte) => {
            const index = owner.get(byte * 8 + bitInByte);
            const signal = index === undefined ? undefined : placed[index];
            return (
              <Tooltip key={bitInByte} title={signal ? signal.name : 'Not used'} disableInteractive>
                <Box
                  sx={{
                    height: 22,
                    borderRadius: 0.5,
                    bgcolor: index === undefined ? 'grey.100' : COLORS[index % COLORS.length],
                    textAlign: 'center',
                    lineHeight: '22px',
                    overflow: 'hidden',
                  }}
                >
                  {signal?.spn ?? (index === undefined ? '' : index + 1)}
                </Box>
              </Tooltip>
            );
          }),
        ])}
      </Box>
      {lengthBytes > MAX_BYTES && (
        <Typography variant="caption" color="text.secondary">
          Showing the first {MAX_BYTES} of {lengthBytes} bytes.
        </Typography>
      )}
    </Box>
  );
};

export default BitLayout;
