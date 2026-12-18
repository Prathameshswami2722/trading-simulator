const scale = 100_000_000n;

export function units(value) {
  const match = /^(\d{1,16})(?:\.(\d{1,8}))?$/.exec(String(value));
  if (!match) throw new RangeError('Expected a decimal with up to eight fractional digits');
  return BigInt(match[1]) * scale + BigInt((match[2] || '').padEnd(8, '0'));
}

export function decimal(value) {
  const absolute = value < 0n ? -value : value;
  return (value < 0n ? '-' : '') + absolute / scale + '.' + String(absolute % scale).padStart(8, '0');
}

export function settle(cash, asset, quantity, price, side) {
  const notional = quantity * price / scale;
  if (quantity <= 0n || price <= 0n || notional <= 0n) throw new RangeError('Order value is below settlement precision');
  const buy = side === 'BUY';
  const cashDelta = buy ? -notional : notional;
  const assetDelta = buy ? quantity : -quantity;
  if (cash + cashDelta < 0n || asset + assetDelta < 0n) throw new RangeError('Insufficient available balance');
  return { cashDelta, assetDelta, cashAfter: cash + cashDelta, assetAfter: asset + assetDelta };
}
