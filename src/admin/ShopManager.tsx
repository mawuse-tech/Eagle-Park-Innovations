"use client";

import Image from "next/image";
import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type SetStateAction,
} from "react";
import { apiRequest } from "@/src/lib/api";
import {
  catalogUpdatedEvent,
  isProductImage,
  maxProductPrice,
  productAvailability,
  productCategories,
  productTextFields,
  productUnits,
  type Product,
  type ProductFields,
} from "@/src/shop/products";
import { confirmAdminDelete, showAdminAlert } from "./alerts";
import ListExpansion, { adminListPreviewSize } from "./ListExpansion";

type ProductForm = Omit<ProductFields, "price"> & { price: string };

const blank: ProductForm = {
  name: "",
  image: "",
  description: "",
  price: "",
  unit: "50kg",
  category: "grain",
  availability: "in-stock",
  crop: "",
  days: "",
  color: "",
  color2: "",
  potential: "",
};

const panel =
  "mb-[22px] overflow-hidden rounded-[11px] border border-[#e3e9e4] bg-white";
const panelHeading = "border-b border-[#edf0ed] px-[22px] py-5 max-[650px]:p-4";
const primary =
  "inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[7px] bg-[#17432e] px-4 text-xs font-bold text-white hover:bg-[#245b3e] disabled:opacity-60";
const secondary =
  "inline-flex min-h-[38px] items-center justify-center rounded-md border border-[#e0e7e1] px-3 text-xs text-[#526257] disabled:opacity-60";
const label = "flex flex-col gap-[7px] text-xs font-bold text-[#4e5b52]";
const input =
  "w-full rounded-md border border-[#e0e7e1] bg-white px-3 py-[11px] text-sm font-normal text-[#26372c] outline-none focus:border-[#6e9d78] focus:shadow-[0_0_0_3px_#70a17b20]";
const listMessage =
  "flex min-h-[150px] flex-col items-center justify-center gap-3 p-4 text-center text-sm text-[#66766b]";

function notifyCatalogChanged() {
  try {
    window.localStorage.setItem(catalogUpdatedEvent, String(Date.now()));
  } catch {
    // The public catalog also refreshes when its tab regains focus.
  }
}

export default function ShopManager({
  products,
  setProducts,
}: {
  products: Product[];
  setProducts: Dispatch<SetStateAction<Product[]>>;
}) {
  const [form, setForm] = useState<ProductForm>(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [showAllProducts, setShowAllProducts] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadVersion, setLoadVersion] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const editor = useRef<HTMLElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const disabled = loading || uploading || saving || Boolean(deleting);

  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<{ products: Product[] }>("/api/admin/products", {
      signal: controller.signal,
    })
      .then(({ products }) => {
        if (!controller.signal.aborted) setProducts(products);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setLoadError(
            error instanceof Error ? error.message : "Could not load products.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [loadVersion, setProducts]);

  function update<K extends keyof ProductForm>(key: K, value: ProductForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function reset() {
    setForm(blank);
    setEditing(null);
  }

  function openEditor(product?: Product) {
    if (product) {
      setForm({ ...product, price: String(product.price) });
      setEditing(product.id);
    } else {
      reset();
    }
    editor.current?.scrollIntoView({ behavior: "smooth" });
    nameInput.current?.focus({ preventScroll: true });
  }

  async function uploadImage(file?: File) {
    if (!file) return;
    setUploading(true);
    try {
      const payload = new FormData();
      payload.append("image", file);
      const { url } = await apiRequest<{ url: string }>(
        "/api/admin/products/upload",
        {
          method: "POST",
          body: payload,
        },
      );
      update("image", url);
      void showAdminAlert(
        "success",
        "Product image uploaded",
        "Save the product to use this image.",
      );
    } catch (error) {
      void showAdminAlert(
        "error",
        "Image upload failed",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setUploading(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const image = form.image.trim();
    if (!form.name.trim() || !isProductImage(image)) {
      void showAdminAlert(
        "error",
        "Check product details",
        "Enter a product name and upload an image or enter a valid image URL.",
      );
      return;
    }
    setSaving(true);
    try {
      const path = editing
        ? `/api/admin/products/${editing}`
        : "/api/admin/products";
      const { product } = await apiRequest<{ product: Product }>(path, {
        method: editing ? "PATCH" : "POST",
        body: JSON.stringify({ ...form, image, price: Number(form.price) }),
      });
      setProducts((current) =>
        editing
          ? current.map((item) => (item.id === editing ? product : item))
          : [product, ...current],
      );
      notifyCatalogChanged();
      reset();
      void showAdminAlert(
        "success",
        editing ? "Product updated" : "Product added",
      );
    } catch (error) {
      void showAdminAlert(
        "error",
        "Could not save product",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function remove(product: Product) {
    setDeleting(product.id);
    try {
      if (!(await confirmAdminDelete(product.name))) return;
      await apiRequest(`/api/admin/products/${product.id}`, {
        method: "DELETE",
      });
      setProducts((current) =>
        current.filter((item) => item.id !== product.id),
      );
      if (editing === product.id) reset();
      notifyCatalogChanged();
      void showAdminAlert("success", "Product deleted");
    } catch (error) {
      void showAdminAlert(
        "error",
        "Could not delete product",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setDeleting(null);
    }
  }

  const image = form.image.trim();
  const visibleProducts = showAllProducts
    ? products
    : products.slice(0, adminListPreviewSize);
  const totals = [
    {
      label: "Total products",
      description: "Across your catalog",
      count: products.length,
    },
    {
      label: "In stock",
      description: "Ready to order",
      count: products.filter((item) => item.availability === "in-stock").length,
    },
    {
      label: "Pre-order",
      description: "Available in advance",
      count: products.filter((item) => item.availability === "pre-order")
        .length,
    },
    {
      label: "Out of stock",
      description: "Currently unavailable",
      count: products.filter((item) => item.availability === "out-of-stock")
        .length,
    },
  ];

  return (
    <>
      <div className="flex items-end justify-between gap-4 py-9 max-[650px]:items-start max-[650px]:pt-[26px] max-[650px]:pb-[18px]">
        <h1 className="font-[inherit] text-[clamp(34px,4vw,46px)] leading-[1.1] tracking-[-.03em] max-[650px]:text-[32px]">
          Shop Management
        </h1>
        <button
          className={`${primary} shrink-0`}
          disabled={disabled}
          onClick={() => openEditor()}
        >
          <i className="ri-add-line" aria-hidden="true" /> New product
        </button>
      </div>

      <div className="mb-[22px] grid grid-cols-4 gap-[14px] max-[1199px]:grid-cols-2 max-[650px]:gap-[7px]">
        {totals.map(({ label, description, count }) => (
          <div
            key={label}
            className="grid grid-cols-[1fr_auto] gap-[7px] rounded-[10px] border border-[#e4eae5] bg-white px-5 py-[18px] max-[650px]:px-[10px] max-[650px]:py-3"
          >
            <small className="text-[10px] font-bold tracking-[.12em] text-[#7a877e] uppercase max-[650px]:text-[8px]">
              {label}
            </small>
            <strong className="col-start-2 row-span-2 self-center font-[inherit] text-[29px] font-bold max-[650px]:text-[23px]">
              {loading || loadError ? "—" : count}
            </strong>
            <span className="text-xs text-[#89938c] max-[650px]:text-[10px]">
              {description}
            </span>
          </div>
        ))}
      </div>

      <section className={panel} aria-labelledby="product-list-title">
        <div className={panelHeading}>
          <h2
            id="product-list-title"
            className="font-[inherit] text-[22px] tracking-[-.02em]"
          >
            Your products
          </h2>
        </div>
        {loading ? (
          <p className={listMessage} role="status">
            Loading products…
          </p>
        ) : loadError ? (
          <div className={listMessage}>
            <p role="alert">{loadError}</p>
            <button
              className={secondary}
              disabled={disabled}
              onClick={() => {
                setLoadError("");
                setLoading(true);
                setLoadVersion((version) => version + 1);
              }}
            >
              Try again
            </button>
          </div>
        ) : products.length ? (
          <div className="overflow-x-auto">
            <table
              id="admin-product-list"
              className="w-full border-collapse text-left"
            >
              <thead>
                <tr className="bg-[#fafbfa] text-[10px] uppercase tracking-[.1em] text-[#66766b] [&>th]:px-5 [&>th]:py-3 max-[650px]:[&>th]:px-3">
                  <th scope="col">Product</th>
                  <th scope="col">Category</th>
                  <th scope="col">Price</th>
                  <th scope="col">Availability</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibleProducts.map((product) => (
                  <tr
                    key={product.id}
                    className="text-xs text-[#59665d] [&>td]:border-t [&>td]:border-[#f0f2f0] [&>td]:px-5 [&>td]:py-3 max-[650px]:[&>td]:px-3"
                  >
                    <td>
                      <div className="flex min-w-36 items-center gap-3">
                        <Image
                          src={product.image}
                          alt=""
                          width={40}
                          height={40}
                          unoptimized
                          className="size-10 shrink-0 rounded-md border border-[#e0e7e1] object-contain"
                        />
                        <strong className="text-[13px] text-[#34483a]">
                          {product.name}
                        </strong>
                      </div>
                    </td>
                    <td>{productCategories[product.category]}</td>
                    <td className="whitespace-nowrap">
                      GH₵{product.price.toFixed(2)} / {product.unit}
                    </td>
                    <td className="whitespace-nowrap">
                      {productAvailability[product.availability]}
                    </td>
                    <td>
                      <div className="flex gap-1 text-base text-[#526257] [&>button]:grid [&>button]:size-8 [&>button]:place-items-center [&>button]:rounded-md [&>button:hover]:bg-[#eff4ef] [&>button:disabled]:opacity-50">
                        <button
                          type="button"
                          disabled={disabled}
                          title="Edit"
                          aria-label={`Edit ${product.name}`}
                          onClick={() => openEditor(product)}
                        >
                          <i className="ri-edit-line" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={disabled}
                          title="Delete"
                          aria-label={`Delete ${product.name}`}
                          onClick={() => void remove(product)}
                        >
                          <i
                            className={
                              deleting === product.id
                                ? "ri-loader-4-line animate-spin"
                                : "ri-delete-bin-line"
                            }
                            aria-hidden="true"
                          />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className={listMessage}>No products added yet.</p>
        )}
        {!loading && !loadError && (
          <ListExpansion
            total={products.length}
            expanded={showAllProducts}
            controls="admin-product-list"
            onToggle={() => setShowAllProducts((current) => !current)}
          />
        )}
      </section>

      <section
        ref={editor}
        className={`${panel} scroll-mt-16`}
        aria-labelledby="product-editor-title"
      >
        <div
          className={`${panelHeading} flex items-center justify-between gap-3`}
        >
          <h2
            id="product-editor-title"
            className="font-[inherit] text-[22px] tracking-[-.02em]"
          >
            {editing ? "Edit product" : "Add a product"}
          </h2>
          {editing && (
            <button className={secondary} disabled={disabled} onClick={reset}>
              Cancel editing
            </button>
          )}
        </div>
        <form className="p-[22px] max-[650px]:p-4" onSubmit={save}>
          <fieldset
            disabled={disabled}
            className="grid min-w-0 grid-cols-2 gap-[17px] max-[650px]:grid-cols-1"
          >
            <legend className="sr-only">Product details</legend>
            <label className={`${label} col-span-full`}>
              Product name
              <input
                ref={nameInput}
                className={input}
                required
                maxLength={160}
                value={form.name}
                onChange={(event) => update("name", event.target.value)}
              />
            </label>
            <label className={label}>
              Category
              <select
                className={input}
                value={form.category}
                onChange={(event) =>
                  update(
                    "category",
                    event.target.value as ProductForm["category"],
                  )
                }
              >
                {Object.entries(productCategories).map(([value, title]) => (
                  <option key={value} value={value}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
            <label className={label}>
              Availability
              <select
                className={input}
                value={form.availability}
                onChange={(event) =>
                  update(
                    "availability",
                    event.target.value as ProductForm["availability"],
                  )
                }
              >
                {Object.entries(productAvailability).map(([value, title]) => (
                  <option key={value} value={value}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
            <label className={label}>
              Price (GH₵)
              <input
                className={input}
                type="number"
                required
                min="0.01"
                max={maxProductPrice}
                step="0.01"
                value={form.price}
                onChange={(event) => update("price", event.target.value)}
              />
            </label>
            <label className={label}>
              Price unit
              <select
                className={input}
                value={form.unit}
                onChange={(event) =>
                  update("unit", event.target.value as ProductForm["unit"])
                }
              >
                {productUnits.map((unit) => (
                  <option key={unit}>{unit}</option>
                ))}
              </select>
            </label>
            <label className={`${label} col-span-full`}>
              Description
              <textarea
                className={input}
                rows={4}
                maxLength={10000}
                value={form.description}
                onChange={(event) => update("description", event.target.value)}
              />
            </label>
            <div className="col-span-full grid gap-2">
              <label className={label}>
                Product image URL
                <input
                  className={input}
                  required
                  maxLength={1000}
                  value={form.image}
                  onChange={(event) => update("image", event.target.value)}
                />
              </label>
              <label className={label}>
                Or upload a product image
                <input
                  className="max-w-full text-xs font-normal file:mr-3 file:rounded-md file:border file:border-[#e0e7e1] file:px-3 file:py-2"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
                  onChange={(event) => {
                    void uploadImage(event.target.files?.[0]);
                    event.currentTarget.value = "";
                  }}
                />
              </label>
              <p className="text-xs text-[#66766b]" role="status">
                {uploading
                  ? "Uploading image…"
                  : "JPEG, PNG, WebP, AVIF or GIF up to 5 MB."}
              </p>
              {isProductImage(image) && (
                <Image
                  src={image}
                  alt="Product image preview"
                  width={240}
                  height={160}
                  unoptimized
                  className="h-36 w-full max-w-60 rounded-md border border-[#e0e7e1] object-contain"
                />
              )}
            </div>
            {productTextFields.map(([key, title]) => (
              <label key={key} className={label}>
                {title} (optional)
                <input
                  className={input}
                  maxLength={160}
                  value={form[key]}
                  onChange={(event) => update(key, event.target.value)}
                />
              </label>
            ))}
          </fieldset>
          <div className="mt-[22px] -mx-[22px] flex justify-end gap-2 border-t border-[#edf0ed] bg-[#fcfdfc] px-[22px] py-[14px] max-[650px]:-mx-4 max-[650px]:px-4">
            <button type="submit" className={primary} disabled={disabled}>
              {saving ? "Saving…" : editing ? "Save changes" : "Save product"}
            </button>
          </div>
        </form>
      </section>
    </>
  );
}
