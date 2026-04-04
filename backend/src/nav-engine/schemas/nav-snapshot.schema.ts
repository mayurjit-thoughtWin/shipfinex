import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

@Schema({ timestamps: true })
export class NavSnapshot extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true })
  totalNav: number;

  @Prop({ type: Object })
  assetPrices: Record<string, number>; // records the prices used to calculate the NAV for traceability
}

export const NavSnapshotSchema = SchemaFactory.createForClass(NavSnapshot);
