import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors } from './theme';
import DetailsFields from './DetailsFields';
import {
  type Feed,
  dayKey,
  describeDurations,
  describeModes,
  describeOunces,
  feedTotal,
  formatClock,
  formatDuration,
  parseOunces,
} from './helpers';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAYS_SHORT = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

type HistoryProps = {
  feeds: Feed[];
  onDelete: (id: string) => void;
  onUpdate: (feed: Feed) => void;
};

export default function History({ feeds, onDelete, onUpdate }: HistoryProps) {
  const today = new Date();
  // The month being shown (stored as the first day of that month)
  const [month, setMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  // The day whose feeds are listed below the calendar
  const [selected, setSelected] = useState(today);
  // The feed being edited (null means the edit box is closed)
  const [editing, setEditing] = useState<Feed | null>(null);
  // What is typed in the edit box
  const [editLeft, setEditLeft] = useState('');
  const [editRight, setEditRight] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Count the feeds on each day
  const counts: Record<string, number> = {};
  for (const feed of feeds) {
    const key = dayKey(new Date(feed.startTime));
    counts[key] = (counts[key] ?? 0) + 1;
  }

  // Build the calendar grid: blank cells before the 1st, then one cell per day
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < month.getDay(); i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) cells.push(day);

  // The feeds for the selected day, earliest first
  const selectedKey = dayKey(selected);
  const dayFeeds = feeds
    .filter((feed) => dayKey(new Date(feed.startTime)) === selectedKey)
    .sort((a, b) => a.startTime - b.startTime);
  const totalMs = dayFeeds.reduce((sum, feed) => sum + feedTotal(feed), 0);
  const totalOunces =
    Math.round(
      dayFeeds.reduce(
        (sum, feed) => sum + (feed.leftOunces ?? 0) + (feed.rightOunces ?? 0),
        0
      ) * 100
    ) / 100;

  // The line under the day title, like "6 feeds · 1h 42m total · 12.5 oz"
  let summary = 'No feeds on this day';
  if (dayFeeds.length > 0) {
    summary = `${dayFeeds.length} ${dayFeeds.length === 1 ? 'feed' : 'feeds'} · ${formatDuration(totalMs)} total`;
    if (totalOunces > 0) summary += ` · ${totalOunces} oz`;
  }

  function changeMonth(step: number) {
    setMonth(new Date(year, monthIndex + step, 1));
  }

  function confirmDelete(feed: Feed) {
    Alert.alert(
      'Delete this feed?',
      `${formatClock(feed.startTime)}, ${describeDurations(feed.leftDuration, feed.rightDuration)}`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => onDelete(feed.id) },
      ]
    );
  }

  // Opens the edit box, filled in with what the feed already has
  function openEditor(feed: Feed) {
    setEditing(feed);
    setEditLeft(feed.leftOunces !== undefined ? String(feed.leftOunces) : '');
    setEditRight(feed.rightOunces !== undefined ? String(feed.rightOunces) : '');
    setEditNotes(feed.notes ?? '');
  }

  function saveEdit() {
    if (editing === null) return;
    onUpdate({
      ...editing,
      leftOunces: parseOunces(editLeft),
      rightOunces: parseOunces(editRight),
      notes: editNotes.trim() || undefined,
    });
    setEditing(null);
  }

  return (
    <>
      <ScrollView contentContainerStyle={styles.history}>
        <View style={styles.monthRow}>
          <Pressable onPress={() => changeMonth(-1)} hitSlop={16}>
            <Text style={styles.monthArrow}>‹</Text>
          </Pressable>
          <Text style={styles.monthTitle}>
            {MONTHS[monthIndex]} {year}
          </Text>
          <Pressable onPress={() => changeMonth(1)} hitSlop={16}>
            <Text style={styles.monthArrow}>›</Text>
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
                <Text style={styles.dayCount}>{counts[key] ?? ''}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.divider} />

        <Text style={styles.dayTitle}>
          {WEEKDAYS[selected.getDay()]}, {MONTHS[selected.getMonth()]} {selected.getDate()}
        </Text>
        <Text style={styles.daySummary}>{summary}</Text>
        {dayFeeds.length > 0 && (
          <Text style={styles.dayHint}>Tap a feed to edit its ounces or notes</Text>
        )}

        {dayFeeds.map((feed) => {
          const modes = describeModes(feed.modeDurations);
          const ounces = describeOunces(feed.leftOunces, feed.rightOunces);
          return (
            <Pressable key={feed.id} style={styles.feedRow} onPress={() => openEditor(feed)}>
              <Text style={styles.feedTime}>{formatClock(feed.startTime)}</Text>
              <View style={styles.feedBody}>
                <Text style={styles.feedMain}>
                  {describeDurations(feed.leftDuration, feed.rightDuration)}
                </Text>
                {modes !== '' && <Text style={styles.feedDetail}>{modes}</Text>}
                {ounces !== '' && <Text style={styles.feedDetail}>{ounces}</Text>}
                {feed.notes ? <Text style={styles.feedDetail}>{feed.notes}</Text> : null}
              </View>
              <Pressable onPress={() => confirmDelete(feed)} hitSlop={12}>
                <Text style={styles.feedDelete}>✕</Text>
              </Pressable>
            </Pressable>
          );
        })}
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
                {formatClock(editing.startTime)} ·{' '}
                {describeDurations(editing.leftDuration, editing.rightDuration)}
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
  monthArrow: { color: colors.accent, fontSize: 36, paddingHorizontal: 8 },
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
  dayCount: { color: colors.accent, fontSize: 12, fontWeight: '600' },
  divider: { height: 1, backgroundColor: colors.surface, marginVertical: 16 },
  dayTitle: { color: colors.text, fontSize: 18, fontWeight: '600' },
  daySummary: { color: colors.textSoft, fontSize: 15, marginTop: 4 },
  dayHint: { color: colors.textFaint, fontSize: 13, marginTop: 4, marginBottom: 8 },
  feedRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.card,
  },
  feedTime: { color: colors.text, fontSize: 16, width: 90 },
  feedBody: { flex: 1, marginRight: 12 },
  feedMain: { color: colors.text, fontSize: 16 },
  feedDetail: { color: colors.textSoft, fontSize: 14, marginTop: 4 },
  feedDelete: { color: colors.accent, fontSize: 18, paddingHorizontal: 4 },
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