import mongoose, { Schema, Document, Model } from "mongoose";

export interface ICounter extends Document {
  key: string;
  seq: number;
}

const counterSchema = new Schema<ICounter>(
  {
    key: { type: String, required: true, unique: true },
    seq: { type: Number, required: true, default: 0 },
  },
  { timestamps: true }
);

export const Counter: Model<ICounter> =
  mongoose.models.Counter || mongoose.model<ICounter>("Counter", counterSchema);

/**
 * Generates an atomic monotonically increasing number using MongoDB Counter.
 */
export async function getNextSequence(key: string, startFrom = 100): Promise<number> {
  const existing = await Counter.findOne({ key }).lean();
  if (!existing) {
    try {
      await Counter.create({ key, seq: startFrom });
      return startFrom + 1;
    } catch {
      // Concurrent init race — fall through to atomic increment
    }
  }
  const updated = await Counter.findOneAndUpdate(
    { key },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  ).lean();
  return Number(updated?.seq || startFrom + 1);
}
