// Import Third-party Dependencies
import {
  auditSpan,
  type AuditRow
} from "@jolly-pixel/server";

export interface AuditDay {
  key: string;
  label: string;
  rows: AuditRow[];
}

// CONSTANTS
const kDayFormat = new Intl.DateTimeFormat(undefined, {
  weekday: "long",
  day: "numeric",
  month: "long"
});
const kDayOfYearFormat = new Intl.DateTimeFormat(undefined, {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric"
});

export function auditDays(
  rows: Iterable<AuditRow>,
  now = Date.now()
): AuditDay[] {
  const today = new Date(now);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const named = new Map([
    [dayKey(today), "Today"],
    [dayKey(yesterday), "Yesterday"]
  ]);

  const days: AuditDay[] = [];
  for (const row of rows) {
    const at = new Date(auditSpan(row).end);
    const key = dayKey(at);
    const last = days.at(-1);
    if (last?.key === key) {
      last.rows.push(row);
      continue;
    }

    days.push({
      key,
      label: named.get(key) ?? dayLabel(at, today),
      rows: [row]
    });
  }

  return days;
}

function dayLabel(
  at: Date,
  today: Date
): string {
  const label = at.getFullYear() === today.getFullYear() ?
    kDayFormat.format(at) :
    kDayOfYearFormat.format(at);

  return label.charAt(0).toLocaleUpperCase() + label.slice(1);
}

function dayKey(
  date: Date
): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}
