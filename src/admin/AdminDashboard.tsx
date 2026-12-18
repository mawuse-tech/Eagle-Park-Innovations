"use client";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { apiRequest } from "@/src/lib/api";
import { getVideoEmbedUrl } from "@/src/news/video";
import type { Product } from "@/src/shop/products";
import ArticleContentExtras, {
  type ArticleContentBlock,
} from "./ArticleContentExtras";
import EventsManager from "./EventsManager";
import ShopManager from "./ShopManager";
import ListExpansion, { adminListPreviewSize } from "./ListExpansion";
import { confirmAdminDelete, showAdminAlert } from "./alerts";

type Article = {
  _id?: string;
  id?: string;
  title: string;
  slug: string;
  coverImage: string;
  videoUrl: string;
  category: string;
  summary: string;
  content: string;
  contentBlocks: ArticleContentBlock[];
  galleryImages?: string[];
  sections?: { heading: string; content: string }[];
  author: string;
  publishedAt: string | null;
  status: "draft" | "published";
};
const empty: Article = {
  title: "",
  slug: "",
  coverImage: "",
  videoUrl: "",
  category: "",
  summary: "",
  content: "",
  contentBlocks: [],
  author: "",
  publishedAt: new Date().toISOString().slice(0, 10),
  status: "draft",
};
const articleCategoryOptions = [
  "AGRICULTURE",
  "COMPANY NEWS",
  "INSIGHTS",
  "POULTRY",
  "RESOURCES",
  "TRAINING & EVENTS",
];
function getContentBlocks(item: Article): ArticleContentBlock[] {
  if (Array.isArray(item.contentBlocks) && item.contentBlocks.length)
    return item.contentBlocks;
  const images = item.galleryImages || [];
  const sections = item.sections || [];
  return Array.from(
    { length: Math.max(images.length, sections.length) },
    (_, index) => ({
      image: images[index] || item.coverImage || "",
      heading: sections[index]?.heading || "",
      content: sections[index]?.content || "",
    }),
  );
}
const nav = [
  ["news", "News & Resources", "ri-newspaper-line"],
  ["events", "Events & Announcements", "ri-calendar-event-line"],
  ["shop", "Shop Management", "ri-store-2-line"],
  ["settings", "Settings", "ri-settings-3-line"],
];
export default function AdminDashboard({ name }: { name: string }) {
  const [section, setSection] = useState("news");
  const [articles, setArticles] = useState<Article[]>([]);
  const [eventCount, setEventCount] = useState(0);
  const [products, setProducts] = useState<Product[]>([]);
  const isShopOpen = section === "shop";
  const [article, setArticle] = useState<Article>(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All categories");
  const [showAllArticles, setShowAllArticles] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [galleryUploading, setGalleryUploading] = useState(false);
  const [preview, setPreview] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiRequest<{ articles: Article[] }>(
        "/api/admin/articles",
      );
      setArticles(result.articles);
    } catch (e) {
      void showAdminAlert(
        "error",
        "Could not load stories",
        e instanceof Error ? e.message : "Unable to load articles",
      );
    } finally {
      setLoading(false);
    }
  }, []);
  const loadEventCount = useCallback(async () => {
    try {
      const result = await apiRequest<{ events: unknown[] }>(
        "/api/admin/events",
      );
      setEventCount(result.events.length);
    } catch {
      /* The Events section reports its own load errors. */
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    void loadEventCount();
    window.addEventListener("epi-events-updated", loadEventCount);
    return () =>
      window.removeEventListener("epi-events-updated", loadEventCount);
  }, [loadEventCount]);
  useEffect(() => {
    if (isShopOpen) return;
    const controller = new AbortController();
    void apiRequest<{ products: Product[] }>("/api/admin/products", {
      signal: controller.signal,
    })
      .then(({ products }) => {
        if (!controller.signal.aborted) setProducts(products);
      })
      .catch(() => {
        /* Shop Management reports its own load errors. */
      });
    return () => controller.abort();
  }, [isShopOpen]);
  const categories = useMemo(
    () => ["All categories", ...new Set(articles.map((item) => item.category))],
    [articles],
  );
  const editorCategories = useMemo(
    () =>
      [
        ...new Set([
          ...articleCategoryOptions,
          ...articles.map((item) => item.category).filter(Boolean),
        ]),
      ].sort(),
    [articles],
  );
  const shown = articles.filter(
    (item) =>
      (category === "All categories" || item.category === category) &&
      `${item.title} ${item.summary}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const visibleArticles = showAllArticles
    ? shown
    : shown.slice(0, adminListPreviewSize);
  function reset() {
    setArticle({
      ...empty,
      publishedAt: new Date().toISOString().slice(0, 10),
    });
    setEditing(null);
    setPreview(false);
  }
  async function uploadCover(file?: File) {
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append("image", file);
      const result = await apiRequest<{ url: string }>(
        "/api/admin/articles/upload",
        { method: "POST", body: form },
      );
      setArticle((current) => ({ ...current, coverImage: result.url }));
      void showAdminAlert(
        "success",
        "Image uploaded",
        "Save the article to keep this image.",
      );
    } catch (e) {
      void showAdminAlert(
        "error",
        "Image upload failed",
        e instanceof Error ? e.message : "Please try again.",
      );
    } finally {
      setUploading(false);
    }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const intent = (event.nativeEvent as SubmitEvent)
      .submitter as HTMLButtonElement | null;
    const status =
      intent?.value === "publish"
        ? "published"
        : intent?.value === "draft"
          ? "draft"
          : article.status;
    setBusy(true);
    try {
      const payload = {
        ...article,
        status,
        publishedAt: article.publishedAt || new Date().toISOString(),
      };
      if (editing)
        await apiRequest(`/api/admin/articles/${editing}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      else
        await apiRequest("/api/admin/articles", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      void showAdminAlert(
        "success",
        status === "published" ? "Article published" : "Draft saved",
      );
      reset();
      await load();
    } catch (e) {
      void showAdminAlert(
        "error",
        "Could not save article",
        e instanceof Error ? e.message : "Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function remove(item: Article) {
    if (!(await confirmAdminDelete(item.title))) return;
    try {
      await apiRequest(`/api/admin/articles/${item._id || item.id}`, {
        method: "DELETE",
      });
      void showAdminAlert("success", "Article deleted");
      await load();
    } catch (e) {
      void showAdminAlert(
        "error",
        "Delete failed",
        e instanceof Error ? e.message : "Please try again.",
      );
    }
  }
  async function toggle(item: Article) {
    try {
      await apiRequest(`/api/admin/articles/${item._id || item.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          ...item,
          contentBlocks: getContentBlocks(item),
          status: item.status === "published" ? "draft" : "published",
        }),
      });
      void showAdminAlert(
        "success",
        item.status === "published"
          ? "Article unpublished"
          : "Article published",
      );
      await load();
    } catch (e) {
      void showAdminAlert(
        "error",
        "Could not update article",
        e instanceof Error ? e.message : "Please try again.",
      );
    }
  }
  return (
    <div className="min-h-screen grid grid-cols-[248px_minmax(0,1fr)] bg-[#f5f7f6] text-[#1c2b22] max-[900px]:grid-cols-[74px_minmax(0,1fr)] max-[650px]:block">
      <aside className="sticky top-0 flex h-screen flex-col border-r border-[#dfe4e0] bg-[#ecefed] px-4 py-[26px] text-[#344139] max-[900px]:px-[10px] max-[650px]:sticky max-[650px]:z-20 max-[650px]:h-auto max-[650px]:w-full max-[650px]:flex-row max-[650px]:items-center max-[650px]:px-3 max-[650px]:py-2">
        <Link
          href="/"
          className="flex items-center gap-3 px-[10px] pb-8 text-[#24352a] max-[900px]:justify-center max-[900px]:px-0 max-[650px]:p-0"
        >
          <span className="grid size-[38px] shrink-0 place-items-center rounded-[10px] bg-[#dce9de] text-[22px] font-bold text-[#315a3d] max-[650px]:size-[34px]">
            E
          </span>
          <div className="max-[900px]:hidden">
            <strong className="block text-[15px]">Eagle Park</strong>
            <small className="mt-1 block text-[9px] tracking-[.17em] text-[#77847b]">
              ADMIN STUDIO
            </small>
          </div>
        </Link>
        <p className="px-3 text-[10px] font-bold tracking-[.15em] text-[#7c8880] max-[900px]:text-[0px] max-[650px]:hidden">
          WORKSPACE
        </p>
        <nav className="mt-[14px] grid gap-1.5 max-[650px]:mt-0 max-[650px]:ml-auto max-[650px]:flex max-[650px]:gap-0.5">
          {nav.map(([key, label, icon]) => (
            <button
              key={key}
              onClick={() => setSection(key)}
              className={`flex min-h-[46px] items-center gap-3 rounded-lg px-3 text-left text-sm text-[#59665d] hover:bg-[#dce8de] hover:text-[#244b31] max-[900px]:justify-center max-[900px]:px-0 max-[650px]:size-[39px] max-[650px]:min-h-0 max-[650px]:px-0 ${section === key ? "bg-[#dce8de] text-[#244b31] max-[650px]:bg-[#dce8de]" : ""}`}
            >
              <i className={`${icon} text-[17px] max-[900px]:text-[19px]`} />
              {label}
              {key === "news" && (
                <span className="ml-auto grid size-[22px] min-w-[22px] place-items-center rounded-[20px] bg-[#d2e0d5] text-[10px] text-[#34583d] max-[900px]:hidden">
                  {articles.length}
                </span>
              )}
              {key === "events" && (
                <span className="ml-auto grid size-[22px] min-w-[22px] place-items-center rounded-[20px] bg-[#d2e0d5] text-[10px] text-[#34583d] max-[900px]:hidden">
                  {eventCount}
                </span>
              )}
              {key === "shop" && (
                <span className="ml-auto grid size-[22px] min-w-[22px] place-items-center rounded-[20px] bg-[#d2e0d5] text-[10px] text-[#34583d] max-[900px]:hidden">
                  {products.length}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="mt-auto flex items-center gap-2.5 border-t border-[#d5dcd6] px-2 pt-4 max-[900px]:justify-center max-[900px]:px-0 max-[900px]:[&>div:last-child]:hidden max-[650px]:hidden">
          <div className="grid size-[34px] shrink-0 place-items-center rounded-full bg-[#d9e3db] font-bold text-[#31533a]">
            {name.slice(0, 1).toUpperCase()}
          </div>
          <div>
            <strong className="block text-[13px]">{name}</strong>
            <small className="mt-[3px] block text-[11px] text-[#77847b]">
              Administrator
            </small>
          </div>
        </div>
      </aside>
      <main className="min-w-0 px-[clamp(20px,4vw,56px)] pb-[70px] max-[650px]:px-[14px]">
        <header className="flex h-[68px] items-center justify-between border-b border-[#e3e9e4] text-[11px] font-bold tracking-[.1em] text-[#77837a] max-[650px]:h-[52px]">
          <div className="flex items-center gap-2">
            <span className="size-[7px] rounded-full bg-[#54a46c]" /> EPI
            CONTENT STUDIO
          </div>
          <Link
            className="text-xs tracking-normal text-[#386347]"
            href="/news"
            target="_blank"
          >
            View public site <i className="ml-1 ri-arrow-up-right-line" />
          </Link>
        </header>
        {section === "news" ? (
          <>
            <div className="flex items-end justify-between gap-5 py-9 max-[650px]:items-start max-[650px]:pt-[26px] max-[650px]:pb-[18px]">
              <div>
                <p className="eyebrow mb-[9px] text-[11px] max-[650px]:text-[11px]">
                  PUBLISHING WORKSPACE
                </p>
                <h1 className="font-[inherit] text-[clamp(34px,4vw,46px)] leading-[1.1] tracking-[-.03em] max-[650px]:text-[32px]">
                  News &amp; Resources
                </h1>
                <p className="mt-[9px] text-[15px] text-[#748078]">
                  Shape the stories and resources your community sees.
                </p>
              </div>
              <button
                className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-[7px] bg-[#17432e] px-4 text-xs font-bold text-white hover:bg-[#245b3e] max-[650px]:px-[11px] max-[650px]:text-[11px]"
                onClick={() => {
                  reset();
                  document
                    .getElementById("article-editor")
                    ?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                <i className="ri-add-line" /> New article
              </button>
            </div>
            <div className="mb-[22px] grid grid-cols-3 gap-[14px] max-[650px]:gap-[7px]">
              <div className="grid grid-cols-[1fr_auto] gap-[7px] rounded-[10px] border border-[#e4eae5] bg-white px-5 py-[18px] max-[650px]:px-[10px] max-[650px]:py-3">
                <small className="text-[10px] font-bold tracking-[.12em] text-[#7a877e] max-[650px]:text-[8px]">
                  TOTAL STORIES
                </small>
                <strong className="col-start-2 row-span-2 self-center font-[inherit] text-[29px] font-bold max-[650px]:text-[23px]">
                  {articles.length}
                </strong>
                <span className="text-xs text-[#89938c] max-[650px]:text-[10px]">
                  Across your library
                </span>
              </div>
              <div className="grid grid-cols-[1fr_auto] gap-[7px] rounded-[10px] border border-[#e4eae5] bg-white px-5 py-[18px] max-[650px]:px-[10px] max-[650px]:py-3">
                <small className="text-[10px] font-bold tracking-[.12em] text-[#7a877e] max-[650px]:text-[8px]">
                  PUBLISHED
                </small>
                <strong className="col-start-2 row-span-2 self-center font-[inherit] text-[29px] font-bold max-[650px]:text-[23px]">
                  {articles.filter((a) => a.status === "published").length}
                </strong>
                <span className="text-xs text-[#89938c] max-[650px]:text-[10px]">
                  Live on your site
                </span>
              </div>
              <div className="grid grid-cols-[1fr_auto] gap-[7px] rounded-[10px] border border-[#e4eae5] bg-white px-5 py-[18px] max-[650px]:px-[10px] max-[650px]:py-3">
                <small className="text-[10px] font-bold tracking-[.12em] text-[#7a877e] max-[650px]:text-[8px]">
                  DRAFTS
                </small>
                <strong className="col-start-2 row-span-2 self-center font-[inherit] text-[29px] font-bold max-[650px]:text-[23px]">
                  {articles.filter((a) => a.status === "draft").length}
                </strong>
                <span className="text-xs text-[#89938c] max-[650px]:text-[10px]">
                  In your workspace
                </span>
              </div>
            </div>
            <section className="mb-[22px] overflow-hidden rounded-[11px] border border-[#e3e9e4] bg-white">
              <div className="flex items-center justify-between gap-[18px] border-b border-[#edf0ed] px-[22px] py-5 max-[650px]:items-start max-[650px]:flex-col max-[650px]:p-4">
                <div>
                  <h2 className="font-[inherit] text-[22px] tracking-[-.02em]">
                    Your stories
                  </h2>
                  <p className="mt-[5px] text-[13px] text-[#828d85]">
                    Manage, search and publish your content.
                  </p>
                </div>
                <div className="flex gap-2 max-[650px]:w-full">
                  <label className="flex w-[190px] items-center gap-[7px] rounded-md border border-[#e1e7e2] px-[10px] text-[#89938c] max-[650px]:w-auto max-[650px]:flex-1">
                    <i className="ri-search-line" />
                    <input
                      className="min-h-[34px] w-full text-xs outline-none"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search stories"
                    />
                  </label>
                  <select
                    className="min-h-[34px] w-auto rounded-md border border-[#e1e7e2] py-0 pr-[26px] pl-[10px] text-xs text-[#5d6960] max-[650px]:max-w-[145px]"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    {categories.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
              {loading ? (
                <p className="flex min-h-[150px] flex-col items-center justify-center gap-[9px] text-[13px] text-[#8a958d]">
                  Loading your stories…
                </p>
              ) : shown.length ? (
                <div className="overflow-x-auto">
                  <table
                    id="admin-article-list"
                    className="w-full border-collapse text-left"
                  >
                    <thead>
                      <tr>
                        {["ARTICLE", "CATEGORY", "STATUS", "LAST UPDATED"].map(
                          (label) => (
                            <th
                              className="bg-[#fafbfa] px-5 py-3 text-[10px] tracking-[.1em] text-[#8a958d] max-[650px]:px-3"
                              key={label}
                            >
                              {label}
                            </th>
                          ),
                        )}
                        <th className="bg-[#fafbfa] px-5 py-3 text-[10px] tracking-[.1em] text-[#8a958d] max-[650px]:px-3">
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleArticles.map((item) => (
                        <tr
                          className="text-xs text-[#737e75] [&>td]:border-t [&>td]:border-[#f0f2f0] [&>td]:px-5 [&>td]:py-[13px] [&>td]:whitespace-nowrap max-[650px]:[&>td]:px-3"
                          key={item._id || item.id}
                        >
                          <td>
                            <div className="flex min-w-[235px] items-center gap-[11px]">
                              {item.coverImage ? (
                                <img
                                  className="h-[42px] w-12 rounded-[5px] bg-[#eef3ee] object-cover"
                                  src={item.coverImage}
                                  alt=""
                                />
                              ) : (
                                <span className="grid h-[42px] w-12 place-items-center rounded-[5px] bg-[#eef3ee] text-[17px] text-[#79917f]">
                                  <i className="ri-image-line" />
                                </span>
                              )}
                              <div>
                                <strong className="block max-w-[210px] overflow-hidden text-ellipsis text-[13px] text-[#27372d]">
                                  {item.title}
                                </strong>
                                <small className="mt-1 block text-[11px] text-[#929c94]">
                                  {item.author}
                                </small>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className="rounded-[20px] bg-[#f1f5f1] px-2 py-[5px] text-[#667a6a]">
                              {item.category}
                            </span>
                          </td>
                          <td>
                            <span
                              className={`text-[11px] ${item.status === "published" ? "text-[#388255]" : "text-[#a98430]"}`}
                            >
                              {item.status === "published"
                                ? "● Published"
                                : "● Draft"}
                            </span>
                          </td>
                          <td>
                            {item.publishedAt
                              ? new Date(item.publishedAt).toLocaleDateString()
                              : "—"}
                          </td>
                          <td>
                            <div className="flex gap-1">
                              {[
                                [
                                  `ri-edit-line`,
                                  "Edit",
                                  () => {
                                    setArticle({
                                      ...item,
                                      videoUrl: item.videoUrl || "",
                                      contentBlocks: getContentBlocks(item),
                                      publishedAt:
                                        item.publishedAt?.slice(0, 10) || "",
                                    });
                                    setEditing(item._id || item.id || null);
                                    document
                                      .getElementById("article-editor")
                                      ?.scrollIntoView({ behavior: "smooth" });
                                  },
                                ],
                                [
                                  item.status === "published"
                                    ? "ri-eye-off-line"
                                    : "ri-send-plane-line",
                                  item.status === "published"
                                    ? "Unpublish"
                                    : "Publish",
                                  () => void toggle(item),
                                ],
                                [
                                  "ri-delete-bin-line",
                                  "Delete",
                                  () => void remove(item),
                                ],
                              ].map(([icon, title, action]) => (
                                <button
                                  className="grid size-7 place-items-center rounded-[5px] text-[#66766b] hover:bg-[#eff4ef] hover:text-[#17432e]"
                                  key={title as string}
                                  title={title as string}
                                  onClick={action as () => void}
                                >
                                  <i className={icon as string} />
                                </button>
                              ))}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="flex min-h-[150px] flex-col items-center justify-center gap-[9px] text-[13px] text-[#8a958d]">
                  <i className="ri-draft-line text-[25px] text-[#66866e]" />
                  <strong className="font-[inherit] text-xl text-[#34483a]">
                    {articles.length
                      ? "No matching stories"
                      : "Your editorial desk is ready"}
                  </strong>
                  <span>
                    {articles.length
                      ? "Try another search or category."
                      : "Create your first story to share news and resources with your community."}
                  </span>
                </div>
              )}
              {!loading && (
                <ListExpansion
                  total={shown.length}
                  expanded={showAllArticles}
                  controls="admin-article-list"
                  onToggle={() => setShowAllArticles((current) => !current)}
                />
              )}
            </section>
            <section
              id="article-editor"
              className="mb-[22px] overflow-hidden rounded-[11px] border border-[#e3e9e4] bg-white"
            >
              <div className="flex items-center justify-between gap-[18px] border-b border-[#edf0ed] px-[22px] py-5 max-[650px]:items-start max-[650px]:flex-col max-[650px]:p-4">
                <div>
                  <h2 className="font-[inherit] text-[22px] tracking-[-.02em]">
                    {editing ? "Edit article" : "Create an article"}
                  </h2>
                  <p className="mt-[5px] text-[13px] text-[#828d85]">
                    Write a story that informs and inspires.
                  </p>
                </div>
                {editing && (
                  <button
                    className="inline-flex min-h-[38px] items-center justify-center rounded-md border border-[#e0e7e1] px-3 text-xs text-[#526257]"
                    onClick={reset}
                  >
                    Cancel editing
                  </button>
                )}
              </div>
              <form className="p-[22px] max-[650px]:p-4" onSubmit={save}>
                <div className="grid grid-cols-2 gap-[17px] max-[650px]:grid-cols-1 [&>label]:flex [&>label]:flex-col [&>label]:gap-[7px] [&>label]:text-xs [&>label]:font-bold [&>label]:text-[#4e5b52] [&>label>input]:w-full [&>label>input]:rounded-md [&>label>input]:border [&>label>input]:border-[#e0e7e1] [&>label>input]:bg-white [&>label>input]:px-3 [&>label>input]:py-[11px] [&>label>input]:text-sm [&>label>input]:font-normal [&>label>input]:text-[#26372c] [&>label>input]:outline-none [&>label>input:focus]:border-[#6e9d78] [&>label>input:focus]:shadow-[0_0_0_3px_#70a17b20] [&>label>textarea]:w-full [&>label>textarea]:resize-y [&>label>textarea]:rounded-md [&>label>textarea]:border [&>label>textarea]:border-[#e0e7e1] [&>label>textarea]:bg-white [&>label>textarea]:px-3 [&>label>textarea]:py-[11px] [&>label>textarea]:text-sm [&>label>textarea]:font-normal [&>label>textarea]:text-[#26372c] [&>label>textarea]:outline-none [&>label>textarea:focus]:border-[#6e9d78] [&>label>textarea:focus]:shadow-[0_0_0_3px_#70a17b20] [&>label>select]:w-full [&>label>select]:rounded-md [&>label>select]:border [&>label>select]:border-[#e0e7e1] [&>label>select]:bg-white [&>label>select]:px-3 [&>label>select]:py-[11px] [&>label>select]:text-[11px] [&>label>select]:font-normal [&>label>select]:text-[#26372c] [&>label>select]:outline-none [&>label>select:focus]:border-[#6e9d78] [&>label>select:focus]:shadow-[0_0_0_3px_#70a17b20] [&>label>small]:self-end [&>label>small]:font-normal [&>label>small]:text-[#909b92]">
                  <label>
                    Title
                    <input
                      required
                      maxLength={160}
                      value={article.title}
                      onChange={(e) =>
                        setArticle({ ...article, title: e.target.value })
                      }
                      placeholder="Give your story a clear title"
                    />
                  </label>
                  <label>
                    Category
                    <select
                      required
                      value={article.category}
                      onChange={(e) =>
                        setArticle({ ...article, category: e.target.value })
                      }
                    >
                      <option value="">Choose a category</option>
                      {editorCategories.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="col-span-full flex flex-col gap-2 text-xs font-bold text-[#4e5b52]">
                    <label>Cover image</label>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <label
                        htmlFor="cover-image-file"
                        className="relative inline-flex min-h-[38px] cursor-pointer items-center justify-center overflow-hidden rounded-md border border-[#e0e7e1] px-3 text-xs text-[#526257]"
                      >
                        {uploading
                          ? "Uploading…"
                          : article.coverImage
                            ? "Replace cover image"
                            : "Choose cover image"}
                      </label>
                      <input
                        className="sr-only"
                        id="cover-image-file"
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
                        disabled={uploading}
                        onChange={(e) => {
                          void uploadCover(e.target.files?.[0]);
                          e.currentTarget.value = "";
                        }}
                      />
                      <small className="text-[11px] font-normal text-[#829087]">
                        JPEG, PNG, WebP, AVIF or GIF · up to 5 MB
                      </small>
                    </div>
                    {article.coverImage && (
                      <img
                        className="max-h-[180px] max-w-[280px] rounded-[7px] border border-[#e0e7e1] object-cover"
                        src={article.coverImage}
                        alt="Cover image preview"
                      />
                    )}
                  </div>
                  <label className="col-span-full">
                    Video link
                    <input
                      type="url"
                      value={article.videoUrl || ""}
                      onChange={(e) =>
                        setArticle({ ...article, videoUrl: e.target.value })
                      }
                      placeholder="Paste a YouTube or Vimeo link"
                    />
                    <small>
                      Optional · YouTube and Vimeo links are supported
                    </small>
                  </label>
                  <label className="col-span-full">
                    Summary
                    <textarea
                      required
                      maxLength={360}
                      rows={3}
                      value={article.summary}
                      onChange={(e) =>
                        setArticle({ ...article, summary: e.target.value })
                      }
                      placeholder="A short introduction for article cards"
                    />
                    <small>{article.summary.length}/360</small>
                  </label>
                  <label>
                    Author
                    <input
                      required
                      value={article.author}
                      onChange={(e) =>
                        setArticle({ ...article, author: e.target.value })
                      }
                      placeholder="Author name"
                    />
                  </label>
                  <label>
                    Publication date
                    <input
                      type="date"
                      value={article.publishedAt || ""}
                      onChange={(e) =>
                        setArticle({ ...article, publishedAt: e.target.value })
                      }
                    />
                  </label>
                  <label className="col-span-full">
                    Content
                    <textarea
                      required
                      rows={10}
                      value={article.content}
                      onChange={(e) =>
                        setArticle({ ...article, content: e.target.value })
                      }
                      placeholder="Write your article. Separate paragraphs with a blank line."
                    />
                  </label>
                  <ArticleContentExtras
                    blocks={article.contentBlocks || []}
                    onBlocksChange={(contentBlocks) =>
                      setArticle((current) => ({ ...current, contentBlocks }))
                    }
                    onUploadingChange={setGalleryUploading}
                  />
                </div>
                {preview && (
                  <div className="mt-5 rounded-lg border border-dashed border-[#ced9d0] bg-[#f9fbf9] p-5">
                    <small className="text-[10px] tracking-[.1em] text-[#7d8b80]">
                      ARTICLE PREVIEW
                    </small>
                    {article.coverImage && (
                      <img
                        className="my-3 block max-h-[240px] w-full rounded-md object-cover"
                        src={article.coverImage}
                        alt=""
                      />
                    )}
                    <p className="eyebrow">{article.category || "Category"}</p>
                    <h2 className="font-[inherit] text-[30px]">
                      {article.title || "Your article title"}
                    </h2>
                    <p>{article.summary || "Your summary will appear here."}</p>
                    <div className="mt-4 whitespace-pre-wrap text-[15px]">
                      {article.content ||
                        "Your article content will appear here."}
                    </div>
                    {article.contentBlocks?.map((block, index) => (
                      <section key={index}>
                        {block.image && (
                          <img src={block.image} alt={`Section ${index + 1}`} />
                        )}
                        <h3>{block.heading}</h3>
                        <p>{block.content}</p>
                      </section>
                    ))}
                    {getVideoEmbedUrl(article.videoUrl) && (
                      <iframe
                        className="admin-video-preview"
                        src={getVideoEmbedUrl(article.videoUrl) || undefined}
                        title="Article video preview"
                        loading="lazy"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                      />
                    )}
                  </div>
                )}
                <div className="mt-[22px] -mx-[22px] flex items-center justify-between gap-4 border-t border-[#edf0ed] bg-[#fcfdfc] px-[22px] py-[14px] max-[650px]:-mx-4 max-[650px]:items-start max-[650px]:flex-col max-[650px]:px-4">
                  <span className="text-[11px] text-[#8b958e]">
                    Saved stories are stored securely in your content library.
                  </span>
                  <div className="flex flex-wrap justify-end gap-2 max-[650px]:w-full">
                    <button
                      type="button"
                      className="inline-flex min-h-[38px] items-center justify-center rounded-md border border-[#e0e7e1] px-3 text-xs text-[#526257]"
                      onClick={() => setPreview(!preview)}
                    >
                      <i className="ri-eye-line" />{" "}
                      {preview ? "Hide preview" : "Preview"}
                    </button>
                    <button
                      type="submit"
                      name="intent"
                      value="draft"
                      className="inline-flex min-h-[38px] items-center justify-center rounded-md border border-[#e0e7e1] px-3 text-xs text-[#526257]"
                      disabled={busy || uploading || galleryUploading}
                    >
                      Save as draft
                    </button>
                    <button
                      type="submit"
                      name="intent"
                      value="publish"
                      className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[7px] bg-[#17432e] px-4 text-xs font-bold text-white hover:bg-[#245b3e] disabled:cursor-wait disabled:opacity-60 max-[650px]:flex-1"
                      disabled={busy || uploading || galleryUploading}
                    >
                      {busy ? "Saving…" : "Publish article"}
                    </button>
                  </div>
                </div>
              </form>
            </section>
          </>
        ) : section === "events" ? (
          <EventsManager />
        ) : section === "shop" ? (
          <ShopManager products={products} setProducts={setProducts} />
        ) : (
          <div className="flex items-end justify-between gap-5 py-9 max-[650px]:items-start max-[650px]:pt-[26px] max-[650px]:pb-[18px]">
            <div>
              <p className="eyebrow mb-[9px] text-[11px]">WORKSPACE</p>
              <h1 className="font-[inherit] text-[clamp(34px,4vw,46px)] leading-[1.1] tracking-[-.03em] max-[650px]:text-[32px]">
                Settings
              </h1>
              <p className="mt-[9px] text-[15px] text-[#748078]">
                Manage your profile and account preferences.
              </p>
            </div>
            <section className="mt-6 max-w-[620px] p-11 text-center max-[650px]:px-[18px] max-[650px]:py-7">
              <i
                className="ri-settings-3-line text-[40px] text-[#386347]"
              />
              <h2 className="mt-[15px] font-[inherit] text-[26px]">
                Account settings are coming soon
              </h2>
              <p className="mt-[10px] text-sm text-[#7b867e]">
                Profile updates, password changes and account preferences will live here.
              </p>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
