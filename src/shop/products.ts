export const productCategories = {
  grain: "Grains",
  "poultry products": "Poultry products",
  compost: "Compost",
} as const;

export const productUnits = ["kg", "50kg", "bird", "crate"] as const;

export const productAvailability = {
  "in-stock": "In stock",
  "pre-order": "Pre-order",
  "out-of-stock": "Out of stock",
} as const;

export const productTextFields = [
  ["crop", "Crop"],
  ["days", "Days to maturity"],
  ["color", "Grain colour"],
  ["color2", "Hilum colour"],
  ["potential", "Potential yield"],
] as const;

export const maxProductPrice = 999999.99;
export const catalogUpdatedEvent = "epi-shop-updated";

export type ProductFields = {
  name: string;
  image: string;
  description: string;
  price: number;
  unit: (typeof productUnits)[number];
  category: keyof typeof productCategories;
  availability: keyof typeof productAvailability;
} & Record<(typeof productTextFields)[number][0], string>;

export type Product = ProductFields & { id: string };

export function legacyProductId(id: number) {
  return id >= 7 && id <= 15 && Number.isInteger(id)
    ? id.toString(16).padStart(24, "0")
    : "";
}

export function isProductImage(value: string) {
  if (/^\/(?![\/\\])[^\\\s]*$/.test(value)) return true;
  if (!/^https?:\/\//i.test(value) || /[\\\s]/.test(value)) return false;
  try {
    const url = new URL(value);
    return Boolean(url.hostname && !url.username && !url.password);
  } catch {
    return false;
  }
}
