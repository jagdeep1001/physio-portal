import type { Clinic } from '../../types';

export type ClinicDraft = Omit<Clinic, 'id' | 'active'>;
