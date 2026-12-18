import "server-only";
import mongoose, { Schema, type Model } from "mongoose";
import { formatText, formatTitle } from "@/src/lib/text-format";
import {
  maxProductPrice,
  productAvailability,
  productCategories,
  productUnits,
  type Product,
  type ProductFields,
} from "@/src/shop/products";

const specification = { type: String, trim: true, maxlength: 160, default: "" };
const categories = Object.keys(productCategories);
const productSchema = new Schema<ProductFields>(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    image: { type: String, required: true, trim: true, maxlength: 1000 },
    description: { type: String, trim: true, maxlength: 10000, default: "" },
    price: { type: Number, required: true, min: 0.01, max: maxProductPrice },
    category: {
      type: String,
      required: true,
      enum: categories,
    },
    availability: {
      type: String,
      required: true,
      enum: Object.keys(productAvailability),
    },
    unit: { type: String, required: true, enum: productUnits },
    crop: specification,
    days: specification,
    color: specification,
    color2: specification,
    potential: specification,
  },
  { timestamps: true },
);

// Refresh the cached model if Next.js reloads an updated category list.
const cachedProductModel = mongoose.models.EpiProduct as
  Model<ProductFields> | undefined;
const cachedCategories =
  cachedProductModel?.schema.path("category")?.options.enum;
if (
  cachedProductModel &&
  (!Array.isArray(cachedCategories) ||
    cachedCategories.length !== categories.length ||
    categories.some((category) => !cachedCategories.includes(category)))
) {
  mongoose.deleteModel("EpiProduct");
}

export const ProductModel =
  (mongoose.models.EpiProduct as Model<ProductFields> | undefined) ??
  mongoose.model<ProductFields>("EpiProduct", productSchema);

export function serializeProduct({
  _id,
  name,
  image,
  description,
  price,
  category,
  availability,
  unit,
  crop,
  days,
  color,
  color2,
  potential,
}: ProductFields & { _id: mongoose.Types.ObjectId }): Product {
  return {
    id: String(_id),
    name: formatTitle(name),
    image,
    description: formatText(description ?? ""),
    price,
    category,
    availability,
    unit,
    crop,
    days,
    color,
    color2,
    potential,
  };
}
