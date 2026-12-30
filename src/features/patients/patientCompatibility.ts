

export const missingPatientColumn = (error: unknown) => {
  const message = typeof error === 'object' && error !== null && 'message' in error
    ? String((error as { message: unknown }).message)
    : error instanceof Error
      ? error.message
      : '';
  const match = message.match(/'([^']+)' column of 'patients'/);
  return match?.[1] ?? '';
};

export const patientRowWithoutMissingColumn = (row: Record<string, unknown>, column: string) => {
  const next = { ...row };
  delete next[column];
  if (column === 'created_by_staff_id') delete next.primary_doctor_id;
  if (column === 'primary_doctor_id') delete next.created_by_staff_id;
  if (column === 'age') delete next.age;
  if (column === 'occupation') delete next.occupation;
  return next;
};
