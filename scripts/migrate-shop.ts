import nextEnv from "@next/env";
import mongoose from "mongoose";
import { connectDatabase } from "../src/server/db";
import { ProductModel } from "../src/server/models/Product";
import { legacyProductId, type ProductFields } from "../src/shop/products";

const products = [
  [7, "Maize (Grains)", "maone.jpg", 350, "50kg", "grain", "Yellow"],
  [8, "Maize (Grains)", "corn.jpg", 350, "50kg", "grain", "White"],
  [9, "Soyabean (Grains)", "sog.jpg", 350, "50kg", "grain"],
  [10, "Cowpea (Grains)", "newbeans.jpg", 1000, "50kg", "grain"],
  [11, "Rice (Parboiled)", "rice.jpg", 360, "50kg", "grain"],
  [12, "Groundnut (Grains)", "gnut.jpg", 650, "50kg", "grain"],
  [13, "Compost", "com.jpg", 70, "50kg", "compost"],
  [14, "Crate of Eggs (Unsorted)", "eggs.jpg", 57, "crate", "poultry products"],
  [15, "Spent Layer (For meat)", "sprint.jpg", 80, "bird", "poultry products"],
] as const;

nextEnv.loadEnvConfig(process.cwd());
try {
  const database = await connectDatabase();
  const migrations = database.connection.collection<{
    _id: string;
    completedAt: Date;
  }>("epi_migrations");
  const migration = "legacy-shop-catalog";
  if (await migrations.findOne({ _id: migration })) {
    console.log("The legacy Shop catalog has already been migrated.");
  } else {
    for (const [
      id,
      name,
      filename,
      price,
      unit,
      category,
      color = "",
    ] of products) {
      const product: ProductFields = {
        name,
        image: `/shop/${filename}`,
        description: "",
        price,
        unit,
        category,
        availability: "pre-order",
        crop: "",
        days: "",
        color,
        color2: "",
        potential: "",
      };
      await ProductModel.updateOne(
        { _id: new mongoose.Types.ObjectId(legacyProductId(id)) },
        {
          $setOnInsert: {
            ...product,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        },
        { upsert: true, timestamps: false, runValidators: true },
      );
    }
    await migrations.updateOne(
      { _id: migration },
      { $setOnInsert: { completedAt: new Date() } },
      { upsert: true },
    );
    console.log("The legacy Shop catalog was migrated.");
  }

  const compostMigration = "legacy-shop-compost-category";
  if (!(await migrations.findOne({ _id: compostMigration }))) {
    await ProductModel.updateOne(
      {
        _id: new mongoose.Types.ObjectId(legacyProductId(13)),
        name: "Compost",
        category: "poultry products",
      },
      { $set: { category: "compost" } },
      { runValidators: true },
    );
    await migrations.updateOne(
      { _id: compostMigration },
      { $setOnInsert: { completedAt: new Date() } },
      { upsert: true },
    );
  }
} catch {
  console.error(
    "Shop migration failed. Check server configuration and database connectivity, then retry.",
  );
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
