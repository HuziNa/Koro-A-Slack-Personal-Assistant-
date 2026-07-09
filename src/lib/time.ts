import { logger } from './logger.js';

/**
 * Structured time result — what workflows receive.
 * No raw string input reaches Temporal.
 */
export interface AbsoluteTime {
  type: 'absolute';
  /** ISO 8601 timestamp */
  timestamp: string;
  /** Seconds from now (for display only) */
  secondsFromNow: number;
}

export interface RecurrenceTime {
  type: 'recurrence';
  /** Recurrence interval in milliseconds */
  intervalMs: number;
  /** Human-readable description of the interval (e.g., "every 2 hours") */
  description: string;
}

export type ParsedTime = AbsoluteTime | RecurrenceTime;

/**
 * Interval parsing configuration.
 * Maps suffix patterns to milliseconds.
 */
const INTERVAL_UNITS: Record<string, number> = {
  m: 60 * 1000,
  min: 60 * 1000,
  mins: 60 * 1000,
  minute: 60 * 1000,
  minutes: 60 * 1000,
  h: 60 * 60 * 1000,
  hr: 60 * 60 * 1000,
  hrs: 60 * 60 * 1000,
  hour: 60 * 60 * 1000,
  hours: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
  day: 24 * 60 * 60 * 1000,
  days: 24 * 60 * 60 * 1000,
  w: 7 * 24 * 60 * 60 * 1000,
  week: 7 * 24 * 60 * 60 * 1000,
  weeks: 7 * 24 * 60 * 60 * 1000,
};

/**
 * Parses a time string and returns an absolute timestamp.
 *
 * Supported formats:
 * - "at 3pm" / "at 15:00"
 * - "at 3:30pm"
 * - "in 2 hours" / "in 30m" / "in 1d"
 * - "tomorrow 9am" / "tomorrow 15:00"
 * - "every 30m" / "every 2h" / "every 1d"
 * - "next monday" / "next tuesday" (etc.)
 *
 * @param text - Raw time string from user input
 * @param now - Current date/time (for relative calculations)
 * @returns ParsedTime or null if parsing fails
 */
export function parseTime(text: string, now: Date = new Date()): ParsedTime | null {
  const trimmed = text.trim().toLowerCase();

  // Try "every <interval>" first — returns RecurrenceTime
  const recurrenceResult = parseRecurrence(trimmed);
  if (recurrenceResult) return recurrenceResult;

  // Try "in <number><unit>" — returns AbsoluteTime
  const relativeResult = parseRelative(trimmed, now);
  if (relativeResult) return relativeResult;

  // Try "at <time>" — returns AbsoluteTime
  const atResult = parseAtTime(trimmed, now);
  if (atResult) return atResult;

  // Try "tomorrow <time>" — returns AbsoluteTime
  const tomorrowResult = parseTomorrow(trimmed, now);
  if (tomorrowResult) return tomorrowResult;

  // Try "next <day>" — returns AbsoluteTime
  const nextDayResult = parseNextDay(trimmed, now);
  if (nextDayResult) return nextDayResult;

  logger.debug({ text }, 'Failed to parse time expression');
  return null;
}

/**
 * Parses "in <number><unit>" expressions.
 * Examples: "in 2 hours", "in 30m", "in 1d"
 */
function parseRelative(text: string, now: Date): AbsoluteTime | null {
  const match = text.match(/^in\s+(\d+)\s*(\w+)$/);
  if (!match) return null;

  const amount = parseInt(match[1] ?? '0', 10);
  const unit = match[2]?.toLowerCase() ?? '';

  // Check for direct unit (e.g., "30m") or "in 30m"
  const intervalMs = parseIntervalUnit(unit);
  if (intervalMs === null) return null;

  const totalMs = amount * intervalMs;
  const timestamp = new Date(now.getTime() + totalMs);

  return {
    type: 'absolute',
    timestamp: timestamp.toISOString(),
    secondsFromNow: Math.round(totalMs / 1000),
  };
}

/**
 * Parses "at <time>" expressions.
 * Examples: "at 3pm", "at 15:00", "at 3:30pm"
 */
function parseAtTime(text: string, now: Date): AbsoluteTime | null {
  const match = text.match(/^at\s+(.+)$/);
  if (!match) return null;

  const timeStr = match[1]?.trim() ?? '';
  const date = parseTimeOfDay(timeStr, now);
  if (!date) return null;

  // If the time is in the past, it's likely for tomorrow
  if (date.getTime() <= now.getTime()) {
    date.setDate(date.getDate() + 1);
  }

  const secondsFromNow = Math.round((date.getTime() - now.getTime()) / 1000);

  return {
    type: 'absolute',
    timestamp: date.toISOString(),
    secondsFromNow,
  };
}

/**
 * Parses "tomorrow <time>" expressions.
 * Examples: "tomorrow 9am", "tomorrow 15:00"
 */
function parseTomorrow(text: string, now: Date): AbsoluteTime | null {
  const match = text.match(/^tomorrow\s+(.+)$/);
  if (!match) return null;

  const timeStr = match[1]?.trim() ?? '';
  const date = parseTimeOfDay(timeStr, now);
  if (!date) return null;

  date.setDate(date.getDate() + 1);

  const secondsFromNow = Math.round((date.getTime() - now.getTime()) / 1000);

  return {
    type: 'absolute',
    timestamp: date.toISOString(),
    secondsFromNow,
  };
}

/**
 * Parses "next <day>" expressions.
 * Examples: "next monday", "next friday"
 */
function parseNextDay(text: string, now: Date): AbsoluteTime | null {
  const dayNames: Record<string, number> = {
    sunday: 0,
    monday: 1,
    tuesday: 2,
    wednesday: 3,
    thursday: 4,
    friday: 5,
    saturday: 6,
  };

  const match = text.match(/^next\s+(\w+)$/);
  if (!match) return null;

  const dayName = match[1]?.toLowerCase() ?? '';
  const targetDay = dayNames[dayName];
  if (targetDay === undefined) return null;

  const date = new Date(now);
  const currentDay = date.getDay();
  let daysUntil = targetDay - currentDay;

  if (daysUntil <= 0) {
    daysUntil += 7;
  }

  date.setDate(date.getDate() + daysUntil);
  // Set to 9 AM by default for "next <day>"
  date.setHours(9, 0, 0, 0);

  const secondsFromNow = Math.round((date.getTime() - now.getTime()) / 1000);

  return {
    type: 'absolute',
    timestamp: date.toISOString(),
    secondsFromNow,
  };
}

/**
 * Parses "every <interval>" expressions.
 * Examples: "every 30m", "every 2h", "every 1d"
 */
function parseRecurrence(text: string): RecurrenceTime | null {
  const match = text.match(/^every\s+(\d+)\s*(\w+)$/);
  if (!match) return null;

  const amount = parseInt(match[1] ?? '0', 10);
  const unit = match[2]?.toLowerCase() ?? '';

  const intervalMs = parseIntervalUnit(unit);
  if (intervalMs === null) return null;

  const totalMs = amount * intervalMs;
  const description = `every ${amount} ${unit}`;

  return {
    type: 'recurrence',
    intervalMs: totalMs,
    description,
  };
}

/**
 * Parses a time-of-day string.
 * Supports: "3pm", "3:30pm", "15:00", "15:30"
 */
function parseTimeOfDay(text: string, now: Date): Date | null {
  const date = new Date(now);

  // Try "HH:MM" (24-hour)
  const h24 = text.match(/^(\d{1,2}):(\d{2})$/);
  if (h24) {
    const hours = parseInt(h24[1] ?? '0', 10);
    const minutes = parseInt(h24[2] ?? '0', 10);
    if (hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59) {
      date.setHours(hours, minutes, 0, 0);
      return date;
    }
  }

  // Try "H:MMam" or "H:MMpm"
  const h12m = text.match(/^(\d{1,2}):(\d{2})\s*(am|pm)$/);
  if (h12m) {
    let hours = parseInt(h12m[1] ?? '0', 10);
    const minutes = parseInt(h12m[2] ?? '0', 10);
    const meridiem = h12m[3];

    if (meridiem === 'pm' && hours < 12) hours += 12;
    if (meridiem === 'am' && hours === 12) hours = 0;

    if (hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59) {
      date.setHours(hours, minutes, 0, 0);
      return date;
    }
  }

  // Try "Ham" or "Hpm"
  const h12 = text.match(/^(\d{1,2})\s*(am|pm)$/);
  if (h12) {
    let hours = parseInt(h12[1] ?? '0', 10);
    const meridiem = h12[2];

    if (meridiem === 'pm' && hours < 12) hours += 12;
    if (meridiem === 'am' && hours === 12) hours = 0;

    if (hours >= 0 && hours <= 23) {
      date.setHours(hours, 0, 0, 0);
      return date;
    }
  }

  return null;
}

/**
 * Converts a unit string to milliseconds.
 * Returns null if the unit is not recognized.
 */
function parseIntervalUnit(unit: string): number | null {
  return INTERVAL_UNITS[unit] ?? null;
}
