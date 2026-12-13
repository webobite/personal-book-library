import { todayLocal } from '@/domain/dates';

/** Time source for the data layer. Tests replace it to get fixed dates. */
export const clock = {
  now: (): string => new Date().toISOString(),
  today: (): string => todayLocal(),
};

export function newId(): string {
  return crypto.randomUUID();
}
