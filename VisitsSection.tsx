import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from './theme';
import { EVERY_VISIT, VISITS, VISIT_LINKS, visitDate } from './visits';
import {
  type Settings,
  type VisitRecord,
  describeAge,
  formatDayLabel,
  formatShortDate,
  parseDate,
} from './helpers';

const DAY = 24 * 60 * 60 * 1000;

type VisitsSectionProps = {
  settings: Settings;
  onSaveSettings: (settings: Settings) => void;
  visits: Record<string, VisitRecord>; // what mom noted for each visit, by visit id
  onSaveVisit: (id: string, record: VisitRecord) => void;
  now: number;
};

// "in 12 days", "tomorrow", "today", "5 days ago"
function describeWhen(time: number, now: number) {
  const days = Math.round((time - now) / DAY);
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  if (days > 0) return days < 60 ? `in ${days} days` : `in about ${Math.round(days / 30)} months`;
  return days > -60 ? `${-days} days ago` : `about ${Math.round(-days / 30)} months ago`;
}

export default function VisitsSection(props: VisitsSectionProps) {
  const { settings, visits, now } = props;
  const birthday = settings.birthday;

  // The birthday form, shown when there's no birthday yet or "Change" is tapped
  const [editingBirthday, setEditingBirthday] = useState(birthday === undefined);
  const [birthdayText, setBirthdayText] = useState(birthday ? formatShortDate(birthday) : '');
  const [nameText, setNameText] = useState(settings.babyName ?? '');
  const parsedBirthday = parseDate(birthdayText);

  // The next visit: the first one not marked done that isn't more than 3 weeks in the past
  const nextVisit =
    birthday === undefined
      ? undefined
      : VISITS.find(
          (visit) => !visits[visit.id]?.doneAt && visitDate(visit, birthday) >= now - 21 * DAY,
        );
  // The visit shown in the detail card (the next one unless another is tapped)
  const [selectedId, setSelectedId] = useState<string | undefined>(nextVisit?.id);
  useEffect(() => {
    if (selectedId === undefined && nextVisit) setSelectedId(nextVisit.id);
  }, [nextVisit?.id]);
  const selected = VISITS.find((visit) => visit.id === selectedId) ?? nextVisit;

  // What's typed in the questions box. Saved as she types.
  const record = selected ? (visits[selected.id] ?? {}) : {};
  const [questions, setQuestions] = useState(record.questions ?? '');
  useEffect(() => {
    setQuestions(selected ? (visits[selected.id]?.questions ?? '') : '');
  }, [selected?.id]);

  function saveBirthday() {
    if (parsedBirthday === undefined) return;
    props.onSaveSettings({
      ...settings,
      birthday: parsedBirthday,
      babyName: nameText.trim() || undefined,
    });
    setEditingBirthday(false);
    setSelectedId(undefined);
  }

  function changeQuestions(text: string) {
    setQuestions(text);
    if (selected) props.onSaveVisit(selected.id, { ...record, questions: text || undefined });
  }

  function toggleDone() {
    if (!selected) return;
    props.onSaveVisit(selected.id, {
      ...record,
      doneAt: record.doneAt ? undefined : Date.now(),
    });
  }

  if (birthday === undefined || editingBirthday) {
    return (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          {birthday === undefined ? "Add your baby's birthday" : 'Change birthday'}
        </Text>
        <Text style={styles.cardText}>
          The app uses it to line up the AAP's well-child visit schedule.
        </Text>
        <Text style={styles.label}>Baby's name (optional)</Text>
        <TextInput
          style={styles.input}
          value={nameText}
          onChangeText={setNameText}
          placeholder="Name"
          placeholderTextColor={colors.textFaint}
        />
        <Text style={styles.label}>Birthday</Text>
        <TextInput
          style={styles.input}
          value={birthdayText}
          onChangeText={setBirthdayText}
          placeholder="MM/DD/YYYY"
          placeholderTextColor={colors.textFaint}
          keyboardType="numbers-and-punctuation"
        />
        {birthdayText.trim() !== '' && parsedBirthday === undefined && (
          <Text style={styles.error}>Type the date like 3/14/2026</Text>
        )}
        <View style={styles.buttonRow}>
          {birthday !== undefined && (
            <Pressable onPress={() => setEditingBirthday(false)} style={styles.button}>
              <Text style={styles.cancel}>Cancel</Text>
            </Pressable>
          )}
          <Pressable
            onPress={saveBirthday}
            disabled={parsedBirthday === undefined}
            style={[styles.button, styles.save, parsedBirthday === undefined && styles.disabled]}
          >
            <Text style={styles.saveLabel}>Save</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <>
      <View style={styles.babyRow}>
        <View>
          <Text style={styles.babyName}>{settings.babyName ?? 'Your baby'}</Text>
          <Text style={styles.babyAge}>
            {describeAge(birthday, now)} · born {formatDayLabel(birthday, now)}
          </Text>
        </View>
        <Pressable onPress={() => setEditingBirthday(true)} hitSlop={8}>
          <Text style={styles.change}>Change</Text>
        </Pressable>
      </View>

      {selected && (
        <View style={styles.card}>
          <Text style={styles.cardKicker}>
            {selected.id === nextVisit?.id ? 'NEXT VISIT' : 'VISIT'}
          </Text>
          <Text style={styles.cardTitle}>{selected.name}</Text>
          <Text style={styles.cardText}>
            Around {formatDayLabel(visitDate(selected, birthday), now)} (
            {describeWhen(visitDate(selected, birthday), now)}){record.doneAt ? ' · done' : ''}
          </Text>

          <Text style={styles.label}>What to expect</Text>
          {[...selected.expect, ...EVERY_VISIT].map((item) => (
            <View key={item} style={styles.bulletRow}>
              <Text style={styles.bullet}>•</Text>
              <Text style={styles.bulletText}>{item}</Text>
            </View>
          ))}

          <Text style={styles.label}>Your questions for the doctor</Text>
          <TextInput
            style={[styles.input, styles.questions]}
            value={questions}
            onChangeText={changeQuestions}
            multiline
            placeholder="The AAP suggests bringing your top 3 to 5 questions"
            placeholderTextColor={colors.textFaint}
          />
          <Text style={styles.hint}>
            Tip: share a feeding summary from History before the visit.
          </Text>

          <Pressable onPress={toggleDone} style={styles.doneButton}>
            <Ionicons
              name={record.doneAt ? 'checkmark-circle' : 'checkmark-circle-outline'}
              size={20}
              color={colors.accent}
            />
            <Text style={styles.doneLabel}>
              {record.doneAt ? 'Marked as done (tap to undo)' : 'Mark visit as done'}
            </Text>
          </Pressable>
        </View>
      )}

      <Text style={styles.listTitle}>Visit schedule</Text>
      {VISITS.map((visit) => {
        const date = visitDate(visit, birthday);
        const done = !!visits[visit.id]?.doneAt;
        const isSelected = visit.id === selected?.id;
        return (
          <Pressable
            key={visit.id}
            onPress={() => setSelectedId(visit.id)}
            style={[styles.visitRow, isSelected && styles.visitRowSelected]}
          >
            <Ionicons
              name={done ? 'checkmark-circle' : 'ellipse-outline'}
              size={18}
              color={done ? colors.accent : colors.textFaint}
            />
            <Text style={styles.visitName}>{visit.name}</Text>
            <Text style={styles.visitDate}>{formatDayLabel(date, now)}</Text>
          </Pressable>
        );
      })}

      <Text style={styles.footnote}>
        Schedule from the AAP's Bright Futures guidelines. Your pediatrician may schedule visits a
        little differently.
      </Text>
      <Pressable
        onPress={() => Linking.openURL(VISIT_LINKS.wellChild)}
        style={styles.link}
        hitSlop={8}
      >
        <Text style={styles.linkText}>AAP: schedule of well-child visits</Text>
        <Ionicons name="open-outline" size={16} color={colors.textSoft} />
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  babyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  babyName: { color: colors.text, fontSize: 20, fontWeight: '600' },
  babyAge: { color: colors.textSoft, fontSize: 14, marginTop: 2 },
  change: { color: colors.accent, fontSize: 15 },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 16, marginBottom: 16 },
  cardKicker: { color: colors.moon, fontSize: 12, fontWeight: '600', letterSpacing: 1 },
  cardTitle: { color: colors.text, fontSize: 20, fontWeight: '600', marginTop: 2 },
  cardText: { color: colors.textSoft, fontSize: 15, marginTop: 4, lineHeight: 21 },
  label: { color: colors.textSoft, fontSize: 14, marginTop: 16, marginBottom: 6 },
  input: {
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: 16,
    borderRadius: 10,
    padding: 12,
  },
  questions: { height: 100, textAlignVertical: 'top' },
  hint: { color: colors.textFaint, fontSize: 13, marginTop: 6 },
  error: { color: colors.moon, fontSize: 13, marginTop: 6 },
  bulletRow: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  bullet: { color: colors.textSoft, fontSize: 15 },
  bulletText: { flex: 1, color: colors.text, fontSize: 15, lineHeight: 21 },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 12,
    marginTop: 16,
  },
  button: { paddingVertical: 10, paddingHorizontal: 18, borderRadius: 10 },
  cancel: { color: colors.textSoft, fontSize: 16 },
  save: { backgroundColor: colors.accent },
  disabled: { opacity: 0.4 },
  saveLabel: { color: colors.text, fontSize: 16, fontWeight: '600' },
  doneButton: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16 },
  doneLabel: { color: colors.accent, fontSize: 15, fontWeight: '600' },
  listTitle: { color: colors.text, fontSize: 18, fontWeight: '600', marginBottom: 6 },
  visitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  visitRowSelected: { backgroundColor: colors.surface },
  visitName: { flex: 1, color: colors.text, fontSize: 15 },
  visitDate: { color: colors.textSoft, fontSize: 14 },
  footnote: { color: colors.textFaint, fontSize: 13, lineHeight: 18, marginTop: 16 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  linkText: { color: colors.textSoft, fontSize: 14, textDecorationLine: 'underline' },
});
