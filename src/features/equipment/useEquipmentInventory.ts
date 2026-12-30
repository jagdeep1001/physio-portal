import { useState, type FormEvent } from 'react';
import type { Clinic, Equipment, EquipmentCategory, EquipmentCondition } from '../../types';
import { emptyEquipment, equipmentTotalValue, isLowStockEquipment, normalizeEquipment, normalizeEquipmentInput } from './equipment';

export function useEquipmentInventory({ clinics, equipment, onUpdateEquipment, onAddEquipment }: {
  clinics: Clinic[];
  equipment: Equipment[];
  onUpdateEquipment: (e: Equipment) => void | Promise<void>;
  onAddEquipment: (e: Omit<Equipment, "id">) => void | Promise<void>;
}) {
  const [eqModal, setEqModal] = useState(false);

  const [eqEditing, setEqEditing] = useState<Equipment | null>(null);

  const [eqDraft, setEqDraft] = useState<Omit<Equipment, 'id'>>(emptyEquipment(clinics[0]?.id ?? ''));

  const [eqFilterClinic, setEqFilterClinic] = useState('all');

  const [eqFilterCat, setEqFilterCat] = useState<EquipmentCategory | 'all'>('all');

  const [eqFilterCond, setEqFilterCond] = useState<EquipmentCondition | 'all'>('all');

  const [eqSearch, setEqSearch] = useState('');

  const [eqQtyDrafts, setEqQtyDrafts] = useState<Record<string, string>>({});

  const [eqQtySavingId, setEqQtySavingId] = useState<string | null>(null);

  const [eqSaving, setEqSaving] = useState(false);

  const normalizedEquipment = equipment.map(normalizeEquipment);

  const filteredEq = equipment.filter((e) => {
    const item = normalizeEquipment(e);
    if (eqFilterClinic !== 'all' && e.clinicId !== eqFilterClinic) return false;
    if (eqFilterCat !== 'all' && e.category !== eqFilterCat) return false;
    if (eqFilterCond !== 'all' && e.condition !== eqFilterCond) return false;
    if (eqSearch) {
      const q = eqSearch.toLowerCase();
      const haystack = [item.name, item.serialNumber, item.details, item.notes, item.category].join(' ').toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  }).map(normalizeEquipment).sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate));

  const totalItems = normalizedEquipment.length;

  const totalUnits = normalizedEquipment.reduce((s, e) => s + e.quantity, 0);

  const totalValue = normalizedEquipment.reduce((s, e) => s + equipmentTotalValue(e), 0);

  const lowStockItems = normalizedEquipment.filter(isLowStockEquipment);

  const openAddEq = () => { setEqEditing(null); setEqDraft(emptyEquipment(clinics[0]?.id ?? '')); setEqModal(true); };

  const openEditEq = (e: Equipment) => {
    const item = normalizeEquipment(e);
    setEqEditing(item);
    setEqDraft({
      clinicId: item.clinicId,
      name: item.name,
      category: item.category,
      purchaseDate: item.purchaseDate,
      purchaseCost: item.purchaseCost,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      minimumQuantity: item.minimumQuantity,
      details: item.details,
      condition: item.condition,
      serialNumber: item.serialNumber,
      notes: item.notes,
    });
    setEqModal(true);
  };

  const submitEq = async (ev: FormEvent) => {
    ev.preventDefault();
    setEqSaving(true);
    try {
      const normalizedDraft = normalizeEquipmentInput(eqDraft);
      if (eqEditing) await onUpdateEquipment({ ...normalizedDraft, id: eqEditing.id });
      else await onAddEquipment(normalizedDraft);
      setEqModal(false);
    } catch {
      // Error surfaced via systemNotice in parent handler
    } finally {
      setEqSaving(false);
    }
  };

  const pickConsumable = (name: string) => {
    setEqDraft((d) => ({ ...d, name, category: 'Consumable' }));
  };

  const eqDraftTotal = equipmentTotalValue(eqDraft);

  const quantityDraftValue = (item: Equipment) => eqQtyDrafts[item.id] ?? String(item.quantity);

  const parseQuantityDraft = (value: string, fallback: number) => {
    if (value.trim() === '') return fallback;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : fallback;
  };

  const setQuantityDraft = (id: string, value: string) => {
    if (/^\d*$/.test(value)) setEqQtyDrafts((drafts) => ({ ...drafts, [id]: value }));
  };

  const resetQuantityDraft = (id: string) => {
    setEqQtyDrafts((drafts) => {
      const { [id]: _removed, ...rest } = drafts;
      void _removed;
      return rest;
    });
  };

  const saveQuantity = async (item: Equipment, nextQuantity?: number) => {
    if (nextQuantity === undefined && quantityDraftValue(item).trim() === '') {
      resetQuantityDraft(item.id);
      return;
    }
    const quantity = nextQuantity ?? parseQuantityDraft(quantityDraftValue(item), item.quantity);
    if (quantity === item.quantity) {
      resetQuantityDraft(item.id);
      return;
    }
    setEqQtySavingId(item.id);
    try {
      await onUpdateEquipment({ ...item, quantity });
      resetQuantityDraft(item.id);
    } catch {
      // Error surfaced via systemNotice in parent handler
    } finally {
      setEqQtySavingId(null);
    }
  };

  const bumpQuantity = (item: Equipment, delta: number) => {
    const current = parseQuantityDraft(quantityDraftValue(item), item.quantity);
    void saveQuantity(item, Math.max(0, current + delta));
  };
  return { eqModal, setEqModal, eqEditing, eqDraft, setEqDraft, eqFilterClinic, setEqFilterClinic, eqFilterCat, setEqFilterCat, eqFilterCond, setEqFilterCond, eqSearch, setEqSearch, eqQtyDrafts, eqQtySavingId, eqSaving, filteredEq, totalItems, totalUnits, totalValue, lowStockItems, openAddEq, openEditEq, submitEq, pickConsumable, eqDraftTotal, quantityDraftValue, parseQuantityDraft, setQuantityDraft, resetQuantityDraft, saveQuantity, bumpQuantity };
}
