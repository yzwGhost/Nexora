"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ChangeEvent, type FormEvent } from "react";
import { ArrowUpDown, Check, ChevronLeft, ChevronRight, Download, Heart, ImageIcon, Link2, Maximize2, Plus, Search, Trash2, Upload, X } from "lucide-react";

import { cn } from "@/lib/utils";

type ImageCategory = { color: string; createdAt: string; id: string; name: string; sortOrder: number };
type LibraryImage = {
  categoryId: string | null;
  createdAt: string;
  expiresAt: string;
  favorite: boolean;
  format: string;
  id: string;
  mimeType: string;
  name: string;
  note: string;
  sizeBytes: number;
  updatedAt: string;
  url: string;
};
type LibraryPayload = { categories: ImageCategory[]; images: LibraryImage[] };
type ImageDimensions = { height: number; width: number };
type ImagePatch = Partial<Pick<LibraryImage, "categoryId" | "favorite" | "note">> & { id: string };
type SortMode = "recent" | "name";
type UploadState = { index: number; name: string; progress: number; total: number } | null;

const SUPPORTED_IMAGE_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const IMAGE_MIME_BY_EXTENSION: Record<string, string> = { gif: "image/gif", jpeg: "image/jpeg", jpg: "image/jpeg", png: "image/png", webp: "image/webp" };
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const URL_REFRESH_INTERVAL_MS = 270_000;
const URL_STALE_AFTER_MS = 240_000;

function resolveImageMimeType(file: File) {
  const declared = file.type.toLowerCase();
  if (SUPPORTED_IMAGE_MIME_TYPES.has(declared)) return declared;
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  return IMAGE_MIME_BY_EXTENSION[extension] ?? declared;
}

function formatSize(sizeBytes: number) {
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) return "0 B";
  if (sizeBytes < 1024) return `${Math.round(sizeBytes)} B`;
  if (sizeBytes < 1024 * 1024) return `${(sizeBytes / 1024).toFixed(1)} KB`;
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function formatAdded(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const now = new Date();
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  if (date.toDateString() === now.toDateString()) return `今天 ${time}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return `昨天 ${time}`;
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
}

function formatDimensionLabel(dimensions?: ImageDimensions) {
  return dimensions ? `${dimensions.width} × ${dimensions.height}` : "—";
}

function uploadToKodo(uploadUrl: string, body: FormData, onProgress: (progress: number) => void) {
  return new Promise<{ key?: string }>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", uploadUrl);
    request.responseType = "json";
    request.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) onProgress(Math.max(1, Math.min(99, Math.round((event.loaded / event.total) * 100))));
    });
    request.addEventListener("error", () => reject(new Error("图片上传失败，请检查网络后重试。")));
    request.addEventListener("load", () => {
      if (request.status >= 200 && request.status < 300) resolve((request.response ?? {}) as { key?: string });
      else reject(new Error("存储服务未接受该图片，请重新尝试。"));
    });
    request.send(body);
  });
}

export function ImagesView() {
  const [images, setImages] = useState<LibraryImage[]>([]);
  const [categories, setCategories] = useState<ImageCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortMode>("recent");
  const [dimensions, setDimensions] = useState<Record<string, ImageDimensions>>({});
  const [loadedIds, setLoadedIds] = useState<Record<string, boolean>>({});
  const [activeId, setActiveId] = useState<string | null>(null);
  const [viewerIds, setViewerIds] = useState<string[]>([]);
  const [isZoomed, setIsZoomed] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [toastMessage, setToastMessage] = useState("");
  const [toastVisible, setToastVisible] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [categoryFormError, setCategoryFormError] = useState<string | null>(null);
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploading, setUploading] = useState<UploadState>(null);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBatchDeleteOpen, setIsBatchDeleteOpen] = useState(false);
  const [isBatchDeleting, setIsBatchDeleting] = useState(false);
  const [pickerCategoryId, setPickerCategoryId] = useState<string | null>(null);
  const [pickerQuery, setPickerQuery] = useState("");
  const [pickerSelectedIds, setPickerSelectedIds] = useState<string[]>([]);
  const [isAssigningCategory, setIsAssigningCategory] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const categoryInputRef = useRef<HTMLInputElement>(null);
  const lightboxRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastLoadedAtRef = useRef(0);
  const deepLinkHandledRef = useRef(false);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    setToastVisible(true);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastVisible(false), 2200);
  }, []);

  useEffect(() => () => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
  }, []);

  const loadLibrary = useCallback(async (options?: { silent?: boolean }) => {
    try {
      const response = await fetch("/api/images", { cache: "no-store" });
      const payload = await response.json().catch(() => ({ error: "无法加载图片库" })) as Partial<LibraryPayload> & { error?: string };
      if (!response.ok || !Array.isArray(payload.images) || !Array.isArray(payload.categories)) {
        throw new Error(payload.error ?? "无法加载图片库");
      }
      setImages(payload.images);
      setCategories(payload.categories);
      lastLoadedAtRef.current = Date.now();
      if (!options?.silent && !deepLinkHandledRef.current) {
        deepLinkHandledRef.current = true;
        const linkedId = new URLSearchParams(window.location.search).get("image");
        const target = linkedId ? payload.images.find((image) => image.id === linkedId) : undefined;
        if (target) {
          setViewerIds(payload.images.slice().sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()).map((image) => image.id));
          setActiveId(target.id);
          setNoteDraft(target.note);
          setIsZoomed(false);
        }
      }
    } catch (loadError) {
      if (!options?.silent) setError(loadError instanceof Error ? loadError.message : "无法加载图片库");
    } finally {
      if (!options?.silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    async function loadInitialLibrary() {
      try {
        const response = await fetch("/api/images", { cache: "no-store", signal: controller.signal });
        const payload = await response.json().catch(() => ({ error: "无法加载图片库" })) as Partial<LibraryPayload> & { error?: string };
        if (!response.ok || !Array.isArray(payload.images) || !Array.isArray(payload.categories)) {
          throw new Error(payload.error ?? "无法加载图片库");
        }
        if (cancelled) return;
        setImages(payload.images);
        setCategories(payload.categories);
        lastLoadedAtRef.current = Date.now();
        if (!deepLinkHandledRef.current) {
          deepLinkHandledRef.current = true;
          const linkedId = new URLSearchParams(window.location.search).get("image");
          const target = linkedId ? payload.images.find((image) => image.id === linkedId) : undefined;
          if (target) {
            setViewerIds(payload.images.slice().sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()).map((image) => image.id));
            setActiveId(target.id);
            setNoteDraft(target.note);
            setIsZoomed(false);
          }
        }
      } catch (loadError) {
        if (cancelled || (loadError instanceof DOMException && loadError.name === "AbortError")) return;
        setError(loadError instanceof Error ? loadError.message : "无法加载图片库");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadInitialLibrary();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    const refreshIfStale = () => {
      if (document.visibilityState === "visible" && Date.now() - lastLoadedAtRef.current > URL_STALE_AFTER_MS) {
        void loadLibrary({ silent: true });
      }
    };
    const timer = window.setInterval(refreshIfStale, URL_REFRESH_INTERVAL_MS);
    document.addEventListener("visibilitychange", refreshIfStale);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfStale);
    };
  }, [loadLibrary]);

  const categoriesById = useMemo(() => new Map(categories.map((category) => [category.id, category])), [categories]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const image of images) {
      if (image.categoryId) counts.set(image.categoryId, (counts.get(image.categoryId) ?? 0) + 1);
    }
    return counts;
  }, [images]);

  const filteredImages = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const list = images.filter((image) => {
      const inCategory = filter === "all" || image.categoryId === filter;
      const matchesQuery = !normalizedQuery || image.name.toLowerCase().includes(normalizedQuery);
      return inCategory && matchesQuery;
    });
    return sort === "name"
      ? list.slice().sort((left, right) => left.name.localeCompare(right.name, "zh-Hans-CN"))
      : list.slice().sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime());
  }, [filter, images, query, sort]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const pickerCategoryName = pickerCategoryId ? categoriesById.get(pickerCategoryId)?.name ?? "分类" : "";
  const pickerImages = useMemo(() => {
    const normalizedQuery = pickerQuery.trim().toLowerCase();
    return images.filter((image) => !normalizedQuery || image.name.toLowerCase().includes(normalizedQuery));
  }, [images, pickerQuery]);

  const activeImage = useMemo(() => (activeId ? images.find((image) => image.id === activeId) ?? null : null), [activeId, images]);
  const viewerImages = useMemo(
    () => viewerIds.map((id) => images.find((image) => image.id === id)).filter((image): image is LibraryImage => Boolean(image)),
    [images, viewerIds],
  );
  const activeIndex = activeImage ? viewerImages.findIndex((image) => image.id === activeImage.id) : -1;

  const patchImage = useCallback(async (imageId: string, payload: { categoryId?: string | null; favorite?: boolean; note?: string }) => {
    try {
      const response = await fetch(`/api/images/${imageId}`, {
        body: JSON.stringify(payload),
        headers: { "Content-Type": "application/json" },
        method: "PATCH",
      });
      const data = await response.json().catch(() => ({})) as { error?: string; image?: ImagePatch };
      if (!response.ok || !data.image) throw new Error(data.error ?? "更新失败");
      return data.image;
    } catch (patchError) {
      showToast(patchError instanceof Error ? patchError.message : "更新失败");
      return null;
    }
  }, [showToast]);

  const persistNote = useCallback(async (imageId: string, note: string) => {
    const updated = await patchImage(imageId, { note });
    if (!updated) return;
    setImages((previous) => previous.map((image) => (image.id === imageId ? { ...image, ...updated } : image)));
  }, [patchImage]);

  const openViewer = useCallback((imageId: string) => {
    const ids = filteredImages.map((image) => image.id);
    const target = images.find((image) => image.id === imageId);
    setViewerIds(ids.includes(imageId) ? ids : [imageId]);
    setActiveId(imageId);
    setNoteDraft(target?.note ?? "");
    setIsZoomed(false);
  }, [filteredImages, images]);

  const closeViewer = useCallback(() => {
    if (activeImage && noteDraft !== activeImage.note) void persistNote(activeImage.id, noteDraft);
    setActiveId(null);
    setViewerIds([]);
    setNoteDraft("");
    setIsZoomed(false);
  }, [activeImage, noteDraft, persistNote]);

  const navigateViewer = useCallback((delta: number) => {
    if (!activeImage) return;
    const index = viewerImages.findIndex((image) => image.id === activeImage.id);
    if (index === -1 || viewerImages.length === 0) return;
    if (noteDraft !== activeImage.note) void persistNote(activeImage.id, noteDraft);
    const next = viewerImages[(index + delta + viewerImages.length) % viewerImages.length];
    setActiveId(next.id);
    setNoteDraft(next.note);
    setIsZoomed(false);
  }, [activeImage, noteDraft, persistNote, viewerImages]);

  const closeCategoryModal = useCallback(() => {
    setIsCategoryModalOpen(false);
    setCategoryFormError(null);
  }, []);

  const closePicker = useCallback(() => {
    setPickerCategoryId(null);
    setPickerQuery("");
    setPickerSelectedIds([]);
  }, []);

  useEffect(() => {
    if (!isCategoryModalOpen) return undefined;
    const timer = window.setTimeout(() => categoryInputRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [isCategoryModalOpen]);

  useEffect(() => {
    if (!activeId) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    lightboxRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [activeId]);

  useEffect(() => {
    if (!activeId) return;
    const active = stripRef.current?.querySelector<HTMLElement>(".is-active");
    active?.scrollIntoView({ block: "nearest", inline: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [activeId, viewerIds]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isBatchDeleteOpen) {
        if (event.key === "Escape" && !isBatchDeleting) setIsBatchDeleteOpen(false);
        return;
      }
      if (pickerCategoryId) {
        if (event.key === "Escape" && !isAssigningCategory) closePicker();
        return;
      }
      if (isCategoryModalOpen) {
        if (event.key === "Escape") closeCategoryModal();
        return;
      }
      if (!activeId) {
        if (event.key === "Escape" && isSelectionMode) {
          setSelectedIds([]);
          setIsSelectionMode(false);
          return;
        }
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
          event.preventDefault();
          searchInputRef.current?.focus();
        }
        return;
      }
      if (event.key === "Escape") {
        closeViewer();
        return;
      }
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        const target = event.target as HTMLElement | null;
        if (target && (target.tagName === "TEXTAREA" || target.tagName === "INPUT" || target.isContentEditable)) return;
        event.preventDefault();
        navigateViewer(event.key === "ArrowLeft" ? -1 : 1);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeId, closeCategoryModal, closePicker, closeViewer, isAssigningCategory, isBatchDeleteOpen, isBatchDeleting, isCategoryModalOpen, isSelectionMode, navigateViewer, pickerCategoryId]);

  function handleImageLoad(imageId: string, image: HTMLImageElement) {
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (width > 0 && height > 0) {
      setDimensions((previous) => (previous[imageId] ? previous : { ...previous, [imageId]: { height, width } }));
    }
    setLoadedIds((previous) => (previous[imageId] ? previous : { ...previous, [imageId]: true }));
  }

  async function toggleFavorite(image: LibraryImage) {
    const nextFavorite = !image.favorite;
    setImages((previous) => previous.map((item) => (item.id === image.id ? { ...item, favorite: nextFavorite } : item)));
    const updated = await patchImage(image.id, { favorite: nextFavorite });
    if (!updated) {
      setImages((previous) => previous.map((item) => (item.id === image.id ? { ...item, favorite: !nextFavorite } : item)));
      return;
    }
    setImages((previous) => previous.map((item) => (item.id === image.id ? { ...item, ...updated } : item)));
    showToast(nextFavorite ? "已收藏" : "已取消收藏");
  }

  async function changeCategory(image: LibraryImage, categoryId: string) {
    const updated = await patchImage(image.id, { categoryId });
    if (!updated) return;
    setImages((previous) => previous.map((item) => (item.id === image.id ? { ...item, ...updated } : item)));
    showToast(`已归入「${categoriesById.get(categoryId)?.name ?? "分类"}」`);
  }

  async function deleteActiveImage() {
    const current = activeImage;
    if (!current) return;
    try {
      const response = await fetch(`/api/metadata/documents/${current.id}`, { method: "DELETE" });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "无法移到回收站");
      setActiveId(null);
      setViewerIds([]);
      setNoteDraft("");
      setIsZoomed(false);
      setImages((previous) => previous.filter((image) => image.id !== current.id));
      showToast(`「${current.name}」已移到回收站`);
    } catch (deleteError) {
      showToast(deleteError instanceof Error ? deleteError.message : "无法移到回收站");
    }
  }

  function downloadImage(image: LibraryImage) {
    const anchor = document.createElement("a");
    anchor.href = `/api/documents/${image.id}/download`;
    anchor.download = image.name;
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  async function copyLink(image: LibraryImage) {
    const link = `${window.location.origin}/images?image=${encodeURIComponent(image.id)}`;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(link);
      showToast("链接已复制");
    } catch {
      showToast("无法复制链接");
    }
  }

  async function submitNewCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newCategoryName.trim();
    if (!name || isCreatingCategory) return;
    setIsCreatingCategory(true);
    setCategoryFormError(null);
    try {
      const response = await fetch("/api/images/categories", {
        body: JSON.stringify({ name }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      const data = await response.json().catch(() => ({})) as { category?: ImageCategory; error?: string };
      const created = data.category;
      if (!response.ok || !created) throw new Error(data.error ?? "无法创建分类");
      setCategories((previous) => [...previous, created].sort((left, right) => left.sortOrder - right.sortOrder || left.createdAt.localeCompare(right.createdAt)));
      setNewCategoryName("");
      setCategoryFormError(null);
      setIsCategoryModalOpen(false);
      showToast(`已创建分类「${created.name}」`);
    } catch (createError) {
      setCategoryFormError(createError instanceof Error ? createError.message : "无法创建分类");
    } finally {
      setIsCreatingCategory(false);
    }
  }

  async function uploadImageFile(file: File, position: { index: number; total: number }) {
    const mimeType = resolveImageMimeType(file);
    if (!SUPPORTED_IMAGE_MIME_TYPES.has(mimeType)) throw new Error("仅支持 PNG、JPG、WEBP、GIF 图片");
    if (file.size > MAX_IMAGE_BYTES) throw new Error("单张图片不能超过 20 MB");
    const index = position.index;
    const total = position.total;
    setUploading({ index, name: file.name, progress: 0, total });
    const intentResponse = await fetch("/api/uploads", {
      body: JSON.stringify({ library: "images", mimeType, name: file.name, sizeBytes: file.size }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });
    const intentPayload = await intentResponse.json().catch(() => ({})) as { credential?: { key: string; token: string; uploadUrl: string }; intentId?: string; error?: string };
    if (!intentResponse.ok || !intentPayload.credential || !intentPayload.intentId) throw new Error(intentPayload.error ?? "无法创建上传任务");
    const formData = new FormData();
    formData.append("token", intentPayload.credential.token);
    formData.append("key", intentPayload.credential.key);
    formData.append("file", new File([file], file.name, { type: mimeType }));
    setUploading({ index, name: file.name, progress: 1, total });
    const storageResult = await uploadToKodo(intentPayload.credential.uploadUrl, formData, (progress) => setUploading({ index, name: file.name, progress, total }));
    if (storageResult.key && storageResult.key !== intentPayload.credential.key) throw new Error("存储服务返回了不匹配的文件对象。");
    const completionResponse = await fetch("/api/uploads/complete", {
      body: JSON.stringify({ intentId: intentPayload.intentId, key: intentPayload.credential.key, sizeBytes: file.size }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });
    const completionPayload = await completionResponse.json().catch(() => ({})) as { error?: string };
    if (!completionResponse.ok) throw new Error(completionPayload.error ?? "无法完成上传");
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (files.length === 0 || isUploading) return;
    setIsUploading(true);
    let uploadedCount = 0;
    const failures: string[] = [];
    try {
      for (const [index, file] of files.entries()) {
        try {
          await uploadImageFile(file, { index: index + 1, total: files.length });
          uploadedCount += 1;
        } catch (uploadError) {
          failures.push(`${file.name}：${uploadError instanceof Error ? uploadError.message : "上传失败"}`);
        }
      }
      if (uploadedCount > 0) await loadLibrary({ silent: true });
    } finally {
      setIsUploading(false);
      setUploading(null);
    }
    if (failures.length === 0) {
      showToast(files.length > 1 ? `已上传 ${uploadedCount} 张图片` : `「${files[0].name}」已上传到图片库`);
    } else if (uploadedCount > 0) {
      showToast(`已上传 ${uploadedCount} 张，${failures.length} 张失败：${failures[0]}`);
    } else {
      showToast(failures[0] ?? "图片上传失败，请重试");
    }
  }

  async function addImagesToPickedCategory() {
    const categoryId = pickerCategoryId;
    if (!categoryId || pickerSelectedIds.length === 0) return;
    const targetIds = pickerSelectedIds.filter((imageId) => {
      const image = images.find((item) => item.id === imageId);
      return image && image.categoryId !== categoryId;
    });
    if (targetIds.length === 0) {
      closePicker();
      return;
    }
    setIsAssigningCategory(true);
    try {
      const results = await Promise.allSettled(
        targetIds.map(async (imageId) => {
          const response = await fetch(`/api/images/${imageId}`, {
            body: JSON.stringify({ categoryId }),
            headers: { "Content-Type": "application/json" },
            method: "PATCH",
          });
          const data = await response.json().catch(() => ({})) as { error?: string; image?: ImagePatch };
          if (!response.ok || !data.image) throw new Error(data.error ?? "加入分类失败");
          return data.image;
        }),
      );
      const updated: ImagePatch[] = [];
      for (const result of results) {
        if (result.status === "fulfilled") updated.push(result.value);
      }
      if (updated.length > 0) {
        const updatedById = new Map(updated.map((image) => [image.id, image]));
        setImages((previous) => previous.map((image) => {
          const patch = updatedById.get(image.id);
          return patch ? { ...image, ...patch } : image;
        }));
      }
      const failedCount = targetIds.length - updated.length;
      const categoryName = categoriesById.get(categoryId)?.name ?? "分类";
      if (failedCount === 0) {
        closePicker();
        showToast(updated.length > 1 ? `已将 ${updated.length} 张图片加入「${categoryName}」` : `已加入「${categoryName}」`);
      } else if (updated.length > 0) {
        const succeeded = new Set(updated.map((image) => image.id));
        setPickerSelectedIds((previous) => previous.filter((id) => !succeeded.has(id)));
        showToast(`已加入 ${updated.length} 张，${failedCount} 张失败`);
      } else {
        showToast("加入分类失败，请重试");
      }
    } finally {
      setIsAssigningCategory(false);
    }
  }

  async function deleteSelectedImages() {
    const targetIds = selectedIds.filter((imageId) => images.some((image) => image.id === imageId));
    if (targetIds.length === 0) {
      setIsBatchDeleteOpen(false);
      return;
    }
    setIsBatchDeleting(true);
    try {
      const results = await Promise.allSettled(
        targetIds.map(async (imageId) => {
          const response = await fetch(`/api/metadata/documents/${imageId}`, { method: "DELETE" });
          const data = await response.json().catch(() => ({})) as { error?: string };
          if (!response.ok) throw new Error(data.error ?? "删除失败");
          return imageId;
        }),
      );
      const succeeded: string[] = [];
      results.forEach((result, index) => {
        const imageId = targetIds[index];
        if (result.status === "fulfilled" && imageId) succeeded.push(imageId);
      });
      const failedCount = targetIds.length - succeeded.length;
      if (succeeded.length > 0) {
        const removedIds = new Set(succeeded);
        setImages((previous) => previous.filter((image) => !removedIds.has(image.id)));
        if (activeId && removedIds.has(activeId)) {
          setActiveId(null);
          setViewerIds([]);
        }
        setSelectedIds((previous) => previous.filter((id) => !removedIds.has(id)));
      }
      setIsBatchDeleteOpen(false);
      if (failedCount === 0) {
        setSelectedIds([]);
        setIsSelectionMode(false);
        showToast(`已将 ${succeeded.length} 张图片移到回收站`);
      } else if (succeeded.length > 0) {
        showToast(`已删除 ${succeeded.length} 张，${failedCount} 张失败`);
      } else {
        showToast("批量删除失败，请重试");
      }
    } finally {
      setIsBatchDeleting(false);
    }
  }

  function toggleSelectionMode() {
    if (isSelectionMode) {
      setSelectedIds([]);
      setIsSelectionMode(false);
    } else {
      setIsSelectionMode(true);
    }
  }

  function toggleSelected(imageId: string) {
    setSelectedIds((previous) => (previous.includes(imageId) ? previous.filter((id) => id !== imageId) : [...previous, imageId]));
  }

  function toggleSelectAll() {
    const allIds = filteredImages.map((image) => image.id);
    setSelectedIds((previous) => (allIds.length > 0 && allIds.every((id) => previous.includes(id)) ? [] : allIds));
  }

  function openPicker(categoryId: string) {
    setPickerCategoryId(categoryId);
    setPickerQuery("");
    setPickerSelectedIds([]);
  }

  function togglePickerSelection(imageId: string) {
    setPickerSelectedIds((previous) => (previous.includes(imageId) ? previous.filter((id) => id !== imageId) : [...previous, imageId]));
  }

  function resetFilters() {
    setFilter("all");
    setQuery("");
    setSelectedIds([]);
  }

  function retryLoad() {
    setLoading(true);
    setError(null);
    void loadLibrary();
  }

  function openCategoryModal() {
    setNewCategoryName("");
    setCategoryFormError(null);
    setIsCategoryModalOpen(true);
  }

  return (
    <main className="image-library">
      <div className="library-toolbar">
        <label className="library-glass library-search">
          <Search aria-hidden="true" className="size-[15px]" />
          <input
            aria-label="搜索图片"
            autoComplete="off"
            onChange={(event) => { setQuery(event.currentTarget.value); setSelectedIds([]); }}
            placeholder="搜索图片…"
            ref={searchInputRef}
            type="search"
            value={query}
          />
          <kbd>⌘K</kbd>
        </label>
        <button
          aria-label="切换排序方式"
          className="library-glass library-sort"
          onClick={() => setSort((previous) => (previous === "recent" ? "name" : "recent"))}
          type="button"
        >
          <ArrowUpDown aria-hidden="true" />
          <span>{sort === "recent" ? "最近添加" : "名称 A–Z"}</span>
        </button>
        <button
          className="library-primary"
          disabled={isUploading}
          onClick={() => fileInputRef.current?.click()}
          type="button"
        >
          <Upload aria-hidden="true" />
          {uploading ? `上传中 ${uploading.total > 1 ? `${uploading.index}/${uploading.total} · ` : ""}${uploading.progress}%` : "上传图片"}
        </button>
        <input
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="visually-hidden"
          multiple
          onChange={(event) => void handleFileChange(event)}
          ref={fileInputRef}
          type="file"
        />
      </div>

      <div aria-label="图片分类" className="library-cats" role="tablist">
        <button
          aria-selected={filter === "all"}
          className={cn("library-cat", filter === "all" && "is-active")}
          onClick={() => { setFilter("all"); setSelectedIds([]); }}
          role="tab"
          type="button"
        >
          全部<span className="n">{images.length}</span>
        </button>
        {categories.map((category) => (
          <button
            aria-selected={filter === category.id}
            className={cn("library-cat", filter === category.id && "is-active")}
            key={category.id}
            onClick={() => { setFilter(category.id); setSelectedIds([]); }}
            role="tab"
            style={{ "--dot": category.color } as CSSProperties}
            type="button"
          >
            <span aria-hidden="true" className="dot" />
            {category.name}
            <span className="n">{categoryCounts.get(category.id) ?? 0}</span>
          </button>
        ))}
        <span aria-hidden="true" className="library-cat-divider" />
        <button className="library-cat library-cat-ghost" onClick={openCategoryModal} type="button">
          <Plus aria-hidden="true" className="size-3.5" />
          新建分类
        </button>
        <span aria-hidden="true" className="library-cat-divider" />
        <button aria-pressed={isSelectionMode} className={cn("library-cat library-cat-ghost", isSelectionMode && "is-active")} onClick={toggleSelectionMode} type="button">
          {isSelectionMode ? "完成选择" : "选择图片"}
        </button>
      </div>

      {loading ? (
        <div className="library-status" role="status">正在加载图片库…</div>
      ) : error ? (
        <div className="library-status" role="alert">
          <strong>图片库暂时无法加载</strong>
          <span>{error}</span>
          <button className="library-btn" onClick={retryLoad} type="button">重试</button>
        </div>
      ) : images.length === 0 ? (
        <div className="library-empty">
          <span aria-hidden="true" className="library-empty-icon"><ImageIcon className="size-6" /></span>
          <strong>还没有图片</strong>
          <span>支持一次选择多张图片上传，开始搭建你的图片墙。</span>
          <button className="library-btn primary" disabled={isUploading} onClick={() => fileInputRef.current?.click()} type="button">
            <Upload aria-hidden="true" />上传图片
          </button>
        </div>
      ) : filteredImages.length === 0 && filter === "all" ? (
        <div className="library-empty">
          <strong>这里还没有图片</strong>
          <span>换个分类或搜索词试试，也可以把图片拖到这里上传。</span>
          <button className="library-btn" onClick={resetFilters} type="button">查看全部图片</button>
        </div>
      ) : (
        <>
          <div aria-label="图片瀑布流" className="library-masonry">
            {filter !== "all" && !isSelectionMode ? (
              <button
                aria-label={`向「${categoriesById.get(filter)?.name ?? "分类"}」添加图片`}
                className="library-tile library-tile-add"
                onClick={() => openPicker(filter)}
                type="button"
              >
                <span aria-hidden="true" className="library-tile-add-icon"><Plus /></span>
                <span className="library-tile-add-title">添加图片</span>
              </button>
            ) : null}
            {filteredImages.map((image) => {
            const category = image.categoryId ? categoriesById.get(image.categoryId) : undefined;
            const imageDimensions = dimensions[image.id];
            return (
              <button
                aria-label={isSelectionMode ? `${selectedSet.has(image.id) ? "取消选择" : "选择"} ${image.name}` : `预览 ${image.name}`}
                aria-pressed={isSelectionMode ? selectedSet.has(image.id) : undefined}
                className={cn("library-tile", !loadedIds[image.id] && "is-loading", isSelectionMode && "is-selecting", selectedSet.has(image.id) && "is-selected")}
                key={image.id}
                onClick={() => { if (isSelectionMode) toggleSelected(image.id); else openViewer(image.id); }}
                style={{ aspectRatio: imageDimensions ? `${imageDimensions.width} / ${imageDimensions.height}` : undefined }}
                type="button"
              >
                <span aria-hidden="true" className="library-tile-check">{selectedSet.has(image.id) ? <Check /> : null}</span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img alt={image.name} decoding="async" draggable={false} onLoad={(event) => handleImageLoad(image.id, event.currentTarget)} src={image.url} />
                <span className="library-tile-badge">
                  <span aria-hidden="true" className="dot" style={{ "--dot": category?.color ?? "var(--primary)" } as CSSProperties} />
                  {category?.name ?? "未分类"}
                </span>
                <span aria-hidden="true" className="library-tile-expand"><Maximize2 /></span>
                <span className="library-tile-meta">
                  <span className="nm">{image.name}</span>
                  <span className="sz">{formatSize(image.sizeBytes)}</span>
                </span>
              </button>
            );
          })}
          </div>
          {filteredImages.length === 0 && filter !== "all" && !isSelectionMode ? (
            <div className="library-category-empty">这个分类还没有图片，点击上方「添加图片」从已上传图片中选择。</div>
          ) : null}
        </>
      )}

      {isSelectionMode ? (
        <div aria-label="批量操作" className="library-selection-bar" role="region">
          <span>已选 <strong>{selectedIds.length}</strong> 张</span>
          <button className="library-btn" onClick={toggleSelectAll} type="button">
            {filteredImages.length > 0 && filteredImages.every((image) => selectedSet.has(image.id)) ? "取消全选" : "全选"}
          </button>
          <button className="library-btn danger-solid" disabled={selectedIds.length === 0} onClick={() => setIsBatchDeleteOpen(true)} type="button">
            <Trash2 aria-hidden="true" />移到回收站
          </button>
          <button className="library-btn" onClick={toggleSelectionMode} type="button">取消</button>
        </div>
      ) : null}

      {activeImage ? (
        <div
          aria-label="图片预览"
          aria-modal="true"
          className="library-lightbox is-open"
          ref={lightboxRef}
          role="dialog"
          tabIndex={-1}
        >
          <div className="library-lb-backdrop" onClick={closeViewer} />
          <div className="library-lb-top">
            <div className="library-lb-title">
              <strong>{activeImage.name}</strong>
              <span className="library-lb-pos">{Math.max(0, activeIndex) + 1} / {viewerImages.length}</span>
            </div>
            <div className="library-lb-actions">
              <button
                aria-label={activeImage.favorite ? "取消收藏" : "收藏"}
                aria-pressed={activeImage.favorite}
                className={cn("library-glass library-icon-btn", activeImage.favorite && "is-active")}
                onClick={() => void toggleFavorite(activeImage)}
                type="button"
              >
                <Heart aria-hidden="true" />
              </button>
              <button aria-label="关闭预览" className="library-glass library-icon-btn" onClick={closeViewer} type="button">
                <X aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="library-lb-body">
            <div className={cn("library-lb-stage", isZoomed && "is-zoomed")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt={activeImage.name}
                draggable={false}
                onDoubleClick={() => setIsZoomed((previous) => !previous)}
                onLoad={(event) => handleImageLoad(activeImage.id, event.currentTarget)}
                src={activeImage.url}
              />
              <button aria-label="上一张" className="library-lb-nav prev" disabled={viewerImages.length < 2} onClick={() => navigateViewer(-1)} type="button">
                <ChevronLeft aria-hidden="true" />
              </button>
              <button aria-label="下一张" className="library-lb-nav next" disabled={viewerImages.length < 2} onClick={() => navigateViewer(1)} type="button">
                <ChevronRight aria-hidden="true" />
              </button>
            </div>
            <div aria-label="胶卷缩略图" className="library-lb-strip" ref={stripRef}>
              {viewerImages.map((image) => (
                <button
                  aria-label={`查看 ${image.name}`}
                  className={cn("library-lb-thumb", image.id === activeImage.id && "is-active")}
                  key={image.id}
                  onClick={() => { setActiveId(image.id); setNoteDraft(image.note); setIsZoomed(false); }}
                  type="button"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img alt="" decoding="async" draggable={false} src={image.url} />
                </button>
              ))}
            </div>
          </div>
          <aside aria-label="图片信息" className="library-lb-panel">
            <section>
              <h3 className="library-panel-label">文件信息</h3>
              <dl className="library-meta-list">
                <div className="library-meta-row"><dt>格式</dt><dd>{activeImage.format}</dd></div>
                <div className="library-meta-row"><dt>尺寸</dt><dd>{formatDimensionLabel(dimensions[activeImage.id])}</dd></div>
                <div className="library-meta-row"><dt>大小</dt><dd>{formatSize(activeImage.sizeBytes)}</dd></div>
                <div className="library-meta-row"><dt>添加时间</dt><dd>{formatAdded(activeImage.createdAt)}</dd></div>
              </dl>
            </section>
            <section>
              <h3 className="library-panel-label">所属分类</h3>
              <div aria-label="所属分类" className="library-lb-cats" role="group">
                {categories.length === 0 ? (
                  <span className="library-panel-empty">还没有分类，先新建一个吧。</span>
                ) : categories.map((category) => (
                  <button
                    aria-pressed={activeImage.categoryId === category.id}
                    className={cn("library-lb-cat", activeImage.categoryId === category.id && "is-active")}
                    key={category.id}
                    onClick={() => void changeCategory(activeImage, category.id)}
                    style={{ "--dot": category.color } as CSSProperties}
                    type="button"
                  >
                    <span aria-hidden="true" className="dot" />
                    {category.name}
                  </button>
                ))}
              </div>
            </section>
            <section>
              <h3 className="library-panel-label">备注</h3>
              <textarea
                className="library-note"
                onBlur={() => { if (activeImage.note !== noteDraft) void persistNote(activeImage.id, noteDraft); }}
                onChange={(event) => setNoteDraft(event.currentTarget.value)}
                placeholder="给这张图片写点什么…"
                rows={3}
                value={noteDraft}
              />
            </section>
            <div className="library-lb-spacer" />
            <div className="library-lb-actions-stack">
              <button className="library-btn primary" onClick={() => downloadImage(activeImage)} type="button">
                <Download aria-hidden="true" />下载原图
              </button>
              <div className="library-btn-row">
                <button className="library-btn" onClick={() => void copyLink(activeImage)} type="button">
                  <Link2 aria-hidden="true" />复制链接
                </button>
                <button
                  aria-pressed={activeImage.favorite}
                  className={cn("library-btn", activeImage.favorite && "is-active")}
                  onClick={() => void toggleFavorite(activeImage)}
                  type="button"
                >
                  <Heart aria-hidden="true" />{activeImage.favorite ? "已收藏" : "收藏"}
                </button>
              </div>
              <button className="library-btn danger" onClick={() => void deleteActiveImage()} type="button">
                <Trash2 aria-hidden="true" />移到回收站
              </button>
            </div>
            <div className="library-lb-hint">← → 切换 · 双击放大 · Esc 关闭</div>
          </aside>
        </div>
      ) : null}

      {pickerCategoryId ? (
        <div className="library-modal is-open">
          <div className="library-modal-backdrop" onClick={() => { if (!isAssigningCategory) closePicker(); }} />
          <div aria-labelledby="library-picker-title" aria-modal="true" className="library-modal-card library-picker-card" role="dialog">
            <div className="library-picker-head">
              <h2 id="library-picker-title">选择图片加入「{pickerCategoryName}」</h2>
              <span className="library-picker-count">已选 {pickerSelectedIds.length} 张</span>
            </div>
            <p className="library-picker-desc">从已上传的图片中选择，已在当前分类中的图片不会重复加入。</p>
            <input aria-label="筛选要加入的图片" className="library-input library-picker-search" onChange={(event) => setPickerQuery(event.currentTarget.value)} placeholder="筛选图片…" value={pickerQuery} />
            {pickerImages.length === 0 ? (
              <div className="library-picker-empty">{images.length === 0 ? "还没有上传图片。" : "没有匹配的图片。"}</div>
            ) : (
              <div aria-label="已上传图片" className="library-picker-grid" role="group">
                {pickerImages.map((image) => {
                  const alreadyInCategory = image.categoryId === pickerCategoryId;
                  const picked = pickerSelectedIds.includes(image.id);
                  return (
                    <button
                      aria-label={alreadyInCategory ? `${image.name} 已在当前分类` : picked ? `取消选择 ${image.name}` : `选择 ${image.name}`}
                      aria-pressed={alreadyInCategory || picked}
                      className={cn("library-picker-item", picked && "is-selected", alreadyInCategory && "is-current")}
                      disabled={alreadyInCategory}
                      key={image.id}
                      onClick={() => togglePickerSelection(image.id)}
                      type="button"
                    >
                      <span className="library-picker-thumb">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img alt={image.name} decoding="async" draggable={false} loading="lazy" src={image.url} />
                      </span>
                      <span className="library-picker-name">{image.name}</span>
                      <span aria-hidden="true" className="library-picker-mark">{alreadyInCategory ? "已在此分类" : picked ? <Check /> : null}</span>
                    </button>
                  );
                })}
              </div>
            )}
            <div className="library-modal-actions">
              <button className="library-btn" disabled={isAssigningCategory} onClick={closePicker} type="button">取消</button>
              <button className="library-btn primary" disabled={isAssigningCategory || pickerSelectedIds.length === 0} onClick={() => void addImagesToPickedCategory()} type="button">
                {isAssigningCategory ? "加入中…" : `加入分类（${pickerSelectedIds.length}）`}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {isBatchDeleteOpen ? (
        <div className="library-modal is-open">
          <div className="library-modal-backdrop" onClick={() => { if (!isBatchDeleting) setIsBatchDeleteOpen(false); }} />
          <div aria-labelledby="library-batch-delete-title" aria-modal="true" className="library-modal-card" role="dialog">
            <h2 id="library-batch-delete-title">移到回收站</h2>
            <p>确定将已选的 {selectedIds.length} 张图片移到回收站吗？之后可以在回收站恢复。</p>
            <div className="library-modal-actions">
              <button className="library-btn" disabled={isBatchDeleting} onClick={() => setIsBatchDeleteOpen(false)} type="button">取消</button>
              <button className="library-btn danger-solid" disabled={isBatchDeleting || selectedIds.length === 0} onClick={() => void deleteSelectedImages()} type="button">
                {isBatchDeleting ? "正在删除…" : "移到回收站"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {isCategoryModalOpen ? (
        <div className="library-modal is-open">
          <div className="library-modal-backdrop" onClick={closeCategoryModal} />
          <div aria-labelledby="library-new-category-title" aria-modal="true" className="library-modal-card" role="dialog">
            <h2 id="library-new-category-title">新建分类</h2>
            <p>给分类起个名字，之后可在预览侧栏把图片归入这个分类。</p>
            <form onSubmit={(event) => void submitNewCategory(event)}>
              <input
                aria-label="分类名称"
                autoComplete="off"
                className="library-input"
                maxLength={24}
                onChange={(event) => { setNewCategoryName(event.currentTarget.value); setCategoryFormError(null); }}
                placeholder="例如：旅行、壁纸、工作素材"
                ref={categoryInputRef}
                value={newCategoryName}
              />
              {categoryFormError ? <p className="library-form-error" role="alert">{categoryFormError}</p> : null}
              <div className="library-modal-actions">
                <button className="library-btn" disabled={isCreatingCategory} onClick={closeCategoryModal} type="button">取消</button>
                <button className="library-btn primary" disabled={isCreatingCategory || !newCategoryName.trim()} type="submit">
                  {isCreatingCategory ? "创建中…" : "创建分类"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <div aria-live="polite" className={cn("library-toast", toastVisible && "is-show")} role="status">{toastMessage}</div>
    </main>
  );
}