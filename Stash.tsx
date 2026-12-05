import { useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from './theme';
import BagModal from './BagModal';
import {
  type BagStatus,
  type Bottle,
  type MilkBag,
  activeBags,
  averageBottleOunces,
  bagDeadlines,
  formatAgo,
  formatClock,
  formatDayLabel,
  parseOunces,
  pickBagsToThaw,
  totalOunces,
} from './helpers';

// The CDC's page on storing and thawing breast milk
const CDC_URL =
  'https://www.cdc.gov/breastfeeding/breast-milk-preparation-and-storage/handling-breastmilk.html';

type StashProps = {
  bags: MilkBag[];
  bottles: Bottle[];
  now: number;
  onSaveBag: (bag: MilkBag) => void;
  onSaveBags: (bags: MilkBag[]) => void; // saves several changed bags at once
  onDeleteBag: (id: string) => void;
};

export default function Stash({
  bags,
  bottles,
  now,
  onSaveBag,
  onSaveBags,
  onDeleteBag,
}: StashProps) {
  const [bagOpen, setBagOpen] = useState(false);
  const [editing, setEditing] = useState<MilkBag | null>(null);

  const fridge = activeBags(bags, 'fridge');
  const freezer = activeBags(bags, 'freezer');
  const thawed = activeBags(bags, 'thawed');

  // Thaw planner: how much to thaw, starting from the average daily bottle ounces
  const average = averageBottleOunces(bottles, now);
  const [needed, setNeeded] = useState(average !== undefined ? String(average) : '');
  useEffect(() => {
    if (needed === '' && average !== undefined) setNeeded(String(average));
  }, [average]);
  const neededOunces = parseOunces(needed);
  const toThaw = neededOunces && neededOunces > 0 ? pickBagsToThaw(bags, neededOunces) : [];

  function openNew() {
    setEditing(null);
    setBagOpen(true);
  }

  function thawPicked() {
    const at = Date.now();
    onSaveBags(toThaw.map((bag) => ({ ...bag, status: 'thawed', thawedAt: at })));
  }

  function changeStatus(bag: MilkBag, status: BagStatus) {
    const at = Date.now();
    if (status === 'freezer') onSaveBag({ ...bag, status, frozenAt: at });
    else if (status === 'thawed') onSaveBag({ ...bag, status, thawedAt: at });
    else onSaveBag({ ...bag, status, doneAt: at });
  }

  // The list of things that can be done with a bag, depending on where it is
  function openBag(bag: MilkBag) {
    const buttons: { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }[] = [];
    if (bag.status === 'fridge') {
      buttons.push({ text: 'Move to freezer', onPress: () => changeStatus(bag, 'freezer') });
    }
    if (bag.status === 'freezer') {
      buttons.push({ text: 'Mark as thawed', onPress: () => changeStatus(bag, 'thawed') });
    }
    buttons.push({ text: 'Mark as used', onPress: () => changeStatus(bag, 'used') });
    buttons.push({ text: 'Throw out', onPress: () => changeStatus(bag, 'tossed') });
    buttons.push({
      text: 'Edit',
      onPress: () => {
        setEditing(bag);
        setBagOpen(true);
      },
    });
    buttons.push({ text: 'Delete', style: 'destructive', onPress: () => onDeleteBag(bag.id) });
    buttons.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert(`${bag.ounces} oz`, `Pumped ${formatDayLabel(bag.pumpedAt, now)}`, buttons);
  }

  // One row in a bag list
  function renderBag(bag: MilkBag) {
    const { best, latest } = bagDeadlines(bag);
    let deadline = '';
    let overdue = false;
    if (latest !== undefined && now > latest) {
      overdue = true;
      deadline = 'Past the CDC guideline';
    } else if (best !== undefined && now > best) {
      deadline = `Best within 6 months · use by ${formatDayLabel(latest ?? 0, now)}`;
    } else if (bag.status === 'freezer' && best !== undefined) {
      deadline = `Best by ${formatDayLabel(best, now)}`;
    } else if (latest !== undefined) {
      deadline = `Use by ${formatDayLabel(latest, now)} ${formatClock(latest)}`;
    }
    return (
      <Pressable key={bag.id} onPress={() => openBag(bag)} style={styles.bagRow}>
        <Text style={styles.bagOunces}>{bag.ounces} oz</Text>
        <View style={styles.bagBody}>
          <Text style={styles.bagMain}>
            Pumped {formatDayLabel(bag.pumpedAt, now)}
            {bag.status === 'thawed' && bag.thawedAt
              ? ` · thawed ${formatAgo(now - bag.thawedAt)}`
              : ''}
          </Text>
          {deadline !== '' && (
            <Text style={[styles.bagDeadline, overdue && styles.bagOverdue]}>{deadline}</Text>
          )}
          {bag.notes ? <Text style={styles.bagNotes}>{bag.notes}</Text> : null}
        </View>
        <Ionicons name="ellipsis-horizontal" size={18} color={colors.textFaint} />
      </Pressable>
    );
  }

  function renderSection(title: string, list: MilkBag[], hint: string) {
    return (
      <>
        <Text style={styles.sectionTitle}>
          {title} · {totalOunces(list)} oz
        </Text>
        {list.length === 0 ? <Text style={styles.empty}>{hint}</Text> : list.map(renderBag)}
      </>
    );
  }

  return (
    <>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <View style={styles.titleRow}>
          <Text style={styles.pageTitle}>Milk stash</Text>
          <Pressable onPress={openNew} style={styles.addButton} hitSlop={8}>
            <Ionicons name="add" size={18} color={colors.accent} />
            <Text style={styles.addLabel}>Add a bag</Text>
          </Pressable>
        </View>

        <View style={styles.totalsRow}>
          <Total label="Freezer" ounces={totalOunces(freezer)} count={freezer.length} />
          <Total label="Fridge" ounces={totalOunces(fridge)} count={fridge.length} />
          <Total label="Thawed" ounces={totalOunces(thawed)} count={thawed.length} />
        </View>

        {freezer.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Thaw planner</Text>
            <Text style={styles.cardText}>
              {average !== undefined
                ? `Your baby has had about ${average} oz of breast milk a day from bottles lately.`
                : 'Log a few breast milk bottles and the planner will suggest an amount.'}
            </Text>
            <View style={styles.neededRow}>
              <Text style={styles.cardText}>Ounces needed</Text>
              <TextInput
                style={styles.neededInput}
                value={needed}
                onChangeText={setNeeded}
                keyboardType="decimal-pad"
                placeholder="e.g. 12"
                placeholderTextColor={colors.textFaint}
              />
            </View>
            {toThaw.length > 0 && (
              <>
                <Text style={styles.cardText}>
                  Oldest first: {toThaw.map((bag) => `${bag.ounces} oz`).join(', ')} (
                  {totalOunces(toThaw)} oz from {toThaw.length}{' '}
                  {toThaw.length === 1 ? 'bag' : 'bags'})
                  {neededOunces !== undefined && totalOunces(toThaw) < neededOunces
                    ? '. That is all of the freezer stash.'
                    : ''}
                </Text>
                <Pressable onPress={thawPicked} style={styles.thawButton}>
                  <Text style={styles.thawLabel}>Mark these as thawed</Text>
                </Pressable>
              </>
            )}
            <Text style={styles.cardHint}>
              The CDC says to thaw the oldest milk first, in the fridge overnight or under lukewarm
              water, never in the microwave, and never to refreeze thawed milk.
            </Text>
          </View>
        )}

        {renderSection('Thawed', thawed, 'Nothing thawed. Use the planner above to pick bags.')}
        {renderSection('Fridge', fridge, 'No milk in the fridge.')}
        {renderSection('Freezer', freezer, 'No milk in the freezer.')}

        <Text style={styles.footnote}>
          "Use by" dates follow the CDC's guidelines for healthy, full-term babies: up to 4 days in
          the fridge, best within 6 months in the freezer (up to 12 months is acceptable), and
          within 24 hours of being fully thawed. Tap a bag to move, use, or edit it.
        </Text>
        <Pressable onPress={() => Linking.openURL(CDC_URL)} style={styles.link} hitSlop={8}>
          <Text style={styles.linkText}>CDC: storing and thawing breast milk</Text>
          <Ionicons name="open-outline" size={16} color={colors.textSoft} />
        </Pressable>
      </ScrollView>

      <BagModal
        visible={bagOpen}
        editing={editing}
        onSave={(bag) => {
          onSaveBag(bag);
          setBagOpen(false);
        }}
        onClose={() => setBagOpen(false)}
      />
    </>
  );
}

function Total({ label, ounces, count }: { label: string; ounces: number; count: number }) {
  return (
    <View style={styles.total}>
      <Text style={styles.totalValue}>{ounces} oz</Text>
      <Text style={styles.totalLabel}>
        {label} · {count} {count === 1 ? 'bag' : 'bags'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 20, paddingTop: 64, paddingBottom: 32 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  pageTitle: { color: colors.text, fontSize: 26, fontWeight: '600' },
  addButton: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  addLabel: { color: colors.accent, fontSize: 15, fontWeight: '600' },
  totalsRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  total: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  totalValue: { color: colors.text, fontSize: 18, fontWeight: '600' },
  totalLabel: { color: colors.textFaint, fontSize: 12, marginTop: 2 },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 16, marginBottom: 20 },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '600', marginBottom: 6 },
  cardText: { color: colors.text, fontSize: 15, lineHeight: 21 },
  cardHint: { color: colors.textFaint, fontSize: 13, lineHeight: 18, marginTop: 12 },
  neededRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 12,
  },
  neededInput: {
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: 16,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    width: 100,
    textAlign: 'center',
  },
  thawButton: {
    alignSelf: 'flex-start',
    backgroundColor: colors.accent,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
    marginTop: 12,
  },
  thawLabel: { color: colors.text, fontSize: 15, fontWeight: '600' },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '600',
    marginTop: 12,
    marginBottom: 6,
  },
  empty: { color: colors.textSoft, fontSize: 15, marginBottom: 8 },
  bagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.card,
  },
  bagOunces: { color: colors.text, fontSize: 17, fontWeight: '600', width: 64 },
  bagBody: { flex: 1 },
  bagMain: { color: colors.text, fontSize: 15 },
  bagDeadline: { color: colors.textSoft, fontSize: 13, marginTop: 3 },
  bagOverdue: { color: colors.moon },
  bagNotes: { color: colors.textFaint, fontSize: 13, marginTop: 3 },
  footnote: { color: colors.textFaint, fontSize: 13, lineHeight: 18, marginTop: 24 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  linkText: { color: colors.textSoft, fontSize: 14, textDecorationLine: 'underline' },
});
