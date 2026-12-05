import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { colors } from './theme';
import DetailsFields from './DetailsFields';
import { BottleModal, DiaperModal } from './LogModals';
import { DoseModal, TempModal } from './HealthModals';
import { buildReport } from './report';
import BackupSection, { type AppData } from './Backup';
import {
  type Bottle,
  type Diaper,
  type Dose,
  type Feed,
  type Medicine,
  type Settings,
  type Temperature,
  DIAPER_LABELS,
  MILK_LABELS,
  TEMP_METHOD_LABELS,
  dayKey,
  describeDurations,
  describeModes,
  describeOunces,
  feedTotal,
  formatClock,
  formatDuration,
  formatTemp,
  isFeverRange,
  isNight,
  isPump,
  parseOunces,
  summarizeDay,
} from './helpers';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAYS_SHORT = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

// One line in the day list: a nursing or pumping session, a bottle, a diaper,
// a dose of medicine, or a temperature reading
type Entry =
  | { type: 'feed'; time: number; feed: Feed }
  | { type: 'bottle'; time: number; bottle: Bottle }
  | { type: 'diaper'; time: number; diaper: Diaper }
  | { type: 'dose'; time: number; dose: Dose }
  | { type: 'temp'; time: number; temp: Temperature };

function entryId(entry: Entry) {
  if (entry.type === 'feed') return entry.feed.id;
  if (entry.type === 'bottle') return entry.bottle.id;
  if (entry.type === 'diaper') return entry.diaper.id;
  if (entry.type === 'dose') return entry.dose.id;
  return entry.temp.id;
}

type HistoryProps = {
  feeds: Feed[];
  bottles: Bottle[];
  diapers: Diaper[];
  onDeleteFeed: (id: string) => void;
  onUpdateFeed: (feed: Feed) => void;
  onSaveBottle: (bottle: Bottle) => void;
  onDeleteBottle: (id: string) => void;
  onSaveDiaper: (diaper: Diaper) => void;
  onDeleteDiaper: (id: string) => void;
  medicines: Medicine[];
  doses: Dose[];
  temps: Temperature[];
  backupData: AppData; // everything the app stores, for the Back up button
  onSaveDose: (dose: Dose, medicine: Medicine) => void;
  onDeleteDose: (id: string) => void;
  onSaveTemp: (temp: Temperature) => void;
  onDeleteTemp: (id: string) => void;
  onRestore: (data: AppData) => void;
  settings: Settings;
};

export default function History(props: HistoryProps) {
  const { feeds, bottles, diapers, medicines, doses, temps, settings } = props;
  const today = new Date();
  // The month being shown (stored as the first day of that month)
  const [month, setMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  // The day whose entries are listed below the calendar
  const [selected, setSelected] = useState(today);
  // The feed being edited (null means the edit box is closed)
  const [editing, setEditing] = useState<Feed | null>(null);
  const [editingBottle, setEditingBottle] = useState<Bottle | null>(null);
  const [editingDiaper, setEditingDiaper] = useState<Diaper | null>(null);
  const [editingDose, setEditingDose] = useState<Dose | null>(null);
  const [editingTemp, setEditingTemp] = useState<Temperature | null>(null);
  // What is typed in the feed edit box
  const [editLeft, setEditLeft] = useState('');
  const [editRight, setEditRight] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Count feeds (nursing + bottles) and diapers on each day. Pumping isn't counted as a feed.
  const feedCounts: Record<string, number> = {};
  const diaperCounts: Record<string, number> = {};
  const addTo = (counts: Record<string, number>, time: number) => {
    const key = dayKey(new Date(time));
    counts[key] = (counts[key] ?? 0) + 1;
  };
  for (const feed of feeds) if (!isPump(feed)) addTo(feedCounts, feed.startTime);
  for (const bottle of bottles) addTo(feedCounts, bottle.time);
  for (const diaper of diapers) addTo(diaperCounts, diaper.time);

  // Build the calendar grid: blank cells before the 1st, then one cell per day
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < month.getDay(); i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) cells.push(day);

  // Everything logged on the selected day, earliest first
  const selectedKey = dayKey(selected);
  const onSelectedDay = (time: number) => dayKey(new Date(time)) === selectedKey;
  const entries: Entry[] = [
    ...feeds
      .filter((feed) => onSelectedDay(feed.startTime))
      .map((feed): Entry => ({ type: 'feed', time: feed.startTime, feed })),
    ...bottles
      .filter((bottle) => onSelectedDay(bottle.time))
      .map((bottle): Entry => ({ type: 'bottle', time: bottle.time, bottle })),
    ...diapers
      .filter((diaper) => onSelectedDay(diaper.time))
      .map((diaper): Entry => ({ type: 'diaper', time: diaper.time, diaper })),
    ...doses
      .filter((dose) => onSelectedDay(dose.time))
      .map((dose): Entry => ({ type: 'dose', time: dose.time, dose })),
    ...temps
      .filter((temp) => onSelectedDay(temp.time))
      .map((temp): Entry => ({ type: 'temp', time: temp.time, temp })),
  ].sort((a, b) => a.time - b.time);

  // The line under the day title, like "6 feeds · 1h 42m nursing · 12 oz fed · 5 diapers"
  const totals = summarizeDay(feeds, bottles, diapers, selected, settings);
  const parts: string[] = [];
  if (totals.feedCount > 0) {
    const night = totals.nightFeedCount > 0 ? ` (${totals.nightFeedCount} at night)` : '';
    parts.push(`${totals.feedCount} ${totals.feedCount === 1 ? 'feed' : 'feeds'}${night}`);
  }
  if (totals.nursingMs > 0) parts.push(`${formatDuration(totals.nursingMs)} nursing`);
  if (totals.fedOunces > 0) parts.push(`${totals.fedOunces} oz fed`);
  if (totals.pumpCount > 0) {
    parts.push(
      totals.pumpedOunces > 0
        ? `${totals.pumpedOunces} oz pumped`
        : `${totals.pumpCount} ${totals.pumpCount === 1 ? 'pumping' : 'pumpings'}`,
    );
  }
  if (totals.diaperCount > 0) {
    parts.push(`${totals.diaperCount} ${totals.diaperCount === 1 ? 'diaper' : 'diapers'}`);
  }
  const dayDoses = entries.filter((entry) => entry.type === 'dose').length;
  if (dayDoses > 0) parts.push(`${dayDoses} ${dayDoses === 1 ? 'dose' : 'doses'}`);
  const dayTemps = temps.filter((temp) => onSelectedDay(temp.time));
  if (dayTemps.length > 0) {
    // The highest reading of the day, like "highest 101.2°F"
    const highest = dayTemps.reduce((top, temp) => (temp.value > top.value ? temp : top));
    parts.push(`highest ${formatTemp(highest)}`);
  }
  const summary = parts.length > 0 ? parts.join(' · ') : 'Nothing logged on this day';

  // Opens the phone's share sheet with a text summary of the last few days
  function shareReport(days: number) {
    const message = buildReport(
      feeds,
      bottles,
      diapers,
      days,
      settings,
      doses,
      temps,
      props.backupData.growth,
      props.backupData.vaccines,
    );
    Share.share({ message }).catch(() => {});
  }

  function chooseReport() {
    Alert.alert('Share a summary', 'Which period should it cover?', [
      { text: 'Last 7 days', onPress: () => shareReport(7) },
      { text: 'Last 14 days', onPress: () => shareReport(14) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  function changeMonth(step: number) {
    setMonth(new Date(year, monthIndex + step, 1));
  }

  function confirmDelete(title: string, detail: string, onDelete: () => void) {
    Alert.alert(title, detail, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: onDelete },
    ]);
  }

  function deleteEntry(entry: Entry) {
    const time = formatClock(entry.time);
    if (entry.type === 'feed') {
      const what = isPump(entry.feed) ? 'pumping session' : 'feed';
      confirmDelete(`Delete this ${what}?`, time, () => props.onDeleteFeed(entry.feed.id));
    } else if (entry.type === 'bottle') {
      confirmDelete('Delete this bottle?', time, () => props.onDeleteBottle(entry.bottle.id));
    } else if (entry.type === 'diaper') {
      confirmDelete('Delete this diaper?', time, () => props.onDeleteDiaper(entry.diaper.id));
    } else if (entry.type === 'dose') {
      confirmDelete('Delete this dose?', time, () => props.onDeleteDose(entry.dose.id));
    } else {
      confirmDelete('Delete this reading?', time, () => props.onDeleteTemp(entry.temp.id));
    }
  }

  function openEntry(entry: Entry) {
    if (entry.type === 'bottle') setEditingBottle(entry.bottle);
    else if (entry.type === 'diaper') setEditingDiaper(entry.diaper);
    else if (entry.type === 'dose') setEditingDose(entry.dose);
    else if (entry.type === 'temp') setEditingTemp(entry.temp);
    else {
      const feed = entry.feed;
      setEditing(feed);
      setEditLeft(feed.leftOunces !== undefined ? String(feed.leftOunces) : '');
      setEditRight(feed.rightOunces !== undefined ? String(feed.rightOunces) : '');
      setEditNotes(feed.notes ?? '');
    }
  }

  function saveEdit() {
    if (editing === null) return;
    props.onUpdateFeed({
      ...editing,
      leftOunces: parseOunces(editLeft),
      rightOunces: parseOunces(editRight),
      notes: editNotes.trim() || undefined,
    });
    setEditing(null);
  }

  // The icon, title and detail lines for one entry
  function describeEntry(entry: Entry) {
    if (entry.type === 'bottle') {
      const { bottle } = entry;
      return {
        icon: <MaterialCommunityIcons name="baby-bottle-outline" size={20} color={colors.moon} />,
        title: `Bottle · ${bottle.ounces} oz`,
        details: [MILK_LABELS[bottle.milk], bottle.notes ?? ''],
      };
    }
    if (entry.type === 'diaper') {
      const { diaper } = entry;
      return {
        icon: (
          <MaterialCommunityIcons name="human-baby-changing-table" size={20} color={colors.moon} />
        ),
        title: `Diaper · ${DIAPER_LABELS[diaper.type]}`,
        details: [diaper.notes ?? ''],
      };
    }
    if (entry.type === 'dose') {
      const { dose } = entry;
      return {
        icon: <Ionicons name="medkit-outline" size={20} color={colors.moon} />,
        title: dose.amount ? `${dose.medicine} · ${dose.amount}` : dose.medicine,
        details: [dose.notes ?? ''],
      };
    }
    if (entry.type === 'temp') {
      const { temp } = entry;
      return {
        icon: <Ionicons name="thermometer-outline" size={20} color={colors.moon} />,
        title: `Temperature · ${formatTemp(temp)}`,
        details: [
          temp.method ? TEMP_METHOD_LABELS[temp.method] : '',
          isFeverRange(temp) ? 'At or above 100.4°F (38°C)' : '',
          temp.notes ?? '',
        ],
      };
    }
    const { feed } = entry;
    const pump = isPump(feed);
    return {
      icon: pump ? (
        <Ionicons name="water-outline" size={20} color={colors.moon} />
      ) : (
        <MaterialCommunityIcons name="mother-nurse" size={20} color={colors.moon} />
      ),
      title: `${pump ? 'Pumping' : 'Nursing'} · ${formatDuration(feedTotal(feed))}`,
      details: [
        describeDurations(feed.leftDuration, feed.rightDuration),
        describeModes(feed.modeDurations),
        describeOunces(feed.leftOunces, feed.rightOunces),
        feed.notes ?? '',
      ],
    };
  }

  return (
    <>
      <ScrollView contentContainerStyle={styles.history}>
        <View style={styles.monthRow}>
          <Pressable onPress={() => changeMonth(-1)} hitSlop={16}>
            <Ionicons name="chevron-back" size={26} color={colors.accent} />
          </Pressable>
          <Text style={styles.monthTitle}>
            {MONTHS[monthIndex]} {year}
          </Text>
          <Pressable onPress={() => changeMonth(1)} hitSlop={16}>
            <Ionicons name="chevron-forward" size={26} color={colors.accent} />
          </Pressable>
        </View>

        <View style={styles.grid}>
          {WEEKDAYS_SHORT.map((name) => (
            <Text key={name} style={styles.weekday}>
              {name}
            </Text>
          ))}

          {cells.map((day, index) => {
            if (day === null) return <View key={index} style={styles.cell} />;
            const date = new Date(year, monthIndex, day);
            const key = dayKey(date);
            return (
              <Pressable
                key={index}
                style={[styles.cell, key === selectedKey && styles.cellSelected]}
                onPress={() => setSelected(date)}
              >
                <Text style={styles.dayNumber}>{day}</Text>
                <View style={styles.countRow}>
                  <Text style={styles.feedCount}>{feedCounts[key] ?? ''}</Text>
                  <Text style={styles.diaperCount}>{diaperCounts[key] ?? ''}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.legend}>
          <Text style={styles.feedCount}>●</Text>
          <Text style={styles.legendText}>feeds</Text>
          <Text style={styles.diaperCount}>●</Text>
          <Text style={styles.legendText}>diapers</Text>
        </View>

        <Pressable onPress={chooseReport} style={styles.shareButton}>
          <Ionicons name="share-outline" size={18} color={colors.accent} />
          <Text style={styles.shareLabel}>Share a summary for the doctor</Text>
        </Pressable>

        <View style={styles.divider} />

        <Text style={styles.dayTitle}>
          {WEEKDAYS[selected.getDay()]}, {MONTHS[selected.getMonth()]} {selected.getDate()}
        </Text>
        <Text style={styles.daySummary}>{summary}</Text>
        {entries.length > 0 && <Text style={styles.dayHint}>Tap an entry to edit it</Text>}

        {entries.map((entry) => {
          const { icon, title, details } = describeEntry(entry);
          const id = entryId(entry);
          // Nursing feeds and bottles get a "Night" label during the night hours
          const isFeeding =
            entry.type === 'bottle' || (entry.type === 'feed' && !isPump(entry.feed));
          const nightFeed = isFeeding && isNight(entry.time, settings);
          return (
            <Pressable
              key={`${entry.type}-${id}`}
              style={styles.entryRow}
              onPress={() => openEntry(entry)}
            >
              <View style={styles.entryTimeBox}>
                <Text style={styles.entryTime}>{formatClock(entry.time)}</Text>
                {nightFeed && <Text style={styles.nightTag}>Night</Text>}
              </View>
              <View style={styles.entryIcon}>{icon}</View>
              <View style={styles.entryBody}>
                <Text style={styles.entryTitle}>{title}</Text>
                {details
                  .filter((line) => line !== '')
                  .map((line, index) => (
                    <Text key={index} style={styles.entryDetail}>
                      {line}
                    </Text>
                  ))}
              </View>
              <Pressable onPress={() => deleteEntry(entry)} hitSlop={12}>
                <Ionicons name="trash-outline" size={20} color={colors.textFaint} />
              </Pressable>
            </Pressable>
          );
        })}

        <BackupSection data={props.backupData} onRestore={props.onRestore} />
      </ScrollView>

      <Modal
        visible={editing !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setEditing(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            {editing && (
              <Text style={styles.modalTitle}>
                {isPump(editing) ? 'Pumping' : 'Nursing'} · {formatClock(editing.startTime)}
              </Text>
            )}

            <DetailsFields
              leftOunces={editLeft}
              rightOunces={editRight}
              notes={editNotes}
              onChangeLeft={setEditLeft}
              onChangeRight={setEditRight}
              onChangeNotes={setEditNotes}
            />

            <View style={styles.modalButtons}>
              <Pressable onPress={() => setEditing(null)} style={styles.modalButton}>
                <Text style={styles.modalCancel}>Cancel</Text>
              </Pressable>
              <Pressable onPress={saveEdit} style={[styles.modalButton, styles.modalSave]}>
                <Text style={styles.modalSaveLabel}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <BottleModal
        visible={editingBottle !== null}
        editing={editingBottle}
        onSave={(bottle) => {
          props.onSaveBottle(bottle);
          setEditingBottle(null);
        }}
        onClose={() => setEditingBottle(null)}
      />
      <DiaperModal
        visible={editingDiaper !== null}
        editing={editingDiaper}
        onSave={(diaper) => {
          props.onSaveDiaper(diaper);
          setEditingDiaper(null);
        }}
        onClose={() => setEditingDiaper(null)}
      />
      <DoseModal
        visible={editingDose !== null}
        editing={editingDose}
        medicines={medicines}
        onSave={(dose, medicine) => {
          props.onSaveDose(dose, medicine);
          setEditingDose(null);
        }}
        onClose={() => setEditingDose(null)}
      />
      <TempModal
        visible={editingTemp !== null}
        editing={editingTemp}
        last={null}
        onSave={(temp) => {
          props.onSaveTemp(temp);
          setEditingTemp(null);
        }}
        onClose={() => setEditingTemp(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  history: { paddingHorizontal: 16, paddingTop: 64, paddingBottom: 24 },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    marginBottom: 16,
  },
  monthTitle: { color: colors.text, fontSize: 22, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: {
    width: '14.28%',
    textAlign: 'center',
    color: colors.textSoft,
    fontSize: 13,
    marginBottom: 6,
  },
  cell: {
    width: '14.28%',
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  cellSelected: { backgroundColor: colors.surface },
  dayNumber: { color: colors.text, fontSize: 16 },
  countRow: { flexDirection: 'row', gap: 5, height: 15 },
  feedCount: { color: colors.accent, fontSize: 12, fontWeight: '600' },
  diaperCount: { color: colors.moon, fontSize: 12, fontWeight: '600' },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 8,
  },
  legendText: { color: colors.textFaint, fontSize: 12, marginRight: 10 },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 16,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  shareLabel: { color: colors.accent, fontSize: 16, fontWeight: '600' },
  divider: { height: 1, backgroundColor: colors.surface, marginVertical: 16 },
  dayTitle: { color: colors.text, fontSize: 18, fontWeight: '600' },
  daySummary: { color: colors.textSoft, fontSize: 15, marginTop: 4 },
  dayHint: { color: colors.textFaint, fontSize: 13, marginTop: 4, marginBottom: 8 },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.card,
  },
  entryTimeBox: { width: 76 },
  entryTime: { color: colors.text, fontSize: 15 },
  nightTag: { color: colors.moon, fontSize: 12, marginTop: 2 },
  entryIcon: { width: 28, paddingTop: 1 },
  entryBody: { flex: 1, marginRight: 12 },
  entryTitle: { color: colors.text, fontSize: 16 },
  entryDetail: { color: colors.textSoft, fontSize: 14, marginTop: 3 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: 24,
    paddingTop: 100,
  },
  modalCard: { backgroundColor: colors.card, borderRadius: 16, padding: 20 },
  modalTitle: { color: colors.text, fontSize: 18, fontWeight: '600' },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 12,
    marginTop: 20,
  },
  modalButton: { paddingVertical: 10, paddingHorizontal: 18, borderRadius: 10 },
  modalCancel: { color: colors.textSoft, fontSize: 16 },
  modalSave: { backgroundColor: colors.accent },
  modalSaveLabel: { color: colors.text, fontSize: 16, fontWeight: '600' },
});
