

export type HomeScheduleMode = 'single' | 'same' | 'different';

export type HomeScheduleEntry = { id: string; problem: string; therapyType: string; fee: string; time: string };

export type ScheduleMode = 'count' | 'range';

export type FrequencyUnit = 'days' | 'weeks' | 'months';
