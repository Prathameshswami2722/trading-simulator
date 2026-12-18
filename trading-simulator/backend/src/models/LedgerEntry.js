import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
  orderId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true, unique: true },
  pair: { type: String, required: true, immutable: true },
  cashDelta: { type: mongoose.Schema.Types.Decimal128, required: true, immutable: true },
  assetDelta: { type: mongoose.Schema.Types.Decimal128, required: true, immutable: true },
  cashAfter: { type: mongoose.Schema.Types.Decimal128, required: true, immutable: true },
  assetAfter: { type: mongoose.Schema.Types.Decimal128, required: true, immutable: true },
  createdAt: { type: Date, default: Date.now, immutable: true },
}, { versionKey: false });

schema.index({ userId: 1, createdAt: -1 });
export default mongoose.model('LedgerEntry', schema);
