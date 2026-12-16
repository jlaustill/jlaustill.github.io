import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import CanbusReference from './CanbusReference';
import type { ICanbusData } from './types';

const data: ICanbusData = {
  messages: [
    {
      file: 'j1939/61444.json',
      pgn: 61444,
      name: 'Electronic Engine Controller 1',
      acronym: 'EEC1',
      standards: ['J1939', 'ISOBUS'],
      lengthBytes: 8,
      layout: 'known',
      signals: [
        { spn: 899, name: 'Engine Torque Mode', startBit: 0, bitLength: 4, kind: 'states', states: { 0: 'No request', '1-14': 'Active', 15: 'Not available' } },
        { spn: 190, name: 'Engine Speed', startBit: 24, bitLength: 16, kind: 'scaled', scale: 0.125, offset: 0, unit: 'rpm', min: 0, max: 8031.875, description: 'Crankshaft speed.' },
      ],
    },
    {
      file: 'nmea2000/127488-engine-parameters-rapid-update.json',
      pgn: 127488,
      id: 'engineParametersRapidUpdate',
      name: 'Engine Parameters, Rapid Update',
      standards: ['NMEA 2000'],
      lengthBytes: 8,
      layout: 'known',
      signals: [{ name: 'Instance', startBit: 0, bitLength: 8, lookup: 'ENGINE_INSTANCE' }],
    },
    { file: 'isobus/65000.json', pgn: 65000, name: 'Example Names Only Message', standards: ['ISOBUS'], layout: 'unknown', signals: [{ spn: 1, name: 'Example Signal' }] },
  ],
  lookups: { ENGINE_INSTANCE: { name: 'ENGINE_INSTANCE', kind: 'states', values: { 0: 'Single Engine or Dual Engine Port', 1: 'Dual Engine Starboard' } } },
};

function openPage(path = '/canbus') {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(data) }));
  return render(
    <MemoryRouter initialEntries={[path]}>
      <CanbusReference />
    </MemoryRouter>,
  );
}

describe('CanbusReference', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lists every message once the data loads', async () => {
    openPage();
    expect(await screen.findByText('3 of 3 messages')).toBeInTheDocument();
    expect(screen.getByText('Electronic Engine Controller 1')).toBeInTheDocument();
  });

  it('finds a message by SPN and names the matching signal', async () => {
    const user = userEvent.setup();
    openPage();
    await user.type(await screen.findByRole('textbox', { name: 'Search messages' }), '190');
    expect(screen.getByText('1 of 3 messages')).toBeInTheDocument();
    expect(screen.getByText('SPN 190 Engine Speed')).toBeInTheDocument();
  });

  it('filters by standard', async () => {
    const user = userEvent.setup();
    openPage();
    await user.click(await screen.findByRole('button', { name: 'NMEA 2000' }));
    expect(screen.getByText('1 of 3 messages')).toBeInTheDocument();
    expect(screen.getByText('Engine Parameters, Rapid Update')).toBeInTheDocument();
  });

  it('opens a message, decodes pasted bytes and links to its file for edits', async () => {
    const user = userEvent.setup();
    openPage();
    await user.click(await screen.findByText('Electronic Engine Controller 1'));
    expect(screen.getByRole('heading', { name: 'Electronic Engine Controller 1' })).toBeInTheDocument();
    expect(screen.getByText('61444 (0x0F004)')).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: 'Decode data bytes (hex)' }), 'F0 7D 7D 40 1F 00 F0 7D');
    const speedRow = screen.getByRole('row', { name: /Engine Speed/ });
    expect(within(speedRow).getByText('1000 rpm')).toBeInTheDocument();
    expect(within(screen.getByRole('row', { name: /Engine Torque Mode/ })).getByText('No request')).toBeInTheDocument();

    expect(screen.getByRole('link', { name: /Improve this message on GitHub/ })).toHaveAttribute(
      'href',
      'https://github.com/jlaustill/jlaustill.github.io/edit/master/data/canbus/j1939/61444.json',
    );
  });

  it('shows the description and value table when a signal row is opened', async () => {
    const user = userEvent.setup();
    openPage('/canbus?pgn=61444');
    await user.click(await screen.findByRole('button', { name: 'Show Engine Speed' }));
    expect(screen.getByText('Crankshaft speed.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show Engine Torque Mode' }));
    expect(screen.getByText('1-14')).toBeInTheDocument();
  });

  it('resolves NMEA 2000 lookups by name', async () => {
    const user = userEvent.setup();
    openPage('/canbus?pgn=127488:engineParametersRapidUpdate');
    await user.click(await screen.findByRole('button', { name: 'Show Instance' }));
    expect(screen.getByText('Dual Engine Starboard')).toBeInTheDocument();
  });

  it('asks for contributions on a names-only message and hides the decoder', async () => {
    openPage('/canbus?pgn=65000');
    expect(await screen.findByText(/Only the names of this message and its signals are public so far/)).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Decode data bytes (hex)' })).not.toBeInTheDocument();
  });

  it('says so when the data cannot load', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }));
    render(
      <MemoryRouter initialEntries={['/canbus']}>
        <CanbusReference />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Could not load the message data (HTTP 404).')).toBeInTheDocument();
  });
});
