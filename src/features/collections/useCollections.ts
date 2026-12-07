import { useCallback, useEffect, useMemo, useState } from "react";
import { useDbSubscription } from "../../db/events";
import {
  createCollection,
  getCollections,
  softDeleteCollection,
  updateCollection,
} from "../../db/repositories/collectionsRepo";
import type { Collection } from "../../db/types";

export const COLLECTION_INK_COLORS = [
  { name: "Fountain Navy", hex: "#2B4C7E" },
  { name: "Forest Ink", hex: "#2F6F4E" },
  { name: "Terracotta", hex: "#B84A39" },
  { name: "Sepia Amber", hex: "#8A6438" },
  { name: "Plum Slate", hex: "#644A75" },
  { name: "Warm Graphite", hex: "#5E584F" },
] as const;

export function useCollections() {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);

  const loadCollections = useCallback(async () => {
    try {
      const rows = await getCollections(true);
      setCollections(rows);
    } catch (err) {
      console.error("Failed to load collections:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCollections();
  }, [loadCollections]);

  useDbSubscription(["collections"], () => {
    void loadCollections();
  });

  const activeCollections = useMemo(
    () => collections.filter((c) => c.archived === 0),
    [collections]
  );

  const collectionsById = useMemo(() => {
    const map = new Map<string, Collection>();
    for (const c of collections) {
      map.set(c.id, c);
    }
    return map;
  }, [collections]);

  const addCollection = useCallback(async (name: string, color: string) => {
    if (!name.trim()) return null;
    const created = await createCollection({ name, color });
    await loadCollections();
    return created;
  }, [loadCollections]);

  const renameOrRecolorCollection = useCallback(
    async (id: string, patch: { name?: string; color?: string; archived?: number }) => {
      await updateCollection(id, patch);
      await loadCollections();
    },
    [loadCollections]
  );

  const deleteCollection = useCallback(
    async (id: string) => {
      await softDeleteCollection(id);
      await loadCollections();
    },
    [loadCollections]
  );

  return {
    collections,
    activeCollections,
    collectionsById,
    loading,
    addCollection,
    renameOrRecolorCollection,
    deleteCollection,
  };
}
