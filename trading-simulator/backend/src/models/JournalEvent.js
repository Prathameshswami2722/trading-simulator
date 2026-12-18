import mongoose from 'mongoose';

const posting = new mongoose.Schema({
  account: { type: String, enum: ['USER', 'CLEARING'], required: true, immutable: true },
  asset: { type: String, enum: ['USDT', 'BTC', 'ETH'], required: true, immutable: true },
  quantity: { type: mongoose.Schema.Types.Decimal128, required: true, immutable: true },
}, { _id: false });

const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
  key: { type: String, required: true, immutable: true },
  type: { type: String, required: true, immutable: true, enum: ['OPENING_SNAPSHOT', 'PAPER_FILL'] },
  postings: { type: [posting], required: true, immutable: true },
  createdAt: { type: Date, default: Date.now, immutable: true },
}, { versionKey: false });

schema.index({ userId: 1, key: 1 }, { unique: true });
export default mongoose.model('JournalEvent', schema);
