import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  _id: String,
  family: { type: String, required: true },
  symbol: { type: String, required: true },
  pair: { type: String, required: true },
  name: { type: String, required: true },
  searchName: String,
  base: String,
  barDataset: String,
  currency: String,
  assetClass: String,
  exchange: String,
  country: String,
  timezone: String,
  session: String,
  source: String,
  tickSize: String,
  quantityStep: String,
  quantityPrecision: Number,
  refreshedAt: { type: Date, required: true },
}, { versionKey: false });
schema.index({ symbol: 1 });
schema.index({ family: 1, symbol: 1 });
schema.index({ searchName: 1 });
schema.index({ refreshedAt: 1 }, { expireAfterSeconds: 14 * 86400 });
export default mongoose.model('Instrument', schema);
