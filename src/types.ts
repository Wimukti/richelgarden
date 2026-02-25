export type BrandTag = "Richel Garden" | "McFlare" | "Zestora" | string;

export type Buyer = {
  id: string;
  name: string;
  city?: string;
  phone?: string;
  address?: string;
  notes?: string;
  createdAt: number;
};

export type Customer = {
  id: string;
  shopName: string;
  contactName?: string;
  city?: string;
  district?: string;
  phone?: string;
  address?: string;
  notes?: string;
  createdAt: number;
};

export type RawItem = {
  id: string;
  name: string;
  stockQuantity: number; // grams
  imageUrl?: string | null;
  createdAt: number;
};

export type PackagingItem = {
  id: string;
  name: string;
  kind: "packet" | "bottle" | "tin" | "other";
  capacity: number;
  capacityUnit: "g" | "ml";
  stockQuantity: number; // pieces
  imageUrl?: string | null;
  createdAt: number;
};

export type LabelType = "barcode" | "logo" | "sticker";

export type Label = {
  id: string;
  name: string;
  type: LabelType;
  barcodeValue?: string | null; // barcode number/value (only for type === "barcode")
  stockQuantity: number; // pieces in stock
  imageUrl?: string | null;
  createdAt: number;
};

export type Product = {
  id: string;
  name: string;
  brandTag: BrandTag;
  rawItemId: string;
  packagingItemId: string;
  labelIds: string[]; // one or more Label IDs
  stockQuantity: number; // finished packets
  imageUrl?: string | null;
  createdAt: number;
};

export type StockMovementKind = "sale" | "adjustment";

export type StockMovement = {
  id: string;
  kind: StockMovementKind;
  date?: string; // YYYY-MM-DD
  createdAt: number;
  customerId?: string;
  productId?: string;
  quantity: number;
  unitPrice?: number; // price per packet at time of sale
  note?: string;
};
