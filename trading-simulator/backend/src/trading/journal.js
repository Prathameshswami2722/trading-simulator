import { decimal } from './money.js';

export const walletAssets = { USDT: 'usdtBalance', BTC: 'btcBalance', ETH: 'ethBalance' };

// MongoDB may return Decimal128 sums in scientific notation, including 0E-8.
export function journalUnits(value) {
  const match = /^(-?)(\d+)(?:\.(\d+))?(?:E([+-]?\d+))?$/i.exec(String(value));
  if (!match) throw new RangeError('Invalid stored decimal');
  const [, sign, whole, fraction = '', exponent = '0'] = match;
  const digits = BigInt(whole + fraction);
  if (digits === 0n) return 0n;
  const shift = Number(exponent) - fraction.length + 8;
  if (Math.abs(shift) > 34) throw new RangeError('Stored decimal exceeds settlement precision');
  const factor = 10n ** BigInt(Math.abs(shift));
  if (shift < 0 && digits % factor) throw new RangeError('Stored decimal exceeds settlement precision');
  return (sign ? -1n : 1n) * (shift < 0 ? digits / factor : digits * factor);
}

export function accountUnits(user, field) {
  return journalUnits(user.settlement?.[field]?.toString() ?? user.wallet[field].toFixed(8));
}

export function postings(changes) {
  return Object.entries(changes).flatMap(([asset, value]) => [
    { account: 'USER', asset, quantity: decimal(value) },
    { account: 'CLEARING', asset, quantity: decimal(-value) },
  ]);
}

export function openingEvent(user) {
  return {
    userId: user.id,
    type: 'OPENING_SNAPSHOT',
    key: 'opening',
    postings: postings(Object.fromEntries(Object.entries(walletAssets).map(([asset, field]) => [asset, accountUnits(user, field)]))),
  };
}

export function reconcile(sums, user) {
  const byAccount = new Map(sums.map(row => [row._id.account + ':' + row._id.asset, row.total.toString()]));
  const assets = Object.entries(walletAssets).map(([asset, field]) => {
    const journal = byAccount.get('USER:' + asset);
    const clearing = byAccount.get('CLEARING:' + asset);
    const projected = decimal(accountUnits(user, field));
    const parse = value => journalUnits(value ?? '0');
    const posted = parse(journal);
    return { asset, journal: decimal(posted), projected, verified: journal != null && posted === journalUnits(projected) && posted + parse(clearing) === 0n };
  });
  return { journalStatus: !sums.length ? 'AWAITING_FIRST_FILL' : assets.every(item => item.verified) ? 'RECONCILED' : 'MISMATCH', assets };
}
