import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type MenuLocation = 'header' | 'footer';
export type MenuTarget = '_self' | '_blank';

export interface INavigationMenu extends Document {
  location: MenuLocation;
  label: string;
  url: string;
  target: MenuTarget;
  order: number;
  parentId: Types.ObjectId | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const navigationMenuSchema = new Schema<INavigationMenu>(
  {
    location: { type: String, enum: ['header', 'footer'], required: true, index: true },
    label: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
    target: { type: String, enum: ['_self', '_blank'], default: '_self' },
    order: { type: Number, default: 0, index: true },
    parentId: { type: Schema.Types.ObjectId, ref: 'NavigationMenu', default: null },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

navigationMenuSchema.index({ location: 1, order: 1 });

export const NavigationMenu = mongoose.model<INavigationMenu>(
  'NavigationMenu',
  navigationMenuSchema
);
export default NavigationMenu;
