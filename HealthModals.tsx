import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { colors } from './theme';
import { Choices, NotesField, Sheet, formStyles as styles } from './LogModals';
import {
  type Dose,
  type Medicine,
  type TempMethod,
  type TempUnit,
  type Temperature,
  TEMP_METHOD_LABELS,
  TEMP_UNIT_LABELS,
  newId,
  parseTemp,
} from './helpers';

type DoseModalProps = {
  visible: boolean;
  editing: Dose | null; // null means a new dose
  medicines: Medicine[]; // medicines logged before, shown as quick picks
  preset?: string; // a medicine to fill in, when "Log dose" was tapped on its card
  onSave: (dose: Dose, medicine: Medicine) => void;
  onClose: () => void;
};

export function DoseModal(props: DoseModalProps) {
  const { visible, editing, medicines, preset } = props;
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [interval, setIntervalText] = useState('');
  const [notes, setNotes] = useState('');

  // The saved hours between doses for a medicine name, as text for the box
  const savedInterval = (medicineName: string) => {
    const match = medicines.find(
      (medicine) => medicine.name.toLowerCase() === medicineName.trim().toLowerCase(),
    );
    return match?.intervalHours !== undefined ? String(match.intervalHours) : '';
  };

  // Each time the box opens, fill it in (or clear it for a new dose)
  useEffect(() => {
    if (!visible) return;
    const startName = editing?.medicine ?? preset ?? '';
    setName(startName);
    setAmount(editing?.amount ?? '');
    setIntervalText(savedInterval(startName));
    setNotes(editing?.notes ?? '');
  }, [visible, editing, preset]);

  function pickMedicine(medicineName: string) {
    setName(medicineName);
    setIntervalText(savedInterval(medicineName));
  }

  const trimmedName = name.trim();
  const hours = Number(interval.replace(',', '.'));
  const intervalHours = interval.trim() !== '' && hours > 0 ? hours : undefined;

  function save() {
    if (trimmedName === '') return;
    props.onSave(
      {
        id: editing?.id ?? newId(),
        time: editing?.time ?? Date.now(),
        medicine: trimmedName,
        amount: amount.trim() || undefined,
        notes: notes.trim() || undefined,
      },
      { name: trimmedName, intervalHours },
    );
  }

  return (
    <Sheet
      visible={visible}
      title={editing ? 'Edit dose' : 'Log a dose'}
      canSave={trimmedName !== ''}
      onSave={save}
      onClose={props.onClose}
    >
      <Text style={styles.label}>Medicine</Text>
      {medicines.length > 0 && (
        <View style={[styles.choiceRow, { marginBottom: 8 }]}>
          {medicines.map((medicine) => (
            <Pressable
              key={medicine.name}
              onPress={() => pickMedicine(medicine.name)}
              style={[styles.choice, medicine.name === trimmedName && styles.choiceActive]}
            >
              <Text style={styles.choiceLabel}>{medicine.name}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <TextInput
        style={styles.input}
        value={name}
        onChangeText={setName}
        placeholder="e.g. Tylenol"
        placeholderTextColor={colors.textFaint}
      />

      <Text style={styles.label}>Amount</Text>
      <TextInput
        style={styles.input}
        value={amount}
        onChangeText={setAmount}
        placeholder="e.g. 2.5 mL (optional)"
        placeholderTextColor={colors.textFaint}
      />

      <Text style={styles.label}>Hours between doses</Text>
      <TextInput
        style={styles.input}
        value={interval}
        onChangeText={setIntervalText}
        keyboardType="decimal-pad"
        placeholder="Optional, e.g. 4"
        placeholderTextColor={colors.textFaint}
      />
      <Text style={{ color: colors.textFaint, fontSize: 13, marginTop: 6, lineHeight: 18 }}>
        Use the amount and timing from the label or your pediatrician. The app only keeps track of
        when you gave it.
      </Text>

      <NotesField value={notes} onChange={setNotes} />
    </Sheet>
  );
}

type TempModalProps = {
  visible: boolean;
  editing: Temperature | null; // null means a new reading
  last: Temperature | null; // the latest reading, to reuse its unit and method
  onSave: (temp: Temperature) => void;
  onClose: () => void;
};

export function TempModal({ visible, editing, last, onSave, onClose }: TempModalProps) {
  const [value, setValue] = useState('');
  const [unit, setUnit] = useState<TempUnit>('F');
  const [method, setMethod] = useState<TempMethod>('rectal');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!visible) return;
    setValue(editing ? String(editing.value) : '');
    setUnit(editing?.unit ?? last?.unit ?? 'F');
    setMethod(editing?.method ?? last?.method ?? 'rectal');
    setNotes(editing?.notes ?? '');
  }, [visible, editing, last]);

  const reading = parseTemp(value);

  function save() {
    if (reading === undefined) return;
    onSave({
      id: editing?.id ?? newId(),
      time: editing?.time ?? Date.now(),
      value: reading,
      unit,
      method,
      notes: notes.trim() || undefined,
    });
  }

  return (
    <Sheet
      visible={visible}
      title={editing ? 'Edit temperature' : 'Log a temperature'}
      canSave={reading !== undefined}
      onSave={save}
      onClose={onClose}
    >
      <Text style={styles.label}>Temperature</Text>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <TextInput
          style={[styles.input, { flex: 1 }]}
          value={value}
          onChangeText={setValue}
          keyboardType="decimal-pad"
          placeholder={unit === 'F' ? 'e.g. 99.5' : 'e.g. 37.5'}
          placeholderTextColor={colors.textFaint}
        />
        <Choices options={TEMP_UNIT_LABELS} value={unit} onChange={setUnit} />
      </View>

      <Text style={styles.label}>Taken by</Text>
      <Choices options={TEMP_METHOD_LABELS} value={method} onChange={setMethod} />

      <NotesField value={notes} onChange={setNotes} />
    </Sheet>
  );
}
