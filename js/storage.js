// ============================================================
// セーブ・ロード・JSONバックアップ管理 (localStorage対応)
// ============================================================

const STORAGE_PREFIX = "nobunaga_pwa_slot_";

export function saveGameSlot(slotId, state) {
  const payload = {
    savedAt: new Date().toLocaleString("ja-JP"),
    year: state.year,
    month: state.month,
    landsCount: Object.values(state.provinces).filter((p) => p.owner === "織田").length,
    state,
  };
  localStorage.setItem(STORAGE_PREFIX + slotId, JSON.stringify(payload));
  return payload;
}

export function loadGameSlot(slotId) {
  const raw = localStorage.getItem(STORAGE_PREFIX + slotId);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function getAllSaveSlots() {
  return ["auto", "1", "2", "3"].map((id) => ({
    id,
    label: id === "auto" ? "オートセーブ" : `セーブデータ ${id}`,
    meta: loadGameSlot(id),
  }));
}

export function exportSaveJson(state) {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `nobunaga_save_${state.year}_${state.month}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
