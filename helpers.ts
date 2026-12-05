export type Side = 'left' | 'right';
// A timed session is either nursing or pumping
export type FeedKind = 'nursing' | 'pump';
export type MilkType = 'breast' | 'formula' | 'mixed';
export type DiaperType = 'wet' | 'dirty' | 'both';

// One saved feed, which can include both sides
export type Feed = {
  id: string;
  startTime: number; // when the feed started (a timestamp in milliseconds)
  leftDuration: number; // time on the left side, in milliseconds
  rightDuration: number; // time on the right side, in milliseconds
  totalDuration?: number; // length of the whole feed (matters when both sides run at once)
  leftOunces?: number;
  rightOunces?: number;
  notes?: string;
  modeDurations?: Record<string, number>; // time in each pump mode, in milliseconds
  lastSide?: Side; // the side the feed ended on
  kind?: FeedKind; // older feeds have no kind, which means nursing
};

// One bottle feed
export type Bottle = {
  id: string;
  time: number; // when it was logged (a timestamp in milliseconds)
  ounces: number;
  milk: MilkType;
  notes?: string;
};

// One diaper change
export type Diaper = {
  id: string;
  time: number;
  type: DiaperType;
  notes?: string;
};

export const MILK_LABELS: Record<MilkType, string> = {
  breast: 'Breast milk',
  formula: 'Formula',
  mixed: 'Mixed',
};

export const DIAPER_LABELS: Record<DiaperType, string> = {
  wet: 'Wet',
  dirty: 'Dirty',
  both: 'Wet + dirty',
};

export function isPump(feed: Feed) {
  return feed.kind === 'pump';
}

// A new id for a bottle or diaper
export function newId() {
  return `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}

// The item with the latest time, or null if the list is empty
export function latestBy<T>(items: T[], timeOf: (item: T) => number): T | null {
  let latest: T | null = null;
  for (const item of items) {
    if (latest === null || timeOf(item) > timeOf(latest)) latest = item;
  }
  return latest;
}

// The pump modes offered on the timer screen. Add or rename modes here.
export const PUMP_MODES = ['Letdown', 'Expression'];

// The quotes and tips shown on the start screen. Add, remove or reword them here.
export const MESSAGES = [
  'You are exactly the mom your baby needs.',
  'Every drop counts.',
  "You're doing better than you think.",
  "One feed at a time. You've got this.",
  "Hard nights don't last. Your love does.",
  "Fed, held, and loved. That's what matters.",
  'Tip: Drink a glass of water each time you sit down to feed.',
  'Tip: Keep a snack within reach. Making milk is hungry work.',
  'Tip: Drop your shoulders and take a slow breath before you start.',
  'Tip: Skin-to-skin time with baby can help your milk let down.',
  'Tip: When pumping, looking at a photo of your baby can help with letdown.',
  'Tip: Try starting on the side you finished on last time.',
  'Tip: If feeding hurts the whole way through, a lactation consultant can help.',
];

export function pickMessage() {
  return MESSAGES[Math.floor(Math.random() * MESSAGES.length)];
}

// Turns milliseconds into a "05:32" style string
export function formatTime(ms: number) {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

// Turns milliseconds into "45 sec", "14 min" or "1h 42m"
export function formatDuration(ms: number) {
  if (ms < 60000) return `${Math.floor(ms / 1000)} sec`;
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

// Turns a timestamp into "2:15 AM"
export function formatClock(timestamp: number) {
  const date = new Date(timestamp);
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? 'AM' : 'PM'}`;
}

// A label like "2025-2-12" used to group feeds by day
export function dayKey(date: Date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

// The length of a feed. Older feeds have no total, so add the two sides.
export function feedTotal(feed: Feed) {
  return feed.totalDuration ?? feed.leftDuration + feed.rightDuration;
}

// Builds "Left 14 min · Right 10 min", skipping a side with no time
export function describeDurations(left: number, right: number) {
  const parts: string[] = [];
  if (left > 0) parts.push(`Left ${formatDuration(left)}`);
  if (right > 0) parts.push(`Right ${formatDuration(right)}`);
  return parts.length > 0 ? parts.join(' · ') : 'No time recorded';
}

// Builds "Left 2.5 oz · Right 3 oz", or an empty string if no ounces were entered
export function describeOunces(left?: number, right?: number) {
  const parts: string[] = [];
  if (left !== undefined) parts.push(`Left ${left} oz`);
  if (right !== undefined) parts.push(`Right ${right} oz`);
  return parts.join(' · ');
}

// Builds "Letdown 2 min · Expression 15 min", or an empty string if no mode was used
export function describeModes(durations?: Record<string, number>) {
  if (!durations) return '';
  return Object.keys(durations)
    .filter((name) => durations[name] >= 1000)
    .map((name) => `${name} ${formatDuration(durations[name])}`)
    .join(' · ');
}

// Turns typed text into a number (some keyboards type a comma instead of a decimal point)
export function parseOunces(text: string) {
  const amount = parseFloat(text.replace(',', '.'));
  return Number.isNaN(amount) ? undefined : amount;
}

// Feeds saved by the earliest version had one side each. This converts them to the new shape.
export function migrateFeed(old: any): Feed {
  if (old.leftDuration !== undefined) return old;
  const isLeft = old.side === 'left';
  return {
    id: old.id,
    startTime: old.startTime,
    leftDuration: isLeft ? old.duration : 0,
    rightDuration: isLeft ? 0 : old.duration,
    leftOunces: isLeft ? old.ounces : undefined,
    rightOunces: isLeft ? undefined : old.ounces,
    notes: old.notes,
  };
}

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

// Turns a timestamp into "Thu, Dec 3"
export function formatDate(timestamp: number) {
  const date = new Date(timestamp);
  return `${SHORT_DAYS[date.getDay()]}, ${SHORT_MONTHS[date.getMonth()]} ${date.getDate()}`;
}

// Turns milliseconds into "just now", "45 min ago", "2h 15m ago" or "1d 3h ago"
export function formatAgo(ms: number) {
  const minutes = Math.floor(Math.max(0, ms) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m ago`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h ago`;
}

// The side a feed ended on. Older feeds didn't record it, so if only one side
// was used, that's the answer. Otherwise it's unknown.
export function endSide(feed: Feed): Side | undefined {
  if (feed.lastSide) return feed.lastSide;
  if (feed.leftDuration > 0 && feed.rightDuration === 0) return 'left';
  if (feed.rightDuration > 0 && feed.leftDuration === 0) return 'right';
  return undefined;
}

// Rounds to 2 decimal places, so 0.1 + 0.2 shows as 0.3
function round(amount: number) {
  return Math.round(amount * 100) / 100;
}

// Totals for one day. Feeds are nursing feeds plus bottles. Pumping is counted
// separately, because pumped milk isn't milk the baby drank.
export function summarizeDay(
  feeds: Feed[],
  bottles: Bottle[],
  diapers: Diaper[],
  date: Date,
  settings: Settings = DEFAULT_SETTINGS,
) {
  const key = dayKey(date);
  const onDay = (time: number) => dayKey(new Date(time)) === key;

  const nursing = feeds.filter((feed) => !isPump(feed) && onDay(feed.startTime));
  const pumping = feeds.filter((feed) => isPump(feed) && onDay(feed.startTime));
  const dayBottles = bottles.filter((bottle) => onDay(bottle.time));
  const dayDiapers = diapers.filter((diaper) => onDay(diaper.time));

  const sideOunces = (feed: Feed) => (feed.leftOunces ?? 0) + (feed.rightOunces ?? 0);

  return {
    feedCount: nursing.length + dayBottles.length,
    // Feeds (nursing or bottle) that started during the night hours
    nightFeedCount:
      nursing.filter((feed) => isNight(feed.startTime, settings)).length +
      dayBottles.filter((bottle) => isNight(bottle.time, settings)).length,
    nursingMs: nursing.reduce((sum, feed) => sum + feedTotal(feed), 0),
    fedOunces: round(
      nursing.reduce((sum, feed) => sum + sideOunces(feed), 0) +
        dayBottles.reduce((sum, bottle) => sum + bottle.ounces, 0),
    ),
    pumpCount: pumping.length,
    pumpedOunces: round(pumping.reduce((sum, feed) => sum + sideOunces(feed), 0)),
    diaperCount: dayDiapers.length,
  };
}

// App settings the user can change
export type Settings = {
  nightStart: number; // when night begins, in minutes after midnight (19 * 60 = 7:00 PM)
  nightEnd: number; // when night ends, in minutes after midnight (7 * 60 = 7:00 AM)
  babyName?: string;
  birthday?: number; // the baby's birthday (a timestamp at midnight)
};

export const DEFAULT_SETTINGS: Settings = { nightStart: 19 * 60, nightEnd: 7 * 60 };

// True if a timestamp falls inside the night hours. Night usually runs past
// midnight (7 PM to 7 AM), so that case is handled separately.
export function isNight(time: number, settings: Settings) {
  const date = new Date(time);
  const minutes = date.getHours() * 60 + date.getMinutes();
  const { nightStart, nightEnd } = settings;
  if (nightStart === nightEnd) return false;
  if (nightStart > nightEnd) return minutes >= nightStart || minutes < nightEnd;
  return minutes >= nightStart && minutes < nightEnd;
}

// Turns minutes after midnight into "7:00 PM"
export function formatMinutes(minutes: number) {
  const hours = Math.floor(minutes / 60) % 24;
  const mins = minutes % 60;
  const suffix = hours < 12 ? 'AM' : 'PM';
  const shown = hours % 12 === 0 ? 12 : hours % 12;
  return `${shown}:${String(mins).padStart(2, '0')} ${suffix}`;
}

// "7:00 PM to 7:00 AM"
export function describeNight(settings: Settings) {
  return `${formatMinutes(settings.nightStart)} to ${formatMinutes(settings.nightEnd)}`;
}

// A medicine mom has logged before, remembered so it can be picked again
export type Medicine = {
  name: string;
  intervalHours?: number; // hours between doses, set by mom from the label or her doctor
};

// One dose of medicine given
export type Dose = {
  id: string;
  time: number;
  medicine: string; // the medicine's name
  amount?: string; // free text, like "2.5 mL"
  notes?: string;
};

export type TempUnit = 'F' | 'C';
export type TempMethod = 'rectal' | 'armpit' | 'ear' | 'forehead' | 'mouth';

// One temperature reading
export type Temperature = {
  id: string;
  time: number;
  value: number;
  unit: TempUnit;
  method?: TempMethod;
  notes?: string;
};

export const TEMP_METHOD_LABELS: Record<TempMethod, string> = {
  rectal: 'Rectal',
  armpit: 'Armpit',
  ear: 'Ear',
  forehead: 'Forehead',
  mouth: 'Mouth',
};

export const TEMP_UNIT_LABELS: Record<TempUnit, string> = { F: '°F', C: '°C' };

// "100.4°F"
export function formatTemp(temp: Temperature) {
  return `${temp.value}${TEMP_UNIT_LABELS[temp.unit]}`;
}

// True at or above 100.4°F (38°C), the AAP's fever cutoff
export function isFeverRange(temp: Temperature) {
  return temp.unit === 'F' ? temp.value >= 100.4 : temp.value >= 38;
}

// Reads a typed temperature like "100.4" or "38,2". Returns undefined if it isn't a number.
export function parseTemp(text: string) {
  const value = Number(text.replace(',', '.').trim());
  if (text.trim() === '' || !Number.isFinite(value) || value <= 0) return undefined;
  return Math.round(value * 10) / 10;
}

// Adds an item to a list, or replaces the one with the same id
export function upsertById<T extends { id: string }>(list: T[], item: T) {
  return list.some((existing) => existing.id === item.id)
    ? list.map((existing) => (existing.id === item.id ? item : existing))
    : [...list, item];
}

// Adds a medicine to the remembered list, or updates it (matched by name, any capitalization)
export function upsertMedicine(list: Medicine[], medicine: Medicine) {
  const key = medicine.name.toLowerCase();
  return list.some((existing) => existing.name.toLowerCase() === key)
    ? // Keep the name as first typed, and update the hours between doses
      list.map((existing) =>
        existing.name.toLowerCase() === key ? { ...medicine, name: existing.name } : existing,
      )
    : [...list, medicine];
}

// ---- Milk stash ----

export type BagStatus = 'fridge' | 'freezer' | 'thawed' | 'used' | 'tossed';

// One bag (or bottle) of pumped milk in the fridge or freezer
export type MilkBag = {
  id: string;
  pumpedAt: number; // when the milk was pumped
  ounces: number;
  status: BagStatus;
  frozenAt?: number; // when it went into the freezer
  thawedAt?: number; // when it was marked as thawed
  doneAt?: number; // when it was used or thrown out
  notes?: string;
};

export const BAG_STATUS_LABELS: Record<BagStatus, string> = {
  fridge: 'Fridge',
  freezer: 'Freezer',
  thawed: 'Thawed',
  used: 'Used',
  tossed: 'Tossed',
};

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

// Adds whole months to a timestamp (Jan 15 + 6 months = Jul 15)
function addMonths(time: number, months: number) {
  const date = new Date(time);
  date.setMonth(date.getMonth() + months);
  return date.getTime();
}

// When a bag should be used by, following the CDC's guidelines for healthy, full-term babies:
// fridge: up to 4 days after pumping
// freezer: within 6 months is best, up to 12 months is acceptable (counted from when it was frozen)
// thawed in the fridge: within 24 hours of being completely thawed, and never refrozen
export function bagDeadlines(bag: MilkBag): { best?: number; latest?: number } {
  if (bag.status === 'fridge') return { latest: bag.pumpedAt + 4 * DAY };
  if (bag.status === 'freezer') {
    const frozen = bag.frozenAt ?? bag.pumpedAt;
    return { best: addMonths(frozen, 6), latest: addMonths(frozen, 12) };
  }
  if (bag.status === 'thawed') return { latest: (bag.thawedAt ?? Date.now()) + DAY };
  return {};
}

// Bags still in the fridge or freezer (or thawed), oldest first
export function activeBags(bags: MilkBag[], status: BagStatus) {
  return bags
    .filter((bag) => bag.status === status)
    .sort((a, b) => (a.frozenAt ?? a.pumpedAt) - (b.frozenAt ?? b.pumpedAt));
}

export function totalOunces(bags: MilkBag[]) {
  return Math.round(bags.reduce((sum, bag) => sum + bag.ounces, 0) * 100) / 100;
}

// Average ounces of breast milk (or mixed) per day from bottles, over the last 7 days that had
// any. Returns undefined if there are no such bottles yet.
export function averageBottleOunces(bottles: Bottle[], now: number) {
  const recent = bottles.filter(
    (bottle) => bottle.milk !== 'formula' && bottle.time >= now - 7 * DAY,
  );
  if (recent.length === 0) return undefined;
  const days = new Set(recent.map((bottle) => dayKey(new Date(bottle.time)))).size;
  const total = recent.reduce((sum, bottle) => sum + bottle.ounces, 0);
  return Math.round((total / days) * 10) / 10;
}

// The oldest freezer bags that together add up to at least `needed` ounces
export function pickBagsToThaw(bags: MilkBag[], needed: number) {
  const picked: MilkBag[] = [];
  let sum = 0;
  for (const bag of activeBags(bags, 'freezer')) {
    if (sum >= needed) break;
    picked.push(bag);
    sum += bag.ounces;
  }
  return picked;
}

// "Thu, Dec 4" for dates this year, "Thu, Dec 4, 2025" otherwise
export function formatDayLabel(time: number, now: number) {
  const label = formatDate(time);
  const year = new Date(time).getFullYear();
  return year === new Date(now).getFullYear() ? label : `${label}, ${year}`;
}

// ---- Growth, vaccines, and visits ----

// One measurement from a checkup (or a home scale). Any of the three can be left out.
export type GrowthEntry = {
  id: string;
  time: number; // the day it was measured
  weightOz?: number; // weight in total ounces (8 lb 3 oz = 131 oz)
  lengthIn?: number; // length in inches
  headIn?: number; // head size in inches
  notes?: string;
};

// One vaccine given
export type VaccineEntry = {
  id: string;
  time: number; // the day it was given
  name: string;
  dose?: string; // free text, like "1st dose"
  notes?: string;
};

// What mom has noted for one well-child visit
export type VisitRecord = {
  doneAt?: number; // when it was marked as done
  questions?: string; // her questions for the doctor
};

// 131 ounces -> "8 lb 3 oz"
export function formatWeight(totalOunces: number) {
  const rounded = Math.round(totalOunces * 10) / 10;
  const pounds = Math.floor(rounded / 16);
  const ounces = Math.round((rounded - pounds * 16) * 10) / 10;
  return `${pounds} lb ${ounces} oz`;
}

// Reads a typed date like "3/14/2026" or "03-14-2026". Returns undefined if it isn't a real date.
export function parseDate(text: string) {
  const match = text.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (!match) return undefined;
  const month = Number(match[1]);
  const day = Number(match[2]);
  let year = Number(match[3]);
  if (year < 100) year += 2000;
  const date = new Date(year, month - 1, day);
  // Rejects dates like 2/31, which JavaScript would quietly turn into March 3
  if (date.getMonth() !== month - 1 || date.getDate() !== day) return undefined;
  return date.getTime();
}

// A timestamp -> "3/14/2026", for showing in a date box
export function formatShortDate(time: number) {
  const date = new Date(time);
  return `${date.getMonth() + 1}/${date.getDate()}/${date.getFullYear()}`;
}

// The baby's age, like "3 weeks", "2 months, 1 week", or "1 year, 2 months"
export function describeAge(birthday: number, now: number) {
  const days = Math.floor((now - birthday) / (24 * 60 * 60 * 1000));
  if (days < 0) return 'Not born yet';
  if (days < 14) return `${days} ${days === 1 ? 'day' : 'days'} old`;
  const birth = new Date(birthday);
  const today = new Date(now);
  let months =
    (today.getFullYear() - birth.getFullYear()) * 12 + today.getMonth() - birth.getMonth();
  if (today.getDate() < birth.getDate()) months -= 1;
  if (months < 1) {
    const weeks = Math.floor(days / 7);
    return `${weeks} weeks old`;
  }
  if (months < 24) {
    const monthStart = new Date(birth);
    monthStart.setMonth(birth.getMonth() + months);
    const weeks = Math.floor((now - monthStart.getTime()) / (7 * 24 * 60 * 60 * 1000));
    const monthText = `${months} ${months === 1 ? 'month' : 'months'}`;
    return weeks > 0
      ? `${monthText}, ${weeks} ${weeks === 1 ? 'week' : 'weeks'} old`
      : `${monthText} old`;
  }
  const years = Math.floor(months / 12);
  const extra = months % 12;
  const yearText = `${years} ${years === 1 ? 'year' : 'years'}`;
  return extra > 0
    ? `${yearText}, ${extra} ${extra === 1 ? 'month' : 'months'} old`
    : `${yearText} old`;
}

// Midnight at the start of a day
export function startOfDay(time: number) {
  const date = new Date(time);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}
