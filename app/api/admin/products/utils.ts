import { HttpError } from "@/src/server/http";
import { formatText, formatTitle } from "@/src/lib/text-format";
import {
  isProductImage,
  maxProductPrice,
  productAvailability,
  productCategories,
  productTextFields,
  productUnits,
  type ProductFields,
} from "@/src/shop/products";

export function productData(body: Record<string, unknown>): ProductFields {
  function readText(
    key: string,
    label: string,
    max: number,
    required = false,
    format = (text: string) => text.trim(),
  ) {
    const value = body[key];
    if (value === undefined && !required) return "";
    if (typeof value !== "string" || (required && !value.trim()))
      throw new HttpError(400, `Enter a valid ${label}.`);
    const formatted = format(value);
    if (formatted.length > max)
      throw new HttpError(400, `${label} must be ${max} characters or fewer.`);
    return formatted;
  }

  const name = readText("name", "product name", 160, true, formatTitle);
  const image = readText("image", "product image URL", 1000, true);
  if (!isProductImage(image))
    throw new HttpError(400, "Use an HTTP(S) image URL or a site image path.");
  const description = readText(
    "description",
    "description",
    10000,
    false,
    formatText,
  );
  const { price, unit, category, availability } = body;
  if (
    typeof price !== "number" ||
    !Number.isFinite(price) ||
    price < 0.01 ||
    price > maxProductPrice ||
    Number(price.toFixed(2)) !== price
  )
    throw new HttpError(
      400,
      `Enter a price from GH₵0.01 to GH₵${maxProductPrice} with up to two decimal places.`,
    );
  if (!productUnits.some((option) => option === unit))
    throw new HttpError(400, "Select a valid price unit.");
  if (
    typeof category !== "string" ||
    !Object.hasOwn(productCategories, category)
  )
    throw new HttpError(400, "Select a valid category.");
  if (
    typeof availability !== "string" ||
    !Object.hasOwn(productAvailability, availability)
  )
    throw new HttpError(400, "Select a valid availability.");

  const specifications = Object.fromEntries(
    productTextFields.map(([key, label]) => [key, readText(key, label, 160)]),
  ) as Pick<ProductFields, (typeof productTextFields)[number][0]>;

  return {
    name,
    image,
    description,
    price,
    unit: unit as ProductFields["unit"],
    category: category as ProductFields["category"],
    availability: availability as ProductFields["availability"],
    ...specifications,
  };
}
