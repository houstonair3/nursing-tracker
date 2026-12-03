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
export function summarizeDay(feeds: Feed[], bottles: Bottle[], diapers: Diaper[], date: Date) {
  const key = dayKey(date);
  const onDay = (time: number) => dayKey(new Date(time)) === key;

  const nursing = feeds.filter((feed) => !isPump(feed) && onDay(feed.startTime));
  const pumping = feeds.filter((feed) => isPump(feed) && onDay(feed.startTime));
  const dayBottles = bottles.filter((bottle) => onDay(bottle.time));
  const dayDiapers = diapers.filter((diaper) => onDay(diaper.time));

  const sideOunces = (feed: Feed) => (feed.leftOunces ?? 0) + (feed.rightOunces ?? 0);

  return {
    feedCount: nursing.length + dayBottles.length,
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
