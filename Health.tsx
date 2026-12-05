import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from './theme';
import { DoseModal, TempModal } from './HealthModals';
import GrowthSection from './GrowthSection';
import VisitsSection from './VisitsSection';
import {
  type Dose,
  type GrowthEntry,
  type Medicine,
  type Settings,
  type Temperature,
  type VaccineEntry,
  type VisitRecord,
  TEMP_METHOD_LABELS,
  formatAgo,
  formatClock,
  formatDate,
  formatTemp,
  isFeverRange,
  latestBy,
} from './helpers';

// The AAP's parent page on fevers in babies
const FEVER_URL =
  'https://www.healthychildren.org/English/health-issues/conditions/fever/Pages/Fever-and-Your-Baby.aspx';

type HealthProps = {
  medicines: Medicine[];
  doses: Dose[];
  temps: Temperature[];
  now: number;
  onSaveDose: (dose: Dose, medicine: Medicine) => void;
  onSaveTemp: (temp: Temperature) => void;
  growth: GrowthEntry[];
  vaccines: VaccineEntry[];
  onSaveGrowth: (entry: GrowthEntry) => void;
  onDeleteGrowth: (id: string) => void;
  onSaveVaccine: (entry: VaccineEntry) => void;
  onDeleteVaccine: (id: string) => void;
  visits: Record<string, VisitRecord>;
  onSaveVisit: (id: string, record: VisitRecord) => void;
  settings: Settings;
  onSaveSettings: (settings: Settings) => void;
};

// The three parts of the Health tab
const VIEWS = { sick: 'Sick care', growth: 'Growth', visits: 'Visits' };
type View_ = keyof typeof VIEWS;

// "Today at 2:15 PM" or "Thu, Dec 3 at 2:15 PM"
function describeWhen(time: number, now: number) {
  const sameDay = new Date(time).toDateString() === new Date(now).toDateString();
  return `${sameDay ? 'Today' : formatDate(time)} at ${formatClock(time)}`;
}

export default function Health(props: HealthProps) {
  const { medicines, doses, temps, now, onSaveDose, onSaveTemp } = props;
  const [view, setView] = useState<View_>('sick');
  // Which form is open. For a dose, `preset` is the medicine whose button was tapped.
  const [doseOpen, setDoseOpen] = useState(false);
  const [preset, setPreset] = useState<string | undefined>(undefined);
  const [tempOpen, setTempOpen] = useState(false);

  function openDose(medicineName?: string) {
    setPreset(medicineName);
    setDoseOpen(true);
  }

  // Each medicine with its latest dose, most recently given first
  const medicineCards = medicines
    .map((medicine) => ({
      medicine,
      last: latestBy(
        doses.filter((dose) => dose.medicine.toLowerCase() === medicine.name.toLowerCase()),
        (dose) => dose.time,
      ),
    }))
    .sort((a, b) => (b.last?.time ?? 0) - (a.last?.time ?? 0));

  const sortedTemps = [...temps].sort((a, b) => b.time - a.time);
  const latestTemp = sortedTemps[0] ?? null;
  const recentTemps = sortedTemps.slice(0, 10);

  return (
    <>
      <ScrollView
        contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <Text style={styles.pageTitle}>Health</Text>

        <View style={styles.switcher}>
          {(Object.keys(VIEWS) as View_[]).map((key) => (
            <Pressable
              key={key}
              onPress={() => setView(key)}
              style={[styles.switchButton, view === key && styles.switchActive]}
            >
              <Text style={[styles.switchLabel, view === key && styles.switchLabelActive]}>
                {VIEWS[key]}
              </Text>
            </Pressable>
          ))}
        </View>

        {view === 'growth' && (
          <GrowthSection
            growth={props.growth}
            vaccines={props.vaccines}
            now={now}
            onSaveGrowth={props.onSaveGrowth}
            onDeleteGrowth={props.onDeleteGrowth}
            onSaveVaccine={props.onSaveVaccine}
            onDeleteVaccine={props.onDeleteVaccine}
          />
        )}

        {view === 'visits' && (
          <VisitsSection
            settings={props.settings}
            onSaveSettings={props.onSaveSettings}
            visits={props.visits}
            onSaveVisit={props.onSaveVisit}
            now={now}
          />
        )}

        {view === 'sick' && (
          <>
            {/* Medicines */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Medicines</Text>
              <Pressable onPress={() => openDose()} style={styles.addButton} hitSlop={8}>
                <Ionicons name="add" size={18} color={colors.accent} />
                <Text style={styles.addLabel}>Log a dose</Text>
              </Pressable>
            </View>

            {medicineCards.length === 0 && (
              <Text style={styles.empty}>
                Nothing logged yet. Tap "Log a dose" the first time you give a medicine, and it will
                show here with how long ago it was given.
              </Text>
            )}

            {medicineCards.map(({ medicine, last }) => {
              // When the interval mom set has passed since the last dose
              const nextTime =
                last && medicine.intervalHours !== undefined
                  ? last.time + medicine.intervalHours * 60 * 60 * 1000
                  : null;
              return (
                <View key={medicine.name} style={styles.card}>
                  <View style={styles.cardTop}>
                    <Ionicons name="medkit-outline" size={20} color={colors.moon} />
                    <Text style={styles.cardTitle}>{medicine.name}</Text>
                  </View>
                  {last ? (
                    <>
                      <Text style={styles.cardMain}>Last given {formatAgo(now - last.time)}</Text>
                      <Text style={styles.cardDetail}>
                        {describeWhen(last.time, now)}
                        {last.amount ? ` · ${last.amount}` : ''}
                      </Text>
                    </>
                  ) : (
                    <Text style={styles.cardDetail}>No doses logged</Text>
                  )}
                  {nextTime !== null && (
                    <Text style={styles.cardNext}>
                      {nextTime > now
                        ? `Your ${medicine.intervalHours}-hour interval ends at ${formatClock(nextTime)}`
                        : `Your ${medicine.intervalHours}-hour interval has passed`}
                    </Text>
                  )}
                  <Pressable onPress={() => openDose(medicine.name)} style={styles.cardButton}>
                    <Text style={styles.cardButtonLabel}>Log {medicine.name} dose</Text>
                  </Pressable>
                </View>
              );
            })}

            {/* Temperature */}
            <View style={[styles.sectionHeader, { marginTop: 28 }]}>
              <Text style={styles.sectionTitle}>Temperature</Text>
              <Pressable onPress={() => setTempOpen(true)} style={styles.addButton} hitSlop={8}>
                <Ionicons name="add" size={18} color={colors.accent} />
                <Text style={styles.addLabel}>Log temperature</Text>
              </Pressable>
            </View>

            {latestTemp === null ? (
              <Text style={styles.empty}>No temperatures logged yet.</Text>
            ) : (
              <View style={styles.card}>
                <Text style={styles.tempBig}>{formatTemp(latestTemp)}</Text>
                <Text style={styles.cardDetail}>
                  {formatAgo(now - latestTemp.time)} · {describeWhen(latestTemp.time, now)}
                  {latestTemp.method ? ` · ${TEMP_METHOD_LABELS[latestTemp.method]}` : ''}
                </Text>
              </View>
            )}

            {latestTemp !== null && isFeverRange(latestTemp) && (
              <View style={styles.notice}>
                <Ionicons name="information-circle-outline" size={20} color={colors.moon} />
                <Text style={styles.noticeText}>
                  The AAP considers 100.4°F (38°C) or higher a fever. If your baby is 3 months or
                  younger, call your pediatrician right away.
                </Text>
              </View>
            )}

            {recentTemps.length > 1 && (
              <>
                <Text style={styles.listTitle}>Recent readings</Text>
                {recentTemps.map((temp) => (
                  <View key={temp.id} style={styles.tempRow}>
                    <Text style={styles.tempWhen}>{describeWhen(temp.time, now)}</Text>
                    <Text style={[styles.tempValue, isFeverRange(temp) && styles.tempHigh]}>
                      {formatTemp(temp)}
                    </Text>
                  </View>
                ))}
              </>
            )}

            <Pressable onPress={() => Linking.openURL(FEVER_URL)} style={styles.link} hitSlop={8}>
              <Text style={styles.linkText}>Fever in babies: when to call the doctor (AAP)</Text>
              <Ionicons name="open-outline" size={16} color={colors.textSoft} />
            </Pressable>
            <Text style={styles.footnote}>
              To edit or delete a dose or reading, find it in History.
            </Text>
          </>
        )}
      </ScrollView>

      <DoseModal
        visible={doseOpen}
        editing={null}
        medicines={medicines}
        preset={preset}
        onSave={(dose, medicine) => {
          onSaveDose(dose, medicine);
          setDoseOpen(false);
        }}
        onClose={() => setDoseOpen(false)}
      />
      <TempModal
        visible={tempOpen}
        editing={null}
        last={latestTemp}
        onSave={(temp) => {
          onSaveTemp(temp);
          setTempOpen(false);
        }}
        onClose={() => setTempOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 20, paddingTop: 64, paddingBottom: 32 },
  pageTitle: { color: colors.text, fontSize: 26, fontWeight: '600', marginBottom: 16 },
  switcher: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 4,
    marginBottom: 20,
  },
  switchButton: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
  switchActive: { backgroundColor: colors.surface },
  switchLabel: { color: colors.textSoft, fontSize: 14 },
  switchLabelActive: { color: colors.text, fontWeight: '600' },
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
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 16, marginBottom: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '600' },
  cardMain: { color: colors.text, fontSize: 16 },
  cardDetail: { color: colors.textSoft, fontSize: 14, marginTop: 3 },
  cardNext: { color: colors.moon, fontSize: 14, marginTop: 8 },
  cardButton: {
    alignSelf: 'flex-start',
    marginTop: 12,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: colors.surface,
  },
  cardButtonLabel: { color: colors.text, fontSize: 14 },
  tempBig: { color: colors.text, fontSize: 30, fontWeight: '600' },
  notice: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  noticeText: { flex: 1, color: colors.text, fontSize: 14, lineHeight: 20 },
  listTitle: { color: colors.textSoft, fontSize: 14, marginTop: 8, marginBottom: 4 },
  tempRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.card,
  },
  tempWhen: { color: colors.textSoft, fontSize: 15 },
  tempValue: { color: colors.text, fontSize: 15, fontWeight: '600' },
  tempHigh: { color: colors.moon },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 24 },
  linkText: { color: colors.textSoft, fontSize: 14, textDecorationLine: 'underline' },
  footnote: { color: colors.textFaint, fontSize: 13, marginTop: 10 },
});
