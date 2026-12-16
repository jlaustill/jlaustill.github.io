import { Button, Chip, List, ListItemButton, ListItemText, Stack, Typography } from '@mui/material';
import { hex, messageKey } from '../format';
import type { ISearchResult } from '../search';

interface IMessageListProps {
  results: ISearchResult[];
  shown: number;
  selectedKey?: string;
  onSelect: (key: string) => void;
  onShowMore: () => void;
}

const MessageList = ({ results, shown, selectedKey, onSelect, onShowMore }: IMessageListProps) => (
  <>
    <List dense disablePadding>
      {results.slice(0, shown).map(({ message, signal }) => {
        const key = messageKey(message);
        return (
          <ListItemButton key={message.file} selected={key === selectedKey} onClick={() => onSelect(key)} divider>
            <ListItemText
              primary={
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <Typography variant="body2" sx={{ fontFamily: 'monospace' }}>
                    {message.pgn} · {hex(message.pgn, 5)}
                  </Typography>
                  {message.acronym && <Typography variant="body2" color="text.secondary">{message.acronym}</Typography>}
                  {message.layout === 'unknown' && <Chip label="names only" size="small" variant="outlined" />}
                </Stack>
              }
              secondary={
                <>
                  {message.name}
                  {signal && (
                    <Typography component="span" variant="caption" sx={{ display: 'block' }}>
                      {signal.spn === undefined ? '' : `SPN ${signal.spn} `}
                      {signal.name}
                    </Typography>
                  )}
                </>
              }
            />
          </ListItemButton>
        );
      })}
    </List>
    {results.length > shown && (
      <Button onClick={onShowMore} fullWidth sx={{ mt: 1 }}>
        Show more ({results.length - shown} left)
      </Button>
    )}
  </>
);

export default MessageList;
