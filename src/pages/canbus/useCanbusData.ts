import { useEffect, useState } from 'react';
import type { ICanbusData } from './types';

export type TCanbusDataState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: ICanbusData };

// Loads public/data/canbus.json (built from data/canbus) once the page is in the browser.
function useCanbusData(): TCanbusDataState {
  const [state, setState] = useState<TCanbusDataState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    fetch(`${import.meta.env.BASE_URL}data/canbus.json`)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<ICanbusData>;
      })
      .then((data) => {
        if (!cancelled) setState({ status: 'ready', data });
      })
      .catch((error: Error) => {
        if (!cancelled) setState({ status: 'error', message: error.message });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}

export default useCanbusData;
