import { todayStr } from '../../lib/displayDate';
import type { Equipment, EquipmentCategory, EquipmentCondition } from '../../types';

export function normalizeEquipment(item: Equipment): Equipment {
  const legacyCost = item.purchaseCost ?? null;
  const rawQuantity = Number(item.quantity ?? 1);
  const rawMinimumQuantity = Number(item.minimumQuantity ?? 0);
  const rawUnitPrice = item.unitPrice ?? legacyCost;
  const quantity = Number.isFinite(rawQuantity) && rawQuantity >= 0 ? rawQuantity : 1;
  const unitPrice = rawUnitPrice != null && Number.isFinite(Number(rawUnitPrice)) ? Number(rawUnitPrice) : null;
  return {
    ...item,
    purchaseCost: item.purchaseCost ?? (unitPrice != null ? quantity * unitPrice : null),
    quantity,
    unitPrice,
    minimumQuantity: Number.isFinite(rawMinimumQuantity) && rawMinimumQuantity >= 0 ? rawMinimumQuantity : 0,
    details: item.details ?? '',
    serialNumber: item.serialNumber ?? '',
    notes: item.notes ?? '',
  };
}

export function normalizeEquipmentInput(item: Omit<Equipment, 'id'>): Omit<Equipment, 'id'> {
  const normalized = normalizeEquipment({ ...item, id: '__draft__' });
  const totalValue = equipmentTotalValue(normalized);
  const { id: _id, ...rest } = normalized;
  void _id;
  return {
    ...rest,
    purchaseCost: totalValue > 0 ? totalValue : null,
  };
}

export function equipmentTotalValue(item: Pick<Equipment, 'quantity' | 'unitPrice' | 'purchaseCost'>) {
  const quantity = Number(item.quantity ?? 1);
  const unitPrice = item.unitPrice ?? item.purchaseCost ?? 0;
  return Math.max(0, Number.isFinite(quantity) ? quantity : 1) * Math.max(0, Number(unitPrice) || 0);
}

export function isLowStockEquipment(item: Equipment) {
  return (item.minimumQuantity ?? 0) > 0 && (item.quantity ?? 0) <= item.minimumQuantity;
}

export const EQUIPMENT_CATEGORIES: EquipmentCategory[] = ['Machine', 'Hand tool', 'Consumable', 'Furniture', 'Other'];

export const EQUIPMENT_CONDITIONS: EquipmentCondition[] = ['Good', 'Fair', 'Needs service', 'Retired'];

export const CLINIC_CONSUMABLES: { name: string; emoji: string }[] = [
  { name: 'US Gel Bottles', emoji: '🫙' },
  { name: 'Tissue Rolls', emoji: '🧻' },
  { name: 'Adhesive Pads Packet', emoji: '🩹' },
  { name: 'Sanitizer', emoji: '🧴' },
  { name: 'Disposable Cups', emoji: '🥤' },
  { name: 'Dry Needles Box (25mm)', emoji: '💉' },
  { name: 'Dry Needles Box (40mm)', emoji: '💉' },
  { name: 'Dry Needles Box (50mm)', emoji: '💉' },
  { name: 'Dry Needles Box (60mm)', emoji: '💉' },
  { name: 'Cotton Roll', emoji: '☁️' },
  { name: 'Sumo Gel', emoji: '🫧' },
  { name: 'Micropore Tape', emoji: '🩻' },
  { name: 'Surgical Blades / Needles', emoji: '🔪' },
];

export const emptyEquipment = (clinicId: string): Omit<Equipment, 'id'> => ({
  clinicId, name: '', category: 'Machine', purchaseDate: todayStr, purchaseCost: null,
  quantity: 1, unitPrice: null, minimumQuantity: 0, details: '',
  condition: 'Good', serialNumber: '', notes: '',
});
