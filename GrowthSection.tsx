import { useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from './theme';
import { GrowthModal, VaccineModal } from './GrowthModals';
import { VISIT_LINKS } from './visits';
import { type GrowthEntry, type VaccineEntry, formatDayLabel, formatWeight } from './helpers';

const DAY = 24 * 60 * 60 * 1000;

type GrowthSectionProps = {
  growth: GrowthEntry[];
  vaccines: VaccineEntry[];
  now: number;
  onSaveGrowth: (entry: GrowthEntry) => void;
  onDeleteGrowth: (id: string) => void;
  onSaveVaccine: (entry: VaccineEntry) => void;
  onDeleteVaccine: (id: string) => void;
};

export default function GrowthSection(props: GrowthSectionProps) {
  const { growth, vaccines, now } = props;
  const [growthOpen, setGrowthOpen] = useState(false);
  const [editingGrowth, setEditingGrowth] = useState<GrowthEntry | null>(null);
  const [vaccineOpen, setVaccineOpen] = useState(false);
  const [editingVaccine, setEditingVaccine] = useState<VaccineEntry | null>(null);

  const sorted = [...growth].sort((a, b) => b.time - a.time); // newest first
  const weights = sorted.filter((entry) => entry.weightOz !== undefined);
  const latest = sorted[0];

  // Weight change between the two most recent weigh-ins
  let change = '';
  if (weights.length >= 2) {
    const diff = (weights[0].weightOz ?? 0) - (weights[1].weightOz ?? 0);
    const days = Math.round((weights[0].time - weights[1].time) / DAY);
    const amount =
      Math.abs(diff) >= 16
        ? formatWeight(Math.abs(diff))
        : `${Math.round(Math.abs(diff) * 10) / 10} oz`;
    change = `${diff >= 0 ? '+' : '−'}${amount} in ${days} ${days === 1 ? 'day' : 'days'}`;
  }

  // Simple bar chart of the last 8 weights, oldest on the left
  const chart = weights.slice(0, 8).reverse();
  const heaviest = Math.max(...chart.map((entry) => entry.weightOz ?? 0), 1);
  const lightest = Math.min(...chart.map((entry) => entry.weightOz ?? 0));
  const barHeight = (weight: number) => {
    // Bars start a bit below the lightest weight so differences are easy to see
    const floor = lightest * 0.85;
    return 20 + ((weight - floor) / Math.max(heaviest - floor, 1)) * 60;
  };

  const knownVaccines = Array.from(new Set(vaccines.map((entry) => entry.name))).sort();
  const sortedVaccines = [...vaccines].sort((a, b) => b.time - a.time);

  function openGrowth(entry: GrowthEntry | null) {
    setEditingGrowth(entry);
    setGrowthOpen(true);
  }

  function openVaccine(entry: VaccineEntry | null) {
    setEditingVaccine(entry);
    setVaccineOpen(true);
  }

  function entryMenu(title: string, onEdit: () => void, onDelete: () => void) {
    Alert.alert(title, undefined, [
      { text: 'Edit', onPress: onEdit },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          Alert.alert('Delete this entry?', title, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: onDelete },
          ]),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  function describeMeasurement(entry: GrowthEntry) {
    const parts: string[] = [];
    if (entry.weightOz !== undefined) parts.push(formatWeight(entry.weightOz));
    if (entry.lengthIn !== undefined) parts.push(`${entry.lengthIn} in long`);
    if (entry.headIn !== undefined) parts.push(`head ${entry.headIn} in`);
    return parts.join(' · ');
  }

  return (
    <>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Growth</Text>
        <Pressable onPress={() => openGrowth(null)} style={styles.addButton} hitSlop={8}>
          <Ionicons name="add" size={18} color={colors.accent} />
          <Text style={styles.addLabel}>Add measurement</Text>
        </Pressable>
      </View>

      {latest === undefined ? (
        <Text style={styles.empty}>
          Add weight, length, and head size from checkups (they're on the visit summary) to see how
          your baby is growing.
        </Text>
      ) : (
        <View style={styles.card}>
          {weights[0] && (
            <>
              <Text style={styles.big}>{formatWeight(weights[0].weightOz ?? 0)}</Text>
              <Text style={styles.detail}>
                Weighed {formatDayLabel(weights[0].time, now)}
                {change ? ` · ${change}` : ''}
              </Text>
            </>
          )}
          {chart.length >= 2 && (
            <View style={styles.chart}>
              {chart.map((entry) => (
                <View key={entry.id} style={styles.barColumn}>
                  <View style={[styles.bar, { height: barHeight(entry.weightOz ?? 0) }]} />
                  <Text style={styles.barLabel}>
                    {new Date(entry.time).getMonth() + 1}/{new Date(entry.time).getDate()}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      {sorted.map((entry) => (
        <Pressable
          key={entry.id}
          style={styles.row}
          onPress={() =>
            entryMenu(
              describeMeasurement(entry),
              () => openGrowth(entry),
              () => props.onDeleteGrowth(entry.id),
            )
          }
        >
          <Text style={styles.rowDate}>{formatDayLabel(entry.time, now)}</Text>
          <View style={styles.rowBody}>
            <Text style={styles.rowMain}>{describeMeasurement(entry)}</Text>
            {entry.notes ? <Text style={styles.rowNotes}>{entry.notes}</Text> : null}
          </View>
        </Pressable>
      ))}

      <View style={[styles.sectionHeader, { marginTop: 28 }]}>
        <Text style={styles.sectionTitle}>Vaccines</Text>
        <Pressable onPress={() => openVaccine(null)} style={styles.addButton} hitSlop={8}>
          <Ionicons name="add" size={18} color={colors.accent} />
          <Text style={styles.addLabel}>Log a vaccine</Text>
        </Pressable>
      </View>

      {sortedVaccines.length === 0 ? (
        <Text style={styles.empty}>
          Log each vaccine from the visit summary, so you always have a record handy for daycare and
          appointments.
        </Text>
      ) : (
        sortedVaccines.map((entry) => (
          <Pressable
            key={entry.id}
            style={styles.row}
            onPress={() =>
              entryMenu(
                entry.name,
                () => openVaccine(entry),
                () => props.onDeleteVaccine(entry.id),
              )
            }
          >
            <Text style={styles.rowDate}>{formatDayLabel(entry.time, now)}</Text>
            <View style={styles.rowBody}>
              <Text style={styles.rowMain}>
                {entry.name}
                {entry.dose ? ` · ${entry.dose}` : ''}
              </Text>
              {entry.notes ? <Text style={styles.rowNotes}>{entry.notes}</Text> : null}
            </View>
          </Pressable>
        ))
      )}

      <Text style={styles.footnote}>
        In 2026 the AAP and the CDC published different childhood vaccine schedules. Ask your
        pediatrician which vaccines are due at each visit.
      </Text>
      <Pressable
        onPress={() => Linking.openURL(VISIT_LINKS.aapVaccines)}
        style={styles.link}
        hitSlop={8}
      >
        <Text style={styles.linkText}>AAP vaccine schedule</Text>
        <Ionicons name="open-outline" size={16} color={colors.textSoft} />
      </Pressable>
      <Pressable
        onPress={() => Linking.openURL(VISIT_LINKS.cdcVaccines)}
        style={styles.link}
        hitSlop={8}
      >
        <Text style={styles.linkText}>CDC vaccine schedule</Text>
        <Ionicons name="open-outline" size={16} color={colors.textSoft} />
      </Pressable>

      <GrowthModal
        visible={growthOpen}
        editing={editingGrowth}
        onSave={(entry) => {
          props.onSaveGrowth(entry);
          setGrowthOpen(false);
        }}
        onClose={() => setGrowthOpen(false)}
      />
      <VaccineModal
        visible={vaccineOpen}
        editing={editingVaccine}
        knownNames={knownVaccines}
        onSave={(entry) => {
          props.onSaveVaccine(entry);
          setVaccineOpen(false);
        }}
        onClose={() => setVaccineOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '600' },
  addButton: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  addLabel: { color: colors.accent, fontSize: 15, fontWeight: '600' },
  empty: { color: colors.textSoft, fontSize: 15, lineHeight: 21 },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 16, marginBottom: 8 },
  big: { color: colors.text, fontSize: 28, fontWeight: '600' },
  detail: { color: colors.textSoft, fontSize: 14, marginTop: 3 },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    height: 110,
    marginTop: 16,
  },
  barColumn: { alignItems: 'center', gap: 4 },
  bar: { width: 18, borderRadius: 6, backgroundColor: colors.accent },
  barLabel: { color: colors.textFaint, fontSize: 11 },
  row: {
    flexDirection: 'row',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.card,
  },
  rowDate: { color: colors.textSoft, fontSize: 14, width: 100 },
  rowBody: { flex: 1 },
  rowMain: { color: colors.text, fontSize: 15 },
  rowNotes: { color: colors.textFaint, fontSize: 13, marginTop: 3 },
  footnote: { color: colors.textFaint, fontSize: 13, lineHeight: 18, marginTop: 16 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  linkText: { color: colors.textSoft, fontSize: 14, textDecorationLine: 'underline' },
});
