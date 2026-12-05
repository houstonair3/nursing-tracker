// Builds the plain-text summary that can be shared with the pediatrician
import {
  type Bottle,
  type Diaper,
  type Dose,
  type Feed,
  type GrowthEntry,
  type Temperature,
  type VaccineEntry,
  describeAge,
  formatWeight,
  type MilkType,
  type Settings,
  MILK_LABELS,
  TEMP_METHOD_LABELS,
  dayKey,
  describeNight,
  feedTotal,
  formatDate,
  formatClock,
  formatDuration,
  formatTemp,
  isNight,
  isPump,
} from './helpers';

// Rounds to 1 decimal place, so 8.142857 shows as 8.1
function round1(amount: number) {
  return Math.round(amount * 10) / 10;
}

function plural(count: number, word: string) {
  return `${count} ${count === 1 ? word : `${word}s`}`;
}

// Everything logged on one day, added up
type DayStats = {
  date: Date;
  nursing: number; // number of nursing feeds
  bottles: number;
  nightFeeds: number; // nursing feeds and bottles during the night hours
  nursingMs: number;
  fedOunces: number; // ounces entered on nursing feeds plus bottle ounces
  pumps: number;
  pumpedOunces: number;
  diapers: number;
  wet: number; // a "wet + dirty" diaper counts as both wet and dirty
  dirty: number;
};

function statsForDay(
  date: Date,
  feeds: Feed[],
  bottles: Bottle[],
  diapers: Diaper[],
  settings: Settings,
): DayStats {
  const key = dayKey(date);
  const onDay = (time: number) => dayKey(new Date(time)) === key;
  const sideOunces = (feed: Feed) => (feed.leftOunces ?? 0) + (feed.rightOunces ?? 0);

  const nursing = feeds.filter((feed) => !isPump(feed) && onDay(feed.startTime));
  const pumping = feeds.filter((feed) => isPump(feed) && onDay(feed.startTime));
  const dayBottles = bottles.filter((bottle) => onDay(bottle.time));
  const dayDiapers = diapers.filter((diaper) => onDay(diaper.time));

  return {
    date,
    nursing: nursing.length,
    bottles: dayBottles.length,
    nightFeeds:
      nursing.filter((feed) => isNight(feed.startTime, settings)).length +
      dayBottles.filter((bottle) => isNight(bottle.time, settings)).length,
    nursingMs: nursing.reduce((sum, feed) => sum + feedTotal(feed), 0),
    fedOunces:
      nursing.reduce((sum, feed) => sum + sideOunces(feed), 0) +
      dayBottles.reduce((sum, bottle) => sum + bottle.ounces, 0),
    pumps: pumping.length,
    pumpedOunces: pumping.reduce((sum, feed) => sum + sideOunces(feed), 0),
    diapers: dayDiapers.length,
    wet: dayDiapers.filter((diaper) => diaper.type !== 'dirty').length,
    dirty: dayDiapers.filter((diaper) => diaper.type !== 'wet').length,
  };
}

// One line for one day, like "Thu, Dec 3: 8 feeds (6 nursing, 2 bottles) · ..."
function describeDay(day: DayStats) {
  const parts: string[] = [];
  const feedCount = day.nursing + day.bottles;
  if (feedCount > 0) {
    // "(6 nursing, 2 bottles)", leaving out a kind with none
    const kinds: string[] = [];
    if (day.nursing > 0) kinds.push(`${day.nursing} nursing`);
    if (day.bottles > 0) kinds.push(plural(day.bottles, 'bottle'));
    const night = day.nightFeeds > 0 ? `; ${day.nightFeeds} at night` : '';
    parts.push(`${plural(feedCount, 'feed')} (${kinds.join(', ')}${night})`);
  }
  if (day.nursingMs > 0) parts.push(`${formatDuration(day.nursingMs)} nursing`);
  if (day.fedOunces > 0) parts.push(`${round1(day.fedOunces)} oz fed`);
  if (day.diapers > 0) {
    parts.push(`${plural(day.diapers, 'diaper')} (${day.wet} wet, ${day.dirty} dirty)`);
  }
  if (day.pumpedOunces > 0) parts.push(`${round1(day.pumpedOunces)} oz pumped`);
  else if (day.pumps > 0) parts.push(plural(day.pumps, 'pumping session'));

  const label = formatDate(day.date.getTime());
  return `${label}: ${parts.length > 0 ? parts.join(' · ') : 'nothing logged'}`;
}

// The full summary for the last `days` days, including today
export function buildReport(
  feeds: Feed[],
  bottles: Bottle[],
  diapers: Diaper[],
  days: number,
  settings: Settings,
  doses: Dose[] = [],
  temps: Temperature[] = [],
  growth: GrowthEntry[] = [],
  vaccines: VaccineEntry[] = [],
  today = new Date(),
) {
  // One entry per day, oldest first
  const stats: DayStats[] = [];
  for (let back = days - 1; back >= 0; back--) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back);
    stats.push(statsForDay(date, feeds, bottles, diapers, settings));
  }

  // Averages only count days with something logged, so days before you started
  // using the app (or days you didn't track) don't pull the numbers down
  const tracked = stats.filter((day) => day.nursing + day.bottles + day.pumps + day.diapers > 0);
  const trackedDays = Math.max(1, tracked.length);
  const total = (pick: (day: DayStats) => number) =>
    tracked.reduce((sum, day) => sum + pick(day), 0);
  const perDay = (pick: (day: DayStats) => number) => round1(total(pick) / trackedDays);

  // Bottle ounces split by milk type
  const firstDay = stats[0].date.getTime();
  const milkOunces: Record<MilkType, number> = { breast: 0, formula: 0, mixed: 0 };
  for (const bottle of bottles) {
    if (bottle.time >= firstDay) milkOunces[bottle.milk] += bottle.ounces;
  }
  const milkParts = (Object.keys(milkOunces) as MilkType[])
    .filter((milk) => milkOunces[milk] > 0)
    .map((milk) => `${MILK_LABELS[milk]} ${round1(milkOunces[milk])} oz`);

  const lines: string[] = [];
  lines.push(
    `Feeding summary: ${formatDate(firstDay)} to ${formatDate(today.getTime())} (${days} days, today included)`,
  );
  if (settings.birthday !== undefined) {
    const name = settings.babyName ? `${settings.babyName}, ` : '';
    lines.push(`${name}${describeAge(settings.birthday, today.getTime())}`);
  }
  lines.push('');
  lines.push(`Daily averages (over ${plural(tracked.length, 'day')} with entries)`);
  lines.push(
    `- Feeds: ${perDay((day) => day.nursing + day.bottles)} per day ` +
      `(nursing ${perDay((day) => day.nursing)}, bottles ${perDay((day) => day.bottles)})`,
  );
  lines.push(
    `- Night feeds: ${perDay((day) => day.nightFeeds)} per day ` +
      `(day ${perDay((day) => day.nursing + day.bottles - day.nightFeeds)})`,
  );
  const nursingAverage = total((day) => day.nursingMs) / trackedDays;
  lines.push(
    `- Nursing time: ${nursingAverage > 0 ? `${formatDuration(nursingAverage)} per day` : 'none'}`,
  );
  lines.push(`- Ounces fed: ${perDay((day) => day.fedOunces)} per day`);
  lines.push(
    `- Diapers: ${perDay((day) => day.diapers)} per day ` +
      `(wet ${perDay((day) => day.wet)}, dirty ${perDay((day) => day.dirty)})`,
  );
  if (total((day) => day.pumps) > 0) {
    lines.push(`- Pumped: ${perDay((day) => day.pumpedOunces)} oz per day`);
  }
  if (milkParts.length > 0) {
    lines.push('');
    lines.push(`Bottles in this period: ${milkParts.join(', ')}`);
  }
  // Every dose and temperature in the period, oldest first, so the doctor can see the timeline
  const healthLines = [
    ...doses
      .filter((dose) => dose.time >= firstDay)
      .map((dose) => ({
        time: dose.time,
        text: `${dose.medicine}${dose.amount ? ` ${dose.amount}` : ''}`,
      })),
    ...temps
      .filter((temp) => temp.time >= firstDay)
      .map((temp) => ({
        time: temp.time,
        text: `Temperature ${formatTemp(temp)}${temp.method ? ` (${TEMP_METHOD_LABELS[temp.method].toLowerCase()})` : ''}`,
      })),
  ].sort((a, b) => a.time - b.time);
  if (healthLines.length > 0) {
    lines.push('');
    lines.push('Medicines and temperatures');
    for (const item of healthLines) {
      lines.push(`${formatDate(item.time)} ${formatClock(item.time)}: ${item.text}`);
    }
  }

  // The 3 most recent measurements, newest first (not limited to this period, so there's a trend)
  const recentGrowth = [...growth].sort((a, b) => b.time - a.time).slice(0, 3);
  if (recentGrowth.length > 0) {
    lines.push('');
    lines.push('Recent measurements');
    for (const entry of recentGrowth) {
      const parts: string[] = [];
      if (entry.weightOz !== undefined) parts.push(formatWeight(entry.weightOz));
      if (entry.lengthIn !== undefined) parts.push(`length ${entry.lengthIn} in`);
      if (entry.headIn !== undefined) parts.push(`head ${entry.headIn} in`);
      lines.push(`${formatDate(entry.time)}: ${parts.join(', ')}`);
    }
  }

  const periodVaccines = vaccines
    .filter((entry) => entry.time >= firstDay)
    .sort((a, b) => a.time - b.time);
  if (periodVaccines.length > 0) {
    lines.push('');
    lines.push('Vaccines in this period');
    for (const entry of periodVaccines) {
      lines.push(`${formatDate(entry.time)}: ${entry.name}${entry.dose ? ` (${entry.dose})` : ''}`);
    }
  }

  lines.push('');
  lines.push(`Night hours: ${describeNight(settings)}`);
  lines.push('');
  lines.push('Day by day');
  // Most recent day first
  for (const day of [...stats].reverse()) lines.push(describeDay(day));

  return lines.join('\n');
}
