

export function createId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function createDbId() {
  return crypto.randomUUID();
}
