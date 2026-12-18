import { publicApi } from './api';

export function marketHistory(instrument, params, signal) {
  const path = instrument.id
    ? '/registry/' + encodeURIComponent(instrument.id) + '/bars'
    : '/market/' + encodeURIComponent(instrument.symbol) + '/candles';
  return publicApi.get(path, { params, signal });
}
