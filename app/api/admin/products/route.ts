import { requireAdmin } from "@/src/server/auth";
import { ProductModel, serializeProduct } from "@/src/server/models/Product";
import { errorResponse, json, readBody } from "@/src/server/http";
import { productData } from "./utils";

export const runtime = "nodejs";

export async function GET() {
  try {
    await requireAdmin();
    const products = await ProductModel.find().sort({ _id: -1 }).lean();
    return json({ products: products.map(serializeProduct) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireAdmin();
    const product = await ProductModel.create(
      productData(await readBody(request)),
    );
    return json({ product: serializeProduct(product) }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
