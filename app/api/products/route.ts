import { connectDatabase } from "@/src/server/db";
import { errorResponse, json } from "@/src/server/http";
import { ProductModel, serializeProduct } from "@/src/server/models/Product";

export const runtime = "nodejs";

export async function GET() {
  try {
    await connectDatabase();
    const products = await ProductModel.find().sort({ _id: 1 }).lean();
    return json({ products: products.map(serializeProduct) });
  } catch (error) {
    return errorResponse(error);
  }
}
