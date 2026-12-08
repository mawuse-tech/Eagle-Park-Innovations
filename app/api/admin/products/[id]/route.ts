import mongoose from "mongoose";
import { requireAdmin } from "@/src/server/auth";
import { ProductModel, serializeProduct } from "@/src/server/models/Product";
import {
  errorResponse,
  HttpError,
  json,
  readBody,
  requireSameOrigin,
} from "@/src/server/http";
import { productData } from "../utils";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdmin();
    const { id } = await params;
    if (!mongoose.isValidObjectId(id))
      throw new HttpError(404, "Product not found");
    const product = await ProductModel.findByIdAndUpdate(
      id,
      productData(await readBody(request)),
      { new: true, runValidators: true },
    );
    if (!product) throw new HttpError(404, "Product not found");
    return json({ product: serializeProduct(product) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    requireSameOrigin(request);
    await requireAdmin();
    const { id } = await params;
    if (!mongoose.isValidObjectId(id))
      throw new HttpError(404, "Product not found");
    const product = await ProductModel.findByIdAndDelete(id);
    if (!product) throw new HttpError(404, "Product not found");
    return json({ success: true });
  } catch (error) {
    return errorResponse(error);
  }
}
